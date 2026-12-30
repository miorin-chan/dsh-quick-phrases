/** Glowing upper-right corner arc (`conversation.input.overlay`) and 1–4 buoyant circular icon bubbles. */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import {
  clippingAncestors, cornerSpray, measureCornerRoom, outwardSide, pointInCornerExitZone, sprayPoint,
  type CornerRoom,
} from './corner-spray.js'
import { useQuickPhrasesForm } from './manager.js'
import type { NS } from './phrases.js'
import { appliedPhraseIds, isEditableDraft, projectDetectText } from './phrases.js'
import { MAX_CORNER_BUBBLES } from './protocol.js'
import type { QuickPhrasesController } from './store.js'
import { ANCHOR_STYLES } from './styles.js'

let nextComposerKey = 1
const POP_MS = 230
const RETRACT_MS = 240
/** Reaching the corner already blooms the bubbles, so a click landing right behind the pointer must not undo it. */
const HOVER_CLICK_GRACE_MS = 350
/** When closed and a phrase is undone, open the remaining N-1 bubbles first, then pop the restored one in. */
const RESTORE_STAGE_MS = 240
/** Hold an undo-triggered reveal briefly before retracting if the pointer never enters the exit zone. */
const UNDO_REVEAL_HOLD_MS = 1500
const NO_ROOM: CornerRoom = { cornerRadius: 0, right: 0 }
const EMPTY_IDS: ReadonlySet<string> = new Set()

const availableBubbles = (host: HTMLElement) =>
  Array.from(host.querySelectorAll<HTMLButtonElement>('button[data-phrase-id]:enabled'))

export type ComposerAnchorProps = PropsRuntime<'conversation.input.overlay'> & PropsLocale<typeof NS> & {
  readonly controller: QuickPhrasesController
  readonly focusComposer: () => void
}

export function ComposerAnchor({ sessionId, useInput, inputActions, t, controller, focusComposer }: ComposerAnchorProps) {
  const inputState = useInput(state => state)
  const state = useSyncExternalStore(controller.service.state.subscribe, controller.service.state.getSnapshot)
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [room, setRoom] = useState(NO_ROOM)
  const [menuOpen, setMenuOpen] = useState(false)
  const [popping, setPopping] = useState<ReadonlySet<string>>(EMPTY_IDS)
  const [stagedRestore, setStagedRestore] = useState<ReadonlySet<string>>(EMPTY_IDS)
  const hostRef = useRef<HTMLDivElement | null>(null)
  const cornerRef = useRef<HTMLButtonElement | null>(null)
  const focusFirstRef = useRef(false)
  const cardRef = useRef<HTMLElement | null>(null)
  const editorRef = useRef<HTMLElement | null>(null)
  const popTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const revealRef = useRef<{ timer: ReturnType<typeof setTimeout> | null; staging: boolean }>({ timer: null, staging: false })
  const hoverOpenedAtRef = useRef(-Infinity)
  const pointerArmedRef = useRef(false)
  const lastPointerTypeRef = useRef('')
  const exitStateRef = useRef({ room: NO_ROOM, visibleCount: 0, peakCount: 0 })
  const openRef = useRef(false)
  openRef.current = open
  const prevAppliedRef = useRef<{
    topKey: string
    applied: ReadonlySet<string>
    edit?: 'undo' | 'delete'
  } | null>(null)
  const composerKeyRef = useRef(0)
  if (composerKeyRef.current === 0) composerKeyRef.current = nextComposerKey++
  const composerKey = composerKeyRef.current

  const clearRevealTimer = () => {
    if (revealRef.current.timer !== null) {
      clearTimeout(revealRef.current.timer)
      revealRef.current.timer = null
    }
    revealRef.current.staging = false
  }

  const inFlight = inputState.phase === 'sending' || inputState.phase === 'submitting'
  const { ready, appearance } = useQuickPhrasesForm(controller.form)
  const hasPhrases = state.phrases.length > 0
  const delegated = state.handoffEnabled && state.presenterCount > 0

  // Retract before rendering an accepted clear, so used bubbles don't flash back during retraction.
  const empty = inputState.draft.trim() === '' && inputState.attachmentIds.length === 0
  const [seen, setSeen] = useState({ inFlight, empty })
  if (seen.inFlight !== inFlight || seen.empty !== empty) {
    setSeen({ inFlight, empty })
    if (!inFlight && empty && (seen.inFlight || !prevAppliedRef.current?.edit)) setOpen(false)
  }

  useEffect(() => {
    if (delegated || !hasPhrases) setOpen(false)
  }, [delegated, hasPhrases])

  // Bubbles step aside during a send or an open trigger menu, and stay mounted long enough to glide back into the corner.
  const spraying = open && !menuOpen && !inFlight
  const retracting = mounted && !spraying
  if (spraying && !mounted) setMounted(true)

  // Consume a keyboard request once, even if every bubble is disabled or the spray is hidden.
  useLayoutEffect(() => {
    if (!focusFirstRef.current) return
    focusFirstRef.current = false
    const host = hostRef.current
    if (spraying && host && host.ownerDocument.activeElement === cornerRef.current) {
      availableBubbles(host)[0]?.focus({ preventScroll: true })
    }
  }, [open, spraying])

  useEffect(() => {
    if (!retracting) return
    const timer = setTimeout(() => setMounted(false), RETRACT_MS)
    return () => clearTimeout(timer)
  }, [retracting])

  useEffect(() => {
    if (mounted) return
    exitStateRef.current.peakCount = 0
    pointerArmedRef.current = false
    setStagedRestore(EMPTY_IDS)
  }, [mounted])

  useEffect(() => () => {
    for (const timer of popTimersRef.current.values()) clearTimeout(timer)
    popTimersRef.current.clear()
    clearRevealTimer()
  }, [])

  useLayoutEffect(() => {
    const host = hostRef.current
    const card = host?.closest<HTMLElement>('[data-composer-card]') ?? null
    const overlay = host?.closest<HTMLElement>('[data-composer-overlay]') ?? null
    cardRef.current = card
    editorRef.current = card?.querySelector<HTMLElement>('[data-composer-input]') ?? null

    const syncMenu = () => setMenuOpen(overlay?.querySelector('[data-trigger-menu]') !== null)
    syncMenu()

    const observer = overlay && typeof MutationObserver !== 'undefined' ? new MutationObserver(syncMenu) : null
    observer?.observe(overlay!, { childList: true, subtree: true })

    // A custom sender can clear a plain draft without passing through the native sending phase.
    // Associate the editor's intent with the current draft, including system menu undo.
    const noteEdit = (event: KeyboardEvent | InputEvent) => {
      const prev = prevAppliedRef.current
      if (!prev || event.target !== editorRef.current) return
      if ('inputType' in event) {
        prev.edit = event.inputType === 'historyUndo' ? 'undo' : event.inputType.startsWith('delete') ? 'delete' : undefined
      } else if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'z') {
        prev.edit = 'undo'
      } else {
        prev.edit = event.key === 'Delete' || event.key === 'Backspace' ? 'delete' : undefined
      }
    }
    const resetEdit = () => { if (prevAppliedRef.current) prevAppliedRef.current.edit = undefined }
    const promote = () => controller.promoteComposer(composerKey)
    card?.addEventListener('keydown', noteEdit, true)
    card?.addEventListener('beforeinput', noteEdit, true)
    card?.addEventListener('keyup', resetEdit, true)
    card?.addEventListener('pointerdown', resetEdit, true)
    card?.addEventListener('focusin', promote)
    card?.addEventListener('pointerdown', promote, { passive: true })
    return () => {
      observer?.disconnect()
      card?.removeEventListener('keydown', noteEdit, true)
      card?.removeEventListener('beforeinput', noteEdit, true)
      card?.removeEventListener('keyup', resetEdit, true)
      card?.removeEventListener('pointerdown', resetEdit, true)
      card?.removeEventListener('focusin', promote)
      card?.removeEventListener('pointerdown', promote)
      controller.removeComposer(composerKey)
    }
  }, [controller, composerKey])

  useLayoutEffect(() => {
    const card = hostRef.current?.closest<HTMLElement>('[data-composer-card]') ?? cardRef.current
    const editor = card?.querySelector<HTMLElement>('[data-composer-input]') ?? editorRef.current
    cardRef.current = card
    editorRef.current = editor
    controller.syncComposer(composerKey, {
      sessionId,
      inputState,
      inputActions,
      cardElement: card,
      editorElement: editor,
      menuOpen,
      focusComposer,
    })
  }, [controller, composerKey, sessionId, inputState, inputActions, menuOpen, focusComposer])

  // The corner measures before blooming; keep following panel and window resizes while the bubbles stay out.
  useEffect(() => {
    const card = cardRef.current
    if (!mounted || !card) return
    const measure = () => setRoom((prev) => {
      const next = measureCornerRoom(card)
      return prev.right === next.right && prev.cornerRadius === next.cornerRadius ? prev : next
    })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    for (const el of [card, ...clippingAncestors(card)]) observer?.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [mounted])

  const editable = isEditableDraft(inputState)
  const topPhrases = useMemo(() => state.phrases.slice(0, MAX_CORNER_BUBBLES), [state.phrases])
  const topKey = useMemo(() => topPhrases.map(p => `${p.id}\0${p.text}`).join('\n'), [topPhrases])
  const detected = useMemo(() => {
    const detect = projectDetectText(editorRef.current, inputState)
    return detect === null ? null : new Set(appliedPhraseIds(detect, topPhrases))
  }, [topPhrases, inputState])
  // Keep the last known set while the draft is unreadable (IME, sending) or the bubbles retract, so none reappears.
  const heldRef = useRef<ReadonlySet<string>>(new Set())
  const current = retracting ? null : detected
  useEffect(() => {
    if (current) heldRef.current = current
  }, [current])
  const applied = current ?? heldRef.current

  const visibleBubbles = mounted
    ? topPhrases.filter(phrase => (!applied.has(phrase.id) && !stagedRestore.has(phrase.id)) || popping.has(phrase.id))
    : []

  useLayoutEffect(() => {
    const prevPeak = exitStateRef.current.peakCount
    exitStateRef.current = {
      room,
      visibleCount: visibleBubbles.length,
      peakCount: spraying ? Math.max(prevPeak, visibleBubbles.length) : prevPeak,
    }
  }, [spraying, room, visibleBubbles.length])

  // Close cleanly once the last remaining bubble finishes popping.
  useEffect(() => {
    if (open && !retracting && detected !== null && popping.size === 0 && stagedRestore.size === 0 && visibleBubbles.length === 0) {
      setOpen(false)
    }
  }, [open, retracting, detected, popping.size, stagedRestore.size, visibleBubbles.length])

  // Symmetric exit-zone close while open, without a pointer-blocking overlay over the composer or messages.
  useEffect(() => {
    if (!spraying) return
    const inExitZone = (x: number, y: number): boolean => {
      const corner = cornerRef.current
      const host = hostRef.current
      if (!corner || !host) return false
      const { room: r, visibleCount, peakCount } = exitStateRef.current
      const sprays = []
      if (visibleCount > 0) sprays.push(cornerSpray(visibleCount, r))
      if (peakCount > visibleCount) sprays.push(cornerSpray(peakCount, r))
      const hostRect = host.getBoundingClientRect()
      return pointInCornerExitZone({ x, y }, {
        corner: corner.getBoundingClientRect(),
        arcCenter: { x: hostRect.left - r.cornerRadius, y: hostRect.top + r.cornerRadius },
        sprays,
      })
    }
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      if (inExitZone(event.clientX, event.clientY)) {
        if (!pointerArmedRef.current) {
          pointerArmedRef.current = true
          clearRevealTimer()
          setStagedRestore(EMPTY_IDS)
        }
        return
      }
      if (pointerArmedRef.current) setOpen(false)
    }
    const onPointerDown = (event: PointerEvent) => {
      if (hostRef.current?.contains(event.target as Node | null)) return
      if (event.pointerType === 'touch' || !pointerArmedRef.current || !inExitZone(event.clientX, event.clientY)) {
        setOpen(false)
      }
    }
    const onLeaveWindow = () => {
      if (pointerArmedRef.current) setOpen(false)
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('blur', onLeaveWindow)
    document.addEventListener('pointerleave', onLeaveWindow)
    return () => {
      clearRevealTimer()
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('blur', onLeaveWindow)
      document.removeEventListener('pointerleave', onLeaveWindow)
    }
  }, [spraying])

  // Undoing an applied phrase while closed opens the N-1 remaining bubbles first, then blooms the restored one in.
  useEffect(() => {
    if (inFlight) {
      prevAppliedRef.current = null
      return
    }
    if (detected === null) return

    const prev = prevAppliedRef.current
    prevAppliedRef.current = { topKey, applied: detected }
    if (!prev || prev.topKey !== topKey || delegated || menuOpen || !hasPhrases || !prev.edit) return

    const restored = [...prev.applied].filter(id => !detected.has(id))
    if (restored.length === 0) return

    setPopping((cur) => {
      let changed = false
      const next = new Set(cur)
      for (const id of restored) {
        const timer = popTimersRef.current.get(id)
        if (timer) { clearTimeout(timer); popTimersRef.current.delete(id) }
        if (next.delete(id)) changed = true
      }
      return changed ? next : cur
    })

    const scheduleHold = () => {
      clearRevealTimer()
      revealRef.current.timer = setTimeout(() => {
        revealRef.current.timer = null
        if (!pointerArmedRef.current) setOpen(false)
      }, UNDO_REVEAL_HOLD_MS)
    }

    if (openRef.current) {
      if (revealRef.current.staging) setStagedRestore(cur => new Set([...cur, ...restored]))
      else if (!pointerArmedRef.current && revealRef.current.timer !== null) scheduleHold()
      return
    }
    if (prev.edit !== 'undo') return

    if (cardRef.current) setRoom(measureCornerRoom(cardRef.current))
    const restoredSet = new Set(restored)
    const otherCount = topPhrases.filter(p => !detected.has(p.id) && !restoredSet.has(p.id)).length
    clearRevealTimer()
    pointerArmedRef.current = false
    hoverOpenedAtRef.current = -Infinity
    if (otherCount > 0) {
      setStagedRestore(restoredSet)
      setOpen(true)
      revealRef.current.staging = true
      revealRef.current.timer = setTimeout(() => {
        revealRef.current.staging = false
        revealRef.current.timer = null
        setStagedRestore(EMPTY_IDS)
        scheduleHold()
      }, RESTORE_STAGE_MS)
    } else {
      setStagedRestore(EMPTY_IDS)
      setOpen(true)
      scheduleHold()
    }
  }, [inFlight, detected, topKey, topPhrases, delegated, menuOpen, hasPhrases])

  // Until the saved list arrives, nobody knows whether it is empty.
  if (!hasPhrases && !ready) {
    return <div ref={hostRef} className="dqp-anchor-host" data-dsh-quick-phrases="" data-appearance={appearance} />
  }

  const openManager = () => controller.openManager({ start: 'list' })

  if (!hasPhrases) {
    // Nothing can bloom yet, so a click opens the settings too; that also covers keyboards and touch.
    return (
      <div
        ref={hostRef}
        className="dqp-anchor-host"
        data-dsh-quick-phrases=""
        data-appearance={appearance}
        data-empty="true"
        data-hidden={menuOpen || undefined}
      >
        <style>{ANCHOR_STYLES}</style>
        <Tooltip label={t('cornerEmptyHint')} side="top" align="end" delayMs={140} disabled={menuOpen} portal>
          <button
            type="button"
            className="dqp-corner"
            data-dsh-quick-phrases-corner=""
            aria-label={t('cornerEmptyHint')}
            aria-haspopup="dialog"
            onMouseDown={e => e.preventDefault()}
            onClick={openManager}
            onContextMenu={event => {
              event.preventDefault()
              openManager()
            }}
          />
        </Tooltip>
      </div>
    )
  }

  const openStandalone = (source: 'hover' | 'mouse' | 'touch' | 'keyboard') => {
    if (popping.size === 0 && topPhrases.every(p => applied.has(p.id))) return
    hoverOpenedAtRef.current = source === 'hover' ? (open ? hoverOpenedAtRef.current : performance.now()) : -Infinity
    clearRevealTimer()
    setStagedRestore(EMPTY_IDS)
    pointerArmedRef.current = source === 'hover' || source === 'mouse'
    focusFirstRef.current = source === 'keyboard'
    if (cardRef.current) setRoom(measureCornerRoom(cardRef.current))
    setOpen(true)
  }

  const summonPresenter = () => {
    // Hover can summon bubbles from a second card without a focus or pointer-down event.
    controller.promoteComposer(composerKey)
    return controller.summonPresenter()
  }

  const enterCorner = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'touch') return
    if (delegated && summonPresenter()) { setOpen(false); return }
    openStandalone('hover')
  }

  const toggleCorner = (event: ReactMouseEvent<HTMLButtonElement>) => {
    const fromKeyboard = event.detail === 0
    const fromTouch = !fromKeyboard && lastPointerTypeRef.current === 'touch'
    lastPointerTypeRef.current = ''
    if (open) {
      if (performance.now() - hoverOpenedAtRef.current >= HOVER_CLICK_GRACE_MS) setOpen(false)
      return
    }
    if (delegated && (controller.dismissPresenter() || summonPresenter())) {
      setOpen(false)
      return
    }
    openStandalone(fromKeyboard ? 'keyboard' : fromTouch ? 'touch' : 'mouse')
  }

  const onBubbleClick = (phraseId: string) => {
    if (popping.has(phraseId)) return
    const result = controller.applyPhraseForComposer(composerKey, phraseId)
    if (result !== 'added') return
    clearRevealTimer()
    setPopping(prev => new Set([...prev, phraseId]))
    const prevTimer = popTimersRef.current.get(phraseId)
    if (prevTimer) clearTimeout(prevTimer)
    popTimersRef.current.set(phraseId, setTimeout(() => {
      popTimersRef.current.delete(phraseId)
      setPopping(prev => {
        if (!prev.has(phraseId)) return prev
        const next = new Set(prev)
        next.delete(phraseId)
        return next
      })
    }, POP_MS))
  }

  const spray = cornerSpray(visibleBubbles.length, room)
  const middle = (visibleBubbles.length - 1) / 2
  const cornerLabel = delegated ? t('cornerWhaleHint') : t('cornerHint')

  return (
    <div
      ref={hostRef}
      className="dqp-anchor-host"
      data-dsh-quick-phrases=""
      data-appearance={appearance}
      data-hidden={menuOpen || undefined}
      data-delegated={delegated || undefined}
      onKeyDown={(event) => {
        if (!spraying || event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229
          || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          setOpen(false)
          cornerRef.current?.focus({ preventScroll: true })
          return
        }

        const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight'
        const backward = event.key === 'ArrowUp' || event.key === 'ArrowLeft'
        if (!forward && !backward && event.key !== 'Home' && event.key !== 'End') return
        const buttons = availableBubbles(event.currentTarget)
        if (!buttons.length) return
        const current = buttons.findIndex(button => button === event.target)
        const next = current < 0 || (!forward && !backward)
          ? (backward || event.key === 'End' ? buttons.length - 1 : 0)
          : (current + (forward ? 1 : -1) + buttons.length) % buttons.length
        event.preventDefault()
        event.stopPropagation()
        buttons[next].focus({ preventScroll: true })
      }}
    >
      <style>{ANCHOR_STYLES}</style>
      <button
        ref={cornerRef}
        type="button"
        className="dqp-corner"
        data-dsh-quick-phrases-corner=""
        data-armed={open ? 'true' : undefined}
        aria-label={cornerLabel}
        aria-expanded={delegated && !open ? undefined : spraying}
        title={t('cornerActionsHint')}
        onMouseDown={e => e.preventDefault()}
        onPointerDown={e => { lastPointerTypeRef.current = e.pointerType }}
        onPointerEnter={enterCorner}
        onClick={toggleCorner}
        onContextMenu={event => {
          event.preventDefault()
          openManager()
        }}
      />
      {visibleBubbles.length > 0 && (
        <div
          className="dqp-bubble-spray"
          style={{
            ['--dqp-corner-radius' as string]: `${room.cornerRadius}px`,
            ['--dqp-spray-r' as string]: `${spray.radius}px`,
          }}
          role="group"
          aria-label={t('heading')}
          data-dsh-quick-phrases-bubbles=""
          data-retracting={retracting || undefined}
          onMouseDown={e => { if ((e.target as HTMLElement).closest('button')) e.preventDefault() }}
        >
          {visibleBubbles.map((phrase, index) => {
            const isPopping = popping.has(phrase.id)
            const angle = spray.angles[index]
            const outward = sprayPoint(angle, 1)
            const tip = phrase.displayLabel
            const fullAria = phrase.label && phrase.label !== phrase.text
              ? `${phrase.label} · ${phrase.text}`
              : phrase.text
            return (
              <Tooltip key={phrase.id} label={tip} side={outwardSide(angle)} delayMs={140} disabled={isPopping} portal>
                <span
                  className="dqp-bubble-slot"
                  style={{
                    ['--dqp-angle' as string]: `${angle}deg`,
                    ['--dqp-out-x' as string]: outward.x.toFixed(3),
                    ['--dqp-out-y' as string]: outward.y.toFixed(3),
                    ['--dqp-stagger' as string]: `${Math.round(Math.abs(index - middle) * 45)}ms`,
                    ['--dqp-bob-dur' as string]: `${3.1 + (index % 3) * 0.45}s`,
                    ['--dqp-bob-delay' as string]: `${-index * 0.75}s`,
                  }}
                >
                  <button
                    type="button"
                    className="dqp-bubble"
                    data-phrase-id={phrase.id}
                    data-icon={phrase.icon}
                    data-popping={isPopping || undefined}
                    aria-label={fullAria}
                    disabled={retracting || !editable || isPopping}
                    onClick={() => onBubbleClick(phrase.id)}
                  >
                    <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      {phrase.iconPaths.map((d, i) => <path key={i} d={d} />)}
                    </svg>
                  </button>
                </span>
              </Tooltip>
            )
          })}
        </div>
      )}
    </div>
  )
}

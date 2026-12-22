/** Glowing upper-right corner arc (`conversation.input.overlay`) and 1–4 buoyant circular icon bubbles. */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { clippingAncestors, cornerSpray, measureCornerRoom, outwardSide, sprayPoint, type CornerRoom } from './corner-spray.js'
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
const NO_ROOM: CornerRoom = { cornerRadius: 0, right: 0 }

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
  const [popping, setPopping] = useState<ReadonlySet<string>>(() => new Set())
  const hostRef = useRef<HTMLDivElement | null>(null)
  const cardRef = useRef<HTMLElement | null>(null)
  const editorRef = useRef<HTMLElement | null>(null)
  const popTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const hoverOpenedAtRef = useRef(-Infinity)
  const composerKeyRef = useRef(0)
  if (composerKeyRef.current === 0) composerKeyRef.current = nextComposerKey++
  const composerKey = composerKeyRef.current

  const inFlight = inputState.phase === 'sending' || inputState.phase === 'submitting'
  const { ready, appearance } = useQuickPhrasesForm(controller.form)
  const hasPhrases = state.phrases.length > 0
  const delegated = state.handoffEnabled && state.presenterCount > 0

  // The host empties the draft only as it accepts a send, so a draft the user deletes by hand never closes the bubbles.
  const [seen, setSeen] = useState({ sessionId, inFlight })
  if (seen.sessionId !== sessionId || seen.inFlight !== inFlight) {
    setSeen({ sessionId, inFlight })
    const sent = seen.inFlight && !inFlight && inputState.draft.trim() === '' && inputState.attachmentIds.length === 0
    if (seen.sessionId !== sessionId || sent) setOpen(false)
  }

  useEffect(() => {
    if (delegated || !hasPhrases) setOpen(false)
  }, [delegated, hasPhrases])

  // Bubbles step aside during a send or an open trigger menu, and stay mounted long enough to glide back into the corner.
  const spraying = open && !menuOpen && !inFlight
  const retracting = mounted && !spraying
  if (spraying && !mounted) setMounted(true)
  useEffect(() => {
    if (!retracting) return
    const timer = setTimeout(() => setMounted(false), RETRACT_MS)
    return () => clearTimeout(timer)
  }, [retracting])

  useEffect(() => () => {
    for (const timer of popTimersRef.current.values()) clearTimeout(timer)
    popTimersRef.current.clear()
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

    const promote = () => controller.promoteComposer(composerKey)
    card?.addEventListener('focusin', promote)
    card?.addEventListener('pointerdown', promote, { passive: true })
    return () => {
      observer?.disconnect()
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

  const openCorner = () => {
    if (delegated && controller.summonPresenter()) {
      setOpen(false)
      return
    }
    if (cardRef.current) setRoom(measureCornerRoom(cardRef.current))
    setOpen(true)
  }

  const enterCorner = () => {
    if (!open) hoverOpenedAtRef.current = performance.now()
    openCorner()
  }

  const toggleCorner = () => {
    if (open) {
      if (performance.now() - hoverOpenedAtRef.current >= HOVER_CLICK_GRACE_MS) setOpen(false)
      return
    }
    if (delegated && controller.dismissPresenter()) return
    openCorner()
  }

  const onBubbleClick = (phraseId: string) => {
    if (popping.has(phraseId)) return
    const result = controller.applyPhraseForComposer(composerKey, phraseId)
    if (result !== 'added') return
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

  const visibleBubbles = mounted
    ? topPhrases.filter(phrase => !applied.has(phrase.id) || popping.has(phrase.id))
    : []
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
    >
      <style>{ANCHOR_STYLES}</style>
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
                    disabled={!editable || isPopping}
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
      <button
        type="button"
        className="dqp-corner"
        data-dsh-quick-phrases-corner=""
        data-armed={open ? 'true' : undefined}
        aria-label={cornerLabel}
        aria-expanded={delegated && !open ? undefined : open}
        title={t('cornerActionsHint')}
        onMouseDown={e => e.preventDefault()}
        onPointerEnter={enterCorner}
        onClick={toggleCorner}
        onContextMenu={event => {
          event.preventDefault()
          openManager()
        }}
      />
    </div>
  )
}

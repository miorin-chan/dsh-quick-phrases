/** Glowing upper-right corner arc (`conversation.input.overlay`) and 1–4 buoyant circular icon bubbles. */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { NS } from './phrases.js'
import { appliedPhraseIds, isEditableDraft, projectDetectText } from './phrases.js'
import { MAX_CORNER_BUBBLES } from './protocol.js'
import type { QuickPhrasesController } from './store.js'
import { ANCHOR_STYLES } from './styles.js'

let nextComposerKey = 1
const POP_MS = 230
const ARCH_Y: Record<number, readonly number[]> = {
  1: [-4],
  2: [-2, -8],
  3: [0, -9, -4],
  4: [3, -6, -10, -3],
}

export type ComposerAnchorProps = PropsRuntime<'conversation.input.overlay'> & PropsLocale<typeof NS> & {
  readonly controller: QuickPhrasesController
  readonly focusComposer: () => void
}

export function ComposerAnchor({ sessionId, useInput, inputActions, t, controller, focusComposer }: ComposerAnchorProps) {
  const inputState = useInput(state => state)
  const state = useSyncExternalStore(controller.service.state.subscribe, controller.service.state.getSnapshot)
  const [armed, setArmed] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [popping, setPopping] = useState<ReadonlySet<string>>(() => new Set())
  const hostRef = useRef<HTMLDivElement | null>(null)
  const cardRef = useRef<HTMLElement | null>(null)
  const editorRef = useRef<HTMLElement | null>(null)
  const popTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const composerKeyRef = useRef(0)
  if (composerKeyRef.current === 0) composerKeyRef.current = nextComposerKey++
  const composerKey = composerKeyRef.current

  const hasDraft = inputState.draft.trim().length > 0
  const hasPhrases = state.phrases.length > 0
  const delegated = state.handoffEnabled && state.presenterCount > 0

  // Clear standalone bubbles on session switch or when a non-empty draft is sent/cleared.
  const prevStateRef = useRef({ sessionId, hasDraft })
  useEffect(() => {
    const prev = prevStateRef.current
    const reset = prev.sessionId !== sessionId || (prev.hasDraft && !hasDraft)
    prevStateRef.current = { sessionId, hasDraft }
    if (reset) setArmed(false)
  }, [sessionId, hasDraft])

  useEffect(() => {
    if (delegated || !hasPhrases) setArmed(false)
  }, [delegated, hasPhrases])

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
    observer?.observe(overlay!, { childList: true, subtree: false })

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

  const editable = isEditableDraft(inputState)
  const topPhrases = useMemo(() => state.phrases.slice(0, MAX_CORNER_BUBBLES), [state.phrases])
  const applied = useMemo(() => {
    if (!editable || topPhrases.length === 0) return new Set<string>()
    const detect = projectDetectText(editorRef.current, inputState)
    return detect === null ? new Set<string>() : new Set(appliedPhraseIds(detect, topPhrases))
  }, [editable, topPhrases, inputState])

  if (!hasPhrases) {
    return <div ref={hostRef} className="dqp-anchor-host" data-dsh-quick-phrases="" data-empty="true" />
  }

  const triggerCorner = () => {
    if (delegated) {
      if (controller.summonPresenter()) return
    }
    setArmed(true)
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

  const visibleBubbles = armed && !delegated && !menuOpen
    ? topPhrases.filter(phrase => !applied.has(phrase.id) || popping.has(phrase.id))
    : []
  const archOffsets = ARCH_Y[visibleBubbles.length] ?? ARCH_Y[4]
  const cornerLabel = delegated ? t('cornerWhaleHint') : t('cornerHint')

  return (
    <div
      ref={hostRef}
      className="dqp-anchor-host"
      data-dsh-quick-phrases=""
      data-hidden={menuOpen || undefined}
      data-delegated={delegated || undefined}
    >
      <style>{ANCHOR_STYLES}</style>
      {visibleBubbles.length > 0 && (
        <div
          className="dqp-bubble-arc"
          role="group"
          aria-label={t('heading')}
          data-dsh-quick-phrases-bubbles=""
          onMouseDown={e => { if ((e.target as HTMLElement).closest('button')) e.preventDefault() }}
        >
          {visibleBubbles.map((phrase, index) => {
            const isPopping = popping.has(phrase.id)
            const tip = phrase.displayLabel
            const fullAria = phrase.label && phrase.label !== phrase.text
              ? `${phrase.label} · ${phrase.text}`
              : phrase.text
            return (
              <Tooltip key={phrase.id} label={tip} side="top" delayMs={140} disabled={isPopping} portal>
                <span
                  className="dqp-bubble-slot"
                  style={{
                    ['--dqp-arch' as string]: `${archOffsets[index] ?? 0}px`,
                    ['--dqp-stagger' as string]: `${index * 42}ms`,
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
        data-armed={armed && !delegated ? 'true' : undefined}
        aria-label={cornerLabel}
        title={t('cornerManageHint')}
        onMouseDown={e => e.preventDefault()}
        onPointerEnter={triggerCorner}
        onClick={triggerCorner}
        onContextMenu={event => {
          event.preventDefault()
          controller.openManager({ start: 'list' })
        }}
      />
    </div>
  )
}

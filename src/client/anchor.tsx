/** Quiet waterdrop corner anchor (`conversation.input.overlay`) and minimal standalone popover. */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { IconCheckOutlineRegular, IconPlusOutlineRegular, IconSettingsOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { NS } from './phrases.js'
import { appliedPhraseIds, normalizePhraseText, projectDetectText, samePhraseText } from './phrases.js'
import type { QuickPhrasesController } from './store.js'
import { ANCHOR_STYLES } from './styles.js'

let nextComposerKey = 1

function WaterdropIcon({ filled }: { readonly filled: boolean }) {
  return (
    <svg viewBox="0 0 14 14" width="11" height="11" fill="none" aria-hidden="true">
      <path
        d="M7 1.75C7 1.75 3.15 5.95 3.15 8.55C3.15 10.68 4.87 12.25 7 12.25C9.13 12.25 10.85 10.68 10.85 8.55C10.85 5.95 7 1.75 7 1.75Z"
        fill={filled ? 'currentColor' : 'none'}
        fillOpacity={filled ? 0.18 : 0}
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      {!filled && <path d="M5.2 8.75C5.25 9.65 5.85 10.28 6.65 10.45" stroke="currentColor" strokeWidth="1.05" strokeLinecap="round" opacity="0.7" />}
    </svg>
  )
}

export type ComposerAnchorProps = PropsRuntime<'conversation.input.overlay'> & PropsLocale<typeof NS> & {
  readonly controller: QuickPhrasesController
  readonly focusComposer: () => void
}

export function ComposerAnchor({ sessionId, useInput, inputActions, t, controller, focusComposer }: ComposerAnchorProps) {
  const inputState = useInput(state => state)
  const state = useSyncExternalStore(controller.service.state.subscribe, controller.service.state.getSnapshot)
  const [open, setOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const hostRef = useRef<HTMLDivElement | null>(null)
  const cardRef = useRef<HTMLElement | null>(null)
  const editorRef = useRef<HTMLElement | null>(null)
  const composerKeyRef = useRef<number>(0)
  if (composerKeyRef.current === 0) composerKeyRef.current = nextComposerKey++
  const composerKey = composerKeyRef.current

  // Track genuine user edits after mount so switching to an existing draft never counts as fresh typing.
  const prevRevRef = useRef<number>(inputState.draftRev)
  const prevDraftRef = useRef<string>(inputState.draft)
  const prevSessionRef = useRef<string>(sessionId)
  const lastEditAtRef = useRef<number>(0)
  if (prevSessionRef.current !== sessionId) {
    prevSessionRef.current = sessionId
    prevRevRef.current = inputState.draftRev
    prevDraftRef.current = inputState.draft
    lastEditAtRef.current = 0
  } else if (inputState.draftRev !== prevRevRef.current) {
    if (inputState.draft !== prevDraftRef.current) {
      lastEditAtRef.current = inputState.draft.trim() ? Date.now() : 0
    }
    prevRevRef.current = inputState.draftRev
    prevDraftRef.current = inputState.draft
  }

  const delegated = state.handoffEnabled && state.presenterCount > 0

  useEffect(() => {
    if (delegated || menuOpen) setOpen(false)
  }, [delegated, menuOpen])

  useEffect(() => {
    setOpen(false)
  }, [sessionId])

  useLayoutEffect(() => {
    const host = hostRef.current
    const card = host?.closest<HTMLElement>('[data-composer-card]') ?? null
    const overlay = host?.closest<HTMLElement>('[data-composer-overlay]') ?? null
    const editor = card?.querySelector<HTMLElement>('[data-composer-input]') ?? null
    cardRef.current = card
    editorRef.current = editor

    const syncMenu = () => {
      setMenuOpen(overlay?.querySelector('[data-trigger-menu]') !== null)
    }
    syncMenu()

    const observer = overlay && typeof MutationObserver !== 'undefined'
      ? new MutationObserver(syncMenu)
      : null
    observer?.observe(overlay!, { childList: true, subtree: false })

    const promote = () => {
      controller.updateComposer(composerKey, {
        sessionId,
        inputState: latestInputRef.current,
        inputActions: latestActionsRef.current,
        cardElement: cardRef.current,
        editorElement: cardRef.current?.querySelector<HTMLElement>('[data-composer-input]') ?? editorRef.current,
        menuOpen: overlay?.querySelector('[data-trigger-menu]') !== null,
        lastEditAt: lastEditAtRef.current,
        focusComposer: latestFocusRef.current,
      }, true)
    }
    card?.addEventListener('focusin', promote)
    card?.addEventListener('pointerdown', promote, { passive: true })
    return () => {
      observer?.disconnect()
      card?.removeEventListener('focusin', promote)
      card?.removeEventListener('pointerdown', promote)
    }
  }, [controller, composerKey, sessionId])

  const latestInputRef = useRef(inputState)
  latestInputRef.current = inputState
  const latestActionsRef = useRef(inputActions)
  latestActionsRef.current = inputActions
  const latestFocusRef = useRef(focusComposer)
  latestFocusRef.current = focusComposer

  useLayoutEffect(() => {
    const card = hostRef.current?.closest<HTMLElement>('[data-composer-card]') ?? cardRef.current
    const editor = card?.querySelector<HTMLElement>('[data-composer-input]') ?? editorRef.current
    cardRef.current = card
    editorRef.current = editor
    return controller.registerComposer(composerKey, {
      sessionId,
      inputState: latestInputRef.current,
      inputActions: latestActionsRef.current,
      cardElement: card,
      editorElement: editor,
      menuOpen,
      lastEditAt: lastEditAtRef.current,
      focusComposer: latestFocusRef.current,
    })
  }, [controller, composerKey, sessionId])

  useLayoutEffect(() => {
    const card = hostRef.current?.closest<HTMLElement>('[data-composer-card]') ?? cardRef.current
    const editor = card?.querySelector<HTMLElement>('[data-composer-input]') ?? editorRef.current
    cardRef.current = card
    editorRef.current = editor
    controller.updateComposer(composerKey, {
      sessionId,
      inputState,
      inputActions,
      cardElement: card,
      editorElement: editor,
      menuOpen,
      lastEditAt: lastEditAtRef.current,
      focusComposer,
    }, lastEditAtRef.current > 0)
  }, [controller, composerKey, sessionId, inputState, inputActions, menuOpen, focusComposer])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (target && hostRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  const editable = inputState.phase === 'plain' && !inputState.draft.trimStart().startsWith('/')
  const applied = useMemo(() => {
    if (!editable || state.phrases.length === 0) return new Set<string>()
    const detect = projectDetectText(editorRef.current, inputState)
    return detect === null ? new Set<string>() : new Set(appliedPhraseIds(detect, state.phrases))
  }, [editable, state.phrases, inputState])

  const trimmedDraft = normalizePhraseText(inputState.draft)
  const canSaveDraft = state.writable
    && editable
    && trimmedDraft.length > 0
    && trimmedDraft.length <= 2000
    && !state.phrases.some(item => samePhraseText(item.text, trimmedDraft))

  const appliedCount = applied.size
  const anchorLabel = appliedCount > 0
    ? t('anchorApplied', { count: appliedCount })
    : delegated && state.phrases.length > 0
      ? t('anchorWhaleTitle')
      : t('anchorTitle')

  const onAnchorClick = () => {
    if (delegated) {
      if (state.phrases.length === 0) {
        controller.openManager({ start: 'add', ...(canSaveDraft ? { initialText: trimmedDraft } : {}) })
        return
      }
      if (controller.summonPresenter()) return
    }
    setOpen(current => !current)
  }

  return (
    <div
      ref={hostRef}
      className="dqp-anchor-host"
      data-dsh-quick-phrases=""
      data-hidden={menuOpen || undefined}
      data-delegated={delegated || undefined}
    >
      <style>{ANCHOR_STYLES}</style>
      {open && !delegated && !menuOpen && (
        <div
          className="dqp-popover"
          role="dialog"
          aria-label={t('heading')}
          data-dsh-quick-phrases-popover=""
          onMouseDown={e => {
            if ((e.target as HTMLElement).closest('button')) e.preventDefault()
          }}
        >
          {state.phrases.length === 0 ? (
            <div className="dqp-empty-box">{t('emptyHint')}</div>
          ) : (
            <div className="dqp-chips" role="group" aria-label={t('heading')}>
              {state.phrases.map(phrase => {
                const isApplied = applied.has(phrase.id)
                const hint = `${phrase.text}\n— ${t(isApplied ? 'appliedBadge' : 'clickToAppend')}`
                return (
                  <button
                    key={phrase.id}
                    type="button"
                    className="dqp-chip"
                    data-phrase-id={phrase.id}
                    data-applied={isApplied || undefined}
                    aria-pressed={isApplied}
                    title={hint}
                    disabled={!editable}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => {
                      controller.togglePhraseForComposer(composerKey, phrase.id)
                    }}
                  >
                    {isApplied && <IconCheckOutlineRegular size={12} aria-hidden="true" />}
                    <span className="dqp-chip-label">{phrase.displayLabel}</span>
                  </button>
                )
              })}
            </div>
          )}
          <div className="dqp-footer">
            {canSaveDraft && (
              <button
                type="button"
                className="dqp-foot-btn dqp-foot-primary"
                data-action="save-draft"
                onClick={() => {
                  setOpen(false)
                  controller.openManager({ start: 'add', initialText: trimmedDraft })
                }}
              >
                <IconPlusOutlineRegular size={12} aria-hidden="true" />
                {t('saveDraft')}
              </button>
            )}
            {state.phrases.length === 0 && state.writable && !canSaveDraft && (
              <button
                type="button"
                className="dqp-foot-btn dqp-foot-primary"
                data-action="add-first"
                onClick={() => {
                  setOpen(false)
                  controller.openManager({ start: 'add' })
                }}
              >
                <IconPlusOutlineRegular size={12} aria-hidden="true" />
                {t('addFirst')}
              </button>
            )}
            <button
              type="button"
              className="dqp-foot-btn"
              data-action="manage"
              onClick={() => {
                setOpen(false)
                controller.openManager({ start: 'list' })
              }}
            >
              <IconSettingsOutlineRegular size={12} aria-hidden="true" />
              {t('manage')}
            </button>
          </div>
        </div>
      )}
      <Tooltip label={anchorLabel} side="top" delayMs={450} disabled={open} portal>
        <button
          type="button"
          className="dqp-drop"
          data-dsh-quick-phrases-anchor=""
          data-applied={appliedCount > 0 || undefined}
          aria-label={anchorLabel}
          aria-haspopup={delegated ? undefined : 'dialog'}
          aria-expanded={delegated ? undefined : open}
          onMouseDown={e => e.preventDefault()}
          onClick={onAnchorClick}
        >
          <WaterdropIcon filled={appliedCount > 0 || open} />
          {appliedCount > 0 && <span className="dqp-drop-count">{appliedCount}</span>}
        </button>
      </Tooltip>
    </div>
  )
}

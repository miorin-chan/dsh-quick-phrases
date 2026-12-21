/** Shared reactive controller backing the corner anchor, manager modal, settings page, and `quickPhrases` v1 service. */

import type { InputActions, InputState } from '@deepseek-ai/dsh-client-ui-conversation/client'
import {
  appliedPhraseIds, findPhraseSpan, planAppendPhrase, planRemovePhrase, projectDetectText,
  sanitizePhrases, type QuickPhrasesForm,
} from './phrases.js'
import type {
  ActiveComposerSnapshot, OpenManagerOptions, PhraseToggleResult, QuickPhraseItem,
  QuickPhrasesPresenter, QuickPhrasesServiceV1, QuickPhrasesStateSnapshot, ReadableSource,
} from './protocol.js'

export interface MountedComposer {
  readonly sessionId: string
  readonly inputState: InputState
  readonly inputActions: InputActions
  readonly cardElement: HTMLElement | null
  readonly editorElement: HTMLElement | null
  readonly menuOpen: boolean
  readonly lastEditAt: number
  readonly focusComposer: () => void
}

export interface ManagerDialogRequest {
  readonly start: 'list' | 'add'
  readonly initialText?: string
}

export interface QuickPhrasesController {
  readonly form: QuickPhrasesForm
  readonly service: QuickPhrasesServiceV1
  readonly dialog: ReadableSource<ManagerDialogRequest | null>
  openManager(options?: OpenManagerOptions): void
  closeManager(): void
  registerComposer(key: number, entry: MountedComposer): () => void
  updateComposer(key: number, entry: MountedComposer, promote?: boolean): void
  summonPresenter(): boolean
  togglePhraseForComposer(key: number, phraseId: string): PhraseToggleResult
  dispose(): void
}

const EMPTY_COMPOSER: ActiveComposerSnapshot = {
  sessionId: null,
  hasDraft: false,
  draft: '',
  draftRev: 0,
  lastEditAt: 0,
  editable: false,
  menuOpen: false,
  appliedIds: [],
  cardElement: null,
}

function sameStringArray(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

function samePhrases(a: readonly QuickPhraseItem[], b: readonly QuickPhraseItem[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i].id !== b[i].id || a[i].label !== b[i].label || a[i].text !== b[i].text) return false
  }
  return true
}

function isEditableDraft(state: InputState): boolean {
  return state.phase === 'plain' && !state.draft.trimStart().startsWith('/')
}

function createObservable<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set(next: T) {
      value = next
      for (const listener of [...listeners]) listener()
    },
    source: {
      getSnapshot: () => value,
      subscribe: (listener: () => void) => {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    } satisfies ReadableSource<T>,
    clear() { listeners.clear() },
  }
}

export function createQuickPhrasesController(form: QuickPhrasesForm): QuickPhrasesController {
  let disposed = false
  const composers = new Map<number, MountedComposer>()
  let preferredComposerKey: number | null = null
  const presenters = new Map<symbol, QuickPhrasesPresenter>()

  const readState = (): QuickPhrasesStateSnapshot => {
    const snap = form.getSnapshot()
    const ready = snap.status === 'ready' && snap.revision !== undefined
    return {
      phrases: sanitizePhrases(snap.value?.phrases),
      handoffEnabled: snap.value?.handoffToWhalePost ?? true,
      writable: ready && snap.writable,
      presenterCount: presenters.size,
    }
  }

  const stateStore = createObservable<QuickPhrasesStateSnapshot>(readState())
  const composerStore = createObservable<ActiveComposerSnapshot>(EMPTY_COMPOSER)
  const dialogStore = createObservable<ManagerDialogRequest | null>(null)

  const pickActiveComposer = (): MountedComposer | null => {
    if (preferredComposerKey !== null) {
      const preferred = composers.get(preferredComposerKey)
      if (preferred) return preferred
    }
    let last: MountedComposer | null = null
    for (const entry of composers.values()) last = entry
    return last
  }

  const recomputeComposer = () => {
    if (disposed) return
    const active = pickActiveComposer()
    const phrases = stateStore.get().phrases
    const next: ActiveComposerSnapshot = !active ? EMPTY_COMPOSER : (() => {
      const editable = isEditableDraft(active.inputState)
      const detectText = editable ? projectDetectText(active.editorElement, active.inputState) : null
      const applied = detectText !== null ? appliedPhraseIds(detectText, phrases) : []
      return {
        sessionId: active.sessionId,
        hasDraft: active.inputState.draft.trim().length > 0,
        draft: active.inputState.draft,
        draftRev: active.inputState.draftRev,
        lastEditAt: active.lastEditAt,
        editable,
        menuOpen: active.menuOpen,
        appliedIds: applied,
        cardElement: active.cardElement,
      }
    })()

    const prev = composerStore.get()
    if (
      prev.sessionId === next.sessionId
      && prev.hasDraft === next.hasDraft
      && prev.draft === next.draft
      && prev.draftRev === next.draftRev
      && prev.lastEditAt === next.lastEditAt
      && prev.editable === next.editable
      && prev.menuOpen === next.menuOpen
      && prev.cardElement === next.cardElement
      && sameStringArray(prev.appliedIds, next.appliedIds)
    ) {
      return
    }
    composerStore.set(next)
  }

  const recomputeState = () => {
    if (disposed) return
    const next = readState()
    const prev = stateStore.get()
    const changed = prev.handoffEnabled !== next.handoffEnabled
      || prev.writable !== next.writable
      || prev.presenterCount !== next.presenterCount
      || !samePhrases(prev.phrases, next.phrases)
    if (changed) {
      stateStore.set(next)
      recomputeComposer()
    }
  }

  const unsubscribeForm = form.subscribe(recomputeState)

  const applyToggle = (target: MountedComposer | null, phraseId: string): PhraseToggleResult => {
    if (disposed || !target) return 'noop'
    const phrase = stateStore.get().phrases.find(item => item.id === phraseId)
    if (!phrase || !isEditableDraft(target.inputState)) return 'noop'
    const detectText = projectDetectText(target.editorElement, target.inputState)
    if (detectText === null) return 'noop'

    const existing = findPhraseSpan(detectText, phrase.text)
    const plan = existing ? planRemovePhrase(detectText, phrase.text) : planAppendPhrase(detectText, phrase.text)
    if (!plan) return 'noop'

    const outcome: PhraseToggleResult = existing ? 'removed' : 'added'
    const span = { start: plan.start, end: plan.end, draftRev: target.inputState.draftRev }
    let applied = false
    try {
      applied = target.inputActions.insertText(plan.replacement, span) === true
    } catch {
      applied = false
    }
    if (!applied && !existing && detectText.trim() === '' && target.inputState.occurrences.length === 0) {
      try {
        target.inputActions.setDraft(plan.replacement)
        applied = true
      } catch {
        applied = false
      }
    }
    if (!applied) return 'noop'
    try { target.focusComposer() } catch {}
    return outcome
  }

  const openManager = (options?: OpenManagerOptions) => {
    if (disposed) return
    dialogStore.set({
      start: options?.start ?? 'list',
      ...(options?.initialText !== undefined ? { initialText: options.initialText } : {}),
    })
  }

  const closeManager = () => {
    if (disposed) return
    if (dialogStore.get() !== null) dialogStore.set(null)
  }

  const summonPresenter = (): boolean => {
    if (disposed) return false
    const state = stateStore.get()
    if (!state.handoffEnabled || presenters.size === 0) return false
    const latest = [...presenters.values()].at(-1)
    if (!latest) return false
    try {
      latest.onSummon()
      return true
    } catch {
      return false
    }
  }

  const service: QuickPhrasesServiceV1 = {
    version: 1,
    state: stateStore.source,
    composer: composerStore.source,
    togglePhrase: phraseId => applyToggle(pickActiveComposer(), phraseId),
    openManager,
    registerPresenter(presenter) {
      if (disposed || !presenter || typeof presenter.onSummon !== 'function') return () => {}
      const token = Symbol(presenter.id || 'presenter')
      presenters.set(token, presenter)
      recomputeState()
      return () => {
        if (!presenters.delete(token)) return
        recomputeState()
      }
    },
  }

  return {
    form,
    service,
    dialog: dialogStore.source,
    openManager,
    closeManager,
    registerComposer(key, entry) {
      if (disposed) return () => {}
      composers.set(key, entry)
      preferredComposerKey = key
      recomputeComposer()
      return () => {
        if (!composers.delete(key)) return
        if (preferredComposerKey === key) preferredComposerKey = null
        recomputeComposer()
      }
    },
    updateComposer(key, entry, promote = false) {
      if (disposed) return
      composers.set(key, entry)
      if (promote || preferredComposerKey === null) preferredComposerKey = key
      recomputeComposer()
    },
    summonPresenter,
    togglePhraseForComposer(key, phraseId) {
      const target = composers.get(key) ?? pickActiveComposer()
      if (composers.has(key)) preferredComposerKey = key
      return applyToggle(target, phraseId)
    },
    dispose() {
      if (disposed) return
      disposed = true
      unsubscribeForm()
      composers.clear()
      presenters.clear()
      dialogStore.set(null)
      stateStore.clear()
      composerStore.clear()
      dialogStore.clear()
    },
  }
}

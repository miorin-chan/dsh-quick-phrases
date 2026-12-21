/** Shared reactive controller backing the glowing corner anchor, manager modal, settings page, and `quickPhrases` v1 service. */

import type { InputActions, InputState } from '@deepseek-ai/dsh-client-ui-conversation/client'
import {
  appliedPhraseIds, findPhraseSpan, isEditableDraft, planAppendPhrase, projectDetectText,
  sanitizePhrases, type QuickPhrasesForm,
} from './phrases.js'
import type {
  ActiveComposerSnapshot, OpenManagerOptions, PhraseApplyResult, QuickPhraseItem,
  QuickPhrasesPresenter, QuickPhrasesServiceV1, QuickPhrasesStateSnapshot, ReadableSource,
} from './protocol.js'

export interface MountedComposer {
  readonly sessionId: string
  readonly inputState: InputState
  readonly inputActions: InputActions
  readonly cardElement: HTMLElement | null
  readonly editorElement: HTMLElement | null
  readonly menuOpen: boolean
  readonly focusComposer: () => void
}

export interface ManagerDialogRequest {
  readonly start: 'list' | 'add'
}

export interface QuickPhrasesController {
  readonly form: QuickPhrasesForm
  readonly service: QuickPhrasesServiceV1
  readonly dialog: ReadableSource<ManagerDialogRequest | null>
  openManager(options?: OpenManagerOptions): void
  closeManager(): void
  syncComposer(key: number, entry: MountedComposer, promote?: boolean): void
  promoteComposer(key: number): void
  removeComposer(key: number): void
  summonPresenter(): boolean
  dismissPresenter(): boolean
  applyPhraseForComposer(key: number, phraseId: string): PhraseApplyResult
  dispose(): void
}

const EMPTY_COMPOSER: ActiveComposerSnapshot = {
  sessionId: null,
  hasDraft: false,
  draftRev: 0,
  editable: false,
  menuOpen: false,
  appliedIds: [],
  cardElement: null,
}

const sameStrings = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((v, i) => v === b[i])

const samePhrases = (a: readonly QuickPhraseItem[], b: readonly QuickPhraseItem[]) =>
  a.length === b.length && a.every((v, i) =>
    v.id === b[i].id && v.icon === b[i].icon && v.label === b[i].label && v.text === b[i].text,
  )

const sameComposer = (a: ActiveComposerSnapshot, b: ActiveComposerSnapshot) =>
  a.sessionId === b.sessionId
  && a.hasDraft === b.hasDraft
  && a.draftRev === b.draftRev
  && a.editable === b.editable
  && a.menuOpen === b.menuOpen
  && a.cardElement === b.cardElement
  && sameStrings(a.appliedIds, b.appliedIds)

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
      subscribe(listener: () => void) {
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
    let next = EMPTY_COMPOSER
    if (active) {
      const editable = isEditableDraft(active.inputState)
      const detectText = editable ? projectDetectText(active.editorElement, active.inputState) : null
      next = {
        sessionId: active.sessionId,
        hasDraft: active.inputState.draft.trim().length > 0,
        draftRev: active.inputState.draftRev,
        editable,
        menuOpen: active.menuOpen,
        appliedIds: detectText !== null ? appliedPhraseIds(detectText, stateStore.get().phrases) : [],
        cardElement: active.cardElement,
      }
    }
    if (!sameComposer(composerStore.get(), next)) composerStore.set(next)
  }

  const recomputeState = () => {
    if (disposed) return
    const next = readState()
    const prev = stateStore.get()
    if (
      prev.handoffEnabled === next.handoffEnabled
      && prev.writable === next.writable
      && prev.presenterCount === next.presenterCount
      && samePhrases(prev.phrases, next.phrases)
    ) return
    stateStore.set(next)
    recomputeComposer()
  }

  const unsubscribeForm = form.subscribe(recomputeState)

  const applyPhrase = (target: MountedComposer | null, phraseId: string): PhraseApplyResult => {
    if (disposed || !target) return 'noop'
    const phrase = stateStore.get().phrases.find(item => item.id === phraseId)
    if (!phrase || !isEditableDraft(target.inputState)) return 'noop'
    const detectText = projectDetectText(target.editorElement, target.inputState)
    if (detectText === null || findPhraseSpan(detectText, phrase.text) !== null) return 'noop'

    const plan = planAppendPhrase(detectText, phrase.text)
    if (!plan) return 'noop'

    const span = { start: plan.start, end: plan.end, draftRev: target.inputState.draftRev }
    try {
      if (target.inputActions.insertText(plan.replacement, span) !== true) return 'noop'
    } catch {
      return 'noop'
    }
    try { target.focusComposer() } catch {}
    return 'added'
  }

  const openManager = (options?: OpenManagerOptions) => {
    if (disposed) return
    dialogStore.set({ start: options?.start ?? 'list' })
  }

  const closeManager = () => {
    if (!disposed && dialogStore.get() !== null) dialogStore.set(null)
  }

  const askPresenter = (ask: (presenter: QuickPhrasesPresenter) => boolean): boolean => {
    if (disposed || !stateStore.get().handoffEnabled) return false
    const latest = [...presenters.values()].at(-1)
    if (!latest) return false
    try {
      return ask(latest)
    } catch {
      return false
    }
  }

  const service: QuickPhrasesServiceV1 = {
    version: 1,
    state: stateStore.source,
    composer: composerStore.source,
    applyPhrase: phraseId => applyPhrase(pickActiveComposer(), phraseId),
    openManager,
    registerPresenter(presenter) {
      if (disposed || !presenter || typeof presenter.onSummon !== 'function') return () => {}
      const token = Symbol(presenter.id || 'presenter')
      presenters.set(token, presenter)
      recomputeState()
      return () => {
        if (presenters.delete(token)) recomputeState()
      }
    },
  }

  return {
    form,
    service,
    dialog: dialogStore.source,
    openManager,
    closeManager,
    syncComposer(key, entry, promote = false) {
      if (disposed) return
      composers.set(key, entry)
      if (promote || preferredComposerKey === null) preferredComposerKey = key
      recomputeComposer()
    },
    promoteComposer(key) {
      if (disposed || !composers.has(key) || preferredComposerKey === key) return
      preferredComposerKey = key
      recomputeComposer()
    },
    removeComposer(key) {
      if (!composers.delete(key)) return
      if (preferredComposerKey === key) preferredComposerKey = null
      recomputeComposer()
    },
    summonPresenter: () => askPresenter(presenter => presenter.onSummon() !== false),
    dismissPresenter: () => askPresenter(presenter => presenter.onDismiss?.() === true),
    applyPhraseForComposer(key, phraseId) {
      const target = composers.get(key) ?? pickActiveComposer()
      if (composers.has(key)) preferredComposerKey = key
      return applyPhrase(target, phraseId)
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

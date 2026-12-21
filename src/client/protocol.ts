/** Versioned client service protocol (`quickPhrases` v1) for optional companion presenters such as Whale post. */

import type { PhraseIconId } from './icons.js'

export const QUICK_PHRASES_SERVICE = 'quickPhrases' as const
export const MAX_CORNER_BUBBLES = 4

/** Structural observable snapshot contract (compatible with DSH HostObservable). */
export interface ReadableSource<T> {
  getSnapshot(): T
  subscribe(listener: () => void): () => void
}

export interface QuickPhraseRecord {
  readonly id: string
  readonly icon?: string
  readonly label?: string
  readonly text: string
}

export interface QuickPhraseItem {
  readonly id: string
  readonly icon: PhraseIconId
  readonly iconPaths: readonly string[]
  readonly label: string
  readonly displayLabel: string
  readonly text: string
}

export interface QuickPhrasesStateSnapshot {
  readonly phrases: readonly QuickPhraseItem[]
  readonly handoffEnabled: boolean
  readonly writable: boolean
  readonly presenterCount: number
}

export interface ActiveComposerSnapshot {
  readonly sessionId: string | null
  readonly hasDraft: boolean
  readonly draftRev: number
  readonly editable: boolean
  readonly menuOpen: boolean
  readonly appliedIds: readonly string[]
  readonly cardElement: HTMLElement | null
}

export interface QuickPhrasesPresenter {
  readonly id: string
  onSummon(): boolean | void
  /** Put away whatever the corner called up; returns false when nothing of the kind is out. */
  onDismiss?(): boolean
}

export type PhraseApplyResult = 'added' | 'noop'

export interface OpenManagerOptions {
  readonly start?: 'list' | 'add'
}

export interface QuickPhrasesServiceV1 {
  readonly version: 1
  readonly state: ReadableSource<QuickPhrasesStateSnapshot>
  readonly composer: ReadableSource<ActiveComposerSnapshot>
  applyPhrase(phraseId: string): PhraseApplyResult
  openManager(options?: OpenManagerOptions): void
  registerPresenter(presenter: QuickPhrasesPresenter): () => void
}

function isReadable(value: unknown): value is ReadableSource<unknown> {
  return typeof value === 'object' && value !== null
    && typeof (value as Record<string, unknown>).getSnapshot === 'function'
    && typeof (value as Record<string, unknown>).subscribe === 'function'
}

export function isQuickPhrasesServiceV1(value: unknown): value is QuickPhrasesServiceV1 {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return record.version === 1
    && isReadable(record.state)
    && isReadable(record.composer)
    && typeof record.applyPhrase === 'function'
    && typeof record.openManager === 'function'
    && typeof record.registerPresenter === 'function'
}

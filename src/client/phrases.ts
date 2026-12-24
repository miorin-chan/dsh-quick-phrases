/** Pure phrase normalization, ConfigForm persistence, detect-coordinate projection, and undoable draft append math. */

import type { InputState } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import { phraseIconPaths, resolvePhraseIcon } from './icons.js'
import type { QuickPhraseItem, QuickPhraseRecord } from './protocol.js'

type DraftOccurrence = InputState['occurrences'][number]

export const NS = 'dsh-quick-phrases'
export const PACKAGE_NAME = `@miorin/${NS}` as const

export const APPEARANCES = ['subtle', 'luminous'] as const
export type QuickPhrasesAppearance = (typeof APPEARANCES)[number]
export const DEFAULT_APPEARANCE: QuickPhrasesAppearance = 'subtle'

export function isQuickPhrasesAppearance(value: unknown): value is QuickPhrasesAppearance {
  return value === 'subtle' || value === 'luminous'
}

export function resolveAppearance(raw: unknown): QuickPhrasesAppearance {
  return isQuickPhrasesAppearance(raw) ? raw : DEFAULT_APPEARANCE
}

export interface QuickPhrasesConfig {
  readonly phrases?: readonly QuickPhraseRecord[]
  readonly appearance?: QuickPhrasesAppearance
  readonly handoffToWhalePost?: boolean
}

export type QuickPhrasesForm = ConfigForm<QuickPhrasesConfig>
export type SaveResult = 'ok' | 'saveFailed' | 'conflict' | 'readOnly' | 'duplicate' | 'invalid'

export const MAX_LABEL_LEN = 48
export const MAX_TEXT_LEN = 2000
export const MAX_PHRASES = 60
export const ATOMIC_CHAR = '\uFFFC'

const WIDE_CHAR_RE =
  /[\u1100-\u115f\u2e80-\u303e\u3040-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua960-\ua97c\uac00-\ud7a3\uf900-\ufaff\ufe10-\ufe19\ufe30-\ufe6f\uff01-\uff60\uffe0-\uffe6]/
const CJK_BOUNDARY_PUNCT_RE = /[。！？；，、：）》」』】]/

/** Trim and normalize line endings; internal paragraphs stay intact. */
export function normalizePhraseText(raw: string): string {
  return raw.replace(/\r\n?/g, '\n').trim()
}

export function normalizePhraseLabel(raw: string | undefined): string {
  return (raw ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL_LEN)
}

export function isEditableDraft(state: Pick<InputState, 'phase' | 'draft'>): boolean {
  return state.phase === 'plain' && !state.draft.trimStart().startsWith('/')
}

/** Visual column width (CJK/fullwidth = 2, Latin/digits = 1) for compact labels. */
export function visualWidth(text: string): number {
  let cols = 0
  for (const ch of text) cols += WIDE_CHAR_RE.test(ch) ? 2 : 1
  return cols
}

export function deriveDisplayLabel(text: string, label?: string, maxCols = 24): string {
  const explicit = normalizePhraseLabel(label)
  if (explicit) return explicit
  const firstLine = normalizePhraseText(text)
    .split('\n')
    .map(line => line.replace(/\s+/g, ' ').trim())
    .find(Boolean) ?? ''
  if (visualWidth(firstLine) <= maxCols) return firstLine
  let out = ''
  let cols = 0
  const budget = Math.max(4, maxCols - 1)
  for (const ch of firstLine) {
    const w = WIDE_CHAR_RE.test(ch) ? 2 : 1
    if (cols + w > budget) break
    out += ch
    cols += w
  }
  return `${out.trimEnd()}…`
}

export function makePhraseId(existing: readonly Pick<QuickPhraseRecord, 'id'>[]): string {
  const taken = new Set(existing.map(item => item.id))
  for (let i = 0; i < 8; i++) {
    const id = typeof crypto?.randomUUID === 'function'
      ? `qp-${crypto.randomUUID().slice(0, 8)}`
      : `qp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    if (!taken.has(id)) return id
  }
  let n = existing.length + 1
  while (taken.has(`qp-${n}`)) n += 1
  return `qp-${n}`
}

export function sanitizePhrases(raw: readonly QuickPhraseRecord[] | undefined): QuickPhraseItem[] {
  if (!Array.isArray(raw)) return []
  const seenIds = new Set<string>()
  const out: QuickPhraseItem[] = []
  for (let i = 0; i < raw.length && out.length < MAX_PHRASES; i++) {
    const entry = raw[i]
    if (!entry || typeof entry !== 'object') continue
    const text = typeof entry.text === 'string' ? normalizePhraseText(entry.text).slice(0, MAX_TEXT_LEN) : ''
    if (!text) continue
    const rawId = typeof entry.id === 'string' ? entry.id.trim().slice(0, 64) : ''
    const id = rawId && !seenIds.has(rawId) ? rawId : `qp-${i + 1}`
    if (seenIds.has(id)) continue
    seenIds.add(id)
    const icon = resolvePhraseIcon(entry.icon, out.length)
    const label = normalizePhraseLabel(typeof entry.label === 'string' ? entry.label : undefined)
    out.push({ id, icon, iconPaths: phraseIconPaths(icon), label, displayLabel: deriveDisplayLabel(text, label), text })
  }
  return out
}

export function serializePhrase(item: QuickPhraseRecord, fallbackIndex = 0): QuickPhraseRecord {
  const icon = resolvePhraseIcon(item.icon, fallbackIndex)
  const label = normalizePhraseLabel(item.label)
  const text = normalizePhraseText(item.text).slice(0, MAX_TEXT_LEN)
  return label ? { id: item.id, icon, label, text } : { id: item.id, icon, text }
}

/**
 * Pure fallback detect-text projection derived from clipboard `draft` and `occurrences`
 * when no mounted contenteditable editor is available (e.g. unit tests).
 * Each reference occurrence collapses to one ATOMIC_CHAR (`U+FFFC`).
 */
export function clipboardToDetectFallback(draft: string, occurrences: readonly DraftOccurrence[] = []): string {
  if (occurrences.length === 0) return draft
  let out = ''
  let cursor = 0
  for (const occ of [...occurrences].sort((a, b) => a.offset - b.offset)) {
    if (occ.offset < cursor || occ.offset + occ.length > draft.length) return draft
    out += `${draft.slice(cursor, occ.offset)}${ATOMIC_CHAR}`
    cursor = occ.offset + occ.length
  }
  return out + draft.slice(cursor)
}

function matchesClipboardFragments(parts: readonly string[], draft: string): boolean {
  if (parts.length === 1) return parts[0] === draft
  if (!draft.startsWith(parts[0])) return false
  let cursor = parts[0].length
  for (let i = 1; i < parts.length; i++) {
    if (!draft.startsWith('> ', cursor)) return false
    const next = i === parts.length - 1
      ? draft.length - parts[i].length
      : draft.indexOf(`${parts[i]}> `, cursor + 2)
    if (next < cursor + 2 || !draft.startsWith(parts[i], next)) return false
    cursor = next + parts[i].length
  }
  return true
}

/**
 * Read-only DOM projection of DSH's composer contenteditable into detect coordinates
 * (each chip/quote occupies one U+FFFC atom), matching DSH 0.3.0-rc.4 without Lexical internals.
 */
export function projectDetectText(
  editor: HTMLElement | null | undefined,
  state: Pick<InputState, 'draft' | 'occurrences' | 'phase'>,
): string | null {
  if (state.phase !== 'plain') return null
  if (!editor || !editor.isContentEditable) return clipboardToDetectFallback(state.draft, state.occurrences)
  if (editor.hasAttribute('data-composer-composing')) return null

  let text = ''
  let refIndex = 0
  const fragments = ['']
  const append = (value: string) => { fragments[fragments.length - 1] += value }

  const visit = (node: Node): boolean => {
    if (node.nodeType === 3) {
      const data = node.nodeValue ?? ''
      text += data
      append(data)
      return true
    }
    if (node.nodeType !== 1) return false
    const el = node as HTMLElement
    if (el.matches('[data-composer-chip]')) {
      const ref = state.occurrences[refIndex++]
      if (!ref || state.draft.slice(ref.offset, ref.offset + ref.length) !== ref.clipboardText) return false
      text += ATOMIC_CHAR
      append(ref.clipboardText)
    } else if (el.matches('[data-composer-quote]')) {
      text += ATOMIC_CHAR
      fragments.push('')
    } else if (el.matches('[data-composer-text-ref]')) {
      const value = el.textContent ?? ''
      text += ATOMIC_CHAR.repeat(value.length)
      append(value)
    } else if (el.tagName === 'BR') {
      if (el.nextSibling) { text += '\n'; append('\n') }
    } else if (el.matches('[contenteditable=false],[data-composer-command],[data-lexical-decorator]')) {
      return false
    } else {
      for (const child of Array.from(el.childNodes)) {
        if (!visit(child)) return false
      }
    }
    return true
  }

  const blocks = Array.from(editor.childNodes)
  for (let i = 0; i < blocks.length; i++) {
    if (i > 0) { text += '\n'; append('\n') }
    if (!visit(blocks[i])) return clipboardToDetectFallback(state.draft, state.occurrences)
  }
  return refIndex === state.occurrences.length && matchesClipboardFragments(fragments, state.draft)
    ? text
    : clipboardToDetectFallback(state.draft, state.occurrences)
}

export interface DetectEditPlan {
  readonly start: number
  readonly end: number
  readonly replacement: string
}

function isLineBoundary(text: string, idx: number, dir: -1 | 1): boolean {
  let i = dir === -1 ? idx - 1 : idx
  while (i >= 0 && i < text.length && (text[i] === ' ' || text[i] === '\t')) i += dir
  return i < 0 || i >= text.length || text[i] === '\n'
}

/**
 * Locate the last boundary-aligned occurrence of `phraseText` in `detectText`.
 * Derives applied status directly from draft content so `⌘Z` cleanly restores popped bubbles.
 */
export function findPhraseSpan(detectText: string, phraseText: string): { readonly start: number; readonly end: number } | null {
  const needle = normalizePhraseText(phraseText)
  if (!needle || detectText.length < needle.length) return null

  for (let pos = detectText.lastIndexOf(needle); pos !== -1; pos = pos === 0 ? -1 : detectText.lastIndexOf(needle, pos - 1)) {
    const end = pos + needle.length
    if (isLineBoundary(detectText, pos, -1) && isLineBoundary(detectText, end, 1)) {
      return { start: pos, end }
    }
  }

  const trimmedEnd = detectText.trimEnd()
  if (!trimmedEnd.endsWith(needle)) return null
  const start = trimmedEnd.length - needle.length
  const prev = start > 0 ? trimmedEnd[start - 1] : ''
  const softStart = start === 0 || prev === '\n' || prev === ' ' || prev === '\t'
    || prev === ATOMIC_CHAR || CJK_BOUNDARY_PUNCT_RE.test(prev)
  return softStart ? { start, end: trimmedEnd.length } : null
}

/** Plan a single atomic detect-coordinate edit that appends `phraseText` to the end of the draft. */
export function planAppendPhrase(detectText: string, phraseText: string): DetectEditPlan | null {
  const needle = normalizePhraseText(phraseText)
  if (!needle) return null
  if (detectText.trim() === '') return { start: 0, end: detectText.length, replacement: needle }
  const newlines = ((/\s*$/.exec(detectText)?.[0] ?? '').match(/\n/g) ?? []).length
  const sep = newlines >= 2 ? '' : '\n'.repeat(2 - newlines)
  return { start: detectText.length, end: detectText.length, replacement: `${sep}${needle}` }
}

export function appliedPhraseIds(detectText: string, phrases: readonly QuickPhraseItem[]): string[] {
  if (!detectText.trim() || phrases.length === 0) return []
  return phrases.filter(phrase => findPhraseSpan(detectText, phrase.text) !== null).map(phrase => phrase.id)
}

type JsonFieldValue = string | number | boolean | null | JsonFieldValue[] | { [key: string]: JsonFieldValue }

async function saveField<K extends keyof QuickPhrasesConfig>(
  form: QuickPhrasesForm,
  field: K,
  value: JsonFieldValue,
  revision: number,
): Promise<SaveResult> {
  const live = form.getSnapshot()
  if (!live.writable || live.status !== 'ready') return 'readOnly'
  if (live.revision !== revision) return 'conflict'
  try {
    const ok = await form.mutate([{ op: 'set', path: [field], value }], revision)
    if (ok) return 'ok'
    return form.getSnapshot().revision !== revision ? 'conflict' : 'saveFailed'
  } catch {
    return 'saveFailed'
  }
}

export async function savePhrases(
  form: QuickPhrasesForm,
  next: readonly QuickPhraseRecord[],
  revision: number,
): Promise<SaveResult> {
  const normalized: JsonFieldValue[] = []
  const seenTexts = new Set<string>()
  for (let i = 0; i < next.length; i++) {
    const serialized = serializePhrase(next[i], i)
    if (!serialized.text) return 'invalid'
    if (seenTexts.has(serialized.text)) return 'duplicate'
    seenTexts.add(serialized.text)
    normalized.push({
      id: serialized.id,
      text: serialized.text,
      ...(serialized.label !== undefined ? { label: serialized.label } : {}),
      ...(serialized.icon !== undefined ? { icon: serialized.icon } : {}),
    })
  }
  return saveField(form, 'phrases', normalized, revision)
}

export function saveAppearance(
  form: QuickPhrasesForm,
  appearance: QuickPhrasesAppearance,
  revision: number,
): Promise<SaveResult> {
  if (!isQuickPhrasesAppearance(appearance)) return Promise.resolve('invalid')
  return saveField(form, 'appearance', appearance, revision)
}

export function saveHandoff(form: QuickPhrasesForm, enabled: boolean, revision: number): Promise<SaveResult> {
  return saveField(form, 'handoffToWhalePost', enabled, revision)
}

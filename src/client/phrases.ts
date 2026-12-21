/** Pure phrase normalization, ConfigForm persistence, detect-coordinate projection, and undoable draft append/retract math. */

import type { InputState } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { QuickPhraseItem, QuickPhraseRecord } from './protocol.js'

type DraftOccurrence = InputState['occurrences'][number]

export const NS = 'dsh-quick-phrases'
export const PACKAGE_NAME = `@miorin/${NS}` as const

export interface QuickPhrasesConfig {
  readonly phrases?: readonly QuickPhraseRecord[]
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

/** Trim and collapse outer newlines; internal paragraphs stay intact. */
export function normalizePhraseText(raw: string): string {
  return raw.replace(/\r\n?/g, '\n').trim()
}

export function normalizePhraseLabel(raw: string | undefined): string {
  return (raw ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL_LEN)
}

/** Visual column width (CJK/fullwidth = 2, Latin/digits = 1) for compact pill labels. */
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
    .find(line => line.length > 0) ?? ''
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
  for (let attempt = 0; attempt < 16; attempt++) {
    const raw = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `qp-${crypto.randomUUID().slice(0, 8)}`
      : `qp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    if (!taken.has(raw)) return raw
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
    const label = normalizePhraseLabel(typeof entry.label === 'string' ? entry.label : undefined)
    out.push({ id, label, displayLabel: deriveDisplayLabel(text, label), text })
  }
  return out
}

export function serializePhrase(item: QuickPhraseRecord): QuickPhraseRecord {
  const label = normalizePhraseLabel(item.label)
  const text = normalizePhraseText(item.text).slice(0, MAX_TEXT_LEN)
  return label ? { id: item.id, label, text } : { id: item.id, text }
}

/**
 * Pure fallback detect-text projection derived from clipboard `draft` and `occurrences`
 * when no mounted contenteditable editor is available (e.g. unit tests).
 * Each reference occurrence collapses to one ATOMIC_CHAR (`U+FFFC`).
 */
export function clipboardToDetectFallback(draft: string, occurrences: readonly DraftOccurrence[] = []): string {
  if (occurrences.length === 0) return draft
  const sorted = [...occurrences].sort((a, b) => a.offset - b.offset)
  let out = ''
  let cursor = 0
  for (const occ of sorted) {
    if (occ.offset < cursor || occ.offset + occ.length > draft.length) return draft
    out += draft.slice(cursor, occ.offset)
    out += ATOMIC_CHAR
    cursor = occ.offset + occ.length
  }
  out += draft.slice(cursor)
  return out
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
 * (each chip/quote occupies one U+FFFC atom). Mirrors the verified `dsh-draft-glossary`
 * approach for DSH 0.3.0-rc.4 without ever touching Lexical internals.
 */
export function projectDetectText(editor: HTMLElement | null | undefined, state: Pick<InputState, 'draft' | 'occurrences' | 'phase'>): string | null {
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
  if (refIndex !== state.occurrences.length || !matchesClipboardFragments(fragments, state.draft)) {
    return clipboardToDetectFallback(state.draft, state.occurrences)
  }
  return text
}

export interface DetectEditPlan {
  readonly start: number
  readonly end: number
  readonly replacement: string
}

function isLineStartBoundary(text: string, idx: number): boolean {
  let i = idx - 1
  while (i >= 0 && (text[i] === ' ' || text[i] === '\t')) i -= 1
  return i < 0 || text[i] === '\n'
}

function isLineEndBoundary(text: string, idx: number): boolean {
  let i = idx
  while (i < text.length && (text[i] === ' ' || text[i] === '\t')) i += 1
  return i >= text.length || text[i] === '\n'
}

function isSoftStartBoundary(text: string, idx: number): boolean {
  if (idx === 0) return true
  const prev = text[idx - 1]
  return prev === '\n' || prev === ' ' || prev === '\t' || prev === ATOMIC_CHAR || CJK_BOUNDARY_PUNCT_RE.test(prev)
}

/**
 * Locate the last boundary-aligned occurrence of `phraseText` in `detectText`.
 * Prefers a standalone paragraph/line match, then falls back to an end-of-draft soft match.
 */
export function findPhraseSpan(detectText: string, phraseText: string): { readonly start: number; readonly end: number } | null {
  const needle = normalizePhraseText(phraseText)
  if (!needle || detectText.length < needle.length) return null

  let pos = detectText.lastIndexOf(needle)
  while (pos !== -1) {
    const end = pos + needle.length
    if (isLineStartBoundary(detectText, pos) && isLineEndBoundary(detectText, end)) {
      return { start: pos, end }
    }
    pos = pos === 0 ? -1 : detectText.lastIndexOf(needle, pos - 1)
  }

  // Fallback: match at the very end of the draft (modulo trailing whitespace) on a soft boundary.
  const trimmedEnd = detectText.trimEnd()
  if (trimmedEnd.endsWith(needle)) {
    const start = trimmedEnd.length - needle.length
    if (isSoftStartBoundary(trimmedEnd, start)) {
      return { start, end: trimmedEnd.length }
    }
  }
  return null
}

/** Return the separator to put before an appended phrase so at most one blank line divides paragraphs. */
export function separatorForAppend(detectText: string): string {
  const tail = /\s*$/.exec(detectText)?.[0] ?? ''
  const newlines = (tail.match(/\n/g) ?? []).length
  if (newlines === 0) return '\n\n'
  return newlines >= 2 ? '' : '\n'
}

/** Plan a single atomic detect-coordinate edit that appends `phraseText` to the end of the draft. */
export function planAppendPhrase(detectText: string, phraseText: string): DetectEditPlan | null {
  const needle = normalizePhraseText(phraseText)
  if (!needle) return null
  if (detectText.trim() === '') {
    return { start: 0, end: detectText.length, replacement: needle }
  }
  const sep = separatorForAppend(detectText)
  return { start: detectText.length, end: detectText.length, replacement: `${sep}${needle}` }
}

/**
 * Plan a single atomic detect-coordinate edit that cleanly removes an already-present phrase
 * without leaving dangling blank lines or disturbing surrounding text and chips.
 */
export function planRemovePhrase(detectText: string, phraseText: string): DetectEditPlan | null {
  const match = findPhraseSpan(detectText, phraseText)
  if (!match) return null

  // Expand over surrounding whitespace on the same line or separator blank lines.
  let beforeWs = match.start
  while (beforeWs > 0 && /\s/.test(detectText[beforeWs - 1])) beforeWs -= 1
  let afterWs = match.end
  while (afterWs < detectText.length && /\s/.test(detectText[afterWs])) afterWs += 1

  const hasBefore = beforeWs > 0
  const hasAfter = afterWs < detectText.length

  if (!hasBefore && !hasAfter) {
    return { start: 0, end: detectText.length, replacement: '' }
  }
  if (hasBefore && !hasAfter) {
    // At the end of the draft: eat the separator before it and any trailing whitespace.
    return { start: beforeWs, end: detectText.length, replacement: '' }
  }
  if (!hasBefore && hasAfter) {
    // At the start of the draft: eat leading whitespace and separator before the next block.
    return { start: 0, end: afterWs, replacement: '' }
  }

  // In the middle of two blocks: keep a clean single blank-line (or newline/space) join.
  const beforeChunk = detectText.slice(beforeWs, match.start)
  const afterChunk = detectText.slice(match.end, afterWs)
  const newlinesBefore = (beforeChunk.match(/\n/g) ?? []).length
  const newlinesAfter = (afterChunk.match(/\n/g) ?? []).length
  const join = Math.max(newlinesBefore, newlinesAfter) >= 2
    ? '\n\n'
    : Math.max(newlinesBefore, newlinesAfter) === 1
      ? '\n'
      : ' '
  return { start: beforeWs, end: afterWs, replacement: join }
}

export function appliedPhraseIds(detectText: string, phrases: readonly QuickPhraseItem[]): string[] {
  if (!detectText.trim() || phrases.length === 0) return []
  const out: string[] = []
  for (const phrase of phrases) {
    if (findPhraseSpan(detectText, phrase.text) !== null) out.push(phrase.id)
  }
  return out
}

export function samePhraseText(a: string, b: string): boolean {
  return normalizePhraseText(a) === normalizePhraseText(b)
}

async function saveField(
  form: QuickPhrasesForm,
  field: keyof QuickPhrasesConfig,
  value: boolean | readonly QuickPhraseRecord[],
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
  const normalized: QuickPhraseRecord[] = []
  const seenTexts = new Set<string>()
  for (const entry of next) {
    const serialized = serializePhrase(entry)
    if (!serialized.text) return 'invalid'
    if (seenTexts.has(serialized.text)) return 'duplicate'
    seenTexts.add(serialized.text)
    normalized.push(serialized)
  }
  return saveField(form, 'phrases', normalized, revision)
}

export function saveHandoff(form: QuickPhrasesForm, enabled: boolean, revision: number): Promise<SaveResult> {
  return saveField(form, 'handoffToWhalePost', enabled, revision)
}

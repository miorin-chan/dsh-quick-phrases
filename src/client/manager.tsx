/** Shared DSH-native modal for adding, editing, reordering, and removing quick phrases (`shell.overlay`). */

import { useCallback, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import {
  AnimatedRows, Button, IconDragDotsFillRegular, IconEditOutlineRegular, IconPlusOutlineRegular,
  IconTrashOutlineRegular, Input, Modal, StateDot,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { Translate } from './locale.js'
import {
  makePhraseId, MAX_LABEL_LEN, MAX_PHRASES, MAX_TEXT_LEN, normalizePhraseLabel, normalizePhraseText,
  samePhraseText, sanitizePhrases, savePhrases, type NS, type QuickPhrasesForm, type SaveResult,
} from './phrases.js'
import type { QuickPhraseItem, QuickPhraseRecord } from './protocol.js'
import { rowOffset } from './reorder.js'
import type { ManagerDialogRequest, QuickPhrasesController } from './store.js'
import { MANAGER_STYLES } from './styles.js'
import { usePhraseDrag, type MoveRow } from './use-drag.js'

export function useQuickPhrasesForm(form: QuickPhrasesForm) {
  const subscribe = useCallback((listener: () => void) => form.subscribe(listener), [form])
  const snapshot = useSyncExternalStore(subscribe, () => form.getSnapshot())
  const ready = snapshot.status === 'ready' && snapshot.revision !== undefined
  return {
    ready,
    status: snapshot.status,
    writable: ready && snapshot.writable,
    revision: snapshot.revision ?? 0,
    phrases: sanitizePhrases(snapshot.value?.phrases),
    handoffToWhalePost: snapshot.value?.handoffToWhalePost ?? true,
  }
}

type Panel =
  | { kind: 'edit'; revision: number; index?: number; label: string; text: string }
  | { kind: 'remove'; revision: number; index: number; item: QuickPhraseItem }

type FocusTarget = 'add' | 'cancel' | 'editor' | { index: number; action: 'edit' | 'remove' | 'drag' }

function PhraseList({ t, phrases, revision, locked, edit, remove, move }: {
  readonly t: Translate
  readonly phrases: readonly QuickPhraseItem[]
  readonly revision: number
  readonly locked: boolean
  readonly edit: (index: number) => void
  readonly remove: (index: number) => void
  readonly move: MoveRow
}) {
  const draggable = !locked && phrases.length > 1
  const { preview, start, track, drop, cancel } = usePhraseDrag(draggable, revision, move)

  if (phrases.length === 0) {
    return <div className="dqp-empty">{t('emptyHint')}</div>
  }

  return (
    <AnimatedRows
      className="dqp-rows"
      role="list"
      label={t('phrasesRow')}
      rowKeys={phrases.map(item => item.id)}
      ready={!preview}
      resetKey="dqp"
    >
      {phrases.map((item, index) => {
        const lifted = preview?.from === index
        const ariaName = item.label ? `${item.label} · ${item.text}` : item.text
        return (
          <div
            key={item.id}
            role="listitem"
            className="dqp-row"
            data-row-key={item.id}
            data-dragging={lifted || undefined}
            style={preview ? { transform: `translateY(${rowOffset(preview, index)}px)` } : undefined}
          >
            {phrases.length > 1 && (
              <div
                className="dqp-grip"
                data-action="drag"
                role="slider"
                aria-orientation="vertical"
                aria-label={`${t('drag')} · ${ariaName}`}
                title={t('drag')}
                aria-disabled={!draggable}
                aria-valuemin={1}
                aria-valuemax={phrases.length}
                aria-valuenow={(lifted ? preview.to : index) + 1}
                tabIndex={draggable ? 0 : -1}
                onPointerDown={event => start(event, index)}
                onPointerMove={track}
                onPointerUp={drop}
                onPointerCancel={cancel}
                onLostPointerCapture={cancel}
                onBlur={cancel}
                onKeyDown={event => {
                  if (!draggable || event.nativeEvent.isComposing || event.ctrlKey || event.altKey || event.metaKey) return
                  if (event.key === 'Escape') {
                    if (cancel()) event.preventDefault()
                    return
                  }
                  const to = event.key === 'ArrowUp' ? index - 1
                    : event.key === 'ArrowDown' ? index + 1
                      : event.key === 'Home' ? 0
                        : event.key === 'End' ? phrases.length - 1
                          : undefined
                  if (to === undefined || to < 0 || to >= phrases.length || to === index) return
                  event.preventDefault()
                  if (!preview && !event.repeat) void move(index, to, revision)
                }}
              >
                <IconDragDotsFillRegular size={16} aria-hidden="true" />
              </div>
            )}
            <button
              type="button"
              className="dqp-edit"
              data-action="edit"
              aria-label={`${t('edit')} · ${ariaName}`}
              title={t('edit')}
              disabled={locked}
              onClick={() => edit(index)}
            >
              <span className="dqp-summary">
                <span className="dqp-summary-title">{item.displayLabel}</span>
                {item.label || item.displayLabel !== item.text
                  ? <span className="dqp-summary-text">{item.text}</span>
                  : null}
              </span>
              <IconEditOutlineRegular size={16} aria-hidden="true" />
            </button>
            <Button
              size="sm"
              data-action="remove"
              className="dqp-remove"
              aria-label={`${t('remove')} · ${ariaName}`}
              title={t('remove')}
              disabled={locked}
              onClick={() => remove(index)}
            >
              <IconTrashOutlineRegular size={16} aria-hidden="true" />
            </Button>
          </div>
        )
      })}
    </AnimatedRows>
  )
}

function ManagerModal({ t, form, request, onClose }: {
  readonly t: Translate
  readonly form: QuickPhrasesForm
  readonly request: ManagerDialogRequest
  readonly onClose: () => void
}) {
  const { phrases, revision, writable } = useQuickPhrasesForm(form)
  const [panel, setPanel] = useState<Panel | undefined>(() =>
    request.start === 'add'
      ? { kind: 'edit', revision, label: '', text: request.initialText ?? '' }
      : undefined,
  )
  const [error, setError] = useState<Exclude<SaveResult, 'ok'>>()
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const bodyRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const addRef = useRef<HTMLButtonElement>(null)
  const focusRef = useRef<FocusTarget | undefined>(undefined)
  const formId = useId()
  const labelId = useId()
  const textId = useId()

  useLayoutEffect(() => {
    const target = focusRef.current
    if (!target || busy) return
    focusRef.current = undefined
    const root = bodyRef.current
    let element: HTMLElement | null | undefined
    if (target === 'editor') element = root?.querySelector<HTMLElement>('[data-modal-autofocus]') ?? root?.querySelector<HTMLElement>('textarea, input')
    else if (target === 'add') element = addRef.current
    else if (target !== 'cancel') {
      const row = root?.querySelectorAll<HTMLElement>('[data-row-key]')[target.index]
      element = row?.querySelector<HTMLElement>(`[data-action="${target.action}"]:not(:disabled, [aria-disabled=true])`)
        ?? row?.querySelector<HTMLElement>('[data-action="edit"]:enabled')
    }
    if (!element || element.hasAttribute('disabled')) element = cancelRef.current ?? root
    element?.focus()
  })

  const locked = busy || !writable
  const editing = panel?.kind === 'edit'
  const deleting = panel?.kind === 'remove'
  const conflict = panel !== undefined && (panel.revision !== revision || error === 'conflict')
  const normalizedText = editing ? normalizePhraseText(panel.text) : ''
  const isDuplicate = editing && normalizedText.length > 0
    && phrases.some((item, index) => index !== panel.index && samePhraseText(item.text, normalizedText))
  const atLimit = editing && panel.index === undefined && phrases.length >= MAX_PHRASES

  const validation = !writable ? t('readOnly')
    : conflict ? t('conflict')
      : atLimit ? t('limitReached', { max: MAX_PHRASES })
        : editing && isDuplicate ? t('duplicate')
          : editing && normalizedText.length === 0 ? undefined
            : undefined
  const canSubmit = !locked && !conflict && !atLimit && (deleting || (editing && normalizedText.length > 0 && !isDuplicate))
  const problem = busy ? undefined : validation ?? (error ? t(error) : undefined)

  function show(next: Panel | undefined, target: FocusTarget) {
    focusRef.current = target
    setError(undefined)
    setPanel(next)
  }

  function close() {
    if (submitting.current) return
    if (!panel || request.start === 'add') return onClose()
    show(undefined, panel.index === undefined || conflict ? 'add' : { index: panel.index, action: panel.kind })
  }

  async function commit(next: readonly QuickPhraseRecord[], expected: number, target: FocusTarget, fallback = target) {
    if (locked || submitting.current) return
    if (expected !== revision) return setError('conflict')
    submitting.current = true
    setBusy(true)
    setError(undefined)
    let result: SaveResult
    try {
      result = await savePhrases(form, next, expected)
    } catch {
      result = 'saveFailed'
    } finally {
      submitting.current = false
      setBusy(false)
    }
    if (result !== 'ok') {
      focusRef.current = editing ? 'editor' : deleting ? 'cancel' : fallback
      return setError(result)
    }
    if (request.start === 'add') return onClose()
    show(undefined, target)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!panel || !canSubmit) return
    if (deleting) {
      const next = phrases.filter((_, idx) => idx !== panel.index)
      const neighbor = Math.min(panel.index, next.length - 1)
      void commit(next, panel.revision, neighbor >= 0 ? { index: neighbor, action: 'edit' } : 'add')
      return
    }
    const label = normalizePhraseLabel(panel.label)
    const text = normalizePhraseText(panel.text).slice(0, MAX_TEXT_LEN)
    if (!text) {
      setError('invalid')
      return
    }
    if (panel.index === undefined) {
      const added: QuickPhraseRecord = { id: makePhraseId(phrases), ...(label ? { label } : {}), text }
      void commit([...phrases, added], panel.revision, { index: phrases.length, action: 'edit' })
      return
    }
    const current = phrases[panel.index]
    if (!current) return setError('conflict')
    const next = phrases.map((item, idx) =>
      idx === panel.index ? { id: current.id, ...(label ? { label } : {}), text } : item,
    )
    void commit(next, panel.revision, { index: panel.index, action: 'edit' })
  }

  async function move(from: number, to: number, expected: number) {
    if (expected !== revision) return setError('conflict')
    if (from === to || !phrases[from] || !phrases[to]) return
    const next = [...phrases]
    next.splice(from, 1)
    next.splice(to, 0, phrases[from])
    await commit(next, expected, { index: to, action: 'drag' }, { index: from, action: 'drag' })
  }

  const titleKey = !panel ? 'heading' : deleting ? 'removeConfirm' : panel.index === undefined ? 'addPhrase' : 'editPhrase'
  const footer = (
    <div className="dqp-modal-footer">
      {problem && <div className="dqp-issue" role="alert">{problem}</div>}
      {busy && <StateDot state="ongoing" />}
      {panel && (
        <Button
          ref={cancelRef}
          variant="outline"
          data-modal-autofocus={deleting || !writable ? '' : undefined}
          onClick={close}
          disabled={busy}
        >
          {t('cancel')}
        </Button>
      )}
      {panel ? (
        <Button
          key="submit"
          type="submit"
          form={formId}
          variant={deleting ? 'outline' : 'primary'}
          className={deleting ? 'dqp-danger' : undefined}
          disabled={!canSubmit}
        >
          {t(deleting ? 'remove' : 'save')}
        </Button>
      ) : writable && (
        <Button
          key="add"
          type="button"
          ref={addRef}
          variant="primary"
          data-modal-autofocus={writable && phrases.length < MAX_PHRASES ? '' : undefined}
          icon={<IconPlusOutlineRegular size={16} />}
          disabled={locked || phrases.length >= MAX_PHRASES}
          onClick={() => show({ kind: 'edit', revision, label: '', text: '' }, 'editor')}
        >
          {t('add')}
        </Button>
      )}
    </div>
  )

  return (
    <Modal
      open
      title={t(titleKey)}
      closeLabel={t('close')}
      tone={deleting ? 'warning' : undefined}
      onClose={close}
      className="dqp-manager"
      contentClassName="dqp-content scrollable"
      footer={footer}
    >
      <style>{MANAGER_STYLES}</style>
      <div ref={bodyRef} className="dqp-body" tabIndex={-1} aria-busy={busy}>
        {!panel ? (
          <PhraseList
            t={t}
            phrases={phrases}
            revision={revision}
            locked={locked}
            move={move}
            edit={index => {
              const item = phrases[index]
              if (item) show({ kind: 'edit', revision, index, label: item.label, text: item.text }, 'editor')
            }}
            remove={index => {
              const item = phrases[index]
              if (item) show({ kind: 'remove', revision, index, item }, 'cancel')
            }}
          />
        ) : (
          <form className="dqp-fields" id={formId} onSubmit={submit}>
            {deleting ? (
              <div className="dqp-summary">
                <span className="dqp-summary-title">{panel.item.displayLabel}</span>
                <span className="dqp-summary-text">{panel.item.text}</span>
              </div>
            ) : (
              <>
                <label className="dqp-field" htmlFor={textId}>
                  <span>{t('textField')}</span>
                  <textarea
                    id={textId}
                    className="dqp-textarea"
                    data-modal-autofocus=""
                    maxLength={MAX_TEXT_LEN}
                    placeholder={t('textPlaceholder')}
                    value={panel.text}
                    disabled={locked || conflict}
                    aria-invalid={isDuplicate || error === 'invalid' || undefined}
                    onChange={event => {
                      setError(undefined)
                      setPanel({ ...panel, text: event.target.value })
                    }}
                  />
                </label>
                <label className="dqp-field" htmlFor={labelId}>
                  <span>{t('labelField')}</span>
                  <Input
                    id={labelId}
                    maxLength={MAX_LABEL_LEN}
                    placeholder={t('labelPlaceholder')}
                    value={panel.label}
                    disabled={locked || conflict}
                    onChange={event => {
                      setError(undefined)
                      setPanel({ ...panel, label: event.target.value })
                    }}
                  />
                  <span className="dqp-field-hint">{t('labelHint')}</span>
                </label>
              </>
            )}
          </form>
        )}
      </div>
    </Modal>
  )
}

export function QuickPhrasesOverlay({ t, controller }: PropsLocale<typeof NS> & {
  readonly controller: QuickPhrasesController
}) {
  const request = useSyncExternalStore(controller.dialog.subscribe, controller.dialog.getSnapshot)
  if (!request) return null
  return <ManagerModal t={t} form={controller.form} request={request} onClose={controller.closeManager} />
}

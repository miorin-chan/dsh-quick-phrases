import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { InputActions, InputState } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { ConfigForm, ConfigFormSnapshot } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { QuickPhrasesConfig } from '../src/client/phrases.js'
import type { QuickPhrasesServiceV1 } from '../src/client/protocol.js'

const require = createRequire(import.meta.url)

// Load built Host entry
const host = await import('../index.js') as {
  Config: (input?: unknown) => unknown
  apply: (ctx: unknown) => void
}

// Load built Client entry through fake __ModuleLoader__
type Client = typeof import('../src/client/index.js')
type Registration = { id: string; factory: (req: (id: string) => unknown) => Client }
let registration: Registration | undefined
;(globalThis as Record<string, unknown>).window = {
  __ModuleLoader__: {
    load(entry: Registration) { registration = entry },
  },
}
await import('../client.js')
assert.ok(registration)
assert.equal(registration.id, '@miorin/dsh-quick-phrases')

const noopIcon = () => null
const stubPrimitives = {
  AnimatedRows: ({ children, className, role, label }: Record<string, unknown>) =>
    React.createElement('div', { className, role, 'aria-label': label }, children as React.ReactNode),
  Button: ({ children, icon, variant: _v, size: _s, ...props }: Record<string, unknown>) =>
    React.createElement('button', { type: 'button', ...props }, icon as React.ReactNode, children as React.ReactNode),
  IconCheckOutlineRegular: noopIcon,
  IconDragDotsFillRegular: noopIcon,
  IconEditOutlineRegular: noopIcon,
  IconListPenOutlineMedium: noopIcon,
  IconPlusOutlineRegular: noopIcon,
  IconSettingsOutlineRegular: noopIcon,
  IconSparkleMedium: noopIcon,
  IconTrashOutlineRegular: noopIcon,
  Input: (props: Record<string, unknown>) => React.createElement('input', props),
  Modal: ({ open, title, children, footer, onClose, className }: Record<string, unknown>) =>
    open
      ? React.createElement('div', { role: 'dialog', 'aria-label': title, className },
        React.createElement('div', null, children as React.ReactNode),
        React.createElement('div', null, footer as React.ReactNode),
        React.createElement('button', { type: 'button', 'data-modal-close': '', onClick: onClose }, 'x'))
      : null,
  StateDot: ({ state }: { state: string }) => React.createElement('span', { 'data-state-dot': state }),
  Switch: ({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) =>
    React.createElement('button', {
      type: 'button', role: 'switch', 'aria-label': label, 'aria-checked': checked, disabled,
      onClick: () => { if (!disabled) onChange(!checked) },
    }),
  Tooltip: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
}

const client = registration.factory(id => {
  if (id === '@deepseek-ai/dsh-client-ui-primitives') return stubPrimitives
  return require(id)
})

function setupDom() {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' })
  const prev = {
    window: globalThis.window,
    document: globalThis.document,
    Node: globalThis.Node,
    HTMLElement: globalThis.HTMLElement,
    MutationObserver: globalThis.MutationObserver,
    IS_REACT_ACT_ENVIRONMENT: (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT,
  }
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    Node: dom.window.Node,
    HTMLElement: dom.window.HTMLElement,
    MutationObserver: dom.window.MutationObserver,
    IS_REACT_ACT_ENVIRONMENT: true,
  })
  return {
    dom,
    cleanup() {
      Object.assign(globalThis, prev)
      dom.window.close()
    },
  }
}

function makeFakeForm(initial: QuickPhrasesConfig = { phrases: [], handoffToWhalePost: true }, opts: { writable?: boolean; failMutate?: boolean } = {}) {
  let snap: ConfigFormSnapshot<QuickPhrasesConfig> = {
    status: 'ready',
    revision: 1,
    writable: opts.writable ?? true,
    value: initial,
  } as ConfigFormSnapshot<QuickPhrasesConfig>
  const listeners = new Set<() => void>()
  const emit = () => { for (const l of [...listeners]) l() }
  const form = {
    getSnapshot: () => snap,
    subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } },
    async mutate(ops: readonly { op: string; path: readonly string[]; value?: unknown }[], revision: number) {
      if (!snap.writable || snap.status !== 'ready' || snap.revision !== revision) return false
      if (opts.failMutate) return false
      const next = { ...(snap.value ?? {}) } as Record<string, unknown>
      for (const op of ops) {
        if (op.op === 'set' && op.path.length === 1) next[op.path[0]] = op.value
      }
      snap = { ...snap, revision: (snap.revision ?? 0) + 1, value: next as QuickPhrasesConfig }
      emit()
      return true
    },
    setSnapshot(next: Partial<ConfigFormSnapshot<QuickPhrasesConfig>>) {
      snap = { ...snap, ...next }
      emit()
    },
  }
  return form as unknown as QuickPhrasesConfig & ConfigForm<QuickPhrasesConfig> & { setSnapshot(next: Partial<ConfigFormSnapshot<QuickPhrasesConfig>>): void }
}

function makeFakeInput(initialDraft = '', occurrences: InputState['occurrences'] = []) {
  let state: InputState = {
    draft: initialDraft,
    attachmentIds: [],
    draftRev: 1,
    phase: 'plain',
    occurrences,
    queue: [],
  }
  const listeners = new Set<() => void>()
  const insertCalls: { text: string; span: { start: number; end: number; draftRev: number } }[] = []
  const setDraftCalls: string[] = []
  const emit = () => { for (const l of [...listeners]) l() }

  const actions: InputActions = {
    insertQuote: () => false,
    captureInsertion: () => ({ start: state.draft.length, end: state.draft.length, draftRev: state.draftRev }),
    insertText(text, span) {
      if (span.draftRev !== state.draftRev || state.phase !== 'plain') return false
      insertCalls.push({ text, span })
      const detect = client.clipboardToDetectFallback(state.draft, state.occurrences)
      if (span.start < 0 || span.end > detect.length || span.start > span.end) return false
      // Apply against clipboard string when no occurrences overlap the span.
      let delta = 0
      for (const occ of state.occurrences) {
        if (occ.offset < span.start) delta += Math.max(0, occ.length - 1)
      }
      const clipStart = span.start + delta
      const clipEnd = span.end + delta
      const nextDraft = state.draft.slice(0, clipStart) + text + state.draft.slice(clipEnd)
      state = { ...state, draft: nextDraft, draftRev: state.draftRev + 1 }
      emit()
      return true
    },
    setDraft(text) {
      setDraftCalls.push(text)
      state = { ...state, draft: text, draftRev: state.draftRev + 1, occurrences: [] }
      emit()
    },
    persistDraft() {},
    addAttachments: () => true,
    removeAttachment() {},
    pruneAttachments() {},
    submit() {},
  }

  const useInput = <Selected,>(selector: (s: InputState) => Selected): Selected => {
    const [, setTick] = React.useState(0)
    React.useEffect(() => {
      const fn = () => setTick(n => n + 1)
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    }, [])
    return selector(state)
  }

  return {
    get state() { return state },
    setState(patch: Partial<InputState>) {
      state = { ...state, ...patch, draftRev: state.draftRev + 1 }
      emit()
    },
    actions,
    useInput,
    insertCalls,
    setDraftCalls,
  }
}

test('Host Config schema accepts valid phrases and rejects empty text or overlong fields', () => {
  const defaults = host.Config({}) as {
    phrases: { get(): unknown[] }
    handoffToWhalePost: { get(): boolean }
  }
  assert.deepEqual(defaults.phrases.get(), [])
  assert.equal(defaults.handoffToWhalePost.get(), true)

  const valid = host.Config({
    phrases: [{ id: 'p1', label: '精简复查', text: '做完后，再回过头来检查一下我们的工作，确保实现是精简的' }],
    handoffToWhalePost: false,
  }) as {
    phrases: { get(): { id: string; label?: string; text: string }[] }
    handoffToWhalePost: { get(): boolean }
  }
  assert.equal(valid.phrases.get().length, 1)
  assert.equal(valid.handoffToWhalePost.get(), false)

  assert.throws(() => host.Config({ phrases: [{ id: 'p1', text: '   ' }] }))
  assert.throws(() => host.Config({ phrases: [{ id: '   ', text: 'hello' }] }))
  assert.throws(() => host.Config({ phrases: [{ id: 'p1', label: 'a'.repeat(49), text: 'ok' }] }))
})

test('deriveDisplayLabel prefers explicit label and truncates long CJK/Latin text cleanly', () => {
  const sample = '做完后，再回过头来检查一下我们的工作，确保实现是精简的'
  assert.equal(client.deriveDisplayLabel(sample, '精简复查'), '精简复查')
  const derived = client.deriveDisplayLabel(sample)
  assert.ok(derived.endsWith('…'))
  assert.ok(client.visualWidth(derived) <= 24)
  assert.equal(client.deriveDisplayLabel('Keep it minimal'), 'Keep it minimal')
  assert.equal(client.deriveDisplayLabel('\n\n第一行简短\n第二行很长很长'), '第一行简短')
})

test('planAppendPhrase and planRemovePhrase handle empty, trailing newlines, middle removal, and chips', () => {
  const p1 = '做完后，再回过头来检查一下我们的工作，确保实现是精简的'
  const p2 = '请顺便补充单元测试。'

  // Empty draft
  const emptyPlan = client.planAppendPhrase('', p1)
  assert.deepEqual(emptyPlan, { start: 0, end: 0, replacement: p1 })

  // Append to ordinary text
  const base = '帮我重构一下登录模块。'
  const add1 = client.planAppendPhrase(base, p1)!
  assert.equal(add1.replacement, `\n\n${p1}`)
  const after1 = base.slice(0, add1.start) + add1.replacement + base.slice(add1.end)
  assert.equal(after1, `${base}\n\n${p1}`)

  // Single trailing newline only adds one more newline
  const addAfterOneNl = client.planAppendPhrase(`${base}\n`, p1)!
  assert.equal(addAfterOneNl.replacement, `\n${p1}`)

  // Double trailing newline adds no extra newline
  const addAfterTwoNl = client.planAppendPhrase(`${base}\n\n`, p1)!
  assert.equal(addAfterTwoNl.replacement, p1)

  // Append second phrase, then remove first phrase cleanly (middle removal collapses to single blank line)
  const after2 = `${after1}\n\n${p2}`
  assert.ok(client.findPhraseSpan(after2, p1))
  assert.ok(client.findPhraseSpan(after2, p2))
  const rem1 = client.planRemovePhrase(after2, p1)!
  const afterRem1 = after2.slice(0, rem1.start) + rem1.replacement + after2.slice(rem1.end)
  assert.equal(afterRem1, `${base}\n\n${p2}`)

  // Remove trailing second phrase returns exact original draft
  const rem2 = client.planRemovePhrase(afterRem1, p2)!
  const afterRem2 = afterRem1.slice(0, rem2.start) + rem2.replacement + afterRem1.slice(rem2.end)
  assert.equal(afterRem2, base)

  // Remove sole phrase leaves empty string
  const remSole = client.planRemovePhrase(p1, p1)!
  assert.equal(p1.slice(0, remSole.start) + remSole.replacement + p1.slice(remSole.end), '')

  // Substring inside another word must NOT falsely match
  assert.equal(client.findPhraseSpan('testing phrase inside testingword', 'test'), null)

  // Preserves @ reference chip detect offsets
  const chipDraft = '看看 @src/auth.ts 的实现'
  const occ = [{ occurrenceId: 1, source: 'file', ref: 'src/auth.ts', offset: 3, length: 12, label: 'auth.ts', clipboardText: '@src/auth.ts' }]
  const detect = client.clipboardToDetectFallback(chipDraft, occ)
  assert.equal(detect, `看看 ${client.ATOMIC_CHAR} 的实现`)
  const chipAppend = client.planAppendPhrase(detect, p1)!
  assert.equal(chipAppend.start, detect.length)
  assert.equal(chipAppend.end, detect.length)
})

test('savePhrases rejects duplicates, empty text, read-only forms, and revision conflicts', async () => {
  const form = makeFakeForm({ phrases: [{ id: 'p1', text: 'first' }], handoffToWhalePost: true })
  assert.equal(await client.savePhrases(form, [{ id: 'p1', text: 'first' }, { id: 'p2', text: 'first' }], 1), 'duplicate')
  assert.equal(await client.savePhrases(form, [{ id: 'p1', text: '   ' }], 1), 'invalid')
  assert.equal(await client.savePhrases(form, [{ id: 'p1', text: 'updated' }], 99), 'conflict')
  assert.equal(await client.savePhrases(form, [{ id: 'p1', text: 'updated' }], 1), 'ok')
  assert.equal(form.getSnapshot().revision, 2)

  const readOnlyForm = makeFakeForm({ phrases: [] }, { writable: false })
  assert.equal(await client.savePhrases(readOnlyForm, [{ id: 'p1', text: 'x' }], 1), 'readOnly')
  assert.equal(await client.saveHandoff(readOnlyForm, false, 1), 'readOnly')
})

test('reorder helpers calculate placement and sibling offsets accurately', () => {
  const heights = [40, 40, 40]
  assert.equal(client.dragIntent(100, false, { clientX: 50, clientY: 102 }, { left: 0, right: 200, top: 0, bottom: 200 }), 'wait')
  assert.equal(client.dragIntent(100, true, { clientX: 500, clientY: 120 }, { left: 0, right: 200, top: 0, bottom: 200 }), 'outside')
  const down = client.dragPlacement(heights, 0, 50)
  assert.equal(down.to, 1)
  assert.equal(client.rowOffset(down, 0), 50)
  assert.equal(client.rowOffset(down, 1), -40)
  assert.equal(client.rowOffset(down, 2), 0)
})

test('Client apply wires slots, service, standalone popover toggle, presenter handoff, modal CRUD, and clean teardown', async () => {
  const { dom, cleanup } = setupDom()
  try {
    const form = makeFakeForm({
      phrases: [
        { id: 'p1', label: '精简复查', text: '做完后，再回过头来检查一下我们的工作，确保实现是精简的' },
        { id: 'p2', text: '请补充单元测试' },
      ],
      handoffToWhalePost: true,
    })

    const slots = new Map<string, { opts: Record<string, unknown>; render: (props: Record<string, unknown>) => React.ReactElement | null }>()
    const provided = new Map<string, unknown>()
    const disposers: (() => void)[] = []
    let localeRegistered = false
    let focusCount = 0

    const fakeCtx = {
      effect(fn: () => (() => void) | void) {
        const clean = fn()
        if (typeof clean === 'function') disposers.push(clean)
      },
      locale: {
        register(_ns: string, labels: Record<string, unknown>) {
          localeRegistered = Object.keys(labels).length === 8
          return () => { localeRegistered = false }
        },
      },
      configForms: { get: () => form },
      provide(name: string, value: unknown) {
        provided.set(name, value)
        return () => { provided.delete(name) }
      },
      sessions: {
        binding: () => ({ ctx: {} }),
      },
      conversation: {
        input: {
          for: () => ({ focus: () => { focusCount += 1 } }),
        },
      },
      slots: {
        inject(_name: string, install: () => () => void) { return install() },
        register(opts: Record<string, unknown>, render: (props: Record<string, unknown>) => React.ReactElement | null) {
          const name = String(opts.name)
          slots.set(name, { opts, render })
          return () => { slots.delete(name) }
        },
      },
    }

    client.apply(fakeCtx as never)
    assert.equal(localeRegistered, true)
    assert.deepEqual([...slots.keys()].sort(), ['conversation.input.overlay', 'plugins.bundle.config', 'shell.overlay'])

    const service = provided.get(client.QUICK_PHRASES_SERVICE) as QuickPhrasesServiceV1
    assert.ok(client.isQuickPhrasesServiceV1(service))
    assert.equal(service.state.getSnapshot().phrases.length, 2)

    // Render composer anchor inside a composer card DOM shell
    const t = (key: keyof typeof client.LABELS.zh, params?: Record<string, unknown>) => {
      let str: string = client.LABELS.zh[key]
      if (params) for (const [k, v] of Object.entries(params)) str = str.replace(`{${k}}`, String(v))
      return str
    }
    const input = makeFakeInput('帮我优化一下缓存逻辑')
    const card = dom.window.document.createElement('div')
    card.setAttribute('data-composer-card', '')
    const overlay = dom.window.document.createElement('div')
    overlay.setAttribute('data-composer-overlay', '')
    const anchorMount = dom.window.document.createElement('div')
    overlay.appendChild(anchorMount)
    card.appendChild(overlay)
    dom.window.document.body.appendChild(card)

    const anchorEntry = slots.get('conversation.input.overlay')!
    const injectedAnchor = (anchorEntry.opts.inject as (sid: string) => Record<string, unknown>)('sess-1')
    const root = createRoot(anchorMount)
    await act(async () => {
      root.render(anchorEntry.render({
        sessionId: 'sess-1',
        useInput: input.useInput,
        inputActions: input.actions,
        t,
        ...injectedAnchor,
      }))
    })

    // Standalone mode: clicking waterdrop opens popover
    const dropBtn = anchorMount.querySelector<HTMLButtonElement>('[data-dsh-quick-phrases-anchor]')!
    assert.ok(dropBtn)
    await act(async () => { dropBtn.click() })
    const popover = anchorMount.querySelector('[data-dsh-quick-phrases-popover]')
    assert.ok(popover, 'standalone popover opens on waterdrop click')

    // Click first phrase -> appends via insertText (not setDraft), restores focus, marks applied
    const p1Btn = anchorMount.querySelector<HTMLButtonElement>('[data-phrase-id="p1"]')!
    await act(async () => { p1Btn.click() })
    assert.equal(input.state.draft, '帮我优化一下缓存逻辑\n\n做完后，再回过头来检查一下我们的工作，确保实现是精简的')
    assert.equal(input.insertCalls.length, 1)
    assert.equal(input.setDraftCalls.length, 0)
    assert.equal(focusCount, 1)
    assert.equal(anchorMount.querySelector('[data-phrase-id="p1"]')?.getAttribute('data-applied'), 'true')
    assert.deepEqual(service.composer.getSnapshot().appliedIds, ['p1'])

    // Click again -> removes cleanly back to original draft
    await act(async () => { anchorMount.querySelector<HTMLButtonElement>('[data-phrase-id="p1"]')?.click() })
    assert.equal(input.state.draft, '帮我优化一下缓存逻辑')
    assert.equal(input.insertCalls.length, 2)
    assert.deepEqual(service.composer.getSnapshot().appliedIds, [])

    // Register a companion presenter (e.g. Whale post): clicking drop summons presenter instead of opening popover
    let summoned = 0
    let unregisterPresenter = () => {}
    await act(async () => {
      unregisterPresenter = service.registerPresenter({ id: 'whale-post', onSummon() { summoned += 1 } })
    })
    assert.equal(service.state.getSnapshot().presenterCount, 1)
    await act(async () => { dropBtn.click() })
    assert.equal(summoned, 1)
    assert.equal(anchorMount.querySelector('[data-dsh-quick-phrases-popover]'), null)

    // Presenter can toggle phrases directly via the v1 service
    await act(async () => {
      assert.equal(service.togglePhrase('p2'), 'added')
    })
    assert.equal(input.state.draft, '帮我优化一下缓存逻辑\n\n请补充单元测试')
    await act(async () => {
      assert.equal(service.togglePhrase('p2'), 'removed')
    })
    assert.equal(input.state.draft, '帮我优化一下缓存逻辑')

    // Trigger menu opens -> hides anchor cleanly
    const triggerMenu = dom.window.document.createElement('div')
    triggerMenu.setAttribute('data-trigger-menu', '')
    await act(async () => { overlay.appendChild(triggerMenu) })
    assert.equal(anchorMount.querySelector('[data-dsh-quick-phrases]')?.getAttribute('data-hidden'), 'true')
    await act(async () => { triggerMenu.remove() })
    assert.equal(anchorMount.querySelector('[data-dsh-quick-phrases]')?.getAttribute('data-hidden'), null)

    // Settings panel renders in page view, returns null in summary view, and toggles handoff
    const settingsMount = dom.window.document.createElement('div')
    dom.window.document.body.appendChild(settingsMount)
    const settingsRoot = createRoot(settingsMount)
    const settingsEntry = slots.get('plugins.bundle.config')!
    assert.equal(settingsEntry.render({ view: 'summary', t }), null)
    await act(async () => { settingsRoot.render(settingsEntry.render({ view: 'page', t })) })
    assert.ok(settingsMount.querySelector('[data-state-dot="done"]'), 'shows connected StateDot when presenter active')
    const handoffSwitch = settingsMount.querySelector<HTMLButtonElement>('[role="switch"]')!
    assert.equal(handoffSwitch.getAttribute('aria-checked'), 'true')
    await act(async () => { handoffSwitch.click() })
    assert.equal(service.state.getSnapshot().handoffEnabled, false)

    // With handoff disabled, clicking drop opens standalone popover again even though presenter is registered
    await act(async () => { dropBtn.click() })
    assert.ok(anchorMount.querySelector('[data-dsh-quick-phrases-popover]'))

    // Open shared Manager modal via service and add a new phrase
    const modalMount = dom.window.document.createElement('div')
    dom.window.document.body.appendChild(modalMount)
    const modalRoot = createRoot(modalMount)
    const modalEntry = slots.get('shell.overlay')!
    await act(async () => { modalRoot.render(modalEntry.render({ t })) })
    await act(async () => { service.openManager({ start: 'add', initialText: '最后再跑一遍测试' }) })
    const dialog = modalMount.querySelector('[role="dialog"]')
    assert.ok(dialog)
    const saveBtn = [...dialog.querySelectorAll('button')].find(b => b.textContent?.includes('保存'))!
    await act(async () => { saveBtn.click() })
    assert.equal(service.state.getSnapshot().phrases.length, 3)

    await act(async () => { unregisterPresenter() })
    assert.equal(service.state.getSnapshot().presenterCount, 0)

    await act(async () => {
      root.unmount()
      settingsRoot.unmount()
      modalRoot.unmount()
    })

    // Teardown releases all slots, locale, and service
    for (const dispose of disposers.reverse()) dispose()
    assert.equal(slots.size, 0)
    assert.equal(provided.size, 0)
    assert.equal(localeRegistered, false)
  } finally {
    cleanup()
  }
})

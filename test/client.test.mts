import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import React from 'react'
import {
  assertEightLocaleParity,
  createTestConfigForm,
  createTestContext,
  installDomEnvironment,
  loadClientBundle,
  type TestConfigForm,
} from '@miorin/dsh-plugin-test-kit'
import type { InputActions, InputState } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { QuickPhrasesConfig, QuickPhrasesForm } from '../src/client/phrases.js'
import type { QuickPhrasesServiceV1 } from '../src/client/protocol.js'

// Load built Host entry
const host = await import('../index.js') as {
  Config: (input?: unknown) => unknown
  apply: (ctx: unknown) => void
}

// Load built Client entry through @miorin/dsh-plugin-test-kit
type Client = typeof import('../src/client/index.js')
const bundle = loadClientBundle<Client>(new URL('../client.js', import.meta.url), {
  expectedId: '@miorin/dsh-quick-phrases',
  primitiveOverrides: {
    AnimatedRows: ({ children, className, role, label }: Record<string, unknown>) =>
      React.createElement('div', { className, role, 'aria-label': label }, children as React.ReactNode),
    Modal: ({ open, title, children, footer, onClose, className }: Record<string, unknown>) =>
      open
        ? React.createElement('div', { role: 'dialog', 'aria-label': title, className },
          React.createElement('div', null, children as React.ReactNode),
          React.createElement('div', null, footer as React.ReactNode),
          React.createElement('button', { type: 'button', 'data-modal-close': '', onClick: onClose }, 'x'))
        : null,
    SegmentedControl: ({ id, value, options, onChange, label, disabled }: {
      id: string
      value: string
      options: readonly { value: string; label: string; disabled?: boolean }[]
      onChange: (next: string) => void
      label: string
      disabled?: boolean
    }) =>
      React.createElement('div', { role: 'tablist', 'aria-label': label, id },
        options.map(opt => React.createElement('button', {
          key: opt.value,
          type: 'button',
          role: 'tab',
          id: `${id}-${opt.value}`,
          'data-value': opt.value,
          'aria-selected': opt.value === value,
          disabled: disabled || opt.disabled,
          onClick: () => { if (!disabled && !opt.disabled && opt.value !== value) onChange(opt.value) },
        }, opt.label))),
    Tooltip: ({ label, disabled, children }: { label: string; disabled?: boolean; children: React.ReactElement<Record<string, unknown>> }) =>
      React.cloneElement(children, { 'data-tooltip': disabled ? undefined : label }),
  },
})
const client = bundle.plugin

function makeFakeForm(
  initial: QuickPhrasesConfig = { phrases: [], handoffToWhalePost: true },
  opts: { writable?: boolean; failMutate?: boolean } = {},
) {
  return createTestConfigForm<QuickPhrasesConfig>(initial, {
    writable: opts.writable ?? true,
    rejectWrites: opts.failMutate ?? false,
  })
}

function makeQuickPhrasesContext(
  form: TestConfigForm<QuickPhrasesConfig>,
  opts: { onFocus?: () => void; hasBinding?: boolean } = {},
) {
  const ctx = createTestContext({
    services: {
      sessions: { binding: () => (opts.hasBinding === false ? undefined : { ctx: {} }) },
      conversation: { input: { for: () => ({ focus: () => { opts.onFocus?.() } }) } },
    },
  })
  ctx.configForms.register(client.NS, form)
  return ctx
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

test('Host Config schema accepts icon-bound phrases and appearance, and rejects invalid entries', () => {
  const defaults = host.Config({}) as {
    phrases: { get(): unknown[] }
    appearance: { get(): string }
    handoffToWhalePost: { get(): boolean }
  }
  assert.deepEqual(defaults.phrases.get(), [])
  assert.equal(defaults.appearance.get(), 'subtle')
  assert.equal(defaults.handoffToWhalePost.get(), true)

  const valid = host.Config({
    phrases: [{ id: 'p1', icon: 'sparkle', label: '精简复查', text: '做完后，再回过头来检查一下我们的工作，确保实现是精简的' }],
    appearance: 'luminous',
    handoffToWhalePost: false,
  }) as {
    phrases: { get(): { id: string; icon?: string; label?: string; text: string }[] }
    appearance: { get(): string }
    handoffToWhalePost: { get(): boolean }
  }
  assert.equal(valid.phrases.get().length, 1)
  assert.equal(valid.phrases.get()[0].icon, 'sparkle')
  assert.equal(valid.appearance.get(), 'luminous')
  assert.equal(valid.handoffToWhalePost.get(), false)

  assert.throws(() => host.Config({ appearance: 'neon' }))
  assert.throws(() => host.Config({ phrases: [{ id: 'p1', text: '   ' }] }))
  assert.throws(() => host.Config({ phrases: [{ id: '   ', text: 'hello' }] }))
  assert.throws(() => host.Config({ phrases: [{ id: 'p1', label: 'a'.repeat(49), text: 'ok' }] }))
})

test('curated icon set resolves defaults cleanly and all 8 locales have complete key parity', () => {
  assert.equal(client.PHRASE_ICONS.length, 12)
  assert.equal(client.resolvePhraseIcon('test', 0), 'test')
  assert.equal(client.resolvePhraseIcon('unknown', 1), client.PHRASE_ICONS[1].id)
  assert.equal(client.pickDefaultIcon([{ icon: 'sparkle' }]), 'test')
  assert.ok(client.phraseIconPaths('sparkle').length >= 1)

  assertEightLocaleParity(client.LABELS)
  for (const [lang, table] of Object.entries(client.LABELS)) {
    for (const { id } of client.PHRASE_ICONS) {
      assert.ok(table[`icon_${id}` as keyof typeof table].trim().length > 0, `${lang} icon_${id}`)
      assert.ok(table[`preset_${id}` as keyof typeof table].trim().length > 0, `${lang} preset_${id}`)
    }
  }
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

test('planAppendPhrase and findPhraseSpan handle empty, trailing newlines, chips, and undo detection', () => {
  const p1 = '做完后，再回过头来检查一下我们的工作，确保实现是精简的'

  assert.deepEqual(client.planAppendPhrase('', p1), { start: 0, end: 0, replacement: p1 })

  const base = '帮我重构一下登录模块。'
  const add1 = client.planAppendPhrase(base, p1)!
  assert.equal(add1.replacement, `\n\n${p1}`)
  const after1 = base.slice(0, add1.start) + add1.replacement + base.slice(add1.end)
  assert.equal(after1, `${base}\n\n${p1}`)
  assert.ok(client.findPhraseSpan(after1, p1))
  assert.equal(client.findPhraseSpan(base, p1), null)

  assert.equal(client.planAppendPhrase(`${base}\n`, p1)!.replacement, `\n${p1}`)
  assert.equal(client.planAppendPhrase(`${base}\n\n`, p1)!.replacement, p1)
  assert.equal(client.findPhraseSpan('testing phrase inside testingword', 'test'), null)

  const chipDraft = '看看 @src/auth.ts 的实现'
  const occ = [{ occurrenceId: 1, source: 'file', ref: 'src/auth.ts', offset: 3, length: 12, label: 'auth.ts', clipboardText: '@src/auth.ts' }]
  const detect = client.clipboardToDetectFallback(chipDraft, occ)
  assert.equal(detect, `看看 ${client.ATOMIC_CHAR} 的实现`)
  const chipAppend = client.planAppendPhrase(detect, p1)!
  assert.equal(chipAppend.start, detect.length)
  assert.equal(chipAppend.end, detect.length)
})

test('savePhrases and saveAppearance persist valid inputs and reject invalid, duplicate, read-only, and conflicted writes', async () => {
  assert.equal(client.resolveAppearance(undefined), 'subtle')
  assert.equal(client.resolveAppearance('luminous'), 'luminous')
  assert.equal(client.resolveAppearance('unknown'), 'subtle')

  const form = makeFakeForm({ phrases: [{ id: 'p1', icon: 'sparkle', text: 'first' }], handoffToWhalePost: true }) as unknown as QuickPhrasesForm
  assert.equal(await client.savePhrases(form, [{ id: 'p1', text: 'first' }, { id: 'p2', text: 'first' }], 1), 'duplicate')
  assert.equal(await client.savePhrases(form, [{ id: 'p1', text: '   ' }], 1), 'invalid')
  assert.equal(await client.savePhrases(form, [{ id: 'p1', text: 'updated' }], 99), 'conflict')
  assert.equal(await client.savePhrases(form, [{ id: 'p1', icon: 'bolt', text: 'updated' }], 1), 'ok')
  assert.equal(form.getSnapshot().revision, 2)
  assert.equal(form.getSnapshot().value?.phrases?.[0]?.icon, 'bolt')

  assert.equal(await client.saveAppearance(form, 'neon' as never, 2), 'invalid')
  assert.equal(await client.saveAppearance(form, 'luminous', 1), 'conflict')
  assert.equal(await client.saveAppearance(form, 'luminous', 2), 'ok')
  assert.equal(form.getSnapshot().revision, 3)
  assert.equal(form.getSnapshot().value?.appearance, 'luminous')

  const readOnlyForm = makeFakeForm({ phrases: [] }, { writable: false }) as unknown as QuickPhrasesForm
  assert.equal(await client.savePhrases(readOnlyForm, [{ id: 'p1', text: 'x' }], 1), 'readOnly')
  assert.equal(await client.saveAppearance(readOnlyForm, 'luminous', 1), 'readOnly')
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

test('corner spray fans out to the right, and runs back along the top edge when the right side is blocked', () => {
  const { cornerSpray, sprayPoint, outwardSide } = client
  const cornerRadius = 28
  // Offsets from the composer's upper-right corner: +x is right of the card, +y is below its top edge
  const place = (n: number, right: number) => {
    const { radius, angles } = cornerSpray(n, { cornerRadius, right })
    return angles.map((angle) => {
      const p = sprayPoint(angle, radius)
      return { x: p.x - cornerRadius, y: p.y + cornerRadius }
    })
  }
  for (const n of [1, 2, 3, 4]) {
    for (const right of [0, 12, 40, 65, 66, 400]) {
      const at = `n=${n} right=${right}`
      const points = place(n, right)
      assert.equal(points.length, n)
      for (let i = 1; i < n; i += 1) {
        assert.ok(Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y) >= 36, `${at} never overlaps`)
      }
      for (const { x, y } of points) {
        assert.ok(x + 16 <= Math.max(right, 4), `${at} stays clear of the right edge`)
        assert.ok(y + 16 <= 0 || x - 16 >= 0 || Math.hypot(x + cornerRadius, y - cornerRadius) >= cornerRadius + 16, `${at} never covers the composer`)
      }
    }
  }

  // Four bubbles need 66px on the right: one pixel less falls back to the arc above the composer
  assert.ok(place(4, 66).some(p => p.y > 0), 'enough room lets the last bubble settle beside the composer')
  assert.ok(place(4, 65).every(p => p.y + 16 <= 0), 'blocked right side keeps every bubble above the composer')
  assert.deepEqual([-58, 9, 28, 62, 108].map(outwardSide), ['left', 'top', 'top', 'right', 'right'])
})

test('pointInCornerExitZone covers the padded corner, every bubble path, and peak popped slots without gaps', () => {
  const { cornerSpray, pointInCornerExitZone, sprayPoint } = client
  const corner = { left: 578, top: 298, right: 602, bottom: 322 }
  const cornerCenter = { x: 590, y: 310 }
  const cornerRadius = 20
  const arcCenter = { x: 600 - cornerRadius, y: 300 + cornerRadius }

  for (const right of [220, 20]) {
    for (const count of [1, 2, 3, 4]) {
      const spray = cornerSpray(count, { cornerRadius, right })
      const zone = { corner, arcCenter, sprays: [spray] }
      assert.equal(pointInCornerExitZone(cornerCenter, zone), true, `corner center inside (right=${right}, n=${count})`)
      assert.equal(pointInCornerExitZone({ x: corner.left - 10, y: 310 }, zone), true, 'inside corner exit pad')
      assert.equal(pointInCornerExitZone({ x: corner.left - 18, y: 340 }, zone), false, 'outside corner exit pad into composer')

      const centers = spray.angles.map((angle) => {
        const off = sprayPoint(angle, spray.radius)
        return { x: arcCenter.x + off.x, y: arcCenter.y + off.y }
      })
      for (const b of centers) {
        assert.equal(pointInCornerExitZone(b, zone), true, `bubble center inside (right=${right}, n=${count})`)
        for (const t of [0.25, 0.5, 0.75]) {
          const mid = { x: cornerCenter.x + (b.x - cornerCenter.x) * t, y: cornerCenter.y + (b.y - cornerCenter.y) * t }
          assert.equal(pointInCornerExitZone(mid, zone), true, `walk t=${t} stays inside (right=${right}, n=${count})`)
        }
      }
      for (let i = 1; i < centers.length; i++) {
        const mid = { x: (centers[i - 1].x + centers[i].x) / 2, y: (centers[i - 1].y + centers[i].y) / 2 }
        assert.equal(pointInCornerExitZone(mid, zone), true, `gap between bubbles stays inside (right=${right}, n=${count})`)
      }
      assert.equal(pointInCornerExitZone({ x: 400, y: 420 }, zone), false)
      assert.equal(pointInCornerExitZone({ x: 760, y: 200 }, zone), false)
    }
  }

  // Keeping the peak 4-bubble spray alongside the remaining 3 keeps a popped outer slot inside until the pointer leaves
  const spray4 = cornerSpray(4, { cornerRadius, right: 220 })
  const spray3 = cornerSpray(3, { cornerRadius, right: 220 })
  const poppedOff = sprayPoint(spray4.angles[0], spray4.radius)
  const poppedPos = { x: arcCenter.x + poppedOff.x, y: arcCenter.y + poppedOff.y }
  assert.equal(pointInCornerExitZone(poppedPos, { corner, arcCenter, sprays: [spray3, spray4] }), true)
  assert.equal(pointInCornerExitZone({ x: poppedPos.x, y: poppedPos.y - 34 }, { corner, arcCenter, sprays: [spray3, spray4] }), false)
})

test('a late click for an unmounted composer cannot edit the next draft', () => {
  const form = makeFakeForm({ phrases: [{ id: 'p', text: 'review' }] })
  const controller = client.createQuickPhrasesController(form as unknown as QuickPhrasesForm)
  const mount = (key: number, sessionId: string) => {
    const input = makeFakeInput(sessionId)
    controller.syncComposer(key, {
      sessionId, inputState: input.state, inputActions: input.actions, menuOpen: false,
      editorElement: null, cardElement: null, focusComposer() {},
    })
    return input
  }
  try {
    const original = mount(1, 'original')
    controller.removeComposer(1)
    const next = mount(2, 'next')
    assert.equal(controller.applyPhraseForComposer(1, 'p'), 'noop')
    assert.deepEqual(original.insertCalls, [])
    assert.deepEqual(next.insertCalls, [])
    assert.equal(controller.applyPhraseForComposer(2, 'p'), 'added')
    assert.equal(next.state.draft, 'next\n\nreview')
  } finally {
    controller.dispose()
  }
})

function mountComposerTest(t: TestContext, phrases = [{ id: 'p', text: 'review' }]) {
  const dom = installDomEnvironment({ fromUrl: import.meta.url })
  const roots = bundle.createRootManager()
  const form = makeFakeForm({ phrases })
  const ctx = makeQuickPhrasesContext(form)
  client.apply(ctx as never)
  t.after(async () => {
    try {
      await roots.unmountAllAsync()
      await ctx.dispose()
      ctx.assertClean([form])
    } finally {
      dom.restore()
    }
  })
  const service = ctx.get(client.QUICK_PHRASES_SERVICE) as QuickPhrasesServiceV1
  const entry = ctx.slots.require('conversation.input.overlay')
  const render = (sessionId: string, input: ReturnType<typeof makeFakeInput>, focusComposer = () => {}) =>
    React.createElement('div', { 'data-composer-card': '' },
      React.createElement('div', { 'data-composer-input': '', contentEditable: true }),
      React.createElement('div', { 'data-composer-overlay': '' },
        React.createElement(entry.component, {
          sessionId, useInput: input.useInput, inputActions: input.actions,
          t: ctx.locale.bind(client.NS), focusComposer,
        })))
  return { dom, roots, service, render }
}

async function mountCorner(t: TestContext, draft = '') {
  const { dom, roots, render, service } = mountComposerTest(t, [
    { id: 'a', text: 'review' }, { id: 'b', text: 'test' }, { id: 'c', text: 'document' },
  ])
  const input = makeFakeInput(draft)
  const { container } = await roots.mountAsync(render('active', input, () => editor.focus()))
  const editor = container.querySelector<HTMLElement>('[data-composer-input]')!
  const corner = container.querySelector<HTMLButtonElement>('[data-dsh-quick-phrases-corner]')!
  const bubbles = () => [...container.querySelectorAll<HTMLButtonElement>('[data-phrase-id]')]
  const press = async (key: string, init: KeyboardEventInit = {}) => {
    const event = new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
    await roots.act(async () => { dom.document.activeElement!.dispatchEvent(event) })
    return event.defaultPrevented
  }
  const open = () => roots.act(async () => { corner.focus(); corner.click() })
  return { dom, roots, service, input, editor, corner, bubbles, press, open }
}

test('keyboard opening starts at the first unused bubble and leaves Tab navigation in document order', async t => {
  const { dom, corner, bubbles, press, open } = await mountCorner(t, 'review')
  await open()
  const [first, last] = bubbles()
  assert.equal(first.dataset.phraseId, 'b')
  assert.ok(dom.document.activeElement === first)
  assert.ok(corner.compareDocumentPosition(first) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING)
  assert.equal(await press('Tab', { shiftKey: true }), false)
  assert.equal(await press('End'), true)
  assert.ok(dom.document.activeElement === last)
  assert.equal(await press('Tab'), false)
  assert.equal(await press('Home'), true)
  assert.ok(dom.document.activeElement === first)
})

test('bubble tooltip anchors settle before focus measurement without suppressing pointer transitions', async t => {
  const { dom, corner, roots, bubbles, press, open } = await mountCorner(t)
  const transition = (button: Element) => dom.window.getComputedStyle(button.closest('.dqp-bubble-slot')!).transition
  const measurements: string[] = []
  corner.parentElement!.addEventListener('focusin', event => {
    const button = event.target as HTMLElement
    if (button.dataset.phraseId) measurements.push(transition(button))
  }, true)
  await open()
  await press('ArrowRight')
  await press('ArrowRight')
  assert.deepEqual(measurements, ['none', 'none', 'none'])
  await press('Escape')
  await roots.act(async () => { corner.dispatchEvent(new dom.window.MouseEvent('pointerover', { bubbles: true })) })
  assert.match(transition(bubbles()[0]), /transform/)
})

test('bubble arrows wrap past popping items and a successful insertion gives the editor focus', async t => {
  const { dom, roots, editor, bubbles, press, open } = await mountCorner(t)
  await open()
  const [first, middle, last] = bubbles()
  await press('ArrowRight')
  assert.ok(dom.document.activeElement === middle)
  await press('ArrowLeft')
  assert.ok(dom.document.activeElement === first)
  await roots.act(async () => { first.click() })
  assert.ok(dom.document.activeElement === editor)
  assert.ok(first.disabled)
  middle.focus()
  for (const [key, target] of [['ArrowUp', last], ['ArrowDown', middle], ['ArrowRight', last], ['ArrowLeft', middle]] as const) {
    assert.equal(await press(key), true, key)
    assert.ok(dom.document.activeElement === target, key)
  }
})

test('bubble Escape respects IME, returns focus and makes retracting bubbles inert immediately', async t => {
  const { dom, roots, input, corner, bubbles, press, open } = await mountCorner(t)
  await open()
  const [first] = bubbles()
  first.focus()
  assert.equal(await press('ArrowDown', { isComposing: true }), false)
  assert.equal(await press('ArrowUp', { ctrlKey: true }), false)
  assert.equal(await press('Escape', { keyCode: 229 }), false)
  assert.equal(await press('Escape', { isComposing: true }), false)
  assert.equal(corner.getAttribute('aria-expanded'), 'true')
  assert.ok(dom.document.activeElement === first)
  assert.equal(await press('Escape'), true)
  assert.equal(corner.getAttribute('aria-expanded'), 'false')
  assert.ok(dom.document.activeElement === corner)
  assert.ok(bubbles().every(button => button.disabled))
  await roots.act(async () => { first.click() })
  assert.deepEqual(input.insertCalls, [])
  assert.equal(await press('Escape'), false)
  await open()
  assert.ok(dom.document.activeElement === first, 'keyboard reopen during retraction')
})

test('bubble focus stays put on pointer open, presenter handoff and an unavailable draft', async t => {
  const { dom, roots, service, input, editor, corner, bubbles, open, press } = await mountCorner(t)
  editor.focus()
  const pointer = (type: string) => roots.act(async () => {
    corner.dispatchEvent(new dom.window.MouseEvent(type, { detail: 1, bubbles: true }))
  })
  await roots.act(async () => { corner.click() })
  assert.ok(dom.document.activeElement === editor, 'an unfocused programmatic click cannot claim focus')
  await pointer('click')
  assert.equal(corner.getAttribute('aria-expanded'), 'false')
  await pointer('click')
  assert.equal(corner.getAttribute('aria-expanded'), 'true')
  assert.ok(dom.document.activeElement === editor)
  await pointer('click')
  await pointer('pointerover')
  assert.ok(dom.document.activeElement === editor)
  let detach = () => {}
  await roots.act(async () => { detach = service.registerPresenter({ id: 'whale', onSummon: () => true }) })
  await open()
  assert.ok(dom.document.activeElement === corner)
  assert.ok(!corner.hasAttribute('aria-expanded'))
  await roots.act(async () => { detach(); input.setState({ draft: '/command' }) })
  await open()
  assert.ok(bubbles().length && bubbles().every(button => button.disabled))
  assert.equal(await press('ArrowDown'), false)
  assert.ok(dom.document.activeElement === corner)
  await roots.act(async () => { input.setState({ draft: 'ready' }) })
  assert.ok(dom.document.activeElement === corner, 'enabling items later must not steal focus')
})

test('switching sessions retires the previous bubble even when the host reuses a slot', async t => {
  const { roots, render } = mountComposerTest(t)
  const blank = makeFakeInput('blank')
  const active = makeFakeInput('active')
  const view = await roots.mountAsync(render('blank', blank))
  const corner = () => view.container.querySelector<HTMLButtonElement>('[data-dsh-quick-phrases-corner]')!
  const bubble = () => view.container.querySelector<HTMLButtonElement>('[data-phrase-id="p"]')!
  await roots.act(async () => { corner().click() })
  const stale = bubble()
  assert.ok(stale)
  await roots.act(async () => { view.root.render(render('active', active)) })
  await roots.act(async () => { stale.click() })
  assert.deepEqual(blank.insertCalls, [])
  assert.deepEqual(active.insertCalls, [])
  await roots.act(async () => { corner().click() })
  await roots.act(async () => { bubble().click() })
  assert.equal(active.state.draft, 'active\n\nreview')
})

test('a companion summoned by hovering a second composer edits that composer only', async t => {
  const { dom, roots, service, render } = mountComposerTest(t)
  const first = makeFakeInput('first')
  const second = makeFakeInput('second')
  const targets: (string | null)[] = []
  service.registerPresenter({ id: 'whale', onSummon() { targets.push(service.composer.getSnapshot().sessionId) } })
  await roots.mountAsync(render('first', first))
  const view = await roots.mountAsync(render('second', second))
  assert.equal(service.composer.getSnapshot().sessionId, 'first')
  const corner = view.container.querySelector<HTMLButtonElement>('[data-dsh-quick-phrases-corner]')!
  await roots.act(async () => { corner.dispatchEvent(new dom.window.MouseEvent('pointerover', { bubbles: true })) })
  assert.deepEqual(targets, ['second'])
  await roots.act(async () => { assert.equal(service.applyPhrase('p'), 'added') })
  assert.deepEqual(first.insertCalls, [])
  assert.equal(second.state.draft, 'second\n\nreview')
})

test('clearing a plain draft after acceptance stays quiet while browser undo can reveal a phrase from an empty draft', async t => {
  const { dom, roots, render } = mountComposerTest(t)
  const input = makeFakeInput('review')
  const view = await roots.mountAsync(render('active', input))
  const editor = view.container.querySelector<HTMLElement>('[data-composer-input]')!
  const corner = view.container.querySelector<HTMLButtonElement>('[data-dsh-quick-phrases-corner]')!
  // A no-op undo must not leak into a later clear by a sender that never enters the native sending phase.
  await roots.act(async () => {
    for (const type of ['keydown', 'keyup']) {
      editor.dispatchEvent(new dom.window.KeyboardEvent(type, { key: 'z', ctrlKey: true, bubbles: true }))
    }
    input.actions.setDraft('')
  })
  assert.equal(corner.getAttribute('aria-expanded'), 'false')
  await roots.act(async () => { input.setState({ draft: 'review' }) })
  await roots.act(async () => {
    editor.dispatchEvent(new dom.window.InputEvent('beforeinput', { inputType: 'historyUndo', bubbles: true }))
    input.setState({ draft: '' })
  })
  assert.equal(corner.getAttribute('aria-expanded'), 'true')
})

test('an open group survives manual deletion and retracts only the remaining bubbles on a plain send', async t => {
  const { dom, roots, render } = mountComposerTest(t, [{ id: 'p', text: 'review' }, { id: 'q', text: 'test' }])
  const input = makeFakeInput('review')
  const view = await roots.mountAsync(render('active', input))
  const editor = view.container.querySelector<HTMLElement>('[data-composer-input]')!
  const corner = view.container.querySelector<HTMLButtonElement>('[data-dsh-quick-phrases-corner]')!
  const bubbles = () => [...view.container.querySelectorAll('[data-phrase-id]')].map(b => b.getAttribute('data-phrase-id'))
  await roots.act(async () => { corner.click() })
  assert.deepEqual(bubbles(), ['q'])
  await roots.act(async () => {
    editor.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }))
    input.setState({ draft: '' })
  })
  assert.equal(corner.getAttribute('aria-expanded'), 'true')
  assert.deepEqual(bubbles(), ['p', 'q'])
  await roots.act(async () => { input.setState({ draft: 'review' }) })
  await roots.act(async () => { input.actions.setDraft('') })
  assert.equal(corner.getAttribute('aria-expanded'), 'false')
  assert.deepEqual(bubbles(), ['q'], 'the accepted phrase must stay hidden throughout retraction')
})

test('Client apply handles the empty-list entry, glowing corner 1–4 circular bubbles, pop/undo/send lifecycle, right-click manager, and Whale handoff', async () => {
  const dom = installDomEnvironment({ fromUrl: import.meta.url })
  const roots = bundle.createRootManager()
  const { createRoot } = await import('react-dom/client')
  try {
    // Start empty: the corner glows as an entry to the settings
    const form = makeFakeForm({ phrases: [], handoffToWhalePost: true })
    let focusCount = 0
    const ctx = makeQuickPhrasesContext(form, { onFocus: () => { focusCount += 1 } })

    client.apply(ctx as never)
    assert.equal(ctx.locale.hasNamespace(client.NS), true)
    assert.equal(Object.keys(ctx.locale.getNamespace(client.NS)!).length, 8)
    assert.deepEqual(
      ['conversation.input.overlay', 'plugins.bundle.config', 'shell.overlay'].filter(name => ctx.slots.has(name)),
      ['conversation.input.overlay', 'plugins.bundle.config', 'shell.overlay'],
    )
    assert.equal(ctx.slots.size, 3)

    const service = ctx.get(client.QUICK_PHRASES_SERVICE) as QuickPhrasesServiceV1
    assert.ok(client.isQuickPhrasesServiceV1(service))

    const t = ctx.locale.bind(client.NS)
    const input = makeFakeInput('帮我优化一下缓存逻辑')
    const card = dom.document.createElement('div')
    card.setAttribute('data-composer-card', '')
    const editor = dom.document.createElement('div')
    editor.setAttribute('data-composer-input', '')
    card.appendChild(editor)
    const undo = (draft: string) => roots.act(async () => {
      editor.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'z', metaKey: true, bubbles: true }))
      input.setState({ draft })
    })
    const overlay = dom.document.createElement('div')
    overlay.setAttribute('data-composer-overlay', '')
    const anchorMount = dom.document.createElement('div')
    overlay.appendChild(anchorMount)
    card.appendChild(overlay)
    dom.document.body.appendChild(card)

    const anchorEntry = ctx.slots.require('conversation.input.overlay')
    const injectedAnchor = (anchorEntry.options.inject as unknown as (sid: string) => Record<string, unknown>)('sess-1')
    const anchorRoot = createRoot(anchorMount)
    await roots.act(async () => {
      anchorRoot.render(React.createElement(anchorEntry.component, {
        sessionId: 'sess-1',
        useInput: input.useInput,
        inputActions: input.actions,
        t,
        ...injectedAnchor,
      }))
    })

    const modalView = await roots.mountSlotAsync(ctx.slots.require('shell.overlay'), { locale: ctx.locale })
    const modalMount = modalView.container

    // 0 phrases -> the corner stays as an entry with the subtle default appearance and a tooltip explaining settings
    const host = () => anchorMount.querySelector('[data-dsh-quick-phrases]')!
    assert.equal(host().getAttribute('data-empty'), 'true')
    assert.equal(host().getAttribute('data-appearance'), 'subtle')
    const anchorCss = anchorMount.querySelector('style')?.textContent ?? ''
    assert.match(anchorCss, /\[data-appearance="subtle"\]/)
    assert.match(anchorCss, /\[data-appearance="luminous"\]/)
    const emptyCorner = anchorMount.querySelector<HTMLButtonElement>('[data-dsh-quick-phrases-corner]')!
    assert.equal(emptyCorner.getAttribute('data-tooltip'), '还没有常用附言 · 右键打开设置')
    assert.equal(emptyCorner.getAttribute('aria-label'), '还没有常用附言 · 右键打开设置')
    assert.equal(emptyCorner.hasAttribute('title'), false, 'one tooltip, not two')
    await roots.act(async () => { emptyCorner.dispatchEvent(new dom.window.MouseEvent('pointerover', { bubbles: true })) })
    assert.ok(!anchorMount.querySelector('[data-dsh-quick-phrases-bubbles]'), 'an empty list blooms nothing')
    assert.ok(!modalMount.querySelector('[role="dialog"]'), 'hovering opens nothing')
    const contextMenu = () => new dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    for (const event of [contextMenu(), new dom.window.MouseEvent('click', { bubbles: true })]) {
      await roots.act(async () => { emptyCorner.dispatchEvent(event) })
      assert.ok(modalMount.querySelector('[role="dialog"]'), `${event.type} on the empty corner opens the manager`)
      await roots.act(async () => { modalMount.querySelector<HTMLButtonElement>('[data-modal-close]')!.click() })
      assert.ok(!modalMount.querySelector('[role="dialog"]'))
    }

    // A list that has not arrived is not an empty one
    await roots.act(async () => { form.publish({ status: 'loading' }) })
    assert.ok(!anchorMount.querySelector('[data-dsh-quick-phrases-corner]'))
    await roots.act(async () => { form.publish({ status: 'ready' }) })
    assert.ok(anchorMount.querySelector('[data-dsh-quick-phrases-corner]'))

    // Populate 5 phrases -> corner appears, and only top 4 bloom as circular bubbles
    await roots.act(async () => {
      await client.savePhrases(form as unknown as QuickPhrasesForm, [
        { id: 'p1', icon: 'sparkle', label: '精简复查', text: '做完后，再回过头来检查一下我们的工作，确保实现是精简的' },
        { id: 'p2', icon: 'test', label: '补充测试', text: '请补充单元测试' },
        { id: 'p3', icon: 'search', text: '先定位根因再动手改' },
        { id: 'p4', icon: 'doc', text: '同步更新文档说明' },
        { id: 'p5', icon: 'git', text: '第五条仅保留在列表中' },
      ], 1)
    })

    const corner = anchorMount.querySelector<HTMLButtonElement>('[data-dsh-quick-phrases-corner]')!
    assert.ok(corner)
    assert.equal(corner.hasAttribute('data-tooltip'), false, 'the extra tooltip belongs to the empty list only')
    assert.ok(corner.title)
    assert.ok(!anchorMount.querySelector('[data-dsh-quick-phrases-bubbles]'), 'bubbles do not auto-open before grazing corner')

    // Graze corner (standalone): 4 circular icon bubbles bloom, stay inside exit zone, and close symmetrically on exit
    const rectOf = (left: number, top: number, right: number, bottom: number) =>
      ({ left, top, right, bottom, width: right - left, height: bottom - top, x: left, y: top, toJSON: () => ({}) }) as DOMRect
    card.getBoundingClientRect = () => rectOf(100, 300, 600, 420)
    host().getBoundingClientRect = () => rectOf(600, 300, 600, 300)
    corner.getBoundingClientRect = () => rectOf(578, 298, 602, 322)
    dom.window.innerWidth = 900

    const pointerEvent = (type: string, init: MouseEventInit & { pointerType?: string } = {}) => {
      const ev = new dom.window.MouseEvent(type, { bubbles: true, cancelable: true, ...init })
      Object.defineProperty(ev, 'pointerType', { value: init.pointerType ?? 'mouse' })
      return ev
    }
    const enterCorner = (pointerType = 'mouse') => roots.act(async () => {
      corner.dispatchEvent(pointerEvent('pointerover', { pointerType, clientX: 590, clientY: 310 }))
    })
    const leaveCorner = () => roots.act(async () => {
      corner.dispatchEvent(new dom.window.MouseEvent('pointerout', { bubbles: true, relatedTarget: dom.document.body }))
    })
    const movePointer = (clientX: number, clientY: number, pointerType = 'mouse') => roots.act(async () => {
      dom.window.dispatchEvent(pointerEvent('pointermove', { clientX, clientY, pointerType }))
    })
    const clickCorner = (opts: { detail?: number; pointerType?: string } = {}) => roots.act(async () => {
      if (opts.pointerType) corner.dispatchEvent(pointerEvent('pointerdown', { pointerType: opts.pointerType }))
      corner.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, detail: opts.detail ?? 0 }))
    })
    const settle = (ms: number) => roots.act(async () => { await new Promise(resolve => setTimeout(resolve, ms)) })
    const bubbleGroup = () => anchorMount.querySelector<HTMLElement>('[data-dsh-quick-phrases-bubbles]')
    const bubbleIds = () => [...anchorMount.querySelectorAll('[data-phrase-id]')].map(b => b.getAttribute('data-phrase-id'))
    await enterCorner()
    await clickCorner({ detail: 1, pointerType: 'mouse' })
    assert.equal(bubbleGroup()?.hasAttribute('data-retracting'), false, 'a click right behind the pointer keeps the fresh bloom')
    assert.equal(corner.getAttribute('aria-expanded'), 'true')
    const initialBubbles = [...anchorMount.querySelectorAll<HTMLButtonElement>('[data-phrase-id]')]
    assert.equal(initialBubbles.length, 4)
    assert.deepEqual(initialBubbles.map(b => b.getAttribute('data-phrase-id')), ['p1', 'p2', 'p3', 'p4'])
    assert.equal(initialBubbles[0].getAttribute('data-icon'), 'sparkle')
    const slotAngles = () => [...anchorMount.querySelectorAll<HTMLElement>('.dqp-bubble-slot')].map(el => el.style.getPropertyValue('--dqp-angle'))
    assert.deepEqual(slotAngles(), ['12deg', '44deg', '76deg', '108deg'], 'bubbles spray diagonally when the right side is free')

    // Moving within the padded corner exit zone and out to the first bubble keeps the spray open
    await movePointer(570, 310)
    assert.equal(bubbleGroup()?.hasAttribute('data-retracting'), false, 'stays open inside padded corner exit zone')
    const p1Pos = client.sprayPoint(12, 74)
    await movePointer(600 + p1Pos.x, 300 + p1Pos.y)
    assert.equal(bubbleGroup()?.hasAttribute('data-retracting'), false, 'stays open on bubble')

    // Click p1 -> appends via insertText, restores focus, pops and disappears, leaving p2/p3/p4 open while inside exit zone
    await roots.act(async () => { initialBubbles[0].click() })
    assert.equal(input.state.draft, '帮我优化一下缓存逻辑\n\n做完后，再回过头来检查一下我们的工作，确保实现是精简的')
    assert.equal(input.insertCalls.length, 1)
    assert.equal(input.setDraftCalls.length, 0)
    assert.equal(focusCount, 1)
    assert.equal(anchorMount.querySelector('[data-phrase-id="p1"]')?.getAttribute('data-popping'), 'true')
    await settle(260)
    assert.ok(!anchorMount.querySelector('[data-phrase-id="p1"]'), 'popped bubble vanishes after animation')
    assert.deepEqual(bubbleIds(), ['p2', 'p3', 'p4'], 'remaining bubbles stay open while pointer remains in exit zone')
    assert.deepEqual(slotAngles(), ['28deg', '62deg', '96deg'], 'remaining bubbles close ranks along the arc')
    // Pointer sitting where p1 just popped still stays inside peak exit zone
    await movePointer(600 + p1Pos.x, 300 + p1Pos.y)
    assert.equal(bubbleGroup()?.hasAttribute('data-retracting'), false, 'popping an outer bubble never drops pointer out of exit zone')

    // Moving pointer outside the exit zone symmetrically retracts and closes the bubbles
    await movePointer(420, 360)
    assert.equal(bubbleGroup()?.getAttribute('data-retracting'), 'true', 'leaving exit zone glides bubbles back')
    assert.equal(corner.getAttribute('aria-expanded'), 'false')
    await settle(280)
    assert.ok(!bubbleGroup())

    // Undo (⌘Z) while closed opens the N-1 remaining bubbles first, then blooms the restored N-th bubble in
    await undo('帮我优化一下缓存逻辑')
    assert.equal(bubbleGroup()?.hasAttribute('data-retracting'), false, 'undo while closed opens the queue')
    assert.deepEqual(bubbleIds(), ['p2', 'p3', 'p4'], 'stage 1 opens the N-1 remaining bubbles first')
    // Moving mouse across composer while travelling toward the corner does not prematurely slam the undo reveal shut
    await movePointer(460, 350)
    assert.equal(bubbleGroup()?.hasAttribute('data-retracting'), false)
    await settle(260)
    assert.deepEqual(bubbleIds(), ['p1', 'p2', 'p3', 'p4'], 'stage 2 blooms the restored N-th bubble back into place')
    // Entering the exit zone hands off seamlessly to normal hover/exit-zone close
    await movePointer(590, 310)
    await movePointer(420, 360)
    assert.equal(bubbleGroup()?.getAttribute('data-retracting'), 'true')
    await settle(280)
    assert.ok(!bubbleGroup())

    // Undo while closed when pointer never enters exit zone auto-retracts after the hold window
    await enterCorner()
    await roots.act(async () => { anchorMount.querySelector<HTMLButtonElement>('[data-phrase-id="p3"]')!.click() })
    await settle(260)
    await movePointer(420, 360)
    await settle(280)
    assert.ok(!bubbleGroup())
    await undo('帮我优化一下缓存逻辑')
    assert.deepEqual(bubbleIds(), ['p1', 'p2', 'p4'], 'stage 1 opens N-1 remaining bubbles')
    await settle(260)
    assert.deepEqual(bubbleIds(), ['p1', 'p2', 'p3', 'p4'], 'stage 2 blooms restored p3 in')
    await settle(1560)
    assert.equal(bubbleGroup()?.getAttribute('data-retracting'), 'true', 'undo reveal auto-retracts if pointer never enters exit zone')
    await settle(280)
    assert.ok(!bubbleGroup())

    // Popping all 4 bubbles closes cleanly; undoing one with 0 others remaining blooms it immediately
    await clickCorner({ detail: 0 })
    for (const id of ['p1', 'p2', 'p3', 'p4']) {
      await roots.act(async () => { anchorMount.querySelector<HTMLButtonElement>(`[data-phrase-id="${id}"]`)!.click() })
    }
    await settle(260)
    assert.equal(corner.getAttribute('aria-expanded'), 'false', 'closes cleanly once every top bubble is applied')
    await settle(280)
    assert.ok(!bubbleGroup())
    await undo(input.state.draft.replace(/\n\n同步更新文档说明$/, ''))
    assert.deepEqual(bubbleIds(), ['p4'], 'undoing when no other bubbles remain blooms the restored bubble right away')
    await clickCorner({ detail: 0 })
    await settle(280)
    await undo('帮我优化一下缓存逻辑')
    await clickCorner({ detail: 0 })
    await settle(280)

    // Left click toggles symmetrically without pinning: mouse click opens, leaving exit zone still closes; rapid clicks toggle immediately
    await clickCorner({ detail: 1, pointerType: 'mouse' })
    assert.deepEqual(bubbleIds(), ['p1', 'p2', 'p3', 'p4'])
    await movePointer(420, 360)
    assert.equal(bubbleGroup()?.getAttribute('data-retracting'), 'true', 'click-opened bubbles are not pinned and close on exit')
    await settle(280)
    assert.ok(!bubbleGroup())

    await clickCorner({ detail: 1, pointerType: 'mouse' })
    assert.deepEqual(bubbleIds(), ['p1', 'p2', 'p3', 'p4'])
    await clickCorner({ detail: 1, pointerType: 'mouse' })
    assert.equal(bubbleGroup()?.getAttribute('data-retracting'), 'true', 'second click closes immediately without hover grace')
    await clickCorner({ detail: 1, pointerType: 'mouse' })
    assert.equal(bubbleGroup()?.hasAttribute('data-retracting'), false, 'reopening mid-retraction turns the bubbles around')
    await settle(280)
    assert.ok(bubbleGroup(), 'the interrupted retraction never unmounts them')

    // Touch ignores hover-open and toggles via tap / outside tap
    await clickCorner({ detail: 1, pointerType: 'mouse' })
    await settle(280)
    await enterCorner('touch')
    assert.ok(!bubbleGroup(), 'touch pointerover does not hover-open')
    await clickCorner({ detail: 1, pointerType: 'touch' })
    assert.deepEqual(bubbleIds(), ['p1', 'p2', 'p3', 'p4'])
    await roots.act(async () => {
      card.dispatchEvent(pointerEvent('pointerdown', { pointerType: 'touch', clientX: 200, clientY: 360 }))
    })
    assert.equal(bubbleGroup()?.getAttribute('data-retracting'), 'true', 'tapping outside closes touch-opened bubbles')
    await settle(280)

    // Keyboard opens with Escape dismissal, and manual draft clearing never closes open bubbles
    await clickCorner({ detail: 0 })
    assert.deepEqual(bubbleIds(), ['p1', 'p2', 'p3', 'p4'])
    await roots.act(async () => {
      editor.dispatchEvent(new dom.window.InputEvent('beforeinput', { inputType: 'deleteByCut', bubbles: true }))
      input.setState({ draft: '' })
    })
    await settle(260)
    assert.equal(bubbleGroup()?.hasAttribute('data-retracting'), false, 'an emptied draft is not a send')
    await roots.act(async () => {
      corner.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    assert.equal(bubbleGroup()?.getAttribute('data-retracting'), 'true', 'Escape closes open bubbles')
    await settle(280)

    // A refused send brings the bubbles back; an accepted send retracts them without triggering an undo reveal
    await clickCorner({ detail: 0 })
    await roots.act(async () => { anchorMount.querySelector<HTMLButtonElement>('[data-phrase-id="p2"]')!.click() })
    await settle(260)
    assert.deepEqual(bubbleIds(), ['p1', 'p3', 'p4'])
    await roots.act(async () => { input.setState({ phase: 'sending' }) })
    assert.equal(bubbleGroup()?.getAttribute('data-retracting'), 'true')
    assert.deepEqual(bubbleIds(), ['p1', 'p3', 'p4'], 'used phrases stay gone while sending')
    await roots.act(async () => { input.setState({ phase: 'plain' }) })
    assert.equal(bubbleGroup()?.hasAttribute('data-retracting'), false, 'a refused send keeps the draft and its bubbles')
    assert.deepEqual(bubbleIds(), ['p1', 'p3', 'p4'])
    await roots.act(async () => { input.setState({ phase: 'sending' }) })
    await roots.act(async () => { input.setState({ phase: 'plain', draft: '' }) })
    assert.equal(bubbleGroup()?.getAttribute('data-retracting'), 'true')
    assert.deepEqual(bubbleIds(), ['p1', 'p3', 'p4'], 'the emptied draft does not resurrect used phrases mid-retraction')
    await settle(280)
    assert.ok(!bubbleGroup(), 'accepted send clears bubbles without triggering an undo reveal')

    // Accepted send while already closed with an applied phrase also never triggers an undo reveal
    await clickCorner({ detail: 0 })
    await roots.act(async () => { anchorMount.querySelector<HTMLButtonElement>('[data-phrase-id="p2"]')!.click() })
    await settle(260)
    await clickCorner({ detail: 0 })
    await settle(280)
    assert.ok(!bubbleGroup())
    await roots.act(async () => { input.setState({ phase: 'sending' }) })
    await roots.act(async () => { input.setState({ phase: 'plain', draft: '' }) })
    assert.ok(!bubbleGroup(), 'sending while closed never triggers undo reveal')

    // Right-click glowing corner opens Manager modal directly
    await roots.act(async () => { corner.dispatchEvent(contextMenu()) })
    const dialog = modalMount.querySelector('[role="dialog"]')
    assert.ok(dialog, 'right-clicking glowing corner opens manager modal')
    assert.ok(dialog.querySelector('.dqp-top-note'), 'shows top-4 hint when >4 phrases exist')

    // Add a new phrase via modal: auto-growing no-resize textarea + icon-matched Tab recommendation completion
    const addBtn = [...dialog.querySelectorAll('button')].find(b => b.textContent?.includes('添加'))!
    await roots.act(async () => { addBtn.click() })
    const modalCss = modalMount.querySelector('style')?.textContent ?? ''
    assert.match(modalCss, /\.dqp-textarea\s*\{[^}]*resize:\s*none/)
    assert.match(modalCss, /\.dqp-textarea\s*\{[^}]*field-sizing:\s*content/)
    assert.doesNotMatch(modalCss, /resize:\s*vertical/)

    const textarea = dialog.querySelector<HTMLTextAreaElement>('textarea')!
    const labelInput = dialog.querySelector<HTMLInputElement>('input')!
    const boltChoice = dialog.querySelector<HTMLButtonElement>('[data-icon-option="bolt"]')!
    assert.ok(boltChoice)
    assert.ok(dialog.querySelector('[data-action="accept-recommendation"]'), 'shows Tab fill hint when textarea is empty')
    await roots.act(async () => { boltChoice.click() })
    assert.equal(textarea.placeholder, client.LABELS.zh.preset_bolt)
    assert.equal(labelInput.placeholder, client.LABELS.zh.icon_bolt)

    // Shift+Tab never hijacks backward focus navigation
    const shiftTab = new dom.window.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })
    await roots.act(async () => { textarea.dispatchEvent(shiftTab) })
    assert.equal(shiftTab.defaultPrevented, false)
    assert.equal(textarea.value, '')

    // Plain Tab on empty textarea fills icon-matched phrase + label and puts caret at end
    const tabFill = new dom.window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    await roots.act(async () => { textarea.dispatchEvent(tabFill) })
    assert.equal(tabFill.defaultPrevented, true)
    assert.equal(textarea.value, client.LABELS.zh.preset_bolt)
    assert.equal(labelInput.value, client.LABELS.zh.icon_bolt)
    assert.equal(textarea.selectionStart, textarea.value.length)
    assert.ok(!dialog.querySelector('[data-action="accept-recommendation"]'))

    // Pressing Tab again once filled lets focus advance normally
    const tabNext = new dom.window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    await roots.act(async () => { textarea.dispatchEvent(tabNext) })
    assert.equal(tabNext.defaultPrevented, false)

    // Tab completion preserves an explicit custom label if already typed
    const setTextarea = Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value')!.set!
    const setInput = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!
    await roots.act(async () => {
      setTextarea.call(textarea, '')
      textarea.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
      setInput.call(labelInput, '性能守卫')
      labelInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    })
    const tabPreserve = new dom.window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    await roots.act(async () => { textarea.dispatchEvent(tabPreserve) })
    assert.equal(tabPreserve.defaultPrevented, true)
    assert.equal(textarea.value, client.LABELS.zh.preset_bolt)
    assert.equal(labelInput.value, '性能守卫')

    // User can still replace with custom text and submit via ⌘Enter
    await roots.act(async () => {
      setTextarea.call(textarea, '最后再跑一遍基准测试')
      textarea.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    })
    await roots.act(async () => {
      textarea.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true, cancelable: true }))
    })
    assert.equal(service.state.getSnapshot().phrases.length, 6)
    assert.equal(service.state.getSnapshot().phrases[5].icon, 'bolt')
    assert.equal(service.state.getSnapshot().phrases[5].label, '性能守卫')

    // Companion presenter handoff: grazing corner summons presenter instead of blooming standalone bubbles
    let summoned = 0
    let acceptSummon = true
    let dismissed = 0
    let presenting = false
    let unregisterPresenter = () => {}
    await roots.act(async () => {
      unregisterPresenter = service.registerPresenter({
        id: 'whale-post',
        onSummon() {
          summoned += 1
          presenting = acceptSummon
          return acceptSummon
        },
        onDismiss() {
          if (!presenting) return false
          dismissed += 1
          presenting = false
          return true
        },
      })
    })
    await leaveCorner()
    await enterCorner()
    assert.equal(summoned, 1)
    assert.ok(!bubbleGroup())

    // Left click puts the presenter away; with nothing out it summons again
    await clickCorner()
    assert.deepEqual([summoned, dismissed], [1, 1])
    await clickCorner()
    assert.deepEqual([summoned, dismissed], [2, 1])
    await clickCorner()
    assert.deepEqual([summoned, dismissed], [2, 2])

    // When presenter declines (returns false, e.g. pond locked by active dialog), corner falls back to standalone bubbles
    acceptSummon = false
    await clickCorner()
    assert.equal(summoned, 3)
    assert.ok(anchorMount.querySelector('[data-dsh-quick-phrases-bubbles]'), 'declined handoff falls back to standalone corner bubbles')

    // Once presenter accepts again, grazing corner dismisses the fallback bubbles
    acceptSummon = true
    await leaveCorner()
    await enterCorner()
    assert.equal(summoned, 4)
    await settle(280)
    assert.ok(!bubbleGroup())

    // Presenter applies phrase via v1 service
    await roots.act(async () => { input.setState({ draft: '先排查并发问题' }) })
    await roots.act(async () => {
      assert.equal(service.applyPhrase('p2'), 'added')
      assert.equal(service.applyPhrase('p2'), 'noop', 'already-applied phrase is a no-op')
    })
    assert.equal(input.state.draft, '先排查并发问题\n\n请补充单元测试')

    // Trigger menu opens -> hides corner glow cleanly
    const triggerMenu = dom.document.createElement('div')
    triggerMenu.setAttribute('data-trigger-menu', '')
    // DSH mounts the menu inside its own slot wrapper, not directly under the overlay
    const menuSlot = dom.document.createElement('div')
    await roots.act(async () => { overlay.appendChild(menuSlot) })
    await roots.act(async () => { menuSlot.appendChild(triggerMenu) })
    assert.equal(anchorMount.querySelector('[data-dsh-quick-phrases]')?.getAttribute('data-hidden'), 'true')
    await roots.act(async () => { triggerMenu.remove() })
    assert.equal(anchorMount.querySelector('[data-dsh-quick-phrases]')?.getAttribute('data-hidden'), null)

    // Settings panel renders in page view, returns null in summary view, switches appearance live, and toggles handoff
    const settingsEntry = ctx.slots.require('plugins.bundle.config')
    assert.equal(settingsEntry.component({ view: 'summary', t }), null)
    const settingsView = await roots.mountSlotAsync(settingsEntry, { locale: ctx.locale, ownerProps: { view: 'page' } })
    const settingsMount = settingsView.container
    assert.ok(settingsMount.querySelector('[data-state-dot="done"]'))

    const appearanceRow = settingsMount.querySelector('[data-dsh-quick-phrases-appearance]')!
    const subtleTab = appearanceRow.querySelector<HTMLButtonElement>('[role="tab"][data-value="subtle"]')!
    const luminousTab = appearanceRow.querySelector<HTMLButtonElement>('[role="tab"][data-value="luminous"]')!
    assert.equal(subtleTab.getAttribute('aria-selected'), 'true')
    assert.equal(luminousTab.getAttribute('aria-selected'), 'false')
    assert.match(appearanceRow.textContent ?? '', new RegExp(client.LABELS.zh.appearanceHintSubtle))
    assert.equal(host().getAttribute('data-appearance'), 'subtle')

    await roots.act(async () => { luminousTab.click() })
    assert.equal(form.getSnapshot().value?.appearance, 'luminous')
    assert.equal(luminousTab.getAttribute('aria-selected'), 'true')
    assert.match(appearanceRow.textContent ?? '', new RegExp(client.LABELS.zh.appearanceHintLuminous))
    assert.equal(host().getAttribute('data-appearance'), 'luminous')

    await roots.act(async () => { subtleTab.click() })
    assert.equal(form.getSnapshot().value?.appearance, 'subtle')
    assert.equal(host().getAttribute('data-appearance'), 'subtle')

    // Appearance save failure surfaces inline on the appearance row only
    const failingForm = makeFakeForm({ phrases: [], appearance: 'subtle', handoffToWhalePost: true }, { failMutate: true })
    const failCtx = makeQuickPhrasesContext(failingForm, { hasBinding: false })
    client.apply(failCtx as never)
    const failRoots = bundle.createRootManager()
    const failView = await failRoots.mountSlotAsync(failCtx.slots.require('plugins.bundle.config'), {
      locale: failCtx.locale,
      ownerProps: { view: 'page' },
    })
    const failMount = failView.container
    await failRoots.act(async () => {
      failMount.querySelector<HTMLButtonElement>('[data-dsh-quick-phrases-appearance] [role="tab"][data-value="luminous"]')!.click()
    })
    assert.equal(
      failMount.querySelector('[data-dsh-quick-phrases-appearance]')?.parentElement?.querySelector('[role="alert"]')?.textContent,
      client.LABELS.zh.saveFailed,
    )
    assert.ok(
      !failMount.querySelector('[data-dsh-quick-phrases-handoff]')?.parentElement?.querySelector('[role="alert"]'),
    )
    await failRoots.unmountAllAsync()
    await failCtx.dispose()
    failCtx.assertClean([failingForm])

    const handoffSwitch = settingsMount.querySelector<HTMLButtonElement>('[role="switch"]')!
    await roots.act(async () => { handoffSwitch.click() })
    assert.equal(service.state.getSnapshot().handoffEnabled, false)

    // With handoff disabled, grazing corner blooms standalone bubbles again
    await clickCorner()
    assert.ok(bubbleGroup())

    await roots.act(async () => { unregisterPresenter() })
    assert.equal(service.state.getSnapshot().presenterCount, 0)

    await roots.act(async () => { anchorRoot.unmount() })
    await roots.unmountAllAsync()
    await ctx.dispose()
    assert.equal(ctx.slots.size, 0)
    assert.equal(ctx.get(client.QUICK_PHRASES_SERVICE), undefined)
    assert.equal(ctx.locale.hasNamespace(client.NS), false)
    ctx.assertClean([form])
  } finally {
    await roots.unmountAllAsync()
    dom.restore()
  }
})

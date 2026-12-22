import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { bySel, q, typeDraft, type Pilot, type SceneContext } from '@miorin/dsh-plugin-shots'

const phrasesFor = ({ pick }: SceneContext) => [
  { id: 'qp-review', icon: 'search', label: pick('回头检查', 'Review again'), text: pick('做完后回头检查一遍，确保实现精简。', 'Review the work again when done and keep it simple.') },
  { id: 'qp-test', icon: 'test', label: pick('补上测试', 'Add tests'), text: pick('补上测试并运行。', 'Add tests and run them.') },
  { id: 'qp-plan', icon: 'plan', label: pick('先列计划', 'Plan first'), text: pick('先列出计划，再动手。', 'Outline a plan before you start.') },
]
const card = bySel('[data-composer-card]')
const bubbles = q('[data-dsh-quick-phrases-bubbles]')

export default {
  locales: ['zh', 'en'],
  async seed({ home }, context) {
    const patch = join(home, 'profiles/web/cordis.patch.yml')
    const profile = (await readFile(patch, 'utf8')).replace('name: Fixture model', `name: ${context.pick('演示模型', 'Demo model')}`)
    await writeFile(patch, `${profile}- id: dsh-quick-phrases\n  config:\n    phrases: ${JSON.stringify(phrasesFor(context))}\n`)
  },
  scenes: [{
    id: 'main',
    async capture(page, context) {
      const phrases = phrasesFor(context)
      if (!await page.eval(`Boolean(${bubbles})`)) {
        await typeDraft(page, context.pick('整理这次发布的改动', 'Summarize the changes in this release'))
        // Hovering opens the bubbles. A click would put them away again.
        await page.hover(bySel('[data-dsh-quick-phrases-corner]'))
      }
      const witness = await page.waitFor(`(() => {
        const labels = [...((${bubbles})?.querySelectorAll('.dqp-bubble') ?? [])].map(bubble => bubble.getAttribute('aria-label'))
        return labels.length === ${phrases.length} && { labels }
      })()`)
      // The bubbles bob gently above the corner, so leave a fixed margin instead of framing them.
      return { finder: card, padding: 64, isolate: true, witness }
    },
  }],
} satisfies Pilot

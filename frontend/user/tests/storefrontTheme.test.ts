import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { nextTick } from 'vue'
import { createMemoryStorage } from '../src/utils/storageFallback.ts'

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const bootScript = html.match(/<script data-cfasync="false">([\s\S]*?)<\/script>/)?.[1]
assert.ok(bootScript)

function firstPaint(values: Record<string, string>, search = '') {
  const localStorage = createMemoryStorage()
  for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value)
  const colors = new Map<string, string>()
  const style = {
    colorScheme: '',
    setProperty: (key: string, value: string) => colors.set(key, value),
  }
  const root = { classList: { add() {}, remove() {} }, style, setAttribute() {}, hasAttribute: () => true }
  const document = { documentElement: root, querySelector: () => null }
  const matchMedia = () => ({ matches: true, addEventListener() {} })
  const window = { location: { search }, matchMedia }
  runInNewContext(bootScript!, { window, document, localStorage, URLSearchParams, matchMedia })
  return { localStorage, document, window, theme: style.colorScheme, background: colors.get('--boot-bg') }
}

test('the boot screen follows template preview and reset without changing the saved template', () => {
  const saved = { 'dj-storefront-template': 'luna', 'dj-storefront-template-last': 'vault' }
  assert.equal(firstPaint(saved).background, '#e3f1fc')
  const preview = firstPaint(saved, '?template=atelier')
  assert.equal(preview.background, '#f8fafc')
  assert.equal(preview.localStorage.getItem('dj-storefront-template'), 'luna')
  assert.equal(firstPaint({ ...saved, 'dj-storefront-template': 'invalid' }).background, '#f6f6fb')
  assert.equal(firstPaint(saved, '?template=reset').background, '#f6f6fb')
  assert.equal(firstPaint(saved, '?template=constructor').background, '#e3f1fc')
  assert.equal(firstPaint({ dujiao_theme_site_default: 'system' }, '?template=atelier').background, '#08090d')
})

test('the first paint and Vue preserve legacy preferences without overriding a newer choice', async () => {
  const cases: { saved: Record<string, string>, first: string, after: string, choice: string | null }[] = [
    { saved: {}, first: 'light', after: 'dark', choice: null },
    { saved: { dujiao_theme: 'light' }, first: 'light', after: 'light', choice: 'light' },
    { saved: { dujiao_theme: 'dark', dujiao_theme_choice: 'light' }, first: 'light', after: 'light', choice: 'light' },
    { saved: { dujiao_theme: 'invalid', dujiao_theme_site_default: 'system' }, first: 'dark', after: 'dark', choice: null },
  ]
  for (const [index, item] of cases.entries()) {
    const { window, document, localStorage, theme } = firstPaint(item.saved)
    assert.equal(theme, item.first)
    const previous = Object.keys({ window, document, localStorage }).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const)
    try {
      Object.assign(globalThis, { window, document, localStorage })
      const module = await import('../src/utils/theme.ts?case=' + index)
      const state = module.useTheme()
      assert.equal(state.theme.value, theme)
      assert.equal(localStorage.getItem('dujiao_theme_choice'), item.choice)
      module.initTheme('dark')
      await nextTick()
      assert.equal(document.documentElement.style.colorScheme, item.after)
      state.toggleTheme()
      const manual = state.theme.value
      module.initTheme('system')
      await nextTick()
      assert.equal(document.documentElement.style.colorScheme, manual)
      assert.equal(localStorage.getItem('dujiao_theme_choice'), manual)
    } finally {
      for (const [key, descriptor] of previous) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor)
        else Reflect.deleteProperty(globalThis, key)
      }
    }
  }
})

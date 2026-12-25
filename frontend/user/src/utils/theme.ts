import { ref, watch } from 'vue'
import { syncThemeColorMeta } from './bootScreen.ts'

// 手动选择优先于站点默认主题。首帧的同一判断见 index.html。
const THEME_CHOICE_KEY = 'dujiao_theme_choice'
const LEGACY_THEME_KEY = 'dujiao_theme'
const SITE_DEFAULT_KEY = 'dujiao_theme_site_default'

type Theme = 'light' | 'dark'
export type ThemeMode = Theme | 'system'

const isTheme = (value: unknown): value is Theme => value === 'light' || value === 'dark'
const normalizeMode = (mode: unknown): ThemeMode => mode === 'system' || isTheme(mode) ? mode : 'light'

const readStorage = (key: string) => {
    try {
        return localStorage.getItem(key)
    } catch {
        return null
    }
}

const writeStorage = (key: string, value: string) => {
    try {
        localStorage.setItem(key, value)
    } catch {
        // 隐私模式下仍按本次访问的选择渲染。
    }
}

const getSavedTheme = (): Theme | null => {
    const choice = readStorage(THEME_CHOICE_KEY)
    if (isTheme(choice)) return choice
    const legacy = readStorage(LEGACY_THEME_KEY)
    if (!isTheme(legacy)) return null
    writeStorage(THEME_CHOICE_KEY, legacy)
    return legacy
}

const resolveTheme = (mode: ThemeMode): Theme => {
    if (mode !== 'system') return mode
    try {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    } catch {
        return 'light'
    }
}

const choice = getSavedTheme()
let hasManualChoice = choice !== null
let siteMode = normalizeMode(readStorage(SITE_DEFAULT_KEY))
const theme = ref<Theme>(choice ?? resolveTheme(siteMode))

export const initTheme = (mode?: unknown) => {
    siteMode = normalizeMode(mode)
    writeStorage(SITE_DEFAULT_KEY, siteMode)
    if (!hasManualChoice) theme.value = resolveTheme(siteMode)
}

const applyTheme = (newTheme: Theme) => {
    const root = document.documentElement
    if (newTheme === 'dark') {
        root.classList.add('dark')
    } else {
        root.classList.remove('dark')
    }
    // 让滚动条、表单控件等浏览器原生部分也跟随主题
    root.style.colorScheme = newTheme
    // 启动背景还在时 body 是透明的，地址栏颜色由内联脚本负责，撤掉背景时再同步
    if (!root.hasAttribute('data-boot')) syncThemeColorMeta()
}

watch(theme, (newVal) => {
    applyTheme(newVal)
}, { immediate: true, flush: 'post' })

// 没手动选过时，页面开着期间系统主题变化也跟随，和重新打开页面的结果保持一致
try {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (!hasManualChoice && siteMode === 'system') theme.value = resolveTheme(siteMode)
    })
} catch {
    // 不支持时只是不会实时跟随，打开页面时的判断不受影响
}

export const useTheme = () => {
    const toggleTheme = () => {
        hasManualChoice = true
        theme.value = theme.value === 'dark' ? 'light' : 'dark'
        writeStorage(THEME_CHOICE_KEY, theme.value)
    }

    return {
        theme,
        toggleTheme
    }
}

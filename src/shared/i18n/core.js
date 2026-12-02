import { createContext, useContext } from 'react'

export const STORAGE_KEY = 'smartomni_lang'
export const DEFAULT_LANG = 'vi'
export const SUPPORTED_LANGS = ['vi', 'en']

const viModules = import.meta.glob('./locales/vi/*.js', { eager: true })
const enModules = import.meta.glob('./locales/en/*.js', { eager: true })

function buildDictionary(modules) {
  const dict = {}
  for (const [path, mod] of Object.entries(modules)) {
    const match = path.match(/\/([^/]+)\.js$/)
    if (!match) continue
    dict[match[1]] = mod.default || mod
  }
  return dict
}

export const dictionaries = {
  vi: buildDictionary(viModules),
  en: buildDictionary(enModules),
}

function readInitialLang() {
  if (typeof window === 'undefined') return DEFAULT_LANG
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved && SUPPORTED_LANGS.includes(saved)) return saved
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LANG
}

let currentLang = readInitialLang()
const listeners = new Set()

if (typeof document !== 'undefined') {
  document.documentElement.lang = currentLang
}

export function getLang() {
  return currentLang
}

export function getLocale(lang = currentLang) {
  return lang === 'en' ? 'en-US' : 'vi-VN'
}

export function setLang(nextLang) {
  if (!SUPPORTED_LANGS.includes(nextLang) || nextLang === currentLang) return
  currentLang = nextLang
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, nextLang)
    } catch {
      // ignore storage errors
    }
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = nextLang
  }
  listeners.forEach(fn => fn(nextLang))
}

export function subscribeLang(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function lookup(dict, key) {
  if (!dict || typeof key !== 'string') return undefined
  const dot = key.indexOf('.')
  if (dot === -1) return dict[key]
  const ns = key.slice(0, dot)
  const rest = key.slice(dot + 1)
  const nsObj = dict[ns]
  if (!nsObj || typeof nsObj !== 'object') return undefined
  if (Object.prototype.hasOwnProperty.call(nsObj, rest)) return nsObj[rest]
  const parts = rest.split('.')
  let cur = nsObj
  for (const part of parts) {
    if (cur == null || typeof cur !== 'object') return undefined
    cur = cur[part]
  }
  return cur
}

function interpolate(template, params) {
  if (typeof template !== 'string' || !params) return template
  return template.replace(/\{\{(\w+)\}\}|\{(\w+)\}/g, (match, k1, k2) => {
    const k = k1 ?? k2
    return params[k] !== undefined && params[k] !== null ? String(params[k]) : match
  })
}

export function translate(lang, key, params) {
  let value = lookup(dictionaries[lang], key)
  if (value === undefined && lang !== 'en') {
    value = lookup(dictionaries.en, key)
  }
  if (value === undefined && lang !== 'vi') {
    value = lookup(dictionaries.vi, key)
  }
  if (value === undefined) return key
  if (typeof value === 'string') return interpolate(value, params)
  return value
}

export function t(key, params) {
  return translate(currentLang, key, params)
}

export function pick(viText, enText, lang = currentLang) {
  return lang === 'en' ? enText : viText
}

export const I18nContext = createContext({
  lang: DEFAULT_LANG,
  locale: getLocale(DEFAULT_LANG),
  setLang,
  t,
  pick: (viText, enText) => pick(viText, enText, DEFAULT_LANG),
})

export function useI18n() {
  return useContext(I18nContext)
}

import { useEffect, useMemo, useState } from 'react'
import { getLang, getLocale, loadLanguage, isLanguageLoaded, I18nContext, pick, setLang, subscribeLang, translate } from './core'

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(getLang)
  const [ready, setReady] = useState(() => isLanguageLoaded(getLang()))
  const [error, setError] = useState(false)

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  useEffect(() => subscribeLang(next => { setLangState(next); setReady(true) }), [])
  useEffect(() => {
    let active = true
    loadLanguage(lang).then(() => { if (active) setReady(true) }).catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [lang])

  const value = useMemo(() => ({
    lang,
    locale: getLocale(lang),
    setLang,
    t: (key, params) => translate(lang, key, params),
    pick: (viText, enText) => pick(viText, enText, lang),
  }), [lang])

  if (!ready) return <main role={error ? 'alert' : 'status'} style={{ minHeight: '100svh', display: 'grid', placeContent: 'center', gap: 16, textAlign: 'center' }}>
    <p>{error ? 'Không thể tải ngôn ngữ / Could not load language' : 'Đang tải / Loading…'}</p>
    {error && <button type="button" onClick={() => window.location.reload()}>Thử lại / Retry</button>}
  </main>
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

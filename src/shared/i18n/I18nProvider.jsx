import { useEffect, useMemo, useState } from 'react'
import { getLang, getLocale, I18nContext, pick, setLang, subscribeLang, translate } from './core'

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(getLang)

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  useEffect(() => subscribeLang(setLangState), [])

  const value = useMemo(() => ({
    lang,
    locale: getLocale(lang),
    setLang,
    t: (key, params) => translate(lang, key, params),
    pick: (viText, enText) => pick(viText, enText, lang),
  }), [lang])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

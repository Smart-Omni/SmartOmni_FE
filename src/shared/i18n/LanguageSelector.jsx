import { useId, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { Select } from 'radix-ui'
import { useI18n, SUPPORTED_LANGS } from './index'
import css from './LanguageSelector.module.css'
import { CountryFlag } from '@/shared/components/CountryFlag'

const names = { vi: 'Tiếng Việt', en: 'English', ko: '한국어', ja: '日本語' }
const messages = { vi: 'Không thể tải ngôn ngữ. Vui lòng thử lại.', en: 'Could not load language. Please try again.', ko: '언어를 불러올 수 없습니다. 다시 시도해 주세요.', ja: '言語を読み込めませんでした。もう一度お試しください。' }

const flagCodes = { vi: 'VN', en: 'GB', ko: 'KR', ja: 'JP' }

export function LanguageSelector({ compact = false }) {
  const { lang, setLang } = useI18n()
  const id = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function change(code) {
    setBusy(true); setError(false)
    try { await setLang(code) } catch { setError(true) } finally { setBusy(false) }
  }
  return <div className={css.container}>
    <Select.Root value={lang} onValueChange={change} disabled={busy}>
      <Select.Trigger className={`${css.control} ${compact ? css.compact : ''}`} data-value={lang} aria-busy={busy} aria-label="Language / Ngôn ngữ / 언어 / 言語" aria-describedby={error ? id : undefined}>
        <CountryFlag code={flagCodes[lang]} className={css.flag} /><span className={css.value}>{compact ? lang.toUpperCase() : names[lang]}</span><Select.Icon asChild><ChevronDown size={13} aria-hidden="true" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal><Select.Content className={css.menu} position="popper" align="end" sideOffset={7} collisionPadding={12}>
        <Select.Viewport>{SUPPORTED_LANGS.map(code => <Select.Item className={css.option} key={code} value={code} textValue={names[code]} lang={code}>
          <CountryFlag code={flagCodes[code]} className={css.flag} /><Select.ItemText>{names[code]}</Select.ItemText><Select.ItemIndicator className={css.indicator}><Check size={14} aria-hidden="true" /></Select.ItemIndicator>
        </Select.Item>)}</Select.Viewport>
      </Select.Content></Select.Portal>
    </Select.Root>
    {error && <span id={id} className={css.error} role="alert">{messages[lang]}</span>}
  </div>
}

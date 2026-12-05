import { useId, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { Select } from 'radix-ui'
import { useI18n, SUPPORTED_LANGS } from './index'
import css from './LanguageSelector.module.css'

const names = { vi: 'Tiếng Việt', en: 'English', ko: '한국어', ja: '日本語' }
const messages = { vi: 'Không thể tải ngôn ngữ. Vui lòng thử lại.', en: 'Could not load language. Please try again.', ko: '언어를 불러올 수 없습니다. 다시 시도해 주세요.', ja: '言語を読み込めませんでした。もう一度お試しください。' }

function LanguageFlag({ code }) {
  return <svg className={css.flag} viewBox="0 0 60 40" aria-hidden="true" focusable="false">
    {code === 'vi' && <><path fill="#da251d" d="M0 0h60v40H0z" /><path fill="#ffdf00" d="m30 8 2.9 8.9h9.3l-7.5 5.5 2.9 8.8-7.6-5.5-7.6 5.5 2.9-8.8-7.5-5.5h9.3z" /></>}
    {code === 'en' && <><path fill="#012169" d="M0 0h60v40H0z" /><path stroke="#fff" strokeWidth="8" d="m0 0 60 40M60 0 0 40" /><path stroke="#c8102e" strokeWidth="3" d="m0 0 60 40M60 0 0 40" /><path stroke="#fff" strokeWidth="13" d="M30 0v40M0 20h60" /><path stroke="#c8102e" strokeWidth="7" d="M30 0v40M0 20h60" /></>}
    {code === 'ja' && <><path fill="#fff" d="M0 0h60v40H0z" /><circle fill="#bc002d" cx="30" cy="20" r="12" /></>}
    {code === 'ko' && <><path fill="#fff" d="M0 0h60v40H0z" /><circle fill="#0047a0" cx="30" cy="20" r="10" /><path fill="#cd2e3a" d="M20 20a10 10 0 0 1 20 0 5 5 0 0 1-10 0 5 5 0 0 0-10 0" />
      <g stroke="#171717" strokeWidth="1.7">
        <path transform="translate(14 9) rotate(-55)" d="M-5-3h10M-5 0h10M-5 3h10" />
        <path transform="translate(46 9) rotate(55)" d="M-5-3h4M1-3h4M-5 0h10M-5 3h4M1 3h4" />
        <path transform="translate(14 31) rotate(55)" d="M-5-3h10M-5 0h4M1 0h4M-5 3h10" />
        <path transform="translate(46 31) rotate(-55)" d="M-5-3h4M1-3h4M-5 0h4M1 0h4M-5 3h4M1 3h4" />
      </g></>}
  </svg>
}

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
        <LanguageFlag code={lang} /><span className={css.value}>{compact ? lang.toUpperCase() : names[lang]}</span><Select.Icon asChild><ChevronDown size={13} aria-hidden="true" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal><Select.Content className={css.menu} position="popper" align="end" sideOffset={7} collisionPadding={12}>
        <Select.Viewport>{SUPPORTED_LANGS.map(code => <Select.Item className={css.option} key={code} value={code} textValue={names[code]} lang={code}>
          <LanguageFlag code={code} /><Select.ItemText>{names[code]}</Select.ItemText><Select.ItemIndicator className={css.indicator}><Check size={14} aria-hidden="true" /></Select.ItemIndicator>
        </Select.Item>)}</Select.Viewport>
      </Select.Content></Select.Portal>
    </Select.Root>
    {error && <span id={id} className={css.error} role="alert">{messages[lang]}</span>}
  </div>
}

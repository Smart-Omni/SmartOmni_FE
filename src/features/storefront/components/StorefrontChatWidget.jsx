import { useEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { MessageCircle, Send, Trash2, X } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import OmniChatArtwork from '@/features/integration/OmniChatArtwork'
import { storefrontApi } from '@/services/api/storefront'
import { useStorefrontChat } from './storefrontChatContext'
import styles from './StorefrontChatWidget.module.css'

const MAX_LENGTH = 1000
const MAX_STORED = 50

function readHistory(key) {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(key) || '[]')
    return Array.isArray(parsed) ? parsed.filter(m => m && typeof m.text === 'string' && ['user', 'bot'].includes(m.role)) : []
  } catch { return [] }
}

/**
 * Right-side shop assistant for the public storefront. Each question is answered on its own by the
 * backend, grounded on this shop's public data only; on a product page the product id (never its text) is sent.
 * History lives in sessionStorage for display only. Answers are rendered as plain text.
 */
/** Product id of `${base}/products/:id` (base is '' on a tenant subdomain, `/store/<slug>` otherwise), or NaN. */
function productIdFromPath(pathname, base) {
  const prefix = `${base}/products/`
  if (!pathname.startsWith(prefix)) return NaN
  const rest = pathname.slice(prefix.length).replace(/\/$/, '')
  return /^\d+$/.test(rest) ? Number(rest) : NaN
}

export function StorefrontChatWidget({ storeSlug, storeName, accentColor, base = '' }) {
  const { t } = useI18n()
  const storageKey = `storefront-chat:${storeSlug}`
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState(() => readHistory(storageKey))
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [detachedId, setDetachedId] = useState(null)
  const { product } = useStorefrontChat()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const logRef = useRef(null)
  const inputRef = useRef(null)
  const launcherRef = useRef(null)
  const abortRef = useRef(null)

  const routeProductId = productIdFromPath(pathname, base)
  const productId = Number.isSafeInteger(routeProductId) && routeProductId > 0 && detachedId !== routeProductId ? routeProductId : null
  const optionId = Number(params.get('option'))
  const variantId = productId && Number.isSafeInteger(optionId) && optionId > 0 ? optionId : null
  const productName = productId && product && Number(product.id) === productId ? product.name : null

  useEffect(() => { setMessages(readHistory(storageKey)) }, [storageKey])
  useEffect(() => {
    try { sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-MAX_STORED))) } catch { /* storage full or disabled */ }
  }, [storageKey, messages])
  useEffect(() => { if (open) inputRef.current?.focus() }, [open])
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [messages, sending, open])
  useEffect(() => () => abortRef.current?.abort(), [])

  function errorText(error) {
    if (error?.status === 429) return t('storefront.chatWidget.errorRateLimited')
    if (error?.status === 503 || error?.status === 404) return t('storefront.chatWidget.errorUnavailable')
    if (error?.status === 400 && error.message) return error.message
    return t('storefront.chatWidget.errorGeneric')
  }

  async function ask(text) {
    const message = text.trim()
    if (!message || sending) return
    setDraft('')
    setMessages(current => [...current, { role: 'user', text: message, product: productName || undefined }])
    setSending(true)
    const controller = new AbortController()
    abortRef.current = controller
    try {
      const body = { message }
      if (productId) { body.productId = productId; if (variantId) body.variantId = variantId }
      const response = await storefrontApi.chat(storeSlug, body, controller.signal)
      setMessages(current => [...current, { role: 'bot', text: response.reply, refused: !response.inScope }])
    } catch (error) {
      if (controller.signal.aborted) return
      setMessages(current => [...current, { role: 'bot', text: errorText(error), error: true }])
    } finally {
      if (abortRef.current === controller) abortRef.current = null
      setSending(false)
    }
  }

  function onKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      ask(draft)
    }
  }

  const suggestions = productId
    ? [t('storefront.chatWidget.suggestProductPrice'), t('storefront.chatWidget.suggestProductStock'), t('storefront.chatWidget.suggestProductWhere')]
    : [t('storefront.chatWidget.suggestCatalog'), t('storefront.chatWidget.suggestContact')]
  return <div className={styles.root} style={accentColor ? { '--chat-accent': accentColor } : undefined}>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className={styles.panel} placement="right" showCloseButton={false}
      onOpenAutoFocus={event => { event.preventDefault(); inputRef.current?.focus() }}
      onCloseAutoFocus={event => { event.preventDefault(); launcherRef.current?.focus() }}>
      <header className={styles.header}>
        <MessageCircle size={21} aria-hidden="true" />
        <div><DialogTitle asChild><strong>{t('storefront.chatWidget.title', { storeName })}</strong></DialogTitle><DialogDescription asChild><span>{t('storefront.chatWidget.subtitle')}</span></DialogDescription></div>
        {messages.length > 0 && <button type="button" className={styles.iconButton} onClick={() => setMessages([])}
          aria-label={t('storefront.chatWidget.clear')} title={t('storefront.chatWidget.clear')}><Trash2 size={16} aria-hidden="true" /></button>}
        <button type="button" className={styles.iconButton} onClick={() => setOpen(false)} aria-label={t('storefront.chatWidget.close')}><X size={18} aria-hidden="true" /></button>
      </header>

      <div className={styles.log} ref={logRef} aria-live="polite">
        {messages.length === 0 && <div className={styles.welcome}>
          <div className={styles.hero}><span>OMNIKAT AI</span><OmniChatArtwork className={styles.artwork} /></div>
          <p>{t('storefront.chatWidget.welcome', { storeName })}</p>
          <div className={styles.suggestions}>{suggestions.map(s => <button type="button" key={s} onClick={() => ask(s)} disabled={sending}>{s}</button>)}</div>
        </div>}
        {messages.map((m, i) => <div key={i} className={m.role === 'user' ? styles.userRow : styles.botRow}>
          <span className={styles.messageLabel}>{m.role === 'user' ? t('insights.advisor.chatUserLabel') : 'OmniKat AI'}</span>
          {m.role === 'user' && m.product && <span className={styles.aboutTag}>{t('storefront.chatWidget.askingAbout', { name: m.product })}</span>}
          <p className={`${m.role === 'user' ? styles.user : styles.bot} ${m.error ? styles.error : ''} ${m.refused ? styles.refused : ''}`}>{m.text}</p>
        </div>)}
        {sending && <div className={styles.botRow}><p className={`${styles.bot} ${styles.typing}`} role="status">{t('storefront.chatWidget.thinking')}</p></div>}
      </div>

      {productId && <div className={styles.context}>
        <span>{productName ? t('storefront.chatWidget.askingAbout', { name: productName }) : t('storefront.chatWidget.askingAboutThis')}</span>
        <button type="button" onClick={() => setDetachedId(productId)} aria-label={t('storefront.chatWidget.detachProduct')} title={t('storefront.chatWidget.detachProduct')}><X size={14} aria-hidden="true" /></button>
      </div>}

      <form className={styles.composer} onSubmit={event => { event.preventDefault(); ask(draft) }}>
        <label htmlFor="storefront-chat-input" className={styles.srOnly}>{t('storefront.chatWidget.inputLabel')}</label>
        <textarea id="storefront-chat-input" ref={inputRef} rows={1} value={draft} maxLength={MAX_LENGTH}
          placeholder={t('storefront.chatWidget.placeholder')} onChange={event => setDraft(event.target.value)} onKeyDown={onKeyDown} />
        <button type="submit" className={styles.send} disabled={sending || !draft.trim()} aria-label={t('storefront.chatWidget.send')}><Send size={16} aria-hidden="true" /></button>
      </form>
      <p className={styles.notice}>{t('storefront.chatWidget.notice')}</p>
    </DialogContent></Dialog>

    <button type="button" ref={launcherRef} className={styles.launcher} onClick={() => setOpen(value => !value)} aria-expanded={open}
      aria-label={open ? t('storefront.chatWidget.close') : t('storefront.chatWidget.open')}>
      {open ? <X size={24} aria-hidden="true" /> : <MessageCircle size={24} aria-hidden="true" />}
    </button>
  </div>
}

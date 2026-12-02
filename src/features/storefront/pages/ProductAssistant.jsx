import { useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, MessageCircle } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { useI18n } from '@/shared/i18n'
import { useDemoSession } from '@/features/auth/hooks/useDemoSession'
import { formatPrice, lowestPrice } from '../data/catalog'
import { useStorefront } from '../components/useStorefront'
import styles from './ProductAssistant.module.css'

const normalize = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('đ', 'd')
function recommend(question, policies, products, t) {
  const text = normalize(question)
  if (/track.*order|order status|my.*order|don hang/.test(text)) return { text: t('storefront.assistant.trackOrderReply'), ids: [] }
  if (/shipping|delivery|returns|policy|giao hang|doi tra/.test(text)) return { text: /return|doi tra/.test(text) ? policies.returns || t('storefront.assistant.returnPolicyDefault') : policies.shipping || t('storefront.assistant.shippingPolicyDefault'), ids: [] }
  const budgetMatch = text.match(/(?:under|below|budget|duoi|toi da)\s*([\d.,]+)\s*(k|million|m|trieu|tr)?/)
  const amount = budgetMatch && budgetMatch[2] && /[.,]\d{1,2}$/.test(budgetMatch[1]) ? Number(budgetMatch[1].replace(',', '.')) : Number(budgetMatch?.[1].replace(/[.,]/g, ''))
  const budget = budgetMatch ? amount * (/^(m|million|trieu|tr)$/.test(budgetMatch[2]) ? 1000000 : budgetMatch[2] === 'k' ? 1000 : 1) : Infinity
  const words = text.split(/\W+/).filter(word => word.length > 2 && !['the', 'for', 'and', 'can', 'you', 'show', 'find', 'under', 'below', 'budget', 'need', 'want', 'product', 'products', 'recommend', 'please', 'with', 'toi', 'can', 'tim', 'duoi'].includes(word) && !/^\d+$/.test(word))
  const ranked = products.filter(product => product.variants.some(variant => variant.offers.some(offer => offer.available)) && lowestPrice(product) <= budget).map(product => ({ product, score: words.reduce((score, word) => score + (normalize(`${product.name} ${product.category} ${product.description}`).includes(word) ? 1 : 0), 0) })).sort((a, b) => b.score - a.score || lowestPrice(a.product) - lowestPrice(b.product))
  const matches = ranked.filter(item => item.score > 0)
  const selected = (matches.length ? matches : budgetMatch ? ranked : []).slice(0, 3)
  return selected.length ? { text: `${selected.length === 1 ? t('storefront.assistant.optionOne') : t('storefront.assistant.optionMany', { count: selected.length })}${budgetMatch ? t('storefront.assistant.withinBudget', { budget: formatPrice(budget) }) : t('storefront.assistant.matchingQuestion')}${t('storefront.assistant.recommendationSuffix')}`, ids: selected.map(item => item.product.id) } : { text: t('storefront.assistant.fallbackReply'), ids: [] }
}
function read(key) { try { const value = JSON.parse(sessionStorage.getItem(key)); return Array.isArray(value) ? value.filter(item => item && typeof item.id === 'string' && typeof item.question === 'string' && typeof item.text === 'string' && Array.isArray(item.ids) && item.ids.every(id => typeof id === 'string')).slice(-30) : [] } catch { return [] } }
export function ProductAssistant() {
  const { base } = useOutletContext()
  const session = useDemoSession()
  const storageKey = `smartomni.product-assistant.${base}.${session?.id || 'guest'}`
  return <Assistant key={storageKey} storageKey={storageKey} base={base} />
}
function Assistant({ storageKey, base }) {
  const { t } = useI18n()
  const { settings, products, store } = useStorefront()
  const prompts = store.slug === 'everyday-studio'
    ? [
      t('storefront.assistant.prompts.workspaceEssentials'),
      t('storefront.assistant.prompts.headphones'),
      t('storefront.assistant.prompts.under500k'),
      t('storefront.assistant.prompts.returnPolicy'),
    ]
    : [
      ...products.slice(0, 2).map(product => product.name),
      t('storefront.assistant.prompts.under500k'),
      t('storefront.assistant.prompts.returnPolicy'),
    ]
  const [messages, setMessages] = useState(() => read(storageKey))
  const [question, setQuestion] = useState('')
  const [error, setError] = useState('')
  function save(next) { try { sessionStorage.setItem(storageKey, JSON.stringify(next)); setMessages(next); setError(''); return true } catch { setError(t('storefront.assistant.saveError')); return false } }
  function ask(event) {
    event.preventDefault()
    if (!question.trim() || question.length > 1000) { setError(t('storefront.assistant.validationError')); return }
    const reply = recommend(question, settings.policies, products, t)
    if (save([...messages, { id: crypto.randomUUID(), question: question.trim(), ...reply }].slice(-30))) setQuestion('')
  }
  return <main id="main-content" className={styles.page} tabIndex={-1}><Link to={base} className={styles.back}><ArrowLeft size={16} />{t('storefront.assistant.backToCollection')}</Link><div className={styles.heading}><div><span className={styles.eyebrow}>{t('storefront.assistant.eyebrow')}</span><h1>{t('storefront.assistant.title')}</h1><p>{t('storefront.assistant.subtitle')}</p></div><MessageCircle size={28} strokeWidth={1.5} /></div><section className={styles.chat} aria-label={t('storefront.assistant.chatbotAria')}><div className={styles.chatHeader}><strong>{t('storefront.assistant.headerTitle')}</strong><span>{t('storefront.assistant.headerBadge')}</span>{messages.length > 0 && <Button variant="ghost" onClick={() => save([])}>{t('storefront.assistant.clearChat')}</Button>}</div><div className={styles.messages} role="log" aria-live="polite" aria-label={t('storefront.assistant.conversationAria')}>{!messages.length && <div className={styles.intro}><h2>{t('storefront.assistant.introTitle')}</h2><p>{t('storefront.assistant.introDesc')}</p><div className={styles.prompts}>{prompts.map(prompt => <Button variant="outline" key={prompt} onClick={() => setQuestion(prompt)}>{prompt}</Button>)}</div></div>}{messages.map(message => <article key={message.id} className={styles.exchange}><p className={styles.question}>{message.question}</p><p className={styles.answer}>{message.text}</p>{message.ids.length > 0 && <div className={styles.products}>{message.ids.map(id => { const product = products.find(item => item.id === id); return product && <Link key={id} to={`${base}/products/${id}`}><img src={product.image} alt={product.name} /><div><strong>{product.name}</strong><span>{t('storefront.assistant.fromPrice', { price: formatPrice(lowestPrice(product)) })}</span><small>{t('storefront.assistant.viewProduct')}<ArrowUpRight size={12} /></small></div></Link> })}</div>}</article>)}</div><form className={styles.composer} onSubmit={ask}><label htmlFor="product-question">{t('storefront.assistant.questionLabel')}</label><textarea id="product-question" maxLength={1000} value={question} onChange={event => setQuestion(event.target.value)} placeholder={t('storefront.assistant.questionPlaceholder')} /><div><p>{t('storefront.assistant.localNotice')}</p><Button type="submit" disabled={!question.trim()}>{t('storefront.assistant.askButton')}</Button></div>{error && <p role="alert" className={styles.error}>{error}</p>}</form></section></main>
}

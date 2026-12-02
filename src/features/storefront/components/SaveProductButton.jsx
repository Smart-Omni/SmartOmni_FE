import { Heart } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import { useSavedProducts } from './useSavedProducts'
import styles from './SaveProductButton.module.css'

export function SaveProductButton({ product, compact = false, label, savedLabel }) {
  const { t } = useI18n()
  const { savedIds, toggle } = useSavedProducts()
  const saved = savedIds.includes(product.id)
  const resolvedLabel = label ?? t('storefront.saveButton.defaultLabel')
  const resolvedSavedLabel = savedLabel ?? t('storefront.saveButton.defaultSavedLabel')
  return <button type="button" className={`${styles.button} ${compact ? styles.compact : ''}`} aria-pressed={saved} aria-label={saved ? t('storefront.saveButton.unsaveAria', { name: product.name }) : t('storefront.saveButton.saveAria', { name: product.name })} title={saved ? t('storefront.saveButton.removeTitle') : t('storefront.saveButton.saveTitle')} onClick={() => toggle(product.id)}><Heart size={compact ? 17 : 18} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />{!compact && <span>{saved ? resolvedSavedLabel : resolvedLabel}</span>}</button>
}

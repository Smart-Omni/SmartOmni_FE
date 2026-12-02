import { useCallback } from 'react'
import { tiktokApi } from '@/services/api/tiktok'
import { useI18n } from '@/shared/i18n'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import styles from '@/features/portal/OwnerWorkspace.module.css'

export function RejectReasonSelect({ id, value, onChange, disabled, label, defaultLabel }) {
  const { t, lang } = useI18n()
  const resolvedLabel = label ?? t('returns.tiktok.rejectReason.label')
  const resolvedDefault = defaultLabel ?? t('returns.tiktok.rejectReason.defaultLabel')
  const loader = useCallback(signal => tiktokApi.rejectReasons(id, signal), [id])
  const resource = useApiResource(loader)
  return <>
    <ResourceState resource={resource} />
    <label className={styles.field}>{resolvedLabel}
      <select value={value} disabled={disabled || resource.loading} onChange={event => onChange(event.target.value)}>
        <option value="">{resolvedDefault}</option>
        {resource.data?.map(item => (
          <option key={item.name} value={item.name}>
            {lang === 'vi' ? (item.textVi || item.text || item.name) : (item.text || item.textVi || item.name)}
          </option>
        ))}
      </select>
    </label>
  </>
}

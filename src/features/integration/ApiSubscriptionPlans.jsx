import { useCallback, useState } from 'react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { subscriptionPlansAdminApi } from '@/services/api/subscriptionPlansAdmin'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime, money, useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

const STANDARD_FLAGS = [
  ['ai_features', 'AI Features (ai_features)'],
  ['demand_forecasting', 'Demand Forecasting (demand_forecasting)'],
  ['recommendation_engine', 'Recommendation Engine (recommendation_engine)'],
  ['priority_support', 'Priority Support (priority_support)'],
]

const STANDARD_FLAG_KEYS = new Set(STANDARD_FLAGS.map(([key]) => key))
const numberFormat = new Intl.NumberFormat('vi-VN')

function formatNumber(value) {
  return value === null || value === undefined ? '—' : numberFormat.format(Number(value))
}

function normalizePlan(item) {
  const rawFlags = item.featureFlags ?? item.feature_flags
  const featureFlags = rawFlags && typeof rawFlags === 'object' && !Array.isArray(rawFlags) ? rawFlags : {}
  const active = item.isActive ?? item.active ?? item.is_active
  return {
    id: item.id,
    name: item.name ?? '',
    description: item.description ?? '',
    price: item.price ?? 0,
    billingInterval: item.billingInterval ?? item.billing_interval ?? 'MONTHLY',
    maxSkus: item.maxSkus ?? item.max_skus ?? 0,
    maxMarketplaceConnections: item.maxMarketplaceConnections ?? item.max_marketplace_connections ?? 0,
    storageLimitMb: item.storageLimitMb ?? item.storage_limit_mb ?? 0,
    isActive: active === undefined ? true : Boolean(active),
    affectedTenantsCount: item.affectedTenantsCount ?? item.affected_tenants_count ?? 0,
    featureFlags,
    updatedAt: item.updatedAt ?? item.updated_at ?? null,
  }
}

function normalizeImpact(data) {
  if (!data) return null
  return {
    planId: data.planId ?? data.plan_id,
    planName: data.planName ?? data.plan_name ?? '',
    affectedTenantsCount: data.affectedTenantsCount ?? data.affected_tenants_count ?? 0,
    activeAiTrainingJobsCount: data.activeAiTrainingJobsCount ?? data.active_ai_training_jobs_count ?? 0,
    warningMessage: data.warningMessage ?? data.warning_message ?? '',
  }
}

function buildInitialFlags(existing = {}) {
  const result = {}
  for (const [key] of STANDARD_FLAGS) {
    result[key] = Boolean(existing[key])
  }
  for (const [key, value] of Object.entries(existing)) {
    result[key] = Boolean(value)
  }
  return result
}

export default function ApiSubscriptionPlans({ session }) {
  // Keep hooks inside the authorized component, so opening a URL never fetches privileged data.
  return session?.role === 'SUPER_ADMIN'
    ? <SubscriptionPlansDirectory />
    : <OwnerPanel title="Super Admin access required"><p>Your account does not have permission to manage subscription plans.</p></OwnerPanel>
}

function SubscriptionPlansDirectory() {
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState(null)

  const loader = useCallback(signal => subscriptionPlansAdminApi.list(signal), [])
  const resource = useApiResource(loader)
  const plans = (Array.isArray(resource.data) ? resource.data : resource.data?.content || []).map(normalizePlan)

  function openDialog(next) {
    setNotice(null)
    setDialog(next)
  }

  return <>
    <OwnerPanel title="Subscription plans & feature flags">
      <div className={styles.actions} style={{ marginBottom: 16 }}>
        <Button onClick={() => openDialog({ type: 'create' })}>Tạo gói mới</Button>
        <Button variant="outline" onClick={resource.reload}>Refresh plans</Button>
      </div>

      <ResourceState resource={resource} />
      <Feedback value={notice} />

      {resource.data && <>
        <DataTable
          label="Subscription plans"
          headings={[
            'Plan',
            'Pricing & Interval',
            'Quotas',
            'Feature flags',
            'Status & Tenants',
            'Updated at',
            'Actions',
          ]}
        >
          {plans.map(plan => {
            const flagEntries = Object.entries(plan.featureFlags)
            return <tr key={plan.id}>
              <td>
                <strong>{plan.name || '—'}</strong>
                <p className={styles.note}>ID: {plan.id}</p>
                {plan.description && <p className={styles.note}>{plan.description}</p>}
              </td>
              <td style={{ whiteSpace: 'nowrap' }}>
                <strong>{money(plan.price)}</strong>
                <p className={styles.note}>{plan.billingInterval}</p>
              </td>
              <td>
                <div>SKUs: <strong>{formatNumber(plan.maxSkus)}</strong></div>
                <p className={styles.note}>
                  Channels: {formatNumber(plan.maxMarketplaceConnections)} · Storage: {formatNumber(plan.storageLimitMb)} MB
                </p>
              </td>
              <td>
                {flagEntries.length > 0 ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {flagEntries.map(([key, enabled]) => (
                      <span
                        key={key}
                        className={styles.status}
                        style={enabled
                          ? { background: '#dcfce7', color: '#15803d', fontWeight: 600 }
                          : { background: '#f1f5f9', color: '#64748b' }}
                      >
                        {key}: {enabled ? 'ON' : 'OFF'}
                      </span>
                    ))}
                  </div>
                ) : <span className={styles.note}>No feature flags</span>}
              </td>
              <td>
                <span
                  className={styles.status}
                  style={plan.isActive
                    ? { background: '#dcfce7', color: '#15803d', fontWeight: 600 }
                    : { background: '#fee2e2', color: '#dc2626', fontWeight: 600 }}
                >
                  {plan.isActive ? 'ACTIVE' : 'INACTIVE'}
                </span>
                <p className={styles.note}>Affected tenants: {formatNumber(plan.affectedTenantsCount)}</p>
              </td>
              <td style={{ whiteSpace: 'nowrap' }}>{dateTime(plan.updatedAt)}</td>
              <td>
                <div className={styles.actions}>
                  <Button variant="outline" onClick={() => openDialog({ type: 'edit', plan })}>
                    Chỉnh sửa
                  </Button>
                  <Button
                    variant="destructive"
                    disabled={!plan.isActive}
                    onClick={() => openDialog({ type: 'deactivate', plan })}
                  >
                    Ngừng kích hoạt (Deactivate)
                  </Button>
                </div>
              </td>
            </tr>
          })}
        </DataTable>

        {!plans.length && <p>No subscription plans configured yet.</p>}
      </>}
    </OwnerPanel>

    {dialog && ['create', 'edit'].includes(dialog.type) && (
      <PlanFormDialog
        key={`${dialog.type}:${dialog.plan?.id || 'new'}`}
        plan={dialog.plan}
        close={() => setDialog(null)}
        onSaved={message => {
          setNotice({ message })
          resource.reload()
          setDialog(null)
        }}
      />
    )}

    {dialog?.type === 'deactivate' && (
      <DeactivatePlanDialog
        key={`deactivate:${dialog.plan.id}`}
        plan={dialog.plan}
        close={() => setDialog(null)}
        onDeactivated={message => {
          setNotice({ message })
          resource.reload()
          setDialog(null)
        }}
      />
    )}
  </>
}

function PlanImpactBanner({ planId }) {
  const loader = useCallback(signal => subscriptionPlansAdminApi.impact(planId, signal), [planId])
  const resource = useApiResource(loader)
  const impact = normalizeImpact(resource.data)

  if (resource.loading) {
    return <p role="status" className={styles.note}>Đang kiểm tra mức độ tác động lên các tenant hiện tại…</p>
  }
  if (resource.error) {
    return <Feedback value={{ error: true, message: `Không thể tải cảnh báo tác động: ${resource.error}` }} />
  }
  if (!impact) return null

  return <div
    role="alert"
    style={{
      background: '#fffbeb',
      border: '1px solid #fde68a',
      borderRadius: 8,
      padding: '12px 14px',
      color: '#92400e',
      fontSize: 13,
      lineHeight: 1.5,
    }}
  >
    <strong>Cảnh báo tác động gói {impact.planName || `#${impact.planId}`}:</strong>
    <p style={{ margin: '4px 0', color: '#92400e' }}>
      {impact.warningMessage || 'Thay đổi gói cước có thể ảnh hưởng đến các cửa hàng đang sử dụng gói này.'}
    </p>
    <div>
      Tenants bị ảnh hưởng: <strong>{formatNumber(impact.affectedTenantsCount)}</strong> ·{' '}
      AI training jobs đang chạy: <strong>{formatNumber(impact.activeAiTrainingJobsCount)}</strong>
    </div>
  </div>
}

function PlanFormDialog({ plan, close, onSaved }) {
  const isEdit = Boolean(plan)
  const [draft, setDraft] = useState({
    name: plan?.name || '',
    description: plan?.description || '',
    price: plan ? String(plan.price) : '0',
    billingInterval: plan?.billingInterval || 'MONTHLY',
    maxSkus: plan ? String(plan.maxSkus) : '100',
    maxMarketplaceConnections: plan ? String(plan.maxMarketplaceConnections) : '1',
    storageLimitMb: plan ? String(plan.storageLimitMb) : '512',
    isActive: plan ? Boolean(plan.isActive) : true,
  })
  const [flags, setFlags] = useState(() => buildInitialFlags(plan?.featureFlags))
  const [customKey, setCustomKey] = useState('')
  const [flagError, setFlagError] = useState('')
  const action = useApiAction()

  const customFlagKeys = Object.keys(flags).filter(key => !STANDARD_FLAG_KEYS.has(key))

  function updateField(event) {
    const { name, type, value, checked } = event.target
    setDraft(current => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  function addCustomFlag() {
    const normalized = customKey.trim().toLowerCase()
    if (!/^[a-z][a-z0-9_]{1,63}$/.test(normalized)) {
      setFlagError('Key flag phải ở dạng snake_case (chỉ gồm a-z, 0-9, _, bắt đầu bằng chữ cái, dài 2–64 ký tự).')
      return
    }
    if (Object.prototype.hasOwnProperty.call(flags, normalized)) {
      setFlagError(`Feature flag "${normalized}" đã tồn tại.`)
      return
    }
    setFlagError('')
    setFlags(current => ({ ...current, [normalized]: true }))
    setCustomKey('')
  }

  function removeCustomFlag(key) {
    setFlags(current => {
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  function submit(event) {
    event.preventDefault()
    action.run(
      async () => {
        const name = draft.name.trim()
        if (!name) throw new Error('Vui lòng nhập tên gói cước.')
        const price = Number(draft.price)
        const maxSkus = Number(draft.maxSkus)
        const maxMarketplaceConnections = Number(draft.maxMarketplaceConnections)
        const storageLimitMb = Number(draft.storageLimitMb)
        if (Number.isNaN(price) || price < 0) throw new Error('Giá gói cước phải >= 0.')
        if (!Number.isInteger(maxSkus) || maxSkus < 0) throw new Error('Max SKUs phải là số nguyên >= 0.')
        if (!Number.isInteger(maxMarketplaceConnections) || maxMarketplaceConnections < 0) {
          throw new Error('Max Marketplace Connections phải là số nguyên >= 0.')
        }
        if (!Number.isInteger(storageLimitMb) || storageLimitMb < 0) {
          throw new Error('Storage limit (MB) phải là số nguyên >= 0.')
        }
        const body = {
          name,
          description: draft.description.trim(),
          price,
          billingInterval: draft.billingInterval,
          maxSkus,
          maxMarketplaceConnections,
          storageLimitMb,
          isActive: Boolean(draft.isActive),
          featureFlags: flags,
        }
        return isEdit
          ? subscriptionPlansAdminApi.update(plan.id, body)
          : subscriptionPlansAdminApi.create(body)
      },
      isEdit ? `Đã cập nhật gói cước "${draft.name.trim()}".` : `Đã tạo gói cước "${draft.name.trim()}".`,
      () => onSaved(isEdit ? `Đã cập nhật gói cước "${draft.name.trim()}".` : `Đã tạo gói cước "${draft.name.trim()}".`),
    )
  }

  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
    <DialogContent className={styles.dialog}>
      <DialogTitle>{isEdit ? `Chỉnh sửa gói cước: ${plan.name}` : 'Tạo gói cước mới'}</DialogTitle>
      <DialogDescription>
        Cấu hình hạn mức tài nguyên, chu kỳ thanh toán và feature flags cho gói cước.
      </DialogDescription>

      {isEdit && <PlanImpactBanner planId={plan.id} />}

      <form className={styles.form} onSubmit={submit}>
        <fieldset disabled={action.busy} className={styles.form} style={{ border: 0, padding: 0, margin: 0 }}>
          <label className={styles.field}>
            Plan name
            <input name="name" required maxLength={100} value={draft.name} onChange={updateField} placeholder="Ví dụ: FREE, PRO, ENTERPRISE" />
          </label>
          <label className={styles.field}>
            Description
            <textarea name="description" maxLength={500} value={draft.description} onChange={updateField} placeholder="Mô tả gói cước..." />
          </label>
          <div className={styles.fieldColumns}>
            <label className={styles.field}>
              Price (VND)
              <input name="price" type="number" min="0" step="1" required value={draft.price} onChange={updateField} />
            </label>
            <label className={styles.field}>
              Billing interval
              <select name="billingInterval" value={draft.billingInterval} onChange={updateField}>
                <option value="MONTHLY">MONTHLY</option>
                <option value="YEARLY">YEARLY</option>
              </select>
            </label>
          </div>
          <div className={styles.fieldColumns}>
            <label className={styles.field}>
              Max SKUs
              <input name="maxSkus" type="number" min="0" step="1" required value={draft.maxSkus} onChange={updateField} />
            </label>
            <label className={styles.field}>
              Max marketplace connections
              <input name="maxMarketplaceConnections" type="number" min="0" step="1" required value={draft.maxMarketplaceConnections} onChange={updateField} />
            </label>
            <label className={styles.field}>
              Storage limit (MB)
              <input name="storageLimitMb" type="number" min="0" step="1" required value={draft.storageLimitMb} onChange={updateField} />
            </label>
          </div>
          <label className={styles.field}>
            <input name="isActive" type="checkbox" checked={draft.isActive} onChange={updateField} />
            Đang kích hoạt (isActive)
          </label>

          <div style={{ display: 'grid', gap: 10, paddingTop: 8, borderTop: '1px solid var(--color-border)' }}>
            <strong>Feature Flags</strong>
            {STANDARD_FLAGS.map(([key, label]) => (
              <label className={styles.field} key={key}>
                <input
                  type="checkbox"
                  checked={Boolean(flags[key])}
                  onChange={event => setFlags(current => ({ ...current, [key]: event.target.checked }))}
                />
                {label}
              </label>
            ))}

            {customFlagKeys.map(key => (
              <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <label className={styles.field} style={{ flex: 1 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(flags[key])}
                    onChange={event => setFlags(current => ({ ...current, [key]: event.target.checked }))}
                  />
                  <code>{key}</code>
                </label>
                <Button type="button" variant="outline" size="sm" onClick={() => removeCustomFlag(key)}>Xóa</Button>
              </div>
            ))}

            <div className={styles.actions} style={{ alignItems: 'end' }}>
              <label className={styles.field} style={{ flex: 1 }}>
                Thêm custom feature flag (snake_case)
                <input
                  type="text"
                  value={customKey}
                  onChange={event => {
                    setCustomKey(event.target.value)
                    setFlagError('')
                  }}
                  placeholder="ví dụ: custom_webhook_replay"
                />
              </label>
              <Button type="button" variant="outline" onClick={addCustomFlag}>Thêm flag</Button>
            </div>
            {flagError && <p role="alert" className={styles.error}>{flagError}</p>}
          </div>

          <Feedback value={action.feedback} />
          <div className={styles.actions}>
            <Button type="button" variant="secondary" onClick={close}>Cancel</Button>
            <Button type="submit">{action.busy ? 'Saving…' : isEdit ? 'Lưu thay đổi' : 'Tạo gói cước'}</Button>
          </div>
        </fieldset>
      </form>
    </DialogContent>
  </Dialog>
}

function DeactivatePlanDialog({ plan, close, onDeactivated }) {
  const action = useApiAction()

  function confirmDeactivate() {
    action.run(
      () => subscriptionPlansAdminApi.deactivate(plan.id),
      result => {
        const impact = normalizeImpact(result)
        return impact?.warningMessage
          ? `Đã ngừng kích hoạt gói "${plan.name}". ${impact.warningMessage}`
          : `Đã ngừng kích hoạt gói "${plan.name}".`
      },
      result => {
        const impact = normalizeImpact(result)
        onDeactivated(
          impact?.warningMessage
            ? `Đã ngừng kích hoạt gói "${plan.name}". ${impact.warningMessage}`
            : `Đã ngừng kích hoạt gói "${plan.name}".`,
        )
      },
    )
  }

  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
    <DialogContent className={styles.dialog}>
      <DialogTitle>Ngừng kích hoạt gói {plan.name}?</DialogTitle>
      <DialogDescription>
        Thao tác này sẽ chuyển gói cước sang trạng thái không hoạt động (soft-deactivate: isActive = false).
      </DialogDescription>

      <PlanImpactBanner planId={plan.id} />

      <Feedback value={action.feedback} />
      <div className={styles.actions}>
        <Button type="button" variant="secondary" onClick={close} disabled={action.busy}>Cancel</Button>
        <Button type="button" variant="destructive" onClick={confirmDeactivate} disabled={action.busy}>
          {action.busy ? 'Processing…' : 'Xác nhận ngừng kích hoạt'}
        </Button>
      </div>
    </DialogContent>
  </Dialog>
}

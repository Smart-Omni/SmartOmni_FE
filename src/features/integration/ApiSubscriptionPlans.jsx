import { Plus, Check, Minus, RefreshCw, Pencil, CirclePause } from 'lucide-react'
import { t as adminT, useI18n, getLocale } from '@/shared/i18n'
import { adminCode } from './adminLabels'
import adminStyles from './AdminWorkspace.module.css'
import { StatusBadge } from '@/shared/ui/status-badge'
import { useCallback, useState } from 'react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { subscriptionPlansAdminApi } from '@/services/api/subscriptionPlansAdmin'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime, money, useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'
import css from './AdminPlans.module.css'

const STANDARD_FLAGS = [
  ['ai_features', "admin.text.ai_features_ai_features"],
  ['demand_forecasting', "admin.text.demand_forecasting_demand_forecasting"],
  ['recommendation_engine', "admin.text.recommendation_engine_recommendation_engine"],
  ['priority_support', "admin.text.priority_support_priority_support"],
]

const STANDARD_FLAG_KEYS = new Set(STANDARD_FLAGS.map(([key]) => key))


function formatNumber(value) {
  return value === null || value === undefined ? '—' : new Intl.NumberFormat(getLocale()).format(Number(value))
}

function formatQuota(value) {
  return Number(value) >= 1_000_000
    ? new Intl.NumberFormat(getLocale(), { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value))
    : formatNumber(value)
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
  useI18n()
  // Keep hooks inside the authorized component, so opening a URL never fetches privileged data.
  return session?.role === 'SUPER_ADMIN'
    ? <SubscriptionPlansDirectory />
    : <OwnerPanel title={adminT('admin.text.super_admin_access_required')}><p>{adminT('admin.text.your_account_does_not_have_permission_to_manage_subscription_plans')}</p></OwnerPanel>
}

function SubscriptionPlansDirectory() {
  useI18n()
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
    <OwnerPanel>
      <div className={css.toolbar}>
        <span>{adminT('admin.plans.count', { count: plans.length })}</span>
        <div className={css.actions}>
          <Button onClick={() => openDialog({ type: 'create' })} className={adminStyles.iconAction} aria-label={adminT('admin.text.create_plan')} title={adminT('admin.text.create_plan')}><Plus size={18} aria-hidden="true" /></Button>
          <Button variant="outline" onClick={resource.reload} className={adminStyles.iconAction} aria-label={adminT('admin.text.refresh_plans')} title={adminT('admin.text.refresh_plans')}><RefreshCw size={17} aria-hidden="true" /></Button>
        </div>
      </div>
      <ResourceState resource={resource} />
      <Feedback value={notice} />
      {resource.data && <>
        <div className={css.table}>
          <DataTable label={adminT('admin.text.subscription_plans')} headings={[adminT('admin.nav.subscriptionPlans'), adminT('admin.text.quotas'), adminT('admin.text.feature_flags'), adminT('admin.text.status_tenants'), adminT('admin.text.actions')]}>
            {plans.map(plan => <tr key={plan.id}>
              <td className={css.identity}>
                <div className={css.name}><strong>{plan.name || '—'}</strong><span>#{plan.id}</span></div>
                <p className={css.price}><strong>{money(plan.price)}</strong><span> / {adminCode(plan.billingInterval)}</span></p>
                {plan.description && <p className={css.description}>{plan.description}</p>}
                {plan.updatedAt && <p className={css.updated}>{adminT('admin.text.updated_at')} · {dateTime(plan.updatedAt)}</p>}
              </td>
              <td>
                <dl className={css.quotas}>
                  <div><dt>SKU</dt><dd title={formatNumber(plan.maxSkus)}>{formatQuota(plan.maxSkus)}</dd></div>
                  <div><dt>{adminT('admin.plans.channels')}</dt><dd title={formatNumber(plan.maxMarketplaceConnections)}>{formatQuota(plan.maxMarketplaceConnections)}</dd></div>
                  <div><dt>{adminT('admin.plans.storage')}</dt><dd>{formatNumber(plan.storageLimitMb)} MB</dd></div>
                </dl>
              </td>
              <td>
                <ul className={css.features}>
                  {Object.entries(buildInitialFlags(plan.featureFlags)).map(([key, enabled]) => <li key={key} data-enabled={enabled}>
                    {enabled ? <Check size={15} aria-hidden="true" /> : <Minus size={15} aria-hidden="true" />}
                    <span>{STANDARD_FLAG_KEYS.has(key) ? adminT('admin.plans.' + key) : key.replaceAll('_', ' ')}<span className="sr-only"> · {adminT(enabled ? 'admin.plans.enabled' : 'admin.plans.disabled')}</span></span>
                  </li>)}
                </ul>
              </td>
              <td>
                <StatusBadge tone={plan.isActive ? 'success' : 'warning'}>{adminCode(plan.isActive ? 'ACTIVE' : 'INACTIVE')}</StatusBadge>
                <p className={css.stores}>{adminT('admin.plans.stores', { count: formatNumber(plan.affectedTenantsCount) })}</p>
              </td>
              <td>
                <div className={css.actions}>
                  <Button variant="outline" onClick={() => openDialog({ type: 'edit', plan })} className={adminStyles.iconAction} aria-label={adminT('admin.text.edit')} title={adminT('admin.text.edit')}><Pencil size={17} aria-hidden="true" /></Button>
                  <Button variant="outline" disabled={!plan.isActive} onClick={() => openDialog({ type: 'deactivate', plan })} className={adminStyles.iconAction} aria-label={adminT('admin.text.deactivate')} title={adminT('admin.text.deactivate')}><CirclePause size={17} aria-hidden="true" /></Button>
                </div>
              </td>
            </tr>)}
          </DataTable>
        </div>
        {!plans.length && <p className={adminStyles.empty} role="status">{adminT('admin.text.no_subscription_plans_configured_yet')}</p>}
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
  useI18n()
  const loader = useCallback(signal => subscriptionPlansAdminApi.impact(planId, signal), [planId])
  const resource = useApiResource(loader)
  const impact = normalizeImpact(resource.data)

  if (resource.loading) {
    return <p role="status" className={styles.note}>{adminT('admin.text.checking_impact_on_existing_stores')}</p>
  }
  if (resource.error) {
    return <Feedback value={{ error: true, message: adminT('admin.messages.impactFailed', { error: resource.error }) }} />
  }
  if (!impact) return null

  return <div
    role="alert"
    style={{
      background: '#fffbeb',
      border: '1px solid #fde68a',
      borderRadius: 0,
      padding: '12px 14px',
      color: '#92400e',
      fontSize: 13,
      lineHeight: 1.5,
    }}
  >
    <strong>{adminT('admin.text.plan_impact')}{' '}{impact.planName || `#${impact.planId ?? planId}`}:</strong>
    <p style={{ margin: '4px 0', color: '#92400e' }}>
      {impact.warningMessage || adminT('admin.text.plan_changes_may_affect_stores_using_this_plan')}
    </p>
    <div>{adminT('admin.text.affected_stores')}{' '}<strong>{formatNumber(impact.affectedTenantsCount)}</strong> ·{' '}{adminT('admin.text.active_ai_training_jobs')}{' '}<strong>{formatNumber(impact.activeAiTrainingJobsCount)}</strong>
    </div>
  </div>
}

function PlanFormDialog({ plan, close, onSaved }) {
  useI18n()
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
      setFlagError(adminT('admin.text.use_a_snake_case_key_2_64_characters_starting_with_a_letter_a_z_0_9'))
      return
    }
    if (Object.prototype.hasOwnProperty.call(flags, normalized)) {
      setFlagError(adminT('admin.messages.flagExists', { key: normalized }))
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
        if (!name) throw new Error(adminT('admin.text.please_enter_a_plan_name'))
        const price = Number(draft.price)
        const maxSkus = Number(draft.maxSkus)
        const maxMarketplaceConnections = Number(draft.maxMarketplaceConnections)
        const storageLimitMb = Number(draft.storageLimitMb)
        if (Number.isNaN(price) || price < 0) throw new Error(adminT('admin.text.plan_price_must_be_zero_or_greater'))
        if (!Number.isInteger(maxSkus) || maxSkus < 0) throw new Error(adminT('admin.text.max_skus_must_be_a_non_negative_integer'))
        if (!Number.isInteger(maxMarketplaceConnections) || maxMarketplaceConnections < 0) {
          throw new Error(adminT('admin.text.max_connections_must_be_a_non_negative_integer'))
        }
        if (!Number.isInteger(storageLimitMb) || storageLimitMb < 0) {
          throw new Error(adminT('admin.text.storage_limit_must_be_a_non_negative_integer'))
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
      isEdit ? adminT('admin.messages.planUpdated', { name: draft.name.trim() }) : adminT('admin.messages.planCreated', { name: draft.name.trim() }),
      () => onSaved(isEdit ? adminT('admin.messages.planUpdated', { name: draft.name.trim() }) : adminT('admin.messages.planCreated', { name: draft.name.trim() })),
    )
  }

  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
    <DialogContent className={`${styles.dialog} ${adminStyles.dialog} ${adminStyles.formDialog} ${css.planDialog}`}>
      <DialogTitle>{isEdit ? adminT('admin.messages.editPlan', { name: plan.name }) : adminT('admin.text.create_subscription_plan')}</DialogTitle>
      <DialogDescription>{adminT('admin.text.configure_resource_limits_billing_interval_and_available_features')}</DialogDescription>
      {isEdit && <PlanImpactBanner planId={plan.id} />}
      <form className={styles.form} onSubmit={submit}>
        <fieldset disabled={action.busy} className={`${styles.form} ${css.editorGrid}`} style={{ border: 0, padding: 0, margin: 0 }}>
          <div className={css.planDetails}>
            <label className={styles.field}>{adminT('admin.text.plan_name')}<input name="name" required maxLength={100} value={draft.name} onChange={updateField} placeholder={adminT('admin.text.e_g_free_pro_enterprise')} /></label>
            <label className={styles.field}>{adminT('admin.text.description')}<textarea name="description" maxLength={500} value={draft.description} onChange={updateField} placeholder={adminT('admin.text.plan_description')} /></label>
            <div className={css.twoColumns}>
              <label className={styles.field}>{adminT('admin.text.price_vnd')}<input name="price" type="number" min="0" step="1" required value={draft.price} onChange={updateField} /></label>
              <label className={styles.field}>{adminT('admin.text.billing_interval')}<select name="billingInterval" value={draft.billingInterval} onChange={updateField}><option value="MONTHLY">{adminCode('MONTHLY')}</option><option value="YEARLY">{adminCode('YEARLY')}</option></select></label>
            </div>
            <div className={css.threeColumns}>
              <label className={styles.field}>{adminT('admin.text.max_skus')}<input name="maxSkus" type="number" min="0" step="1" required value={draft.maxSkus} onChange={updateField} /></label>
              <label className={styles.field}>{adminT('admin.text.max_marketplace_connections')}<input name="maxMarketplaceConnections" type="number" min="0" step="1" required value={draft.maxMarketplaceConnections} onChange={updateField} /></label>
              <label className={styles.field}>{adminT('admin.text.storage_limit_mb')}<input name="storageLimitMb" type="number" min="0" step="1" required value={draft.storageLimitMb} onChange={updateField} /></label>
            </div>
          </div>
          <div className={css.flags}>
            <strong>{adminT('admin.text.feature_flags')}</strong>
            {STANDARD_FLAGS.map(([key]) => <label className={styles.field} key={key}><input type="checkbox" checked={Boolean(flags[key])} onChange={event => setFlags(current => ({ ...current, [key]: event.target.checked }))} />{adminT('admin.plans.' + key)}</label>)}
            <label className={`${styles.field} ${css.activeField}`}><input name="isActive" type="checkbox" checked={draft.isActive} onChange={updateField} />{adminT('admin.text.active')}</label>
            <details className={css.customFlags}>
              <summary>{adminT('admin.plans.customFeatures')}</summary>
              <div className={css.customContent}>
                {customFlagKeys.map(key => <div className={css.actions} key={key}>
                  <label className={styles.field} style={{ flex: 1 }}><input type="checkbox" checked={Boolean(flags[key])} onChange={event => setFlags(current => ({ ...current, [key]: event.target.checked }))} /><code>{key}</code></label>
                  <Button type="button" variant="outline" size="sm" onClick={() => removeCustomFlag(key)}>{adminT('admin.text.delete')}</Button>
                </div>)}
                <div className={css.customAdd}>
                  <label className={styles.field}>{adminT('admin.text.add_custom_feature_flag_snake_case')}<input type="text" value={customKey} onChange={event => { setCustomKey(event.target.value); setFlagError('') }} placeholder={adminT('admin.text.e_g_custom_webhook_replay')} /></label>
                  <Button type="button" variant="outline" className={adminStyles.iconAction} onClick={addCustomFlag} aria-label={adminT('admin.text.add_flag')} title={adminT('admin.text.add_flag')}><Plus size={17} aria-hidden="true" /></Button>
                </div>
                {flagError && <p role="alert" className={styles.error}>{flagError}</p>}
              </div>
            </details>
          </div>
          <div className={css.fullWidth}><Feedback value={action.feedback} /></div>
          <div className={adminStyles.dialogActions}><Button type="submit">{action.busy ? adminT('admin.text.saving') : isEdit ? adminT('admin.text.save_changes') : adminT('admin.text.create_subscription_plan')}</Button></div>
        </fieldset>
      </form>
    </DialogContent>
  </Dialog>
}

function DeactivatePlanDialog({ plan, close, onDeactivated }) {
  useI18n()
  const action = useApiAction()

  function confirmDeactivate() {
    action.run(
      () => subscriptionPlansAdminApi.deactivate(plan.id),
      result => {
        const impact = normalizeImpact(result)
        return impact?.warningMessage
          ? adminT('admin.messages.planDeactivated', { name: plan.name }) + ' ' + impact.warningMessage
          : adminT('admin.messages.planDeactivated', { name: plan.name })
      },
      result => {
        const impact = normalizeImpact(result)
        onDeactivated(
          impact?.warningMessage
            ? adminT('admin.messages.planDeactivated', { name: plan.name }) + ' ' + impact.warningMessage
            : adminT('admin.messages.planDeactivated', { name: plan.name }),
        )
      },
    )
  }

  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
    <DialogContent className={`${styles.dialog} ${adminStyles.dialog}`}>
      <DialogTitle>{adminT('admin.text.deactivate_plan')}{' '}{plan.name}?</DialogTitle>
      <DialogDescription>{adminT('admin.text.this_will_deactivate_the_plan_without_deleting_it')}</DialogDescription>

      <PlanImpactBanner planId={plan.id} />

      <Feedback value={action.feedback} />
      <div className={styles.actions}>
        <Button type="button" variant="secondary" onClick={close} disabled={action.busy}>{adminT('admin.text.cancel')}</Button>
        <Button type="button" variant="destructive" onClick={confirmDeactivate} disabled={action.busy}>
          {action.busy ? adminT('admin.text.saving') : adminT('admin.text.confirm_deactivation')}
        </Button>
      </div>
    </DialogContent>
  </Dialog>
}

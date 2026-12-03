import { useCallback, useId, useRef, useState } from 'react'
import { Check, ChevronDown, Store, Truck } from 'lucide-react'
import { RadioGroup, Select } from 'radix-ui'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { useI18n } from '@/shared/i18n'
import { shopeeApi } from '@/services/api/shopee'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime, useApiAction } from './apiHelpers'
import css from './ShipOrderDialog.module.css'

function ShipmentSelect({ label, value, onChange, placeholder, options, disabled }) {
  const id = useId()
  return <div className={css.field}>
    <label htmlFor={id}>{label}<span className={css.required} aria-hidden="true"> *</span></label>
    <Select.Root value={value} onValueChange={onChange} required disabled={disabled}>
      <Select.Trigger id={id} className={css.select} aria-label={label}><Select.Value placeholder={placeholder} /><ChevronDown size={15} /></Select.Trigger>
      <Select.Portal><Select.Content className={css.popup} position="popper" sideOffset={6} collisionPadding={16}>
        <Select.Viewport>{options.map(option => <Select.Item className={css.option} key={option.value} value={option.value}>
          <Select.ItemText>{option.label}</Select.ItemText><Select.ItemIndicator><Check size={14} /></Select.ItemIndicator>
        </Select.Item>)}</Select.Viewport>
      </Select.Content></Select.Portal>
    </Select.Root>
  </div>
}

export default function ShipOrderDialog({ orderSn, close, reload }) {
  const { t } = useI18n()
  const heading = useRef(null)
  const action = useApiAction()
  const [mode, setMode] = useState('dropoff')
  const [address, setAddress] = useState('')
  const [slot, setSlot] = useState('')
  const [branch, setBranch] = useState('')
  const loader = useCallback(signal => shopeeApi.shippingParameters(orderSn, signal), [orderSn])
  const resource = useApiResource(loader)
  const addresses = resource.data?.pickupAddresses || []
  const branches = resource.data?.dropoffBranches || []
  const selectedAddress = addresses.find(item => String(item.addressId) === address)
  const slots = selectedAddress?.timeSlots || []
  const canSubmit = !resource.loading && !resource.error && (mode === 'pickup'
    ? Boolean(selectedAddress && slots.some(item => String(item.pickupTimeId) === slot))
    : !branches.length || branches.some(item => String(item.branchId) === branch))

  function submit(event) {
    event.preventDefault()
    if (!canSubmit || action.busy) return
    action.run(() => shopeeApi.ship(orderSn, mode === 'pickup'
      ? { shippingMode: 'pickup', addressId: Number(address), pickupTimeId: slot }
      : { shippingMode: 'dropoff', ...(branch ? { branchId: Number(branch) } : {}) }),
    result => result?.trackingNumber
      ? t('orders.hub.shopeeDialogs.shipConfirmedTracking', { trackingNumber: result.trackingNumber })
      : t('orders.hub.shopeeDialogs.shipArranged'),
    () => { reload(); close() })
  }

  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
    <DialogContent className={css.dialog} onOpenAutoFocus={event => { event.preventDefault(); heading.current?.focus() }}>
      <header className={css.header}><DialogTitle ref={heading} tabIndex={-1} className={css.title}>{t('orders.common.arrangeShipment')}</DialogTitle>
        <DialogDescription className={css.description}>{t('orders.common.shopeeOrder', { id: orderSn })}</DialogDescription>
      </header>
      <form className={css.form} onSubmit={submit}>
        <div className={css.body}>
          <ResourceState resource={resource} />
          {!resource.loading && !resource.error && <fieldset className={css.fields} disabled={action.busy}>
            <div className={css.field}><span className={css.label}>{t('orders.common.handoverMethod')}</span>
              <RadioGroup.Root className={css.methods} value={mode} onValueChange={setMode} disabled={action.busy} aria-label={t('orders.common.handoverMethod')}>
                <RadioGroup.Item className={css.method} value="dropoff" aria-label={t('orders.common.handoverDropoffFull')}><Store size={17} /><span>{t('orders.shipForm.dropoff')}</span><RadioGroup.Indicator><Check size={14} /></RadioGroup.Indicator></RadioGroup.Item>
                <RadioGroup.Item className={css.method} value="pickup" aria-label={t('orders.common.handoverPickupFull')}><Truck size={17} /><span>{t('orders.shipForm.pickup')}</span><RadioGroup.Indicator><Check size={14} /></RadioGroup.Indicator></RadioGroup.Item>
              </RadioGroup.Root>
            </div>
            {mode === 'pickup' ? <>
              <ShipmentSelect label={t('orders.hub.shopeeDialogs.pickupAddress')} value={address} disabled={action.busy || !addresses.length}
                onChange={value => { setAddress(value); setSlot('') }} placeholder={t('orders.hub.shopeeDialogs.selectPickupAddress')}
                options={addresses.map(item => ({ value: String(item.addressId), label: item.address || String(item.addressId) }))} />
              <ShipmentSelect label={t('orders.hub.shopeeDialogs.pickupTimeSlot')} value={slot} onChange={setSlot} disabled={action.busy || !slots.length}
                placeholder={t('orders.hub.shopeeDialogs.selectTimeSlot')} options={slots.map(item => ({ value: String(item.pickupTimeId), label: `${dateTime(item.date)} · ${item.timeText}` }))} />
              {!addresses.length && <p className={css.note}>{t('orders.shipForm.noAddresses')}</p>}
              {selectedAddress && !slots.length && <p className={css.note}>{t('orders.shipForm.noSlots')}</p>}
            </> : branches.length ? <ShipmentSelect label={t('orders.hub.shopeeDialogs.dropoffBranch')} value={branch} onChange={setBranch} disabled={action.busy}
              placeholder={t('orders.hub.shopeeDialogs.selectBranch')} options={branches.map(item => ({ value: String(item.branchId), label: item.address || String(item.branchId) }))} />
              : <p className={css.note}>{t('orders.hub.shopeeDialogs.noBranchRequired')}</p>}
          </fieldset>}
          <Feedback value={action.feedback} />
        </div>
        <footer className={css.footer}><Button type="submit" disabled={action.busy || !canSubmit}>
          {t(action.busy ? 'orders.common.submitting' : 'orders.common.confirmShipment')}
        </Button></footer>
      </form>
    </DialogContent>
  </Dialog>
}

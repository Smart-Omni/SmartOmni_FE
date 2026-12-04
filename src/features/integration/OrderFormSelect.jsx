import { useId } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { Select } from 'radix-ui'
import css from './OrderActionForm.module.css'

export default function OrderFormSelect({ label, value, onChange, placeholder, options, disabled }) {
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

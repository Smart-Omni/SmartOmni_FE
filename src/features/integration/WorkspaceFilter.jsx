import { Check, ChevronDown } from 'lucide-react'
import { Select } from 'radix-ui'
import css from './OrderHubWorkspace.module.css'

export default function WorkspaceFilter({ label, value, onChange, options }) {
  return <Select.Root value={value} onValueChange={onChange}>
    <Select.Trigger className={css.filter} aria-label={label}><Select.Value /><ChevronDown size={14} /></Select.Trigger>
    <Select.Portal><Select.Content className={css.popup} position="popper" sideOffset={6} collisionPadding={16}>
      <Select.Viewport>{options.map(option => <Select.Item className={css.option} value={option.value} key={option.value} textValue={option.label}>
        <Select.ItemText>{option.icon ? <span className={css.filterOptionLabel}>{option.icon}{option.label}</span> : option.label}</Select.ItemText><Select.ItemIndicator><Check size={14} /></Select.ItemIndicator>
      </Select.Item>)}</Select.Viewport>
    </Select.Content></Select.Portal>
  </Select.Root>
}

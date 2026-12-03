import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import formStyles from './AuthForm.module.css'
import styles from './PasswordField.module.css'

export function PasswordField({ id, value, onChange, onBlur, error, autoComplete = 'new-password', name = 'password', label, showRequired = false }) {
  const { t } = useI18n()
  const [visible, setVisible] = useState(false)
  const isConfirm = name === 'confirmPassword'
  const resolvedLabel = label ?? t('auth.common.password')
  const toggleAria = visible
    ? t(isConfirm ? 'auth.passwordField.hideConfirmPassword' : 'auth.passwordField.hidePassword')
    : t(isConfirm ? 'auth.passwordField.showConfirmPassword' : 'auth.passwordField.showPassword')
  return <div className={formStyles.field}>
    <label htmlFor={id}>{resolvedLabel}{showRequired && <span className={formStyles.required} aria-hidden="true">*</span>}</label>
    <div className={styles.control}>
      <input id={id} aria-label={resolvedLabel} name={name} type={visible ? 'text' : 'password'} required
        autoComplete={autoComplete} value={value} onChange={onChange} onBlur={onBlur}
        placeholder={t(isConfirm ? 'auth.passwordField.confirmPlaceholder' : 'auth.passwordField.placeholder')} className={`${formStyles.input} ${styles.input}`}
        aria-invalid={Boolean(error)} aria-describedby={`${id}-error`} />
      <Button type="button" variant="ghost" size="icon" className={styles.toggle}
        aria-label={toggleAria} aria-pressed={visible}
        aria-controls={id} onClick={() => setVisible(current => !current)}>
        {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
      </Button>
    </div>
    <p id={`${id}-error`} className={formStyles.error} aria-live="polite">{error || ''}</p>
  </div>
}

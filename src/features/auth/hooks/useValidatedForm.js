import { useState } from 'react'
import { useI18n } from '@/shared/i18n'
import { validateField } from '../lib/validation'

export function useValidatedForm(initialValues) {
  // Re-render on locale changes instead of keeping translated messages in state.
  useI18n()
  const [values, setValues] = useState(initialValues)
  const [touched, setTouched] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const errors = Object.fromEntries(Object.entries(values).map(([name, value]) => [name,
    touched[name] || submitted ? validateField(name, value, values) : '',
  ]))
  function change(event) {
    const { name, value } = event.target
    const next = { ...values, [name]: value }
    setValues(next)
  }
  function blur(event) {
    const { name } = event.target
    setTouched(current => ({ ...current, [name]: true }))
  }
  function check(event) {
    event.preventDefault()
    const nextErrors = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, validateField(name, value, values)]))
    setSubmitted(true)
    const invalid = Object.keys(nextErrors).find(name => nextErrors[name])
    if (invalid) event.currentTarget.elements.namedItem(invalid)?.focus()
    return !invalid
  }
  function clearCredentials() { setValues(current => ({ ...current, password: '', confirmPassword: '' })) }
  return { values, errors, change, blur, check, clearCredentials }
}

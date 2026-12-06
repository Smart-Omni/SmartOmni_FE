import { test, expect } from '@playwright/test'
import { readFileSync, readdirSync } from 'node:fs'

const localeRoot = new URL('../src/shared/i18n/locales/', import.meta.url)
const korean = JSON.parse(readFileSync(new URL('ko.json', localeRoot), 'utf8'))
const placeholders = value => [...new Set([...value.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map(match => match[1]))].sort()

test('Korean translations cover source keys, preserve variables and avoid broken UI labels', async () => {
  const problems = []
  function compare(source, translated, path) {
    for (const [key, value] of Object.entries(source)) {
      const name = `${path}.${key}`
      if (value && typeof value === 'object') {
        compare(value, translated?.[key], name)
      } else if (typeof value === 'string') {
        const target = translated?.[key]
        if (typeof target !== 'string') problems.push(`${name}: missing translation`)
        else {
          if (JSON.stringify(placeholders(value)) !== JSON.stringify(placeholders(target))) problems.push(`${name}: changed variables`)
          if (/[A-Za-z]/.test(value) && /^[.·…\s]+$/.test(target)) problems.push(`${name}: punctuation instead of text`)
        }
      }
    }
  }
  for (const file of readdirSync(new URL('en/', localeRoot)).filter(name => name.endsWith('.js'))) {
    const source = (await import(new URL(`en/${file}`, localeRoot).href)).default
    compare(source, korean[file.slice(0, -3)], file)
  }
  for (const [source, translated] of Object.entries(korean.inline)) {
    if (JSON.stringify(placeholders(source)) !== JSON.stringify(placeholders(translated))) problems.push(`inline.${source}: changed variables`)
  }
  const untranslatedWords = /\b(?:Tenant|Workspace|Awaiting|Syncing|Synced|Sync|Voucher|Loyalty|Active|Inactive|Pending|Processing|Arrange|Restart|Discard|Marketplace|Escrow|Reconciliation|Inventory|Lowercase)\b/i
  function scan(value, path = 'ko') {
    for (const [key, entry] of Object.entries(value)) {
      if (entry && typeof entry === 'object') scan(entry, `${path}.${key}`)
      else if (typeof entry === 'string' && untranslatedWords.test(entry.replace(/\{[^}]*\}/g, ''))) problems.push(`${path}.${key}: untranslated UI word`)
    }
  }
  scan(korean)
  expect(problems).toEqual([])
})

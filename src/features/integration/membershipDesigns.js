import { readApiSession } from '@/services/api/session'

export const CARD_NAMES = ['Silver', 'Gold', 'Platinum', 'Diamond', 'Elite']
export const CARD_COLORS = [
  { id: 'black', label: ['Đen', 'Black'], start: '#303033', end: '#101012', ink: '#ffffff' },
  { id: 'purple', label: ['Tím', 'Purple'], start: '#7651bb', end: '#432779', ink: '#ffffff' },
  { id: 'blue', label: ['Xanh dương', 'Blue'], start: '#4276b6', end: '#204778', ink: '#ffffff' },
  { id: 'cyan', label: ['Xanh ngọc', 'Cyan'], start: '#247f91', end: '#134958', ink: '#ffffff' },
  { id: 'green', label: ['Xanh lá', 'Green'], start: '#3a846a', end: '#1b493a', ink: '#ffffff' },
  { id: 'gold', label: ['Vàng', 'Gold'], start: '#f9e9bd', end: '#c6a25d', ink: '#594019' },
  { id: 'orange', label: ['Cam', 'Orange'], start: '#ba673d', end: '#77391f', ink: '#ffffff' },
  { id: 'red', label: ['Đỏ', 'Red'], start: '#b84b59', end: '#722936', ink: '#ffffff' },
  { id: 'pink', label: ['Hồng', 'Pink'], start: '#b64e86', end: '#722d56', ink: '#ffffff' },
]

export function cardDesignKey(name) {
  const normalized = String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  const aliases = { bac: 'Silver', vang: 'Gold', 'bach kim': 'Platinum', 'kim cuong': 'Diamond' }
  return CARD_NAMES.find(item => item.toLowerCase() === normalized) || aliases[normalized]
}

function storageKey() {
  const account = readApiSession()?.account
  return account?.id ? `smartomni.membership-designs.v1:${account.tenantId ?? 'personal'}:${account.id}` : null
}

export function readCardDesigns() {
  try {
    const key = storageKey()
    const stored = key ? JSON.parse(localStorage.getItem(key)) : null
    return Object.fromEntries(CARD_NAMES.filter(name => stored?.[name] && typeof stored[name].label === 'string').map(name => [name, {
      label: stored[name].label.trim().slice(0, 32) || name,
      color: CARD_COLORS.some(color => color.id === stored[name].color) ? stored[name].color : '',
    }]))
  } catch { return {} }
}

export function saveCardDesigns(designs) {
  const key = storageKey()
  if (!key) throw new Error('No account')
  localStorage.setItem(key, JSON.stringify(designs))
}

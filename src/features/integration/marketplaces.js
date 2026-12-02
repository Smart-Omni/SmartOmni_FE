import { t } from '@/shared/i18n'
import { shopeeApi } from '@/services/api/shopee'
import { tiktokApi } from '@/services/api/tiktok'

export const marketplaces = {
  shopee: { name: 'Shopee', api: shopeeApi },
  'tiktok-shop': { name: 'TikTok Shop', api: tiktokApi },
}

export function isTiktokShopDisconnected({ errorCode, errorStatus }) {
  return errorCode ? errorCode === 'TIKTOK_NOT_CONNECTED' : errorStatus === 409
}

export function syncPriceSummary(result) {
  const fields = [
    ['considered', t('channels.syncPrice.considered')],
    ['applied', t('channels.syncPrice.applied')],
    ['heldAnomaly', t('channels.syncPrice.heldAnomaly')],
    ['unchanged', t('channels.syncPrice.unchanged')],
    ['rejected', t('channels.syncPrice.rejected')],
    ['missing', t('channels.syncPrice.missing')],
  ]
  const values = fields.filter(([key]) => typeof result?.[key] === 'number').map(([key, label]) => `${result[key]} ${label}`)
  return values.length ? values.join(' · ') + '.' : t('channels.syncPrice.completed')
}

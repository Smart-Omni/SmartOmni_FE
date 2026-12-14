import { shopeeApi } from '@/services/api/shopee'
import { t } from '@/shared/i18n'

export const ORDER_HUB_PAGE_SIZE = 10
const SHOPEE_FETCH_PAGE_SIZE = 50

// Complete the cursor traversal before exposing results, so filters and sorting
// never operate on an incomplete page or silently show partial data after errors.
export async function collectOrderHubItems(loadPage, keyOf, signal) {
  const items = new Map()
  const cursors = new Set()
  let cursor
  do {
    signal?.throwIfAborted()
    const page = await loadPage(cursor)
    signal?.throwIfAborted()
    for (const item of page.items) items.set(keyOf(item) ?? item, item)
    cursor = page.nextCursor
    if ((page.hasMore && !cursor) || (cursor && cursors.has(cursor))) {
      throw new Error(t('common.apiErrors.unexpectedResponse'))
    }
    if (cursor) cursors.add(cursor)
  } while (cursor)
  return [...items.values()]
}

export async function loadShopeeHub(signal) {
  const orders = await collectOrderHubItems(async cursor => {
    const page = await shopeeApi.ordersPage({ pageSize: SHOPEE_FETCH_PAGE_SIZE, cursor }, signal)
    return {
      items: Array.isArray(page) ? page : page?.orders || [],
      hasMore: Boolean(page?.more),
      nextCursor: page?.more ? page.nextCursor : null,
    }
  }, order => order.orderSn, signal)
  return { orders }
}

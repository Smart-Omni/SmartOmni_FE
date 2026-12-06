import { useState } from 'react'

export function useVoucherTable(rows, searchText) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const term = query.trim().toLocaleLowerCase()
  const filtered = rows.filter(row => searchText(row).toLocaleLowerCase().includes(term))
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, pageCount)
  return { query, setQuery: value => { setQuery(value); setPage(1) }, setPage, page: safePage, pageSize,
    setPageSize: value => { setPageSize(Number(value)); setPage(1) }, filtered, pageCount,
    visible: filtered.slice((safePage - 1) * pageSize, safePage * pageSize) }
}

export function voucherStatusLabel(status, t) {
  const key = `channels.voucherStatuses.${String(status || '').trim().toUpperCase()}`
  const label = t(key)
  if (label !== key) return label
  const commonKey = `common.statuses.${String(status || '').trim().toUpperCase()}`
  const commonLabel = t(commonKey)
  return commonLabel === commonKey ? status || '—' : commonLabel
}

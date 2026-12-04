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

export function voucherStatusLabel(status, pick) {
  const labels = { ONGOING: ['Đang diễn ra', 'Ongoing'], ACTIVE: ['Đang hoạt động', 'Active'], UPCOMING: ['Sắp diễn ra', 'Upcoming'], EXPIRED: ['Đã hết hạn', 'Expired'], INACTIVE: ['Chưa hoạt động', 'Inactive'], PENDING: ['Đang chờ', 'Pending'], PROCESSING: ['Đang xử lý', 'Processing'], ISSUED: ['Đã cấp', 'Issued'], SUCCESS: ['Thành công', 'Success'], FULFILLED: ['Đã hoàn tất', 'Fulfilled'], FAILED: ['Thất bại', 'Failed'], REJECTED: ['Đã từ chối', 'Rejected'], CLOSED: ['Đã kết thúc', 'Closed'] }
  return labels[String(status).toUpperCase()] ? pick(...labels[String(status).toUpperCase()]) : status || '—'
}

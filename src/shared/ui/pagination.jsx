import { ChevronLeft, ChevronRight } from 'lucide-react'
import styles from './pagination.module.css'

export function Pagination({ page, pageCount, hasNext = false, disabled = false, onPageChange, label, previousLabel, nextLabel, pageLabel }) {
  const lastPage = pageCount ?? page + Number(hasNext)
  const firstPage = Math.max(1, Math.min(page - 1, lastPage - 2))
  const pages = Array.from({ length: Math.min(3, lastPage) }, (_, index) => firstPage + index)
  const canNext = pageCount == null ? hasNext : page < pageCount
  return <nav className={styles.pagination} aria-label={label}>
    <button type="button" className={styles.arrow} aria-label={previousLabel} disabled={disabled || page <= 1} onClick={() => onPageChange(page - 1)}><ChevronLeft size={19} /></button>
    {pages.map(number => <button type="button" key={number} className={styles.number} aria-label={pageLabel(number)} aria-current={number === page ? 'page' : undefined}
      disabled={disabled} onClick={() => number !== page && onPageChange(number)}>{number}</button>)}
    <button type="button" className={styles.arrow} aria-label={nextLabel} disabled={disabled || !canNext} onClick={() => onPageChange(page + 1)}><ChevronRight size={19} /></button>
  </nav>
}

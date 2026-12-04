import { Search } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import { Pagination } from '@/shared/ui/pagination'
import WorkspaceFilter from './WorkspaceFilter'
import css from './VoucherWorkspace.module.css'

export function VoucherWorkspace({ title, actions, metrics, children }) {
  return <section className={css.workspace} aria-label={title}>
    <header className={css.header}><h1>{title}</h1><div className={css.actions}>{actions}</div></header>
    <div className={css.metrics}>{metrics.map((metric, index) => <div key={metric.label}><span>{metric.label}</span><strong data-tone={['blue', 'green', 'purple'][index]}>{metric.value}</strong></div>)}</div>
    {children}
  </section>
}

export function VoucherToolbar({ table, label, children }) {
  return <div className={css.toolbar}><label className={css.search}><Search size={16} aria-hidden="true" /><input type="search" value={table.query} aria-label={label} placeholder={label} onChange={event => table.setQuery(event.target.value)} /></label>{children}</div>
}

export function VoucherFooter({ table, label }) {
  const { t, pick, locale } = useI18n()
  const count = value => value.toLocaleString(locale)
  return <footer className={css.footer}><span>{pick('Hiển thị', 'Showing')} {table.filtered.length ? count((table.page - 1) * table.pageSize + 1) : 0}–{count(Math.min(table.page * table.pageSize, table.filtered.length))} / {count(table.filtered.length)}</span>
    <Pagination page={table.page} pageCount={table.pageCount} onPageChange={table.setPage} label={label} previousLabel={t('orders.common.previousPage')} nextLabel={t('orders.common.nextPage')} pageLabel={page => t('orders.common.pageNumber', { page })} />
    <div className={css.pageSize}><span>{pick('Mỗi trang', 'Per page')}</span><WorkspaceFilter label={pick('Số dòng mỗi trang', 'Rows per page')} value={String(table.pageSize)} onChange={table.setPageSize} options={[10, 20, 50].map(size => ({ value: String(size), label: String(size) }))} /></div>
  </footer>
}

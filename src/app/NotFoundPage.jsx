import { Link } from 'react-router-dom'
import { Brand } from '@/shared/components/Brand'
import { Button } from '@/shared/ui/button'
import { useI18n } from '@/shared/i18n'
import styles from './NotFoundPage.module.css'

export function NotFoundPage() {
  const { t } = useI18n()
  return <main id="main-content" className={styles.page} tabIndex={-1}>
    <Brand />
    <div className={styles.card}>
      <p className={styles.eyebrow}>{t('common.notFound.eyebrow')}</p>
      <h1>{t('common.notFound.title')}</h1>
      <p>{t('common.notFound.description')}</p>
      <Button asChild className={styles.back}><Link to="/">{t('common.notFound.back')}</Link></Button>
    </div>
  </main>
}

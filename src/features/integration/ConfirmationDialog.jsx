import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

export function ConfirmationDialog({ title, description, submit, close, done, children }) {
  const { t } = useI18n()
  const action = useApiAction()
  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
    <DialogContent className={styles.dialog} showCloseButton={!action.busy}>
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{description}</DialogDescription>
      {children}
      <Feedback value={action.feedback} />
      <div className={styles.actions}>
        <Button variant="secondary" onClick={close} disabled={action.busy}>{t('portal.confirmDialog.back')}</Button>
        <Button onClick={() => action.run(submit, t('portal.confirmDialog.saved'), done)} disabled={action.busy}>{action.busy ? t('portal.confirmDialog.saving') : t('portal.confirmDialog.confirm')}</Button>
      </div>
    </DialogContent>
  </Dialog>
}

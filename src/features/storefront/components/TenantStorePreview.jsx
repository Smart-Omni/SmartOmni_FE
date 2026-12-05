import { Navigate, useParams } from 'react-router-dom'
import { useDemoSession } from '@/features/auth/hooks/useDemoSession'
import ApiStorefront from './ApiStorefront'

export default function TenantStorePreview() {
  const session = useDemoSession()
  const { storeSlug } = useParams()
  if (!session) return <Navigate to="/auth/login" replace />
  if (!['TENANT_OWNER', 'TENANT_MANAGER'].includes(session.role) || session.tenantDomain !== storeSlug) {
    return <Navigate to={session.role === 'CUSTOMER' ? '/customer/profile' : session.role === 'SUPER_ADMIN' ? '/admin/tenants' : '/merchant/shops'} replace />
  }
  return <ApiStorefront preview />
}

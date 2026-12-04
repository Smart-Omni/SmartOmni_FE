import { StatusBadge } from '@/shared/ui/status-badge'
import { alertStatuses, severities } from '../data/alertLabels'

export function AlertStatus({ status }) { return <StatusBadge status={status}>{alertStatuses[status]}</StatusBadge> }
export function Severity({ severity }) { return <StatusBadge tone={severity === 'CRITICAL' ? 'error' : severity === 'WARNING' ? 'warning' : 'processing'}>{severities[severity] || severity}</StatusBadge> }

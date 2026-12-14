import type { ReactNode } from 'react'
import type { Severity } from '../types'
import { getSeverityColor } from '../services/appData'

type Props = {
  severity: Severity
  children?: ReactNode
}

export function SeverityBadge({ severity, children }: Props) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-wide ${getSeverityColor(severity)}`}>
      {children ?? severity}
    </span>
  )
}

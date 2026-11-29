import { Shell } from '@/components/dashboard/Shell'
import type { ShellProps } from '@/types/dashboard'

export default function DashboardLayout({ children }: ShellProps) {
  return <Shell>{children}</Shell>
}

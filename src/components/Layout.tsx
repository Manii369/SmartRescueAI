import type { ReactNode } from 'react'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

export function Layout({
  children,
  canManageSafePlaces = false,
}: {
  children: ReactNode
  canManageSafePlaces?: boolean
}) {
  return (
    <div className="app-shell">
      <div className="flex min-h-screen flex-col lg:flex-row">
        <Sidebar canManageSafePlaces={canManageSafePlaces} />
        <div className="flex min-h-screen flex-1 flex-col">
          <Topbar />
          <main className="flex-1 px-4 py-5 lg:px-6 lg:py-6">
            <div className="mx-auto max-w-[1600px]">{children}</div>
          </main>
        </div>
      </div>
    </div>
  )
}

import { redirect } from "next/navigation"
import { getCurrentUser } from "@/lib/session"
import { DashboardSidebar } from "@/components/dashboard-sidebar"
import { PrivateSessionGuard } from "@/components/private-session-guard"
import { DashboardShell } from "@/components/dashboard-shell"
export const dynamic = "force-dynamic"
export default async function DashboardLayout({children}:{children:React.ReactNode}) {
  const user=await getCurrentUser()
  if(!user) redirect("/sign-in")
  return <PrivateSessionGuard userId={user.id}><div className="lumora-workspace"><DashboardSidebar/><main className="lumora-work-main"><DashboardShell>{children}</DashboardShell></main></div></PrivateSessionGuard>
}

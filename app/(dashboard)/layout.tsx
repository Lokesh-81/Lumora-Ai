import { redirect } from "next/navigation"
import { getCurrentUser } from "@/lib/session"
import { DashboardSidebar } from "@/components/dashboard-sidebar"
import { DashboardShell } from "@/components/dashboard-shell"
export const dynamic = "force-dynamic"
export default async function DashboardLayout({children}:{children:React.ReactNode}) {
  const user=await getCurrentUser()
  if(!user) redirect("/sign-in")
  if(!user.emailVerified) redirect("/verify-email")
  return <div className="lumora-workspace"><DashboardSidebar/><main className="lumora-work-main"><DashboardShell>{children}</DashboardShell></main></div>
}

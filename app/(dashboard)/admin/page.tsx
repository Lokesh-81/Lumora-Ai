import { adminIdentity, verifiedAdmin, getAdminTotpSecret } from "@/lib/admin-security"
import { AdminVerification } from "@/components/admin-verification"
import { redisConfigured } from "@/lib/redis"
import { redirect } from "next/navigation"
import { AdminUsage } from "@/components/admin-usage"
import { EmailHistoryWidget } from "@/components/email-history-widget"
import { Shield, Mail, Server } from "lucide-react"

export const metadata = {
  title: "Admin Dashboard — Lumora AI",
  description: "System administration and email delivery monitoring.",
}

export default async function AdminDashboardPage() {
  const identity=await adminIdentity()
  if(!identity)redirect("/dashboard")
  const verified=await verifiedAdmin()
  if(!verified)return <AdminVerification configured={Boolean(getAdminTotpSecret(identity.user.email)&&redisConfigured())}/>
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-[var(--gold)]" />
          <h1 className="title">Admin Terminal</h1>
        </div>
        <p className="body">System metrics, dispatches, and email delivery monitoring.</p>
      </div>

      <div className="grid grid-cols-1 gap-6">
        <AdminUsage />
        <EmailHistoryWidget />
      </div>
    </div>
  )
}

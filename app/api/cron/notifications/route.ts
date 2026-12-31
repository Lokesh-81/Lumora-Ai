import { cronAction, cronAuthorized, cronSecretConfigured } from "@/lib/cron-policy"
import { securityEvent } from "@/lib/security-events"
import { redisCommand, redisConfigured } from "@/lib/redis"
import { NextResponse } from "next/server"
import { processIntelligentStockNotifications, processWhatsNewForUser } from "@/lib/notifications/stock-digest"
import { db } from "@/lib/db"
import { user } from "@/lib/db/schema"
import { processPriceAlerts } from "@/lib/notifications/price-alerts"
import { eq } from "drizzle-orm"

export const runtime = "nodejs"
export const maxDuration = 60
export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  return handleCron(req)
}

export async function POST(req: Request) {
  return handleCron(req)
}

async function handleCron(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!cronSecretConfigured(secret)) {
    securityEvent("cron_not_configured")
    return NextResponse.json({ error: "Cron endpoint is not configured." }, { status: 503 })
  }
  if (!cronAuthorized(req.headers.get("authorization"), secret)) {
    securityEvent("cron_unauthorized")
    return NextResponse.json({ error: "Unauthorized cron request" }, { status: 401 })
  }

  const action = cronAction(new URL(req.url))
  if (!action) {
    securityEvent("cron_action_denied")
    return NextResponse.json({ error: "Invalid cron action." }, { status: 400 })
  }

  // No emails, database queries, or model calls on this authenticated readiness check.
  // Real notification jobs must acquire a shared, expiring lock before doing work.
  // Fail closed if Redis is missing or unreachable.
  try {
    if (!redisConfigured()) throw Error("Cron shared protection unavailable")
    if (action === "health") {
      if (await redisCommand<string>(["PING"]) !== "PONG") throw Error("Unexpected Redis response")
      return NextResponse.json({ ok: true, ready: true })
    }
    // A single lock covers BOTH job types. Its TTL exceeds the function's maximum
    // duration and stays in place after completion, suppressing bursts and overlap.
    const acquired = await redisCommand<string|null>(["SET", "lumora:cron:notifications:lock", "1", "EX", 90, "NX"])
    if (acquired === null) {
      securityEvent("cron_duplicate")
      return NextResponse.json({ error: "A notification run is already active or cooling down." }, { status: 409, headers: { "Retry-After": "90" } })
    }
    if (acquired !== "OK") throw Error("Unexpected lock response")
  } catch {
    securityEvent("cron_protection_unavailable")
    return NextResponse.json({ error: "Cron protection temporarily unavailable." }, { status: 503 })
  }

  try {
    const startTime = Date.now()

    if (action === "price-alerts") {
      return NextResponse.json({success:true,action,summary:await processPriceAlerts()})
    }
    if (action === "whats-new") {
      const allUsers = await db.select({ id: user.id }).from(user).where(eq(user.emailVerified, true))
      let sentCount = 0
      let skippedCount = 0
      for (const u of allUsers) {
        const res = await processWhatsNewForUser(u.id)
        if (res.success) sentCount++
        else skippedCount++
      }
      const elapsedMs = Date.now() - startTime
      return NextResponse.json({
        success: true,
        action: "whats-new",
        sent: sentCount,
        skipped: skippedCount,
        elapsedMs,
        timestamp: new Date().toISOString(),
      })
    }

    const summary = await processIntelligentStockNotifications()
    const elapsedMs = Date.now() - startTime

    return NextResponse.json({
      success: true,
      message: `Processed ${summary.processed} users: ${summary.sent} digests sent, ${summary.skipped} skipped (cooldown or inactive).`,
      summary,
      elapsedMs,
      timestamp: new Date().toISOString(),
    })
  } catch {
    securityEvent("cron_job_failed")
    return NextResponse.json(
      {
        success: false,
        error: "Failed to run scheduled notifications job",
      },
      { status: 500 },
    )
  }
}

"use server"

import { db } from "@/lib/db"
import { portfolioHolding, watchlistItem } from "@/lib/db/schema"
import { getUserId } from "@/lib/session"
import { and, desc, eq, sql } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { logActivity } from "@/app/actions/activity"

export type PortfolioHolding = typeof portfolioHolding.$inferSelect

export async function getPortfolio(): Promise<PortfolioHolding[]> {
  const userId = await getUserId()
  return db
    .select()
    .from(portfolioHolding)
    .where(eq(portfolioHolding.userId, userId))
    .orderBy(desc(portfolioHolding.updatedAt))
}

export async function addHolding(input: {
  symbol: string
  name?: string
  assetType?: string
  quantity: number
  avgPrice: number
}) {
  const userId = await getUserId()
  const symbol = input.symbol.trim().toUpperCase()
  if (!/^[A-Z0-9^_.=:/ &+()-]{1,100}$/.test(symbol)) throw new Error("Invalid symbol")
  if (!Number.isFinite(input.quantity) || input.quantity <= 0 || input.quantity > 1e12)
    throw new Error("Quantity must be greater than 0")
  if (!Number.isFinite(input.avgPrice) || input.avgPrice < 0 || input.avgPrice > 1e12)
    throw new Error("Average price must be 0 or greater")

  if (input.name && input.name.length>150) throw Error("Invalid name")
  await db.transaction(async tx=>{
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`)
  // Merge into an existing holding for the same symbol (weighted average).
  const existing = await tx
    .select()
    .from(portfolioHolding)
    .where(
      and(
        eq(portfolioHolding.userId, userId),
        eq(portfolioHolding.symbol, symbol),
      ),
    )
    .limit(1)

  if (existing.length > 0) {
    const prev = existing[0]
    const prevQty = Number(prev.quantity)
    const prevPrice = Number(prev.avgPrice)
    const newQty = prevQty + input.quantity
    if(newQty>1e12)throw Error("Holding quantity limit reached")
    const newAvg =
      newQty > 0
        ? (prevQty * prevPrice + input.quantity * input.avgPrice) / newQty
        : input.avgPrice
    await tx
      .update(portfolioHolding)
      .set({
        quantity: String(newQty),
        avgPrice: String(newAvg),
        name: input.name ?? prev.name,
        assetType: input.assetType ?? prev.assetType,
        updatedAt: new Date(),
      })
      .where(and(eq(portfolioHolding.id, prev.id),eq(portfolioHolding.userId,userId)))
  } else {
    const [count]=await tx.select({count:sql<number>`count(*)::int`}).from(portfolioHolding).where(eq(portfolioHolding.userId,userId))
    if(count.count>=50)throw Error("Maximum 50 holdings. Remove one first.")
    await tx.insert(portfolioHolding).values({
      userId,
      symbol,
      name: input.name ?? null,
      assetType: input.assetType ?? null,
      quantity: String(input.quantity),
      avgPrice: String(input.avgPrice),
    })
  }

  })

  revalidatePath("/portfolio")
  revalidatePath("/dashboard")
  logActivity({ type: "portfolio", title: `Added ${symbol} to portfolio`, ticker: symbol, href: "/portfolio" }).catch(() => {})
}

export async function updateHolding(input: {
  id: number
  quantity: number
  avgPrice: number
}) {
  const userId = await getUserId()
  if(!Number.isInteger(input.id)||!Number.isFinite(input.quantity)||input.quantity<=0||input.quantity>1e12||!Number.isFinite(input.avgPrice)||input.avgPrice<0||input.avgPrice>1e12)throw Error("Invalid holding")
  await db
    .update(portfolioHolding)
    .set({
      quantity: String(input.quantity),
      avgPrice: String(input.avgPrice),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(portfolioHolding.id, input.id),
        eq(portfolioHolding.userId, userId),
      ),
    )
  revalidatePath("/portfolio")
  revalidatePath("/dashboard")
}

export async function removeHolding(id: number) {
  const userId = await getUserId()
  await db
    .delete(portfolioHolding)
    .where(
      and(
        eq(portfolioHolding.id, id),
        eq(portfolioHolding.userId, userId),
      ),
    )
  revalidatePath("/portfolio")
  revalidatePath("/dashboard")
  logActivity({ type: "portfolio", title: `Removed holding from portfolio`, href: "/portfolio" }).catch(() => {})
}

export async function addToWatchlist(input: { symbol: string; name?: string; assetType?: string }) {
  const userId = await getUserId()
  const symbol = input.symbol.trim().toUpperCase()
  if (!symbol) throw new Error("Symbol is required")

  const existing = await db
    .select({ id: watchlistItem.id })
    .from(watchlistItem)
    .where(and(eq(watchlistItem.userId, userId), eq(watchlistItem.symbol, symbol)))
    .limit(1)

  if (existing.length === 0) {
    await db.insert(watchlistItem).values({
      userId,
      symbol,
      name: input.name ?? null,
      assetType: input.assetType ?? null,
    })
  }

  revalidatePath("/watchlist")
  revalidatePath("/dashboard")
  logActivity({ type: "watchlist", title: `Added ${symbol} to watchlist`, ticker: symbol, href: "/watchlist" }).catch(() => {})
}

export async function removeFromWatchlist(symbol: string) {
  const userId = await getUserId()
  const s = symbol.trim().toUpperCase()
  await db
    .delete(watchlistItem)
    .where(and(eq(watchlistItem.userId, userId), eq(watchlistItem.symbol, s)))
  revalidatePath("/watchlist")
  revalidatePath("/dashboard")
}

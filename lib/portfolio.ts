import "server-only"
import { getUserId } from "./session"
import { db } from "./db"
import { portfolioHolding, watchlistItem } from "./db/schema"
import { getQuotes, type Quote } from "./market"
import { getCurrencyForSymbol } from "./currency"
import { eq } from "drizzle-orm"

export type PortfolioHoldingView = {
  id: number
  currency: string
  hasQuote: boolean
  symbol: string
  name: string | null
  quantity: number
  avgPrice: number
  price: number
  change: number
  changePercent: number
  marketValue: number
  costBasis: number
}

export type CurrencySummary = {currency:string;investment:number;value:number;todayPnL:number;totalReturns:number;returnsPercent:number;pricedCount:number;holdingsCount:number}

export type PortfolioSummary = {
  currencies: CurrencySummary[]
  currency: string | null
  investment: number
  value: number
  todayPnL: number
  totalReturns: number
  returnsPercent: number
  holdingsCount: number
  holdings: PortfolioHoldingView[]
}

export async function getPortfolioSummary(): Promise<PortfolioSummary> {
  const userId = await getUserId()
  const holdings = await db
    .select()
    .from(portfolioHolding)
    .where(eq(portfolioHolding.userId, userId))

  // Summary quotes only; no expensive fundamental lookups when rendering holdings.
  const symbols=[...new Set(holdings.map(h=>h.symbol))].slice(0,50)
  const qmap=new Map((await getQuotes(symbols,{withFundamentals:false}).catch(()=>[])).map(q=>[q.symbol,q]))
  const views:PortfolioHoldingView[]=holdings.map(h=>{
    const q=qmap.get(h.symbol),hasQuote=!!q&&Number.isFinite(q.price)&&q.price>0
    const qty=Number(h.quantity), avgPrice=Number(h.avgPrice), price=hasQuote?q!.price:0
    return {id:h.id,symbol:h.symbol,name:h.name??q?.name??null,currency:q?.currency??getCurrencyForSymbol(h.symbol),hasQuote,quantity:qty,avgPrice,price,change:hasQuote?q!.change:0,changePercent:hasQuote?q!.changePercent:0,marketValue:qty*price,costBasis:qty*avgPrice}
  })
  const groups=new Map<string,CurrencySummary>()
  for(const h of views){
    const g=groups.get(h.currency)??{currency:h.currency,investment:0,value:0,todayPnL:0,totalReturns:0,returnsPercent:0,pricedCount:0,holdingsCount:0}
    g.holdingsCount++;g.investment+=h.costBasis
    if(h.hasQuote){g.pricedCount++;g.value+=h.marketValue;g.totalReturns+=h.marketValue-h.costBasis;g.todayPnL+=h.change*h.quantity}
    groups.set(h.currency,g)
  }
  const currencies=[...groups.values()].map(g=>({...g,returnsPercent:g.pricedCount===g.holdingsCount&&g.investment>0?g.totalReturns/g.investment*100:0}))
  // Never add INR and USD (or partial valuations) as if they shared a unit.
  const single=currencies.length===1&&currencies[0].pricedCount===currencies[0].holdingsCount?currencies[0]:null
  return {currencies,currency:single?.currency??null,investment:single?.investment??0,value:single?.value??0,todayPnL:single?.todayPnL??0,totalReturns:single?.totalReturns??0,returnsPercent:single?.returnsPercent??0,holdingsCount:views.length,holdings:views}
}

export type WatchlistView = {
  symbol: string
  name: string | null
  price: number
  change: number
  changePercent: number
}

export async function getWatchlistView(): Promise<WatchlistView[]> {
  const userId = await getUserId()
  const rows = await db
    .select()
    .from(watchlistItem)
    .where(eq(watchlistItem.userId, userId))
  if (rows.length === 0) return []
  const quotes = await getQuotes(rows.map((r) => r.symbol).slice(0,50),{withFundamentals:false})
  const qmap = new Map<string, Quote>(quotes.map((q) => [q.symbol, q]))
  return rows.map((r) => {
    const q = qmap.get(r.symbol)
    return {
      symbol: r.symbol,
      name: r.name ?? q?.name ?? null,
      price: q ? q.price : 0,
      change: q ? q.change : 0,
      changePercent: q ? q.changePercent : 0,
    }
  })
}

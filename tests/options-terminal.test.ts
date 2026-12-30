import assert from "node:assert/strict"
import test from "node:test"
import { getValidExpiries } from "../lib/instrument"
import { getHomeTickerInstruments } from "../lib/market"
import { payoffAtExpiry,payoffLimits,validPayoff,type PayoffInput } from "../lib/option-payoff"
import { YahooFinanceOptionsProvider } from "../lib/options"
import { UpstoxOptionsProvider } from "../lib/derivatives/providers/upstox"

test("estimated NSE and BSE calendars include only appropriate weekly contracts",()=>{
 const now=new Date("2026-12-28T12:00:00Z")
 const nifty=getValidExpiries("^NSEI",now),sensex=getValidExpiries("^BSESN",now),bank=getValidExpiries("^NSEBANK",now)
 assert.equal(nifty[0].date,"2026-12-29")
 assert.equal(sensex[0].date,"2026-12-31")
 assert.equal(nifty.filter(d=>d.label.includes("Weekly")).length,4)
 assert.equal(sensex.filter(d=>d.label.includes("Weekly")).length,4)
 assert.equal(bank.length,3)
 assert.equal(bank.every(d=>new Date(d.date).getUTCDay()===2),true)
 assert.equal(sensex.every(d=>new Date(d.date).getUTCDay()===4),true)
 assert.equal(getValidExpiries("^NSEI",new Date("2026-12-29T19:00:00Z"))[0].date,"2027-01-05")
})

test("ticker uses unique provider identifiers and human-readable index labels",()=>{
 const rows=getHomeTickerInstruments()
 assert.equal(new Set(rows.map(r=>r.symbol)).size,rows.length)
 assert.equal(rows.find(r=>r.symbol==="^CNXIT")?.label,"NIFTY IT")
 assert.equal(rows.find(r=>r.symbol==="^GSPC")?.label,"S&P 500")
 assert.ok(rows.some(r=>r.symbol==="ETERNAL.NS"))
 assert.ok(rows.some(r=>r.symbol==="TMPV.NS"))
 assert.ok(rows.every(r=>!r.label.startsWith("^")))
})

const call:PayoffInput={strike:100,premium:5,right:"CE",side:"long",units:10}
test("call/put expiry payoff and break-even calculations",()=>{
 assert.deepEqual(payoffLimits(call),{premiumTotal:50,breakEven:105,maxProfit:Infinity,maxLoss:50})
 assert.equal(payoffAtExpiry(call,120),150)
 assert.equal(payoffAtExpiry(call,90),-50)
 assert.equal(payoffAtExpiry({...call,side:"short"},120),-150)
 const put:PayoffInput={...call,right:"PE"}
 assert.deepEqual(payoffLimits(put),{premiumTotal:50,breakEven:95,maxProfit:950,maxLoss:50})
 assert.equal(payoffAtExpiry(put,80),150)
 assert.equal(payoffLimits({...call,side:"short"}).maxLoss,Infinity)
 assert.equal(payoffLimits({...put,premium:101}).breakEven,null)
})
test("invalid payoff inputs rejected",()=>{
 assert.equal(validPayoff({...call,units:0}),false)
 assert.equal(validPayoff({...call,units:1.5}),false)
 assert.equal(validPayoff({...call,premium:NaN}),false)
 assert.throws(()=>payoffAtExpiry(call,-1))
})
test("Yahoo expiry request uses selected date and rejects mismatched chain",async()=>{
 const original=globalThis.fetch
 const expiry="2027-01-15",timestamp=Date.parse(expiry)/1000
 let answerExpiry=timestamp
 globalThis.fetch=async (req)=>{
  const url=new URL(String(req))
  if(url.host==="fc.yahoo.com")return new Response("",{headers:{"set-cookie":"mock=fixture"}})
  if(url.pathname.includes("getcrumb"))return new Response("fixture-crumb")
  assert.equal(url.searchParams.get("date"),String(timestamp))
  return Response.json({optionChain:{result:[{quote:{regularMarketPrice:100},expirationDates:[timestamp],options:[{expirationDate:answerExpiry,calls:[{strike:100,lastPrice:5,openInterest:10}],puts:[{strike:100,lastPrice:4,openInterest:20}]}]}]}})
 }
 try{
  const p=new YahooFinanceOptionsProvider()
  const chain=await p.getOptionChain({symbol:"AAPL",expiry})
  assert.equal(chain?.expiry,expiry);assert.equal(chain?.pcr,2)
  answerExpiry+=86400
  assert.equal(await p.getOptionChain({symbol:"AAPL",expiry}),null)
 }finally{globalThis.fetch=original}
})
test("Upstox uses provider listing, exact expiry and OI change, caches listing",async()=>{
 const original=globalThis.fetch,old=process.env.UPSTOX_ACCESS_TOKEN
 process.env.UPSTOX_ACCESS_TOKEN="offline-fixture"
 const listed="2027-01-05",key="NSE_INDEX|Nifty 50"
 let listingCalls=0,chainCalls=0,answerExpiry=listed
 globalThis.fetch=async(req)=>{
  const url=new URL(String(req))
  assert.equal(url.searchParams.get("instrument_key"),key)
  if(url.pathname.endsWith("/contract")){
   listingCalls++
   return Response.json({status:"success",data:[{expiry:listed,underlying_key:key},{expiry:"2027-01-12",underlying_key:key}]})
  }
  chainCalls++
  assert.equal(url.searchParams.get("expiry_date"),listed)
  return Response.json({status:"success",data:[{expiry:answerExpiry,underlying_key:key,strike_price:24000,call_options:{market_data:{ltp:100,oi:10,prev_oi:8}},put_options:{market_data:{ltp:120,oi:20,prev_oi:15}}}]})
 }
 try{
  const p=new UpstoxOptionsProvider(),spot={price:24000,change:0,changePercent:0,name:"NIFTY 50"}
  const chain=await p.getOptionChain({symbol:"^NSEI"},spot)
  assert.equal(chain?.expiry,listed);assert.deepEqual(chain?.expiries,[listed,"2027-01-12"])
  assert.equal(chain?.pcr,2);assert.equal(chain?.contracts[0].openInterestChange,2);assert.equal(chain?.contracts[1].openInterestChange,5)
  assert.equal(await p.getOptionChain({symbol:"^NSEI",expiry:"2027-01-06"},spot),null)
  assert.equal(chainCalls,1)
  answerExpiry="2027-01-12"
  assert.equal(await p.getOptionChain({symbol:"^NSEI",expiry:listed},spot),null)
  assert.equal(listingCalls,1)
 }finally{globalThis.fetch=original;if(old===undefined)delete process.env.UPSTOX_ACCESS_TOKEN;else process.env.UPSTOX_ACCESS_TOKEN=old}
})

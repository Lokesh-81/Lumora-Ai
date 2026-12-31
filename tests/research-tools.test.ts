import {test} from "node:test"
import assert from "node:assert/strict"
import {screen,heatmap,events,strategy,payoff,backtest,type ResearchRow,type Leg} from "../lib/research-tools"
import {makeResearchPdf} from "../lib/research-pdf"
import {parseEconomicCalendar} from "../lib/economic-calendar"
import {cronAction} from "../lib/cron-policy"
const base:ResearchRow={symbol:"AAPL",name:"Apple",currency:"USD",sector:"Tech",price:100,changePercent:2,rsi:52,marketCap:4e9,volume:1000,pe:22,updatedAt:0}
test("screening filters exclude unknown financial fields; sector means use only returned quotes",()=>{
 const rows=[base,{...base,symbol:"MSFT",rsi:null,pe:undefined,changePercent:-4}]
 assert.deepEqual(screen(rows,{minCap:1,minVolume:500,maxPE:30,minRSI:30,maxRSI:70,sector:"Tech"}).map(r=>r.symbol),["AAPL"])
 assert.equal(heatmap(rows)[0].change,-1)
})
test("reported upcoming events only; no invented dates",()=>{assert.equal(events([base],0).length,0);assert.deepEqual(events([{...base,earningsAt:100,dividendAt:300}],200).map(e=>e.type),["Dividend date"])})
test("long call has unlimited gain, premium at risk and exact breakeven",()=>{const legs:Leg[]=[{kind:"CE",side:1,strike:100,premium:5,quantity:1}];const s=strategy(legs,100)!;assert.equal(s.maxProfit,Infinity);assert.equal(s.maxLoss,5);assert.deepEqual(s.breakevens,[105]);assert.equal(payoff(legs,120),15)})
test("bounded debit spread and short call payoff risk",()=>{const legs:Leg[]=[{kind:"CE",side:1,strike:100,premium:5,quantity:2},{kind:"CE",side:-1,strike:110,premium:2,quantity:2}];const s=strategy(legs,100)!;assert.equal(s.netDebit,6);assert.equal(s.maxProfit,14);assert.equal(s.maxLoss,6);assert.deepEqual(s.breakevens,[103]);assert.equal(strategy([legs[1]],100)!.maxLoss,Infinity);assert.equal(strategy([{...legs[0],quantity:-1}],100),null)})
test("backtest uses previous candles, not current close, and applies fees",()=>{
 const candles=[1,2,3,4,100].map((n,i)=>({t:i+1,o:n,c:n}))
 const r=backtest(candles,2,3,100)!;assert.equal(r.trades,1);assert.ok(Math.abs(r.curve[0].y-100/1.01)<1e-8);assert.ok(r.returnPct<r.buyHoldPct)
 assert.equal(backtest(candles,3,2,0),null)
 const a=backtest([1,1,1,100,200].map((n,i)=>({t:i+1,o:n,c:n})),2,3,0)!;assert.equal(a.curve[0].y,100)
})
test("PDF offsets and encoded content are valid ASCII, page count grows",()=>{const data=Buffer.from(makeResearchPdf(["Lumora (report) \\ risk",...Array(100).fill("body")]));const pdf=data.toString("ascii");assert.match(pdf,/%PDF-1.4/);assert.match(pdf,/\/Count 3/);const offset=Number(pdf.match(/startxref\n(\d+)/)![1]);assert.equal(pdf.slice(offset,offset+4),"xref");assert.ok(pdf.includes("Lumora \\(report\\) \\\\ risk"))})
test("official iCalendar parser handles folding, dates and source zones",()=>{const input="BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART;TZID=America/New_York:20270107T083000\r\nSUMMARY:Employment\r\n Situation\\, December\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART:20261201\r\nSUMMARY:Past\r\nEND:VEVENT\r\nEND:VCALENDAR";assert.deepEqual(parseEconomicCalendar(input,"2027-01-01"),[{title:"EmploymentSituation, December",date:"2027-01-07",time:"08:30",zone:"America/New_York"}])})
test("price alert cron action remains allow-listed, extra parameters rejected",()=>{assert.equal(cronAction(new URL("https://x.test?action=price-alerts")),"price-alerts");assert.equal(cronAction(new URL("https://x.test?action=price-alerts&secret=foo")),null)})
import {priceAlertHit} from "../lib/price-alert-policy"
test("alerts reject stale or wrong-currency quotes and accept actual post-creation thresholds",()=>{
 const alert={currency:"INR",target:100,direction:"above",createdAt:new Date(100)}
 const quote={currency:"INR",price:110,marketTime:200}
 assert.equal(priceAlertHit(alert,quote,300),true)
 assert.equal(priceAlertHit(alert,{...quote,currency:"USD"},300),false)
 assert.equal(priceAlertHit(alert,{...quote,marketTime:50},300),false)
 assert.equal(priceAlertHit(alert,{...quote,price:90},300),false)
 assert.equal(priceAlertHit({...alert,direction:"below"},{...quote,price:90},300),true)
 assert.equal(priceAlertHit(alert,quote,300+4*864e5),false)
})

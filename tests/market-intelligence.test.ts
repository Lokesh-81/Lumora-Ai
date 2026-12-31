import test from "node:test"
import assert from "node:assert/strict"
import { optionInsights,compareSnapshotIV,expiryCalendarDays } from "../lib/options-insights"
import { normalizeHeadlines,headlineTopic,isNewsTicker } from "../lib/news-intelligence"
import { SingleFlight } from "../lib/single-flight"
import type { OptionChainData, OptionContract } from "../lib/derivatives/types"
const expiry="2027-01-05"
function fixture():OptionChainData{
 const contracts:OptionContract[]=[90,100,110].flatMap((strike,i)=>(["CE","PE"] as const).map(type=>({strike,type,expiry,hasLiveData:true,premium:5,iv:20+i,delta:null,gamma:null,theta:null,vega:null,openInterest:type==="CE"?10*(i+1):10*(3-i),volume:2,change:null,changePercent:null})))
 return {symbol:"TEST",underlyingSymbol:"TEST",underlyingName:"Test fixture",underlyingPrice:101,underlyingChange:0,underlyingChangePercent:0,expiry,expiries:[expiry],contracts,pcr:null,maxPain:null,provider:"Fixture",isLiveData:true,segment:"NFO",timestamp:1000}
}
test("complete paired chain computes exact OI, volume, PCR, ATM and max pain",()=>{
 const s=optionInsights(fixture());assert.equal(s.completeOI,true);assert.equal(s.totalCallOI,60);assert.equal(s.totalPutOI,60);assert.equal(s.pcr,1);assert.equal(s.callVolume,6);assert.equal(s.putVolume,6);assert.deepEqual(s.maxPainStrikes,[100]);assert.equal(s.atm?.strike,100)
})
test("missing, duplicate, mixed expiry, or structure-only data cannot invent chain aggregates",()=>{
 for(const modify of [(c:OptionChainData)=>{c.contracts[0].openInterest=null},(c:OptionChainData)=>{c.contracts.pop()},(c:OptionChainData)=>{c.contracts.push(c.contracts[0])},(c:OptionChainData)=>{c.contracts[0].expiry="2027-01-12"},(c:OptionChainData)=>{c.isLiveData=false}]){
  const c=fixture();modify(c);const s=optionInsights(c);assert.equal(s.pcr,null);assert.deepEqual(s.maxPainStrikes,[])
 }
 const c=fixture();c.contracts.forEach(x=>x.openInterest=0);const s=optionInsights(c);assert.equal(s.pcr,null);assert.deepEqual(s.maxPainStrikes,[])
})
test("IV comparison requires same provider, underlying, strike, expiry, and increasing timestamps",()=>{
 const prev=fixture(),curr=fixture();curr.timestamp=2000;curr.contracts.find(x=>x.strike===100&&x.type==="CE")!.iv=24
 assert.deepEqual(compareSnapshotIV(curr,prev),{strike:100,previousAt:1000,currentAt:2000,call:3,put:0})
 assert.equal(compareSnapshotIV(prev,curr),null);assert.equal(compareSnapshotIV({...curr,provider:"Different"},prev),null);assert.equal(compareSnapshotIV({...curr,expiry:"2027-01-12"},prev),null)
})
test("expiry uses exchange-local calendar days and rejects impossible dates",()=>{
 const now=Date.parse("2026-12-31T20:00:00Z")
 assert.equal(expiryCalendarDays("2027-01-01","NFO",now),0);assert.equal(expiryCalendarDays("2027-01-01","US_OPTIONS",now),1);assert.equal(expiryCalendarDays("2027-02-30","NFO",now),null)
})
test("news is source-timed, relevant, chronologically sorted, safe and deduplicated",()=>{
 const now=Date.UTC(2026,11,31),t=now/1000
 const a={title:"Tesla quarterly earnings",publisher:"Test publisher",link:"https://example.test/a",providerPublishTime:t-200}
 const b={title:"Provider-classified headline",publisher:"Test publisher",link:"https://example.test/b",providerPublishTime:t-100,relatedTickers:["TSLA"]}
 const result=normalizeHeadlines([a,b,{...a,link:a.link+"#duplicate"},{...a,title:"Unrelated story",link:"https://example.test/c"},{...a,title:"Tesla launch",link:"javascript:alert(1)"},{...a,title:"Tesla recall",link:"https://example.test/d",providerPublishTime:null},{...a,title:"Tesla future earnings",link:"https://example.test/f",providerPublishTime:t+3600}], "TSLA",20,now)
 assert.deepEqual(result.map(x=>x.link),[b.link,a.link]);assert.equal(result[1].publishedAt,(t-200)*1000);assert.equal(headlineTopic(a.title),"Earnings");assert.throws(()=>normalizeHeadlines(null,"TSLA"))
})
test("single-flight joins matching concurrent work, then releases success and failure",async()=>{
 const f=new SingleFlight();let calls=0;let release!:()=>void
 const gate=new Promise<void>(r=>{release=r})
 const load=async()=>{calls++;await gate;return 7}
 const a=f.run("same",load),b=f.run("same",load),c=f.run("other",load)
 release();assert.deepEqual(await Promise.all([a,b,c]),[7,7,7]);assert.equal(calls,2)
 await f.run("same",load);assert.equal(calls,3)
 const broken=()=>Promise.reject(Error("failure"));await assert.rejects(f.run("error",broken));assert.equal(await f.run("error",()=>Promise.resolve(8)),8)
})

test("news tickers reject arbitrary full text while retaining common exchange symbols",()=>{
 for(const x of ["RELIANCE.NS","AAPL","^NSEI","BRK-B"])assert.equal(isNewsTicker(x),true)
 for(const x of ["INVALID SYMBOL","^","A/B","A".repeat(33),""])assert.equal(isNewsTicker(x),false)
})

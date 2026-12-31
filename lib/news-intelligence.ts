export const isNewsTicker=(value:string)=>/^[A-Z0-9^_.=+-]{1,32}$/.test(value)&&/[A-Z0-9]/.test(value)
export type Headline = {uuid:string;title:string;publisher:string;link:string;publishedAt:number;relatedTickers?:string[]}
export type NewsTopic = "Earnings"|"Corporate actions"|"Deals & partnerships"|"Regulation & legal"|"Product & operations"|"Other"
const aliases:Record<string,string[]> = {
 "RELIANCE.NS":["reliance industries","reliance retail","reliance jio"],"TCS.NS":["tata consultancy services","tcs"],"INFY.NS":["infosys"],"HDFCBANK.NS":["hdfc bank"],"ICICIBANK.NS":["icici bank"],"SBIN.NS":["state bank of india","sbi"],"LT.NS":["larsen & toubro","larsen and toubro"],"WIPRO.NS":["wipro"],
 AAPL:["apple"],MSFT:["microsoft"],NVDA:["nvidia"],AMZN:["amazon"],GOOGL:["alphabet","google"],GOOG:["alphabet","google"],META:["meta platforms","facebook"],TSLA:["tesla"],AMD:["advanced micro devices"],NFLX:["netflix"],INTC:["intel"],ORCL:["oracle"],"^NSEI":["nifty 50","nifty50"],"^NSEBANK":["bank nifty","nifty bank"],"^BSESN":["sensex"]
}
const safeText=(v:unknown,max:number)=>typeof v==="string"?v.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g," ").replace(/\s+/g," ").trim().slice(0,max):""
const match=(title:string,word:string)=>new RegExp("(?:^|[^a-z0-9])"+word.replace(/[.*+?^$${}()|[\]\\]/g,"\\$&")+"(?:$|[^a-z0-9])","i").test(title)
export function isRelevantHeadline(title:string,tickers:string[],symbol:string){
 const canonical=symbol.toUpperCase()
 if(tickers.some(t=>t.toUpperCase()===canonical))return true
 const bare=canonical.replace(/\.(NS|BO)$/,"")
 const terms=[...(aliases[canonical]??[]),...(bare.length>=3&&/^[A-Z0-9]+$/.test(bare)?[bare]:[])]
 return terms.some(term=>match(title,term))
}
export function normalizeHeadlines(raw:unknown,symbol:string,count=10,now=Date.now()):Headline[]{
 if(!Array.isArray(raw))throw Error("Unexpected news provider response")
 const out:Headline[]=[]
 const seen=new Set<string>(),titles=new Set<string>()
 for(const row of raw.slice(0,80)){
  if(!row||typeof row!=="object")continue
  const item=row as Record<string,unknown>
  const title=safeText(item.title,500),publisher=safeText(item.publisher,100)||"Publisher not supplied"
  const ts=typeof item.providerPublishTime==="number"?item.providerPublishTime*1000:NaN
  const tickers=Array.isArray(item.relatedTickers)?item.relatedTickers.filter((t):t is string=>typeof t==="string").slice(0,30):[]
  if(!title||!Number.isFinite(ts)||ts<=0||ts>now+5*60000||!isRelevantHeadline(title,tickers,symbol)||typeof item.link!=="string"||item.link.length>2048)continue
  let link:string
  try {const url=new URL(item.link);if(!["https:","http:"].includes(url.protocol)||url.username||url.password)continue;url.hash="";link=url.href}catch{continue}
  const titleKey=title.toLocaleLowerCase("en-US")
  if(seen.has(link)||titles.has(titleKey))continue
  seen.add(link);titles.add(titleKey)
  out.push({uuid:safeText(item.uuid,100)||link,title,publisher,link,publishedAt:ts,relatedTickers:tickers})
 }
 return out.sort((a,b)=>b.publishedAt-a.publishedAt).slice(0,Math.max(1,Math.min(20,count)))
}
export function headlineTopic(title:string):NewsTopic{
 const text=title.toLowerCase()
 if(/\b(earnings|quarterly results|revenue|profit|eps|guidance|financial results)\b/.test(text))return "Earnings"
 if(/\b(dividend|buyback|stock split|share split|rights issue|bonus shares)\b/.test(text))return "Corporate actions"
 if(/\b(acquisition|merger|partnership|deal|joint venture|takeover)\b/.test(text))return "Deals & partnerships"
 if(/\b(regulator|regulatory|lawsuit|antitrust|fine|probe|investigation|court)\b/.test(text))return "Regulation & legal"
 if(/\b(launch|product|factory|chip|production|expansion|recall)\b/.test(text))return "Product & operations"
 return "Other"
}

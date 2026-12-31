/** Bounded research universe; these are selected instruments, not complete exchanges. */
export const UNIVERSES = {
  IN: [["RELIANCE.NS","Energy"],["TCS.NS","Technology"],["INFY.NS","Technology"],["HDFCBANK.NS","Financials"],["ICICIBANK.NS","Financials"],["SUNPHARMA.NS","Healthcare"],["MARUTI.NS","Consumer discretionary"],["HINDUNILVR.NS","Consumer staples"],["LT.NS","Industrials"],["BHARTIARTL.NS","Communications"]],
  US: [["AAPL","Technology"],["MSFT","Technology"],["NVDA","Technology"],["JPM","Financials"],["XOM","Energy"],["JNJ","Healthcare"],["AMZN","Consumer discretionary"],["WMT","Consumer staples"],["CAT","Industrials"],["GOOGL","Communications"]],
} as const
export type Region = keyof typeof UNIVERSES
export type ResearchRow = {symbol:string;name:string;sector:string;currency:string;price:number;changePercent:number;marketCap?:number;volume?:number;pe?:number;rsi:number|null;earningsAt?:number;dividendAt?:number;updatedAt:number}
export type Filters = {minCap:number;minVolume:number;maxPE:number;minRSI:number;maxRSI:number;sector:string}
export function screen(rows:ResearchRow[], f:Filters) {
 return rows.filter(r=>(!f.sector||r.sector===f.sector)&&(!f.minCap||(r.marketCap??-1)>=f.minCap*1e9)&&(!f.minVolume||(r.volume??-1)>=f.minVolume)&&(!f.maxPE||(r.pe!=null&&r.pe>0&&r.pe<=f.maxPE))&&((f.minRSI===0&&f.maxRSI===100)||(r.rsi!=null&&r.rsi>=f.minRSI&&r.rsi<=f.maxRSI)))
}
export function heatmap(rows:ResearchRow[]) {
 const groups=new Map<string,ResearchRow[]>()
 for(const r of rows) if(Number.isFinite(r.changePercent))groups.set(r.sector,[...(groups.get(r.sector)??[]),r])
 return [...groups].map(([sector,stocks])=>({sector,stocks,change:stocks.reduce((a,r)=>a+r.changePercent,0)/stocks.length})).sort((a,b)=>b.change-a.change)
}
export function events(rows:ResearchRow[], now=Date.now()){
 return rows.flatMap(r=>[{symbol:r.symbol,name:r.name,type:"Earnings",at:r.earningsAt},{symbol:r.symbol,name:r.name,type:"Dividend date",at:r.dividendAt}]).filter((e): e is {symbol:string;name:string;type:string;at:number}=>typeof e.at==="number"&&Number.isFinite(e.at)&&e.at>=now).sort((a,b)=>a.at-b.at)
}
export type Leg={kind:"CE"|"PE";side:1|-1;strike:number;premium:number;quantity:number}
export function validLeg(l:Leg){return (l.kind==="CE"||l.kind==="PE")&&(l.side===1||l.side===-1)&&Number.isFinite(l.strike)&&l.strike>0&&l.strike<=1e9&&Number.isFinite(l.premium)&&l.premium>=0&&l.premium<=1e9&&Number.isInteger(l.quantity)&&l.quantity>0&&l.quantity<=10000}
export function payoff(legs:Leg[], spot:number){return legs.reduce((n,l)=>n+l.side*l.quantity*((l.kind==="CE"?Math.max(0,spot-l.strike):Math.max(0,l.strike-spot))-l.premium),0)}
export function strategy(legs:Leg[], spot:number){
 if(!legs.length||legs.length>6||!legs.every(validLeg)||!Number.isFinite(spot)||spot<=0) return null
 const points=[0,...new Set(legs.map(l=>l.strike).sort((a,b)=>a-b))], values=points.map(p=>payoff(legs,p)), slope=legs.reduce((a,l)=>a+(l.kind==="CE"?l.side*l.quantity:0),0)
 const breakevens:number[]=[]
 for(let i=1;i<points.length;i++){
  if(values[i-1]===0)breakevens.push(points[i-1])
  if(values[i-1]*values[i]<0)breakevens.push(points[i-1]-values[i-1]*(points[i]-points[i-1])/(values[i]-values[i-1]))
 }
 const last=points.length-1
 if(values[last]===0)breakevens.push(points[last])
 if(slope!==0){const root=points[last]-values[last]/slope;if(root>points[last])breakevens.push(root)}
 const hi=Math.max(spot*1.4,points[last]*1.2,...breakevens.map(x=>x*1.1)), lo=Math.max(0,Math.min(spot*.6,points[1]*.8,...breakevens.map(x=>x*.9)))
 return {maxProfit:slope>0?Infinity:Math.max(...values),maxLoss:slope<0?Infinity:Math.max(0,-Math.min(...values)),netDebit:legs.reduce((a,l)=>a+l.side*l.premium*l.quantity,0),breakevens:[...new Set(breakevens)],curve:[...new Set([...Array.from({length:81},(_,i)=>lo+(hi-lo)*i/80),...points.filter(p=>p>=lo),...breakevens])].sort((a,b)=>a-b).map(x=>({x,y:payoff(legs,x)}))}
}
export function backtest(input:{t:number;o:number;c:number}[],fast:number,slow:number,feeBps:number){
 if(!Number.isInteger(fast)||!Number.isInteger(slow)||fast<2||slow<=fast||slow>200||feeBps<0||feeBps>200||!Number.isFinite(feeBps))return null
 const candles=[...new Map(input.filter(c=>Number.isFinite(c.t)&&Number.isFinite(c.c)&&c.c>0&&Number.isFinite(c.o)&&c.o>0).map(c=>[c.t,c])).values()].sort((a,b)=>a.t-b.t)
 if(candles.length<=slow)return null
 let cash=100,shares=0,peak=100,drawdown=0,trades=0
 const fee=feeBps/10000, closes=candles.map(c=>c.c), prefix=[0], curve:{x:number;y:number}[]=[]
 closes.forEach(c=>prefix.push(prefix[prefix.length-1]+c))
 const base=candles[slow].o
 for(let i=slow;i<candles.length;i++){
  // Signal uses only completed previous sessions; execution is next open.
  const bullish=(prefix[i]-prefix[i-fast])/fast>(prefix[i]-prefix[i-slow])/slow
  if(bullish&&!shares){shares=cash/(candles[i].o*(1+fee));cash=0;trades++}
  else if(!bullish&&shares){cash=shares*candles[i].o*(1-fee);shares=0;trades++}
  const equity=cash+shares*candles[i].c
  peak=Math.max(peak,equity);drawdown=Math.max(drawdown,(peak-equity)/peak*100);curve.push({x:candles[i].t,y:equity})
 }
 return {returnPct:curve.at(-1)!.y-100,buyHoldPct:candles.at(-1)!.c/base*100-100,drawdown,trades,curve}
}

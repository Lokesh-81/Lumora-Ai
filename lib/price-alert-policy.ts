/** Threshold observation must be for the same currency and a provider timestamp after alert creation. */
export function priceAlertHit(alert:{currency:string;target:string|number;direction:string;createdAt:Date},quote:{currency:string;price:number;marketTime?:number}|null|undefined,now=Date.now()):boolean{
 const target=Number(alert.target)
 return !!quote&&quote.currency===alert.currency&&Number.isFinite(target)&&target>0&&Number.isFinite(quote.price)&&quote.price>0&&quote.marketTime!=null&&Number.isFinite(quote.marketTime)&&now-quote.marketTime<3*864e5&&quote.marketTime<=now+60_000&&quote.marketTime>=alert.createdAt.getTime()&&(alert.direction==="above"?quote.price>=target:alert.direction==="below"&&quote.price<=target)
}

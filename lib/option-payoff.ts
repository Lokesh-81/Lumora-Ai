// Expiry-only hypothetical payoff. Not an order, prediction or broker quote.
export type PayoffInput = { strike:number; premium:number; right:"CE"|"PE"; side:"long"|"short"; units:number }
export function validPayoff(input:PayoffInput) {
  return [input.strike,input.premium,input.units].every(Number.isFinite) &&
    input.strike>0&&input.strike<=1e9&&input.premium>=0&&input.premium<=1e9&&
    Number.isSafeInteger(input.units)&&input.units>=1&&input.units<=1000000
}
export function payoffAtExpiry(input:PayoffInput,spot:number):number {
  if(!validPayoff(input)||!Number.isFinite(spot)||spot<0)throw new Error("Invalid payoff inputs")
  const intrinsic=Math.max(0,input.right==="CE"?spot-input.strike:input.strike-spot)
  return (intrinsic-input.premium)*input.units*(input.side==="long"?1:-1)
}
export function payoffLimits(input:PayoffInput) {
  if(!validPayoff(input))throw new Error("Invalid payoff inputs")
  const cost=input.premium*input.units
  const longMax=input.right==="CE"?Infinity:(input.strike-input.premium)*input.units
  const breakEven=input.right==="CE"?input.strike+input.premium:input.strike-input.premium
  return {premiumTotal:cost,breakEven:breakEven<0?null:breakEven,
    maxProfit:input.side==="long"?longMax:cost,maxLoss:input.side==="long"?cost:longMax}
}

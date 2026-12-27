import { createHmac, timingSafeEqual } from "node:crypto"

export function decodeBase32(raw:string):Buffer{
 const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567",value=raw.toUpperCase().replace(/[\s=-]/g,"")
 if(!/^[A-Z2-7]+$/.test(value))throw Error("Invalid TOTP secret")
 let bits=0,acc=0;const bytes:number[]=[]
 for(const c of value){acc=(acc<<5)|alphabet.indexOf(c);bits+=5;if(bits>=8){bits-=8;bytes.push((acc>>>bits)&255)}}
 return Buffer.from(bytes)
}
export function totpAt(secret:string,step:number){
 const key=decodeBase32(secret);if(key.length<20)throw Error("TOTP secret must contain at least 160 bits")
 const buf=Buffer.alloc(8);buf.writeBigUInt64BE(BigInt(step))
 const hash=createHmac("sha1",key).update(buf).digest();const offset=hash[hash.length-1]&15
 return String((hash.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,"0")
}
export function verifyTotp(secret:string,code:string,now=Date.now()):number|null{
 if(!/^\d{6}$/.test(code))return null
 const step=Math.floor(now/30000)
 try{for(const candidate of [step,step-1,step+1])if(timingSafeEqual(Buffer.from(totpAt(secret,candidate)),Buffer.from(code)))return candidate}catch{}
 return null
}
export function signAdminProof(sessionId:string,expires:number,key:string){
 return createHmac("sha256",key).update(`lumora-admin-v1:${sessionId}:${expires}`).digest("hex")
}
export function verifyAdminProof(proof:string|undefined,sessionId:string,key:string,now=Date.now()){
 if(!proof||key.length<32)return false
 const [expiry,signature,...extra]=proof.split(".");const expires=Number(expiry)
 if(extra.length||!Number.isSafeInteger(expires)||expires<=now||expires>now+15*60_000||!/^([a-f0-9]{64})$/.test(signature||""))return false
 return timingSafeEqual(Buffer.from(signature),Buffer.from(signAdminProof(sessionId,expires,key)))
}

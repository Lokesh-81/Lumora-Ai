import "server-only"
import { cookies } from "next/headers"
import { getSession } from "@/lib/session"
import { adminEmailAllowed } from "@/lib/security-policy"
import { verifyAdminProof } from "@/lib/admin-totp"
export const ADMIN_COOKIE="lumora-admin-stepup"
export async function adminIdentity(){
 const s=await getSession();if(!s?.user.emailVerified||!adminEmailAllowed(s.user.email,process.env.LUMORA_ADMIN_EMAILS))return null
 return s
}
export function getAdminTotpSecret(email:string){
 try{const secrets=JSON.parse(process.env.LUMORA_ADMIN_TOTP_SECRETS||"{}") as Record<string,unknown>;const secret=secrets[email.trim().toLowerCase()];return typeof secret==="string"?secret:null}catch{return null}
}
export async function verifiedAdmin(){
 const s=await adminIdentity();if(!s)return null
 const cookie=(await cookies()).get(ADMIN_COOKIE)?.value
 return verifyAdminProof(cookie,s.session.id,process.env.BETTER_AUTH_SECRET||"")?s:null
}

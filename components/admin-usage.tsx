import {redisConfigured,redisCommand} from "@/lib/redis"
import {limitInt} from "@/lib/security-policy"
export async function AdminUsage(){
 const max=limitInt(process.env.LUMORA_AI_GLOBAL_DAILY,250,50000)
 let used:number|null=null
 if(redisConfigured())try{const value=await redisCommand<string|null>(["GET","lumora:ai:global:"+new Date().toISOString().slice(0,10)]);used=Number(value??0)}catch{}
 const cards=[["AI requests today",used===null?"Unavailable":String(used),"Shared UTC budget"],["Daily platform budget",String(max),"Configured cap"],["Protection",redisConfigured()?"Configured":"Not configured","Distributed Redis limits"]]
 return <div className="grid gap-4 md:grid-cols-3">{cards.map(([label,value,note])=><div className="glass p-5" key={label}><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-bold mt-2">{value}</p><p className="text-xs text-muted-foreground mt-2">{note}</p></div>)}</div>
}

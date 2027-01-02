import "server-only"
import { NextResponse } from "next/server"
import { unstable_cache } from "next/cache"
import { SingleFlight } from "./single-flight"
const flights=new SingleFlight()
/** Only public, non-personalized payloads can use this helper. Errors always remain no-store. */
export function publicData<T>(data:T,seconds:number){
 return NextResponse.json(data,{headers:{"Cache-Control":`public, max-age=${Math.min(seconds,60)}, must-revalidate`,"Vercel-CDN-Cache-Control":`public, s-maxage=${seconds}, stale-while-revalidate=${seconds}`}})
}
export function noStoreError(error:string,status=400){return NextResponse.json({error},{status,headers:{"Cache-Control":"private, no-store"}})}
/** Stable keys + revalidation prevent repeated upstream computations, also across serverless instances. */
export function cachedPublic<T>(name:string,key:string,seconds:number,load:()=>Promise<T>){
 return flights.run(JSON.stringify([name,key,seconds]),()=>unstable_cache(load,["lumora-public-v3",name,key],{revalidate:seconds})())
}

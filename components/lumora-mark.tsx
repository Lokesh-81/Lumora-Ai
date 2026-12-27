"use client"
import Image from "next/image"

export function LumoraMark({className="h-8 w-8",showText=false}:{className?:string;showText?:boolean}){
  return <div className="lumora-brand">
    <span className={"lumora-brand-icon "+className}><Image src="/lumora-logo.png" alt="Lumora AI" width={256} height={256} className="lumora-brand-image" unoptimized/></span>
    {showText&&<span className="lumora-brand-text">Lumora <em>AI</em></span>}
  </div>
}

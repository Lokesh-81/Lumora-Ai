"use client"
import {useEffect,useState} from "react"
type InstallEvent=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>}
export function PwaInstall(){const [event,setEvent]=useState<InstallEvent|null>(null),[message,setMessage]=useState("")
 useEffect(()=>{if("serviceWorker"in navigator&&window.isSecureContext)navigator.serviceWorker.register("/lumora-sw.js").catch(()=>{});const handle=(e:Event)=>{e.preventDefault();setEvent(e as InstallEvent)};window.addEventListener("beforeinstallprompt",handle);return()=>window.removeEventListener("beforeinstallprompt",handle)},[])
 return <div><button className="rt-secondary" onClick={async()=>{if(!event){setMessage("Use your browser menu or iOS Share → Add to Home Screen.");return}try{await event.prompt();await event.userChoice;setEvent(null)}catch{setMessage("Use the browser's install option.")}}}>Install Lumora</button>{message&&<p role="status" className="rt-muted">{message}</p>}</div>}

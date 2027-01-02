"use client"

import Link from "next/link"
import { Fragment, useEffect, useRef, useState } from "react"
import { motion } from "motion/react"
import { StartFreeButton } from "@/components/start-free-button"
import { LumoraMark } from "@/components/lumora-mark"

type Vec = { x: number; y: number; set(x: number,y: number,z: number): void; applyMatrix4(matrix: unknown): Vec; project(camera: unknown): Vec }
type ThreeRuntime = {
  PerspectiveCamera: new (fov: number, aspect: number, near: number, far: number) => {
    aspect: number; fov: number; position: Vec; lookAt(x:number,y:number,z:number):void; updateProjectionMatrix():void; updateMatrixWorld():void
  }
  Object3D: new () => { position:Vec; rotation:{set(x:number,y:number,z:number,order:string):void}; matrixWorld:unknown; updateMatrixWorld():void }
  Vector3: new (x:number,y:number,z:number) => Vec
}
let threePromise: Promise<ThreeRuntime> | undefined
function getThree(): Promise<ThreeRuntime> {
  const win = window as Window & { THREE?: ThreeRuntime }
  if(win.THREE) return Promise.resolve(win.THREE)
  if(!threePromise) threePromise = new Promise<ThreeRuntime>((resolve,reject) => {
    const script=document.createElement("script")
    script.src="/lumora/three.min.js"; script.async=true
    script.onload=()=>win.THREE?resolve(win.THREE):reject(new Error("3D runtime unavailable"))
    script.onerror=()=>reject(new Error("3D runtime unavailable"))
    document.head.appendChild(script)
  }).catch(error=>{threePromise=undefined;throw error})
  return threePromise
}
const clamp=(x:number)=>Math.max(0,Math.min(1,x))
const ease=(x:number)=>x*x*(3-2*x)
function projectiveMatrix(points:{x:number;y:number}[],w:number,h:number) {
  const [p0,p1,p2,p3]=points
  const dx1=p1.x-p2.x,dx2=p3.x-p2.x,dy1=p1.y-p2.y,dy2=p3.y-p2.y
  const sx=p0.x-p1.x+p2.x-p3.x,sy=p0.y-p1.y+p2.y-p3.y,det=dx1*dy2-dx2*dy1
  let g=0,j=0
  if(Math.abs(det)>.00001){g=(sx*dy2-dx2*sy)/det;j=(dx1*sy-sx*dy1)/det}
  const a=p1.x-p0.x+g*p1.x,b=p3.x-p0.x+j*p3.x,d=p1.y-p0.y+g*p1.y,e=p3.y-p0.y+j*p3.y
  return "matrix3d("+[a/w,d/w,0,g/w,b/h,e/h,0,j/h,0,0,1,0,p0.x,p0.y,0,1].map(x=>Number(x.toFixed(8))).join(",")+")"
}
type Plane={ w:number;h:number;scale:number;x:number;y:number;z:number;rx:number;ry:number;rz:number;opacity?:number }
function studio(THREE:ThreeRuntime,host:HTMLElement) {
  const camera=new THREE.PerspectiveCamera(38,1,.1,100),object=new THREE.Object3D()
  let width=1,height=1,vw=1,vh=1
  function size(){
    const r=host.getBoundingClientRect();width=Math.max(r.width,1);height=Math.max(r.height,1)
    camera.aspect=width/height;camera.position.set(0,0,8);camera.lookAt(0,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld()
    vh=16*Math.tan(camera.fov*Math.PI/360);vw=vh*camera.aspect
  }
  function plane(node:HTMLElement,p:Plane){
    const worldW=Math.min(vw*.96,vh*.96*(p.w/p.h))*p.scale,worldH=worldW*p.h/p.w
    object.position.set(p.x*vw,p.y*vh,p.z);object.rotation.set(p.rx,p.ry,p.rz,"YXZ");object.updateMatrixWorld()
    const points=[[-worldW/2,worldH/2],[worldW/2,worldH/2],[worldW/2,-worldH/2],[-worldW/2,-worldH/2]].map(([x,y])=>{const v=new THREE.Vector3(x,y,0).applyMatrix4(object.matrixWorld).project(camera);return{x:(v.x+1)*width/2,y:(1-v.y)*height/2}})
    node.style.width=p.w+"px";node.style.height=p.h+"px";node.style.transform=projectiveMatrix(points,p.w,p.h);node.style.opacity=String(p.opacity??1)
  }
  size()
  return {size,plane,get width(){return width}}
}
const chapters=[
  {id:"markets",label:"Markets",title:"Find the instrument.",desc:"Search global or Indian equities, read charts and inspect technical indicators before researching.",href:"/markets",cta:"Open markets"},
  {id:"analysis",label:"AI analysis",title:"Understand the move.",desc:"Move from a chart to a structured research question. Examine fundamentals, context and risk in the AI workspace.",href:"/chat",cta:"Open AI research"},
  {id:"options",label:"Options AI",title:"Study the contract.",desc:"Explore strike ladders, expiries, open interest and volatility. Distinguish market quotes from theoretical estimates.",href:"/options-analysis/terminal",cta:"Explore options"},
]
function Screenshot({id}:{id:string}) {
  return <><img className="cin-shot cin-shot-light" src={`/lumora/${id}.webp`} width={1348} height={926} alt={`Illustrative ${id} workspace in ivory theme`} loading="lazy" decoding="async" draggable={false}/><img className="cin-shot cin-shot-dark" src={`/lumora/${id}-dark.webp`} width={1348} height={926} alt={`Illustrative ${id} workspace in dark theme`} loading="lazy" decoding="async" draggable={false}/></>
}
function PlaneScreen({id}:{id:string}) {
  return <><div className="cin-window"><span><i/><i/><i/></span><b>lumoraai.in / {id}</b><small>Interface preview</small></div><Screenshot id={id}/></>
}
function RevealHeading({children}:{children:string}) {
  const heading=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{
    const node=heading.current
    if(!node||!window.IntersectionObserver||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return
    const observer=new IntersectionObserver(([entry])=>{
      if(entry.isIntersecting){node.dataset.revealed="true";observer.disconnect()}
    },{threshold:.15})
    observer.observe(node)
    return()=>observer.disconnect()
  },[])
  return <h2 ref={heading} className="cin-heading">{children.split(" ").map((word,i)=><Fragment key={i}><span className="cin-word-mask"><span style={{animationDelay:i*45+"ms"}}>{word}</span></span>{" "}</Fragment>)}</h2>
}

export function CinematicHero() {
  const section=useRef<HTMLElement>(null),host=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const el=section.current,stage=host.current
    if(!el||!stage||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return
    let alive=true,cleanup=()=>{}
    void getThree().then(THREE=>{
      if(!alive)return
      const renderer=studio(THREE,stage),nodes=Array.from(stage.querySelectorAll<HTMLElement>("[data-plane]"))
      if(nodes.length!==3)return
      stage.dataset.renderer="three-css3d";let frame=0,px=0,py=0
      function paint(){
        frame=0;const p=ease(clamp(-el!.getBoundingClientRect().top/Math.max(1,el!.offsetHeight*.86)))
        el!.style.setProperty("--hero-scroll",String(p));renderer.size()
        if(el!.getBoundingClientRect().bottom<0)return
        renderer.plane(nodes[0],{w:1000,h:520,scale:renderer.width<620?.975:.93+p*.13,x:0,y:-.025+p*.10,z:p*.55,rx:.14*(1-p)-py*.08,ry:-.16*(1-p)+px*.11,rz:-.012*(1-p)})
        if(renderer.width>=620){
          renderer.plane(nodes[1],{w:260,h:166,scale:.26,x:-.305+p*.09,y:-.13+p*.19,z:.8,rx:.035,ry:.1+px*.05,rz:.025,opacity:1-p*.45})
          renderer.plane(nodes[2],{w:225,h:140,scale:.25,x:.325-p*.09,y:.09-p*.11,z:.95,rx:.08,ry:-.1+px*.05,rz:-.025,opacity:1-p*.45})
        }
      }
      const schedule=()=>{if(!frame)frame=requestAnimationFrame(paint)}
      const move=(e:PointerEvent)=>{const r=stage.getBoundingClientRect();px=clamp((e.clientX-r.left)/r.width)*2-1;py=clamp((e.clientY-r.top)/r.height)*2-1;schedule()}
      const leave=()=>{px=0;py=0;schedule()}
      const ro=new ResizeObserver(schedule);ro.observe(stage);window.addEventListener("scroll",schedule,{passive:true});stage.addEventListener("pointermove",move);stage.addEventListener("pointerleave",leave);paint()
      cleanup=()=>{cancelAnimationFrame(frame);ro.disconnect();window.removeEventListener("scroll",schedule);stage.removeEventListener("pointermove",move);stage.removeEventListener("pointerleave",leave)}
    }).catch(()=>{})
    return()=>{alive=false;cleanup()}
  },[])
  return <section ref={section} className="cin-hero">
    <div className="cin-grid" aria-hidden/>
    <div className="cin-copy">
      <p className="cin-eyebrow">AI-powered market intelligence</p>
      <h1><span className="cin-mask"><span>Research stocks.</span></span>{" "}<span className="cin-mask cin-focus"><span>Think with AI.</span></span></h1>
      <p className="cin-intro">Explore Indian and global markets, analyze charts and compare instruments.<br/>Get context for your own research in one workspace.</p>
      <div className="cin-actions"><StartFreeButton className="cin-btn cin-primary">Get started free</StartFreeButton><Link prefetch={false} className="cin-btn" href="/markets">Explore markets</Link></div>
    </div>
    <div ref={host} className="cin-hero-stage" aria-label="Three-dimensional illustrated product preview">
      <div className="cin-plane cin-hero-plane" data-plane><PlaneScreen id="markets"/></div>
      <div className="cin-plane cin-float cin-research" data-plane><span>AI RESEARCH</span><strong>Research a company</strong><p>Fundamentals · Momentum · Risks</p><div className="cin-mini-lines"/><small>Interface preview</small></div>
      <div className="cin-plane cin-float cin-quote" data-plane><span>MARKET DATA</span><strong>NIFTY 50</strong><p>Quotes, chart &amp; trends</p><svg viewBox="0 0 180 28" aria-hidden="true"><path d="M0 23 L15 19 23 21 38 13 47 17 61 10 74 14 82 8 98 11 111 5 125 8 136 2 151 9 166 4 180 7" fill="none" stroke="currentColor" strokeWidth="2"/></svg></div>
      <div className="cin-fade" aria-hidden/>
    </div>
    <div className="cin-hero-base"><span>Research &amp; education only</span><a href="#workspace">Explore the workspace <span aria-hidden>↓</span></a><span>Indian &amp; global markets</span></div>
  </section>
}

function ProductJourney(){
  const root=useRef<HTMLElement>(null),stage=useRef<HTMLDivElement>(null),sticky=useRef<HTMLDivElement>(null)
  const [chapter,setChapter]=useState(0); const chosen=chapters[chapter]
  useEffect(()=>{
    const r=root.current,s=stage.current,p=sticky.current;if(!r||!s||!p)return
    let alive=true,frame=0,renderer:ReturnType<typeof studio>|undefined
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const planes=Array.from(s.querySelectorAll<HTMLElement>("[data-tour]"))
    const paint=()=>{
      frame=0;let progress=clamp(-r.getBoundingClientRect().top/Math.max(1,r.offsetHeight-p.offsetHeight));let v=progress*2
      const n=Math.round(v);setChapter(x=>x===n?x:n);if(reduced)v=n
      s.dataset.chapter=String(n)
      if(renderer){renderer.size();planes.forEach((node,i)=>{const diff=i-v,dist=Math.min(1,Math.abs(diff));node.style.zIndex=String(10-Math.round(dist*8));renderer!.plane(node,{w:1100,h:780,scale:.94-dist*.18,x:diff*.26,y:-diff*.15,z:-dist*.86,rx:-.05+dist*.25,ry:diff*.48,rz:diff*.022,opacity:Math.max(0,1-dist*1.1)})})}
    }
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(paint)}
    const ro=new ResizeObserver(schedule);ro.observe(s);window.addEventListener("scroll",schedule,{passive:true});paint()
    if(!reduced)void getThree().then(t=>{if(alive){renderer=studio(t,s);s.dataset.renderer="three-css3d";schedule()}}).catch(()=>{})
    return()=>{alive=false;cancelAnimationFrame(frame);ro.disconnect();window.removeEventListener("scroll",schedule)}
  },[])
  function go(i:number){const r=root.current,p=sticky.current;if(!r||!p)return;const top=window.scrollY+r.getBoundingClientRect().top;window.scrollTo({top:top+Math.max(0,r.offsetHeight-p.offsetHeight)*(i/2),behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})}
  return <><section className="cin-journey-intro" id="workspace"><div><RevealHeading>Your markets, composed.</RevealHeading><p>Charts, AI explanations, fundamentals and options on one surface. Scroll to see how your research moves through Lumora.</p></div><span>Illustrative product screenshots</span></section>
    <section className="cin-journey" ref={root}><div className="cin-sticky" ref={sticky}>
      <div className="cin-journey-copy"><nav aria-label="Product tour">{chapters.map((c,i)=><button key={c.id} onClick={()=>go(i)} aria-current={i===chapter?"step":undefined}>{c.label}<i/></button>)}</nav>
        <motion.div key={chosen.id} initial={{opacity:1,y:12}} animate={{opacity:1,y:0}} transition={{duration:.4}}><p className="cin-eyebrow">{chosen.label}</p><h2 className="cin-heading">{chosen.title}</h2><p>{chosen.desc}</p><Link prefetch={false} className="cin-btn cin-primary" href={chosen.href}>{chosen.cta}</Link></motion.div>
        <small>Scroll to move through the workspace.</small>
      </div>
      <div className="cin-journey-stage" ref={stage} data-chapter={chapter}>{chapters.map((c,i)=><div className="cin-plane cin-tour-plane" key={c.id} data-tour={i} aria-hidden={i!==chapter}><PlaneScreen id={c.id}/></div>)}</div>
    </div></section></>
}

const workflow=[
  {title:"Search any market",desc:"Choose a ticker or company name. Browse quotes and the instrument directory.",href:"/markets",cta:"Try Markets"},
  {title:"Review the data",desc:"Inspect price movement, trend, fundamentals and relevant news.",href:"/markets",cta:"Try Markets"},
  {title:"Understand the story",desc:"Use contextual AI research to investigate the data, compare assumptions and identify risks.",href:"/chat",cta:"Try AI Research"}
]
const platforms=[
  ["Multi-exchange data","Search instruments across supported exchanges.","/markets"],
  ["AI-powered analysis","Research company fundamentals, technicals and context.","/ai-stock-analysis"],
  ["Options intelligence","Explore strikes, premiums, expiry and open interest.","/options-analysis/terminal"],
  ["Portfolio oversight","Track holdings, compare positions and watchlists.","/portfolio"],
  ["Indian equities","Explore NSE, BSE and Indian market coverage.","/indian-stock-market-ai"],
  ["Trade planning","Evaluate hypothetical capital and risk/reward scenarios.","/trade-planner"]
]
const exchanges=[["NYSE","USA"],["NASDAQ","USA"],["NSE","India"],["BSE","India"],["LSE","UK"],["TSE","Japan"],["HKEX","Hong Kong"],["ASX","Australia"],["SSE","China"],["TSX","Canada"],["Euronext","EU"],["FSE","Germany"]]
export function CinematicHome(){
  // A document navigation to /#how can occur before the landing page has settled.
  // Resolve the initial fragment again after fonts/layout are ready.
  useEffect(()=>{
    const hash=window.location.hash
    if(hash!=="#how"&&hash!=="#workspace")return
    let active=true
    let timer:ReturnType<typeof setTimeout>|undefined
    const cancel=()=>{active=false;if(timer)clearTimeout(timer)}
    window.addEventListener("wheel",cancel,{once:true,passive:true})
    window.addEventListener("touchstart",cancel,{once:true,passive:true})
    window.addEventListener("keydown",cancel,{once:true})
    document.fonts.ready.then(()=>{
      if(!active)return
      timer=setTimeout(()=>{
        if(active&&window.location.hash===hash){const node=document.getElementById(hash.slice(1));if(node)window.scrollTo({top:window.scrollY+node.getBoundingClientRect().top-108,behavior:"instant"})}
      },1200)
    })
    return()=>{cancel();window.removeEventListener("wheel",cancel);window.removeEventListener("touchstart",cancel);window.removeEventListener("keydown",cancel)}
  },[])
  return <div className="cin-home"><ProductJourney/>
    <section className="cin-split" id="how"><div className="cin-section-intro"><RevealHeading>From ticker to insight.</RevealHeading><p>Three steps to clarity. No terminal experience needed.</p></div><div className="cin-rows">{workflow.map((w,i)=><motion.article key={w.title} className="cin-step" initial={{opacity:1,y:12}} whileInView={{opacity:1,y:0}} viewport={{amount:.3}} transition={{duration:.55}}><span>0{i+1}</span><div><h3>{w.title}</h3><p>{w.desc}</p><Link prefetch={false} href={w.href}>{w.cta} ↗</Link></div></motion.article>)}</div></section>
    <section className="cin-split cin-alt" id="offerings"><div className="cin-section-intro"><RevealHeading>Built for the modern desk.</RevealHeading><p>Choose what you need to investigate, then open the appropriate part of the Lumora platform.</p></div><div className="cin-rows">{platforms.map(([name,desc,href])=><Link prefetch={false} href={href} key={href} className="cin-platform"><div><h3>{name}</h3><p>{desc}</p></div><span className="cin-btn">Open ↗</span></Link>)}</div></section>
    <section className="cin-split" id="reach"><div className="cin-section-intro"><RevealHeading>Global coverage.</RevealHeading><p>Explore supported markets from the United States, India and other exchanges.</p></div><div className="cin-exchanges">{exchanges.map(([name,country])=><div key={name}><strong>{name}</strong><small>{country}</small></div>)}</div></section>
    <section className="cin-split cin-alt"><div><RevealHeading>Research first. Verify the data.</RevealHeading></div><div><p>Market prices can be delayed. AI research may contain errors, and options data may be modelled. Lumora does not execute trades or guarantee returns.</p><Link prefetch={false} href="/faq" className="cin-btn">Read the FAQ</Link></div></section>
    <section className="cin-cta"><div><RevealHeading>Free while we build in the open.</RevealHeading><p>Explore the research tools and market terminal.</p></div><StartFreeButton className="cin-btn cin-primary">Get started free</StartFreeButton></section>
  </div>
}
const terminalLinks=[["Markets Terminal","/markets"],["AI Stock Analysis","/ai-stock-analysis"],["AI Stock Analyzer","/ai-stock-analyzer"],["AI Stock Research","/ai-stock-research"],["Options Terminal","/options-analysis/terminal"],["Options Guide","/options-analysis"],["Indian Equities","/indian-stock-market-ai"],["NIFTY 50 AI Analysis","/nifty-50-ai-analysis"]]
export function CinematicFooter(){
  const stage=useRef<HTMLDivElement>(null),word=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const s=stage.current,w=word.current;if(!s||!w)return
    let active=true
    const fit=()=>{if(!active||s.clientWidth<2)return;w.style.fontSize="100px";if(w.offsetWidth)w.style.fontSize=(100*s.clientWidth/w.offsetWidth*.985)+"px"}
    const reveal=()=>{const r=s.getBoundingClientRect(),reduce=window.matchMedia("(prefers-reduced-motion: reduce)").matches;const p=reduce?1:clamp((innerHeight-r.top)/Math.max(1,r.height*.9));Array.from(w.children).forEach((n,i)=>{const q=ease(clamp((p-i*.032)/.74));(n as HTMLElement).style.setProperty("--letter-p",String(q));(n as HTMLElement).style.setProperty("--fill-p",q*100+"%")})}
    const ro=new ResizeObserver(()=>{fit();reveal()});ro.observe(s);fit();document.fonts.ready.then(()=>{fit();reveal()});window.addEventListener("scroll",reveal,{passive:true});reveal()
    return()=>{active=false;ro.disconnect();window.removeEventListener("scroll",reveal)}
  },[])
  return <footer className="cin-footer"><div className="cin-footer-top">
    <div><LumoraMark showText/><h2>Ready to see clearly?</h2><p>Global market research, quantitative insights and AI explanations.</p><Link prefetch={false} href="/markets" className="cin-btn">Open workspace</Link><a className="cin-contact" href="mailto:lumora.verify@gmail.com">lumora.verify@gmail.com</a></div>
    <div><h3>Terminal &amp; research</h3>{terminalLinks.map(([name,href])=><Link prefetch={false} href={href} key={href}>{name}</Link>)}</div>
    <div><h3>Knowledge &amp; support</h3><a href="/#how">How to use</a><Link prefetch={false} href="/about">About &amp; Methodology</Link><Link prefetch={false} href="/faq">FAQ</Link><Link prefetch={false} href="/privacy">Privacy</Link><Link prefetch={false} href="/terms">Terms</Link></div>
    <div><h3>Compliance &amp; risk</h3><p>For research and education only. Lumora is not a registered investment advisor. Market data can be delayed; trading involves risk of loss.</p></div>
  </div><div className="cin-footer-meta"><span>© {new Date().getFullYear()} Lumora AI</span><button onClick={()=>window.scrollTo({top:0,behavior:"smooth"})}>Back to top ↑</button></div>
  <div ref={stage} className="cin-signature-stage"><div ref={word} className="cin-signature" aria-label="LUMORA-AI">{"LUMORA-AI".split("").map((char,i)=><span key={i} aria-hidden="true" onPointerEnter={e=>e.currentTarget.style.setProperty("--lift","-11px")} onPointerLeave={e=>e.currentTarget.style.setProperty("--lift","0px")}>{char}</span>)}</div></div></footer>
}

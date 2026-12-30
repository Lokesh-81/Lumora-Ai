import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import postcss from "postcss"

const css = readFileSync("app/cinematic.css","utf8")
const rules = postcss.parse(css)
function luminance(hex:string){
 assert.match(hex,/^#[0-9a-f]{6}$/i)
 const channels=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4)
 return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722
}
function contrast(a:string,b:string){const x=luminance(a), y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}

for(const selector of [":root,.light-root",".dark,.dark-root"]){
 test(selector+" readable theme text and footer",()=>{
  const colors:Record<string,string>={}
  rules.walkRules(selector, rule=>{rule.walkDecls(d=>{colors[d.prop]=d.value})})
  for(const surface of ["--bg","--bg-alt","--bg-elevated","--surface","--surface-alt","--panel","--panel-2","--cin-tint"]){
   for(const text of ["--text-primary","--text-secondary","--text-tertiary","--text-muted","--pos","--neg","--info"]){
    assert.ok(contrast(colors[text],colors[surface])>=4.5, text+" on "+surface)
   }
  }
  for(const [fg,bg] of [["--text-inverse","--gold"],["--cin-footer-fg","--cin-footer-bg"],["--cin-footer-muted","--cin-footer-bg"]]){
   assert.ok(contrast(colors[fg],colors[bg])>=4.5,fg+" on "+bg)
  }
 })
}
test("manual dark theme is used by Tailwind variants",()=>{
 assert.match(readFileSync("app/globals.css","utf8"), /@custom-variant dark \(&:where\(\.dark, \.dark \*\)\)/)
})
test("email palette remains high contrast on both surfaces",()=>{
 const email=readFileSync("lib/email.ts","utf8")
 assert.match(email,/color:#171916;background-color:#FAF8F2;-webkit-text-fill-color:#171916/)
 for(const [fg,bg] of [["#171916","#FAF8F2"],["#373831","#FAF8F2"],["#505149","#EFEDE6"],["#FFFDF8","#171916"],["#D4D2C8","#171916"]]){
  assert.ok(contrast(fg,bg)>=4.5)
 }
})

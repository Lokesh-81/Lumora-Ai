/** Plain-text, paginated PDF with no third-party service and no user data sent remotely. */
export function makeResearchPdf(lines:string[]):Uint8Array {
 const safe=(s:string)=>s.normalize("NFKD").replace(/[^\x20-\x7e]/g," ").replace(/([\\()])/g,"\\$1")
 const wrapped=lines.flatMap(line=>{const out:string[]=[];let current="";for(const word of line.split(/\s+/)){if(current.length+word.length>91&&current){out.push(current);current=""}current+=(current?" ":"")+word}out.push(current);return out})
 const pages=Array.from({length:Math.max(1,Math.ceil(wrapped.length/47))},(_,i)=>wrapped.slice(i*47,(i+1)*47))
 const objs:string[]=["<< /Type /Catalog /Pages 2 0 R >>",`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>`${4+i*2} 0 R`).join(" ")}] >>`,"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
 pages.forEach((p,i)=>{const stream="BT /F1 10 Tf 45 795 Td 15 TL\n"+p.map((l,j)=>(j?"T* ":"")+"("+safe(l)+") Tj").join("\n")+"\nET";objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5+i*2} 0 R >>`,`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)})
 let pdf="%PDF-1.4\n", offsets=[0]
 objs.forEach((o,i)=>{offsets.push(pdf.length);pdf+=`${i+1} 0 obj\n${o}\nendobj\n`})
 const xref=pdf.length;pdf+=`xref\n0 ${offsets.length}\n0000000000 65535 f \n`+offsets.slice(1).map(o=>String(o).padStart(10,"0")+" 00000 n \n").join("")+`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
 return new TextEncoder().encode(pdf)
}

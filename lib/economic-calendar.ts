// BLS official iCalendar dates. Preserve the source's published wall-clock time and zone.
export type EconomicEvent={title:string;date:string;time?:string;zone?:string}
export function parseEconomicCalendar(ics:string,fromDate:string,limit=50):EconomicEvent[]{
 if(!/BEGIN:VCALENDAR\b/.test(ics))return []
 const output:EconomicEvent[]=[]
 const unfolded=ics.replace(/\r?\n[ \t]/g,"")
 for(const raw of unfolded.split("BEGIN:VEVENT").slice(1)){
  const block=raw.split("END:VEVENT")[0]
  const date=block.match(/^DTSTART(?:;([^:\r\n]*))?:(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(?:\d{2})?(Z)?)?\r?$/m)
  const headline=block.match(/^SUMMARY(?:;[^:\r\n]*)?:(.+)\r?$/m)?.[1]?.trim()
  if(!date||!headline)continue
  const dateStr=date[2]+"-"+date[3]+"-"+date[4];if(dateStr<fromDate)continue
  const dt=new Date(dateStr+"T00:00:00Z");if(!Number.isFinite(dt.getTime())||dt.toISOString().slice(0,10)!==dateStr)continue
  const title=headline.replace(/\\[nN]/g," ").replace(/\\([,;\\])/g,"$1").slice(0,240)
  const time=date[5]&&date[6]?date[5]+":"+date[6]:undefined
  const zone=date[7]?"UTC":date[1]?.match(/TZID=([^;]+)/i)?.[1]??(time?"US Eastern (source local time)":undefined)
  output.push({title,date:dateStr,time,zone})
 }
 return [...new Map(output.map(e=>[JSON.stringify(e),e])).values()].sort((a,b)=>(a.date+(a.time??"")).localeCompare(b.date+(b.time??""))).slice(0,limit)
}

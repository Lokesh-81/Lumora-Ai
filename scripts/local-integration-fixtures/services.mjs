import {PGlite} from '@electric-sql/pglite'
import {PGLiteSocketServer} from '@electric-sql/pglite-socket'
import {SMTPServer} from 'smtp-server'
import Redis from 'ioredis-mock'
import fs from 'node:fs'
import https from 'node:https'
import http from 'node:http'
const repo=process.env.LUMORA_REPO_ROOT || new URL('../../',import.meta.url).pathname
const db=await PGlite.create()
const files=fs.readdirSync(repo+'/drizzle').filter(x=>x.endsWith('.sql')).sort()
for(const file of files.filter(x=>!x.startsWith('0006'))){await db.exec(fs.readFileSync(repo+'/drizzle/'+file,'utf8'));console.log('Migration',file,'PASS')}
console.log('Chat repair tables', (await db.query("select count(*)::int as n from information_schema.tables where table_name in ('chat_message','chat_conversation')")).rows[0].n)
const pgServer=new PGLiteSocketServer({db,port:55432,host:'127.0.0.1',maxConnections:12})
await pgServer.start()
const tls={key:fs.readFileSync('local-key.pem'),cert:fs.readFileSync('local-cert.pem')}
const mailbox=[]
let failSmtp=false
const smtp=new SMTPServer({...tls,secure:true,authOptional:false,onAuth(auth,session,callback){if(auth.username==='local@lumora.test'&&auth.password==='local-only-test-password')callback(null,{user:auth.username});else callback(Error('Denied'))},onData(stream,session,cb){let body='';stream.on('data',x=>body+=x.toString());stream.on('end',()=>{if(failSmtp){const err=Error("Fixture SMTP unavailable");err.responseCode=451;cb(err);return}mailbox.push({to:session.envelope.rcptTo.map(x=>x.address),body});cb(null,'Captured locally')})}})
await new Promise(res=>smtp.listen(5465,'127.0.0.1',res))
const redis=new Redis()
let shouldFail=false
const rserver=https.createServer(tls,async(req,res)=>{res.setHeader('Content-Type','application/json');try{
 if(shouldFail){res.statusCode=503;res.end('{"error":"simulated outage"}');return}
 if(req.headers.authorization!=='Bearer local-only-redis-token'){res.statusCode=401;res.end('{}');return}
 let body='';for await(const x of req)body+=x
 const [cmd,...args]=JSON.parse(body)
 const result=await redis[String(cmd).toLowerCase()](...args.map(String))
 res.end(JSON.stringify({result:result??null}))
 }catch(e){res.statusCode=500;res.end(JSON.stringify({error:String(e.message)}))}
})
await new Promise(res=>rserver.listen(55443,'127.0.0.1',res))
let aiCalls=0
const control=http.createServer(async(req,res)=>{res.setHeader('Content-Type','application/json')
 if(req.url==='/mailbox'){res.end(JSON.stringify(mailbox));return}
 if(req.url==='/stats'){res.end(JSON.stringify({aiCalls,emails:mailbox.length}));return}
 if(req.url==='/redis-down'){shouldFail=true;res.end('{}');return}
 if(req.url==='/smtp-down'){failSmtp=true;res.end('{}');return}
 if(req.url==='/smtp-up'){failSmtp=false;res.end('{}');return}
 if(req.url==='/redis-up'){shouldFail=false;res.end('{}');return}
 if(req.url==='/redis-reset'){await redis.flushall();res.end('{}');return}
 if(req.url==='/ai'){aiCalls++;res.setHeader('Content-Type','text/event-stream');res.end('data: '+JSON.stringify({choices:[{delta:{content:'Local fixture response. Educational purposes only.'}}]})+'\n\ndata: [DONE]\n\n');return}
 res.statusCode=404;res.end('{}')
})
await new Promise(res=>control.listen(55444,'127.0.0.1',res))
console.log('LOCAL_SERVICES_READY')

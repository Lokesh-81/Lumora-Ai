// Run privately on the owner's computer. Do not paste the output into a chat, issue or commit.
import {randomBytes} from 'node:crypto'
const email=process.argv[2]?.trim().toLowerCase()
if(!email||!/^\S+@\S+\.\S+$/.test(email)){console.error('Usage: node scripts/enroll-admin.mjs owner@example.com');process.exit(1)}
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
let acc=0,bits=0,secret=''
for(const b of randomBytes(20)){acc=(acc<<8)|b;bits+=8;while(bits>=5){bits-=5;secret+=alphabet[(acc>>>bits)&31]}}
console.log('Store securely in your password manager and authenticator app, never in source control.')
console.log('Issuer: Lumora AI\nAccount: '+email+'\nType: time-based, SHA1, 6 digits, 30 seconds')
console.log('LUMORA_ADMIN_EMAILS='+email)
console.log('LUMORA_ADMIN_TOTP_SECRETS='+JSON.stringify({[email]:secret}))
console.log('Authenticator manual setup key: '+secret)

// Network-first navigation only. Never store authenticated pages, quotes or API responses.
const OFFLINE_CACHE="lumora-offline-v1";
self.addEventListener("install",event=>event.waitUntil(caches.open(OFFLINE_CACHE).then(cache=>cache.add("/offline.html")).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("lumora-offline-")&&k!==OFFLINE_CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{if(event.request.mode!=="navigate"||event.request.method!=="GET"||new URL(event.request.url).origin!==self.location.origin)return;event.respondWith(fetch(event.request).catch(()=>caches.match("/offline.html").then(r=>r||Response.error())))});

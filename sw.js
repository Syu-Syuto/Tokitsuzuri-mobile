const cacheName='tokitsuzuri-mobile-v2b'
const files=['./','./index.html','./ui.css?v=02b','./app.js?v=02b','./interface.js?v=02b','./io.js?v=02b','./mux.js','./manifest.webmanifest?v=02b','./mark.svg?v=02b','./LICENSE.txt']
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(files))))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('tokitsuzuri-mobile-')&&k!==cacheName).map(k=>caches.delete(k))))))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!files.some(f=>new URL(f,self.registration.scope).href===e.request.url))return
 e.respondWith(fetch(e.request).then(r=>{if(!r.ok)throw Error();return r}).catch(()=>caches.open(cacheName).then(c=>c.match(e.request))))
})

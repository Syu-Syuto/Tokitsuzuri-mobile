const cacheName='tokitsuzuri-mobile-v3a'
const files=['./','./index.html','./ui.css?v=03a','./app.js?v=03a','./interface.js?v=03a','./io.js?v=03a','./mux.js','./lesson.js?v=03a','./manifest.webmanifest?v=03a','./mark.svg?v=03a','./LICENSE.txt']
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(files))))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('tokitsuzuri-mobile-')&&k!==cacheName).map(k=>caches.delete(k))))))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!files.some(f=>new URL(f,self.registration.scope).href===e.request.url))return
 e.respondWith(fetch(e.request).then(r=>{if(!r.ok)throw Error();return r}).catch(()=>caches.open(cacheName).then(c=>c.match(e.request))))
})

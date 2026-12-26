const cacheName='tokitsuzuri-mobile-v4b'
const files=['./','./index.html','./ui.css?v=04a','./app.js?v=04a','./mix.js?v=04a','./pose.js?v=04a','./interface.js?v=04a','./io.js?v=04a','./mux.js','./lesson.js?v=04a','./manifest.webmanifest?v=04a','./mark.svg?v=04a','./LICENSE.txt']
async function prepareOffline(){
 const cache=await caches.open(cacheName)
 // A Pages deployment can briefly serve the previous HTML at the unversioned URL.
 const page=await fetch('./index.html?v=04a',{cache:'reload'})
 if(!page.ok||!(await page.clone().text()).includes('pose.js?v=04a'))throw Error('Update not ready')
 await cache.addAll(files.slice(2).map(path=>new Request(path,{cache:'reload'})))
 await cache.put('./',page.clone())
 await cache.put('./index.html',page)
}
self.addEventListener('install',e=>e.waitUntil(prepareOffline()))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('tokitsuzuri-mobile-')&&k!==cacheName).map(k=>caches.delete(k))))))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!files.some(f=>new URL(f,self.registration.scope).href===e.request.url))return
 e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r}).catch(()=>caches.open(cacheName).then(c=>c.match(e.request))))
})

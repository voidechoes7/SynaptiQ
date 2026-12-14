const version='synaptiq-shell-020'
const files=['./','index.html','app.js','ui.css','core.js','bank.js','app.webmanifest','mark.svg','icon192.png','icon512.png']
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files)))
self.onactivate=e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('synaptiq-shell-')&&k!==version)await caches.delete(k)
 await clients.claim()
})())
self.onfetch=e=>{
 if(e.request.method==='GET')e.respondWith(caches.open(version).then(async c=>(await c.match(e.request))||fetch(e.request)))
}

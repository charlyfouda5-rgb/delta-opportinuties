/* Service worker minimal : coque hors ligne. Jamais de cache pour /api. */
const V="do-v17",SHELL=["./","index.html","prod.js","ext.js","ext2.js","ext3.js","ext4.js","ext5.js","ext6.js","ext7.js","manifest.webmanifest","assets/logo-opportunities.png","assets/logo-72.png","assets/favicon-32.png"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!=V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!="GET"||u.origin!=location.origin||u.pathname.indexOf("/api")==0)return;
 e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match("index.html"))))});

self.addEventListener("push",e=>{let d={};try{d=e.data.json()}catch(_){}e.waitUntil(self.clients.matchAll({type:"window"}).then(l=>l.forEach(c=>c.postMessage({ring:1}))));e.waitUntil(self.registration.showNotification(d.title||"DELTA OPPORTUNITIES",{body:d.body||"",icon:"assets/icon-192.png",badge:"assets/favicon-32.png",data:{url:d.url||"./"}}))});
self.addEventListener("notificationclick",e=>{e.notification.close();e.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(l=>{for(const c of l){if("focus" in c)return c.focus()}return clients.openWindow((e.notification.data&&e.notification.data.url)||"./")}))});

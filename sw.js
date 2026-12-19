const C='compass-horizon-v15',A=['./','./index.html','./styles.css','./i18n.js','./config.js','./app.js','./sync.js','./manifest.webmanifest','./favicon.ico','./brand-emblem.png','./brand-text.png','./apple-touch-icon.png','./icon-192.png','./icon-512.png','./icon-maskable-192.png','./icon-maskable-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(A))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x))))));
// Seuls les fichiers de l'appli (même origine) passent par le cache : les appels au serveur de synchronisation vont toujours sur le réseau.
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(caches.match(e.request).then(x=>x||fetch(e.request).then(r=>{let cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match('./index.html'))))});

const VERSION=23;
const CACHE='alumedidas-v'+VERSION;
const ASSETS=['./','./index.html','./styles.css','./core.js','./pdf.js','./app.js','./install.js','./updates.js','./supabase.js','./jspdf.umd.min.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>{
 e.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(ASSETS.map(path=>new Request(path,{cache:'reload'})));
  try{await cache.add(new Request('./config.js',{cache:'reload'}))}catch{}
  // La versión nueva espera la confirmación del usuario.
 })());
});
self.addEventListener('message',e=>{
 if(e.data?.type==='ALU_VERSION')e.ports[0]?.postMessage({version:VERSION});
 if(e.data?.type==='ALU_ACTIVATE_UPDATE')e.waitUntil(self.skipWaiting());
});
self.addEventListener('activate',e=>{
 e.waitUntil((async()=>{
  await self.clients.claim();
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith('alumedidas-')&&k!==CACHE).map(k=>caches.delete(k)));
 })());
});
self.addEventListener('fetch',e=>{
 const req=e.request,u=new URL(req.url),scope=new URL(self.registration.scope);
 if(req.method!=='GET'||u.origin!==scope.origin||!u.href.startsWith(scope.href))return;
 const relative=u.pathname.slice(scope.pathname.length);
 if(relative==='version.json'){
  e.respondWith(fetch(req,{cache:'no-store'}));return;
 }
 if(relative==='config.js'){
  e.respondWith(fetch(req).catch(()=>caches.open(CACHE).then(c=>c.match('./config.js'))).then(r=>r||Response.error()));return;
 }
 if(req.mode==='navigate'&&(relative===''||relative==='index.html')){
  e.respondWith(caches.open(CACHE).then(c=>c.match('./index.html')).then(r=>r||fetch(req)));return;
 }
 if(!ASSETS.includes('./'+relative))return;
 e.respondWith(caches.open(CACHE).then(c=>c.match('./'+relative)).then(r=>r||fetch(req)));
});

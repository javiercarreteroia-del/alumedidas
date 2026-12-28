(function(){
 'use strict';
 const CURRENT=23;
 const el=id=>document.getElementById(id);
 if(!('serviceWorker' in navigator)||!window.isSecureContext){el('check-updates').hidden=true;return;}
 let registration=null,dismissed=0,offered=null,requested=false,checking=false,reloadOnly=false;
 let reloadTimer;
 const status=t=>{el('update-status').textContent=t};
 function workerVersion(worker){
  if(!worker)return Promise.resolve(0);
  return new Promise(resolve=>{
   const channel=new MessageChannel();
   const timer=setTimeout(()=>{channel.port1.close();resolve(0)},1500);
   channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(Number(e.data?.version)||0)};
   try{worker.postMessage({type:'ALU_VERSION'},[channel.port2])}
   catch{clearTimeout(timer);channel.port1.close();resolve(0)}
  });
 }
 function offer(version,worker,force=false){
  if(!version||(!force&&dismissed===version))return;
  if(!el('update-dialog').open&&document.querySelector('dialog[open]'))return;
  offered=worker;reloadOnly=!worker;
  el('update-description').textContent='Está disponible AluMedidas '+version+'.0.';
  status('');
  el('update-now').disabled=false;
  el('update-now').textContent='Actualizar ahora';
  if(!el('update-dialog').open)el('update-dialog').showModal();
  el('update-dialog').dataset.version=String(version);
 }
 async function inspect(force=false){
  if(!registration)return false;
  const waiting=registration.waiting;
  if(waiting){
   const version=await workerVersion(waiting);
   if(version){offer(version,waiting,force);return true}
  }
  const activeVersion=await workerVersion(registration.active);
  if(activeVersion>CURRENT){offer(activeVersion,null,force);return true}
  return false;
 }
 async function check(force=false){
  if(checking)return;
  checking=true;
  const button=el('check-updates');button.disabled=true;
  try{
   if(!registration)registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
   if(await inspect(force))return;
   let latest=0;
   try{
    const response=await fetch('./version.json?check='+Date.now(),{cache:'no-store'});
    if(response.ok)latest=Number((await response.json()).version)||0;
   }catch{}
   if(latest>CURRENT||force||navigator.serviceWorker.controller){
    await registration.update();
    if(await inspect(force))return;
   }
   if(force){
    if(!navigator.onLine)notify('Sin conexión. Podrás buscar actualizaciones cuando vuelvas a tener internet.');
    else if(latest>CURRENT)notify('La actualización se está preparando. Vuelve a buscar en unos instantes.');
    else if(!latest)notify('No se pudo comprobar la versión. Revisa la conexión.');
    else notify('No hay actualizaciones pendientes.');
   }
  }catch{if(force)notify('No se pudo comprobar la actualización. Revisa la conexión.')}
  finally{checking=false;button.disabled=false}
 }
 function notify(text){
  const n=el('update-check-status');n.textContent=text;
 }
 function watch(reg){
  registration=reg;
  const track=()=>{
   const worker=reg.installing;if(!worker)return;
   worker.addEventListener('statechange',()=>{
    if(worker.state==='installed'&&navigator.serviceWorker.controller)setTimeout(()=>void inspect(),300);
   });
  };
  reg.addEventListener('updatefound',track);track();
 }
 el('update-later').onclick=()=>{
  dismissed=Number(el('update-dialog').dataset.version);
  el('update-dialog').close();
 };
 el('update-dialog').addEventListener('cancel',()=>{dismissed=Number(el('update-dialog').dataset.version)});
 el('update-now').onclick=()=>{
  const ready=window.dispatchEvent(new Event('alumedidas-before-update',{cancelable:true}));
  if(!ready){status('Espera a que termine la operación en curso y vuelve a pulsar Actualizar.');return}
  if(reloadOnly||offered?.state==='activated'){location.reload();return}
  if(!offered||offered.state==='redundant'){status('La actualización ya no está disponible. Cierra y vuelve a buscar.');return}
  requested=true;el('update-now').disabled=true;status('Aplicando actualización…');
  offered.postMessage({type:'ALU_ACTIVATE_UPDATE'});
  clearTimeout(reloadTimer);
  reloadTimer=setTimeout(()=>{
   if(!requested)return;
   requested=false;el('update-now').disabled=false;
   status('No se pudo completar la actualización. Inténtalo de nuevo.');
  },15000);
 };
 navigator.serviceWorker.addEventListener('controllerchange',()=>{
  if(requested){requested=false;clearTimeout(reloadTimer);location.reload();}
 });
 el('check-updates').onclick=()=>void check(true);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void check()});
 window.addEventListener('online',()=>void check());
 async function start(){
  try{
   const reg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
   watch(reg);await check();
  }catch{}
 }
 void start();
 setInterval(()=>{if(document.visibilityState==='visible')void check()},15*60*1000);
})();

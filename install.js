(function(){
 'use strict';
 let deferredPrompt=null;
 const ios=/iPad|iPhone|iPod/i.test(navigator.userAgent) ||
   (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
 const android=/Android/i.test(navigator.userAgent);
 const embedded=['whatsapp','instagram','fban','fbav','messenger','; wv)'].some(x=>navigator.userAgent.toLowerCase().includes(x));
 const modes=['(display-mode: standalone)','(display-mode: fullscreen)','(display-mode: window-controls-overlay)'];
 const standalone=()=>modes.some(m=>window.matchMedia(m).matches) || navigator.standalone===true;
 const el=id=>document.getElementById(id);
 function refresh(){
  if(!el('install'))return;
  el('install').hidden=standalone();
  el('install-now').hidden=!deferredPrompt || ios || embedded;
  if(standalone())el('install-panel').hidden=true;
 }
 window.addEventListener('beforeinstallprompt',e=>{
  e.preventDefault();deferredPrompt=e;refresh();
 });
 window.addEventListener('appinstalled',()=>{
  deferredPrompt=null;refresh();el('install-panel').hidden=true;
 });
 function steps(){
  if(embedded)return ['Abre el menú de esta ventana y elige Abrir en Chrome o Safari.','Si no aparece esa opción, pulsa Copiar enlace y pégalo en el navegador.','Desde el navegador, usa su menú para instalar o añadir a inicio.'];
  if(ios)return ['Abre esta página en Safari.','Pulsa Compartir (cuadrado con flecha hacia arriba).','Elige Añadir a pantalla de inicio y confirma Añadir. Si aparece Abrir como app web, actívalo.'];
  if(android)return ['Abre la página en Chrome.','Pulsa los tres puntos ⋮ de Chrome.','Elige Instalar aplicación o Añadir a pantalla de inicio y confirma.'];
  return ['Abre el menú del navegador.','Busca Instalar aplicación o Añadir a pantalla de inicio.'];
 }
 function show(){
  el('install-panel').hidden=false;
  el('install-steps').replaceChildren(...steps().map(t=>{const li=document.createElement('li');li.textContent=t;return li}));
  el('install-status').textContent=deferredPrompt&&!ios&&!embedded
   ? 'Pulsa Confirmar instalación para abrir el aviso del navegador.'
   : 'Este navegador no ofrece el aviso automático. Puedes instalar desde el menú siguiendo estos pasos.';
  refresh();
 }
 async function install(){
  if(standalone()){refresh();return;}
  show();
  if(!deferredPrompt || ios || embedded)return;
  const prompt=deferredPrompt;deferredPrompt=null;
  try{
   const result=prompt.prompt();
   await result;
   const choice=await prompt.userChoice;
   el('install-status').textContent=choice?.outcome==='accepted'
    ? 'Instalación aceptada. Busca AluMedidas en la pantalla de inicio.'
    : 'Instalación cancelada. Puedes usar el menú del navegador.';
  }catch{
   el('install-status').textContent='No se pudo abrir el aviso. Usa el menú del navegador siguiendo estos pasos.';
  }
  refresh();
 }
 el('install').addEventListener('click',install);
 el('install-now').addEventListener('click',install);
 el('install-continue').addEventListener('click',()=>{el('install-panel').hidden=true;});
 el('install-copy-link').addEventListener('click',async()=>{
  const url=location.origin+location.pathname;
  try{
   await navigator.clipboard.writeText(url);
   el('install-status').textContent='Enlace copiado. Pégalo en Chrome o Safari.';
  }catch{window.prompt('Copia este enlace y ábrelo en el navegador',url);}
 });
 window.addEventListener('pageshow',refresh);
 modes.forEach(m=>{const q=window.matchMedia(m);if(q.addEventListener)q.addEventListener('change',refresh);});
 refresh();
})();

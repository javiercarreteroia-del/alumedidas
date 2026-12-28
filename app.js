(() => {
 const A=window.ALU,$=id=>document.getElementById(id),esc=A.esc;
 const cfg=window.ALU_CONFIG||{},cloud=!!(cfg.supabaseUrl&&cfg.supabasePublishableKey);
 let catalog=[],db=null,user=null,role='',company={nombre:'Carpintería de aluminio',nif:'',direccion:'',telefono:'',email:'',emailComercial:'',unit:'cm'};
 let mailPrefs={oficina:'',comercial:''};
 let editingPayment=null;
 let resumeStage='',current=null,records=[],tab='editor',savedFingerprint='',busy=false,toastTimer,authGeneration=0,emailKind='quote',stage='measure';
 const clone=o=>JSON.parse(JSON.stringify(o));
 const validEmail=s=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s).trim());
 const key=()=>cloud?'alumedidas-draft-'+user?.id:'alumedidas-demo-draft';
 const store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{toast('No se pudo guardar en el dispositivo.')}};
 const read=(k,fallback)=>{try{return JSON.parse(localStorage.getItem(k))??fallback}catch{return fallback}};
 function toast(m){$('toast').textContent=m;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4500)}
 function message(e){return e?.message||String(e||'Error desconocido')}
 function fingerprint(){return JSON.stringify(current?.data)}
 function persist(){if(current)store(key(),current)}
 function fresh(){
  current={id:A.id(),ref:A.ref(),revision:0,data:A.draft(company,company.unit||'cm')};
  resumeStage='';stage='measure';current.data.medidor=user?.email||'';savedFingerprint='';persist();renderEditor();
 }
 function switchTab(t){
  if(t==='team'&&role!=='admin')return;
  tab=t;document.querySelectorAll('.page').forEach(p=>p.hidden=p.id!==t);
  document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('selected',b.dataset.tab===t));
  if(t==='editor'&&current)renderItems();
  if(t==='list')refreshList();
  if(t==='company')renderCompany();
  if(t==='mail')void loadMyMail();
  if(t==='catalog')loadCatalog();
  if(t==='team')loadTeam();
  window.scrollTo({top:0,behavior:'smooth'});
 }
 function opts(values,selected){
  return values.map(v=>'<option value="'+esc(v)+'"'+(String(v)===String(selected)?' selected':'')+'>'+esc(v)+'</option>').join('');
 }
 function field(label,idx,k,value,type='text',extra=''){
  return '<label>'+esc(label)+'<input type="'+type+'" data-i="'+idx+'" data-k="'+k+'" value="'+esc(value??'')+'" '+extra+'></label>';
 }
 function select(label,idx,k,value,values){
  return '<label>'+esc(label)+'<select data-i="'+idx+'" data-k="'+k+'">'+opts(values,value)+'</select></label>';
 }
 function area(label,idx,k,value){
  return '<label class="wide">'+esc(label)+'<textarea data-i="'+idx+'" data-k="'+k+'" rows="2" maxlength="1500">'+esc(value)+'</textarea></label>';
 }
 function measure(label,n,k,i){
  return field(label+' ('+current.data.unit+')',n,k,i[k]?A.dim(i[k],current.data.unit):'','number','min="0" step="any" inputmode="decimal"');
 }
 function panels(i){
  const count=Math.max(0,Math.min(8,Math.floor(A.panelCount(i))));
  i.paneles=Array.from({length:count},(_,n)=>i.paneles?.[n]||{tipo:'Por definir',ancho:0,alto:0});
 }
 function typeOptions(i){
  const selected=i.tipoCatalogo?'custom:'+i.tipoCatalogo:i.tipo;
  let html=Object.entries(A.types).map(([v,l])=>'<option value="'+esc(v)+'"'+(selected===v?' selected':'')+'>'+esc(l)+'</option>').join('');
  for(const c of catalog.filter(c=>c.activo||c.id===i.tipoCatalogo))
   html+='<option value="custom:'+esc(c.id)+'"'+(selected==='custom:'+c.id?' selected':'')+'>'+esc(c.nombre)+(c.activo?'':' (archivado)')+'</option>';
  if(i.tipoCatalogo&&!catalog.some(c=>c.id===i.tipoCatalogo))
   html+='<option selected value="custom:'+esc(i.tipoCatalogo)+'">'+esc(i.tipoNombre||'Tipo personalizado')+'</option>';
  return html+'<option value="__add__">+ Añadir tipo personalizado</option>';
 }
 function setElementType(n,value){
  const i=current.data.items[n];
  if(value==='__add__'){renderItems();switchTab('catalog');return}
  const custom=value.startsWith('custom:')?catalog.find(c=>c.id===value.slice(7)):null;
  if(value.startsWith('custom:')&&!custom)return;
  i.tipo=custom?custom.base:value;i.tipoCatalogo=custom?.id||'';i.tipoNombre=custom?.nombre||'';
  i.apertura=(A.openings[i.tipo]||A.openings.otro)[0];
  if(i.tipo==='cristal'||i.tipo==='mosquitera'){
   i.hojas=1;i.mosTipo='Sin mosquitera';i.mosCantidad=0;i.mosPrecio=0;i.vidrioPrecio=0;i.vidrioArea=0;
  }
  persist();renderItems();
 }
 async function loadCatalog(){
  if(cloud){
   const {data,error}=await db.from('alu_tipos').select('id,nombre,base,activo').order('nombre');
   if(error){toast('No se pudo cargar el catálogo. Comprueba la actualización SQL.');return}
   catalog=data||[];
  }else catalog=read('alumedidas-demo-catalog',[]);
  renderCatalog();
  if(current&&tab==='editor')renderItems();
 }
 function renderCatalog(){
  $('catalog-base').innerHTML=Object.entries(A.types).filter(([k])=>k!=='otro').map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join('')+'<option value="otro">Ficha genérica</option>';
  const built=Object.values(A.types).map(n=>'<div class="catalog-row"><strong>'+esc(n)+'</strong><span class="muted">Incluido</span></div>').join('');
  const custom=catalog.map(c=>'<div class="catalog-row"><div><strong>'+esc(c.nombre)+'</strong><div class="muted">Ficha '+esc(A.types[c.base]||c.base)+(c.activo?'':' · Archivado')+'</div></div>'+
   ((!cloud||role==='admin')?'<button class="secondary" data-catalog-id="'+esc(c.id)+'" data-active="'+(!c.activo)+'">'+(c.activo?'Archivar':'Reactivar')+'</button>':'')+'</div>').join('');
  $('catalog-list').innerHTML=built+custom;
 }
 async function addCatalog(){
  const name=$('catalog-name').value.trim(),base=$('catalog-base').value;
  if(!name||name.length>60||!Object.hasOwn(A.types,base))throw Error('Indica un nombre y una ficha válidos.');
  if([...Object.values(A.types),...catalog.map(c=>c.nombre)].some(n=>n.toLocaleLowerCase('es')===name.toLocaleLowerCase('es')))throw Error('Ese nombre ya existe. Si está archivado, pide al administrador que lo reactive.');
  if(cloud){
   const {error}=await db.rpc('alu_tipo_crear',{p_nombre:name,p_base:base});if(error)throw error;
   await loadCatalog();
  }else{catalog.push({id:A.id(),nombre:name,base,activo:true});store('alumedidas-demo-catalog',catalog);renderCatalog()}
  $('catalog-name').value='';toast('Tipo añadido al catálogo.');
 }
 async function toggleCatalog(id,active){
  if(cloud){
   const {error}=await db.rpc('alu_tipo_estado',{p_id:id,p_activo:active});if(error)throw error;
   await loadCatalog();
  }else{const c=catalog.find(c=>c.id===id);if(!c)return;c.activo=active;store('alumedidas-demo-catalog',catalog);renderCatalog()}
  toast(active?'Tipo reactivado.':'Tipo archivado. Los partes anteriores se conservan.');
 }
 function renderItems(){
  $('items').innerHTML=current.data.items.map((i,n)=>{
   panels(i);
   const shower=i.tipo==='mampara';
   const open=A.openings[i.tipo]||A.openings.otro;
   if(!open.includes(i.apertura))i.apertura=open[0];
   let h='<article class="card item-card"><div class="item-title"><h3>'+esc(i.tipoNombre||A.types[i.tipo]||i.tipo)+' '+(n+1)+'</h3>'+
    '<button class="danger" data-remove="'+n+'" type="button">Quitar</button></div><div class="measure-fields"><div class="grid">';
   h+='<label>Tipo de elemento<select data-element-type="'+n+'">'+typeOptions(i)+'</select></label>';
   h+=field('Ubicación (salón, baño…)',n,'ubicacion',i.ubicacion,'text','maxlength="120"');
   h+=select(shower?'Apertura':i.tipo==='mosquitera'?'Tipo de mosquitera':'Sistema / apertura',n,'apertura',i.apertura,open);
   if(!['cristal','mosquitera'].includes(i.tipo))h+=select('Sentido de apertura',n,'sentido',i.sentido,['Por definir','Izquierda','Derecha','Interior','Exterior','No aplica']);
   if(shower){
    h+=select('Forma de mampara',n,'layout',i.layout,A.layouts);
    h+=field('Hojas fijas',n,'fijas',i.fijas,'number','min="0" max="8" step="1"');
    h+=field('Hojas móviles',n,'moviles',i.moviles,'number','min="0" max="8" step="1"');
   }else if(!['cristal','mosquitera'].includes(i.tipo))h+=field('Número de hojas',n,'hojas',i.hojas,'number','min="1" max="8" step="1"');
   h+=field('Cantidad de elementos',n,'cantidad',i.cantidad,'number','min="1" max="999" step="1"');
   h+=measure(shower?'Ancho / frente A':'Ancho',n,'ancho',i)+measure('Alto',n,'alto',i);
   if(shower&&['Angular (L)','En U'].includes(i.layout))h+=measure('Lado B',n,'ladoB',i);
   if(shower&&i.layout==='En U')h+=measure('Lado C',n,'ladoC',i);
   if(i.tipo!=='mosquitera'){
   h+=select('Tipo de cristal',n,'vidrio',i.vidrio,A.glass);
   if(i.vidrio!=='Sin vidrio'){
    h+=measure('Ancho del cristal (común)',n,'vidrioAncho',i);
    h+=measure('Alto del cristal (común)',n,'vidrioAlto',i);
   }
   h+=field('Composición / cámara / seguridad',n,'vidrioDetalle',i.vidrioDetalle,'text','maxlength="160" placeholder="Ej. 4/16/4 bajo emisivo"');
   h+=field('Espesor vidrio (mm)',n,'espesor',i.espesor,'text','maxlength="40" placeholder="Ej. 6 o 4/16/4"');
   }
   h+=select('¿Lleva persiana?',n,'persiana',i.persiana||'Sin indicar',['Sin indicar','No lleva','Sí, lleva']);
   if(i.persiana==='Sí, lleva'){
    h+=select('Tipo de persiana',n,'tipoPersiana',i.tipoPersiana||'Por definir',['Por definir','Monobloc','De guía','Otro']);
    if(i.tipoPersiana==='Otro')h+=field('Otro tipo de persiana',n,'otroTipoPersiana',i.otroTipoPersiana||'','text','maxlength="100"');
    h+=select('¿Lleva motor?',n,'motorPersiana',i.motorPersiana||'Por definir',['Por definir','Sí','No']);
    h+=select('¿Lleva recogedor?',n,'recogedorPersiana',i.recogedorPersiana||'Por definir',['Por definir','Sí','No']);
    if(i.recogedorPersiana==='Sí')h+=select('Lado del recogedor (visto desde dentro)',n,'ladoRecogedor',i.ladoRecogedor||'Por definir',['Por definir','Izquierda','Derecha']);
    h+=field('Color de la persiana',n,'colorPersiana',i.colorPersiana||'','text','maxlength="80"');
    h+=field('Detalles de persiana',n,'detallePersiana',i.detallePersiana||'','text','maxlength="160" placeholder="Modelo, lama, cajón…"');
   }
   h+=field('Serie / perfil de aluminio',n,'serie',i.serie,'text','maxlength="100"');
   h+=field('Color exterior / RAL',n,'colorExt',i.colorExt,'text','maxlength="80"');
   h+=field('Color interior / RAL',n,'colorInt',i.colorInt,'text','maxlength="80"');
   if(!['cristal','mosquitera'].includes(i.tipo)){
   h+=select('Mosquitera',n,'mosTipo',i.mosTipo||'Sin mosquitera',['Sin mosquitera','Fija','Enrollable','Plisada','Corredera','Otra']);
   if(i.mosTipo&&i.mosTipo!=='Sin mosquitera')h+=field('N.º mosquiteras por elemento',n,'mosCantidad',i.mosCantidad||1,'number','min="1" max="8" step="1"');
   }
   h+='</div><details><summary>Medidas y tipo de cada hoja</summary><div class="grid subgrid">';
   i.paneles.forEach((p,k)=>{
    h+='<div class="wide"><strong>Hoja '+(k+1)+'</strong></div><label>Tipo<select data-i="'+n+'" data-p="'+k+'" data-k="tipo">'+
     opts(['Por definir','Fija','Móvil','Oscilobatiente','Abatible','Corredera'],p.tipo)+'</select></label>';
    for(const k2 of ['ancho','alto',...(!['cristal','mosquitera'].includes(i.tipo)&&i.vidrio!=='Sin vidrio'?['vidrioAncho','vidrioAlto']:[])])h+='<label>'+esc(({ancho:'Ancho de hoja',alto:'Alto de hoja',vidrioAncho:'Ancho del cristal de esta hoja',vidrioAlto:'Alto del cristal de esta hoja'})[k2])+' ('+current.data.unit+')<input type="number" min="0" step="any" data-i="'+n+'" data-p="'+k+'" data-k="'+k2+'" value="'+esc(p[k2]?A.dim(p[k2],current.data.unit):'')+'"></label>';
   });
   h+='</div></details></div><p class="measure-summary muted">'+esc(A.dim(i.ancho,current.data.unit)+' × '+A.dim(i.alto,current.data.unit)+' '+current.data.unit+' · '+i.cantidad+' ud. · '+i.apertura+(i.vidrio?' · '+i.vidrio:''))+'</p><details class="office-prices" open><summary>Precios y extras</summary><div class="grid subgrid">';
   h+=select('Tarifa',n,'basePrecio',i.basePrecio,['unidad','m2']);
   h+=field(['cristal','mosquitera'].includes(i.tipo)?'Precio base (€)':'Precio base sin cristal ni mosquitera (€)',n,'precio',i.precio,'number','min="0" step="0.01" inputmode="decimal"');
   if(!['cristal','mosquitera'].includes(i.tipo)){
   h+=field('Precio cristal (€/m²), opcional',n,'vidrioPrecio',i.vidrioPrecio||'','number','min="0" step="0.01"');
   h+=field('Superficie real de cristal (m²), opcional',n,'vidrioArea',i.vidrioArea||'','number','min="0" step="any" placeholder="Vacío = medidas de cristal o hueco"');
   }
   if(i.mosTipo&&i.mosTipo!=='Sin mosquitera')h+=field('Precio por mosquitera (€)',n,'mosPrecio',i.mosPrecio||'','number','min="0" step="0.01"');
   h+=field('Extras por elemento (€)',n,'extras',i.extras,'number','min="0" step="0.01" inputmode="decimal"');
   h+='</div></details><p class="muted" id="line-'+n+'"></p><div class="grid">'+area('Notas del elemento',n,'notas',i.notas)+'</div></article>';
   return h;
  }).join('');
  updateTotals();
 }
 function updateTotals(){
  if(!current)return;
  const quoteReady=stage==='office'&&(!!current.data.pdfExterno||current.data.items.every(i=>A.number(i.precio)>0));
  $('pdf-measure').hidden=$('email-measure').hidden=stage==='follow'||quoteReady;
  $('pdf-quote').hidden=$('email-pdf').hidden=!quoteReady;
  const t=A.totals(current.data);
  t.lines.forEach((l,n)=>{let el=$('line-'+n);if(el)el.textContent='Superficie de cálculo por elemento: '+l.area.toFixed(3).replace('.',',')+' m² · Importe: '+A.money(l.total)});
  $('totals').innerHTML='<div>Subtotal '+esc(A.money(t.subtotal))+' · Descuento '+esc(A.money(t.discount))+
   '</div><div>Base '+esc(A.money(t.base))+' · IVA '+esc(A.money(t.tax))+'</div><strong>Total '+esc(A.money(t.total))+'</strong>';
  const p=A.paymentSummary(current.data);
  const moneyOrDash=n=>n===null?'Sin valorar':esc(A.money(n));
  $('payment-totals').innerHTML='<div class="payment-summary-grid">'+
   '<div><span>Capital inicial</span><strong>'+moneyOrDash(p.initial)+'</strong></div>'+
   '<div><span>Presupuesto total con IVA</span><strong>'+moneyOrDash(p.known?p.total:null)+'</strong></div>'+
   '<div><span>Total pagado</span><strong>'+esc(A.money(p.paid))+'</strong></div>'+
   '<div class="payment-balance"><span>Queda por pagar</span><strong>'+moneyOrDash(p.balance)+'</strong></div></div>';
  const entries=(current.data.pagos||[]).map((v,n)=>({v,n})).sort((a,b)=>String(b.v.fecha).localeCompare(String(a.v.fecha))||b.n-a.n);
  $('payment-list').innerHTML=entries.length?entries.map(({v,n})=>'<div class="payment-row"><div><strong>'+esc(A.money(v.importe))+'</strong> · '+esc(v.tipo)+
   '<div class="muted">'+esc(A.paymentDate(v.fecha))+' · '+esc(v.metodo)+(v.referencia?' · Ref. '+esc(v.referencia):'')+(v.nota?' · '+esc(v.nota):'')+'</div></div><div class="actions"><button class="secondary" type="button" data-payment-edit="'+n+'">Editar</button><button class="danger" type="button" data-payment-remove="'+n+'">Quitar</button></div></div>').join(''):
   '<p class="muted">Todavía no hay pagos registrados.</p>';
 }
 function renderEditor(){
  if(!current)return;
  const d=current.data;
  $('editor-title').textContent=stage==='measure'?(current.revision?'Editar parte':'Nuevo parte'):stage==='office'?'Preparar presupuesto':'Seguimiento del presupuesto';
  const editor=$('editor');editor.dataset.stage=stage;
  $('quote-card').hidden=stage!=='office'||!!d.pdfExterno;
  $('external-card').hidden=stage!=='office';
  $('external-name').textContent=d.pdfExterno?'Adjunto actual · '+d.pdfExterno:'Todavía no hay un presupuesto PDF adjunto.';
  $('remove-external').hidden=!d.pdfExterno;$('view-external').hidden=!d.pdfExterno;
  $('editor').dataset.external=d.pdfExterno?'true':'false';
  $('follow-card').hidden=stage!=='follow';
  $('payments-card').hidden=stage==='measure';
  $('external-total-follow').hidden=!d.pdfExterno||stage!=='follow';
  $('edit-measures').hidden=stage==='measure';
  $('save-follow').hidden=stage!=='follow';
  $('back-list').hidden=stage==='measure'&&!current.revision;
  $('resume-quote').hidden=stage!=='measure'||!resumeStage;
  $('new').hidden=stage!=='measure';
  $('reference').textContent=current.ref;
  document.querySelectorAll('[data-field]').forEach(el=>{el.value=d[el.dataset.field]??''});
  $('unit').value=d.unit;$('estado').value=d.estado;
  renderItems();
 }
 function normalizeRow(r){
  const data=clone(r.data);data.estado=r.estado;data.seguimiento=r.seguimiento||'';
  if(data.fechaEnvio)data.fechaEnvio=data.fechaEnvio.slice(0,10);
  return {id:r.id,ref:r.referencia,revision:r.revision,data,updated:r.actualizado};
 }
 async function refreshList(){
  if(cloud){
   if(!db||!user)return;
   const {data,error}=await db.from('alu_partes').select('*').order('actualizado',{ascending:false});
   if(error){toast('No se pudo cargar: '+message(error));return}
   records=(data||[]).map(normalizeRow);
  }else records=read('alumedidas-demo-records',[]);
  renderList();
 }
 function renderList(){
  const q=$('search').value.toLowerCase().trim(),f=$('filter').value,pf=$('payment-filter').value;
  const counts={};for(const r of records)counts[r.data.estado]=(counts[r.data.estado]||0)+1;
  $('stats').innerHTML=[['Por valorar',counts.pendiente_valorar||0],['Pendiente de enviar',counts.pendiente_envio||0],['Esperando respuesta',(counts.pendiente_respuesta||0)+(counts.enviado||0)],
   ['Aceptados',counts.aceptado||0],['Finalizados',counts.finalizado||0],['Sin respuesta',counts.sin_respuesta||0],['Rechazados',counts.rechazado||0]]
   .map(([l,n])=>'<div class="stat"><b>'+n+'</b>'+esc(l)+'</div>').join('');
  const filtered=records.filter(r=>{
   const d=r.data,match=[r.ref,d.cliente,d.nifCliente,d.telefono,d.direccion,d.email].join(' ').toLowerCase().includes(q);
   const stateMatch=!f||d.estado===f||(f==='enviado'&&!!d.fechaEnvio);
   const payment=A.payments(d);
   const paymentMatch=!pf||(pf==='partial'&&payment.status==='Pago parcial')||
    (pf==='due'&&d.estado==='aceptado'&&payment.balance>0)||(pf==='paid'&&payment.status==='Pagado');
   return match&&stateMatch&&paymentMatch;
  });
  $('records').innerHTML=filtered.length?filtered.map(r=>{
   const d=r.data,late=d.seguimiento&&d.seguimiento<A.today()&&!['aceptado','finalizado','rechazado'].includes(d.estado);
   return '<article class="card record"><div><span class="badge '+esc(d.estado)+'">'+esc(A.states[d.estado]||d.estado)+'</span>'+
    '<h3>'+esc(d.cliente)+'</h3><div class="muted">'+esc(r.ref)+' · '+esc(d.telefono)+'</div>'+
    (d.fechaEnvio?'<div class="muted">Enviado: '+esc(A.date(d.fechaEnvio))+'</div>':'')+
    (d.seguimiento?'<div class="'+(late?'late':'muted')+'">Seguimiento: '+esc(A.date(d.seguimiento))+'</div>':'')+
    '<strong>'+esc(d.pdfExterno&&!A.number(d.importeExterno)?'Importe sin indicar':A.money(A.totals(d).total))+'</strong>'+
    ((d.pagos||[]).length||d.estado==='aceptado'?'<div class="muted">Pendiente de pago: '+esc(A.money(A.payments(d).balance))+'</div>':'')+'</div><div class="record-actions"><button class="secondary" data-open="'+esc(r.id)+'">Abrir</button><button class="secondary" data-pdf="measure" data-id="'+esc(r.id)+'">PDF parte</button>'+
    ((d.pdfExterno||d.items.every(i=>A.number(i.precio)>0))?'<button class="secondary" data-pdf="quote" data-id="'+esc(r.id)+'">PDF presupuesto</button>':'')+
    '<button class="danger" data-delete="'+esc(r.id)+'">Eliminar</button></div></article>';
  }).join(''):'<p class="muted">No hay presupuestos que coincidan.</p>';
 }
 function newClient(){
  if(current&&fingerprint()!==savedFingerprint&&current.data.cliente&&
   !confirm('¿Crear un nuevo parte? Los cambios sin guardar del parte actual se perderán.'))return;
  fresh();switchTab('editor');
 }
 async function openRecord(id){
  const r=records.find(x=>x.id===id);if(!r)return;
  if(current&&fingerprint()!==savedFingerprint&&current.data.cliente&&
   !confirm('¿Abrir este presupuesto y descartar los cambios sin guardar?'))return;
  current=clone(r);resumeStage='';stage=['pendiente_valorar','borrador'].includes(r.data.estado)?'office':r.data.estado==='pendiente_envio'?'office':'follow';savedFingerprint=fingerprint();persist();renderEditor();switchTab('editor');
 }
 async function saveReport(){
  A.applyPaymentState(current.data);
  const err=A.validate(current.data,false);if(err)throw Error(err);
  if(mailPrefs.oficina||mailPrefs.comercial){
   current.data.empresa={...(current.data.empresa||company),
    ...(mailPrefs.oficina?{email:mailPrefs.oficina}:{}),
    ...(mailPrefs.comercial?{emailComercial:mailPrefs.comercial}:{})};
  }
  const fp=fingerprint();
  if(current.revision&&fp===savedFingerprint)return clone(current);
  const snap=clone(current),d=snap.data;
  if(cloud){
   const {data,error}=await db.rpc('alu_guardar_parte',{p_id:snap.id,p_ref:snap.ref,p_revision:snap.revision,
    p_data:d,p_estado:d.estado,p_seguimiento:d.seguimiento||null});
   if(error)throw Error(error.code==='40001'?'Otro compañero ha modificado este parte. Abre la versión actual antes de guardar.':message(error));
   current=normalizeRow(data);
  }else{
   snap.revision++;snap.updated=new Date().toISOString();current=snap;
   records=read('alumedidas-demo-records',[]).filter(r=>r.id!==snap.id);records.unshift(clone(snap));store('alumedidas-demo-records',records);
  }
  savedFingerprint=fingerprint();persist();renderEditor();return clone(current);
 }
 async function run(fn){
  if(busy)return;busy=true;
  try{await fn()}catch(e){
   if($('payment-dialog').open)$('payment-error').textContent=message(e);
   else if($('email-dialog').open)$('email-info').textContent=message(e);
   else toast(message(e));
  }finally{busy=false}
 }
 function pdf(kind){
  const err=A.validate(current.data,kind==='quote');if(err)throw Error(err);
  return window.ALU_PDF.make(current,kind);
 }
 function filename(kind){return (kind==='quote'?'Presupuesto-':'Medicion-')+current.ref+'.pdf'}
 function pdfType(kind){return kind==='quote'?'presupuesto':'medicion'}
 function recordFilename(r,kind){return (kind==='quote'?'Presupuesto-':'Medicion-')+r.ref+'.pdf'}
 async function storedPdf(r,kind){
  const type=pdfType(kind),localKey='alu-pdf-'+r.id+'-'+r.revision+'-'+type;
  if(cloud){
   const {data,error}=await db.rpc('alu_pdf_leer',{p_id:r.id,p_revision:r.revision,p_tipo:type});
   if(error)throw Error('No se pudo leer el PDF. Comprueba el SQL de la versión 8.');
   if(data)return data;
  }else{const saved=read(localKey,null);if(saved)return saved}
  const err=A.validate(r.data,kind==='quote');if(err)throw Error(err);
  const base64=window.ALU_PDF.make(r,kind).output('datauristring').split(',')[1];
  if(cloud){
   const {error}=await db.rpc('alu_pdf_guardar',{p_id:r.id,p_revision:r.revision,p_tipo:type,p_pdf:base64});
   if(error)throw Error('El parte está guardado, pero no se pudo archivar el PDF. '+message(error));
  }else store(localKey,base64);
  return base64;
 }
 async function measurementPdf(r){
  const err=A.validate(r.data,false);if(err)throw Error(err);
  if(!r.revision)return window.ALU_PDF.make(r,'measure').output('datauristring').split(',')[1];
  try{return await storedPdf(r,'measure')}
  catch(e){
   // La descarga y el uso compartido del parte no dependen del archivo remoto.
   toast('No se pudo archivar el PDF en Supabase. Se ha generado una copia local.');
   return window.ALU_PDF.make(r,'measure').output('datauristring').split(',')[1];
  }
 }
 async function measurementRecord(){
  const err=A.validate(current.data,false);if(err)throw Error(err);
  try{return await saveReport()}
  catch(e){
   toast('No se pudo guardar en Supabase. Puedes descargar o compartir una copia local.');
   const local=clone(current);local.revision=0;return local;
  }
 }
 async function shareMeasurement(){
  const r=await measurementRecord(),b64=await measurementPdf(r);
  const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
  const file=new File([bytes],recordFilename(r,'measure'),{type:'application/pdf'});
  if(!navigator.canShare?.({files:[file]}))throw Error('Este navegador no permite compartir archivos. Usa Descargar PDF del parte.');
  try{await navigator.share({files:[file],title:'Parte de medición '+r.ref})}
  catch(e){if(e.name!=='AbortError')throw e}
 }
 async function downloadRecord(r,kind){
  const b64=kind==='measure'?await measurementPdf(r):await storedPdf(r,kind);
  const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  const a=document.createElement('a');a.href=url;a.download=recordFilename(r,kind);
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 }
 async function download(kind){
  if(kind==='quote'){
   const err=A.validate(current.data,true);if(err)throw Error(err);
   if(['pendiente_valorar','borrador'].includes(current.data.estado))current.data.estado='pendiente_envio';
  }
  const r=kind==='measure'?await measurementRecord():await saveReport();await downloadRecord(r,kind);
 }
 let mailCheck=0;
 async function invokeMail(body){
  const {data,error}=await db.functions.invoke('alu-enviar-pdf',{body});
  if(error){
   let detail='';
   try{const response=error.context;if(response?.json){const payload=await response.json();detail=payload.error||''}}catch{}
   if(detail)throw Error(detail);
   const code=error.context?.status;
   if(code===404)throw Error('Falta la función alu-enviar-pdf en Supabase.');
   if(code===401||code===403)throw Error('Supabase no autorizó el envío. Revisa la sesión y la función de correo.');
   throw Error('No se pudo contactar con el servicio de correo. Revisa la conexión y la función de Supabase.');
  }
  if(data?.error)throw Error(data.error);
  return data;
 }
 async function checkMail(){
  const check=++mailCheck;
  $('send-direct').disabled=true;$('email-retry').hidden=true;$('email-account').hidden=true;
  $('email-sender').textContent=company.email?'Correo de oficina · '+company.email:'Correo de oficina sin configurar.';
  if(!cloud){
   $('email-info').textContent='Modo local. Conecta Supabase para enviar automáticamente.';
   return;
  }
  $('email-info').textContent='Comprobando la configuración del correo…';
  try{
   const status=await invokeMail({action:'estado'});
   if(check!==mailCheck||!$('email-dialog').open)return;
   if(status?.version!==16)throw Error('Actualiza la función alu-enviar-pdf a V16 en Supabase.');
   mailPrefs={oficina:status.oficina||'',comercial:status.comercial||''};
   if(emailKind==='measure'&&!$('email-to').value.trim())$('email-to').value=mailPrefs.oficina||company.email||'';
   if(!status.listo){
    $('email-info').textContent='Conecta tu Gmail en Mi correo para enviar con tu cuenta.';
    $('email-account').hidden=false;return;
   }
   $('email-sender').textContent='Remitente Gmail · '+status.remitente+((emailKind==='quote'?status.respuestaComercial:status.respuesta)?' · Respuestas a '+(emailKind==='quote'?status.respuestaComercial:status.respuesta):'');
   $('email-info').textContent='El PDF se adjuntará automáticamente al enviar.';
   $('send-direct').disabled=false;
  }catch(e){
   if(check!==mailCheck||!$('email-dialog').open)return;
   $('email-info').textContent=message(e).includes('Datos de envio invalidos')?
    'Actualiza la función alu-enviar-pdf a la versión 16 en Supabase.':message(e);
   $('email-retry').hidden=false;
  }
 }
 function openEmail(kind='quote'){
  emailKind=kind;
  const err=A.validate(current.data,kind==='quote');if(err)throw Error(err);
  shareFile=null;shareGeneration++;
  $('email-title').textContent=kind==='quote'?'Enviar presupuesto al cliente':'Enviar parte sin valorar a oficina';
  $('email-label').textContent=kind==='quote'?'Correo del cliente *':'Correo de la oficina *';
  $('email-to').value=(kind==='quote'?current.data.email:(mailPrefs.oficina||company.email||''))||'';
  $('email-subject').value=(kind==='quote'?'Presupuesto ':'Parte de medición ')+current.ref;
  $('email-body').value=kind==='quote'?'Hola, adjuntamos su presupuesto. Quedamos a su disposición para cualquier consulta. Un saludo.':'Hola, adjunto el parte de medición de '+current.data.cliente+' para preparar el presupuesto. Un saludo.';
  $('send-direct').textContent=kind==='quote'?'Enviar presupuesto con PDF':'Enviar parte con PDF';
  $('email-copy').parentElement.hidden=!cloud;
  updateEmailMode();
  $('email-dialog').showModal();
  void checkMail();
 }
 function updateEmailMode(){
  const auto=cloud;
  $('send-direct').hidden=!auto;
  $('email-subject').readOnly=false;$('email-body').readOnly=false;
  $('manual-mail').open=!auto;
  const sharing=!!navigator.share&&!!navigator.canShare;
  $('share-mail-pdf').disabled=false;
  $('share-help').textContent='Elige Gmail en el menú del móvil y comprueba el destinatario antes de enviar.';
  $('share-mail-pdf').hidden=!sharing;
  $('share-help').hidden=!sharing;
  // El navegador necesita conservar el toque del usuario para abrir el menú.
  // El PDF de medición se genera localmente antes de llamar a navigator.share.
  if(emailKind==='measure')shareFile=makeLocalFile('measure');
  else if(current.data.pdfExterno){
   const generation=shareGeneration;
   $('share-mail-pdf').disabled=true;
   void storedPdf(clone(current),'quote').then(b64=>{
    if(generation!==shareGeneration)return;
    shareFile=fileFromBase64(b64,recordFilename(current,'quote'));
    $('share-mail-pdf').disabled=false;
   }).catch(()=>{
    if(generation!==shareGeneration)return;
    $('share-mail-pdf').disabled=true;
    $('share-help').hidden=false;
    $('share-help').textContent='No se pudo preparar el presupuesto adjunto. Usa Descargar PDF o revisa la conexión.';
   });
  }else shareFile=makeLocalFile('quote');
  if(shareFile)$('share-mail-pdf').disabled=false;
  if(!auto)$('email-info').textContent='Puedes compartir o descargar el PDF.';
 }
 let shareFile=null,shareGeneration=0;
 function fileFromBase64(b64,name){
  return new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],name,{type:'application/pdf'});
 }
 function makeLocalFile(kind){
  const err=A.validate(current.data,kind==='quote');if(err)throw Error(err);
  const blob=window.ALU_PDF.make(current,kind).output('blob');
  return new File([blob],recordFilename(current,kind),{type:'application/pdf'});
 }
 $('share-mail-pdf').onclick=()=>{
  try{
   if(!shareFile)throw Error('El PDF todavía no está preparado.');
   if(!navigator.canShare?.({files:[shareFile]}))throw Error('Este navegador no permite compartir archivos. Pulsa Descargar PDF.');
   // Sin esperas de red antes de compartir.
   const result=navigator.share({files:[shareFile],title:$('email-subject').value,text:$('email-body').value});
   Promise.resolve(result).catch(e=>{if(e.name!=='AbortError')$('email-info').textContent='No se pudo abrir el menú. Pulsa Descargar PDF.'});
  }catch(e){$('email-info').textContent=message(e)}
 };
 $('download-visible').onclick=()=>{
  try{
   if(!shareFile)throw Error('El PDF todavía no está preparado.');
   const url=URL.createObjectURL(shareFile),a=document.createElement('a');
   a.href=url;a.download=shareFile.name;document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),60000);
   $('email-info').textContent='PDF descargado. Puedes adjuntarlo desde tu correo.';
  }catch(e){$('email-info').textContent=message(e)}
 };
 async function prepareEmail(){
  const email=$('email-to').value.trim().toLowerCase();
  if(!validEmail(email))throw Error('Indica un correo de destino válido.');
  if(emailKind==='quote'){
   current.data.email=email;
   if(['pendiente_valorar','borrador'].includes(current.data.estado))current.data.estado='pendiente_envio';
  }
  else current.data.correoOficina=email;

  persist();
  const err=A.validate(current.data,emailKind==='quote');if(err)throw Error(err);
  return await saveReport();
 }
 async function directEmail(){
  const button=$('send-direct'),label=button.textContent;
  button.disabled=true;button.textContent='Enviando…';
  $('email-info').textContent='Preparando el PDF y enviando el correo…';
  try{
   const r=await prepareEmail(),requestKey='alu-mail-'+emailKind+'-'+r.id+'-'+r.revision+'-'+$('email-to').value.trim().toLowerCase();
   let request=read(requestKey,null)||A.id();store(requestKey,request);
   await storedPdf(r,emailKind);
   const data=await invokeMail({id:r.id,revision:r.revision,
    destino:$('email-to').value.trim().toLowerCase(),tipo:emailKind==='quote'?'presupuesto':'medicion',
    copia:$('email-copy').checked,peticion:request,asunto:$('email-subject').value,mensaje:$('email-body').value});
   if(!data?.enviado)throw Error('No se pudo confirmar el envío. Revisa Enviados de Gmail antes de repetir.');
   if(!data.guardado){
    $('email-info').textContent='Gmail aceptó el mensaje, pero no se pudo actualizar el estado. Revisa el presupuesto antes de reenviar.';
    toast('Correo aceptado por Gmail. Revisa el estado del parte.');return;
   }
   localStorage.removeItem(requestKey);
   const {data:row,error:readError}=await db.from('alu_partes').select('*').eq('id',r.id).single();
   if(!readError&&row){current=normalizeRow(row);savedFingerprint=fingerprint();persist();renderEditor()}
   ++mailCheck;$('email-dialog').close();
   toast(emailKind==='quote'?'Correo del presupuesto enviado correctamente.':'Correo de mediciones enviado a la oficina correctamente.');
   if(emailKind==='quote'){stage='follow';renderEditor()}else switchTab('list');
  }catch(e){
   $('email-info').textContent=message(e)+' Si el envío llegó a iniciarse, comprueba Enviados de Gmail antes de repetir.';
  }finally{button.textContent=label;button.disabled=false}
 }
 async function loadMyMail(){
  if(!cloud||!db){$('mail-status').textContent='Conecta Supabase para configurar el correo.';return}
  $('mail-status').textContent='Consultando tu cuenta…';
  try{
   const status=await invokeMail({action:'estado'});
   if(status?.version!==16)throw Error('Actualiza la función de correo a V16.');
   mailPrefs={oficina:status.oficina||'',comercial:status.comercial||''};
   $('mail-office').value=mailPrefs.oficina||company.email||'';
   $('mail-commercial').value=mailPrefs.comercial||company.emailComercial||'';
   $('mail-sender').value=status.remitente||'';
   $('mail-app-password').value='';
   $('mail-disconnect').hidden=!status.listo;
   $('mail-status').textContent=status.listo?'Gmail conectado · '+status.remitente:'Todavía no has conectado Gmail.';
   $('mail-setup-banner').hidden=!!(status.listo&&mailPrefs.oficina&&mailPrefs.comercial);
  }catch(e){$('mail-status').textContent=message(e)}
 }
 function mailAction(fn){
  return ()=>run(async()=>{
   try{await fn()}catch(e){$('mail-status').textContent=message(e)}
  });
 }
 $('mail-setup-open').onclick=()=>switchTab('mail');
 $('email-account').onclick=()=>{++mailCheck;$('email-dialog').close();switchTab('mail')};
 $('mail-save-contacts').onclick=mailAction(async()=>{
  const oficina=$('mail-office').value.trim(),comercial=$('mail-commercial').value.trim();
  if(!validEmail(oficina)||!validEmail(comercial))throw Error('Indica los dos correos de contacto válidos.');
  await invokeMail({action:'preferencias',oficina,comercial});
  await loadMyMail();$('mail-status').textContent='Contactos guardados.';
 });
 $('mail-connect').onclick=mailAction(async()=>{
  const email=$('mail-sender').value.trim(),password=$('mail-app-password').value.replace(/\s/g,'');
  if(!validEmail(email)||password.length!==16)throw Error('Indica el Gmail y la contraseña de aplicación de 16 caracteres.');
  $('mail-status').textContent='Comprobando Gmail…';
  try{await invokeMail({action:'conectar',email,password})}
  finally{$('mail-app-password').value=''}
  await loadMyMail();
 });
 $('mail-disconnect').onclick=mailAction(async()=>{
  if(!confirm('¿Desconectar tu Gmail de AluMedidas?'))return;
  await invokeMail({action:'desconectar'});await loadMyMail();
 });
 function renderCompany(){
  document.querySelectorAll('[data-company]').forEach(e=>{e.value=company[e.dataset.company]||'';e.disabled=cloud&&role!=='admin'});
  $('default-unit').value=company.unit||'cm';$('default-unit').disabled=cloud&&role!=='admin';
  $('save-company').hidden=cloud&&role!=='admin';
  $('company-help').textContent=cloud?'Los cambios se aplican a los nuevos partes.':'Modo local. Los cambios se guardan en este dispositivo.';
 }
 async function saveCompany(){
  if(cloud&&role!=='admin')throw Error('Administrador requerido.');
  const next={...company};
  document.querySelectorAll('[data-company]').forEach(e=>next[e.dataset.company]=e.value.trim());
  next.unit=$('default-unit').value;if(!next.nombre)throw Error('Indica el nombre de la empresa.');
  if(next.email&&!validEmail(next.email))throw Error('Correo de oficina inválido.');
  if(next.emailComercial&&!validEmail(next.emailComercial))throw Error('Correo comercial inválido.');
  if(cloud){const {error}=await db.rpc('alu_empresa_set',{p_datos:next});if(error)throw error}
  else store('alumedidas-demo-company',next);
  company=next;toast('Datos de empresa guardados.');
 }
 async function loadTeam(silent=false){
  if(role!=='admin'||!db)return;
  const {data,error}=await db.rpc('alu_equipo_lista');
  if(error){if(!silent)toast(message(error));return}
  const {data:mailReady,error:mailError}=await db.rpc('alu_avisos_listos');
  $('team-mail-status').textContent=mailError?'Comprueba la instalación del sistema de avisos.':
   mailReady?'Avisos por correo configurados.':'Configura el servicio de correo y los secretos de Vault para recibir avisos.';
  const pending=(data||[]).filter(m=>m.estado==='pendiente').length;
  $('team-count').textContent=String(pending);$('team-count').hidden=pending===0;
  $('team-list').innerHTML=(data||[]).map(m=>'<div class="team-row"><strong>'+esc(m.correo)+'</strong> · '+esc(m.estado)+
   '<div class="actions">'+(m.estado!=='aprobado'?'<button data-member="'+esc(m.id)+'" data-state="aprobado">Autorizar</button>':'')+
   (m.estado==='pendiente'?'<button class="secondary" data-resend="'+esc(m.id)+'">Solicitar aviso por correo</button>':'')+
   (m.estado!=='denegado'?'<button class="secondary" data-member="'+esc(m.id)+'" data-state="denegado">Denegar / retirar</button>':'')+
   '</div></div>').join('')||'<p class="muted">No hay solicitudes todavía.</p>';
 }
 async function enter(u){
  mailPrefs={oficina:'',comercial:''};$('mail-app-password').value='';
  $('mail-setup-banner').hidden=true;
  const gen=++authGeneration;user=u;role='';current=null;$('shell').hidden=true;$('auth').hidden=false;
  $('auth-form').hidden=!!u;$('auth-logout').hidden=!u;
  if(!u){$('auth-message').textContent='Inicia sesión o crea una cuenta.';return}
  $('auth-message').textContent='Comprobando acceso…';
  const {data,error}=await db.rpc('alu_mi_acceso');
  if(gen!==authGeneration)return;
  if(error){$('auth-message').textContent=message(error);return}
  if(data.estado!=='aprobado'){
   $('auth-message').textContent=data.estado==='sin_confirmar'?'Confirma tu correo para continuar.':
    data.estado==='denegado'?'Acceso denegado. Contacta con el administrador.':'Registro pendiente de autorización por la empresa.';return;
  }
  role=data.rol;
  await loadCatalog();
  const {data:c,error:ce}=await db.rpc('alu_empresa_get');
  if(gen!==authGeneration)return;
  if(ce){$('auth-message').textContent=message(ce);return}
  company={...company,...(c||{})};
  const draft=read(key(),null);
  if(draft?.data&&draft?.id){current=draft;savedFingerprint='';renderEditor()}
  else fresh();
  $('auth').hidden=true;$('shell').hidden=false;$('team-tab').hidden=role!=='admin';
  $('identity').textContent=user.email+' · '+(role==='admin'?'Administrador':'Medidor');
  $('mode').textContent='Empresa conectada · Los partes se comparten con el equipo autorizado.';
  switchTab('editor');await refreshList();if(role==='admin')await loadTeam(true);
  try{
   const status=await invokeMail({action:'estado'});
   if(status?.version===16){
    mailPrefs={oficina:status.oficina||'',comercial:status.comercial||''};
    $('mail-setup-banner').hidden=!!(status.listo&&mailPrefs.oficina&&mailPrefs.comercial);
   }
  }catch{}
 }
 async function init(){
  $('estado').innerHTML=Object.entries(A.states).map(([v,l])=>'<option value="'+v+'"'+(['pendiente_respuesta','aceptado','finalizado','rechazado','sin_respuesta','pendiente_envio','pendiente_valorar','borrador','enviado'].includes(v)?'':' hidden')+'>'+esc(l)+'</option>').join('');
  $('filter').innerHTML+Object.entries(A.states).map(([v,l])=>'<option value="'+v+'">'+esc(l)+'</option>').join('');
  if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
  if(!cloud){
   catalog=read('alumedidas-demo-catalog',[]);
   company={...company,...read('alumedidas-demo-company',{})};role='local';$('shell').hidden=false;$('auth').hidden=true;
   $('mode').textContent='Modo de prueba local · Sin sincronización ni envío automático. Configura Supabase para el equipo.';
   $('identity').textContent='Dispositivo local';$('team-tab').hidden=true;
   const d=read(key(),null);if(d?.data){current=d;savedFingerprint='';renderEditor()}else fresh();
   switchTab('editor');return;
  }
  try{
   db=window.supabase.createClient(cfg.supabaseUrl,cfg.supabasePublishableKey);
   db.auth.onAuthStateChange((_event,s)=>{setTimeout(()=>{if((s?.user?.id||null)!==(user?.id||null))enter(s?.user||null).catch(e=>toast(message(e)))},0)});
   const {data,error}=await db.auth.getSession();if(error)throw error;await enter(data.session?.user||null);
  }catch(e){$('auth').hidden=false;$('auth-message').textContent='No se pudo conectar: '+message(e)}
 }
 document.querySelectorAll('#nav button').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
 $('new').onclick=$('list-new').onclick=newClient;
 $('add-item').onclick=()=>{if(current.data.items.length>=100){toast('Máximo 100 elementos.');return}current.data.items.push(A.item());persist();renderItems()};
 $('catalog-form').onsubmit=e=>{e.preventDefault();run(addCatalog)};
 $('catalog-list').onclick=e=>{
  const b=e.target.closest('[data-catalog-id]');if(!b)return;
  run(()=>toggleCatalog(b.dataset.catalogId,b.dataset.active==='true'));
 };
 $('items').addEventListener('change',e=>{
  if(e.target.dataset.elementType!==undefined)setElementType(Number(e.target.dataset.elementType),e.target.value);
 });
 $('items').addEventListener('click',e=>{
  const b=e.target.closest('[data-remove]');if(!b)return;
  if(current.data.items.length===1){toast('Debe quedar al menos un elemento.');return}
  current.data.items.splice(Number(b.dataset.remove),1);persist();renderItems();
 });
 function itemChange(e){
  const el=e.target;if(el.dataset.i===undefined||!el.dataset.k)return;
  const i=current.data.items[Number(el.dataset.i)],target=el.dataset.p===undefined?i:i.paneles[Number(el.dataset.p)];
  if(!target)return;
  const k=el.dataset.k,dimension=['ancho','alto','ladoB','ladoC','vidrioAncho','vidrioAlto'].includes(k);
  if(dimension)target[k]=Math.round(A.number(el.value)*A.units[current.data.unit]);
  else if(['hojas','fijas','moviles','cantidad','precio','extras','mosCantidad','mosPrecio','vidrioPrecio','vidrioArea'].includes(k))target[k]=el.value===''&&k==='precio'?null:A.number(el.value);
  else target[k]=el.value;
  if(e.type==='change'&&el.tagName==='SELECT'&&el.dataset.p===undefined){
   if(k==='tipo'){i.apertura=(A.openings[i.tipo]||A.openings.otro)[0];if(i.tipo==='mampara'&&i.layout==='Walk-in'){i.fijas=1;i.moviles=0}}
   if(k==='layout'&&i.layout==='Walk-in'){i.fijas=1;i.moviles=0}
   if(k==='mosTipo'){
    if(i.mosTipo==='Sin mosquitera'){i.mosCantidad=0;i.mosPrecio=0}
    else if(!i.mosCantidad)i.mosCantidad=1;
   }
   renderItems();
  }else if(e.type==='change'&&['hojas','fijas','moviles'].includes(k))renderItems();
  persist();updateTotals();
 }
 $('items').addEventListener('input',itemChange);$('items').addEventListener('change',itemChange);
 document.querySelectorAll('[data-field]').forEach(el=>el.addEventListener('input',()=>{
  const k=el.dataset.field;current.data[k]=['iva','descuento','importeExterno'].includes(k)?A.number(el.value):el.value;
  if(k==='estado'&&['aceptado','rechazado','pendiente_respuesta','enviado','sin_respuesta'].includes(el.value)&&!current.data.fechaEnvio){
   toast('Indica la fecha de envío para el seguimiento.');
  }
  persist();updateTotals();
 }));
 $('unit').onchange=()=>{current.data.unit=$('unit').value;persist();renderItems()};
 $('search').oninput=renderList;$('filter').onchange=renderList;$('payment-filter').onchange=renderList;
 async function deleteReport(id){
  const r=records.find(x=>x.id===id);if(!r)return;
  if(!confirm('¿Eliminar definitivamente el parte de '+r.data.cliente+' ('+r.ref+')? Se borrarán sus medidas, presupuesto y cobros guardados.'))return;
  if(cloud){
   const {error}=await db.rpc('alu_eliminar_parte',{p_id:r.id,p_revision:r.revision});
   if(error)throw Error(error.code==='40001'?'El parte ha cambiado. Actualiza la lista antes de eliminarlo.':message(error));
  }else{
   const saved=read('alumedidas-demo-records',[]);
   const latest=saved.find(x=>x.id===id);
   if(!latest||latest.revision!==r.revision)throw Error('El parte ha cambiado. Actualiza la lista antes de eliminarlo.');
   store('alumedidas-demo-records',saved.filter(x=>x.id!==id));
  }
  if(current?.id===id)fresh();
  records=records.filter(x=>x.id!==id);renderList();
  if(cloud)await refreshList();
  toast('Parte eliminado.');
 }
 $('records').onclick=e=>{
  const p=e.target.closest('[data-pdf]');if(p){const r=records.find(x=>x.id===p.dataset.id);if(r)run(()=>downloadRecord(r,p.dataset.pdf));return}
  const del=e.target.closest('[data-delete]');if(del){run(()=>deleteReport(del.dataset.delete));return}
  const b=e.target.closest('[data-open]');if(b)openRecord(b.dataset.open);
 };
 function openPayment(index=null){
  const err=A.validate(current.data,true);if(err){toast(err);return}
  if(current.data.pdfExterno&&!A.number(current.data.importeExterno)){toast('Indica primero el importe total del PDF.');return}
  const previous=index===null?null:current.data.pagos?.[index];
  if(index!==null&&!previous)return;
  const balance=A.payments(current.data).balance+(previous?.importe||0);
  if(balance<=0){toast('No queda importe pendiente.');return}
  editingPayment=index;
  $('payment-error').textContent='';
  $('payment-title').textContent=previous?'Editar cobro':'Registrar cobro';
  $('payment-date').value=previous?.fecha||A.today();
  $('payment-amount').value=previous?Number(previous.importe).toFixed(2).replace('.',','):'';
  $('payment-type').value=previous?.tipo||'Señal';
  $('payment-method').value=previous?.metodo||'Transferencia';
  $('payment-reference').value=previous?.referencia||'';
  $('payment-note').value=previous?.nota||'';
  $('payment-dialog').showModal();
 }
 $('add-payment').onclick=()=>openPayment();
 $('payment-amount').addEventListener('input',e=>{
  const el=e.target;
  if(el.value.includes('.'))el.value=el.value.replace(/\./g,',');
 });
 $('payment-close').onclick=()=>$('payment-dialog').close();
 $('payment-save').onclick=()=>run(async()=>{
  const amount=A.parseAmount($('payment-amount').value),date=$('payment-date').value;
  if(amount===null||amount<=0||!date){$('payment-error').textContent='Indica una fecha y un importe válido, por ejemplo 125,50 o 125.50.';return}
  const old=editingPayment===null?0:Number(current.data.pagos?.[editingPayment]?.importe||0);
  if(A.round(amount)>A.round(A.payments(current.data).balance+old)){$('payment-error').textContent='El cobro supera el saldo pendiente.';return}
  const before=clone(current);current.data.pagos=current.data.pagos||[];
  const payment={tipo:$('payment-type').value,fecha:date,importe:amount,metodo:$('payment-method').value,referencia:$('payment-reference').value.trim(),nota:$('payment-note').value.trim()};
  if(editingPayment===null)current.data.pagos.push(payment);else current.data.pagos[editingPayment]=payment;
  try{A.applyPaymentState(current.data);persist();await saveReport()}catch(e){current=before;persist();renderEditor();throw e}
  $('payment-dialog').close();stage='follow';renderEditor();toast('Cobro guardado · '+A.states[current.data.estado]+'.');
 });
 $('payment-list').onclick=e=>{
  const edit=e.target.closest('[data-payment-edit]');
  if(edit){openPayment(Number(edit.dataset.paymentEdit));return}
  const b=e.target.closest('[data-payment-remove]');if(!b)return;
  run(async()=>{
   if(!confirm('¿Quitar este cobro del presupuesto?'))return;
   const before=clone(current);current.data.pagos.splice(Number(b.dataset.paymentRemove),1);
   try{A.applyPaymentState(current.data);persist();await saveReport()}catch(e){current=before;persist();renderEditor();throw e}
   toast('Cobro eliminado · '+A.states[current.data.estado]+'.');
  });
 };
 function fileBase64(file){
  return new Promise((resolve,reject)=>{
   const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);
   reader.onerror=()=>reject(Error('No se pudo leer el archivo.'));reader.readAsDataURL(file);
  });
 }
 $('attach-external').onclick=()=>run(async()=>{
  if(!cloud)throw Error('Conecta Supabase para guardar el PDF de oficina.');
  const file=$('external-file').files[0];
  if(!file||!file.name.toLowerCase().endsWith('.pdf')||file.size>6000000)throw Error('Selecciona un PDF de hasta 6 MB.');
  if(current.data.pdfExterno&&!confirm('¿Sustituir el PDF de presupuesto adjunto?'))return;
  const b64=await fileBase64(file);if(!b64.startsWith('JVBERi0'))throw Error('El archivo no parece un PDF válido.');
  const r=await saveReport();
  const {data,error}=await db.rpc('alu_presupuesto_adjuntar',{p_id:r.id,p_revision:r.revision,p_nombre:file.name,p_pdf:b64});
  if(error)throw Error(message(error));
  current=normalizeRow(data);savedFingerprint=fingerprint();persist();$('external-file').value='';renderEditor();
  toast('Presupuesto adjuntado al parte. Ya puedes enviarlo al cliente.');
 });
 let previewUrl='';
 $('view-external').onclick=()=>run(async()=>{
  if(!current.data.pdfExterno)return;
  const r=await saveReport(),b64=await storedPdf(r,'quote');
  const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
  if(previewUrl)URL.revokeObjectURL(previewUrl);
  previewUrl=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  $('preview-frame').src=previewUrl;$('preview-download').href=previewUrl;
  $('preview-download').download=r.data.pdfExterno||recordFilename(r,'quote');
  $('preview-dialog').showModal();
 });
 $('preview-close').onclick=()=>$('preview-dialog').close();
 $('preview-dialog').addEventListener('close',()=>{
  $('preview-frame').removeAttribute('src');$('preview-download').removeAttribute('href');
  if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=''}
 });
 $('remove-external').onclick=()=>run(async()=>{
  if(!cloud||!current.data.pdfExterno)return;
  if(!confirm('¿Quitar el presupuesto PDF de este parte?'))return;
  const r=await saveReport();
  const {data,error}=await db.rpc('alu_presupuesto_quitar',{p_id:r.id,p_revision:r.revision});
  if(error)throw Error(message(error));
  current=normalizeRow(data);savedFingerprint=fingerprint();persist();renderEditor();toast('PDF retirado.');
 });
 $('edit-measures').onclick=()=>{resumeStage=stage;stage='measure';renderEditor()};
 $('resume-quote').onclick=()=>run(async()=>{await saveReport();stage=resumeStage||'office';resumeStage='';renderEditor()});
 $('back-list').onclick=()=>switchTab('list');
 $('save-follow').onclick=()=>run(async()=>{await saveReport();toast('Seguimiento guardado.');switchTab('list')});
 $('pdf-measure').onclick=()=>run(()=>download('measure'));
 $('pdf-quote').onclick=()=>run(()=>download('quote'));
 $('email-pdf').onclick=()=>run(async()=>openEmail('quote'));
 $('email-measure').onclick=()=>run(async()=>openEmail('measure'));
 $('close-email').onclick=()=>$('email-dialog').close();
 $('send-direct').onclick=()=>run(directEmail);
 $('email-retry').onclick=()=>void checkMail();
 $('email-dialog').addEventListener('close',()=>{++mailCheck;++shareGeneration;shareFile=null});
 $('download-pdf').onclick=()=>run(async()=>{const r=await prepareEmail();await downloadRecord(r,emailKind);toast('PDF descargado. Adjunta el archivo al correo.')});
 $('open-mail').onclick=()=>run(async()=>{
  const r=await prepareEmail();const subject=(emailKind==='quote'?'Presupuesto ':'Parte de medición ')+r.ref;
  location.href='mailto:'+encodeURIComponent($('email-to').value.trim())+'?subject='+encodeURIComponent($('email-subject').value||subject)+'&body='+encodeURIComponent($('email-body').value);
  $('email-info').textContent='Adjunta el PDF descargado en tu aplicación de correo. Al enviarlo, vuelve y confirma el envío manual.';
 });
 $('mark-sent').onclick=()=>run(async()=>{
  if(!confirm('¿Confirmas que ya has enviado el presupuesto al cliente?'))return;
  await prepareEmail();
  if(emailKind==='quote'){
   current.data.fechaEnvio=A.today();current.data.emailEnviado=current.data.email;current.data.estado='pendiente_respuesta';
  }else current.data.fechaMedicionEnviada=A.today();
  persist();await saveReport();$('email-dialog').close();
  toast('Envío manual registrado.');
  if(emailKind==='quote'){stage='follow';renderEditor()}else switchTab('list');
 });
 $('save-company').onclick=()=>run(saveCompany);
 $('refresh-team').onclick=()=>loadTeam();
 $('share-app').onclick=async()=>{
  const url=location.origin+location.pathname;
  try{
   if(navigator.share){await navigator.share({title:'AluMedidas',url});return}
   if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(url);toast('Enlace copiado.');return}
  }catch(e){if(e.name==='AbortError')return}
  window.prompt('Copia el enlace de AluMedidas',url);
 };
 $('team-list').onclick=e=>{
  const resend=e.target.closest('[data-resend]');
  if(resend){run(async()=>{
   if(!confirm('¿Solicitar otro aviso a tu correo?'))return;
   const {data,error}=await db.rpc('alu_reenviar_aviso',{p_id:resend.dataset.resend});if(error)throw error;
   if(data==='sin_configurar')throw Error('Configura primero los datos de envío en Supabase Vault.');
   if(data==='encolado')toast('Aviso solicitado. Comprueba tu correo.');
   else if(data==='ya_encolado')toast('Ya hay un aviso reciente. Espera un minuto.');
   else throw Error('No se pudo solicitar el aviso: '+data);
  });return}
  const b=e.target.closest('[data-member]');if(!b)return;run(async()=>{
  const {error}=await db.rpc('alu_equipo_estado',{p_id:b.dataset.member,p_estado:b.dataset.state});if(error)throw error;
  await loadTeam();toast('Acceso actualizado.');
 })};
 $('auth-form').onsubmit=async e=>{e.preventDefault();await auth(false)};
 $('register').onclick=()=>{if($('auth-form').reportValidity())auth(true)};
 async function auth(register){
  if(!db)return;
  const email=$('auth-email').value.trim(),password=$('auth-password').value;
  const res=register?await db.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname,data:{alumedidas_registro:true}}}):
   await db.auth.signInWithPassword({email,password});
  if(res.error){$('auth-message').textContent=res.error.message;return}
  if(register&&!res.data.session){$('auth-message').textContent='Solicitud creada. Si Supabase pide confirmar el correo, comprueba la bandeja de entrada antes de entrar. Si no, espera la autorización del administrador.';return}
  if(res.data.user)await enter(res.data.user);
 }
 $('logout').onclick=$('auth-logout').onclick=async()=>{
  if(db){const {error}=await db.auth.signOut();if(error){toast(message(error));return}await enter(null)}
 };
 setInterval(async()=>{
  if(!db||!user)return;
  if(!role){const {data}=await db.rpc('alu_mi_acceso');if(data?.estado==='aprobado')await enter(user)}
  else if(role==='admin')await loadTeam(true);
 },30000);
 init();
})();

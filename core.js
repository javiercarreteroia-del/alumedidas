(() => {
 const units={mm:1,cm:10,m:1000};
 const states={borrador:'Borrador',pendiente_valorar:'Pendiente de valorar en oficina',pendiente_envio:'Pendiente de enviar',enviado:'Enviado',pendiente_respuesta:'Enviado · pendiente de respuesta',aceptado:'Aceptado',finalizado:'Finalizado',rechazado:'Rechazado',sin_respuesta:'Sin respuesta'};
 const types={ventana:'Ventana',puerta:'Puerta',balcon:'Balcón',cerramiento:'Cerramiento',mampara:'Mampara',cristal:'Cristal',mosquitera:'Mosquitera',otro:'Otro'};
 const openings={
  ventana:['Oscilobatiente','Abatible','Corredera','Fija','Proyectante','Pivotante','Plegable','Otra'],
  puerta:['Abatible','Corredera','Plegable','Pivotante','Otra'],
  mampara:['Corredora','Abatible','Plegable','Fija','Mixta','Otra'],
  cerramiento:['Fijo','Corredera','Plegable','Mixto','Otra'],
  balcon:['Abatible','Corredera','Oscilobatiente','Fijo','Plegable','Otra'],
  cristal:['Fijo','Otro'],mosquitera:['Fija','Enrollable','Plisada','Corredera','Otra'],
  otro:['Sin apertura','Abatible','Corredera','Fijo','Plegable','Otra']
 };
 const glass=['Doble acristalamiento','Simple','Laminado','Templado','Bajo emisivo','Control solar','Traslúcido / mate','Sin vidrio','Otro'];
 const layouts=['Frontal / lineal','Angular (L)','En U','Walk-in','Otro'];
 const today=()=>{let d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
 const id=()=>crypto.randomUUID();
 const ref=()=> 'AL-'+today().replaceAll('-','')+'-'+id().slice(0,8).toUpperCase();
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const number=n=>Number.isFinite(Number(n))?Number(n):0;
 function parseAmount(value){
  const s=String(value??'').trim().replace(/\./g,',');
  if(!/^(?:\d+(?:,\d{0,2})?|,\d{1,2})$/.test(s))return null;
  const n=Number(s.replace(',','.'));
  return Number.isFinite(n)&&n<=1000000000?Math.round((n+Number.EPSILON)*100)/100:null;
 }
 const round=n=>Math.round((n+Number.EPSILON)*100)/100;
 const dim=(mm,unit)=>String(Math.round(number(mm)/units[unit]*1000)/1000);
 const money=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(number(n)).replace(/\u00a0/g,' ');
 const date=s=>s?String(s).split('-').reverse().join('/'):'—';
 const item=()=>({tipo:'ventana',apertura:'Oscilobatiente',sentido:'Por definir',hojas:1,
  layout:layouts[0],fijas:1,moviles:1,ancho:0,alto:0,ladoB:0,ladoC:0,
  vidrio:glass[0],vidrioDetalle:'',espesor:'',vidrioAncho:0,vidrioAlto:0,serie:'',colorExt:'',colorInt:'',
  persiana:'No lleva',tipoPersiana:'Por definir',motorPersiana:'Por definir',recogedorPersiana:'Por definir',ladoRecogedor:'Por definir',colorPersiana:'',detallePersiana:'',
  ubicacion:'',cantidad:1,precio:null,basePrecio:'unidad',extras:0,notas:'',paneles:[],mosTipo:'Sin mosquitera',mosCantidad:0,mosPrecio:0,vidrioPrecio:0,vidrioArea:0});
 const draft=(empresa,unit='cm')=>({cliente:'',nifCliente:'',telefono:'',direccion:'',email:'',fecha:today(),
  medidor:'',unit,items:[item()],estado:'pendiente_valorar',pagos:[],fechaEnvio:'',emailEnviado:'',seguimiento:'',descuento:0,iva:21,
  notas:'',empresa:{...empresa}});
 function panelCount(i){if(['cristal','mosquitera'].includes(i.tipo))return 1;return i.tipo==='mampara'?number(i.fijas)+number(i.moviles):number(i.hojas)}
 function totals(d){
  let lines=d.items.map(i=>{
   let front=number(i.ancho);
   if(i.tipo==='mampara'&&['Angular (L)','En U'].includes(i.layout))front+=number(i.ladoB);
   if(i.tipo==='mampara'&&i.layout==='En U')front+=number(i.ladoC);
   let area=front*number(i.alto)/1e6;
   // Medidas reales de vidrio por elemento. Las medidas individuales prevalecen.
   const count=Math.max(0,Math.min(8,Math.floor(panelCount(i))));
   const paneAreas=Array.from({length:count},(_,n)=>{
    const p=i.paneles?.[n]||{},w=number(p.vidrioAncho)||number(i.vidrioAncho),h=number(p.vidrioAlto)||number(i.vidrioAlto);
    return w>0&&h>0?w*h/1e6:null;
   });
   const measured=paneAreas.length&&paneAreas.every(v=>v!==null)?paneAreas.reduce((a,b)=>a+b,0):null;
   const glassArea=number(i.vidrioArea)>0?number(i.vidrioArea):(measured??area);
   const glass=round(number(i.vidrioPrecio)*glassArea);
   const screen=round(number(i.mosPrecio)*number(i.mosCantidad));
   let unit=round(number(i.precio)*(i.basePrecio==='m2'?area:1)+number(i.extras)+glass+screen);
   return {area,glassArea,glass,screen,unit,total:round(unit*number(i.cantidad))};
  });
  let subtotal=round(lines.reduce((a,b)=>a+b.total,0)),discount=round(subtotal*number(d.descuento)/100);
  let base=round(subtotal-discount),tax=round(base*number(d.iva)/100);
  return {lines,subtotal,discount,base,tax,total:d.pdfExterno?number(d.importeExterno):round(base+tax)};
 }
 function payments(d,total=totals(d).total){
  const paid=round((d.pagos||[]).reduce((sum,p)=>sum+number(p.importe),0));
  const balance=round(total-paid);
  return {paid,balance,status:paid<=0?'Sin cobros':balance<=0?'Pagado':'Pago parcial'};
 }
 function paymentSummary(d){
  const total=totals(d).total,known=d.pdfExterno?number(d.importeExterno)>0:d.items.length>0&&d.items.every(i=>number(i.precio)>0);
  const p=payments(d,total);
  return {known,total,initial:number(d.capitalInicial)>0?number(d.capitalInicial):known?total:null,paid:p.paid,balance:known?p.balance:null};
 }
 function paymentDate(s){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(s||'')))return date(s);
  const [y,m,d]=s.split('-').map(Number),day=new Date(y,m-1,d);
  if(day.getFullYear()!==y||day.getMonth()!==m-1||day.getDate()!==d)return date(s);
  const weekday=new Intl.DateTimeFormat('es-ES',{weekday:'long'}).format(day);
  return weekday.charAt(0).toUpperCase()+weekday.slice(1)+' '+date(s);
 }
 function applyPaymentState(d){
  const p=payments(d), total=totals(d).total;
  if(total>0&&p.paid>0&&p.balance>=0){
   if(!(number(d.capitalInicial)>0))d.capitalInicial=total;
   if(!d.estadoAntesCobro&& !['aceptado','finalizado'].includes(d.estado))d.estadoAntesCobro=d.estado;
   d.estado=p.balance===0?'finalizado':'aceptado';
  }else if(p.paid===0&&d.estadoAntesCobro){
   if(['aceptado','finalizado'].includes(d.estado))d.estado=d.estadoAntesCobro;
   delete d.estadoAntesCobro;
  }else if(p.paid===0&&d.estado==='finalizado'){
   d.estado='aceptado';
  }
  return d.estado;
 }
 function validate(d,quote=false){
  if(!d.cliente.trim()||!d.telefono.trim()||!d.direccion.trim())return 'Completa el cliente, el teléfono y la dirección.';
  if(!d.fecha)return 'Indica la fecha de medición.';
  if(!d.items.length||d.items.length>100)return 'Añade entre 1 y 100 elementos.';
  for(let n=0;n<d.items.length;n++){
   let i=d.items[n],prefix='Elemento '+(n+1)+' · ';
   if(number(i.ancho)<=0||number(i.alto)<=0)return prefix+'indica ancho y alto mayores que cero.';
   if(i.ancho>100000||i.alto>100000)return prefix+'revisa las medidas y la unidad.';
   if(!Number.isInteger(number(i.cantidad))||i.cantidad<1||i.cantidad>999)return prefix+'revisa la cantidad.';
   if(!Number.isInteger(panelCount(i))||panelCount(i)<1||panelCount(i)>8||number(i.fijas)<0||number(i.moviles)<0)return prefix+'indica de 1 a 8 hojas.';
   if(i.tipo==='mampara'&&['Angular (L)','En U'].includes(i.layout)&&!i.ladoB)return prefix+'falta el lado B.';
   if(i.tipo==='mampara'&&i.layout==='En U'&&!i.ladoC)return prefix+'falta el lado C.';
   if(((i.tipo!=='mosquitera'&&i.vidrio==='Otro')||i.apertura==='Otra'||(i.tipo==='mampara'&&i.layout==='Otro'))&&!i.vidrioDetalle.trim()&&!i.notas.trim())return prefix+'describe la opción personalizada en detalle o notas.';
   if([i.precio,i.extras,i.vidrioPrecio,i.vidrioArea,i.mosPrecio,i.mosCantidad].some(v=>number(v)<0))return prefix+'revisa los precios y extras.';
   if(!Number.isInteger(number(i.mosCantidad))||number(i.mosCantidad)>8)return prefix+'revisa la cantidad de mosquiteras.';
   if([i,...(i.paneles||[])].some(p=>number(p.vidrioAncho)<0||number(p.vidrioAlto)<0||(number(p.vidrioAncho)>0)!==(number(p.vidrioAlto)>0)))return prefix+'completa el ancho y el alto de cada cristal indicado.';
   if((i.paneles||[]).some(p=>(number(p.ancho)>0)!==(number(p.alto)>0)))return prefix+'completa ancho y alto de cada hoja indicada.';
   if(quote&&!d.pdfExterno&&number(i.precio)<=0)return prefix+'introduce un precio para generar el presupuesto.';
  }
  if(['enviado','pendiente_respuesta','rechazado','sin_respuesta'].includes(d.estado)&&!d.fechaEnvio)return 'Indica la fecha de envío para ese estado.';
  if(d.estado==='finalizado'&&(payments(d).paid<=0||payments(d).balance!==0))return 'Para finalizar, el presupuesto debe estar pagado por completo.';
  if((d.pagos||[]).some(p=>number(p.importe)<=0||!p.fecha))return 'Revisa los cobros registrados.';
  if(payments(d).balance<0)return 'Los cobros superan el total del presupuesto. Revisa precios o cobros.';
  if(number(d.iva)<0||number(d.iva)>100||number(d.descuento)<0||number(d.descuento)>100)return 'Revisa el IVA y el descuento.';
  return '';
 }
 window.ALU={units,states,types,openings,glass,layouts,today,id,ref,esc,number,round,dim,money,date,item,draft,panelCount,totals,payments,paymentSummary,paymentDate,parseAmount,applyPaymentState,validate};
})();

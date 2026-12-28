(() => {
 const A=window.ALU;
 function make(record,kind='measure'){
  const d=record.data,quote=kind==='quote',doc=new window.jspdf.jsPDF({unit:'mm',format:'a4'});
  const W=210,H=297,L=16,R=194;let y=0;
  const title=quote?'Presupuesto':'Parte de medición';
  const clean=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/\u00a0/g,' ');
  function header(){
   doc.setFillColor(18,52,74);doc.rect(0,0,W,30,'F');
   doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(15);
   const name=clean(d.empresa?.nombre||'Carpintería de aluminio');
   doc.text(doc.splitTextToSize(name,135)[0],L,13);
   doc.setFont('helvetica','normal');doc.setFontSize(9);doc.text(title+' · '+record.ref,L,22);
   y=39;doc.setTextColor(26,45,57);
  }
  function ensure(h){if(y+h>H-20){doc.addPage();header()}}
  function text(s,size=10,bold=false,color=[26,45,57]){
   doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(...color);
   const lines=doc.splitTextToSize(clean(s),R-L);
   for(const line of lines){ensure(size*.45+2);doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(...color);doc.text(line,L,y);y+=size*.45+1.5}
  }
  function rule(){ensure(4);doc.setDrawColor(206,220,226);doc.line(L,y,R,y);y+=5}
  function field(label,v){if(v!==''&&v!==null&&v!==undefined)text(label+': '+v)}
  header();
  field('Referencia',record.ref);field('Fecha de medición',A.date(d.fecha));
  field('Cliente',d.cliente);field('NIF / CIF del cliente',d.nifCliente);field('Teléfono',d.telefono);field('Dirección de obra',d.direccion);
  field('Correo del cliente',d.email);field('Medidor',d.medidor);
  const c=d.empresa||{};field('Empresa',c.nombre);field('NIF / CIF empresa',c.nif);
  field('Dirección empresa',c.direccion);field('Teléfono empresa',c.telefono);field('Correo comercial',c.emailComercial);field('Correo de oficina',c.email);
  y+=3;rule();
  const totals=A.totals(d);
  d.items.forEach((i,n)=>{
   ensure(20);text((n+1)+'. '+(i.tipoNombre||A.types[i.tipo]||i.tipo).toUpperCase()+' · '+i.ubicacion,12,true,[6,100,104]);
   field('Cantidad',i.cantidad);field('Apertura',i.apertura);field('Sentido',i.sentido);
   if(i.tipo==='mampara'){
    field('Configuración',i.layout);field('Hojas fijas',i.fijas);field('Hojas móviles',i.moviles);
   }else field('Hojas',i.hojas);
   field('Ancho × alto',A.dim(i.ancho,d.unit)+' × '+A.dim(i.alto,d.unit)+' '+d.unit);
   if(i.tipo==='mampara'&&['Angular (L)','En U'].includes(i.layout))field('Lado B',A.dim(i.ladoB,d.unit)+' '+d.unit);
   if(i.tipo==='mampara'&&i.layout==='En U')field('Lado C',A.dim(i.ladoC,d.unit)+' '+d.unit);
   field('Serie / perfil',i.serie);field('Color exterior',i.colorExt);field('Color interior',i.colorInt);
   field('Persiana',i.persiana||'Sin indicar');
   if(i.persiana==='Sí, lleva'){
    field('Tipo de persiana',i.tipoPersiana);if(i.tipoPersiana==='Otro')field('Otro tipo',i.otroTipoPersiana);
    field('Motor',i.motorPersiana||'Por definir');field('Recogedor',i.recogedorPersiana||'Por definir');
    if(i.recogedorPersiana==='Sí')field('Lado del recogedor (desde dentro)',i.ladoRecogedor||'Por definir');
    if(i.mandoPersiana)field('Accionamiento anterior',i.mandoPersiana);
    if(i.cajonPersiana)field('Cajón anterior',i.cajonPersiana);
    field('Color persiana',i.colorPersiana);field('Detalles persiana',i.detallePersiana);
   }
   if(!['cristal','mosquitera'].includes(i.tipo))field('Mosquitera',i.mosTipo&&i.mosTipo!=='Sin mosquitera'?i.mosTipo+' · '+i.mosCantidad+' por elemento':'Sin mosquitera');
   if(i.tipo!=='mosquitera'){
    field('Cristal',i.vidrio);
    if(i.vidrioAncho&&i.vidrioAlto)field('Cristal ancho × alto',A.dim(i.vidrioAncho,d.unit)+' × '+A.dim(i.vidrioAlto,d.unit)+' '+d.unit);
    field('Composición',i.vidrioDetalle);field('Espesor vidrio',i.espesor?i.espesor+' mm':'');
   }
   (i.paneles||[]).forEach((p,k)=>{if(p.ancho||p.alto||p.tipo)field('Hoja '+(k+1),[p.tipo,p.ancho&&p.alto?A.dim(p.ancho,d.unit)+' × '+A.dim(p.alto,d.unit)+' '+d.unit:''].filter(Boolean).join(' · '))});
   (i.paneles||[]).forEach((p,k)=>{
    if(p.vidrioAncho&&p.vidrioAlto)field('Cristal hoja '+(k+1)+' ancho × alto',A.dim(p.vidrioAncho,d.unit)+' × '+A.dim(p.vidrioAlto,d.unit)+' '+d.unit);
   });
   field('Observaciones',i.notas);
   if(quote){field('Precio base',A.money(i.precio)+(i.basePrecio==='m2'?' / m²':' / unidad'));
    if(totals.lines[n].glass)field('Cristal ('+totals.lines[n].glassArea.toFixed(3)+' m²)',A.money(totals.lines[n].glass));
    if(totals.lines[n].screen)field('Mosquiteras por elemento',A.money(totals.lines[n].screen));
    field('Extras por unidad',A.money(i.extras));text('Importe: '+A.money(totals.lines[n].total),11,true)}
   y+=2;rule();
  });
  if(quote){
   text('Resumen económico',12,true,[6,100,104]);field('Subtotal',A.money(totals.subtotal));
   field('Descuento '+d.descuento+' %',A.money(totals.discount));field('Base imponible',A.money(totals.base));
   field('IVA '+d.iva+' %',A.money(totals.tax));text('TOTAL  '+A.money(totals.total),14,true);
   if((d.pagos||[]).length){
    const p=A.payments(d,totals.total);y+=3;text('Cobros registrados',11,true);
    d.pagos.forEach(v=>field(v.tipo+' · '+A.date(v.fecha),A.money(v.importe)));
    field('Cobrado',A.money(p.paid));text('Pendiente de pago: '+A.money(p.balance),12,true);
   }
  }
  if(d.notas){y+=3;text('Observaciones generales',11,true);text(d.notas)}
  if(quote&&d.condiciones){y+=3;text('Condiciones',11,true);text(d.condiciones)}
  const pages=doc.getNumberOfPages();
  for(let p=1;p<=pages;p++){doc.setPage(p);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(90,110,120);
   doc.text(record.ref,L,H-10);doc.text(p+' / '+pages,R,H-10,{align:'right'});}
  return doc;
 }
 window.ALU_PDF={make};
})();

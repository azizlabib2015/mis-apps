/* ============ DATOS DEL NEGOCIO: edita solo este bloque ============ */
const NOVO = {
  demo: true,                        // true: aviso de propuesta y WhatsApp sin destinatario. Pon false cuando NOVO apruebe la web
  telefono: '658 96 37 37',          // visible en la web
  whatsapp: '34658963737',           // con prefijo y sin espacios. Confirmar que tiene WhatsApp
  correo: '',                        // ej. 'reservas@tudominio.es'. Vacío = "por añadir"
  instagram: '', facebook: '',       // enlaces completos
  horario: 'de 9:00 a 17:00',        // según Google Maps. Confirmar
  mesaDesde: 9, mesaHasta: 16,       // primera y última hora para reservar mesa
  maxComensales: 12,
  destino: 'NOVO Apartahotel & Restaurante, Avda. Federico García Lorca, 3, 41730 Las Cabezas de San Juan, Sevilla',
};
/* Platos de muestra. precio: null = "Precio en carta"; foto: 'ruta.jpg' sustituye la ilustración */
const CARTA = {
  'Desayuno continental y a la carta': [
    {n:'Desayuno continental', d:'Café, zumo, pan tostado, fruta y algo dulce.', a:['Gluten','Lácteos','Huevo'], i:'continental'},
    {n:'Mollete con jamón', d:'Tomate rallado, aceite de oliva y jamón ibérico.', a:['Gluten'], i:'mollete'},
    {n:'Tostada con manteca colorá', d:'Pan de pueblo y manteca con su pimentón.', a:['Gluten'], i:'manteca'},
    {n:'Tostada de aguacate y huevo', d:'Huevo a la plancha, aguacate y pan integral.', a:['Gluten','Huevo'], i:'aguacate'}],
  'Tapas y raciones': [
    {n:'Croquetas caseras', d:'Cremosas por dentro, fritas al momento.', a:['Gluten','Lácteos','Huevo'], i:'croquetas'},
    {n:'Salmorejo', d:'Tomate, pan y aceite, con huevo y jamón.', a:['Gluten','Huevo'], i:'salmorejo'},
    {n:'Espinacas con garbanzos', d:'Con comino, ajo y pan frito majado.', a:['Gluten'], i:'espinacas'},
    {n:'Papas aliñás', d:'Papa cocida, cebolleta, melva y vinagre.', a:['Pescado','Sulfitos'], i:'papas'}],
  'Platos principales': [
    {n:'Secreto ibérico a la brasa', d:'Con papas fritas y pimientos.', a:[], i:'secreto'},
    {n:'Solomillo al whisky', d:'Salsa de ajo, limón y whisky.', a:['Sulfitos','Gluten'], i:'solomillo'},
    {n:'Bacalao con tomate', d:'Lomo confitado sobre tomate frito casero.', a:['Pescado'], i:'bacalao'},
    {n:'Arroz de verduras', d:'Arroz de las marismas y huerta de temporada. Vegano.', a:[], i:'arroz'}],
  'Bodega y postres': [
    {n:'Manzanilla y finos', d:'Del marco de Jerez, bien fríos y por copas.', a:['Sulfitos'], i:'fino'},
    {n:'Tinto de la casa', d:'Por copa o botella. Pregunta por la selección.', a:['Sulfitos'], i:'tinto'},
    {n:'Tarta de queso', d:'Horneada en casa, con centro cremoso.', a:['Lácteos','Huevo','Gluten'], i:'tarta'},
    {n:'Torrija con miel', d:'Pan empapado en leche y canela, frito y con miel.', a:['Gluten','Lácteos','Huevo'], i:'torrija'}],
};
/* Para poner fotos reales, cambia "foto" por la ruta de la imagen */
const CUARTOS = [
  {n:'Habitación doble', d:'Cama de matrimonio, baño privado y aire acondicionado. Para una noche o un fin de semana.', foto:'/img/habitacion.jpg'},
  {n:'Apartamento con zona de estar', d:'Salón con sofá, cocina equipada y sitio para trabajar o cenar en casa.', foto:'/img/estar.jpg'},
  {n:'Apartamento con balcón', d:'La misma amplitud, con balcón y vistas a los tejados del pueblo.', foto:'/img/balcon.jpg'},
];
const LUGARES = [
  {v:'0 min', t:'Centro del pueblo', d:'Estás en él: tiendas, bares y supermercados a pie, con aparcamiento fácil en la zona.', q:'Plaza de la Constitución, Las Cabezas de San Juan'},
  {v:'10 min', t:'Estación de tren, en coche', d:'Para llegar desde Sevilla, Jerez o Cádiz sin coche propio.', q:'Estación de tren Las Cabezas de San Juan'},
  {v:'51 km', t:'Aeropuerto de Jerez', d:'El aeropuerto más cercano para venir en avión.', q:'Aeropuerto de Jerez'},
  {v:'< 1 h', t:'Cádiz y las playas de la Costa de la Luz', d:'Playa por la mañana y cena de vuelta en el pueblo.', q:'Cádiz'},
];
/* =================================================================== */

const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const raiz=document.documentElement, calma=matchMedia('(prefers-reduced-motion:reduce)').matches;
const iconos=()=>window.lucide&&lucide.createIcons();
const icono=(b,n)=>{b.innerHTML=`<i data-lucide="${n}"></i>`;iconos()};

raiz.classList.toggle('demo',NOVO.demo);
if(NOVO.demo)$('#ok-t').textContent='Demostración: NOVO no recibirá esta solicitud. Así vería el cliente el resumen antes de enviarlo; WhatsApp te dejará elegir a quién mandarlo.';

/* --- Ilustraciones de platos (SVG) --- */
function dibujo(t){
  let s=[...t].reduce((a,c)=>a*31+c.charCodeAt(0)|0,7);const R=()=>((s=Math.imul(s^s>>>15,2246822507)+1|0)>>>0)/4294967296;
  const c=(x,y,r,f,e='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}/>`;
  const el=(x,y,a,b,f,g=0)=>`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}" transform="rotate(${g} ${x} ${y})"/>`;
  const re=(x,y,w,h,r,f,g=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" transform="rotate(${g} ${x+w/2} ${y+h/2})"/>`;
  const riega=(n,rad,f)=>{let o='';for(let i=0;i<n;i++){const a=R()*6.283,d=Math.sqrt(R())*rad;o+=f(100+Math.cos(a)*d,100+Math.sin(a)*d,R()*360,R())}return o};
  const hoja=(x,y,g,k=1)=>el(x,y,7*k,3*k,'#5E7A35',g);
  const base=(b='#FFFDF8',e='#E4D6BF')=>c(100,100,94,e)+c(100,100,91,b)+c(100,100,66,'#F1E7D6')+c(100,101,63,b);
  const hondo=f=>c(100,100,94,'#A8583C')+c(100,100,88,'#C27153')+c(100,100,74,'#8E4730')+c(100,102,71,f);
  const pan=(x,y,g)=>re(x-40,y-23,80,46,22,'#9C6328',g)+re(x-36,y-19,72,38,18,'#E9C27F',g);
  const D={
    continental:()=>base()+c(72,78,27,'#fff')+c(72,78,23,'#4A2A17')+c(72,78,16,'#7A4A2A')+`<path d="M95 140q8-46 52-40q-24 8-22 36q-14-10-30 4z" fill="#C98A3C"/><path d="M107 128l10-22M119 124l14-22" stroke="#9C6328" stroke-width="3"/>`+c(134,72,18,'#E8902E')+c(134,72,14,'#F6B453'),
    mollete:()=>base()+pan(82,82,-20)+pan(116,122,-20)+[[70,78],[95,76],[104,118],[129,118]].map(([x,y])=>el(x,y,17,10,'#A63A32',-30)+el(x+2,y-2,11,3,'#E3A79A',-30)).join(''),
    manteca:()=>base()+pan(80,86,14)+pan(120,118,14)+el(80,86,28,13,'#D9682B',14)+el(120,118,28,13,'#D9682B',14)+riega(16,30,(x,y)=>c(x,y,2,'#A8431C')),
    aguacate:()=>base()+re(48,54,104,92,26,'#8A5A2B',-8)+re(53,59,94,82,22,'#D6A566',-8)+[0,1,2,3,4].map(i=>el(70+i*14,86+i*3,9,30,i%2?'#9DB455':'#B7C96C',18)).join('')+el(106,108,31,27,'#FFFDF6',10)+c(108,106,12,'#F2A51F'),
    croquetas:()=>base()+[[72,78,-20],[112,70,15],[134,102,70],[96,108,-5],[66,120,40],[112,136,-15]].map(([x,y,g])=>re(x-21,y-12,42,24,12,'#A8651F',g)+re(x-18,y-10,34,16,8,'#D0893A',g)).join('')+hoja(146,140,30,1.3)+hoja(152,132,-20,1.2),
    salmorejo:()=>hondo('#DE7A46')+riega(16,24,(x,y,g)=>re(x-4,y-4,9,8,2,'#FFF6DC',g))+riega(12,24,(x,y,g)=>re(x-4,y-3,9,5,1,'#9E3027',g))+`<path d="M58 118q30 36 78 8" stroke="#E9C33F" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/>`,
    espinacas:()=>hondo('#4D5F27')+riega(46,62,(x,y,g,q)=>el(x,y,12,5,q>.5?'#5E7430':'#3C4C1E',g))+riega(20,54,(x,y)=>c(x,y,7,'#B98A42')+c(x-1,y-1,5.5,'#E2BC74')),
    papas:()=>base()+riega(22,50,(x,y,g)=>el(x,y,15,10,'#D8B24F',g)+el(x,y-1,13,8,'#F2D681',g))+riega(9,40,(x,y,g)=>el(x,y,13,5,'#B98672',g))+riega(20,50,(x,y,g)=>hoja(x,y,g,.6)),
    secreto:()=>base()+[0,1,2,3,4].map(i=>re(54+i*13,66+i*4,20,54,8,'#5B2C1A',18)+re(58+i*13,70+i*4,9,44,4,'#B8604A',18)).join('')+riega(10,15,(x,y,g)=>re(x+18,y+34,34,7,2,'#E8B94C',g))+el(66,134,20,7,'#4F7030',-20)+el(80,142,20,7,'#648A3B',-8),
    solomillo:()=>base()+el(100,108,54,40,'#C98A33')+[[78,92],[116,88],[98,122]].map(([x,y])=>c(x,y,23,'#6B3820')+c(x-1,y-2,19,'#9A5A37')).join('')+riega(12,44,(x,y,g)=>el(x,y,6,3.6,'#F6E3B4',g))+hoja(140,130,40,1.2),
    bacalao:()=>base()+el(100,104,54,46,'#C2412A')+riega(16,42,(x,y)=>c(x,y,5,'#D9593B'))+re(60,76,80,48,14,'#E9DCC3',-14)+re(64,80,72,36,10,'#FFF9EC',-14)+`<path d="M82 84l8 34M100 80l8 34M118 76l8 32" stroke="#E2D2B4" stroke-width="2.5"/>`+hoja(98,92,20,1.3)+hoja(110,98,-30,1.3),
    arroz:()=>c(100,100,94,'#23221F')+c(100,100,86,'#3A3833')+c(100,100,80,'#D9A336')+riega(170,76,(x,y,g,q)=>el(x,y,4,1.8,q>.5?'#F0C661':'#C58B22',g))+riega(9,60,(x,y,g)=>re(x-13,y-3,26,7,3,'#B7352A',g))+riega(13,64,(x,y)=>c(x,y,5,'#6F8E3A'))+riega(6,50,(x,y,g)=>el(x,y,13,8,'#8FA653',g)),
    copa:v=>`<ellipse cx="100" cy="184" rx="38" ry="7" fill="#D9CFBC"/><path d="M97 120h6v62h-6z" fill="#E6DDCB"/><path d="M${v?'60 18q-14 100 40 104q54-4 40-104':'74 20q-10 98 26 102q36-4 26-102'}z" fill="#EFE8DA" stroke="#CFC3AC" stroke-width="2"/><path d="M${v?'57 62q0 54 43 57q43-3 43-57':'72 62q1 54 28 57q27-3 28-57'}z" fill="${v?'#6E1626':'#E3BE57'}"/><ellipse cx="100" cy="62" rx="${v?43:28}" ry="7" fill="${v?'#8E2438':'#F0D37E'}"/>`,
    tarta:()=>base()+`<path d="M52 124L126 56q30 22 26 62z" fill="#B87A33"/><path d="M60 120L125 63q22 18 20 49z" fill="#F7E3AC"/><path d="M126 56q30 22 26 62l-7-3q3-32-22-54z" fill="#7F4A1E"/>`+[[62,142],[76,150],[90,146]].map(([x,y])=>c(x,y,8,'#8B1E33')+c(x-2,y-2,3,'#C24A62')).join(''),
    torrija:()=>base()+el(104,110,56,40,'#D08A24')+re(56,72,88,56,14,'#8C4F1D',-12)+re(60,75,80,46,11,'#D49A4C',-12)+riega(30,30,(x,y)=>c(x,y,1.6,'#6E3713'))+`<path d="M70 84q30 24 60 2" stroke="#F3BE4B" stroke-width="6" fill="none" stroke-linecap="round" opacity=".85"/>`,
  };
  const f=t=='fino'?D.copa(0):t=='tinto'?D.copa(1):D[t]();
  return `<svg viewBox="0 0 200 200" aria-hidden="true">${f}</svg>`;
}

/* --- Carta --- */
const elegidos=new Set();const tabs=$('#tabs'),platos=$('#platos');
function pinta(cat){
  $$('button',tabs).forEach(b=>{const s=b.dataset.c==cat;b.setAttribute('aria-selected',s);b.tabIndex=s?0:-1});
  platos.innerHTML=CARTA[cat].map(p=>`<article class="plato tilt"><div class="foto">${p.foto?`<img src="${p.foto}" alt="${p.n}">`:dibujo(p.i)}</div>
   <h4 class="serif text-[1.7rem] font-semibold">${p.n}</h4><p class="suave mt-2 text-[15px]">${p.d}</p><p class="mt-3 text-sm font-semibold">${p.precio||'Precio en carta'}</p>
   <ul class="alerg" aria-label="Alérgenos">${(p.a.length?p.a:['Sin alérgenos en la receta base']).map(a=>`<li>${a}</li>`).join('')}</ul>
   <button class="anadir" data-p="${p.n}" aria-pressed="${elegidos.has(p.n)}"></button></article>`).join('');
  $$('.anadir').forEach(marca);inclina();
}
function marca(b){const s=elegidos.has(b.dataset.p);b.setAttribute('aria-pressed',s);b.innerHTML=`<i data-lucide="${s?'check':'plus'}"></i>${s?'Añadido a la mesa':'Añadir a la mesa'}`;iconos()}
function barra(){const n=elegidos.size;$('#barra').hidden=!n;$('#barra-t').textContent=n==1?'1 plato elegido':n+' platos elegidos'}
tabs.innerHTML=Object.keys(CARTA).map(c=>`<button role="tab" data-c="${c}">${c}</button>`).join('');
tabs.onclick=e=>e.target.dataset.c&&pinta(e.target.dataset.c);
tabs.onkeydown=e=>{const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(!d)return;const b=$$('button',tabs),n=b[(b.indexOf(document.activeElement)+d+b.length)%b.length];n.focus();n.click()};
platos.onclick=e=>{const b=e.target.closest('.anadir');if(!b)return;const p=b.dataset.p;elegidos.has(p)?elegidos.delete(p):elegidos.add(p);marca(b);barra()};

/* --- Inclinación 3D (solo con ratón) --- */
function inclina(){
  if(calma||!matchMedia('(hover:hover)').matches)return;
  $$('.tilt').forEach(c=>{if(c._t)return;c._t=1;
    c.addEventListener('pointermove',e=>{const r=c.getBoundingClientRect();c.style.transform=`rotateY(${((e.clientX-r.left)/r.width-.5)*14}deg) rotateX(${(.5-(e.clientY-r.top)/r.height)*10}deg)`});
    c.addEventListener('pointerleave',()=>c.style.transform='')});
}
pinta(Object.keys(CARTA)[0]);

/* --- Alojamientos --- */
$('#marco').innerHTML=CUARTOS.map((c,i)=>`<img src="${c.foto}" alt="${c.n}, recreación" class="${i?'':'on'}">`).join('');
$('#cuartos').innerHTML=CUARTOS.map((c,i)=>`<button class="cuarto" aria-pressed="${!i}"><span class="serif t3 block">${c.n}</span><span class="det suave max-w-[46ch]">${c.d}</span></button>`).join('');
$$('.cuarto').forEach((b,i)=>b.onclick=()=>{$$('.cuarto').forEach((x,j)=>x.setAttribute('aria-pressed',i==j));$$('#marco img').forEach((x,j)=>x.classList.toggle('on',i==j));$('#tipo').selectedIndex=i});
$('#tipo').innerHTML=CUARTOS.map(c=>`<option>${c.n}</option>`).join('');

/* --- Ubicación y contacto --- */
const ruta=(d,o)=>'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(d)+(o?'&origin='+encodeURIComponent(o):'');
$('[data-ruta]').href=ruta(NOVO.destino);
$('#verres').href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(NOVO.destino);
$('#distancias').innerHTML=LUGARES.map((l,i)=>`<details class="dist" name="dist" ${i?'':'open'}><summary><span class="serif">${l.v}</span><span class="text-lg font-semibold">${l.t}</span><i data-lucide="plus"></i></summary><div class="cuerpo"><p class="suave max-w-[50ch]">${l.d}</p><a class="enlace inline-block mt-3" target="_blank" rel="noopener" href="${ruta(l.q,NOVO.destino)}">Ver la ruta en Google Maps</a></div></details>`).join('');
$('#copiar').onclick=async e=>{const s=$('span',e.currentTarget);try{await navigator.clipboard.writeText('Avda. Federico García Lorca, 3, 41730 Las Cabezas de San Juan, Sevilla');s.textContent='Dirección copiada'}catch{s.textContent='No se pudo copiar'}setTimeout(()=>s.textContent='Copiar dirección',2200)};
$$('[data-c=horario]').forEach(e=>e.textContent=NOVO.horario);
$('#ftel').textContent=NOVO.telefono;$('#ftel').href='tel:+34'+NOVO.telefono.replace(/\D/g,'');
$('#fmail').innerHTML=NOVO.correo?`<a class="enlace" href="mailto:${NOVO.correo}">${NOVO.correo}</a>`:'<span class="s">Correo por añadir</span>';
$('#redes').innerHTML=[['Instagram',NOVO.instagram],['Facebook',NOVO.facebook]].map(([n,u])=>u?`<a class="enlace" target="_blank" rel="noopener" href="${u}">${n}</a>`:`<span class="s">${n} por añadir</span>`).join('');

/* --- Cabecera, menú, ambiente --- */
const cab=$('#cab'),menu=$('#menu');
const cierraMenu=()=>{cab.classList.remove('abierto');menu.setAttribute('aria-expanded',false);icono(menu,'menu')};
menu.onclick=()=>{const a=cab.classList.toggle('abierto');menu.setAttribute('aria-expanded',a);icono(menu,a?'x':'menu')};
$('#nav').onclick=e=>e.target.matches('a')&&cierraMenu();
addEventListener('keydown',e=>e.key=='Escape'&&cab.classList.contains('abierto')&&(cierraMenu(),menu.focus()));
function alBajar(){const p=$('#inicio');$('#barra').classList.toggle('fuera',scrollY<p.offsetHeight-innerHeight*.6);cab.classList.toggle('opaco',scrollY>innerHeight*.3);
  p.style.setProperty('--ve',Math.max(0,1-scrollY/(innerHeight*.5)));$('.texto',p).style.visibility=scrollY>innerHeight*.5?'hidden':'';}
addEventListener('scroll',alBajar,{passive:true});alBajar();
const espia=new IntersectionObserver(es=>es.forEach(e=>{const a=$(`#nav a[href="#${e.target.id}"]`);a&&(e.isIntersecting?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current'))}),{rootMargin:'-45% 0px -50%'});
$$('main section[id]').forEach(s=>espia.observe(s));
function ambiente(a){raiz.dataset.amb=a;const n=a=='noche',b=$('#amb'),t=n?'Cambiar a Día Andaluz':'Cambiar a Noche en la Terraza';icono(b,n?'sun':'moon');b.title=t;b.setAttribute('aria-label',t);try{localStorage.setItem('novo-amb',a)}catch{}dispatchEvent(new Event('ambiente'))}
$('#amb').onclick=()=>ambiente(raiz.dataset.amb=='dia'?'noche':'dia');
let guardado;try{guardado=localStorage.getItem('novo-amb')}catch{}if(guardado=='noche')ambiente('noche');

/* --- Contadores --- */
if(!calma)new IntersectionObserver((es,o)=>es.forEach(e=>{if(!e.isIntersecting)return;o.disconnect();const t0=performance.now();
  (function f(t){const k=Math.min(1,Math.max(0,(t-t0)/1300)),q=1-(1-k)**3;$$('[data-n]').forEach(x=>x.textContent=(x.dataset.n*q).toFixed(1).replace('.',','));k<1&&requestAnimationFrame(f)})(t0)}),{threshold:.6}).observe($('#notas'));

/* --- Reserva --- */
const dlg=$('#reserva'),form=$('#form'),f=form.elements;let modo='habitacion';
const iso=(d=0,b=new Date())=>{const x=new Date(b);x.setDate(x.getDate()+d);return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`};
const bonita=s=>new Date(s+'T12:00').toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
for(let h=NOVO.mesaDesde*2;h<=NOVO.mesaHasta*2;h++)f.hora.add(new Option(`${h>>1}:${h%2?'30':'00'}`));f.hora.value='14:00';
for(let i=1;i<=NOVO.maxComensales;i++)f.comensales.add(new Option(i,i,i==2,i==2));
f.entrada.min=f.fecha.min=iso();f.salida.min=iso(1);
f.entrada.onchange=()=>{if(!f.entrada.value)return;const s=iso(1,new Date(f.entrada.value+'T12:00'));f.salida.min=s;if(f.salida.value&&f.salida.value<s)f.salida.value=s};
function ponModo(m){modo=m;$$('[data-modo]').forEach(b=>b.setAttribute('aria-selected',b.dataset.modo==m));$$('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!=m)}
$$('[data-modo]').forEach(b=>b.onclick=()=>ponModo(b.dataset.modo));
function pintaSel(){$('#sel').innerHTML=elegidos.size?`<p class="text-sm font-semibold">Platos elegidos</p><p class="suave">${[...elegidos].join(', ')}</p>`:''}
const vista=ok=>{form.hidden=ok;$('#ok').hidden=!ok;$('#rt').textContent=ok?'Todo listo para enviar':'Tu reserva'};
$$('[data-reserva]').forEach(b=>b.onclick=()=>{cierraMenu();ponModo(b.dataset.reserva);pintaSel();vista(false);dlg.showModal()});
$$('[data-cerrar]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$$('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target==d){const r=d.getBoundingClientRect();(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)&&d.close()}}));
$('#editar').onclick=()=>vista(false);
$$('[data-legal]').forEach(b=>b.onclick=()=>{$('#lt').textContent=b.dataset.legal;$('#legal').showModal()});
function error(c,m){c.setAttribute('aria-invalid',!!m);const l=c.closest('label');let e=$('.error',l);if(!m){e&&e.remove();c.removeAttribute('aria-describedby');return}
  if(!e){e=document.createElement('span');e.className='error';e.id='e-'+c.name;if(c.type=='checkbox')e.style.gridColumn=2;l.append(e)}e.textContent=m;c.setAttribute('aria-describedby',e.id)}
form.oninput=e=>e.target.hasAttribute('aria-invalid')&&error(e.target,'');
form.onsubmit=e=>{
  e.preventDefault();const E=new Map();
  if(modo=='habitacion'){
    if(!f.entrada.value)E.set(f.entrada,'Elige el día de entrada.');else if(f.entrada.value<iso())E.set(f.entrada,'Elige una fecha a partir de hoy.');
    if(!f.salida.value)E.set(f.salida,'Elige el día de salida.');else if(f.entrada.value&&f.salida.value<=f.entrada.value)E.set(f.salida,'La salida debe ser posterior a la entrada.');
  }else{
    if(!f.fecha.value)E.set(f.fecha,'Elige el día.');else if(f.fecha.value<iso())E.set(f.fecha,'Elige una fecha a partir de hoy.');
    else if(f.fecha.value==iso()){const [h,m]=f.hora.value.split(':'),n=new Date();if(+h*60+ +m<=n.getHours()*60+n.getMinutes())E.set(f.hora,'Esa hora ya ha pasado.')}
  }
  if(f.nombre.value.trim().length<2)E.set(f.nombre,'Escribe tu nombre.');
  if(!/^\+?\d{9,15}$/.test(f.telefono.value.replace(/[\s().-]/g,'')))E.set(f.telefono,'Escribe un teléfono con al menos 9 cifras.');
  if(!f.acepto.checked)E.set(f.acepto,'Marca esta casilla para continuar.');
  [f.entrada,f.salida,f.fecha,f.hora,f.nombre,f.telefono,f.acepto].forEach(c=>error(c,E.get(c)||''));
  if(E.size)return E.keys().next().value.focus();
  const noches=Math.round((new Date(f.salida.value)-new Date(f.entrada.value))/864e5);
  const L=modo=='habitacion'?[['Alojamiento',f.tipo.value],['Entrada',bonita(f.entrada.value)+', desde las 12:00'],['Salida',bonita(f.salida.value)+', hasta las 12:00'],['Noches',noches],['Huéspedes',f.huespedes.value],['Desayuno',f.desayuno.checked?'Sí':'No']]
    :[['Fecha',bonita(f.fecha.value)],['Hora',f.hora.value],['Comensales',f.comensales.value],['Zona',f.zona.value],...(elegidos.size?[['Platos',[...elegidos].join(', ')]]:[])];
  L.push(['Nombre',f.nombre.value.trim()],['Teléfono',f.telefono.value.trim()]);if(f.notas.value.trim())L.push(['Notas',f.notas.value.trim()]);
  $('#res').replaceChildren(...L.map(([k,v])=>{const d=document.createElement('div'),a=document.createElement('dt'),b=document.createElement('dd');a.textContent=k;b.textContent=v;d.append(a,b);return d}));
  const as=modo=='habitacion'?'Solicitud de habitación':'Solicitud de mesa',txt=`${as} en NOVO\n`+L.map(([k,v])=>`${k}: ${v}`).join('\n');
  /* Para conectar un motor de reservas real, envía aquí los datos con fetch('/api/reservas',{method:'POST',body:JSON.stringify(Object.fromEntries(L))}) */
  $('#wa').href=`https://wa.me/${NOVO.demo?'':NOVO.whatsapp}?text=${encodeURIComponent(txt)}`;
  $('#ma').hidden=!NOVO.correo;$('#ma').href=`mailto:${NOVO.correo}?subject=${encodeURIComponent(as)}&body=${encodeURIComponent(txt)}`;
  vista(true);dlg.scrollTop=0;$('#ok').focus({preventScroll:true});
};
inclina();iconos();

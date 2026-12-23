/* Escena 3D. Va aparte: si falla la carga o no hay WebGL, la web sigue con la imagen fija */
import * as T from 'three';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
const lienzo=document.getElementById('escena'),raiz=document.documentElement;
const movil=matchMedia('(max-width:820px)').matches||matchMedia('(pointer:coarse)').matches;
const calma=matchMedia('(prefers-reduced-motion:reduce)').matches;
const r=new T.WebGLRenderer({canvas:lienzo,alpha:false,antialias:!movil||devicePixelRatio<2,powerPreference:'high-performance'});
let dpr=Math.min(devicePixelRatio,movil?1.5:2);
r.setPixelRatio(dpr);r.toneMapping=T.ACESFilmicToneMapping;r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.shadowMap.autoUpdate=false;
const S=new T.Scene(),cam=new T.PerspectiveCamera(42,1,.1,160);
const pm=new T.PMREMGenerator(r);S.environment=pm.fromScene(new RoomEnvironment(),.04).texture;
S.fog=new T.Fog(0xf0dfc4,28,90);
let sem=11;const az=()=>(sem=(sem*16807)%2147483647)/2147483647;

/* Materiales */
const mats=[];
function mat(c,rug=.9,met=0,e=.35){const m=new T.MeshStandardMaterial({color:c,roughness:rug,metalness:met});m.userData.e=e;mats.push(m);return m}
function lienzoTex(n,f,rx,ry){const c=document.createElement('canvas');c.width=c.height=n;f(c.getContext('2d'),n);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=8;return t}
const cal=mat(0xf6efe2,.95),calOsc=mat(0xe2cfb0,.95),terra=mat(0xb5613f,.32,0,.6),laton=mat(0xe3b05c,.3,.72,1.5),oliva=mat(0x47532b,.3,0,.6),madera=mat(0x7a4e2c,.7),lino=mat(0xfbf6ec,1),barro=mat(0xa85a3a,.85),loza=mat(0xfffaf0,.25,0,.6),hojaM=mat(0x76874d,.8),vino=mat(0x5b1020,.1,0,.8),tejido=mat(0x9aa06f,1),tierra=mat(0xb56d4e,1);
cal.bumpMap=lienzoTex(256,(g,n)=>{g.fillStyle='#888';g.fillRect(0,0,n,n);for(let i=0;i<2600;i++){const v=110+az()*60|0;g.fillStyle=`rgba(${v},${v},${v},.35)`;g.beginPath();g.arc(az()*n,az()*n,1+az()*7,0,7);g.fill()}},.5,.5);cal.bumpScale=1.2;
const vidrio=new T.MeshStandardMaterial({color:0xffffff,roughness:.04,transparent:true,opacity:.22,side:T.DoubleSide});vidrio.userData.e=1;mats.push(vidrio);
const bombilla=new T.MeshStandardMaterial({color:0xfff1d0,emissive:0xffb95e,emissiveIntensity:.2});
/* Azulejo hidráulico para el comedor */
const suelo=mat(0xffffff,.55);suelo.map=lienzoTex(256,(g,n)=>{g.fillStyle='#ead9bb';g.fillRect(0,0,n,n);const h=n/2;for(const[x,y]of[[0,0],[h,h],[h,0],[0,h]]){const a=(x+y)%n==0;g.save();g.translate(x,y);g.fillStyle=a?'#b4694a':'#4b5631';g.beginPath();g.moveTo(h/2,6);g.quadraticCurveTo(h*.58,h*.42,h-6,h/2);g.quadraticCurveTo(h*.58,h*.58,h/2,h-6);g.quadraticCurveTo(h*.42,h*.58,6,h/2);g.quadraticCurveTo(h*.42,h*.42,h/2,6);g.fill();g.strokeStyle='#cbb68f';g.lineWidth=2;g.strokeRect(0,0,h,h);g.restore()}},6,6);
const tabla=mat(0xffffff,.7);tabla.map=lienzoTex(512,(g,n)=>{for(let i=0;i<8;i++){const l=48+az()*10;g.fillStyle=`hsl(28 40% ${l}%)`;g.fillRect(0,i*n/8,n,n/8);g.strokeStyle='rgba(60,30,10,.12)';for(let k=0;k<7;k++){const y=i*n/8+az()*n/8;g.beginPath();g.moveTo(0,y);g.bezierCurveTo(n/3,y+4,n/1.5,y-4,n,y);g.stroke()}g.fillStyle='rgba(40,20,8,.6)';g.fillRect(0,i*n/8,n,2)}},3,4);

/* Ayudas */
const pon=(g,m,x=0,y=0,z=0,p=S)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;p.add(o);return o};
const caja=(a,b,c,m,x,y,z,p)=>pon(new T.BoxGeometry(a,b,c),m,x,y,z,p);
const torno=(pts,m,x,y,z,p,n=40)=>pon(new T.LatheGeometry(pts.map(q=>new T.Vector2(...q)),n),m,x,y,z,p);
const ext=(s,d,m,b=.03)=>{const g=new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:b>0,bevelSize:b,bevelThickness:b,bevelSegments:3,curveSegments:40});g.translate(0,0,-d/2);return new T.Mesh(g,m)};
function muro(w,h,arcos,m,x,z,d=.6,ry=0){ // arcos: [centro, ancho, alto recto, base]
  const s=new T.Shape([new T.Vector2(-w/2,0),new T.Vector2(w/2,0),new T.Vector2(w/2,h),new T.Vector2(-w/2,h)]);
  for(const[c,a,b,y0=.01]of arcos){const q=new T.Path();q.moveTo(c-a/2,y0);q.lineTo(c-a/2,b);q.absarc(c,b,a/2,Math.PI,0,true);q.lineTo(c+a/2,y0);q.closePath();s.holes.push(q)}
  const o=ext(s,d,m,0);o.position.set(x,0,z);o.rotation.y=ry;o.castShadow=o.receiveShadow=true;S.add(o);return o}
function olivo(x,z,k=1){const g=new T.Group();g.position.set(x,0,z);g.scale.setScalar(k);S.add(g);
  torno([[0,0],[.42,0],[.55,.7],[.6,.75],[.52,.78],[.48,.7],[0,.7]],barro,0,0,0,g);
  const t=new T.CatmullRomCurve3([[0,.6,0],[.1,1.1,.05],[-.08,1.6,0],[.1,2.2,.05]].map(v=>new T.Vector3(...v)));pon(new T.TubeGeometry(t,20,.09,8),madera,0,0,0,g);
  const n=movil?420:900,h=new T.InstancedMesh(new T.SphereGeometry(1,5,4),hojaM,n),o=new T.Object3D(),co=new T.Color();
  for(let i=0;i<n;i++){const c=[[0,2.6,0,.8],[.5,2.2,.2,.55],[-.5,2.35,-.1,.6],[.1,2.95,-.2,.5]][i%4],a=az()*6.28,b=Math.acos(2*az()-1),q=c[3]*Math.cbrt(az());o.position.set(c[0]+q*Math.sin(b)*Math.cos(a),c[1]+q*Math.cos(b)*.8,c[2]+q*Math.sin(b)*Math.sin(a));o.rotation.set(az()*6,az()*6,az()*6);o.scale.set(.095,.012,.028);o.updateMatrix();h.setMatrixAt(i,o.matrix);h.setColorAt(i,co.setHSL(.2+az()*.04,.2+az()*.12,.42+az()*.3))}
  h.castShadow=true;g.add(h);return g}

/* 1. PATIO: agua, arcos y escultura NOVO */
muro(26,7.4,[[0,3.4,2.9],[-5.6,2.5,2.5],[5.6,2.5,2.5],[-9.9,2.5,2.5],[9.9,2.5,2.5],[-3.1,.8,5.75,5],[3.1,.8,5.75,5],[-7.75,.8,5.75,5],[7.75,.8,5.75,5]],cal,0,-4.4,.9);
for(const x of[-7.75,-3.1,3.1,7.75])caja(1.15,.1,1.15,barro,x,4.95,-4.4);caja(26.2,.09,1.02,calOsc,0,4.62,-4.4);
caja(26.5,.28,1.3,calOsc,0,7.5,-4.4);
for(const x of[-9.9,-5.6,5.6,9.9])caja(2.5,.12,1,barro,x,.0,-4.4);
muro(18,5.6,[[-4,2.4,2.2],[1,2.4,2.2]],cal,-9.5,3.6,.7,Math.PI/2);muro(18,5.6,[[-1,2.4,2.2],[4,2.4,2.2]],cal,9.5,3.6,.7,Math.PI/2);
const esc=new T.Group();S.add(esc);caja(4.1,.42,1.5,calOsc,0,.02,0,esc);
const forma=a=>{const s=new T.Shape();a.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();return s};
const aro=()=>{const s=new T.Shape();s.absarc(.8,.8,.8,0,Math.PI*2);const h=new T.Path();h.absarc(.8,.8,.43,0,Math.PI*2,true);s.holes.push(h);return s};
const N=forma([[0,0],[.42,0],[.42,.9],[1.16,0],[1.6,0],[1.6,1.6],[1.18,1.6],[1.18,.7],[.44,1.6],[0,1.6]]),V=forma([[0,1.6],[.46,1.6],[.8,.6],[1.14,1.6],[1.6,1.6],[1.04,0],[.56,0]]);
[[N,terra,-1.7,2,.7],[aro(),laton,.1,2,.5],[V,laton,-1.7,.27,.5],[aro(),oliva,.1,.27,.7]].forEach(([s,m,x,y,d])=>{const o=ext(s,d,m,.045);o.position.set(x,y,0);o.castShadow=o.receiveShadow=true;esc.add(o)});
olivo(-4,-2.4,1.35);olivo(4.4,-2.2,1.15);
const agua=new Reflector(new T.PlaneGeometry(19,18),{textureWidth:movil?512:1024,textureHeight:movil?512:1024,clipBias:.003,shader:{name:'agua',uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null},t:{value:0},tinte:{value:new T.Color()},n:{value:0}},
 vertexShader:`uniform mat4 textureMatrix;varying vec4 vU;varying vec3 vW;void main(){vU=textureMatrix*vec4(position,1.);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:`uniform sampler2D tDiffuse;uniform float t;uniform vec3 tinte;uniform float n;varying vec4 vU;varying vec3 vW;
 void main(){vec2 p=vW.xz;float a=sin(p.x*2.1+t*.7+sin(p.y*1.3-t*.4)*1.6),b=sin(p.y*3.4-t*.9+sin(p.x*1.7+t*.5)*1.4),c=sin(length(p)*7.-t*2.)*exp(-length(p)*.35);
 vec4 u=vU;u.xy+=vec2(a+c,b+c)*.0065*u.w;vec3 k=texture2DProj(tDiffuse,u).rgb;vec3 v=normalize(cameraPosition-vW);float f=mix(.42,.92,pow(1.-v.y,2.));
 float br=smoothstep(.93,1.,a*b)*.12*(1.-n);gl_FragColor=vec4(mix(tinte,k,f)+br,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`}});
agua.rotation.x=-Math.PI/2;agua.position.set(0,.03,5);S.add(agua);

/* 2. COMEDOR */
pon(new T.PlaneGeometry(14,16),suelo,0,.0,-12.8).rotation.x=-Math.PI/2;
muro(16,5.2,[[-4.2,2.2,2,.9],[0,2.2,2,.9],[4.2,2.2,2,.9]],cal,-7,-12.8,.6,Math.PI/2);muro(16,5.2,[[-4.2,2.2,2,.9],[0,2.2,2,.9],[4.2,2.2,2,.9]],cal,7,-12.8,.6,Math.PI/2);
muro(14.6,6,[[0,2.8,2.5],[-4.6,1.8,2,.8],[4.6,1.8,2,.8]],calOsc,0,-20.8,.6);
for(let i=0;i<13;i++)caja(14.6,.24,.2,madera,0,4.9,-5.6-i*1.2);
const mesa=new T.Group();mesa.position.set(0,0,-13);S.add(mesa);
caja(2,.12,7.4,madera,0,1.02,0,mesa);for(const x of[-.75,.75])for(const z of[-3.2,3.2])caja(.13,1,.13,madera,x,.5,z,mesa);
caja(.7,.012,7.8,lino,0,1.088,0,mesa);
const copa=(x,z,k)=>{torno([[0,0],[.075,0],[.075,.008],[.01,.02],[.01,.14],[.06,.2],[.075,.29],[.06,.36]],vidrio,x,1.09,z,mesa,24);if(k)torno([[0,.15],[.056,.2],[.068,.26],[0,.26]],vino,x,1.09,z,mesa,24)};
for(const z of[-2.8,-1.4,0,1.4,2.8])for(const s of[-1,1]){
  torno([[0,0],[.18,0],[.3,.03],[.31,.04],[.18,.02],[0,.02]],loza,s*.66,1.085,z,mesa,48);torno([[0,0],[.1,0],[.19,.07],[.18,.07],[.09,.015],[0,.015]],s>0?terra:oliva,s*.66,1.107,z,mesa,40);copa(s*.42,z-.34,s*z<=0);
  const q=new T.Group();q.position.set(s*1.45,0,z);q.rotation.y=-s*Math.PI/2;mesa.add(q);caja(.48,.05,.46,tejido,0,.62,0,q);for(const a of[-.2,.2])for(const b of[-.19,.19])caja(.04,.62,.04,madera,a,.31,b,q);
  for(const a of[-.21,.21])caja(.04,.66,.04,madera,a,.95,.2,q);caja(.44,.12,.03,madera,0,1.22,.2,q);caja(.44,.07,.03,madera,0,1.0,.2,q)}
for(const z of[-2.1,.7]){torno([[0,0],[.13,0],[.18,.16],[.07,.34],[.09,.4]],barro,0,1.09,z,mesa);for(let i=0;i<34;i++){const a=az()*6.28,o=pon(new T.SphereGeometry(1,5,4),hojaM,Math.cos(a)*az()*.26,1.55+az()*.35,z+Math.sin(a)*az()*.26,mesa);o.scale.set(.075,.01,.022);o.rotation.set(az()*6,az()*6,az()*6)}}
for(let i=0;i<9;i++)pon(new T.SphereGeometry(.07,16,12),i%2?terra:oliva,-.1+az()*.2,1.17+az()*.05,1.9+az()*.35,mesa);
const luces=[];
for(const z of[-10.6,-13,-15.4]){torno([[.04,.3],[.09,.28],[.34,.02],[.36,0],[.33,.01],[.08,.25]],laton,0,2.75,z);pon(new T.SphereGeometry(.085,16,12),bombilla,0,2.82,z);pon(new T.CylinderGeometry(.008,.008,1.8,6),madera,0,3.95,z)}
olivo(-5.2,-18.6,1.2);olivo(5.2,-18.6,1.3);olivo(5.6,-7,1);

/* 3. APARTAMENTO */
pon(new T.PlaneGeometry(13,13),tabla,0,0,-27.4).rotation.x=-Math.PI/2;
muro(13,5,[],cal,-5.6,-27.3,.5,Math.PI/2);muro(13,5,[[2.6,2,2.1,.9]],cal,5.6,-27.3,.5,Math.PI/2);
muro(11.6,5,[[1.9,3.6,2.1]],cal,0,-33.6,.5);
for(let i=0;i<9;i++)caja(11.4,.14,.1,madera,0,4.7,-25.2-i*.95);
const cama=new T.Group();cama.position.set(-3.6,0,-29.6);cama.rotation.y=Math.PI/2;S.add(cama);
const cab=new T.Shape();cab.moveTo(-1.35,0);cab.lineTo(-1.35,1.2);cab.absarc(0,1.2,1.35,Math.PI,0,true);cab.lineTo(1.35,0);const cb=ext(cab,.14,barro,.03);cb.position.set(0,.05,-1.5);cb.castShadow=true;cama.add(cb);
const blando=(w,h,d,m,x,y,z)=>{const s=new T.Shape(),q=.1;s.moveTo(-w/2+q,-d/2);s.lineTo(w/2-q,-d/2);s.quadraticCurveTo(w/2,-d/2,w/2,-d/2+q);s.lineTo(w/2,d/2-q);s.quadraticCurveTo(w/2,d/2,w/2-q,d/2);s.lineTo(-w/2+q,d/2);s.quadraticCurveTo(-w/2,d/2,-w/2,d/2-q);s.lineTo(-w/2,-d/2+q);s.quadraticCurveTo(-w/2,-d/2,-w/2+q,-d/2);const g=new T.ExtrudeGeometry(s,{depth:h-.12,bevelSize:.06,bevelThickness:.06,bevelSegments:5});g.rotateX(-Math.PI/2);return pon(g,m,x,y,z,cama)};
caja(2.1,.26,2.7,madera,0,.17,0,cama);blando(2,.34,2.6,lino,0,.36,0);blando(2.1,.2,1.5,tejido,0,.62,.55);blando(2.12,.12,.4,lino,0,.76,-.25);
for(const x of[-.5,.5]){const p=blando(.8,.24,.46,lino,x,.76,-.95);p.rotation.x=.5;const c=blando(.5,.18,.32,x<0?terra:barro,x*.8,.86,-.62);c.rotation.x=.7}
for(const z of[-31.3,-27.9]){pon(new T.CylinderGeometry(.26,.26,.5,32),madera,-4.7,.25,z);torno([[0,0],[.1,0],[.13,.12],[.04,.28],[0,.28]],loza,-4.7,.5,z);torno([[.1,.3],[.2,0]],bombilla,-4.7,.76,z)}
/* zona de estar y balcón */
const sofa=new T.Group();sofa.position.set(4.35,0,-25.4);sofa.rotation.y=-Math.PI/2;S.add(sofa);const cj=(...a)=>{const o=blando(...a);sofa.add(o);return o};
cj(2.5,.36,.95,tejido,0,.14,0);cj(2.5,.55,.24,tejido,0,.5,-.4);cj(.24,.32,.95,tejido,-1.2,.42,0);cj(.24,.32,.95,tejido,1.2,.42,0);cj(.45,.14,.4,terra,-.7,.62,-.1).rotation.x=.9;
pon(new T.CylinderGeometry(.48,.48,.05,48),madera,2.7,.42,-25.4);pon(new T.CylinderGeometry(.05,.2,.4,24),laton,2.7,.2,-25.4);torno([[0,0],[.1,0],[.14,.12],[.05,.24]],terra,2.75,.44,-25.3);
const alf=pon(new T.CylinderGeometry(1.5,1.5,.02,64),calOsc,2.2,.012,-25.6);alf.scale.x=1.1;
caja(5,.2,2,barro,1.9,-.09,-34.7);for(let i=0;i<=22;i++)caja(.025,1,.025,oliva,-.4+i*.21,.5,-35.6);caja(4.7,.05,.07,oliva,1.9,1.02,-35.6);
olivo(4.2,-32.4,.85);
const arte=(w,h,x,y,z,ry,a,b)=>{const g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;S.add(g);caja(w,h,.06,madera,0,0,0,g);caja(w-.1,h-.1,.02,lino,0,0,.035,g);
  const s=new T.Shape();s.moveTo(-w*.24,-h*.3);s.lineTo(-w*.24,h*.05);s.absarc(0,h*.05,w*.24,Math.PI,0,true);s.lineTo(w*.24,-h*.3);const o=ext(s,.01,a,0);o.position.z=.05;g.add(o);const c=pon(new T.CylinderGeometry(w*.12,w*.12,.012,40),b,w*.12,h*.1,.06,g);c.rotation.x=Math.PI/2};
arte(1.5,2,-1.9,2.2,-33.3,0,oliva,terra);arte(1.2,1.6,5.3,2.35,-26.1,-Math.PI/2,terra,laton);arte(1.2,1.6,5.3,2.35,-24.6,-Math.PI/2,oliva,barro);
pon(new T.CylinderGeometry(.02,.02,2,10),laton,4.6,1,-27.1);pon(new T.CylinderGeometry(.2,.2,.03,32),laton,4.6,.02,-27.1);torno([[.14,.34],[.28,0]],bombilla,4.6,1.85,-27.1);
/* pueblo */
const t0=caja(120,1,60,tierra,0,-6,-70);t0.castShadow=false;
for(let i=0;i<70;i++){const h=2+az()*4,w=2.4+az()*3,x=(az()-.5)*62,z=-44-az()*44;caja(w,h,2.4+az()*3,az()>.25?cal:calOsc,x,-5.5+h/2+(-z-44)*.055,z);if(i%2){const c=pon(new T.ConeGeometry(w*.75,.9,4),barro,x,-5.05+h+(-z-44)*.055,z);c.rotation.y=Math.PI/4}}
caja(2.2,11,2.2,cal,6,0,-66);pon(new T.ConeGeometry(1.7,3.4,4),barro,6,7.2,-66).rotation.y=Math.PI/4;

/* Luz */
const hemi=new T.HemisphereLight(),sol=new T.DirectionalLight();S.add(hemi,sol,sol.target);
sol.position.set(16,21,4);sol.target.position.set(0,0,-12);sol.castShadow=true;Object.assign(sol.shadow.camera,{left:-27,right:27,top:22,bottom:-22,near:1,far:80});sol.shadow.mapSize.setScalar(movil?2048:4096);sol.shadow.bias=-.0004;sol.shadow.normalBias=.04;
const pl=(x,y,z,i,d)=>{const l=new T.PointLight(0xffa850,0,d,1.6);l.position.set(x,y,z);l.userData.i=i;S.add(l);luces.push(l)};
pl(0,1,1.9,14,14);pl(0,3.2,-6.4,22,16);pl(0,2.4,-11.4,16,12);pl(0,2.4,-15.2,16,12);pl(-4,1.5,-29.6,14,13);pl(3.4,2.4,-26.4,9,10);
const cielo=new T.Mesh(new T.SphereGeometry(140,32,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{a:{value:new T.Color()},b:{value:new T.Color()}},vertexShader:'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 a,b;varying vec3 p;void main(){gl_FragColor=vec4(mix(b,a,smoothstep(-.02,.55,p.y)),1.);\n#include <colorspace_fragment>\n}'}));S.add(cielo);
const pts=(n,f,t,c)=>{const a=new Float32Array(n*3);for(let i=0;i<n;i++)a.set(f(),i*3);const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(a,3));const p=new T.Points(g,new T.PointsMaterial({color:c,size:t,transparent:true,depthWrite:false,fog:false}));S.add(p);return p};
const polvo=pts(movil?160:380,()=>[(az()-.5)*13,az()*4.6,10-az()*42],.028,0xe0ac52);
const estrellas=pts(500,()=>{const a=az()*6.28,y=.08+az()*.9,q=Math.sqrt(1-y*y);return[Math.cos(a)*q*130,y*130,Math.sin(a)*q*130]},.5,0xfff2d8);
/* Láminas de luz */
const lam=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{k:{value:0}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float k;varying vec2 u;void main(){float a=smoothstep(0.,.3,u.x)*smoothstep(1.,.7,u.x)*smoothstep(0.,.5,u.y)*smoothstep(1.,.9,u.y);gl_FragColor=vec4(1.,.8,.5,a*k);}'});
for(const z of[-8.6,-12.8,-17])for(const d of[-.4,0,.4]){const o=new T.Mesh(new T.PlaneGeometry(1.7,7),lam);o.position.set(4.1,1.9,z+d);o.rotation.set(0,0,-1);S.add(o)}

/* Ambiente día/noche */
const C=(a,b)=>[new T.Color(a),new T.Color(b)];
const P={sol:C(0xffdcae,0x93abd8),h1:C(0xfff3df,0x33456b),h2:C(0xd6a77c,0x3a2418),c1:C(0x8fb9cf,0x0d1526),c2:C(0xf6e4c8,0x3b3a4c),ag:C(0x6f8f87,0x0a1210)};
const mez=(o,k,n)=>o.copy(P[k][0]).lerp(P[k][1],n),L=(a,b,n)=>a+(b-a)*n;
let noche=raiz.dataset.amb=='noche'?1:0;
function ilumina(n){
  mez(sol.color,'sol',n);sol.intensity=L(3.5,.55,n);mez(hemi.color,'h1',n);mez(hemi.groundColor,'h2',n);hemi.intensity=L(1.15,.5,n);
  mez(cielo.material.uniforms.a.value,'c1',n);mez(cielo.material.uniforms.b.value,'c2',n);mez(S.fog.color,'c2',n);mez(agua.material.uniforms.tinte.value,'ag',n);agua.material.uniforms.n.value=n;
  luces.forEach(l=>l.intensity=l.userData.i*n);bombilla.emissiveIntensity=L(.25,3.2,n);estrellas.material.opacity=n;polvo.material.opacity=L(.75,.9,n);lam.uniforms.k.value=L(.1,.015,n);
  mats.forEach(m=>m.envMapIntensity=m.userData.e*L(1,.28,n));r.toneMappingExposure=L(.92,1.05,n)}

/* Recorridos de cámara, uno por ventana */
const cv=a=>new T.CatmullRomCurve3(a.map(v=>new T.Vector3(...v)));
const REC={
  patio:[cv([[0,2.3,11.6],[-1.6,2.1,7],[-3.1,1.9,1.2],[-.7,1.9,-3.6],[0,1.95,-6]]),cv([[0,2,0],[.2,1.9,-1],[-.2,1.9,-6],[0,1.7,-13],[0,1.5,-14]])],
  comedor:[cv([[-3.6,2.5,-6.6],[-2.6,2.1,-9.4],[-1.7,1.75,-12.2]]),cv([[.4,1.1,-13],[.5,1.1,-14],[.7,1.1,-15.6]])],
  cuarto:[cv([[2.6,2.1,-21.6],[2.2,1.9,-24.6],[1.9,1.75,-29]]),cv([[-1.6,1.1,-30],[-.4,1.2,-32],[2,1.2,-40]])]};
const vent=[...document.querySelectorAll('[data-escena]')];
let mx=0,my=0,sx=0,sy=0,prog=null,cual='',pausa=calma,sucio=true,ult=0,lentos=0;const v1=new T.Vector3(),v2=new T.Vector3();
addEventListener('pointermove',e=>{if(e.pointerType=='mouse'){mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5}},{passive:true});
let W=0,H=0;
function mide(){const w=lienzo.clientWidth,h=lienzo.clientHeight;if(w==W&&h==H)return;W=w;H=h;r.setSize(w,h,false);cam.aspect=w/h;cam.fov=w<h?60:44;sucio=true}
addEventListener('resize',mide);addEventListener('scroll',()=>sucio=true,{passive:true});addEventListener('ambiente',()=>sucio=true);
function activa(){let b=null,m=0;for(const e of vent){const q=e.getBoundingClientRect(),v=Math.min(q.bottom,innerHeight)-Math.max(q.top,0);if(v>m){m=v;const pat=e.dataset.escena=='patio';b=[e.dataset.escena,pat?-q.top/(q.height-innerHeight*.2):(innerHeight-q.top)/(q.height+innerHeight)]}}return b}
function camara(n,p){const[a,b]=REC[n];p=Math.min(1,Math.max(0,p));a.getPoint(p,v1);b.getPoint(p,v2);const am=pausa?0:1;v1.x+=sx*.9*am;v1.y-=sy*.45*am;cam.position.copy(v1);cam.lookAt(v2);
  const k=n=='patio'?1-Math.min(1,p*2.6):0;if(W<H)cam.setViewOffset(W,H,0,H*.2*k,W,H);else cam.setViewOffset(W,H,-W*.225*k,0,W,H)}
function pinta(t){agua.material.uniforms.t.value=t;agua.visible=cual=='patio';r.render(S,cam)}
function bucle(ms){requestAnimationFrame(bucle);const dt=Math.min(.1,(ms-ult)/1000);const real=ms-ult;ult=ms;
  const a=activa();if(!a||document.hidden)return;
  const obj=raiz.dataset.amb=='noche'?1:0,cambia=Math.abs(obj-noche)>.002;
  if(pausa&&!sucio&&!cambia)return;sucio=false;
  if(cambia)noche=pausa?obj:noche+(obj-noche)*Math.min(1,dt*3);else noche=obj;ilumina(noche);
  if(cual!=a[0]){cual=a[0];prog=a[1]}
  prog=pausa?({patio:0,comedor:.5,cuarto:.75})[cual]:prog+(a[1]-prog)*Math.min(1,dt*7);sx+=(mx-sx)*Math.min(1,dt*3);sy+=(my-sy)*Math.min(1,dt*3);
  if(!pausa){polvo.position.y=Math.sin(ms*.0003)*.25;polvo.rotation.z=Math.sin(ms*.0001)*.02}
  camara(cual,prog);pinta(pausa?2:ms/1000);
  if(!pausa&&real<200){lentos=real>30?lentos+1:Math.max(0,lentos-1);if(lentos>45&&dpr>.8){dpr=Math.max(.8,dpr*.8);r.setPixelRatio(dpr);W=0;mide();lentos=0}}}
const boton=document.getElementById('b3d');
function rotulo(){const t=pausa?'Activar efectos 3D':'Pausar efectos 3D';boton.setAttribute('aria-pressed',pausa);boton.setAttribute('aria-label',t);boton.title=t;boton.innerHTML=`<i data-lucide="${pausa?'play':'pause'}"></i>`;window.lucide&&lucide.createIcons()}
boton.onclick=()=>{pausa=!pausa;sucio=true;rotulo()};
lienzo.addEventListener('webglcontextlost',e=>{e.preventDefault();raiz.classList.remove('con3d');boton.hidden=true});
mide();ilumina(noche);S.updateMatrixWorld(true);r.shadowMap.needsUpdate=true;rotulo();boton.hidden=false;raiz.classList.add('con3d');
requestAnimationFrame(bucle);

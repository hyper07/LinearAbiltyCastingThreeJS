import * as THREE from "three";
// Procedural Gwanghwamun (광화문), not Sungnyemun.
//
// Kickrani's Gwanghwamun Gate (skyline.js palace()): the user's own model (gwanghwamun.js at the repo root),
// copied in as it is but for what a whole city needs: `opts.ground` false leaves out its pavement slab (it would
// lie over the streets), `opts.lights` false its eight point lights (each one a cost on every surface in the
// city), the planters' and tunnels' materials made once (so the gate merges into a handful of draws), and the
// signboard's painted face only where there is a page to paint it on. skyline.js turns it to face south.
// Front faces -Z. Traditional sign reads right-to-left 光化門;
// the visible left-to-right glyph placement is 門化光.

const mat=(c,r=.88)=>new THREE.MeshStandardMaterial({color:c,roughness:r});
const M={
 stone:mat("#d4cbbb"), stone2:mat("#bcb3a2"), mortar:mat("#988e7f"),
 roof:mat("#20262d"), tile:mat("#343a40"), cream:mat("#e8dfcc"),
 red:mat("#913025"), green:mat("#1b654e"), teal:mat("#286e70"),
 blue:mat("#315c77"), gold:mat("#c6a15e"), wood:mat("#74402c"),
 door:mat("#8b3b27"), dark:mat("#17191b"), pavement:mat("#55545a"),
 tunnel:mat("#29201b"), planter:mat("#292d30"), soil:mat("#3d3025"), leaf:mat("#405534"), leaf2:mat("#596c3c")
};
function box(p,w,h,d,m,x,y,z){
 const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);
 o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;p.add(o);return o;
}
function cyl(p,rt,rb,h,m,x,y,z,n=12){
 const o=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,n),m);
 o.position.set(x,y,z);o.castShadow=true;p.add(o);return o;
}
function beam(p,a,b,r,m){
 const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),v=B.clone().sub(A);
 const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,v.length(),8),m);
 o.position.copy(A.add(B).multiplyScalar(.5));
 o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());p.add(o);return o;
}
function roof(p,w,d,y,z){
 const g=new THREE.Group();p.add(g);const nx=48,nz=24,pos=[],ind=[];
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
  const u=i/nx,v=j/nz,x=(u-.5)*w,zz=(v-.5)*d;
  const ex=Math.abs(2*u-1),ez=Math.abs(2*v-1),e=Math.max(ex,ez);
  pos.push(x,.12+.42*e*e+.18*ex**5+.08*ez**5,zz);
 }
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const a=j*(nx+1)+i,b=a+1,c=a+nx+1;
  ind.push(a,c,b,b,c,c+1);
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
 geo.setIndex(ind);geo.computeVertexNormals();
 const shell=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:"#20262d",roughness:.95,side:THREE.DoubleSide}));
 shell.position.set(0,y,z);shell.castShadow=true;g.add(shell);
 // Individual curved tile ribs.
 for(let i=-23;i<=23;i++){
  const x=i*w/49,pts=[];
  for(let j=0;j<=18;j++){
   const v=j/18,ex=Math.abs(2*x/w),ez=Math.abs(2*v-1),e=Math.max(ex,ez);
   pts.push(new THREE.Vector3(x,y+.14+.42*e*e+.18*ex**5+.08*ez**5,z+(v-.5)*d*.985));
  }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),28,.012,4,false),M.tile));
 }
 box(g,w+.1,.13,.16,M.cream,0,y+.17,z-d/2);
 box(g,w+.1,.13,.16,M.cream,0,y+.17,z+d/2);
 for(const sx of [-1,1])for(const sz of [-1,1]){
  beam(g,[sx*w*.39,y+.18,z+sz*d*.4],[sx*w*.53,y+.68,z+sz*d*.52],.05,M.wood);
  cyl(g,.06,.08,.13,M.dark,sx*w*.53,y+.72,z+sz*d*.52,8);
 }
 box(g,w*.72,.1,.13,M.dark,0,y+.61,z);
 return g;
}
function paintBand(p,w,y,z){
 box(p,w,.3,.24,M.green,0,y,z);
 box(p,w,.05,.28,M.red,0,y-.17,z);
 for(let i=0;i<Math.floor(w/.32);i++){
  const x=-w/2+(i+.5)*w/Math.floor(w/.32);
  box(p,.18,.16,.04,i%2?M.teal:M.blue,x,y,z-.14);
  box(p,.09,.04,.05,M.gold,x,y,z-.17);
  box(p,.13,.1,.18,M.red,x,y-.25,z);
  box(p,.27,.07,.18,M.green,x,y-.32,z);
 }
}
function tier(p,w,d,base,upper=false){
 const g=new THREE.Group();p.add(g);const h=upper?1.2:1.5,cw=w*.8,cd=d*.7;
 box(g,w*.86,.2,d*.78,M.wood,0,base,0);
 for(let i=0;i<9;i++){
  const x=-cw/2+i*cw/8;
  for(let j=0;j<3;j++){
   const z=-cd/2+j*cd/2;
   cyl(g,.12,.15,h,M.red,x,base+.12+h/2,z,14);
   cyl(g,.16,.16,.09,M.gold,x,base+.2,z);
   box(g,.38,.1,.28,M.green,x,base+h+.12,z);
   box(g,.27,.08,.36,M.teal,x,base+h+.22,z);
  }
 }
 paintBand(g,w*.86,base+h+.36,-cd/2);paintBand(g,w*.86,base+h+.36,cd/2);
 box(g,.2,.25,cd,M.green,-cw/2,base+h+.36,0);
 box(g,.2,.25,cd,M.green,cw/2,base+h+.36,0);
 roof(g,w,d,base+h+.43,0);
}
function archOpening(p,x,z,w,h,depth){
 const r=w/2,spring=h-r;
 // Piers and lintel frame an open arched passage.
 box(p,(18-w)/2,spring,depth,M.stone,x-(18+w)/4,spring/2,z);
 box(p,(18-w)/2,spring,depth,M.stone,x+(18+w)/4,spring/2,z);
 box(p,w,.42,depth,M.stone,x,h+.21,z);
 // Stone voussoirs around semicircular crown.
 for(let i=0;i<=24;i++){
  const a=Math.PI*i/24;
  const b=box(p,.22,.28,depth+.07,M.stone2,x+Math.cos(a)*r,spring+Math.sin(a)*r,z);
  b.rotation.z=-a+Math.PI/2;
 }
 // Recessed dark tunnel, with arched wooden double doors.
 const shape=new THREE.Shape();shape.moveTo(-r,0);shape.lineTo(r,0);shape.lineTo(r,spring);
 shape.absarc(0,spring,r,0,Math.PI,false);shape.lineTo(-r,0);
 const geo=new THREE.ExtrudeGeometry(shape,{depth:depth+.08,bevelEnabled:false,curveSegments:24});
 const tunnel=new THREE.Mesh(geo,M.tunnel);tunnel.position.set(x,0,z-depth/2-.02);p.add(tunnel);
 const doorShape=new THREE.Shape();const rr=(w-.38)/2,ss=(h-.28)-rr;
 doorShape.moveTo(-rr,0);doorShape.lineTo(rr,0);doorShape.lineTo(rr,ss);
 doorShape.absarc(0,ss,rr,0,Math.PI,false);doorShape.lineTo(-rr,0);
 const dg=new THREE.ExtrudeGeometry(doorShape,{depth:.08,bevelEnabled:false,curveSegments:24});
 const doors=new THREE.Mesh(dg,M.door);doors.position.set(x,0,z-depth/2+.06);p.add(doors);
 for(let i=-3;i<=3;i++)box(p,.035,h*.48,.025,M.dark,x+i*(w-.5)/7,h*.28,z-depth/2-.04);
 for(const yy of [.55,1.2,1.85])box(p,w*.72,.055,.04,M.gold,x,yy,z-depth/2-.06);
}
function sign(p){
 const g=new THREE.Group();p.add(g);
 box(g,2.15,.92,.2,M.dark,0,0,0);box(g,1.96,.73,.08,M.cream,0,0,-.12);
 if(typeof document==="undefined")return;
 const c=document.createElement("canvas");c.width=900;c.height=340;
 const ctx=c.getContext("2d");ctx.fillStyle="#eee4c9";ctx.fillRect(0,0,900,340);
 ctx.strokeStyle="#704d2e";ctx.lineWidth=14;ctx.strokeRect(10,10,880,320);
 ctx.fillStyle="#211a14";ctx.textAlign="center";ctx.textBaseline="middle";
 ctx.font='bold 225px "Noto Serif CJK KR","Noto Serif CJK SC",serif';
 ctx.fillText("門化光",450,178);
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
 const face=new THREE.Mesh(new THREE.PlaneGeometry(1.84,.62),new THREE.MeshStandardMaterial({map:tex,roughness:.9}));
 face.position.z=-.17;g.add(face);g.position.set(0,8.65,-2.65);
}
export function createGwanghwamun(scene,opts={}){
 const root=new THREE.Group();root.name="Gwanghwamun (광화문)";scene.add(root);
 if(opts.ground!==false)box(root,44,.35,30,M.pavement,0,-.22,1);
 // Continuous fortress wall and three portals.
 box(root,34,5.9,1.15,M.stone,0,2.95,-5.5);
 archOpening(root,-5.2,-6.1,3.5,3.65,1.2);
 archOpening(root,0,-6.1,4.25,4.0,1.2);
 archOpening(root,5.2,-6.1,3.5,3.65,1.2);
 box(root,34,1.0,1.18,M.stone,0,5.4,-5.5);
 // Horizontal masonry courses.
 for(let y=.5;y<5.9;y+=.48)box(root,34,.018,.02,M.mortar,0,y,-6.09);
 // Dark belt and repeated decorative stone panels.
 box(root,24,.43,1.3,M.dark,0,6.08,-5.5);
 for(let i=-6;i<=6;i++){
  const x=i*1.78;box(root,.9,.28,.08,i%2?M.stone2:M.cream,x,6.08,-6.18);
  box(root,.48,.12,.04,M.wallDark||M.stone2,x,6.08,-6.23);
  cyl(root,.07,.07,.07,M.gold,x,5.72,-6.23,10);
 }
 // Pavilion and authentic three-character Hanja signboard.
 box(root,15.8,.5,8.8,M.dark,0,6.48,-5.35);
 tier(root,15,8.4,6.78,false);
 tier(root,11,7,9.6,true);
 sign(root);
 // Long fortress wings with tiled coping.
 for(const s of [-1,1]){
  box(root,10.5,5.3,1.05,M.stone,s*22,2.65,-5.5);
  box(root,10.8,.2,1.3,M.dark,s*22,5.35,-5.5);
  for(let i=0;i<9;i++)box(root,.95,.22,1.25,M.stone2,s*(17+i*1.25),5.55,-5.5);
 }
 // Warm architectural illumination at portals and eaves.
 if(opts.lights!==false)for(const x of [-5.2,0,5.2]){
  const l=new THREE.PointLight(0xffbf68,48,10,2);l.position.set(x,2.3,-7.4);root.add(l);
 }
 if(opts.lights!==false)for(const x of [-6,-3,0,3,6]){
  const l=new THREE.PointLight(0xffd38b,18,7,2);l.position.set(x,7.1,-4.6);root.add(l);
 }
 // Forecourt planters.
 for(const x of [-8.2,0,8.2]){
  cyl(root,.82,.72,.62,M.planter,x,.12,-10,32);
  cyl(root,.67,.67,.07,M.soil,x,.46,-10,32);
  for(let i=0;i<14;i++){
   const a=i*Math.PI*2/14;
   const leaf=cyl(root,.025,.09,.52,i%2?M.leaf:M.leaf2,x+Math.cos(a)*.34,.75,-10+Math.sin(a)*.34,5);
   leaf.rotation.z=Math.cos(a)*.5;leaf.rotation.x=Math.sin(a)*.4;
  }
 }
 root.scale.setScalar(opts.scale??1);root.position.set(opts.x??0,opts.y??0,opts.z??0);
 return root;
}
export function setupGwanghwamunLighting(scene){
 scene.background=new THREE.Color("#24364f");scene.fog=new THREE.Fog("#24364f",55,120);
 scene.add(new THREE.HemisphereLight(0x9db9e2,0x3b3028,1.4));
 const sun=new THREE.DirectionalLight(0xc4d7ff,1.7);sun.position.set(-20,28,15);
 sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);scene.add(sun);
 scene.add(new THREE.AmbientLight(0xffffff,.35));
}

// Original articulated armour. All geometry in bind space, batched by finish.
import * as T from './vendor/three-0.187.0.min.mjs';
const classes={
  buyucu:['#9d1939','#ff7038','staff',5],
  nisanci:['#16428c','#47ceff','bow',2],
  avci:['#135644','#62ffb8','axe',3],
  stratejist:['#582981','#dd8bff','sword',4],
  pilot:['#97451a','#ffcc55','hammer',1]
};
export function forge(id,look={}){
  const [dye,light,type,crest]=classes[id]||classes.buyucu;
  const fabric=look.cloak?.color||dye, glow=look.weapon?.color||light;
  const moon=look.cloak?.id==='cloak-moon', sun=look.cloak?.id==='cloak-sun';
  const gold=moon?'#d6f4ff':'#edb85a',iron=sun?'#8b3916':moon?'#14527a':'#35455e',black='#101728',silver='#acccdf';
  const root=new T.Group(),bones=[],joints={};
  function bone(name,parent,x,y,z=0){
    const b=new T.Bone(); b.name=name;
    b.position.set(x,y,z); b.userData.origin=b.position.clone();
    if(parent)b.position.sub(parent.userData.origin);
    (parent||root).add(b);bones.push(b);joints[name]=b;return b;
  }
  const hip=bone('hip',null,0,1),chest=bone('chest',hip,0,1.22),head=bone('head',chest,0,1.72);
  const batches=[0,1,2].map(()=>({positions:[],colors:[],indices:[],weights:[]}));
  function paint(b,geo,color,finish=0,blend){
    const bag=batches[finish], c=new T.Color(color),p=geo.attributes.position;
    for(let i=0;i<(geo.index?.count??p.count);i++){
      const k=geo.index?geo.index.getX(i):i;
      const y=p.getY(k), w=blend?T.MathUtils.clamp((y-blend[1])/blend[2],0,1):0;
      bag.positions.push(p.getX(k),y,p.getZ(k));
      bag.colors.push(c.r,c.g,c.b);
      bag.indices.push(bones.indexOf(b),blend?bones.indexOf(blend[0]):0,0,0);
      bag.weights.push(1-w,w,0,0);
    }
    geo.dispose();
  }
  function gem(b,x,y,z,w,h,d,c,f=0,angle=0){
    paint(b,new T.OctahedronGeometry(1).scale(w,h,d).rotateZ(angle).translate(x,y,z),c,f);
  }
  function bar(b,a,end,r,t,c,f=0,n=8){
    const v=new T.Vector3(...end).sub(new T.Vector3(...a));
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.clone().normalize());
    const mid=v.clone().multiplyScalar(.5).add(new T.Vector3(...a));
    paint(b,new T.CylinderGeometry(t,r,v.length(),n).applyQuaternion(q).translate(...mid.toArray()),c,f);
  }
  function shell(b,x,y,z,r,t,h,depth,c,f=0,blend){
    paint(b,new T.CylinderGeometry(t,r,h,12).scale(1,1,depth).translate(x,y,z),c,f,blend);
  }
  // Flexible waist and three weighted cape panels.
  shell(hip,0,1.31,0,.187,.31,.57,.72,iron,0,[chest,1.12,.29]);
  for(let i=-1;i<=1;i++){
    const tail=bone('tail'+i,chest,i*.16,1.55,-.16);
    const cloth=new T.PlaneGeometry(1,1,8,14), p=cloth.attributes.position;
    for(let k=0;k<p.count;k++){
      const u=p.getX(k),v=.5-p.getY(k);
      p.setXYZ(k,(i+u)*(.19+v*.19),1.63-1.48*v+.14*Math.abs(i)*v-.04*Math.cos(u*6)*v,
        -.19-.31*v*v+.044*Math.cos(u*7)+.07*Math.abs(i));
    }
    paint(tail,cloth,fabric,1,[chest,1.05,.47]);
    bar(tail,[i*.19,1.61,-.245],[i*.37,.19+.14*Math.abs(i),-.53],.012,.016,gold);
  }
  for(let i=0;i<4;i++){
    shell(hip,0,1.025+i*.052,0,.23+i*.007,.217+i*.007,.048,.8,i===1?gold:black);
    shell(hip,0,.992-i*.06,0,.27+i*.021,.235+i*.021,.075,.72,i===3?gold:fabric);
  }
  gem(hip,0,1.08,.19,.102,.088,.065,gold);gem(hip,0,1.08,.24,.044,.055,.023,light,2);
  shell(chest,0,1.52,0,.252,.335,.216,.72,iron);
  shell(chest,0,1.655,0,.238,.173,.105,.86,fabric);
  shell(chest,0,1.705,0,.18,.19,.034,.88,gold);
  for(let s of [-1,1]){
    for(let i=0;i<3;i++)bar(chest,[0,1.28+i*.1,.195],[s*(.218+i*.024),1.404+i*.088,.137],.025,.016,i===2?gold:silver);
    const leg=bone('leg'+s,hip,s*.133,.96);
    const knee=bone('knee'+s,leg,s*.188,.526,.035);
    bar(leg,[s*.133,.96,0],[s*.188,.53,.035],.122,.083,black);
    bar(knee,[s*.188,.53,.035],[s*.218,.122,0],.111,.067,iron);
    gem(knee,s*.19,.525,.117,.126,.144,.061,gold);
    gem(knee,s*.19,.525,.15,.083,.103,.055,iron);
    bar(knee,[s*.193,.436,.138],[s*.22,.126,.075],.033,.014,silver);
    shell(knee,s*.218,.091,.044,.107,.083,.133,1.68,black);
    shell(knee,s*.218,.051,.044,.112,.108,.03,1.67,gold);
    const sh=bone('arm'+s,chest,s*.335,1.56);
    const el=bone('elbow'+s,sh,s*.425,1.251,.012);
    const hand=bone('hand'+s,el,s*.47,1.014,.135);
    bar(sh,[s*.335,1.56,0],[s*.425,1.251,.012],.1,.075,black);
    for(let i=0;i<3;i++){
      const x=s*(.333+i*.038),y=1.614-i*.065;
      shell(sh,x,y,0,.168-i*.014,.114-i*.01,.091,1.01,i===0?gold:iron);
      shell(sh,x,y-.04,0,.17-i*.014,.17-i*.014,.016,1,gold);
    }
    gem(sh,.383*s,1.553,.153,.068,.102,.039,light,2,-s*.23);
    if(moon||sun){
      for(let i=0;i<4;i++){
        const y=1.62-i*.043;
        gem(sh,s*(.485+i*.026),y,-.044,.063,.208-i*.021,.08,i%2?fabric:gold,0,-s*(.57+i*.24));
      }
    }
    if(crest===3||crest===4)gem(sh,s*.43,1.65,0,.068,.182,.069,gold,0,-s*.68);
    bar(el,[s*.425,1.25,.012],[s*.47,1.042,.126],.104,.066,iron);
    for(const t of [.16,.79])bar(el,[s*.43,1.25-t*.2,.012+t*.113],[s*.438,1.22-t*.2,.035+t*.113],.111-t*.04,.11-t*.04,gold);
    gem(hand,s*.47,1.014,.135,.098,.114,.11,black);
    for(let i=0;i<4;i++)shell(hand,s*.47,.974+i*.023,.185,.055,.056,.018,.9,iron);
  }
  gem(chest,0,1.525,.205,.099,.151,.061,gold);
  gem(chest,0,1.525,.255,.054,.089,.032,light,2);
  // Helm, fluted cheek plates and swept crown.
  shell(head,0,1.835,0,.129,.164,.239,1.07,black);
  shell(head,0,1.968,0,.178,.11,.112,1.02,iron);
  shell(head,0,2.031,0,.114,.037,.055,1,gold);
  for(const s of [-1,1]){
    gem(head,s*.083,1.858,.157,.076,.022,.018,light,2,s*.135);
    gem(head,s*.1,1.801,.109,.066,.12,.049,iron,0,-s*.32);
    bar(head,[0,1.898,.175],[s*.166,1.94,.061],.023,.03,gold);
    for(let i=0;i<crest;i++){
      const a=[s*(.112+i*.009),1.936-i*.021,.032-i*.024];
      bar(head,a,[s*(.175+.013*crest+i*.012),2.043+.039*crest-i*.043,-.086-i*.042],.044,0,i%2?fabric:gold);
    }
  }
  gem(head,0,1.923,.17,.046,.166,.038,gold);
  gem(head,0,1.978,.2,.024,.041,.015,light,2);
  if(sun||moon){
    paint(chest,new T.TorusGeometry(.37,.014,6,48).translate(0,1.896,-.306),fabric,2);
    for(let i=-4;i<=4;i++){
      const a=i*.355;
      gem(chest,.37*Math.sin(a),1.896+.37*Math.cos(a),-.306,.029,i%2?.045:.105,.038,gold,0,-a);
    }
  }
  const grip=bone('grip',joints['hand-1'],-.47,1.014,.135);
  const metal=look.weapon?.id==='weapon-rose'?gold:silver;
  const form=({'weapon-rose':'axe','weapon-tide':'sword','weapon-thunder':'hammer','weapon-star':'staff'})[look.weapon?.id]||type;
  const x=-.47,z=.135;
  bar(grip,[x,form==='staff'?.23:.79,z],[x,1.26,z],.026,.027,gold);
  if(form==='bow'){
    for(const s of [-1,1]){
      bar(grip,[x,1,z],[x-.18,1+s*.446,z],.034,.025,gold);
      bar(grip,[x-.18,1+s*.446,z],[x+.035,1+s*.725,z],.029,.005,glow,2);
    }
    bar(grip,[x+.035,.275,z],[x+.035,1.725,z],.005,.005,silver);
  }else if(form==='sword'){
    bar(grip,[x-.177,1.211,z],[x+.177,1.211,z],.033,.033,gold);
    gem(grip,x,1.633,z,.089,.486,.041,metal);
    gem(grip,x,1.633,z+.026,.024,.43,.027,glow,2);
  }else{
    bar(grip,[x,1.22,z],[x,1.795,z],.029,.038,metal);
    if(form==='staff'){
      paint(grip,new T.TorusGeometry(.14,.021,6,24).translate(x,1.937,z),gold);
      gem(grip,x,1.936,z,.081,.16,.078,glow,2);
    }else for(const s of [-1,1]){
      const axe=form==='axe';
      bar(grip,[x,1.736,z],[x+s*.177,1.736,z],.058,.127,iron);
      if(axe)gem(grip,x+s*.167,1.734,z,.104,.269,.076,metal,0,s*.12);
      else shell(grip,x+s*.161,1.734,z,.105,.105,.27,1,metal);
      gem(grip,x+s*.161,1.734,z+.094,.046,.101,.03,glow,2);
    }
  }
  root.updateMatrixWorld(true);
  const skeleton=new T.Skeleton(bones);
  batches.forEach(({positions,colors,indices,weights},i)=>{
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
    geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    geo.computeVertexNormals();
    const options={vertexColors:true,side:T.DoubleSide};
    const mat=i===2?new T.MeshBasicMaterial(options):new T.MeshStandardMaterial({...options,roughness:i?.85:.37,metalness:i?.06:.47,flatShading:true});
    const mesh=new T.SkinnedMesh(geo,mat);
    root.add(mesh);mesh.bind(skeleton,new T.Matrix4());mesh.frustumCulled=false;
  });
  function pose(t,action,phase,angle){
    const f=Math.sin(Math.PI*phase),win=action==='win'?phase:0,loss=action==='loss'?phase:0;
    const attack=action==='attack'?f:0,recoil=action==='hurt'?f:0;
    const breath=Math.sin(t*2.2);
    root.rotation.y=angle+.04*Math.sin(t)-attack*.76+recoil*.4;
    hip.position.y=1+.009*breath-.07*loss;
    chest.rotation.set(.04+.019*breath+.35*loss-.24*recoil+.15*attack,.09,-.06*recoil);
    head.rotation.set(.045+.038*Math.sin(t*1.6)+.42*loss-.18*win,-.12,.01);
    for(let i=-1;i<=1;i++)joints['tail'+i].rotation.x=.081*Math.sin(t*2+i)+.23*attack;
    for(const s of [-1,1]){
      joints['leg'+s].rotation.x=.08*s+.32*loss;
      joints['knee'+s].rotation.x=-.58*loss;
      joints['arm'+s].rotation.z=s*(.151+.025*breath+(s<0?.56*win+.24*attack:.15*attack));
      joints['arm'+s].rotation.x=.095+s*.07+(s<0?1.08*attack+1.32*win:0);
      joints['elbow'+s].rotation.x=s<0?.36-.29*loss+.39*attack:.16+.19*recoil;
    }
    grip.rotation.set(-.56-.78*win+.45*attack+.13*loss,0,.27+.02*breath-attack*1.35+.2*win);
  }
  return {root,pose,skeleton,form,dispose(){skeleton.dispose();root.children.filter(m=>m.isMesh).forEach(m=>{m.geometry.dispose();m.material.dispose();});}};
}

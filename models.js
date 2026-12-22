import * as T from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

const {sin, cos, PI, sqrt} = Math;
const TAU = PI * 2;
const V = (x, y, z) => new T.Vector3(x, y, z);

function makeRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function lit(color, roughness = .56, extra = {}) {
  return new T.MeshPhysicalMaterial({color, roughness, ...extra});
}

function tube(points, radius, closed = false, segments = points.length * 2) {
  const curve = new T.CatmullRomCurve3(points, closed, 'centripetal');
  return new T.TubeGeometry(curve, segments, radius, 5, closed);
}

function roundedShape(profile, radius, height, depth = radius) {
  const surface = new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 32);
  surface.scale(radius, height, depth);
  return surface;
}

function shapedBall(group, material, pos, scales) {
  const piece = new T.Mesh(ball, material);
  piece.position.copy(pos);
  piece.scale.set(...scales);
  group.add(piece);
  return piece;
}

function merge(meshes, material) {
  const geometry = mergeGeometries(meshes);
  for (const item of meshes) item.dispose();
  return new T.Mesh(geometry, material);
}

const ball = new T.SphereGeometry(1, 20, 14);
const wood = lit(0xa28459);
const leaf = lit(0x4d6f26, .48, {side:T.DoubleSide});
const leafBright = lit(0x769444, .49, {side:T.DoubleSide});
const wicker = [
  lit(0xf9eee2, .8), lit(0xe3d4c1, .79), lit(0xfffcf3, .76),
];
const satin = lit(0x70279b, .37, {metalness:.12, sheen:.85,sheenColor:new T.Color(0xd6a1f9),side:T.DoubleSide});
const satinBright = lit(0xaf4bc8, .37, {sheen:1,sheenColor:new T.Color(0xf4c5ff)});
const gold = lit(0xf8c16b, .38, {metalness:.5, side:T.DoubleSide});

function ribbon(path, widths, roll, material) {
  const curve = new T.CatmullRomCurve3(path);
  const verts = [];
  const indices = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const p = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const across = V(-tangent.y, tangent.x, .13).normalize()
      .applyAxisAngle(tangent, sin(PI*t) * roll);
    const width = widths[0] + (widths[1] - widths[0]) * sin(PI*t);
    for (let n = 0; n < 4; n++) {
      const offset = n/3*2-1;
      const vertex = p.clone().addScaledVector(across, offset*width/2);
      vertex.z += (1 - offset*offset)*width*.22;
      verts.push(vertex.x, vertex.y, vertex.z);
      if (n < 3 && i < 28) {
        const index = i*4+n;
        indices.push(index,index+4,index+1,index+1,index+4,index+5);
      }
    }
  }
  const mesh = new T.BufferGeometry();
  mesh.setAttribute('position', new T.Float32BufferAttribute(verts,3));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return new T.Mesh(mesh, material);
}

function makeBow() {
  const bow = new T.Group();
  for (const side of [-1,1]) {
    bow.add(ribbon([V(0,0,0),V(side*.16,.15,.07),V(side*.37,.19,.075),
      V(side*.4,.068,.15),V(side*.25,-.049,.16),V(0,0,.02)], [.075,.24], side*1.25, satin));
    bow.add(ribbon([V(0,0,.025),V(side*.10,-.16,.075),V(side*.15,-.30,.03),
      V(side*.27,-.53,.13)], [.095,.16], side*.85,satin));
  }
  shapedBall(bow,satinBright,V(0,0,.07),[.083,.096,.049]);
  bow.rotation.set(-.21,.19,-.27);
  bow.position.set(.67,1.03,.15);
  return bow;
}

function makeButterfly() {
  const butterfly = new T.Group();
  const wing = new T.Shape();
  wing.moveTo(0,0);
  wing.bezierCurveTo(.04,.18,.25,.25,.20,.09);
  wing.bezierCurveTo(.20,.015,.083,.000,.04,-.018);
  wing.bezierCurveTo(.17,-.07,.116,-.177,.04,-.109);
  wing.quadraticCurveTo(.008,-.081,0,0);
  for (const side of [-1,1]) {
    const mesh = new T.Mesh(new T.ShapeGeometry(wing, 22), gold);
    mesh.scale.x = side;
    mesh.rotation.y = .45 * side;
    butterfly.add(mesh);
  }
  shapedBall(butterfly,gold,V(0,0,.026),[.018,.095,.018]);
  butterfly.scale.setScalar(.69);
  butterfly.position.set(-.98,.70,.19);
  butterfly.rotation.z = .42;
  return butterfly;
}

export function makeBasket() {
  const group = new T.Group();
  const threads = [[],[],[]];
  const ring = (radius, y, waves, wobble = 0) => Array.from({length:144},(_,i)=>{
    const a=i/144*TAU;
    const weave=radius + wobble*cos(a*waves);
    return V(weave*cos(a),y+.009*sin(a*waves),.72*weave*sin(a));
  });
  const radiusAt = f => .69+.49*(.61*f+.39*sin(f*PI/2));
  for (let i=0;i<17;i++) {
    const f=i/16;
    threads[i%3].push(tube(ring(radiusAt(f),-.69+.58*f,38,.013*(i%2?1:-1)),.024,true,192));
  }
  for (let i=0;i<38;i++) {
    const a=i/38*TAU;
    const reed=Array.from({length:13},(_,j)=>{
      const f=j/12;
      const r=radiusAt(f)+.021+.013*sin(f*PI*16);
      return V(r*cos(a),-.705+f*.57,r*.72*sin(a));
    });
    threads[i%3].push(tube(reed,.016,false,26));
  }
  for (let i=0;i<5;i++) threads[i%3].push(tube(ring(1.18,-.113+i*.019,38,.009),.023,true,192));
  for (let i=0;i<17;i++) {
    const controls=Array.from({length:9},(_,j)=>{
      const a=(i+j/8*1.33)/17*TAU;
      return V(1.190*cos(a),-.086+sin(j/8*PI)*.156,.86*sin(a));
    });
    threads[(i+2)%3].push(tube(controls,.023,false,18));
  }
  for (let strand=0;strand<5;strand++) {
    const reed=Array.from({length:65},(_,i)=>{
      const a=i/64*PI;
      const twist=a*7+strand/5*TAU;
      return V(1.115*cos(a)+.029*cos(twist),-.15+1.56*sin(a)+.018*sin(twist),.072+.029*sin(twist));
    });
    threads[strand%3].push(tube(reed,.024,false,112));
  }
  group.add(...threads.map((layers,i)=>merge(layers,wicker[i])));
  const bottom = new T.Mesh(new T.CylinderGeometry(.712,.63,.092,48), wicker[1]);
  bottom.position.y=-.687;
  bottom.scale.z=.73;
  group.add(bottom,makeBow(),makeButterfly());
  return group;
}

function rind(colorA, colorB, seed, kind) {
  const random=makeRandom(seed);
  const image=document.createElement('canvas');
  image.width=256; image.height=128;
  const ctx=image.getContext('2d');
  const data=ctx.createImageData(256,128);
  const rgbA = new T.Color(colorA).getRGB({},T.SRGBColorSpace);
  const rgbB = new T.Color(colorB).getRGB({},T.SRGBColorSpace);
  const keys=['r','g','b'];
  for(let y=0;y<128;y++) for(let x=0;x<256;x++){
    const k=(x+y*256)*4;
    const wave=.53 + .20*sin(x*.05+y*.035) + .14*cos(x*.16-y*.06);
    const mix=T.MathUtils.clamp(wave+(random()-.5)*.27,0,1);
    for(let c=0;c<3;c++) data.data[k+c]=255*(rgbA[keys[c]]+(rgbB[keys[c]]-rgbA[keys[c]])*mix)+(random()-.5)*13;
    data.data[k+3]=255;
  }
  ctx.putImageData(data,0,0);
  ctx.fillStyle=kind==='citrus'?'#f8bf6894':'#ffebb746';
  for(let i=0;i<2800;i++){
    const radius=.25+random()*(kind==='citrus'?1:0.65);
    ctx.beginPath(); ctx.arc(random()*256,random()*128,radius,0,TAU); ctx.fill();
  }
  const map=new T.CanvasTexture(image);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

function shell(size, profile, material, group) {
  const mesh=new T.Mesh(roundedShape(profile,size,size,size),material);
  group.add(mesh);
  return mesh;
}

function leafShape(from,to,width,material,fold=.05) {
  const along=to.clone().sub(from);
  const side=V(-along.y,along.x,.15).normalize();
  const center=from.clone().lerp(to,.41);
  const points=[from,center.clone().addScaledVector(side,width),to,center.clone().addScaledVector(side,-width),
    center.clone().add(V(0,0,fold))];
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(p=>p.toArray()),3));
  g.setIndex([0,1,4,1,2,4,2,3,4,3,0,4]);
  g.computeVertexNormals();
  return new T.Mesh(g,material);
}

function fruitModels() {
  const skin=(a,b,seed,kind,roughness=.42)=>lit(0xffffff,roughness,{map:rind(a,b,seed,kind)});
  const appleSkin=skin(0xaf122b,0xef6663,26,'apple',.33);
  const mandarinSkin=skin(0xe75c10,0xffbb42,68,'citrus',.49);
  const mangoSkin=skin(0xd15551,0xe6bb4d,133,'mango',.4);
  const pomegranateSkin=skin(0x780c2d,0xe74647,73,'apple',.38);
  const kiwiSkin=skin(0x6a4928,0xb88c57,5,'kiwi',.87);
  const bananaSkin=lit(0xffcf4c,.5);
  const grapeGreens=[0xb7cf4a,0x9db83b,0xc7d964,0xabc25d].map(c=>lit(c,.34,{clearcoat:.13}));
  const grapePurples=[0x372351,0x50345f,0x362b58,0x604875].map(c=>lit(c,.33,{clearcoat:.12}));
  const appleProfile=[[0,-.74],[.36,-.97],[.68,-.89],[.9,-.55],[.99,-.12],[1,.35],[.91,.68],[.67,.81],[.40,.76],[.19,.63],[0,.58]];
  const globeProfile=[[0,-.86],[.32,-.83],[.61,-.71],[.86,-.46],[.97,-.13],[1,.20],[.9,.54],[.71,.72],[.43,.81],[0,.77]];

  function apple() {
    const g=new T.Group();
    shell(.31,appleProfile,appleSkin,g);
    g.add(new T.Mesh(tube([V(0,.19,0),V(-.025,.28,0),V(-.014,.375,.014)],.016),wood));
    g.add(leafShape(V(-.03,.29,.01),V(.20,.39,.038),.052,leaf));
    return g;
  }

  function mandarin() {
    const g=new T.Group();
    shell(.258,globeProfile,mandarinSkin,g);
    shapedBall(g,leaf,V(0,.2,0),[.046,.018,.041]);
    g.add(leafShape(V(0,.2,.01),V(.17,.266,.06),.039,leafBright));
    return g;
  }

  function pomegranate() {
    const g=new T.Group();
    shell(.30,globeProfile,pomegranateSkin,g);
    for(let i=0;i<6;i++){
      const a=i/6*TAU;
      const tooth=new T.Mesh(new T.ConeGeometry(.037,.105,5),pomegranateSkin);
      tooth.position.set(.071*cos(a),.26,.071*sin(a));
      tooth.rotation.z=-cos(a)*.4;
      tooth.rotation.x=sin(a)*.4;
      g.add(tooth);
    }
    return g;
  }

  function mango() {
    const g=new T.Group();
    const fruit=shell(.30,globeProfile,mangoSkin,g);
    fruit.scale.set(1.25,.84,.79);
    fruit.rotation.z=.42;
    return g;
  }

  function kiwi() {
    const g=new T.Group();
    const cut = new T.LatheGeometry([[0,-.27],[.14,-.23],[.22,-.13],[.25,0]].map(([r,y])=>new T.Vector2(r,y)),32);
    g.add(new T.Mesh(cut,kiwiSkin));
    const flesh=new T.Mesh(new T.CircleGeometry(.246,42),lit(0x92bf30,.48,{side:T.DoubleSide}));
    flesh.rotation.x=-PI/2;
    flesh.position.y=.003;
    g.add(flesh);
    shapedBall(g,lit(0xe1ed9b),V(0,.008,0),[.10,.012,.093]);
    for(let i=0;i<27;i++){
      const a=i/27*TAU;
      const seed=shapedBall(g,lit(0x352722),V(.146*cos(a),.011,.143*sin(a)),[.012,.007,.006]);
      seed.rotation.y=-a;
    }
    const angled=new T.Group(); angled.add(g); g.rotation.x=.75;
    return angled;
  }

  function bananas() {
    const g=new T.Group();
    for(let i=0;i<4;i++){
      const dx=(i-1.5)*.108;
      const path=Array.from({length:29},(_,j)=>{
        const a=-1.0+j/28*2.24;
        return V(dx+.34*(1-cos(a)),.35*sin(a),dx*.4+.056*cos(a));
      });
      const center=new T.CatmullRomCurve3(path);
      const banana=new T.TubeGeometry(center,28,.073,8);
      const positions=banana.attributes.position;
      for(let j=0;j<=28;j++){
        const t=j/28, point=path[j];
        const taper=.21+.79*Math.pow(sin(PI*t),.48);
        for(let side=0;side<9;side++){
          const index=j*9+side;
          const p=V(positions.getX(index),positions.getY(index),positions.getZ(index)).sub(point).multiplyScalar(taper).add(point);
          positions.setXYZ(index,p.x,p.y,p.z);
        }
      }
      banana.computeVertexNormals();
      g.add(new T.Mesh(banana,bananaSkin));
      shapedBall(g,wood,path[28],[.025,.031,.028]);
      shapedBall(g,wood,path[0],[.023,.012,.021]);
    }
    g.rotation.z=-.2;
    return g;
  }

  function grapes(colors, seed) {
    const random=makeRandom(seed);
    const g=new T.Group();
    for(let row=0;row<5;row++){
      const n=[6,6,5,3,2][row];
      for(let i=0;i<n;i++){
        const a=(i/n+row*.085)*TAU;
        const radius=.138*(1-row*.139);
        const p=V(radius*cos(a),.19-row*.089,radius*sin(a)*.87);
        const r=.073+random()*.023;
        shapedBall(g,colors[i%4],p,[r,r*1.15,r]);
      }
    }
    g.add(new T.Mesh(tube([V(0,.15,0),V(-.051,.24,0),V(.034,.34,.03)],.012),wood));
    return g;
  }

  function pineapple() {
    const g=new T.Group();
    const base=lit(0xe3a037,.72);
    shapedBall(g,base,V(0,-.055,0),[.264,.345,.252]);
    const marks=[];
    const stone=new T.DodecahedronGeometry(.068,0);
    for(let row=0;row<7;row++){
      const y=-.32+row*.083;
      const radius=.238*sqrt(1-((y+.06)/.38)**2);
      const count=row===0||row===6?9:13;
      for(let i=0;i<count;i++){
        const a=(i/count+(row%2)*.037)*TAU;
        const geo=stone.clone();
        geo.scale(.86,.82,.49);
        geo.rotateY(a);
        geo.translate(radius*sin(a),y,radius*cos(a));
        marks.push(geo);
      }
    }
    stone.dispose();
    g.add(merge(marks,lit(0xbb7830,.8)));
    for(let i=0;i<18;i++){
      const a=i/18*TAU, radius=.085+.12*(i%5)/5;
      const from=V(.12*cos(a),.228,.12*sin(a));
      const to=V(radius*2.16*cos(a),.51+.23*((i*7)%13)/13,radius*2.16*sin(a));
      g.add(leafShape(from,to,.046,i%3?leaf:leafBright,.031));
    }
    return g;
  }

  return {apple,mandarin,mango,pomegranate,kiwi,bananas,pineapple,
    green:()=>grapes(grapeGreens,36),black:()=>grapes(grapePurples,74)};
}

export function fillBasket() {
  const models=fruitModels();
  const basketFruit=[
    ['pineapple',-.44,.15,-.29,1.0,-.37],['bananas',.54,.21,-.29,.96,.22],
    ['apple',-.65,-.06,.23,.88,-.24],['mango',.55,-.075,.29,1.05,.08],
    ['pomegranate',.63,.067,-.025,.74,.35],['black',-.17,.19,.03,.92,-.35],
    ['green',.04,-.08,.60,1.02,-.4],['mandarin',-.60,.08,-.18,.85,.46],
    ['kiwi',.31,.02,.39,.75,.72],['apple',.09,.09,-.25,.82,.13],
  ];
  function batchFruit(model) {
    model.updateMatrixWorld(true);
    const byMaterial = new Map();
    model.traverse(piece => {
      if (!piece.isMesh) return;
      const material=piece.material;
      if (!byMaterial.has(material)) byMaterial.set(material,[]);
      const geometry=piece.geometry.clone().applyMatrix4(piece.matrixWorld);
      if(!geometry.hasAttribute('uv')) geometry.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(2*geometry.attributes.position.count),2));
      byMaterial.get(material).push(geometry);
    });
    const batch=new T.Group();
    for(const [material,pieces] of byMaterial) batch.add(merge(pieces,material));
    return batch;
  }
  const retained=basketFruit.filter(([kind],i)=>kind!=='kiwi'&&i!==9).map(([kind,x,y,z,scale,turn])=>{
    const fruit=batchFruit(models[kind]());
    fruit.position.set(x,y-.13,z*.94);
    fruit.rotation.z=turn;
    fruit.scale.setScalar(scale*.84);
    return fruit;
  });
  const orbitFruit=[
    ['pineapple','Ананас',-.44,.28,-.30,.91],
    ['bananas','Бананы',.56,.33,-.25,.93],
    ['apple','Яблоко',.20,.19,.12,.83],
    ['mandarin','Мандарин',-.73,.04,.15,.80],
    ['kiwi','Киви',.48,.11,.40,.72],
    ['mango','Манго',.82,.06,.19,.72],
    ['pomegranate','Гранат',.12,.22,-.30,.78],
    ['black','Тёмный виноград',-.23,.20,.37,.72],
    ['green','Светлый виноград',-.36,-.06,.55,.75],
  ].map(([kind,label,x,y,z,scale],index)=>{
    const mesh=batchFruit(models[kind]());
    mesh.position.set(x,y,z);
    mesh.scale.setScalar(scale);
    mesh.userData.fruit=label;
    return {mesh,label,base:mesh.position.clone(),scale,lane:index%3,index,phase:index*2.399963};
  });
  return {retained,orbitFruit};
}

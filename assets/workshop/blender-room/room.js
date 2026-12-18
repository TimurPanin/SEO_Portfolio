const T=window.THREE;
import {GLTFLoader} from './loaders/GLTFLoader.js';
import {mergeGeometries} from './utils/BufferGeometryUtils.js';

const path = name => new URL('./scenes/'+name,import.meta.url).href;
const pos=(x,y,z)=>new T.Vector3(x/.2685,y/.2685-2.811,z/.2685);
const moods={
 day:{sky:0xd9e8ff, ground:0x9b816d, ambient:1.55, window:1.16, color:0xdce9ff, bounce:.25},
 night:{sky:0x8db3ff, ground:0x423e62, ambient:.43, window:.17, color:0x98baff, bounce:.08}
};
function buildBatches(model, targetFor){
 const buckets=new Map(),output = new T.Group(), front=new T.Group();
 output.add(front); model.updateMatrixWorld(true);
 model.traverse(o=>{
   if(!o.isMesh||/^Steam(?:[.\d]+)?$/.test(o.name))return;
   const hit=targetFor(o);
   const moving=hit==='drawer';
   const single=['Screen_Surface','Window_Backdrop','Diffuser','Bulb','Lamp_Switch','Lampshade'].includes(o.name);
   if(single||Array.isArray(o.material)||o.material.transparent){
     const n=new T.Mesh(o.geometry,o.material);
     o.matrixWorld.decompose(n.position,n.quaternion,n.scale);n.name=o.name;
     (moving?front:output).add(n);return;
   }
   const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
   // This file only uses positions/normals and texture coordinates; no skinning or morphs.
   const kind=[moving?'drawer':'static',o.material.uuid,Object.keys(g.attributes).sort().join(',')].join(':');
   g.applyMatrix4(o.matrixWorld);
   if(!buckets.has(kind))buckets.set(kind,{geo:[],mat:o.material,moving});
   buckets.get(kind).geo.push(g);
 });
 for(const {geo,mat,moving} of buckets.values()){
   const merged=mergeGeometries(geo,false);
   if(!merged)throw new Error('Не удалось собрать геометрию модели');
   (moving?front:output).add(new T.Mesh(merged,mat));
   for(const g of geo)g.dispose();
 }
 return {output,front};
}
export async function makeBlenderRoom({screenTexture}){
 const loader=new GLTFLoader(), textureLoader=new T.TextureLoader();
 const [glb,...skies]=await Promise.all([
   loader.loadAsync(path('room.glb?v=2')),
   ...['day','night_concept'].map(n=>textureLoader.loadAsync(path(n+'.webp')))
 ]);
 const scene=new T.Scene(),model=glb.scene;
 for(const tex of skies){tex.colorSpace=T.SRGBColorSpace;tex.flipY=false;tex.anisotropy=4;tex.needsUpdate=true}
 const sky=Object.fromEntries(['day','night'].map((m,i)=>[m,skies[i]]));
 model.scale.setScalar(1/.2685);model.position.y=-2.811;model.updateMatrixWorld(true);
 const byName=n=>model.getObjectByName(n);
 const screen=byName('Screen_Surface'), windowPanel=byName('Window_Backdrop');
 if(!screen?.isMesh||!windowPanel?.isMesh||!byName('PC')||!byName('Drawer_Top')||!byName('Lampshade'))throw new Error('Модель не содержит обязательных объектов');
 // glTF UVs use the reverse vertical origin from a site's CanvasTexture.
 const live=screenTexture.clone();live.flipY=false;live.colorSpace=T.SRGBColorSpace;live.needsUpdate=true;
 screen.material=new T.MeshBasicMaterial({map:live,toneMapped:false,side:T.DoubleSide});
 // Both images stay resident, so reversing a transition never flashes or reloads.
 const windowMix={value:1};
 windowPanel.material=new T.ShaderMaterial({
   side:T.DoubleSide,toneMapped:false,
   uniforms:{dayMap:{value:sky.day},nightMap:{value:sky.night},nightMix:windowMix},
   vertexShader:'varying vec2 viewUv; void main(){viewUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
   fragmentShader:`varying vec2 viewUv;
     uniform sampler2D dayMap;
     uniform sampler2D nightMap;
     uniform float nightMix;
     void main(){
       gl_FragColor=mix(texture2D(dayMap,viewUv),texture2D(nightMap,viewUv),nightMix);
       #include <colorspace_fragment>
     }`
 });
 const art=byName('Print');
 if(art?.material?.map)art.material=new T.MeshBasicMaterial({map:art.material.map,color:0xdfd7bf,toneMapped:false,side:T.DoubleSide});
 const lamps=new Set(['Base','Foot','Post','Neck','Lampshade','Piping','Piping001','Diffuser','Bulb','Lamp_Switch']);
 const drawer=byName('Drawer_Top');
 const clean=n=>n.replace(/\.(\d+)$/,'$1');
 const matches=(o,root)=>{for(let p=o;p;p=p.parent)if(p===root)return true;return false};
 const pc=byName('PC');
 const targets={monitor:[],lamp:[],drawer:[],tower:[]};
 const targetFor=o=>o===screen?'monitor':matches(o,pc)?'tower':lamps.has(clean(o.name))?'lamp':matches(o,drawer)?'drawer':null;
 const pivot=new T.Group(),moving=new T.Group();pivot.add(moving);pivot.add(model);
 model.updateMatrixWorld(true);
 model.traverse(o=>{
   if(!o.isMesh)return;
   const hit=targetFor(o);
   if(!hit)return;
   const n=new T.Mesh(o.geometry,o.material);
   o.matrixWorld.decompose(n.position,n.quaternion,n.scale);
   targets[hit].push(n);(hit==='drawer'?moving:pivot).add(n);
 });
 const {output,front}=buildBatches(model,targetFor);scene.add(output);
 const area=new T.HemisphereLight(0xb8cdef,0x7d6384,.90);scene.add(area);
 const win=new T.DirectionalLight(0xc2d6ff,.50);
 win.position.copy(pos(-1.28,1.34,-.86));win.target.position.copy(pos(.32,.68,.07));scene.add(win,win.target);
 const soft=new T.DirectionalLight(0xffead9,.16);soft.position.set(1,6,9);scene.add(soft);
 const beam=new T.SpotLight(0xffbd83,0,9,Math.PI*.34,.93,2);
 beam.position.copy(pos(.4967,1.004,-.0483));beam.target.position.copy(pos(.50,.728,.006));scene.add(beam,beam.target);
 const diffuse=output.getObjectByName('Diffuser')?.material,
       bulb=output.getObjectByName('Bulb')?.material,
       shade=output.getObjectByName('Lampshade')?.material,
       switchMat=output.getObjectByName('Lamp_Switch')?.material;
 const center=o=>new T.Box3().setFromObject(o).getCenter(new T.Vector3());
 const anchors={monitor:center(screen),lamp:center(byName('Lampshade')),drawer:center(byName('Drawer_Top')),tower:center(byName('Tower')),bloom:beam.position.clone(),steam:pos(.666,.831,.182)};
 const wallEdge=(name,side,fallback)=>{const o=byName(name);return o?new T.Box3().setFromObject(o)[side].x:fallback;};
 const cameraBounds=[wallEdge('Side','max',-6.83)+.24,wallEdge('Side001','min',6.83)-.24];
 let lastScreen=-1,lastPower;
 const lerp=T.MathUtils.lerp;
 const colors=Object.fromEntries(['sky','ground','color'].map(k=>[k,[new T.Color(moods.day[k]),new T.Color(moods.night[k])]]));
 function applyLight(mix){
   const {day,night}=moods;
   area.color.copy(colors.sky[0]).lerp(colors.sky[1],mix);
   area.groundColor.copy(colors.ground[0]).lerp(colors.ground[1],mix);
   area.intensity=lerp(day.ambient,night.ambient,mix);
   win.intensity=lerp(day.window,night.window,mix);
   win.color.copy(colors.color[0]).lerp(colors.color[1],mix);
   soft.intensity=lerp(day.bounce,night.bounce,mix);
   windowMix.value=mix;
 }
 function render(renderer,camera,power,drawerSlide){
   if(lastScreen!==screenTexture.version){lastScreen=screenTexture.version;live.needsUpdate=true;}
   if(lastPower!==power){
     lastPower=power;applyLight(power);beam.intensity=8.5*power;
     if(diffuse?.emissive){diffuse.emissive.set(0xffbc75);diffuse.emissiveIntensity=.58*power;}
     if(bulb?.emissive){bulb.emissive.set(0xffc588);bulb.emissiveIntensity=1.5*power;}
     if(shade?.emissive){shade.emissive.set(0xd58b4f);shade.emissiveIntensity=.21*power;}
     if(switchMat?.emissive){switchMat.emissive.set(0xd4782a);switchMat.emissiveIntensity=.55*power;}
   }
   front.position.z=drawerSlide;moving.position.z=drawerSlide;pivot.updateMatrixWorld(true);
   renderer.render(scene,camera);
 }
 const anchor=(name)=>anchors[name].clone().add(name==='drawer'?new T.Vector3(0,0,moving.position.z):new T.Vector3());
 const hits=ray=>Object.fromEntries(Object.entries(targets).map(([name,arr])=>[name,ray.intersectObjects(arr,false)[0]]));
 return {render,anchor,cameraBounds,hits};
};

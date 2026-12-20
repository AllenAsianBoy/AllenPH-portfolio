import * as THREE from './vendor/three.module.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { FBXLoader } from './vendor/FBXLoader.js';

const models = [
  {name:'Daddy Bot',file:'daddy-bot.fbx',base:'Bots_Dad_Bot_AlbedoTransparency.png',normal:'Bots_Dad_Bot_Normal.png',metal:'Bots_Dad_Bot_MetallicSmoothness.png'},
  {name:'Mommy Bot',file:'mommy_bot_web.fbx',base:'Bots_Mom_Bot_AlbedoTransparency.png',normal:'Bots_Mom_Bot_Normal.png',metal:'Bots_Mom_Bot_MetallicSmoothness.png'},
  {name:'Kid Bot',file:'kid_bot_web.fbx',base:'Bots_Bot_Kid_AlbedoTransparency.png',normal:'Bots_Bot_Kid_Normal.png',metal:'Bots_Bot_Kid_MetallicSmoothness.png',emission:'Bots_Bot_Kid_Emission.png'},
  {name:'Boss Bot',file:'boss_bot_web.fbx',base:'Bot_Boss_Bot_Boss_AlbedoTransparency.png',normal:'Bot_Boss_Bot_Boss_Normal.png',metal:'Bot_Boss_Bot_Boss_MetallicSmoothness.png',emission:'Bot_Boss_Bot_Boss_Emission.png'}
];
export async function createViewer(root) {
  const area=root.querySelector('.viewer-canvas'), status=root.querySelector('.viewer-status');
  const modelSelect=root.querySelector('[data-viewer-model]'),mode=root.querySelector('[data-viewer-mode]'),light=root.querySelector('[data-viewer-light]'),resetButton=root.querySelector('[data-viewer-reset]');
  const stats=document.createElement('div');stats.className='viewer-model-stats';stats.hidden=true;stats.setAttribute('aria-label','Model statistics');area.append(stats);
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;area.append(renderer.domElement);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(38,1,.01,1000),controls=new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=true;
  const ambient=new THREE.HemisphereLight(0xe6fff1,0x35453e,2),key=new THREE.DirectionalLight(0xffffff,3),fill=new THREE.DirectionalLight(0xb7e9d3,1.6);
  key.position.set(4,6,5);fill.position.set(-5,2,-3);scene.add(ambient,key,fill);
  const baseURL=new URL('./models/',import.meta.url),textureLoader=new THREE.TextureLoader(),events=new AbortController();
  let current=null,frame=0,disposed=false,serial=0,initialPosition=null,initialTarget=null,currentIndex=0;
  function say(zh,en){status.textContent=document.documentElement.lang==='en'?en:zh}
  function destroy(bundle){if(!bundle)return;scene.remove(bundle.object);bundle.object.traverse(o=>{if(o.geometry)o.geometry.dispose()});bundle.materials.forEach(({original,wire})=>{Object.values(original).forEach(m=>m.dispose());wire.material.dispose()});bundle.textures.forEach(t=>t.dispose())}
  function setMode(value){if(!current)return;for(const {mesh,original,wire} of current.materials){mesh.material=value==='normal'?original.normal:value==='clay'?original.clay:value==='wire'?original.wire:original.textured;wire.visible=value==='overlay'}}
  function reset(){if(initialPosition){camera.position.copy(initialPosition);controls.target.copy(initialTarget);controls.update()}}
  function resize(){const w=area.clientWidth,h=area.clientHeight;if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}}
  const observer=new ResizeObserver(resize);observer.observe(area);resize();
  function animate(){if(disposed)return;frame=requestAnimationFrame(animate);controls.update();renderer.render(scene,camera)}
  async function loadModel(index){
    const token=++serial,c=models[index],textures=[],bundle={object:null,materials:[],textures};
    if(!c)return;
    say('模型與貼圖載入中…','Loading model and textures…');
    const loadTexture=(name,srgb=false)=>textureLoader.loadAsync(new URL(name,baseURL).href).then(t=>{if(srgb)t.colorSpace=THREE.SRGBColorSpace;textures.push(t);return t});
    const jobs=[new FBXLoader().loadAsync(new URL(c.file,baseURL).href).then(o=>(bundle.object=o)),loadTexture(c.base,true),loadTexture(c.normal),loadTexture(c.metal),c.emission?loadTexture(c.emission,true):Promise.resolve(null)];
    const result=await Promise.allSettled(jobs);
    if(disposed||token!==serial){destroy(bundle);return}
    if(result.some(r=>r.status==='rejected')){destroy(bundle);throw new Error('Model or texture failed to load')}
    try{
      const [object,base,normal,packed,emission]=result.map(r=>r.value);
      const img=packed.image,canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);const data=ctx.getImageData(0,0,canvas.width,canvas.height);for(let i=0;i<data.data.length;i+=4){const metal=data.data[i],rough=255-data.data[i+3];data.data[i]=0;data.data[i+1]=rough;data.data[i+2]=metal;data.data[i+3]=255}ctx.putImageData(data,0,0);const mr=new THREE.CanvasTexture(canvas);textures.push(mr);
      const meshes=[];object.traverse(mesh=>{if(mesh.isMesh)meshes.push(mesh)});
      let vertices=0,triangles=0;for(const mesh of meshes){const geometry=mesh.geometry;if(!geometry)continue;const pos=geometry.getAttribute('position');if(!pos)continue;vertices+=pos.count;triangles+=Math.floor((geometry.index?geometry.index.count:pos.count)/3)}
      const textureSize=base.image?base.image.width+' × '+base.image.height:'—';stats.replaceChildren(...[['TRIANGLES',triangles.toLocaleString()],['VERTICES',vertices.toLocaleString()],['TEXTURE',textureSize]].map(([label,value])=>{const row=document.createElement('span'),name=document.createElement('span'),number=document.createElement('b');name.textContent=label;number.textContent=value;row.append(name,number);return row}));stats.hidden=false;
      for(const mesh of meshes){const settings={map:base,normalMap:normal,metalnessMap:mr,roughnessMap:mr,metalness:1,roughness:1};if(emission){settings.emissiveMap=emission;settings.emissive=0xffffff;settings.emissiveIntensity=1}const textured=new THREE.MeshStandardMaterial(settings),clay=new THREE.MeshStandardMaterial({color:0xb9c4bc,roughness:.75}),wireMat=new THREE.MeshBasicMaterial({color:0x90e7be,wireframe:true}),normalMat=new THREE.MeshNormalMaterial(),overlayMat=new THREE.MeshBasicMaterial({color:0x82efbe,wireframe:true,transparent:true,opacity:.65,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});const wire=mesh.isSkinnedMesh?new THREE.SkinnedMesh(mesh.geometry,overlayMat):new THREE.Mesh(mesh.geometry,overlayMat);if(mesh.isSkinnedMesh)wire.bind(mesh.skeleton,mesh.bindMatrix);wire.raycast=()=>{};wire.visible=false;mesh.add(wire);bundle.materials.push({mesh,wire,original:{textured,clay,wire:wireMat,normal:normalMat}});mesh.material=textured}
      destroy(current);current=bundle;currentIndex=index;scene.add(object);const bounds=new THREE.Box3().setFromObject(object),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),extent=Math.max(size.x,size.y,size.z)||1;controls.target.copy(center);camera.near=extent/1000;camera.far=extent*100;camera.updateProjectionMatrix();camera.position.copy(center).add(new THREE.Vector3(extent*.9,extent*.55,extent*1.6));controls.minDistance=extent*.25;controls.maxDistance=extent*8;controls.update();initialPosition=camera.position.clone();initialTarget=center.clone();setMode(mode.value);status.textContent='';
    }catch(e){if(current!==bundle)destroy(bundle);throw e}
  }
  mode.addEventListener('change',()=>setMode(mode.value),{signal:events.signal});
  light.addEventListener('change',()=>{const v=light.value;key.position.set(...(v==='side'?[6,2,0]:[4,6,5]));key.intensity=v==='side'?3.7:3;fill.intensity=v==='side'?.7:1.6},{signal:events.signal});
  resetButton.addEventListener('click',reset,{signal:events.signal});
  modelSelect.addEventListener('change',async()=>{const index=Number(modelSelect.value);try{await loadModel(index)}catch(e){if(!disposed){modelSelect.value=String(currentIndex);say('模型載入失敗，請重新選擇。','Unable to load model. Please select it again.');console.error(e)}}},{signal:events.signal});
  function dispose(){if(disposed)return;disposed=true;serial++;events.abort();cancelAnimationFrame(frame);observer.disconnect();controls.dispose();destroy(current);renderer.dispose();renderer.domElement.remove();stats.remove()}
  try{await loadModel(Number(modelSelect.value)||0);if(disposed)throw new Error('Viewer closed');animate()}catch(e){dispose();throw e}
  return {dispose};
}
import * as THREE from './vendor/three.module.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { FBXLoader } from './vendor/FBXLoader.js';

export async function createViewer(root) {
  const area=root.querySelector('.viewer-canvas'), status=root.querySelector('.viewer-status');
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.2; area.append(renderer.domElement);
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(38,1,.01,1000);
  const controls=new OrbitControls(camera,renderer.domElement); controls.enableDamping=true;
  const ambient=new THREE.HemisphereLight(0xe6fff1,0x35453e,2.0), key=new THREE.DirectionalLight(0xffffff,3), fill=new THREE.DirectionalLight(0xb7e9d3,1.6);
  key.position.set(4,6,5);fill.position.set(-5,2,-3);scene.add(ambient,key,fill);
  const textures=[];let model=null,frame=0,disposed=false;
  const textureLoader=new THREE.TextureLoader();
  const config=[{name:'Daddy Bot',file:'daddy-bot.fbx',base:'Bots_Dad_Bot_AlbedoTransparency.png',normal:'Bots_Dad_Bot_Normal.png',emission:'Bots_Dad_Bot_Emission.png',metal:'Bots_Dad_Bot_MetallicSmoothness.png'}];
  const baseURL=new URL('./models/',import.meta.url);
  function loadTexture(file,srgb=false){return textureLoader.loadAsync(new URL(file,baseURL).href).then(t=>{if(srgb)t.colorSpace=THREE.SRGBColorSpace;textures.push(t);return t})}
  function packMetalRough(texture){const img=texture.image,c=document.createElement('canvas');c.width=img.width;c.height=img.height;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);const d=ctx.getImageData(0,0,c.width,c.height);for(let i=0;i<d.data.length;i+=4){const metal=d.data[i],rough=255-d.data[i+3];d.data[i]=0;d.data[i+1]=rough;d.data[i+2]=metal;d.data[i+3]=255}ctx.putImageData(d,0,0);const t=new THREE.CanvasTexture(c);textures.push(t);return t}
  const materials=[];let preset='material';
  function setMode(mode){preset=mode;for(const {mesh,original,wire} of materials){mesh.material=mode==='normal'?original.normal:mode==='clay'?original.clay:mode==='wire'?original.wire:original.textured;wire.visible=mode==='overlay'} }
  function setLighting(v){key.position.set(...(v==='side'?[6,2,0]:[4,6,5]));key.intensity=v==='side'?3.7:3;fill.intensity=v==='side'?.7:1.6}
  function resize(){const w=area.clientWidth,h=area.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
  const observer=new ResizeObserver(resize);observer.observe(area);resize();
  let initialPosition=null,initialTarget=null;
  function reset(){if(initialPosition){camera.position.copy(initialPosition);controls.target.copy(initialTarget);controls.update()}}
  function animate(){if(disposed)return;frame=requestAnimationFrame(animate);controls.update();renderer.render(scene,camera)}
  async function loadModel(index){
    status.textContent=document.documentElement.lang==='en'?'Loading model and textures…':'模型與貼圖載入中…';
    const c=config[index];const [object,base,normal,emissive,packed]=await Promise.all([new FBXLoader().loadAsync(new URL(c.file,baseURL).href),loadTexture(c.base,true),loadTexture(c.normal),loadTexture(c.emission,true),loadTexture(c.metal)]);
    if(disposed)return;
    model=object;const mr=packMetalRough(packed);
    const meshes=[];object.traverse(mesh=>{if(mesh.isMesh)meshes.push(mesh)});meshes.forEach(mesh=>{const textured=new THREE.MeshStandardMaterial({map:base,normalMap:normal,emissiveMap:emissive,emissive:0xffffff,emissiveIntensity:1,metalnessMap:mr,roughnessMap:mr,metalness:1,roughness:1});const clay=new THREE.MeshStandardMaterial({color:0xb9c4bc,roughness:.75});const wireMat=new THREE.MeshBasicMaterial({color:0x90e7be,wireframe:true});const normalMat=new THREE.MeshNormalMaterial();const overlayMat=new THREE.MeshBasicMaterial({color:0x82efbe,wireframe:true,transparent:true,opacity:.65,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
      const wire=mesh.isSkinnedMesh?new THREE.SkinnedMesh(mesh.geometry,overlayMat):new THREE.Mesh(mesh.geometry,overlayMat);if(mesh.isSkinnedMesh)wire.bind(mesh.skeleton,mesh.bindMatrix);wire.raycast=()=>{};wire.visible=false;mesh.add(wire);materials.push({mesh,wire,original:{textured,clay,wire:wireMat,normal:normalMat}});mesh.material=textured;
    });scene.add(object);const bounds=new THREE.Box3().setFromObject(object),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());const extent=Math.max(size.x,size.y,size.z)||1;controls.target.copy(center);camera.near=extent/1000;camera.far=extent*100;camera.updateProjectionMatrix();camera.position.copy(center).add(new THREE.Vector3(extent*.9,extent*.55,extent*1.6));controls.minDistance=extent*.25;controls.maxDistance=extent*8;controls.update();initialPosition=camera.position.clone();initialTarget=center.clone();setMode(preset);status.textContent='';
  }
  const mode=root.querySelector('[data-viewer-mode]'),light=root.querySelector('[data-viewer-light]'),resetButton=root.querySelector('[data-viewer-reset]');
  mode.addEventListener('change',()=>setMode(mode.value));light.addEventListener('change',()=>setLighting(light.value));resetButton.addEventListener('click',reset);
  try{await loadModel(0);if(disposed)throw new Error('Viewer closed');animate()}catch(e){observer.disconnect();controls.dispose();renderer.dispose();renderer.domElement.remove();textures.forEach(t=>t.dispose());throw e}
  return {dispose(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();if(model)model.traverse(o=>{if(o.geometry)o.geometry.dispose()});for(const {original,wire} of materials){Object.values(original).forEach(m=>m.dispose());wire.material.dispose()}textures.forEach(t=>t.dispose());renderer.dispose();renderer.domElement.remove()}};
}
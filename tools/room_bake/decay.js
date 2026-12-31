// Death-room pass only. Depth-test the actual meshes, including narrow gaps
// under the shade, around the lamp stem, and between books on the shelf.
import * as T from 'three';

// These changes are confined to the disposable death bake. Geometry in
// front of the wall is depth-tested against the lamp, desk and monitor.
function ageProps(room,book){
  const fabric=room.getObjectByName('window_curtain_cloth');
  const hem=fabric.geometry.attributes.position;
  const cols=fabric.geometry.parameters.widthSegments+1;
  const v=(x,y,z)=>new T.Vector3(x,y,z);
  const patch=(group,geometry,surface)=>{
    const mesh=new T.Mesh(geometry);
    mesh.userData.decay=surface;
    group.add(mesh);return mesh;
  };
  // Follow the corrugations. The wet fringe gathers at the sill and longer
  // threads hang down past its right end.
  for(let i=0;i<cols;i++){
    const j=hem.count-cols+i;
    const sag=.003+.011*Math.pow(.5+.5*Math.cos(i*1.13),2);
    const pin=v().fromBufferAttribute(hem,j);
    pin.y-=sag;
    pin.z+=sag*.64;
    hem.setXYZ(j,pin.x,pin.y,pin.z);
    if(i%5===1||i%7===2)continue;
    const drop=.012+.056*Math.pow(.5+.5*Math.sin(i*5.3),3);
    const end=pin.clone().add(v(.008*Math.sin(i*1.31),-drop,.004));
    const bend=pin.clone().lerp(end,.58);
    bend.x+=.003*Math.cos(i*1.66);
    if(end.x+fabric.position.x<-.50){
      // Stick to the sill top rather than running through it.
      end.y=Math.max(end.y,1.080-fabric.position.y);
      bend.y=(pin.y+end.y)*.5;
      end.z+=.8*drop;
    }
    patch(fabric,new T.TubeGeometry(new T.CatmullRomCurve3([pin,bend,end]),
      7,i%3?.0008:.0017,5,false),10);
  }
  hem.needsUpdate=true;

  // Tilt each label with its book about the same lower corner. The original
  // live plate still shows straight spines behind the new gaps, so the deep
  // shelf backing must be opaque there.
  const spines=room.children.filter(o=>o.isMesh && o.position.z===-1.28 &&
    o.geometry.parameters.depth===.165 && o.position.y>1.46);
  for(const [i,spine] of spines.entries()){
    const band=room.children.find(o=>o.isMesh && o.position.x===spine.position.x &&
      o.geometry.parameters.depth===.167);
    const angle=.134-i*.011, {width,height}=spine.geometry.parameters;
    const pivot=spine.position.clone().sub(v(width/2,height/2,0));
    for(const [o,role] of [[spine,11],[band,12]]){
      o.position.sub(pivot).applyAxisAngle(v(0,0,1),angle).add(pivot);
      o.rotation.z=angle;
      o.userData.decay=role;
    }
    if(i%3!==1)continue;
    for(let j=0;j<4;j++){
      const page=patch(spine,new T.PlaneGeometry(.004,.035,2,6),13);
      page.position.set((j-1.5)*.005,height/2-.012+.009*Math.sin(j*1.7+i),.077);
      page.rotation.z=(j-1.5)*.14;
    }
  }
  patch(room,new T.PlaneGeometry(.49,.295),14).position.set(1.15,1.602,-1.393);

  // Separate layers lift at the outer corners. Keep the middle of the paper
  // flush with the old page so the live pen and its strokes still line up.
  const pageSize=book.children[1].geometry.parameters;
  for(const side of [-1,1])for(let i=0;i<4;i++){
    const g=new T.PlaneGeometry(1,1,24,14),pos=g.attributes.position;
    for(let j=0;j<pos.count;j++){
      const u=pos.getX(j)+.5,w=pos.getY(j)+.5;
      const edge=u*u*w*w;
      const curl=.021+.004*i+.004*Math.sin(7*u+i*.37);
      pos.setXYZ(j,side*(pageSize.width/2-.083*(1-u)-.002*i-.009*edge),
        -.0018+.0005*i+edge*curl,-pageSize.depth/2+.089*(1-w)+.0016*i+.006*edge);
    }
    g.computeVertexNormals();
    patch(book,g,13);
  }
}

export async function decay({scene,room,book,stream,W,H}){
  const loader=new T.TextureLoader();
  const pbr='/assets/momo-games/img/games/pbr/';
  const textures=await Promise.all(['rough_plaster_broken','nor_gl','Displacement','worn_mossy_plasterwall',
    pbr+'wood_table_worn_diff.jpg',pbr+'denim_fabric_diff.jpg'].map(async name=>{
    const file=name.startsWith('/')?name:new URL('./decay/'+name+'.webp',import.meta.url).href;
    const t=await loader.loadAsync(file);
    t.wrapS=t.wrapT=T.RepeatWrapping;
    return t;
  }));
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(W,H,false);
  scene.background=null;
  const wall=room.children.find(o=>o.isMesh&&o.position.z===-1.43);
  const desk=scene.getObjectByName('desk_shake_group').children[0].material;
  if(!wall||!desk)throw Error('room.js surface missing');
  ageProps(room,book);
  const kind=o=>{
    if(o.userData.decay)return o.userData.decay;
    if(o===wall)return 1;
    if(o.material===desk)return 2;
    for(let q=o;q;q=q.parent){
      if(q===book)return 3;
      if(q.name==='desk_book')return 4;
      if(q.name==='window_curtain_cloth')return 5;
      if(q.name==='lamp_shade')return 6;
      if(q.name==='window_glass')return 7;
      if(q.name==='monitor_glass')return 8;
      if(q.name==='study_chair_group')return 9;
    }
    return 0;
  };
  const material=new Map();
  const uniforms=Object.fromEntries(['plaster','normals','heightField','damp','wood','cloth'].map((k,i)=>[k,{value:textures[i]}]));
  scene.traverse(o=>{
    if(!o.isMesh)return;
    const id=kind(o);
    if(!material.has(id))material.set(id,new T.ShaderMaterial({
      uniforms:{...uniforms,surface:{value:id}},side:T.DoubleSide,
      vertexShader:`
        varying vec3 world;
        varying vec2 local;
        void main(){
          local=uv; world=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`,
      fragmentShader:`
        varying vec3 world;
        varying vec2 local;
        uniform sampler2D plaster,normals,heightField,damp,wood,cloth;
        uniform int surface;
        float hash(vec2 p){
          vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
        }
        float noise(vec2 p){
          vec2 a=floor(p),f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),
            mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
        }
        void main(){
          vec2 uv=local;
          float dust=hash(gl_FragCoord.xy);
          float light=.027,opacity=.21;
          if(surface==1||surface==14){
            // The plaster spans the entire back wall. Restrict seepage to
            // the window reveal, under the sill and along the low boards.
            vec2 q=world.xy;
            vec2 st=q/1.81+vec2(.31,.685);
            float h=texture(heightField,st).r;
            vec2 slope=texture(normals,st).rg-.5;
            float edge=max(0.,texture(heightField,st+vec2(.005,-.002)).r-h-.018);
            float paint=texture(plaster,st).g;
            vec2 flow=q*vec2(26.,3.4);
            float wick=.62*noise(flow)+.38*noise(3.2*flow);
            float window=1.-smoothstep(-.62,-.21,q.x);
            float sill=window*(1.-smoothstep(.015,.32+.26*wick,1.05-q.y));
            float leak=exp(-abs(q.x+.49)*7.);
            float drip=(1.-smoothstep(.04,.29,abs(q.y-.97)))*window;
            float bloom=texture(damp,q*vec2(.87,.65)+.05*wick).g;
            float wet=clamp(.33+.27*sill+.64*leak+.21*drip+.21*wick+.35*(1.-smoothstep(.2,.82,q.y)),0.,1.);
            float mould=wet*(1.-smoothstep(.13,.62,bloom));
            float plasterLight=.30+.61*(paint-.49)+dot(slope,vec2(.94,.51))-.12*max(0.,.47-h)*2.-1.36*edge;
            light=clamp(plasterLight,.046,.61)*(1.-.86*mould)*(1.-.64*sill*wick);
            opacity=.57+.25*wet;
            // Soft shading under the sill and near the corners.
            light*=1.-.58*window*exp(-abs(q.y-1.034)*22.);
            light*=.79+.21*smoothstep(.16,.65,abs(q.x));
            if(surface==14){
              float backing=smoothstep(.0,.112,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
              float shadow=smoothstep(.915,.986,q.x)*(1.-smoothstep(1.649,1.732,q.y));
              opacity=mix(opacity,1.,backing);
              light*=1.-.58*shadow;
            }
          }else if(surface==2){
            vec2 board=world.xz;
            float grain=texture(wood,board*vec2(.94,1.28)).g;
            float wear=noise(board*vec2(3.,36.));
            float wipe=smoothstep(.125,.45,length((board-vec2(.03,.36))*vec2(.92,1.5)));
            light=.036+.41*grain+.064*wear+.055*dust;
            opacity=.26+.22*wipe;
          }else if(surface==3||surface==4){
            float pulp=noise(uv*vec2(46.,19.));
            float field=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
            float front=field-.038*pulp-.021*noise(uv*61.);
            float tide=1.-smoothstep(.002,.013,abs(front-.055));
            float speck=smoothstep(.82,.94,noise(uv*149.));
            light=.20+.083*pulp+.076*dust;
            opacity=.17+.18*(1.-smoothstep(.0,.14,front))+.21*tide+.25*speck;
            if(surface==4){
              light*=.69;
              opacity+=.08+.065*sin(uv.y*127.);
            }
          }else if(surface==5||surface==9){
            vec2 weave=world.xy*vec2(3.1,1.1);
            float fibre=texture(cloth,weave).g;
            float folds=noise(weave*vec2(19.,2.));
            float wet=smoothstep(.1,.56,1.74-world.y+.24*folds);
            float bleed=noise(weave*vec2(37.,3.8))*.55+.45*noise(weave*vec2(171.,26.));
            float soak=smoothstep(.26,.78,bleed+.18*wet);
            light=(.022+.24*fibre+.064*folds)*(1.-.79*soak);
            opacity=.26+.41*wet+.085*soak;
          }else if(surface==6){
            float soot=noise(uv*vec2(72.,8.))*.33+.67*noise(uv*vec2(10.,5.));
            light=.045+.15*soot;
            opacity=.22+.31*smoothstep(.53,.93,soot);
          }else if(surface==7){
            light=.003;
            opacity=.42;
          }else if(surface==8){
            light=.017;
            opacity=.54;
          }else if(surface==10){
            light=.045+.064*noise(world.xy*vec2(163.,48.));
            opacity=.91;
          }else if(surface==11||surface==12){
            float water=noise(world.xy*vec2(100.,33.));
            float baseNoise=noise(world.xy*vec2(40.,3.));
            float edge=1.-smoothstep(.0,.12,min(uv.x,1.-uv.x));
            float damp=1.-smoothstep(1.48,1.59,world.y-.053*water);
            light=(surface==12?.22:.084)+.078*baseNoise+.039*water;
            light*=1.-.67*damp-.26*edge;
            opacity=.95;
          }else if(surface==13){
            float mottling=noise(uv*vec2(12.,11.));
            float rim=smoothstep(.95,1.,max(uv.x,uv.y));
            light=.18+.073*mottling+.04*dust+.084*rim;
            opacity=.84;
          }
          gl_FragColor=vec4(vec3(light)*opacity,opacity);
        }`
    }));
    o.material=material.get(id);
  });
  renderer.render(scene,stream);
  const canvas=document.createElement('canvas');
  canvas.width=W;canvas.height=H;
  const c=canvas.getContext('2d');
  c.drawImage(renderer.domElement,0,0);
  const shade=c.createRadialGradient(W*.5,H*.5,H*.23,W*.5,H*.5,W*.57);
  shade.addColorStop(0,'rgba(0,0,0,0)');shade.addColorStop(1,'rgba(0,0,0,.54)');
  c.fillStyle=shade;c.fillRect(0,0,W,H);
  const encoded=canvas.toDataURL('image/webp',.96);
  renderer.dispose();
  return encoded.split(',')[1];
}

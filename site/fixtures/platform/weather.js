// 窗外同一个机位的三次曝光，与正片一样在夕阳、暮色、夜景之间过渡。
// 一次上传三张静态贴图，之后只更新 dark，转场期间不重绘画布。
export function windowView(T, afternoon, twilight, night){
  return new T.ShaderMaterial({
    uniforms:{
      afternoon:{value:afternoon}, twilight:{value:twilight}, night:{value:night}, dark:{value:0},
    },
    vertexShader:`
      varying vec2 vUv;
      void main(){
        vUv=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 vUv;
      uniform sampler2D afternoon, twilight, night;
      uniform float dark;
      void main(){
        vec4 dusk=texture2D(twilight,vUv);
        gl_FragColor=dark<.5 ? mix(texture2D(afternoon,vUv),dusk,2.*dark)
                            : mix(dusk,texture2D(night,vUv),2.*dark-1.);
        #include <colorspace_fragment>
      }`,
  });
}

// 小水珠挂在窗玻璃上，雨丝在远处下落。以直播时间采样，切换机位不重新下雨。
export function rainGlass(T,parent,width,height,x,y,z){
  const surface=document.createElement('canvas');
  const h=surface.height=384,w=surface.width=Math.round(h*width/height);
  const c=surface.getContext('2d');
  const map=new T.CanvasTexture(surface);
  map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=false;
  map.minFilter=T.LinearFilter;
  const pane=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,
  }));
  pane.position.set(x,y,z);
  parent.add(pane);
  let seed=113;
  const random=()=>((seed=1664525*seed+1013904223>>>0)/4294967296);
  const drops=Array.from({length:Math.round(w*.36)},()=>({
    x:random()*w, y:random()*h, speed:random()<.18?6+random()*22:0,
    radius:.7+random()*1.45, threshold:random()
  }));
  let last,level;
  return (rain,t)=>{
    pane.visible=rain>0;
    const frame=Math.floor(t*20);
    if(!pane.visible || (last===frame && level===rain))return;
    level=rain;
    last=frame;
    c.clearRect(0,0,w,h);
    c.lineWidth=1;
    for(const d of drops){
      if(d.threshold>rain)continue;
      const y=(d.y+t*d.speed)%h;
      const x=d.x+(d.speed?1.4*Math.sin(y*.048+d.x):0);
      c.strokeStyle='rgba(20,31,50,.23)';
      c.beginPath();c.arc(x,y,d.radius,Math.PI,2*Math.PI);c.stroke();
      c.strokeStyle='rgba(231,239,255,.52)';
      c.beginPath();c.arc(x,y,d.radius,0,Math.PI*.79);c.stroke();
      if(d.speed){
        c.strokeStyle='rgba(215,230,255,.20)';
        c.beginPath();c.moveTo(x,y);c.lineTo(x,y-1.2*d.speed);c.stroke();
      }
    }
    c.strokeStyle='rgba(227,237,255,.23)';
    c.beginPath();
    for(const d of drops){
      if(d.threshold>rain*.52)continue;
      const y=(d.y+t*(530+d.radius*260))%(h+42);
      c.moveTo(d.x,y);c.lineTo(d.x+1.7,y-14*d.radius);
    }
    c.stroke();
    map.needsUpdate=true;
  };
}

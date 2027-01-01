// 在已有 VRM 服装的 UV 上织图案，褶皱和缝线继续跟随原材质。
export function dress(T,rig,print) {
  rig.vrm.scene.traverse(o => {
    if (!o.isMesh) return;
    for (const m of [o.material].flat()) {
      if (m.name!=='Tops_01_CLOTH') continue;
      const cv=print.image, c=cv.getContext('2d');
      c.globalCompositeOperation='multiply';
      // 取原版袖口与褶皱，保留新服装独立的胸前刺绣区域。
      c.save();
      c.beginPath(); c.rect(0,0,cv.width,cv.height); c.rect(540,346,79,89);
      c.clip('evenodd');
      c.drawImage(m.map.image,0,0,cv.width,cv.height);
      c.restore();
      c.globalCompositeOperation='source-over';
      const edge=c.createLinearGradient(0,0,1024,0);
      for (const [stop,alpha] of [[0,.11],[.26,.06],[.34,.42],[.43,.02],[.5,.01],[.57,.025],[.66,.41],[.8,.05],[1,.16]]) edge.addColorStop(stop,'rgba(14,4,31,'+alpha+')');
      c.fillStyle=edge;c.fillRect(0,0,1024,980);
      c.fillStyle='#09062a11';
      for (let i=0;i<950;i+=3)c.fillRect(0,i,1024,1);
      print.flipY=false;
      print.colorSpace=T.SRGBColorSpace;
      print.anisotropy=4;
      print.needsUpdate=true;
      m.map=m.shadeMultiplyTexture=print;
      m.uniforms.litFactor.value.setRGB(1,1,1);
      m.uniforms.shadeColorFactor.value.setRGB(.54,.49,.63);
    }
  });
}

// 靠近搁板与台面的软接触阴影，垂直安装时也能贴到墙上。
export function contact(T) {
  const cv=document.createElement('canvas');
  cv.width=cv.height=128;
  const ctx=cv.getContext('2d'),radial=ctx.createRadialGradient(64,64,0,64,64,64);
  radial.addColorStop(0,'#100623');
  radial.addColorStop(.52,'#100623b0');
  radial.addColorStop(1,'#10062300');
  ctx.fillStyle=radial;
  ctx.fillRect(0,0,128,128);
  const map=new T.CanvasTexture(cv);
  map.colorSpace=T.SRGBColorSpace;
  return (parent,x,y,z,w,d,opacity=.58)=>{
    const shade=new T.Mesh(new T.PlaneGeometry(w,d),
      new T.MeshBasicMaterial({map,opacity,transparent:true,depthWrite:false}));
    shade.position.set(x,y,z);
    shade.rotation.x=-Math.PI/2;
    parent.add(shade);
    return shade;
  };
}

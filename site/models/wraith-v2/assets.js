import * as T from 'three';

// 切换网络会中止正在下载的模型与贴图。只重取被中断的资源，保留其余已经载入的部分。
const sources=new Map();
function bytes(url) {
  const key=String(url);
  if(!sources.has(key)){
    sources.set(key,read(url).catch(e=>{sources.delete(key);throw e;}));
  }
  return sources.get(key);
}
async function read(url) {
  for(let attempt=0;;attempt++){
    try{
      const res=await fetch(url);
      if(!res.ok)throw Error('模型资源读取失败 '+res.status+' '+url);
      return await res.arrayBuffer();
    }catch(e){
      if(!(e instanceof TypeError)||attempt>=2)throw e;
      await new Promise(done=>setTimeout(done,350*(attempt+1)));
    }
  }
}

export function imageMap(url,pending) {
  const map=new T.Texture();
  pending.push(bytes(url).then(async data=>{
    const type=url.toString().endsWith('.png')?'image/png':'image/jpeg';
    const src=URL.createObjectURL(new Blob([data],{type}));
    try{
      const image=new Image();
      image.src=src;
      await image.decode();
      map.image=image;
      map.needsUpdate=true;
    }finally{URL.revokeObjectURL(src);}
  }));
  return map;
}

async ()=>{
  const T=await import('three'),{floor3}=await import('/motions/motions/floor3.js');
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(63,16/9,.01,40);
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(512,288);document.querySelector('main').append(renderer.domElement);
  function box(parent,x,y,z,w,h,d,color){
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color}));
    m.position.set(x,y,z);parent.add(m);
  }
  const rooms=[];
  box(scene,3,-.04,0,17,.08,3,0x22222b);
  box(scene,3,2.64,0,17,.08,3,0x13131c);
  for(let i=0;i<4;i++){
    const x=i<2?5:2,z=i%2?1.4:-1.4;
    const g=new T.Group();scene.add(g);g.position.set(x,0,z);g.rotation.y=i%2?Math.PI:0;
    for(const s of [-1,1])box(g,s,1.3,0,1,2.6,.07,0x494752);
    box(g,0,2.34,0,1,.52,.07,0x494752);box(g,0,1,-.035,1,2.15,.01,0x151520);
    const doorPivot=new T.Group();g.add(doorPivot);doorPivot.position.set(-.48,0,.03);
    box(doorPivot,.48,1.04,0,1,2.08,.04,0x635551);
    rooms.push({x,z,floor:3,code:'030'+(i+1),doorPivot,doorAngle:0,targetDoorAngle:0});
  }
  const player={x:-.7,z:0},track=floor3({rooms,dead:['27','小满','夜航','芝士焗饭'],player,emit:()=>{}});
  let time=0;
  window.advance=t=>{
    while(time<t){time+=1/30;player.x=-.7+Math.max(0,time-14)*.67;track.update(time,1/30,player)}
    camera.position.set(player.x,1.43,0);camera.lookAt(t>=18?2:6,1,t>=18?1.4:0);renderer.render(scene,camera);
  };
}

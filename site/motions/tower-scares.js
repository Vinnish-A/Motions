// 筒子楼里跟丢她以后的三段惊吓。这里只管样子和时间标记，什么时候演、声音和灯归 Momo。
import * as T from 'three';

const skin=()=>new T.MeshStandardMaterial({color:0x4a504d,roughness:.7});
const ease=(t,a,b)=>T.MathUtils.smoothstep(t,a,b);

function hand(material){
  const root=new T.Group();
  const palm=new T.Mesh(new T.SphereGeometry(.05,14,10),material);
  palm.scale.set(.86,.4,1.2);
  const wrist=new T.Mesh(new T.CylinderGeometry(.021,.04,.7,12),material);
  wrist.rotation.x=Math.PI/2;wrist.position.set(0,.004,-.37);wrist.scale.y=1;
  root.add(palm,wrist);
  const fingers=[];
  for(const [i,x,len] of [[0,-.034,.052],[1,-.012,.061],[2,.011,.058],[3,.032,.046],[4,-.052,.042]]){
    const base=new T.Group(),mid=new T.Group();
    const thumb=i===4;
    base.position.set(x,0,thumb?.006:.047);
    base.rotation.y=thumb?-.78:(x*2.4);
    const seg=l=>{
      const m=new T.Mesh(new T.CapsuleGeometry(.0112,l,3,8),material);
      m.rotation.x=Math.PI/2;m.position.z=l/2;return m;
    };
    mid.position.z=len;
    const nail=new T.Mesh(new T.SphereGeometry(.0065,8,6),new T.MeshStandardMaterial({color:0x2a2020,roughness:.4}));
    nail.scale.set(1,.4,1.5);nail.position.set(0,.007,len*.9);
    base.add(seg(len),mid);mid.add(seg(len*.86),nail);root.add(base);
    fingers.push([base,mid,i]);
  }
  root.userData.curl=k=>{
    for(const [base,mid,i] of fingers){
      base.rotation.x=-.34*Math.sin(Math.PI*Math.min(1,k))-.1+.18*k;
      mid.rotation.x=.24+(.62+.05*i)*k;
    }
  };
  root.userData.curl(0);
  return root;
}

// 门底下伸出一只手，摸到传单，停一下，再慢慢拖进屋里。挂在门框的组下面，+z 朝走廊。
export const doorHandId='act5_door_hand_pull';
export function doorHand(paperMaterial){
  const root=new T.Group(),palm=hand(skin());
  const paper=new T.Mesh(new T.PlaneGeometry(.27,.36,1,6),paperMaterial);
  paper.rotation.x=-Math.PI/2;paper.rotation.z=.22;
  root.add(palm,paper);
  const duration=5.2,start=.86;
  return {root,duration,
    update(t){
      const out=ease(t,.15,1.35),grab=ease(t,1.7,2.05),pull=ease(t,2.5,4.7);
      // 指尖先试探着点两下，再往前够
      const feel=Math.sin(Math.min(1,Math.max(0,(t-.9)/.8))*Math.PI*2)*.018;
      const z=-.34+out*.94-pull*1.3;
      palm.position.set(.05+feel,.034+.012*Math.sin(Math.PI*grab),z);
      palm.rotation.y=.08*Math.sin(t*2.1)*(1-pull);
      palm.userData.curl(.25*out+.75*grab);
      paper.position.set(.02,.009,start-pull*1.3);
      paper.visible=paper.position.z>.02;
      palm.visible=palm.position.z>-.3;
      return t<duration;
    }};
}

// 上一层栏杆缝里垂下来的头发和扒着扶手的手。被抬头看见，就一把一把抽上去。
export const stairHairId='act5_stair_hair_withdraw';
export function stairHair(){
  const root=new T.Group(),hair=new T.Group();
  const black=new T.MeshStandardMaterial({color:0x060608,roughness:.42});
  const strands=170,mesh=new T.InstancedMesh(new T.CylinderGeometry(.0085,.0022,1,5).translate(0,-.5,0),black,strands);
  const at=new T.Object3D();
  for(let i=0;i<strands;i++){
    // 湿头发结成七八绺，绺和绺之间才漏光
    const lock=i%8,r=n=>(Math.sin(i*12.9+n*78.2)*43758.5%1+1)%1;
    at.position.set((lock-3.5)*.066+(r(1)-.5)*.075,.02,(r(2)-.5)*.1);
    at.rotation.set((r(3)-.5)*.1,0,(r(4)-.5)*.09-(at.position.x*.16));
    at.scale.set(1,.7+.34*Math.sin(lock*2.3)+r(5)*.3,1);
    at.updateMatrix();mesh.setMatrixAt(i,at.matrix);
  }
  mesh.frustumCulled=false;hair.add(mesh);
  root.add(hair);
  const hands=[-.36,.36].map(x=>{
    const h=hand(skin());
    h.children[1].visible=false;h.scale.setScalar(1.1);
    h.position.set(x,.03,.05);h.rotation.set(.7,x>0?.2:-.2,0);h.userData.curl(.72);
    root.add(h);return h;
  });
  const duration=1.5;
  return {root,duration,
    update(t){
      for(const [i,h] of hands.entries()){
        const k=ease(t,.05+i*.16,.34+i*.16);
        h.userData.curl(.72-.6*k);h.position.z=.05-.32*k;h.visible=k<.98;
      }
      // 两下停顿，不匀速
      const up=.34*ease(t,.18,.42)+.3*ease(t,.58,.78)+.75*ease(t,.94,1.4);
      hair.position.y=up;
      return t<duration;
    },
    sway(now){hair.rotation.z=Math.sin(now*.8)*.018;}
  };
}

// 晾着的衣服后面站着的人：低头垂手，只有头跟着玩家一点点抬起来。
export const watcherId='act5_laundry_watcher';
export function watcher(figure,t,seen){
  const lift=ease(seen,.35,1.5);
  figure.setBoneCharEuler('hips',.02,0,-.035);
  figure.setBoneCharEuler('spine',.06,0,-.045);
  figure.setBoneCharEuler('chest',.08,0,-.04);
  figure.setBoneCharEuler('upperArmL',.1,.04,-1.25);
  figure.setBoneCharEuler('upperArmR',-.04,-.04,1.22);
  figure.setBoneCharEuler('neck',.2-.18*lift,0,.08);
  figure.setBoneCharEuler('head',.42-.42*lift,0,-.16-.12*lift);
}

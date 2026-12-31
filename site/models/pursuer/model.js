import {still,lift,whisper,peek} from '../../motions/wraith-v2-presence.js';
import {lunge,drag,crawl} from '../../motions/wraith-v2-hunt.js';
import {contactSampler} from '../../motions/pursuer-contacts.js';
import {abdomen} from './abdomen.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {head} from './head.js';
import {elbow} from './elbow.js';
import {passiveArm} from '../../motions/pursuer-arm.js';
import {hair} from './hair.js';
import {wardrobe} from './wardrobe.js';

// 楼内追逐和抓获特写共用两米身量。其他小游戏各自的座位与镜头沿用原比例。
export const rebuild=rig=>assemble(rig,2.00);
export const minigameActor=rig=>assemble(rig,1.80);

async function assemble(rig,height){
  const ch=rig.ch;
  // 原配裸足底高 14.703 mm，直立时从足底到发顶 1.600715 m。
  // 身高在动作反解之前生效，门框和台阶仍用关卡里的实际坐标。
  rig.standingHeightM=height;
  ch.modelPivot.scale.setScalar(rig.standingHeightM/1.600715);
  const soleOffset=.014703*ch.modelPivot.scale.y;
  ch.modelPivot.position.y=-soleOffset;
  ch.modelPivot.getObjectByName('body').visible=false;
  rig.poses={
    dead_stillness:still,stare_head_lift:lift,doorway_half_face:peek,
    gonjiam_whisper_spasm:whisper,blackout_blink_lunge:lunge,butoh_limp_drag:drag,stair_crawl:crawl
  };
  const gltf=await new GLTFLoader().loadAsync('/models/momo-aloof.vrm');
  const parts=wardrobe(ch,gltf);
  parts.abdomen=abdomen(ch,parts['Tops_01_CLOTH']);
  const portrait=head(ch,gltf);
  elbow(ch,parts['Body_00_SKIN']);
  const arm=passiveArm(ch);
  const locks=hair(ch,gltf);
  rig.pursuer={soleOffset,head:portrait,parts,locks,source:gltf.scene};
  const sample=contactSampler(rig);
  rig.updateSurface=p=>{
    ch.root.updateMatrixWorld(true);
    portrait.update(p);
    locks.update(p);
    const report=arm(p);
    if(p.m?.travel!=null)sample(p,report);
    return report;
  };
}

"""Check Ω's two seated clips in a real preview, including cancel and re-entry."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class Local(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


SAMPLE = """async ({clip,cut,rate})=>{
  const {ensurePenHolderProp,PEN_L}=await import('./fixtures/pen-holder-prop.js');
  const p=motionLab._preview,{perf,rig}=p;
  motionLab.setIdleAlive(false);
  const prop=ensurePenHolderProp(rig,perf.env.cfg);
  prop.resetUpright();
  const {pos,quat}=prop.slotInsideTransform(0);
  const cap=pos.add(new pos.constructor(0,PEN_L*.43,0).applyQuaternion(quat));
  const original=prop.pens[0].mesh.position.clone();
  const events=[];
  const off=perf.on('motionCue',e=>events.push(e.phase));
  const step=()=>p.update(1/rate);
  for(let i=0;i<rate*1.5;++i) step();
  const motion=perf.play(clip,{now:true,force:true});
  let nearest=Infinity, smile=0, turn=0, wrist=0;
  let elapsed=0;
  while(perf.layers.body?.name===clip){
    step();
    elapsed+=1/rate;
    if(prop.state!=='upright'||prop.heroOffscreen||!prop.pens[0].inHolder||
       original.distanceTo(prop.pens[0].mesh.position)>.00001) throw Error('Pen ownership changed');
    nearest=Math.min(nearest,rig.effectorWorld('L','pinch').distanceTo(cap));
    wrist=Math.max(wrist,Math.abs(rig.jointMetrics().L.wristSideDeg));
    turn=Math.max(turn,Math.abs(rig.s.head.x.y));
    smile=Math.max(smile,(rig._clipDetachedSmileL||0)-(rig._clipDetachedSmileR||0));
    if(cut && elapsed>=cut) perf.cancelClip(clip);
    if(elapsed>6) throw Error('No completion for '+clip);
  }
  const result=await motion;
  if(rig._clipDetachedSmileL || rig._clipDetachedSmileR) throw Error('Smile left active');
  off();
  for(const name of ['Fcl_BRW_Sorrow','Fcl_MTH_Joy','Fcl_EYE_Joy','Fcl_EYE_Close','Fcl_BRW_Surprised'])
    if(rig.morphX[name]) throw Error('Morph left on after clip: '+name);
  return {elapsed,events,nearest,wrist,turn,smile,done:result.done};
}"""


def main():
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Local, directory=ROOT / 'site')) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
                page = browser.new_page()
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
                page.goto(f'http://127.0.0.1:{server.server_port}/?paused=1')
                page.wait_for_function('!!window.motionLab', timeout=60000)
                for clip, cues, cut in [('glory_guard_pen', ['shield', 'miss', 'wry_smile'], 1.2),
                                        ('glory_final_slap', ['impact'], .5)]:
                    for stop, rate in [(cut, 60), (0, 60), (0, 30), (0, 15)]:
                        got = page.evaluate(SAMPLE, {'clip': clip, 'cut': stop, 'rate': rate})
                        print(clip, rate, got)
                        assert not errors, errors
                        assert got['done'] == (stop == 0)
                        assert got["wrist"] <= 20, got
                        assert got['events'] == (cues[:1] if stop else cues)
                        if clip == 'glory_guard_pen':
                            assert got['nearest'] < .005
                            if not stop:
                                assert got['smile'] > .30
                        else:
                            assert got['turn'] > .70
                browser.close()
        finally:
            server.shutdown()
            thread.join()


if __name__ == '__main__':
    main()

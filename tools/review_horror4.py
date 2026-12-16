"""Capture the live stage, advancing the performer between sampled frames."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
import io,sys

root=Path(__file__).resolve().parents[1]
site=root.parent/'site'
class Files(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def translate_path(self,path):
        rel=Path(super().translate_path(path)).relative_to(Path.cwd())
        if path.startswith('/motions/'):return str(root/'site'/Path(*rel.parts[1:]))
        if path.startswith('/models/'):return str(root/'site'/rel)
        if path.startswith('/img/'):return str(root/'assets/momo-games'/rel)
        return str(site/rel)

shots={
'act4_underdesk_return':[.12,1.7,3.8,5.8,6.6,7.5,8.8,10.2],
'act5_glass_hold':[.1,3,5,6.3,12,16,18,21.3],
'act3_wet_merge':[.2,2,6,10,14,17,19.5,22],
'act4_empty_turn':[.1,6,11,16,20,23,27,29.9],
'act5_age_1030':[.2,2,4,7,10,12,14,16.9],
'act5_floor3_doors':[0,3,6,9,12,15,18,21]}
setup="""async id=>{
 const {createStage}=await import('/js/stage/stage.js');
 const stage=WW.stage=await createStage(document.querySelector('main'),{idle:false,seed:12});
 stage._manual();const p=stage.performer;p.penInHand=false;
 for(let i=0;i<45;i++)p.update(1/60);
 p.on('glass_contact',v=>console.log(JSON.stringify(v)));
 p.play(id);let t=0;
 window.advance=at=>{
   while(t+1/30<at){p.update(1/30);t+=1/30}
   stage._tick(at-t);t=at;
 };
}"""
with ThreadingHTTPServer(('127.0.0.1',0),Files) as server,sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    b=pw.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    imports=next(l for l in (site/'index.html').read_text().splitlines() if 'importmap' in l)
    for name in sys.argv[1:] or shots:
        p=b.new_page(viewport={'width':512,'height':288})
        p.on('pageerror',lambda e:print(e,flush=True))
        p.on('console',lambda m:print(m.text,flush=True) if m.type in ('log','error') else None)
        p.route('**/shot.html',lambda r:r.fulfill(content_type='text/html',body=imports+'<body style="margin:0"><main style="width:512px;height:288px"></main>'))
        p.goto(f'http://127.0.0.1:{server.server_port}/shot.html')
        p.evaluate((root/'tools/floor3-shot.js').read_text() if name=='act5_floor3_doors' else setup,name)
        sheet=Image.new('RGB',(2048,620),'#12121a')
        for i,t in enumerate(shots[name]):
            p.evaluate('t=>advance(t)',t)
            x,y=i%4*512,i//4*310
            sheet.paste(Image.open(io.BytesIO(p.screenshot())),(x,y))
            ImageDraw.Draw(sheet).text((x+8,y+290),f'{name}   {t}s',fill='white')
        sheet.save(root/'review'/f'{name}.png')
        print(name,flush=True)
        p.close()

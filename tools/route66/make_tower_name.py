# 給水塔の文字: 赤い細い線のふちどりだけの「BAGDAD」(中と背景は透明 = タンクの黄色が見える) → photo/66_tower_name.png
import base64
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg = b.new_page()
    u = pg.evaluate("""()=>{const c=document.createElement('canvas');c.width=1024;c.height=256;const g=c.getContext('2d');g.font='700 262px Arial, "Liberation Sans", sans-serif';g.textAlign='center';g.textBaseline='alphabetic';g.lineJoin='round';
      const w=[...'BAGDAD'].map(q=>g.measureText(q).width),gap=12,all=w.reduce((a,v)=>a+v+gap,-gap),k=Math.min(1,990/all);let x=(1024-all*k)/2;
      [...'BAGDAD'].forEach((q,i)=>{g.save();g.translate(x+w[i]*k/2,222);g.scale(k,1);g.rotate([0,.012,-.01,.008,-.012,.01][i]);g.strokeStyle='rgba(170,60,24,.45)';g.lineWidth=13;g.strokeText(q,0,0);g.strokeStyle='#9c1408';g.lineWidth=9;g.strokeText(q,0,0);g.restore();x+=(w[i]+gap)*k});return c.toDataURL()}""")
    open('photo/66_tower_name.png', 'wb').write(base64.b64decode(u.split(',')[1]))

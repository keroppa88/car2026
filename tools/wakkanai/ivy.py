# 大河原侯爵邸の壁の蔦: 利用者の木の絵(picture/akagi/trees.webp の低木・下段の左 2 つ)の葉だけを切り抜いて、壁に貼りつく形に並べる。絵は描かない
import numpy as np, random, math
from PIL import Image
import cv2
random.seed(7); np.random.seed(7)
art=Image.open('picture/akagi/trees.webp').convert('RGBA'); W=H=1024
src=[art.crop((60,1690,460,1880)),art.crop((40,1780,470,1960)),art.crop((560,1690,960,1880))]
tiles=[]
for s in src:                                      # 葉のかたまりを丸く切り出す(枝や幹の下のほうは使わない)
    for _ in range(9):
        r=random.randint(52,84); x=random.randint(r,s.width-r); y=random.randint(min(r,s.height//2),max(s.height-r,s.height//2))
        c=s.crop((x-r,y-r,x+r,y+r)); a=np.array(c); 
        if (a[...,3]>128).mean()<.62: continue
        n=cv2.GaussianBlur(np.random.rand(2*r,2*r),(0,0),3.2); n=(n-n.mean())/n.std(); g=np.hypot(*np.mgrid[-r:r,-r:r])/r+.17*n<.70; a[...,3]=a[...,3]*g;   # 丸い切り口が見えないよう、縁を葉の大きさでぎざぎざに
        tiles.append(Image.fromarray(a))
print('かたまり',len(tiles))
# 蔦の高さ: 両はしは 0、真ん中が高いでこぼこの山
def top(x):
    t=x/W; hill=math.sin(math.pi*t)**.32
    return H*hill*(.80+.09*math.sin(t*9+1)+.06*math.sin(t*23+.5)+.04*math.sin(t*51))
out=Image.new('RGBA',(W,H))
spots=[]
for _ in range(9000):
    x=random.uniform(0,W); y=random.uniform(0,H)
    e=top(x)-y
    if e<0: continue
    if e<130 and random.random()>.10+(e/130)**1.5: continue
    spots.append((x,y))
for i,(x,y) in enumerate(spots):
    t=random.choice(tiles); k=random.uniform(.46,.66); t=t.resize((int(t.width*k),)*2,Image.LANCZOS).rotate(random.uniform(-70,70),Image.BICUBIC,expand=True)
    shade=(.46+.40*i/len(spots))*random.uniform(.88,1.06); a=np.array(t).astype(float); a[...,:3]*=shade*np.array([.86,.92,.80]); t=Image.fromarray(a.clip(0,255).astype(np.uint8))
    X=int(x-t.width/2); Y=int(H-y-t.height/2); X=max(2,min(W-2-t.width,X)); Y=max(2,Y)
    out.alpha_composite(t,(X,Y),(0,0)) if Y+t.height<=H else out.alpha_composite(t.crop((0,0,t.width,max(1,H-Y))),(X,min(Y,H-1)))
a=np.array(out); solid=a[...,3]>100; mean=a[solid][:,:3].mean(0); a[~solid,:3]=mean; a[...,3]=np.where(solid,255,a[...,3])
Image.fromarray(a).resize((768,768),Image.LANCZOS).save('picture/wakkanai/ivy.webp',quality=86,exact=True); print(mean)
b=Image.new('RGB',(W,H),(200,184,150)); b.paste(Image.fromarray(a),mask=Image.fromarray(a[...,3])); b.save('/tmp/ivy.png')

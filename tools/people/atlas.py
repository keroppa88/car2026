import json, cv2, numpy as np
P=json.load(open('people.json'))
RH=224; AW=2048; pad=2
x=y=0; atlas=np.zeros((4096,AW,4),np.uint8)
for p in P:
    for v in p['views']:
        im=cv2.imread(v['file'],cv2.IMREAD_UNCHANGED)
        h=RH-2*pad; w=max(1,round(im.shape[1]*h/im.shape[0]))
        im=cv2.resize(im,(w,h),interpolation=cv2.INTER_AREA)
        if x+w+2*pad>AW: x=0; y+=RH
        atlas[y+pad:y+pad+h,x+pad:x+pad+w]=im
        v['uv']=[x+pad,y+pad,w,h]; x+=w+2*pad
H=y+RH; print(H); assert H<=2048
H2=2048; atlas=atlas[:H2]
# 透明部分にまわりの色をにじませる(縁が黒くならないように)
rgb=atlas[...,:3].copy(); a=atlas[...,3]
m=(a>8).astype(np.uint8)
for _ in range(4):
    d=cv2.dilate(rgb,np.ones((3,3),np.uint8)); md=cv2.dilate(m,np.ones((3,3),np.uint8))
    rgb[(m==0)&(md>0)]=d[(m==0)&(md>0)]; m=md
atlas[...,:3]=rgb
cv2.imwrite('wakkanai-people.webp',atlas,[cv2.IMWRITE_WEBP_QUALITY,88])
out=[]
for p in P:
    out.append({'s':p['sheet'],'n':p['name'],'h':p['height'],
      'v':[[round(v['uv'][0]/AW,5),round(1-(v['uv'][1]+v['uv'][3])/H2,5),round(v['uv'][2]/AW,5),round(v['uv'][3]/H2,5)] for v in p['views']],
      'a':[round(v['uv'][2]/v['uv'][3],4) for v in p['views']]})
json.dump({'people':out},open('wakkanai-people.json','w'),ensure_ascii=False)

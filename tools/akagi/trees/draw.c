// 枝(先細りの丸棒)と葉(1 枚ずつ)を、真横から見た絵に描く。葉の混み具合から、空の光の届き方(奥・下ほど暗い)も計算する
#include <math.h>
#include <stdlib.h>
#include <string.h>
#define G 56
static float grid[G][G][G], sky[G][G][G];
static unsigned h32(unsigned x){ x^=x>>16; x*=0x7feb352d; x^=x>>15; x*=0x846ca68b; return x^(x>>16); }
static float rnd(unsigned *s){ *s=h32(*s+0x9e3779b9); return (*s>>8)/16777216.f; }
static float vnoise(float x,float y,unsigned seed){ int i=floorf(x),j=floorf(y); float a=x-i,b=y-j; a=a*a*(3-2*a); b=b*b*(3-2*b);
  #define N(p,q) ((h32((unsigned)(p)*73856093u^(unsigned)(q)*19349663u^seed)>>8)/16777216.f)
  return (N(i,j)*(1-a)+N(i+1,j)*a)*(1-b)+(N(i,j+1)*(1-a)+N(i+1,j+1)*a)*b; }
static float sample(float g[G][G][G],float x,float y,float z){ int i=(int)x,j=(int)y,k=(int)z; if(i<0||j<0||k<0||i>=G-1||j>=G-1||k>=G-1) return -1; float a=x-i,b=y-j,c=z-k,r=0; for(int q=0;q<8;q++) r+=g[i+(q&1)][j+((q>>1)&1)][k+(q>>2)]*((q&1)?a:1-a)*(((q>>1)&1)?b:1-b)*((q>>2)?c:1-c); return r; }
// caps: n × [x0 y0 z0 r0 x1 y1 z1 r1 bark]  leaves: m × [x y z len wid ang tilt r g b kind]   out: RES×RES×4 (float 0..1)
// 画面: x = -W/2..W/2, y = 0..H(下が 0)。thick: 葉の混み具合の濃さ
void draw(const float *caps,int n,const float *lf,int m,float W,float H,int RES,float thick,float *out){
  float R=(W>H?W:H)*.62f, sx=RES/W, sy=RES/H; float *zb=malloc(sizeof(float)*RES*RES); for(int i=0;i<RES*RES;i++) zb[i]=-1e9; memset(out,0,sizeof(float)*4*RES*RES); memset(grid,0,sizeof grid);
  float cell=2*R/G;
  #define GX(v) (((v)+R)/cell)
  #define GY(v) (((v)+R*.15f)/cell)
  for(int i=0;i<m;i++){ const float*l=lf+i*11; int a=GX(l[0]),b=GY(l[1]),c=GX(l[2]); if(a>=0&&b>=0&&c>=0&&a<G&&b<G&&c<G) grid[a][b][c]+=l[3]*l[4]*.5f; }
  for(int a=0;a<G;a++)for(int b=0;b<G;b++)for(int c=0;c<G;c++) grid[a][b][c]*=thick/(cell*cell*cell);
  static const float dir[9][4]={{0,1,0,2.2},{.6,.8,0,1.1},{-.6,.8,0,1.1},{0,.8,.6,1.3},{0,.8,-.6,.8},{.8,.35,.49,.7},{-.8,.35,.49,.7},{0,.3,.95,.9},{0,-.5,.87,.35}};
  float tw=0; for(int q=0;q<9;q++) tw+=dir[q][3];
  for(int a=0;a<G;a++)for(int b=0;b<G;b++)for(int c=0;c<G;c++){ float s=0; for(int q=0;q<9;q++){ float d=0,x=a,y=b,z=c; for(int k=0;k<40;k++){ x+=dir[q][0]*1.1f; y+=dir[q][1]*1.1f; z+=dir[q][2]*1.1f; float v=sample(grid,x,y,z); if(v<0) break; d+=v*cell*1.1f; if(d>6) break; } s+=dir[q][3]*expf(-d); } sky[a][b][c]=s/tw; }
  // 枝
  for(int i=0;i<n;i++){ const float*c=caps+i*9; float x0=c[0],y0=c[1],z0=c[2],r0=c[3],x1=c[4],y1=c[5],z1=c[6],r1=c[7]; int bark=c[8]; float dx=x1-x0,dy=y1-y0,L=sqrtf(dx*dx+dy*dy)+1e-6f,ux=dx/L,uy=dy/L,rm=r0>r1?r0:r1;
    int ia=(fminf(x0,x1)-rm+W/2)*sx-1,ib=(fmaxf(x0,x1)+rm+W/2)*sx+1,ja=(fminf(y0,y1)-rm)*sy-1,jb=(fmaxf(y0,y1)+rm)*sy+1; if(ia<0)ia=0; if(ja<0)ja=0; if(ib>=RES)ib=RES-1; if(jb>=RES)jb=RES-1;
    for(int j=ja;j<=jb;j++)for(int k=ia;k<=ib;k++){ float px=(k+.5f)/sx-W/2,py=(j+.5f)/sy,t=((px-x0)*ux+(py-y0)*uy)/L; float tt=t<0?0:t>1?1:t,qx=px-(x0+dx*tt),qy=py-(y0+dy*tt),r=r0+(r1-r0)*tt,side=qx*uy-qy*ux,d=sqrtf(qx*qx+qy*qy); if(r<.6f/sx) r=.6f/sx; if(d>r) continue;
      float nz=sqrtf(1-d*d/(r*r)),z=z0+(z1-z0)*tt+nz*r; int o=(RES-1-j)*RES+k; if(z<zb[o]) continue; zb[o]=z; float u=side/r,cr,cg,cb,v;
      float hgt=py, fine=vnoise(px*90,hgt*22,1),lng=vnoise((u+z0)*4+x0*3,hgt*2.6f,2),big=vnoise(px*7,hgt*3.1f,3);
      if(bark==1){ v=.105f*(.55f+.9f*fine)*(.75f+.5f*lng); cr=v*1.10f;cg=v*.98f;cb=v*.82f; }                       // ミズナラ・コナラ: 縦に深く裂ける灰褐色
      else if(bark==2){ v=(r0<.05f?.12f:.235f)*(.88f+.24f*vnoise(px*14,hgt*40,4)); float s=big>.56f?1:big>.48f?(big-.48f)/.08f:0; cr=v*(1-.28f*s);cg=v*(1.0f-.14f*s);cb=v*(.94f-.30f*s); if(big<.30f){cr*=1.25f;cg*=1.27f;cb*=1.24f;} }   // ブナ: なめらかな灰白色に、まだらの地衣
      else if(bark==3){ float thin=r0<.035f?1:0; v=thin?.10f:.72f*(.90f+.14f*vnoise(px*20,hgt*50,5)); cr=v;cg=v*(thin?.72f:.965f);cb=v*(thin?.55f:.90f); if(!thin){ float mk=vnoise(u*1.3f+7,hgt*13,6); if(mk>.70f&&vnoise(px*3,hgt*70,7)>.40f){ cr*=.20f;cg*=.19f;cb*=.18f; } if(vnoise(u*2.2f,hgt*1.9f,8)>.83f){ cr*=.22f;cg*=.21f;cb*=.20f; } float ft=hgt<.9f?(.9f-hgt)/.9f*vnoise(px*24,hgt*9,9):0; cr*=1-.8f*ft;cg*=1-.8f*ft;cb*=1-.8f*ft; } }   // シラカンバ: 白、横すじと「へ」の字の黒い跡、根元は黒っぽい
      else if(bark==4){ v=.42f*(.75f+.45f*vnoise(px*12,hgt*36,10)); cr=v*1.10f;cg=v*.86f;cb=v*.64f; if(vnoise(px*8,hgt*60,11)>.66f){cr*=.55f;cg*=.50f;cb*=.45f;} }                                        // ダケカンバ: 赤みのあるはだ色、横にめくれる
      else { v=.10f*(.75f+.5f*fine); cr=v;cg=v*.88f;cb=v*.72f; }
      float s=sample(sky,GX(px),GY(py),GX(z)); if(s<0)s=1; float lit=(.22f+.95f*s)*(.42f+.58f*nz)*(1+.10f*u); float *p=out+o*4; p[0]=cr*lit;p[1]=cg*lit;p[2]=cb*lit;p[3]=1; } }
  // 葉: 先のとがった楕円。傾きで細く見える
  for(int i=0;i<m;i++){ const float*l=lf+i*11; float x=l[0],y=l[1],z=l[2],len=l[3]*.5f,wid=l[4]*.5f*fabsf(sinf(l[6])*.85f+.15f),ca=cosf(l[5]),sa=sinf(l[5]); if(wid<.45f/sx)wid=.45f/sx;
    int ia=(x-len+W/2)*sx-1,ib=(x+len+W/2)*sx+1,ja=(y-len)*sy-1,jb=(y+len)*sy+1; if(ia<0)ia=0; if(ja<0)ja=0; if(ib>=RES)ib=RES-1; if(jb>=RES)jb=RES-1;
    float s=sample(sky,GX(x),GY(y),GX(z)); if(s<0)s=1; unsigned sd=i*7919u+13; float e=rnd(&sd),glow=.16f+1.05f*powf(s,.85f), lit=glow*(.72f+.40f*fabsf(cosf(l[6]*1.0f))+.22f*(e-.5f));
    for(int j=ja;j<=jb;j++)for(int k=ia;k<=ib;k++){ float px=(k+.5f)/sx-W/2-x,py=(j+.5f)/sy-y,u=(px*ca+py*sa)/len,v=(-px*sa+py*ca)/wid,a=fabsf(u); if(a>1) continue; float ed=l[10]>.5f?(1-a*a)*(u<0?1:.9f):sqrtf(1-a)*(1+.45f*a); if(fabsf(v)>ed) continue; int o=(RES-1-j)*RES+k; if(z<zb[o]) continue; zb[o]=z; float *p=out+o*4,rib=1-.10f*(fabsf(v)<.14f),half=v>0?1.06f:.95f; float edge=(l[10]>.5f&&fabsf(v)>ed*.72f)?1.35f:1; p[0]=l[7]*lit*rib*half*edge;p[1]=l[8]*lit*rib*half*edge;p[2]=l[9]*lit*rib*half*edge;p[3]=1; } }
  free(zb);
}

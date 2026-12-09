# v1.1.44：Stage2 のステージ名「Bullet Train」の壁画像（stagewall2.png の右の枠）を作る
# 使い方：python3 make_stage_title.py <Wall フォルダー> <出力ファイル>
import sys
from PIL import Image, ImageFilter
import numpy as np
W=sys.argv[1].rstrip('/')+'/'
def load(f): return np.array(Image.open(W+f).convert('RGBA')).astype(int)
def omask(a): return (a[:,:,3]>200)&(a[:,:,0]>200)&(a[:,:,1]>120)&(a[:,:,1]<200)&(a[:,:,2]<120)
w0=load('stagewall0.png'); w1=load('stagewall1.png'); m0=omask(w0); m1=omask(w1)
def cut(m,x0,x1,dy=0):
    g=m[:,x0:x1].copy()
    if dy: g=np.roll(g,dy,axis=0)
    return g
H=64
def blank(w): return np.zeros((H,w),bool)
def rect(g,x0,x1,y0,y1): g[y0:y1+1,x0:x1+1]=True
# 原作の文字（Tutorial は 2 行下にあるので上へ 2 ずらす）
G={'T':cut(m0,443,462,-2),'u':cut(m0,465,484,-2),'t':cut(m1,468,488),'r':cut(m1,426,446),'a':cut(m0,554,574,-2),'i':cut(m1,421,425),'l':cut(m0,575,579,-2)}
G['n']=np.roll(np.rot90(np.rot90(G['u'])),0,axis=0)
# rot180 で上下が入れ替わるので、x ハイト（27〜42 行）に戻す
ys=np.where(G['n'].any(1))[0]; G['n']=np.roll(G['n'],27-ys.min(),axis=0)
xs=np.where(G['n'].any(0))[0]; G['n']=G['n'][:,xs.min():xs.max()+2]
# 新しく作る文字（同じ太さ：横線 3 行、縦線 3 列）
B=blank(20); rect(B,0,2,19,42); rect(B,0,17,19,21); rect(B,0,16,29,31); rect(B,0,18,40,42); rect(B,15,17,19,30); rect(B,16,18,31,42); G['B']=B
e=blank(20); rect(e,0,18,27,29); rect(e,0,2,27,42); rect(e,16,18,27,35); rect(e,0,18,33,35); rect(e,0,18,40,42); G['e']=e
word='Bullet Train'; GAP=3; SP=13
parts=[]
for ch in word:
    if ch==' ': parts.append(blank(SP-GAP)); continue
    g=G[ch]; xs=np.where(g.any(0))[0]; parts.append(g[:,xs.min():xs.max()+1])
mask=np.zeros((H,sum(p.shape[1] for p in parts)+GAP*(len(parts)-1)),bool); x=0
for p in parts: mask[:,x:x+p.shape[1]]|=p; x+=p.shape[1]+GAP
print('word width',mask.shape[1])
out=load('stagewall2.png').copy()
# 右の枠の中の古い文字を消す：枠の中（alpha が 255 未満）の各行を、文字のない列（392）の値で塗る
X0,X1=390,640
for y in range(12,52):
    ref=out[y,392].copy()
    for xx in range(X0,X1):
        if out[y,xx,3]<255 or (out[y,xx,0]<250): out[y,xx]=ref
cx=(400+631)/2; ox=int(round(cx-mask.shape[1]/2))
M=np.zeros((H,640),bool); M[:,ox:ox+mask.shape[1]]=mask
sh=np.roll(np.roll(M,3,axis=0),3,axis=1)&~M
# 文字の周りのやわらかい光（原作の文字の周りの薄い黄色の光に合わせる）
blur=np.array(Image.fromarray(((M|sh)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6))).astype(float)/255
for y in range(12,52):
    for xx in range(X0,X1):
        g=blur[y,xx]
        if g>0.02 and not (M[y,xx] or sh[y,xx]) and out[y,xx,3]<255:
            r0=out[y,xx]; k=min(1.0,g*1.6)
            out[y,xx]=(255,255,int(255-37*k),int(r0[3]+(177-r0[3])*k))
        if sh[y,xx]:
            t=min(1,max(0,(y-19)/24)); v=int(70*(1-t)); out[y,xx]=(v,v,int(v*0.74),255)
        if M[y,xx]: out[y,xx]=(237,156,41,255)
Image.fromarray(out.astype(np.uint8)).save(sys.argv[2])

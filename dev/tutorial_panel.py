# v1.1.38：チュートリアルの説明パネルの土台（Tutorial_info2_9.png の中身を消した枠）と文字入れ
from PIL import Image, ImageDraw, ImageFont
import sys, collections
import os
SRC=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','Resource','Texture','Tutorial')+os.sep
def blank():
    im=Image.open(SRC+'Tutorial_info2_9.png').convert('RGBA'); px=im.load(); W,H=im.size
    rows=[]
    for y in range(H):
        xs=[x for x in range(W) if px[x,y][3]>100]
        rows.append((xs[0],xs[-1]) if xs else None)
    ys=[y for y in range(H) if rows[y]]; top,bot=ys[0],ys[-1]; I=7
    for y in range(top+I,bot-I+1):
        # inset: use the narrowest of rows y-I..y+I so diagonals stay inside
        l=max(rows[k][0] for k in range(y-I,y+I+1) if rows[k]); r=min(rows[k][1] for k in range(y-I,y+I+1) if rows[k])
        for x in range(l+I,r-I+1): px[x,y]=(25,37,21,204)
    return im
FONT='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
def make(lines, page, out, fs=17, extra=None):
    im=blank(); d=ImageDraw.Draw(im); f=ImageFont.truetype(FONT,fs,index=0); fp=ImageFont.truetype(FONT,13,index=0)
    y=20
    for ln in lines: d.text((22,y),ln,font=f,fill=(255,255,255,255)); y+=27
    w=d.textlength(page,font=fp); d.text(((253-w)/2,176),page,font=fp,fill=(255,255,255,255))
    if extra: extra(im,d)
    im.save(out)
if __name__=='__main__':
    make(['テスト'], '-1/3-', '/tmp/test_panel.png')

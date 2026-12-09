# v1.1.38：チュートリアルの説明パネル（Tutorial_info_13〜16.png）を作る。使い方：python3 make_tutorial_panels.py <出力フォルダー>
from tutorial_panel import make, blank, FONT
from PIL import Image, ImageDraw, ImageFont
import sys
OUT=sys.argv[1]
make(['最後にトリガーハッピー','の説明です。','敵を倒す・バリアで弾を','防ぐと、フィーバー','ゲージがたまります。'],'-1/3-',OUT+'/Tutorial_info_13.png',fs=17)
make(['フィーバーゲージが','満タンになると20秒間','トリガーハッピーになり、','4つの砲台が自動で','2倍の速さで連射します。'],'-2/3-',OUT+'/Tutorial_info_14.png',fs=17)
def ex(im,d):
    f=ImageFont.truetype(FONT,17,index=0)
make(['ミッション３','敵を倒す・弾を防いで','フィーバーゲージを','満タンにしろ'],'-3/3-',OUT+'/Tutorial_info_15.png',fs=17)
make(['トリガーハッピー発動！','押さなくても自動で','撃ち続けます。','敵をまとめて倒そう。'],'',OUT+'/Tutorial_info_16.png',fs=17)

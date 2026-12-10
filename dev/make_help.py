# v1.1.49：Help画面の画像に、バリアゲージが 0 になったときの説明を足す
# 使い方：python dev/make_help.py
# 元の画像（v1.1.48 までの Help画面）は dev/help_base/ に置いてあり、そこから Resource/Texture/Menu/ へ書き出す（何度実行しても重ならない）
import pathlib
from PIL import Image, ImageDraw, ImageFont
ROOT = pathlib.Path(__file__).resolve().parent.parent
FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'  # Noto Sans CJK JP Bold（index 0）
LINES = ['バリアゲージが0になるとひびが入り、満タンに回復するまで',
         'バリアは使えません（押すと自機の上に×印）']
BOX = (12, 380, 628, 448)
def make(name):
    im = Image.open(ROOT / 'dev/help_base' / name).convert('RGBA')
    ov = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    d.rounded_rectangle(BOX, radius=8, fill=(0, 0, 0, 205), outline=(57, 255, 57, 255), width=2)
    im = Image.alpha_composite(im, ov); d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, 18, index=0)
    for i, t in enumerate(LINES):
        d.text((BOX[0] + 14, BOX[1] + 7 + i * 29), t, font=f, fill=(255, 255, 255, 255))
    im.convert('RGB').save(ROOT / 'Resource/Texture/Menu' / name)
for n in ['help_scene.png', 'help_scene_touch.png']: make(n)
print('ok')

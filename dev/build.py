# Direcshot 作業用ビルドスクリプト（dev/build.py）
# dev/game.js を、リポジトリ直下の direcshot_v*.html の <script> に埋め込み、
# 指定したバージョンの HTML を作る。HTML の <script> の外にある旧バージョン表記も置き換える。
# 使い方（リポジトリ直下で）：python dev/build.py 1.1.19
#   → direcshot_v1.1.19.html を作り、元の direcshot_v（旧）.html を削除する（同じ版なら上書き）。
# game.js の VERSION 定数は、実行前に手で書き換えておくこと。
import pathlib, re, sys

root = pathlib.Path(__file__).resolve().parent.parent
if len(sys.argv) != 2 or not re.fullmatch(r'\d+\.\d+\.\d+', sys.argv[1]):
    sys.exit('使い方：python dev/build.py X.Y.Z')
ver = sys.argv[1]
src = sorted(root.glob('direcshot_v*.html'))
if len(src) != 1:
    sys.exit('リポジトリ直下に direcshot_v*.html が 1 つだけある状態で実行してください：' + ', '.join(p.name for p in src))
src = src[0]
old = re.fullmatch(r'direcshot_v(\d+\.\d+\.\d+)\.html', src.name).group(1)
js = (root / 'dev' / 'game.js').read_text(encoding='utf-8')
if f"const VERSION = '{ver}';" not in js:
    sys.exit(f"dev/game.js の VERSION が {ver} になっていません")
s = src.read_text(encoding='utf-8')
a = s.index('<script>') + len('<script>'); b = s.rindex('</script>')
out = s[:a].replace(old, ver) + js + s[b:].replace(old, ver)
dst = root / f'direcshot_v{ver}.html'
dst.write_text(out, encoding='utf-8', newline='\n')
if dst != src: src.unlink()
print(f'{src.name} → {dst.name}')

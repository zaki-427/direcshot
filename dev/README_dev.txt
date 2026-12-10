Direcshot 作業用スクリプト（dev フォルダー）

ゲームの開発用です。遊ぶだけなら不要です。

■ 中身
  game.js          ゲーム本体のスクリプト（direcshot_v*.html に埋め込まれているものと同じ）。
                   修正はこのファイルで行う。
  build.py         game.js を HTML に埋め込み、新しいバージョンの HTML を作る。
  sim\             ヘッドレスの Chrome でゲームを早送りして確認するスクリプト。

■ 必要なもの
  ・Python 3
  ・Google Chrome（sim の確認用）
  ・Playwright（sim の確認用）：コマンドプロンプトで
      pip install playwright

■ 新しいバージョンの作り方（リポジトリ直下で実行）
  1. dev\game.js を修正し、先頭付近の const VERSION = 'X.Y.Z'; を新しい番号にする。
  2. python dev\build.py X.Y.Z
     → direcshot_vX.Y.Z.html ができ、元の direcshot_v（旧）.html は削除される。
  3. README_v（旧）.txt の名前を README_vX.Y.Z.txt に変え、更新履歴を書き足す。
  4. index.html の中のバージョン番号（すべて）を書き換える。

■ 確認用スクリプト（sim フォルダー）
  どれも、最初の引数に確認する HTML のパスを指定します。
  出力のファイル（json、png）は、実行したフォルダーにできます。

  sim_stage.py <HTML> <モード> <出力.json>
    ステージを最後まで自動で早送りし、敵の出現・＜！＞・被弾を記録する。
    モード：0＝通常（Stage1）、1＝チュートリアル、S2＝Stage2（?debug&stage=2）
  sim_boss_damage.py <HTML> S2 <出力.json>
    sim_stage.py と同じ。Stage2 のボスに自動でダメージを与え、分裂・速さ・大きさを記録する。
  sim_boss_shot.py <HTML> S2 <出力.json>
    Stage2 のボスが 4 体になった画面（s15_boss.png）を撮り、障害物の真下への弾の数を表示する。
  shot_hud.py <HTML>
    通常・?debug&stage=2・狭い画面の 3 つで、プレイ開始直後の画面（h18_*.png）を撮る。
  sim_stage3.py <HTML> <分岐の選択> <ボスでポインタを撃つ> <出力.json> [フレーム:画像.png ...]（v1.1.46〜）
    Stage3（?debug&stage=3）を最後まで自動で進め、自機の位置・瞬間移動・被弾を記録する。
    分岐の選択は分岐ごとに 0（左）／1（右）を並べる（例 01）。違う向きのときはポインタに弾を当てて切り替える。
    ボスでポインタを撃つは 1 で、ボスの予告中に流れてきたポインタを撃つ。指定したフレームの画面を撮る。
  shot_time.py <HTML>
    900 フレーム進めて、左上のステージ内の時刻の部分（h18b.png）を撮る。

■ チュートリアルの説明パネル（v1.1.38〜）
  make_tutorial_panels.py：Tutorial_info_13〜16.png（フィーバーゲージ・トリガーハッピーの説明とミッション3）を作る。
    python3 make_tutorial_panels.py ../Resource/Texture/Tutorial
  tutorial_panel.py：パネルの土台と文字入れ（Pillow と Noto Sans CJK JP が必要）。

■ ステージ名の画像（v1.1.44〜）
  make_stage_title.py：Wall/stagewall2.png の右の枠に「Bullet Train」を入れる（原作の文字を切り出し、B・e・n は同じ太さで作る）。
    python3 make_stage_title.py ../Resource/Texture/Wall <出力ファイル>

  make_help.py（v1.1.49〜）
    Help画面の画像（Resource/Texture/Menu/help_scene.png・help_scene_touch.png）に、バリアゲージが 0 になったときの説明を足す。
    元の画像は dev/help_base/ にあり、そこから書き出すので何度実行しても重ならない。

  sim/sim_duration.py <HTML>（v1.1.52〜）
    Stage1（?debug）・Stage2（?debug&stage=2）・Stage3（?debug&stage=3）の、開始からボスが出るまでの時間を測る。
    敵は 60 フレーム・300 フレームで倒す 2 通り。

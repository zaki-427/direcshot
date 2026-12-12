
'use strict';
/* =========================================================
   Direc Shot  HTML移植版 v2.0.0
   原作：Direc Shot（2014）C++ / DXライブラリ版のソースを移植
   このファイル：DXライブラリ互換レイヤー（Canvas / HTMLAudio）
   ========================================================= */
const VERSION = '1.1.57';
// v1.1.11：チェック用。URL に ?stage=2 を付けて開くと、Play（タイトルの P キーも）が Stage2（原作に残っていた LINE_3_1〜3_2、ReadStageData3）から始まる
// v1.1.43：デバッグ版は URL に ?debug を付けて開く（例：direcshot_v1.1.43.html?debug）。通常版ではデバッグ用の機能を使えない
const DEBUG = (() => { try { return new URLSearchParams(location.search).has('debug'); } catch (e) { return false; } })();
const STAGE2_CHECK = DEBUG && (() => { try { return new URLSearchParams(location.search).get('stage') === '2'; } catch (e) { return false; } })();
// v1.1.46：Stage3（レール切り替え）の試作。?debug&stage=3 で Stage3 から始める。デバッグ版だけ Stage2 の後に Stage3 へ続ける（通常版は Stage3 の完成後に接続）
const STAGE3_CHECK = DEBUG && (() => { try { return new URLSearchParams(location.search).get('stage') === '3'; } catch (e) { return false; } })();
const M_PI = 3.14159265358979;
const WINDOW_WIDTH = 640, WINDOW_HEIGHT = 480;
const TRUE = true, FALSE = false;
const RAND_MAX = 32767;
// C言語の rand()
function rand() { return Math.floor(Math.random() * (RAND_MAX + 1)); }
// DXライブラリの GetRand(n)：0〜n
function GetRand(n) { return Math.floor(Math.random() * (n + 1)); }
// C言語の int 変換（0方向への切り捨て）
const I = v => Math.trunc(v);
// int 同士の割り算
const idiv = (a, b) => Math.trunc(a / b);
// C言語の % （負数対応）
const imod = (a, b) => a % b;
const sinf = Math.sin, cosf = Math.cos, atan2f = Math.atan2, sqrtf = Math.sqrt, fabs = Math.abs, abs = Math.abs;
const sin = Math.sin, cos = Math.cos, atan2 = Math.atan2, sqrt = Math.sqrt, pow = Math.pow, atan = Math.atan, acos = Math.acos, asin = Math.asin, tan = Math.tan;
const fmod = (a, b) => a % b;

/* ---------- 描画 ---------- */
let cv, ctx, K = 1;
const DX_BLENDMODE_NOBLEND = 0, DX_BLENDMODE_ALPHA = 1, DX_BLENDMODE_ADD = 2;
const DX_GRAPH_FILTER_HSB = 7;
const DX = { blend: DX_BLENDMODE_NOBLEND, param: 255, br: 255, bg: 255, bb: 255, fontSize: 16 };
const FONT_FAMILY = "'MS Gothic','ＭＳ ゴシック','Osaka-Mono','Noto Sans Mono','Noto Sans JP',monospace";

function GetColor(r, g, b) { return ((r & 255) << 16) | ((g & 255) << 8) | (b & 255); }
function colStr(c) { return '#' + ((c >>> 0) & 0xffffff).toString(16).padStart(6, '0'); }
function SetDrawBlendMode(mode, param) { DX.blend = mode; DX.param = param; }
function SetDrawBright(r, g, b) { DX.br = clamp255(r); DX.bg = clamp255(g); DX.bb = clamp255(b); }
function clamp255(v) { v = Math.trunc(v); return v < 0 ? 0 : v > 255 ? 255 : v; }
function SetFontSize(s) { DX.fontSize = s; }
function SetDrawScreen() {}
function _applyBlend() {
  if (DX.blend === DX_BLENDMODE_ALPHA) { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = clamp255(DX.param) / 255; }
  else if (DX.blend === DX_BLENDMODE_ADD) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp255(DX.param) / 255; }
  else { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
}
function _resetBlend() { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
// 画像ハンドル
function _handle(img, sx, sy, w, h) { return { img, sx: sx || 0, sy: sy || 0, w, h, hue: 0 }; }
const _assets = [];
// スマホ（タッチ端末）では操作説明の画像をスマホ用（*_touch.png）に差し替える（v1.1.1）
const IS_TOUCH_DEVICE = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
const TOUCH_TEX = /(Menu\/help_scene|Menu\/obi|Menu\/guide_1|Tutorial\/Tutorial_info_2|Tutorial\/Tutorial_info_6|Tutorial\/Tutorial_info_10)\.png$/;
function LoadGraph(path) {
  if (IS_TOUCH_DEVICE && TOUCH_TEX.test(path)) path = path.replace(/\.png$/, '_touch.png');
  const img = new Image(); const h = _handle(img, 0, 0, 0, 0); h.path = path;
  img.onload = () => { h.w = img.naturalWidth; h.h = img.naturalHeight; };
  _assets.push(img); img.src = path.replace(/^\.\//, ''); return h;
}
function LoadDivGraph(path, n, xn, yn, w, h, arr) {
  const img = new Image(); _assets.push(img); img.src = path.replace(/^\.\//, '');
  for (let i = 0; i < n; i++) arr[i] = _handle(img, (i % xn) * w, Math.floor(i / xn) * h, w, h);
  return 0;
}
function GetGraphSize(h, out) { if (out) { out.w = h.w; out.h = h.h; } return [h.w, h.h]; }
function _ready(h) { return h && h.img && h.img.complete && h.img.naturalWidth > 0 && (h.w > 0 || (h.w = h.img.naturalWidth - h.sx, h.h = h.img.naturalHeight - h.sy, true)); }
// 明るさ（SetDrawBright）・色相（GraphFilter）を反映した画像をキャッシュして返す（v1.1.5：処理落ち対策）
// 以前は描くたびに作業用キャンバスの大きさを変えて合成し直していたため重かった
const _VAR_MAX = 96;
function _variant(h, hue, br, bg, bb) {
  const key = hue + ':' + br + ',' + bg + ',' + bb;
  let m = h._var; if (!m || m.img !== h.img || m.sx !== h.sx || m.sy !== h.sy) m = h._var = { img: h.img, sx: h.sx, sy: h.sy, map: new Map() };
  let c = m.map.get(key);
  if (c) return c;
  if (m.map.size >= _VAR_MAX) m.map.clear();
  c = document.createElement('canvas'); c.width = h.w; c.height = h.h;
  const g = c.getContext('2d');
  if (hue) g.filter = `hue-rotate(${hue}deg)`;
  g.drawImage(h.img, h.sx, h.sy, h.w, h.h, 0, 0, h.w, h.h);
  g.filter = 'none';
  if (br !== 255 || bg !== 255 || bb !== 255) {
    const base = hue ? (() => { const t = document.createElement('canvas'); t.width = h.w; t.height = h.h; t.getContext('2d').drawImage(c, 0, 0); return t; })() : null;
    g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${br},${bg},${bb})`; g.fillRect(0, 0, h.w, h.h);
    g.globalCompositeOperation = 'destination-in';
    if (base) g.drawImage(base, 0, 0); else g.drawImage(h.img, h.sx, h.sy, h.w, h.h, 0, 0, h.w, h.h);
    g.globalCompositeOperation = 'source-over';
  }
  m.map.set(key, c); return c;
}
function _draw(h, dx, dy, dw, dh) {
  const tint = DX.br !== 255 || DX.bg !== 255 || DX.bb !== 255;
  if (!h.hue && !tint) { ctx.drawImage(h.img, h.sx, h.sy, h.w, h.h, dx, dy, dw, dh); return; }
  const hue = h.hue ? Math.round(h.hue / 4) * 4 : 0;   // 色相は4度刻み（バリアゲージは毎フレーム色が変わるため）
  ctx.drawImage(_variant(h, hue, DX.br, DX.bg, DX.bb), 0, 0, h.w, h.h, dx, dy, dw, dh);
}
function DrawGraph(x, y, h, trans) {
  if (!_ready(h)) return 0;
  _applyBlend(); _draw(h, Math.trunc(x), Math.trunc(y), h.w, h.h); _resetBlend(); return 0;
}
function DrawRotaGraph3(x, y, cx, cy, extX, extY, angle, h, trans, turn) {
  if (!_ready(h)) return 0;
  _applyBlend(); ctx.save(); ctx.translate(x, y); if (angle) ctx.rotate(angle); ctx.scale(turn ? -extX : extX, extY);
  // v1.1.25：反転のときの中心は DX ライブラリと同じく反転後の画像の座標（以前は反転前の座標で、ソードの左の剣が離れて描かれていた）
  _draw(h, turn ? -(h.w - cx) : -cx, -cy, h.w, h.h); ctx.restore(); _resetBlend(); return 0;
}
function DrawRotaGraph2(x, y, cx, cy, scale, angle, h, trans, turn) { return DrawRotaGraph3(x, y, cx, cy, scale, scale, angle, h, trans, turn); }
function DrawRotaGraph(x, y, scale, angle, h, trans, turn) { if (!_ready(h)) return 0; return DrawRotaGraph3(x, y, h.w / 2, h.h / 2, scale, scale, angle, h, trans, turn); }
function DrawExtendGraph(x1, y1, x2, y2, h, trans) {
  if (h && h.video) { const v = h.video; if (v.readyState >= 2) { _applyBlend(); ctx.drawImage(v, x1, y1, x2 - x1, y2 - y1); _resetBlend(); } return 0; }
  if (!_ready(h)) return 0;
  _applyBlend(); _draw(h, x1, y1, x2 - x1, y2 - y1); _resetBlend(); return 0;
}
function DrawBox(x1, y1, x2, y2, color, fill) {
  _applyBlend();
  if (fill) { ctx.fillStyle = colStr(color); ctx.fillRect(x1, y1, x2 - x1, y2 - y1); }
  else { ctx.strokeStyle = colStr(color); ctx.lineWidth = 1; ctx.strokeRect(x1 + 0.5, y1 + 0.5, x2 - x1 - 1, y2 - y1 - 1); }
  _resetBlend(); return 0;
}
function DrawLine(x1, y1, x2, y2, color, thick) {
  _applyBlend(); ctx.strokeStyle = colStr(color); ctx.lineWidth = thick || 1;
  ctx.beginPath(); ctx.moveTo(x1 + 0.5, y1 + 0.5); ctx.lineTo(x2 + 0.5, y2 + 0.5); ctx.stroke(); _resetBlend(); return 0;
}
function DrawCircle(x, y, r, color, fill) {
  _applyBlend(); ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
  if (fill === undefined || fill) { ctx.fillStyle = colStr(color); ctx.fill(); } else { ctx.strokeStyle = colStr(color); ctx.lineWidth = 1; ctx.stroke(); }
  _resetBlend(); return 0;
}
function _font() { return `${DX.fontSize}px ${FONT_FAMILY}`; }
function DrawString(x, y, str, color) {
  _applyBlend(); ctx.font = _font(); ctx.textBaseline = 'top'; ctx.textAlign = 'left'; ctx.fillStyle = colStr(color);
  ctx.fillText(String(str), x, y); _resetBlend(); return 0;
}
// printf 互換（%d %s %f と幅・0埋め・精度）
function sprintf(fmt, ...args) {
  let i = 0;
  return fmt.replace(/%([-0]?)(\d*)(?:\.(\d+))?([dsfx%])/g, (m, flag, width, prec, type) => {
    if (type === '%') return '%';
    let v = args[i++], s;
    if (type === 'd') { v = Math.trunc(v); s = String(Math.abs(v)); if (flag === '0' && width) s = s.padStart(+width - (v < 0 ? 1 : 0), '0'); if (v < 0) s = '-' + s; }
    else if (type === 'f') s = Number(v).toFixed(prec != null ? +prec : 6);
    else if (type === 'x') s = (v >>> 0).toString(16);
    else s = String(v);
    if (width && s.length < +width) s = flag === '-' ? s.padEnd(+width) : s.padStart(+width);
    return s;
  });
}
function DrawFormatString(x, y, color, fmt, ...args) { return DrawString(x, y, sprintf(fmt, ...args), color); }
// HSBフィルター（色相のみ対応）：描画時に hue-rotate を掛ける
function GraphFilterBlt(src, dst, type, hueType, hue, s, b) { dst.img = src.img; dst.sx = src.sx; dst.sy = src.sy; dst.w = src.w; dst.h = src.h; dst.hue = hue; return 0; }
function GraphFilter(h, type, hueType, hue, s, b) { h.hue = hue; return 0; }
function GetNowCount() { return Math.floor(performance.now()); }

/* ---------- サウンド ---------- */
const DX_PLAYTYPE_BACK = 1, DX_PLAYTYPE_LOOP = 3;
const SOUND = { muted: false, unlocked: false, list: [], volume: 1 };
try { SOUND.muted = localStorage.getItem('direcshot_mute') === '1'; } catch (_) {}
// v1.1.36：音量（0〜1、10%刻み）。BGM と効果音をまとめて調整する
try { const v = parseInt(localStorage.getItem('direcshot_volume'), 10); if (v >= 0 && v <= 100) SOUND.volume = v / 100; } catch (_) {}
function _gainValue() { return SOUND.muted ? 0 : SOUND.volume; }
// 効果音（Resource/SE）は、http(s) で開いたときは Web Audio で鳴らす（v1.1.5：処理落ち対策）。
// iPhone の Safari では HTMLAudio の頭出し・再生が重く、連続して鳴らすと処理落ちするため。
// file:// では音声ファイルを読み込めない（fetch 不可）ため、従来どおり HTMLAudio を使う。BGM は長くメモリを使うので HTMLAudio のまま。
const AC = window.AudioContext || window.webkitAudioContext;
const WA = (/^https?:$/.test(location.protocol) && AC) ? new AC() : null;
let WA_GAIN = null;
if (WA) {
  WA_GAIN = WA.createGain(); WA_GAIN.connect(WA.destination); WA_GAIN.gain.value = _gainValue();
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (_) {} // 従来（HTMLAudio）と同じく消音モードでも鳴らす
}
function _decode(buf) { return new Promise((ok, ng) => { const r = WA.decodeAudioData(buf, ok, ng); if (r && r.then) r.then(ok, ng); }); }
function LoadSoundMem(path, bufNum) {
  const n = bufNum || 3, src = path.replace(/^\.\//, '');
  if (WA && /(^|\/)SE\//.test(src)) {
    const h = { src, wa: true, buf: null, max: n, srcs: [] };
    fetch(src).then(r => r.arrayBuffer()).then(_decode).then(b => { h.buf = b; }).catch(() => {});
    SOUND.list.push(h); return h;
  }
  const h = { src, pool: [], idx: 0, last: null };
  for (let i = 0; i < n; i++) { const a = new Audio(); a.preload = 'auto'; a.src = src; _routeAudio(a); h.pool.push(a); }
  SOUND.list.push(h); return h;
}
// v1.1.36：iPhone の Safari では HTMLAudio の volume を変えられないため、http(s) では BGM も Web Audio の音量（WA_GAIN）を通す。
// file:// では Web Audio を使わないので、HTMLAudio の volume で音量を変える
function _routeAudio(a) {
  if (WA) { try { WA.createMediaElementSource(a).connect(WA_GAIN); a._routed = true; } catch (_) {} }
  if (!a._routed) a.volume = SOUND.volume;
}
// v1.1.37：トリガーハッピー中の BGM の速さ（音の高さも変わる）
let g_bgmRate = 1;
function _applyBgmRate(a) { a.preservesPitch = false; a.mozPreservesPitch = false; a.webkitPreservesPitch = false; a.defaultPlaybackRate = g_bgmRate; a.playbackRate = g_bgmRate; }
function setBgmRate(r) {
  if (r === g_bgmRate) return; g_bgmRate = r;
  for (const h of SOUND.list) if (h.pool && /(^|\/)BGM\//.test(h.src)) for (const a of h.pool) _applyBgmRate(a);
}
function setVolume(v) {
  SOUND.volume = v; for (const h of SOUND.list) if (h.pool) for (const a of h.pool) if (!a._routed) a.volume = v;
  if (WA_GAIN) WA_GAIN.gain.value = _gainValue();
  try { localStorage.setItem('direcshot_volume', String(Math.round(v * 100))); } catch (_) {}
}
function _waPlay(h, loop) {
  if (!h.buf || WA.state !== 'running') return;     // 再生開始前（自動再生制限中）に鳴らした分は捨てる
  while (h.srcs.length >= h.max) { const o = h.srcs.shift(); try { o.stop(); } catch (_) {} } // DXライブラリと同じく同時発音数を制限
  const b = WA.createBufferSource(); b.buffer = h.buf; b.loop = !!loop; b.connect(WA_GAIN);
  b.onended = () => { const i = h.srcs.indexOf(b); if (i >= 0) h.srcs.splice(i, 1); };
  b.start(); h.srcs.push(b);
}
function PlaySoundMem(h, type, top) {
  if (!h) return -1;
  if (h.wa) { _waPlay(h, type === DX_PLAYTYPE_LOOP); return 0; }
  if (type === DX_PLAYTYPE_LOOP) {
    const a = h.pool[0]; a.loop = true; a.muted = SOUND.muted; if (top !== false) a.currentTime = 0; h.last = a; h.loopWanted = true;
    if (/(^|\/)BGM\//.test(h.src) && a.playbackRate !== g_bgmRate) _applyBgmRate(a);
    const p = a.play(); if (p && p.catch) p.catch(() => {});
  } else {
    const a = h.pool[h.idx]; h.idx = (h.idx + 1) % h.pool.length; a.loop = false; a.muted = SOUND.muted;
    try { a.currentTime = 0; } catch (_) {}
    h.last = a; const p = a.play(); if (p && p.catch) p.catch(() => {});
  }
  return 0;
}
function StopSoundMem(h) {
  if (!h) return;
  if (h.wa) { for (const b of h.srcs) { try { b.stop(); } catch (_) {} } h.srcs.length = 0; return; }
  h.loopWanted = false; for (const a of h.pool) { a.pause(); try { a.currentTime = 0; } catch (_) {} }
}
function CheckSoundMem(h) { if (!h) return 0; if (h.wa) return h.srcs.length ? 1 : 0; return h.pool.some(a => !a.paused && !a.ended) ? 1 : 0; }
function setMuted(m) {
  SOUND.muted = m; for (const h of SOUND.list) if (h.pool) for (const a of h.pool) a.muted = m;
  if (WA_GAIN) WA_GAIN.gain.value = _gainValue();
  try { localStorage.setItem('direcshot_mute', m ? '1' : '0'); } catch (_) {}
}
// ブラウザの自動再生制限：最初の操作で、再生待ちのループBGMを開始する
function unlockAudio() {
  if (WA && WA.state !== 'running') { const p = WA.resume(); if (p && p.catch) p.catch(() => {}); }
  if (SOUND.unlocked) return; SOUND.unlocked = true;
  for (const h of SOUND.list) if (h.loopWanted) { const p = h.pool[0].play(); if (p && p.catch) p.catch(() => {}); }
}

/* ---------- 動画（デモ） ---------- */
function LoadMovie(path) {
  const v = document.createElement('video'); v.src = path.replace(/^\.\//, ''); v.preload = 'auto'; v.playsInline = true; v.muted = true;
  const h = { video: v, state: 0 }; v.addEventListener('ended', () => { h.state = 0; }); v.addEventListener('error', () => { h.state = 0; }); return h;
}
function PlayMovieToGraph(h) { h.state = 1; h.video.muted = SOUND.muted; const p = h.video.play(); if (p && p.catch) p.catch(() => { h.video.muted = true; h.video.play().catch(() => { h.state = 0; }); }); }
function PauseMovieToGraph(h) { h.video.pause(); h.state = 0; }
function SeekMovieToGraph(h, t) { try { h.video.currentTime = t / 1000; } catch (_) {} }
function GetMovieStateToGraph(h) { return h.state && !h.video.ended ? 1 : 0; }

/* =========================================================
   入力（Input.cpp 移植）＋ 仮想ジョグコン
   原作はジョグコン（回転ダイヤル付きコントローラー）前提のため、
   マウス・タッチ・キーボードからジョグコンの状態（Z軸・ボタン）を作る
   ========================================================= */
const KEY_INPUT_Z = 'KeyZ', KEY_INPUT_X = 'KeyX', KEY_INPUT_C = 'KeyC', KEY_INPUT_V = 'KeyV', KEY_INPUT_B = 'KeyB',
  KEY_INPUT_D = 'KeyD', KEY_INPUT_E = 'KeyE', KEY_INPUT_F = 'KeyF', KEY_INPUT_G = 'KeyG', KEY_INPUT_I = 'KeyI', KEY_INPUT_K = 'KeyK',
  KEY_INPUT_L = 'KeyL', KEY_INPUT_M = 'KeyM', KEY_INPUT_N = 'KeyN', KEY_INPUT_O = 'KeyO', KEY_INPUT_P = 'KeyP', KEY_INPUT_Q = 'KeyQ',
  KEY_INPUT_R = 'KeyR', KEY_INPUT_S = 'KeyS', KEY_INPUT_T = 'KeyT', KEY_INPUT_U = 'KeyU', KEY_INPUT_W = 'KeyW',
  KEY_INPUT_SLASH = 'Slash', KEY_INPUT_LEFT = 'ArrowLeft', KEY_INPUT_RIGHT = 'ArrowRight', KEY_INPUT_UP = 'ArrowUp', KEY_INPUT_DOWN = 'ArrowDown',
  KEY_INPUT_ESCAPE = 'Escape';
const MAX_PAD_BUTTON = 11, BUTTON_UP = 0, BUTTON_DOWN = 1, BUTTON_LEFT = 2, BUTTON_1 = 3, BUTTON_2 = 4, BUTTON_3 = 5, BUTTON_5 = 6, BUTTON_6 = 7, BUTTON_7 = 8, BUTTON_9 = 9, BUTTON_10 = 10;
const MAX_KEY_COUNT = 6000, INIT_INPUT_COUNT = 2;

const RAW = { keys: new Set(), mouse: [false, false, false], mouseX: 320, mouseY: 240, mouseMoved: false, touch: false, touchX: 320, touchY: 240, vbtn: { shot: false, barrier: false, bomb: false, pause: false, ret: false }, latch: {} }; // latch：1フレームより短いタップも取りこぼさない
// タッチのドラッグ回転（v1.1.0）：指を置いた位置を中心に、描いた角度だけジョグを回す
const TOUCH = { id: null, sx: 0, sy: 0, last: null, delta: 0 };
const TOUCH_DEAD = 16; // 中心からこの距離（CSSピクセル）未満では回さない
// ジョグの基準点（自機やメニュー中心の画面座標）。各タスクが毎フレーム設定する
const JOG = { originX: 320, originY: 240, angle: Math.PI, pointerActive: false };
const KEY_JOG_SPEED = Math.PI / 90;

class Input {
  constructor() {
    this.push = {}; this.release = {}; this.pushPrv = {};
    this.pad = new Array(MAX_PAD_BUTTON).fill(0); this.padRel = new Array(MAX_PAD_BUTTON).fill(INIT_INPUT_COUNT);
    this.jog = { Z: 0, Buttons: new Array(32).fill(0) }; this.jogPrv = { Z: 0, Buttons: new Array(32).fill(0) };
    this.allCodes = new Set();
  }
  CheckKey() {
    for (const c of RAW.keys) this.allCodes.add(c);
    // キーの押下カウント
    for (const c of this.allCodes) {
      if (RAW.keys.has(c)) { this.release[c] = 0; this.push[c] = Math.min(MAX_KEY_COUNT, (this.push[c] || 0) + 1); }
      else this.push[c] = 0;
    }
    // キーの離しカウント
    for (const c of this.allCodes) {
      if (this.push[c] === 0) {
        if ((this.pushPrv[c] || 0) > 1) this.release[c] = 0;
        else if ((this.release[c] == null ? INIT_INPUT_COUNT : this.release[c]) < MAX_KEY_COUNT) this.release[c] = (this.release[c] == null ? INIT_INPUT_COUNT : this.release[c]) + 1;
      }
      this.pushPrv[c] = this.push[c];
    }
    // 仮想ジョグコン
    this.jogPrv = { Z: this.jog.Z, Buttons: this.jog.Buttons.slice() };
    const rotKey = (RAW.keys.has('ArrowRight') ? 1 : 0) - (RAW.keys.has('ArrowLeft') ? 1 : 0);
    const sc = Scene.list[Scene.list.length - 1];
    if ((RAW.touch || RAW.latch.touch) && sc instanceof PlayScene) {
      // プレイ中（v1.1.2）：タッチした位置に照準を合わせる（指を動かすと追従）
      if (Math.hypot(RAW.touchX - JOG.originX, RAW.touchY - JOG.originY) > 12) JOG.angle = Math.atan2(RAW.touchY - JOG.originY, RAW.touchX - JOG.originX) + Math.PI / 2;
      TOUCH.delta = 0; JOG.pointerActive = false;
    }
    else if (RAW.touch || TOUCH.delta) { JOG.angle += TOUCH.delta; TOUCH.delta = 0; JOG.pointerActive = false; } // メニュー・名前入力：円を描いて回す
    else if (rotKey) { JOG.angle += rotKey * KEY_JOG_SPEED; JOG.pointerActive = false; }
    else if (RAW.mouseMoved || JOG.pointerActive) { if (Math.hypot(RAW.mouseX - JOG.originX, RAW.mouseY - JOG.originY) > 8) JOG.angle = Math.atan2(RAW.mouseY - JOG.originY, RAW.mouseX - JOG.originX) + Math.PI / 2; JOG.pointerActive = true; }
    RAW.mouseMoved = false;
    let a = JOG.angle % (Math.PI * 2); if (a < 0) a += Math.PI * 2; JOG.angle = a;
    let z = Math.round(a / Math.PI * 1000 - 1000); if (z >= 1000) z -= 2000;
    this.jog.Z = z;
    const V = {}; for (const k in RAW.vbtn) V[k] = RAW.vbtn[k] || !!RAW.latch[k]; V.touch = RAW.touch || !!RAW.latch.touch; RAW.latch = {}; RAW.vcur = V;
    const B = this.jog.Buttons; B.fill(0);
    if (RAW.keys.has('ShiftLeft') || RAW.keys.has('ShiftRight') || RAW.mouse[2] || V.barrier) B[0] = 128;
    if (RAW.mouse[0] || V.shot || RAW.keys.has('Enter') || RAW.keys.has('NumpadEnter')) B[1] = 128;
    if (RAW.keys.has('Space') || RAW.mouse[1] || V.bomb) B[6] = 128;
    if (V.ret || RAW.keys.has('Backspace')) B[8] = 128;
    if (V.pause || RAW.keys.has('Escape')) B[9] = 128;
  }
  GetKeyPushCount(c) { return this.push[c] || 0; }
  GetKeyReleaseCount(c) { return this.release[c] == null ? INIT_INPUT_COUNT : this.release[c]; }
  GetPadPushCount(c) { return this.pad[c]; }
  GetPadReleaseCount(c) { return this.padRel[c]; }
  GetJogconState() { return this.jog; }
  GetJogconPrvState() { return this.jogPrv; }
}
// CheckHitKeyAll：何かのキー・ボタンが押されているか
function CheckHitKeyAll() { return (RAW.keys.size > 0 || RAW.mouse.some(Boolean) || (RAW.vcur && (RAW.vcur.touch || RAW.vcur.shot || RAW.vcur.barrier || RAW.vcur.bomb || RAW.vcur.pause))) ? 1 : 0; }
function CheckHitKey(c) { return RAW.keys.has(c) ? 1 : 0; }

/* =========================================================
   Task / Scene / グローバル変数（Task.cpp, Scene.cpp, AddFunction.cpp）
   ========================================================= */
const TASK_TOTAL = 10;
class Task {
  constructor() { this.m_execPriority = 0; this.m_renderPriority = 0; this._deleted = false; Task.newList.push(this); }
  // C++ の delete(this) に相当
  destroy() { if (this._deleted) return; this._deleted = true; if (this.dtor) this.dtor(); Task.deletedSet.add(this); }
  Exec(inp) {}
  Render(res) {}
  SetExecPriority(p) { this.m_execPriority = p; }
  SetRenderPriority(p) { this.m_renderPriority = p; }
  static AllExec(inp) {
    while (Task.newList.length) { const t = Task.newList.shift(); Task.execList[t.m_execPriority].push(t); Task.renderList[t.m_renderPriority].push(t); }
    for (let i = TASK_TOTAL - 1; i >= 0; i--) { const l = Task.execList[i]; for (let j = 0; j < l.length; j++) if (!l[j]._deleted) l[j].Exec(inp); }
    if (Task.deletedSet.size) {
      for (let i = 0; i < TASK_TOTAL; i++) { Task.execList[i] = Task.execList[i].filter(t => !t._deleted); Task.renderList[i] = Task.renderList[i].filter(t => !t._deleted); }
      Task.deletedSet.clear();
    }
    if (EffectTask.s_delete > 0) EffectTask.s_delete--;
  }
  static AllRender(res) {
    for (let i = TASK_TOTAL - 1; i >= 0; i--) { const l = Task.renderList[i]; for (let j = 0; j < l.length; j++) if (!l[j]._deleted) l[j].Render(res); }
  }
  static DeleteTaskAll() {
    if (typeof EffectTask !== "undefined") EffectTask._sceneClearing = true;
    while (Task.newList.length) { Task.newList.shift().destroy(); }
    for (let i = TASK_TOTAL - 1; i >= 0; i--) for (const t of Task.execList[i].slice()) t.destroy();
    if (typeof EffectTask !== "undefined") EffectTask._sceneClearing = false;
  }
}
Task.newList = []; Task.deletedSet = new Set();
Task.execList = Array.from({ length: TASK_TOTAL }, () => []); Task.renderList = Array.from({ length: TASK_TOTAL }, () => []);

class Scene {
  constructor() { Task.DeleteTaskAll(); Scene.list.push(this); }
  dtor() {}
  static WatchSceneList() { if (Scene.list.length === 2) { const s = Scene.list.shift(); s.dtor(); } }
}
Scene.list = [];

/* ---------- AddFunction.h / AddFunction.cpp ---------- */
const SE_SELECT = 0, SE_START = 1, SE_BOMB = 2, SE_DEATH_ENEMY = 3, SE_DECIDE = 4, SE_SHOT = 5, SE_BEAM = 6, SE_BLADE = 7, SE_GRAVITY = 8, SE_PHOENIX = 9, SE_SNIPER = 10, SE_CANCEL = 11, SE_TOTAL = 12;
const BGM_TITLE = 0, BGM_MENU = 1, BGM_RANK = 2, BGM_GAME_PLAY = 3, BGM_GAME_PLAY2 = 4, BGM_GAME_PLAY_BOSS = 5, BGM_WARNING = 6, BGM_STAGE_END = 7, BGM_STOP = 8, BGM_TOTAL = 9;
const STATE_START = 0, STATE_READY = 1, STATE_GO = 2, STATE_PLAY = 3, STATE_BONUS = 4, STATE_RESULT = 5, STATE_END = 6;
const LINE_1_1 = 0, LINE_1_2 = 1, LINE_2_1 = 2, LINE_2_2 = 3, LINE_3_1 = 4, LINE_3_2 = 5, LINE_4_1 = 6, LINE_4_2 = 7, LINE_TOTAL = 8;
// v1.1.46：最後のステージの後半（このリザルトの後にゲーム終了）。デバッグ版は Stage3、通常版は Stage2
const LINE_LAST = DEBUG ? LINE_4_2 : LINE_3_2;
const P_DEATH_NOT = 0, P_DEATH_NOW = 1, P_DEATH_NOT_DAMAGE = 2, P_DEATH_NOT_DAMAGE_END = 120 + 2;
const BARRIER_ON = 0, BARRIER_FORCE_OFF = 1, BARRIER_OFF = 2;
const BARRIERGAUGE_MAX = 300, BARRIERGAUGE_DEC_SPEED = 0.7, BARRIER_RECOVERY_SPEED = 1.3 / 3 /* v1.1.31：回復速度を 1/3（原作 1.3） */, BARRIER_NOT_USE_FRAME = 30;
const BOMB_INIT_TOTAL = 3;
const OPTION_4_BUTTON = 0, OPTION_ONE_BUTTON = 1, BUTTON_PUSH_NOW = 2, BUTTON_PUSH = 3, BUTTON_RELEASE_NOW = 4, BUTTON_RELEASE = 5;
const MAX_NAME_SIZE = 6, MAX_RANKING = 5;
// アイテム
const ITEM_TYPE_KARI = 0, ITEM_TYPE_RAND = -1, ITEM_TYPE_SCORE_100 = 1, ITEM_TYPE_SCORE_1000 = 2, ITEM_TYPE_SCORE_5000 = 3, ITEM_TYPE_SCORE_10000 = 4,
  ITEM_TYPE_RECOVERY_30 = 5, ITEM_TYPE_RECOVERY_50 = 6, ITEM_TYPE_RECOVERY_100 = 7, ITEM_TYPE_ONE_UP = 8, ITEM_TYPE_BOMB_UP = 9,
  ITEM_TYPE_SHOT_NOMAL = 10, ITEM_TYPE_SHOT_MISSILE = 11, ITEM_TYPE_SHOT_PHOENIX = 12, ITEM_TYPE_SHOT_LAZER = 13, ITEM_TYPE_SHOT_SNIPER = 14,
  ITEM_TYPE_SHOT_SWORD = 15, ITEM_TYPE_SHOT_SENTRY = 16, ITEM_TYPE_SHOT_GRAVITY = 17, ITEM_TYPE_SHOT_CSPARK = 18, ITEM_TYPE_SHOT_SETRAND = 19,
  ITEM_TYPE_SHOT_PIERCE = 20, ITEM_TYPE_SHOT_MAGNET = 21, ITEM_TYPE_SHOT_PLASMA = 22, ITEM_TOTAL = 23; // v1.1.28：ピアス・マグネット・プラズマを追加
// v1.1.28：武器アイテムの並び（ランダム・切り替わりの順）
const WEAPON_ITEMS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21, 22];

let g_gameState = STATE_START;
let g_worldPos = { x: 0, y: 0 };
let g_stageSpeed = { x: 0, y: 0 };
let g_score = 0, g_combo = 0;
let g_comboMax = [0, 0, 0, 0], g_killEnemy = [0, 0, 0, 0], g_scoreStage = [0, 0, 0, 0];
let g_timeRate = 1.0, g_pauseFlag = false, g_bonusFlag = false, g_bonusSpeedFlag = false, g_itemUseFlag = true, g_bonusCount = 0;
let g_playerSpeed = { x: 0, y: 0 };
let g_bulletType = 0, g_recoveryNum = 0, g_backUpNum = 0, g_playerDeathState = P_DEATH_NOT;
let g_oneUpFlag = false, g_triggerHappyFlag = false, g_fadeFlag = false, g_fadeCount = 0;
let g_stopTimeFlag = false;
function GetStopTimeFlag() { return g_stopTimeFlag; }
function SetStopTimeFlag(f) { g_stopTimeFlag = f; }
let g_changeTime = -1;
function ChangeTime(t) { g_changeTime = t; }
let g_bulletSeFlag = false;
let g_cautionFlag = false, g_cautionPos = { x: 0, y: 0 }, g_cautionTime = -1;
let g_warningFlag = false, g_sound = -1;
let g_optionOperation = OPTION_4_BUTTON, g_optionShowFlag = false;
let g_barrierState = BARRIER_OFF, g_barrierGauge = BARRIERGAUGE_MAX, g_barrierNUseFrame = 0;
let g_barrierDeny = false; // v1.1.49：ゲージが 0 になって回復中（BARRIER_FORCE_OFF）にバリアの入力があるとき true（自機の上に×印）
let g_bombNum = BOMB_INIT_TOTAL;
let g_tutorialState = -1, g_tutorialCount = 0, g_tutorialBarrier = 0, g_tutorialTimer = 0;
/* v1.1.38：チュートリアルのミッション3（フィーバーゲージを満タンにする）
   g_tutorialFever：-1＝なし、0 以上＝待っている間のフレーム。弾を撃つ敵（Enemy10）を＜！＞の 1 秒後に 1 体ずつ出し続け、
   トリガーハッピーが始まったらステージの時間を動かす（自機は止めたまま。その後の敵の群れのあと、元の終わり方に戻る） */
let g_tutorialFever = -1, g_tutorialFeverSpawn = -1, g_tutorialFeverSide = 0;
function tutorialFeverStep() {
  if (g_triggerHappyFlag) { g_tutorialFever = -1; g_tutorialFeverSpawn = -1; SetStopTimeFlag(false); return; }
  g_tutorialFever++;
  if (g_tutorialFeverSpawn < 0 && Enemy.GetEnemyTotal() === 0) {
    g_tutorialFeverSide ^= 1; const x = g_tutorialFeverSide ? 220 : 420;
    new EffectTask(EffectTask.EFFECT_I_CAUTION, { x: x - 32, y: 5 }, 60); g_tutorialFeverSpawn = 60;
  } else if (g_tutorialFeverSpawn > 0 && --g_tutorialFeverSpawn === 0) {
    g_tutorialFeverSpawn = -1;
    new Enemy10((g_tutorialFeverSide ? 220 : 420) + g_worldPos.x, -100 + g_worldPos.y, 5, TOP_LOW_SPD, ENEMY_PROPERTY_1);
  }
}
let g_effectAllDeleteFlag = false;
let g_mapSize = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
let g_maxLine = [0, 0];
let g_startingLine = { x: 0, y: 0 }, g_startingBonus = { x: 0, y: 0 };
let g_lineCount = 0;
let g_tutorialMode = false; // ブラウザー版：メニューの Tutorial から開始したとき true
// ライン頂点（std::list → 配列、イテレータ → 添字）
let g_LinePosList = Array.from({ length: LINE_TOTAL }, () => []);
let g_LinePosListIt = new Array(LINE_TOTAL).fill(0);
let g_lineSpeedList = Array.from({ length: LINE_TOTAL }, () => []);
let g_lineSpeedListIt = new Array(LINE_TOTAL).fill(0);
let g_exitFlag = false;

function EndCombo() { g_combo = 0; }
/* v1.1.37：トリガーハッピー
   フィーバーゲージ（v1.1.38：敵を倒すと +1、バリアで弾を防ぐと +1。旧名コンボゲージ）が 30 になると、30 を使って 20 秒間トリガーハッピー。
   発動中は前方・左右の4門が自動で撃ち、撃つ間隔は半分（PlayerCannon.Shoot の tf）。BGM は 1.5 倍速（音も高くなる）。
   ステージの時間が進んでいる間（STATE_PLAY）だけ発動・進行する。ボーナスゲームなどで 30 になったら、次のステージの時間が動き出してから発動する。
   発動中にまた 30 になったら残り 20 秒に戻す。ボーナスゲームに入るか、自機がやられたら終わる（フィーバーゲージはそのまま）。フィーバーゲージはステージをまたいで引き継ぐ */
const TRIGGER_HAPPY_FRAMES = 60 * 20, FEVER_GAUGE_MAX = 30, TRIGGER_HAPPY_BGM_RATE = 1.5;
let g_thRemain = 0, g_thPending = false, g_feverGauge = 0;
function beginTriggerHappy() { g_thRemain = TRIGGER_HAPPY_FRAMES; g_triggerHappyFlag = true; }
function startTriggerHappy() { if (g_gameState === STATE_PLAY) beginTriggerHappy(); else g_thPending = true; }
function endTriggerHappy() { g_thRemain = 0; g_triggerHappyFlag = false; }
function addFeverGauge(v) {
  if (g_thRemain > 0) return; // v1.1.40：トリガーハッピー中はたまらない
  g_feverGauge += v;
  while (g_feverGauge >= FEVER_GAUGE_MAX) { g_feverGauge -= FEVER_GAUGE_MAX; startTriggerHappy(); }
}
function drawTriggerHappyEffect() {
  // v1.1.45：背景のすぐ上（敵・弾・＜！＞より下）に描く。ステージの背景の Render から呼ぶ
  if (g_thRemain <= 0 || !(Scene.list[Scene.list.length - 1] instanceof PlayScene)) return;
  const tex = g_pResource.m_thTex, ratio = Math.max(0, Math.min(1, g_thRemain / TRIGGER_HAPPY_FRAMES));
  const top = Math.round(WINDOW_HEIGHT * (1 - ratio));
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.5; ctx.globalCompositeOperation = 'source-over';
  for (let k = 0; k < 2; k++) {
    const h = tex[k]; if (!h || !h.img || !h.img.complete || !h.img.naturalWidth) continue;
    const w = h.img.naturalWidth, th = h.img.naturalHeight, x = k === 0 ? 0 : WINDOW_WIDTH - w;
    ctx.save(); ctx.beginPath(); ctx.rect(x, top, w, WINDOW_HEIGHT - top); ctx.clip();
    for (let y = 0; y < WINDOW_HEIGHT; y += th) ctx.drawImage(h.img, x, y);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  const t = (Math.ceil(g_thRemain / 6) / 10).toFixed(1);
  ctx.font = "700 24px 'Noto Sans Mono', 'Consolas', monospace"; ctx.textBaseline = 'top'; ctx.textAlign = 'center';
  ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = '#000000'; ctx.strokeText(t, WINDOW_WIDTH / 2, 8);
  ctx.fillStyle = '#FFD600'; ctx.fillText(t, WINDOW_WIDTH / 2, 8);
  ctx.restore();
}

function updateTriggerHappy() {
  if (g_thPending && g_gameState === STATE_PLAY) { g_thPending = false; beginTriggerHappy(); }
  if (g_thRemain > 0) {
    if (g_gameState !== STATE_PLAY) endTriggerHappy();
    else { g_thRemain -= GetTimeRate(); if (g_thRemain <= 0) endTriggerHappy(); }
  }
}
function AddCombo(x, y, num) {
  if (num === undefined) num = 1;
  g_killEnemy[idiv(g_lineCount, 2)] += num;
  g_combo += num;
  if (num > 0) addFeverGauge(num); // v1.1.38：1 体倒すごとにフィーバーゲージ +1
  if (g_combo > 0) { new EffectTask(EffectTask.EFFECT_C_COUNT, { x, y }, 0.0); }
  if (g_comboMax[idiv(g_lineCount, 2)] < g_combo) g_comboMax[idiv(g_lineCount, 2)] = g_combo;
  g_score += g_combo * 10;
}
function GetMaxCombo() { let m = g_comboMax[0]; for (let i = 1; i < LINE_TOTAL / 2; i++) if (m < g_comboMax[i]) m = g_comboMax[i]; return m; }
function GetTimeRate() { return g_timeRate; }
function GetPauseFlag() { return g_pauseFlag; }
function SwitchPauseFlag() { g_pauseFlag = !g_pauseFlag; }
function StartBonusZone() { g_bonusFlag = true; }
function GetBonusZoneFlag() { return g_bonusFlag; }
function AddLine(lineNum, posX, posY, speed) { g_LinePosList[lineNum].push({ x: posX, y: posY }); g_lineSpeedList[lineNum].push(speed); }

/* =========================================================
   Resource.cpp 移植（画像・音の読み込み）
   ========================================================= */
const ENEMT_SQUARE = 0, ENEMY_LESSER = 1, ENEMY_MIDDLE = 2, BOSS2 = 4, ENEMY_TOTAL_NEW = 5, BOSS_TOTAL_ANIME = 16, ENEMY_DAMAGE_TOTAL = 20;
class Resource {
  constructor() {
    const R = Resource, L = LoadGraph, T = './Resource/Texture/';
    R.m_effectHit = []; R.m_effectPlayerDeath = []; R.m_effectPlayerRevive = [];
    LoadDivGraph(T + 'Effect/enemy_hit3.png', R.EFFECT_HIT, 10, 2, 128, 128, R.m_effectHit);
    LoadDivGraph(T + 'Effect/player_death.png', R.EFFECT_PLAYER_DEATH, 5, 6, 256, 256, R.m_effectPlayerDeath);
    LoadDivGraph(T + 'Effect/player_revive.png', R.EFFECT_PLAYER_REVIVE, 5, 6, 256, 256, R.m_effectPlayerRevive);
    R.m_effectBackAnimation = L(T + 'Effect/effect_back_g.png');
    this.m_titleTex = L(T + 'Title/title_back.png');
    this.m_titleNotesTex = L(T + 'Title/Title_notes.png');
    this.m_selectBack = L(T + 'Menu/Select_back.png');
    this.m_cursorTex = L(T + 'Menu/Select_Cursor.png');
    this.m_jinTex = L(T + 'Menu/jin.png');
    this.m_selectLineTex = ['Line_top', 'Line_Upperright', 'Line_Lowerright', 'Line_LowerLeft', 'Line_Upperleft', 'Line_is_Top', 'Line_is_Upperright', 'Line_is_Lowerright', 'Line_is_LowerLeft', 'Line_is_Upperleft'].map(n => L(T + 'Menu/Line/' + n + '.png'));
    this.m_selectTextTex = ['Play', 'Help', 'Credit', 'Tutorial', 'Ranking', 'Play_is', 'Help_is', 'Credit_is', 'Tutorial_is', 'Ranking_is'] /* v1.1.7：Credit を戻し、Exit の位置を Tutorial に */.map(n => L(T + 'Menu/Word/' + n + '.png'));
    this.m_rankingTex = L(T + 'Ranking/ranking.png');
    this.m_helpTex = L(T + 'Menu/help_scene.png');
    this.m_nameEntryTex = [L(T + 'Ranking/nameEntry.png'), L(T + 'Ranking/nameEntry_obi.png')];
    this.m_backGroundTex = [L(T + 'stage1_vert.png')];
    this.m_playerCannonTex = ['Player_Body', 'Player_Under', 'BeamCore', 'Beamframe', 'SniperCore', 'Sniperframe', 'bladeCore', 'bladeframe', 'SentryCore', 'Sentryframe', 'GravityCore', 'Gravityframe', 'ChainCore', 'Chainframe', 'PhoenixCore', 'Phoenixframe', 'MissileCore', 'Missileframe', 'PierceCore', 'Pierceframe', 'MagnetCore', 'Magnetframe', 'PlasmaCore', 'Plasmaframe'].map(n => L(T + 'Player/' + n + '.png'));
    this.m_playerBulletTex = ['Bullet_1', 'Lazer/Lazer01', 'Lazer/Lazer02', 'Lazer/Lazer03', 'Lazer/Lazer04', 'Sniper', 'Sword', 'Zan', 'Sentry', 'Explosion/Explosion01', 'Explosion/Explosion02', 'Explosion/Explosion03', 'Explosion/Explosion04', 'Gravity_circle', 'Gravity_arrow', 'CSpark_mid', 'Phoenix/PNX00', 'Phoenix/PNX01', 'Phoenix/PNX02', 'Phoenix/PNX03', 'Phoenix/PNX04', 'Phoenix/PNX05', 'Phoenix/PNX06', 'Phoenix/PNX07', 'Missile'].map(n => L(T + 'Bullet/' + n + '.png'));
    this.m_newEnemyTex = []; this.m_newEnemyTex[ENEMY_LESSER] = L(T + 'Enemy/Lesser.png'); this.m_newEnemyTex[ENEMY_MIDDLE] = L(T + 'Enemy/Middle.png'); this.m_newEnemyTex[BOSS2] = L(T + 'Enemy/boss02stage.png');
    this.m_newBossTex = []; LoadDivGraph(T + 'Enemy/boss_anime.png', BOSS_TOTAL_ANIME, 4, 4, 128, 128, this.m_newBossTex);
    // v1.1.47：Stage3 のボス（素材パック v6 の SN-4 スナイパー・ダイヤ）。通常の絵と、チャージ（4 枚）
    this.m_s3BossTex = L(T + 'Enemy/enemy_sniper_diamond.png'); this.m_s3BossChargeTex = []; LoadDivGraph(T + 'Enemy/enemy_sniper_diamond_charge_4x1_128.png', 4, 4, 1, 128, 128, this.m_s3BossChargeTex);
    this.m_enemyDamageTex = []; LoadDivGraph(T + 'Enemy/Enemy_Damage.png', ENEMY_DAMAGE_TOTAL, 4, 5, 128, 128, this.m_enemyDamageTex);
    this.m_enemyBulletNormalTex = L(T + 'Enemy/enemy_bullet_normal.png');
    this.m_gameOverTex = L(T + 'Info/game_over.png');
    this.m_debuglineTex = L(T + 'player_aim.png');
    this.m_itemTex = [];
    const it = this.m_itemTex;
    it[ITEM_TYPE_SCORE_100] = L(T + 'Item/score100.png'); it[ITEM_TYPE_SCORE_1000] = L(T + 'Item/score1000.png'); it[ITEM_TYPE_SCORE_5000] = L(T + 'Item/score5000.png'); it[ITEM_TYPE_SCORE_10000] = L(T + 'Item/score10000.png');
    it[ITEM_TYPE_RECOVERY_30] = L(T + 'Item/Heal30.png'); it[ITEM_TYPE_RECOVERY_50] = L(T + 'Item/Heal50.png'); it[ITEM_TYPE_RECOVERY_100] = L(T + 'Item/Heal100.png');
    it[ITEM_TYPE_ONE_UP] = L(T + 'Item/1up_gacha.png'); it[ITEM_TYPE_BOMB_UP] = L(T + 'Item/Bomb.png');
    it[ITEM_TYPE_SHOT_NOMAL] = L(T + 'Item/weapon_normal.png'); it[ITEM_TYPE_SHOT_MISSILE] = L(T + 'Item/weapon_missile.png'); it[ITEM_TYPE_SHOT_PHOENIX] = L(T + 'Item/weapon_phoenix.png');
    it[ITEM_TYPE_SHOT_LAZER] = L(T + 'Item/waepon_beam.png'); it[ITEM_TYPE_SHOT_SNIPER] = L(T + 'Item/weapon_sniper.png'); it[ITEM_TYPE_SHOT_SWORD] = L(T + 'Item/weapon_blead.png');
    it[ITEM_TYPE_SHOT_SENTRY] = L(T + 'Item/weapon_sentry.png'); it[ITEM_TYPE_SHOT_GRAVITY] = L(T + 'Item/weapon_gravity.png'); it[ITEM_TYPE_SHOT_CSPARK] = L(T + 'Item/weapon_chain.png');
    it[ITEM_TYPE_SHOT_PIERCE] = L(T + 'Item/weapon_pierce.png'); it[ITEM_TYPE_SHOT_MAGNET] = L(T + 'Item/weapon_magnet.png'); it[ITEM_TYPE_SHOT_PLASMA] = L(T + 'Item/weapon_plasma.png'); // v1.1.28
    this.m_wallTex = ['stagewall0', 'stagewall1', 'stagewall2', 'stagewall_breakpoint', 'stagewall_breakpoint_dark'].map(n => L(T + 'Wall/' + n + '.png'));
    this.m_interfaceTex = ['Info/pause', 'Info/return', 'UI/Frame', 'UI/Frame_mini', 'UI/Barrier_bar', 'UI/Barrier_bar', 'UI/Barrier_bar_mini', 'UI/Barrier_bar_mini', 'UI/Ship_count', 'UI/Bomb_count'].map(n => L(T + n + '.png'));
    this.m_cautionTex = L(T + 'Info/caution.png');
    this.m_warningTex = L(T + 'Info/warning.png');
    this.m_stageResultTex = ['Result_left', 'Result_right', 'rankPerfect', 'rankA', 'rankB', 'rankC', 'rankD', 'rankE'].map(n => L(T + 'Info/' + n + '.png'));
    this.m_numberTex = ['num00', 'num01', 'num02', 'num03', 'num04', 'num05', 'num06', 'num07', 'num08', 'num09', 'numperiod'].map(n => L(T + 'Number/' + n + '.png'));
    this.m_scoreNumTex = []; LoadDivGraph(T + 'Number/score_num.png', 10, 10, 1, 12, 14, this.m_scoreNumTex);
    this.m_comboWordTex = L(T + 'Info/combo_mini.png');
    this.m_thTex = [L(T + 'UI/TriggerHappy_L.png'), L(T + 'UI/TriggerHappy_R.png')]; // v1.1.37：トリガーハッピーの帯
    this.m_bonusInfoTex = [L(T + 'Info/select_line.png'), L(T + 'Info/Go!!.png')];
    this.m_pauseInfoTex = [L(T + 'Info/pause.png'), L(T + 'Info/return.png')];
    this.m_titleInfoTex = ['Menu/Setumei/play_setumei', 'Menu/Setumei/Help_setumei', 'Menu/Setumei/Credit_setumei', 'Menu/Setumei/Ranking_setumei', 'Menu/Setumei/Tutorial_setumei', 'Menu/obi', 'Menu/guide_1', 'Menu/anykey_return', 'Credit/Credit_scene', 'Menu/ButtonSelect_sample2', 'Menu/cursor_right', 'Menu/cursor_left'].map(n => L(T + n + '.png'));
    this.m_barrierTex = L(T + 'Barrier/Barrier.png');
    this.m_tempBarrierTex = L(T + 'Barrier/Barrier.png');
    this.m_tutorialTex = [null, null].concat(['info_1', 'info_2', 'info_3', 'info_4', 'info2_4_2', 'info2_4_50', 'info_5_2', 'info_6', 'info_7', 'info_8_2', 'info2_9', 'info2_9_2', 'info_10', 'info_11_2', 'info_12', 'BONUS_1', 'BONUS_2', 'info_13', 'info_14', 'info_15', 'info_16'].map(n => L(T + 'Tutorial/Tutorial_' + n + '.png')));
    const S = './Resource/SE/', B = './Resource/BGM/';
    this.m_SEArray = []; this.m_SEArray[SE_SELECT] = LoadSoundMem(S + 'Select1.wav'); this.m_SEArray[SE_START] = LoadSoundMem(S + 'syutoku.mp3');
    this.m_SEArray[SE_BOMB] = LoadSoundMem(S + 'EnemyExplosion2.wav'); this.m_SEArray[SE_DEATH_ENEMY] = LoadSoundMem(S + 'PlayerExplosion1.wav');
    this.m_SEArray[SE_DECIDE] = LoadSoundMem(S + 'Decide3.wav'); this.m_SEArray[SE_SHOT] = LoadSoundMem(S + 'playerbullet.mp3'); this.m_SEArray[SE_CANCEL] = LoadSoundMem(S + 'Cancel1.wav');
    this.m_BGMArray = [LoadSoundMem(B + 'Title.wav', 1), LoadSoundMem(B + 'Menu.wav', 1), LoadSoundMem(B + 'Ranking.wav', 1), LoadSoundMem(B + 'GamePlay1.wav', 1), LoadSoundMem(B + 'GamePlay2.wav', 1), LoadSoundMem(B + 'Boss2.mp3', 1), LoadSoundMem(B + 'WARNING.mp3', 1), LoadSoundMem(B + 'Result.mp3', 1)];
    R.m_demoMov = LoadMovie('./Resource/mov/test.mp4');
  }
  static GetEffectHit() { return Resource.m_effectHit; }
  static GetEffectPlayerDeath() { return Resource.m_effectPlayerDeath; }
  static GetEffectPlayerRevive() { return Resource.m_effectPlayerRevive; }
  static GetEffectBackAnimation() { return Resource.m_effectBackAnimation; }
  static GetDemoMov() { return Resource.m_demoMov; }
  GetTitleTexture() { return this.m_titleTex; }
  GetTitleNotesTexture() { return this.m_titleNotesTex; }
  GetSelectBackTexture() { return this.m_selectBack; }
  GetCursorTexture() { return this.m_cursorTex; }
  GetJinTexture() { return this.m_jinTex; }
  GetSelectLineTex(n) { return this.m_selectLineTex[n]; }
  GetSelectTextTex(n) { return this.m_selectTextTex[n]; }
  GetRankingTexture() { return this.m_rankingTex; }
  GetNameEntryTexture(n) { return this.m_nameEntryTex[n]; }
  GetHelpTexture() { return this.m_helpTex; }
  GetBackGroundTexture(n) { return this.m_backGroundTex[n]; }
  GetPlayerCannonTexture(n) { return this.m_playerCannonTex[n]; }
  GetPlayerCannonWidth() { return this.m_playerCannonTex[0].w; }
  GetPlayerCannonHeight() { return this.m_playerCannonTex[0].h; }
  GetPlayerBulletTexture(n) { return this.m_playerBulletTex[n]; }
  GetPlayerBulletWidth(n) { return this.m_playerBulletTex[n].w; }
  GetPlayerBulletHeight(n) { return this.m_playerBulletTex[n].h; }
  GetEnemyTexture(n) { return this.m_newEnemyTex[n]; }
  GetEnemyWidth(n) { return this.m_newEnemyTex[n] ? this.m_newEnemyTex[n].w : 0; }
  GetEnemyHeight(n) { return this.m_newEnemyTex[n] ? this.m_newEnemyTex[n].h : 0; }
  GetBossTexture(n) { return this.m_newBossTex[n]; }
  GetEnemyDeathTexture(n) { return this.m_enemyDamageTex[n]; }
  GetEnemyDeathWidth() { return 128; }
  GetEnemyDeathHeight() { return 128; }
  GetEnemyBulletNormalTexture() { return this.m_enemyBulletNormalTex; }
  GetEnemyBulletNormalWidth() { return this.m_enemyBulletNormalTex.w; }
  GetEnemyBulletNormalHeight() { return this.m_enemyBulletNormalTex.h; }
  GetGameOverTexture() { return this.m_gameOverTex; }
  GetGameOverWidth() { return this.m_gameOverTex.w; }
  GetGameOverHeight() { return this.m_gameOverTex.h; }
  GetDebugLineTexture() { return this.m_debuglineTex; }
  GetItemTex(n) { return this.m_itemTex[n]; }
  GetItemWidth(n) { return this.m_itemTex[n] ? this.m_itemTex[n].w : 0; }
  GetItemHeight(n) { return this.m_itemTex[n] ? this.m_itemTex[n].h : 0; }
  GetWallTex(n) { return this.m_wallTex[n]; }
  GetInterfaceTex(n) { return this.m_interfaceTex[n]; }
  GetCautionTexture() { return this.m_cautionTex; }
  GetWarningTexture() { return this.m_warningTex; }
  GetWarningWidth() { return this.m_warningTex.w; }
  GetWarningHeight() { return this.m_warningTex.h; }
  GetStageResultTex(n) { return this.m_stageResultTex[n]; }
  GetStageResultWidth(n) { return this.m_stageResultTex[n].w; }
  GetStageResultHeight(n) { return this.m_stageResultTex[n].h; }
  GetNumberTex(n) { return this.m_numberTex[n]; }
  GetNumberWidth(n) { return n === 0 ? this.m_numberTex[0].w : n === 1 ? this.m_numberTex[10].w : 0; }
  GetNumberHeight(n) { return n === 0 ? this.m_numberTex[0].h : n === 1 ? this.m_numberTex[10].h : 0; }
  GetBonusInfoTex(n) { return this.m_bonusInfoTex[n]; }
  GetBonusInfoWidth(n) { return this.m_bonusInfoTex[n].w; }
  GetBonusInfoHeight(n) { return this.m_bonusInfoTex[n].h; }
  GetScoreNumTex(n) { return this.m_scoreNumTex[n]; }
  GetComboWordTex() { return this.m_comboWordTex; }
  GetComboWordWidth() { return this.m_comboWordTex.w; }
  GetComboWordHeight() { return this.m_comboWordTex.h; }
  GetPauseInfoTex(n) { return this.m_pauseInfoTex[n]; }
  GetPauseInfoWidth(n) { return this.m_pauseInfoTex[n].w; }
  GetPauseInfoHeight(n) { return this.m_pauseInfoTex[n].h; }
  GetTitleInfoTex(n) { return this.m_titleInfoTex[n]; }
  GetTitleInfoWidth(n) { return this.m_titleInfoTex[n].w; }
  GetTitleInfoHeight(n) { return this.m_titleInfoTex[n].h; }
  GetBarrierTex() { return this.m_barrierTex; }
  GetTempBarrierTex() { return this.m_tempBarrierTex; }
  GetBarrierWidth() { return this.m_barrierTex.w; }
  GetBarrierHeight() { return this.m_barrierTex.h; }
  GetTutorialTex(n) { return this.m_tutorialTex[n]; }
  GetSEHandle(n) { return this.m_SEArray[n]; }
  GetBGMHandle(n) { return this.m_BGMArray[n]; }
}
Resource.EFFECT_HIT = 20; Resource.EFFECT_PLAYER_DEATH = 30; Resource.EFFECT_PLAYER_REVIVE = 30;
Object.assign(Resource, {
  PLAYER_NORMAL_BODY: 0, PLAYER_NORMAL_UNDER: 1, PLAYER_LAZER_BODY: 2, PLAYER_LAZER_UNDER: 3, PLAYER_SNIPER_BODY: 4, PLAYER_SNIPER_UNDER: 5, PLAYER_SWORD_BODY: 6, PLAYER_SWORD_UNDER: 7,
  PLAYER_SENTRY_BODY: 8, PLAYER_SENTRY_UNDER: 9, PLAYER_GRAVITY_BODY: 10, PLAYER_GRAVITY_UNDER: 11, PLAYER_CSPARK_BODY: 12, PLAYER_CSPARK_UNDER: 13, PLAYER_PHOENIX_BODY: 14, PLAYER_PHOENIX_UNDER: 15,
  PLAYER_MISSILE_BODY: 16, PLAYER_MISSILE_UNDER: 17, PLAYER_PIERCE_BODY: 18, PLAYER_PIERCE_UNDER: 19, PLAYER_MAGNET_BODY: 20, PLAYER_MAGNET_UNDER: 21, PLAYER_PLASMA_BODY: 22, PLAYER_PLASMA_UNDER: 23, PLAYER_TOTAL: 24,
  BULLET_NOAMAL: 0, BULLET_LAZER1: 1, BULLET_LAZER2: 2, BULLET_LAZER3: 3, BULLET_LAZER4: 4, BULLET_SNIPER: 5, BULLET_SWORD: 6, BULLET_ZAN: 7, BULLET_SENTRY: 8,
  BULLET_EXPLOSION1: 9, BULLET_EXPLOSION2: 10, BULLET_EXPLOSION3: 11, BULLET_EXPLOSION4: 12, BULLET_GRAVITY_M: 13, BULLET_GRAVITY_S: 14, BULLET_CSPARK: 15,
  BULLET_PHOENIX0: 16, BULLET_PHOENIX1: 17, BULLET_PHOENIX2: 18, BULLET_PHOENIX3: 19, BULLET_PHOENIX4: 20, BULLET_PHOENIX5: 21, BULLET_PHOENIX6: 22, BULLET_PHOENIX7: 23, BULLET_MISSILE: 24, BULLET_TOTAL: 25,
  BACK_STAGE1: 0, SCORE_PARTICLE_MAIN: 0,
  SELECT_TOP: 0, SELECT_UPPERRIGHT: 1, SELECT_LOWERRIGHT: 2, SELECT_LOWERLEFT: 3, SELECT_UPPERLEFT: 4,
  NAME_ENTRY_BACK: 0, NAME_ENTRY_OBI: 1,
  WALL_STAGE_1: 0, WALL_STAGE_2: 1, WALL_STAGE_3: 2, WALL_BREAK: 3, WALL_BREAK_DARK: 4,
  UI_PAUSE: 0, UI_RETURN_TITLE: 1, UI_FRAME: 2, UI_FRAME_MIMI: 3, UI_B_GAUGE: 4, UI_B_GAUGE_TEMP: 5, UI_B_GAUGE_MINI: 6, UI_B_GAUGE_MINI_TEMP: 7, UI_SHIP_COUNT: 8, UI_BOMB_COUNT: 9,
  STAGE_RESULT_LEFT: 0, STAGE_RESULT_RIGHT: 1, STAGE_RESULT_PERFECT: 2, STAGE_RESULT_A: 3, STAGE_RESULT_B: 4, STAGE_RESULT_C: 5, STAGE_RESULT_D: 6, STAGE_RESULT_E: 7,
  BONUS_INFO_SELECT: 0, BONUS_INFO_GO: 1, PAUSE_INFO: 0, PAUSE_INFO_RETURN: 1,
  TITLE_INFO_PLAY: 0, TITLE_INFO_HELP: 1, TITLE_INFO_CREDIT: 2, TITLE_INFO_RANKING: 3, TITLE_INFO_EXIT: 4, TITLE_INFO_MENU: 5, TITLE_INFO_M_HELP: 6, TITLE_INFO_HELP_KEY: 7, TITLE_CREDIT: 8,
  TITLE_INFO_OPTION: 9, TITLE_INFO_OPTION_R: 10, TITLE_INFO_OPTION_L: 11,
  TUTORIAL_NON: -1, TUTORIAL_rei: 0, TUTORIAL_rei2: 1, TUTORIAL_HELP1: 2, TUTORIAL_HELP2: 3, TUTORIAL_HELP3: 4, TUTORIAL_HELP4: 5, TUTORIAL_HELP4_2: 6, TUTORIAL_HELP4_3: 7, TUTORIAL_HELP5: 8,
  TUTORIAL_HELP6: 9, TUTORIAL_HELP7: 10, TUTORIAL_HELP8: 11, TUTORIAL_HELP9: 12, TUTORIAL_HELP9_2: 13, TUTORIAL_HELP10: 14, TUTORIAL_HELP11: 15, TUTORIAL_HELP12: 16, TUTORIAL_BONUS1: 17, TUTORIAL_BONUS2: 18, TUTORIAL_HELP13: 19, TUTORIAL_HELP14: 20, TUTORIAL_HELP15: 21, TUTORIAL_HELP16: 22,
  BARRIER_FRAME: 1
});

/* ---------- BGMTask / SETask ---------- */
class BGMTask extends Task {
  constructor() { super(); BGMTask.m_bgmID = -1; BGMTask.m_nowBgmID = -1; this.m_nowSoundHandle = null; }
  dtor() { if (this.m_nowSoundHandle) StopSoundMem(this.m_nowSoundHandle); }
  static PlayBGM(id) { BGMTask.m_bgmID = id; }
  Render(res) {
    if (BGMTask.m_bgmID === -1) return;
    if (BGMTask.m_bgmID === BGMTask.m_nowBgmID) { BGMTask.m_bgmID = -1; return; } else BGMTask.m_nowBgmID = BGMTask.m_bgmID;
    if (this.m_nowSoundHandle) { StopSoundMem(this.m_nowSoundHandle); this.m_nowSoundHandle = null; }
    if (BGMTask.m_bgmID === BGM_STOP) return;
    this.m_nowSoundHandle = res.GetBGMHandle(BGMTask.m_bgmID);
    PlaySoundMem(this.m_nowSoundHandle, DX_PLAYTYPE_LOOP, true);
    BGMTask.m_bgmID = -1;
  }
}
BGMTask.m_bgmID = -1; BGMTask.m_nowBgmID = -1;
class SETask extends Task {
  constructor() { super(); SETask.m_SEFlag = new Array(SE_TOTAL).fill(false); }
  static PlaySE(id) { SETask.m_SEFlag[id] = true; }
  Render(res) { for (let i = 0; i < SE_TOTAL; i++) if (SETask.m_SEFlag[i]) { PlaySoundMem(res.GetSEHandle(i), DX_PLAYTYPE_BACK, false); SETask.m_SEFlag[i] = false; } }
}
SETask.m_SEFlag = new Array(SE_TOTAL).fill(false);

/* =========================================================
   シーン（TitleScene / PlayScene / DemoScene / RankingViewScene / SaveRecodeScene）
   TitleTask / TitleBackTask / DemoTask / RankingViewTask / RankingManeger
   ========================================================= */
class TitleScene extends Scene {
  constructor() {
    super(); g_tutorialMode = false;
    const P = TitleScene;
    const se = new SETask(); se.SetExecPriority(P.PRIORITY_BGM_E); se.SetRenderPriority(P.PRIORITY_BGM_R);
    const bgm = new BGMTask(); bgm.SetExecPriority(P.PRIORITY_SE_E); bgm.SetRenderPriority(P.PRIORITY_SE_R);
    let t = new TitleBackTask(); t.SetExecPriority(P.PRIORITY_TITLE_BACK_E); t.SetRenderPriority(P.PRIORITY_TITLE_BACK_R);
    t = new TitleTask(); t.SetExecPriority(P.PRIORITY_TITLE_E); t.SetRenderPriority(P.PRIORITY_TITLE_R);
  }
}
Object.assign(TitleScene, { PRIORITY_BGM_E: 0, PRIORITY_SE_E: 1, PRIORITY_TITLE_BACK_E: 2, PRIORITY_TITLE_E: 3, PRIORITY_BGM_R: 4, PRIORITY_SE_R: 5, PRIORITY_TITLE_R: 6, PRIORITY_TITLE_BACK_R: 7 });

class DemoScene extends Scene {
  constructor() {
    super();
    const P = DemoScene;
    const se = new SETask(); se.SetExecPriority(P.PRIORITY_BGM_E); se.SetRenderPriority(P.PRIORITY_BGM_R);
    const bgm = new BGMTask(); bgm.SetExecPriority(P.PRIORITY_SE_E); bgm.SetRenderPriority(P.PRIORITY_SE_R);
    const t = new DemoTask(); t.SetExecPriority(P.PRIORITY_DEMO_E); t.SetRenderPriority(P.PRIORITY_DEMO_R);
  }
}
Object.assign(DemoScene, { PRIORITY_BGM_E: 0, PRIORITY_SE_E: 1, PRIORITY_DEMO_E: 2, PRIORITY_BGM_R: 3, PRIORITY_SE_R: 4, PRIORITY_DEMO_R: 5 });

class RankingViewScene extends Scene {
  constructor() {
    super();
    const se = new SETask(); se.SetExecPriority(0); se.SetRenderPriority(0);
    const bgm = new BGMTask(); bgm.SetExecPriority(1); bgm.SetRenderPriority(1);
    const t = new RankingViewTask(); t.SetExecPriority(2); t.SetRenderPriority(2);
  }
}
class SaveRecodeScene extends Scene {
  constructor(nowScore, maxCombo) {
    super();
    const se = new SETask(); se.SetExecPriority(0); se.SetRenderPriority(0);
    const bgm = new BGMTask(); bgm.SetExecPriority(1); bgm.SetRenderPriority(1);
    const t = new SaveRecodeTask(nowScore, maxCombo); t.SetExecPriority(2); t.SetRenderPriority(2);
  }
}

/* ---------- ランキング（HiScore.txt → localStorage） ---------- */
const RK_KEY = 'direcshot_hiscore_v2';
const DEFAULT_HISCORE = '50640,50,BDEEF\n49160,60,AC\n45730,55,FFDY\n43370,54,ROI\n41970,37,NAMU\n';
class RankingManeger {
  constructor() { this.m_rankingData = []; for (let i = 0; i < MAX_RANKING; i++) this.m_rankingData.push({ m_rankingScore: 0, m_rankingCombo: 0, m_rankingName: '' }); }
  LoadScoreData() {
    let txt = null; try { txt = localStorage.getItem(RK_KEY); } catch (_) {}
    if (!txt) txt = DEFAULT_HISCORE;
    const lines = txt.split(/\r?\n/);
    for (let i = 0; i < MAX_RANKING; i++) {
      const p = (lines[i] || '0,0,').split(',');
      this.m_rankingData[i].m_rankingScore = parseInt(p[0], 10) || 0; this.m_rankingData[i].m_rankingCombo = parseInt(p[1], 10) || 0; this.m_rankingData[i].m_rankingName = (p[2] || '').trim();
    }
  }
  SaveScoreData() {
    const s = this.m_rankingData.map(r => `${r.m_rankingScore},${r.m_rankingCombo},${r.m_rankingName}`).join('\n') + '\n';
    try { localStorage.setItem(RK_KEY, s); } catch (_) {}
  }
  GetRankingScore(r) { return this.m_rankingData[r].m_rankingScore; }
  SetRankingScore(r, s) { this.m_rankingData[r].m_rankingScore = s; }
  GetRankingCombo(r) { return this.m_rankingData[r].m_rankingCombo; }
  SetRankingCombo(r, c) { this.m_rankingData[r].m_rankingCombo = c; }
  GetRankingName(r) { return this.m_rankingData[r].m_rankingName; }
  SetRankingName(r, n) { this.m_rankingData[r].m_rankingName = n; }
}
let g_pRankingManeger = null;

const RANKING_X = 165, RANKING_X_SCORE_MARGINE = 180, RANKING_X_COMBO_MARGINE = 125 + 240, RANKING_Y = 212, RANKING_Y_MARGIN = 52, RANKING_COLOR = 0xffffff;
class RankingViewTask extends Task {
  constructor() { super(); g_pRankingManeger.LoadScoreData(); BGMTask.PlayBGM(BGM_RANK); g_fadeCount = 0; g_fadeFlag = false; }
  Exec(inp) {
    if (inp.GetKeyReleaseCount(KEY_INPUT_Z) === 1 || inp.GetPadReleaseCount(BUTTON_3) === 1 || inp.GetPadReleaseCount(BUTTON_1) === 1 || inp.GetPadReleaseCount(BUTTON_2) === 1 ||
      (inp.GetJogconState().Buttons[1] > 0 && inp.GetJogconPrvState().Buttons[1] === 0)) { new TitleScene(); return; }
  }
  Render(res) {
    DrawGraph(0, 0, res.GetRankingTexture(), false);
    for (let i = 0; i < MAX_RANKING; i++) {
      SetFontSize(40);
      const posX = RANKING_X, posY = RANKING_Y + RANKING_Y_MARGIN * i, d = g_pRankingManeger.m_rankingData[i];
      DrawFormatString(posX, posY, RANKING_COLOR, '%6s', d.m_rankingName);
      DrawFormatString(posX + RANKING_X_SCORE_MARGINE, posY, RANKING_COLOR, '%07d', d.m_rankingScore);
      DrawFormatString(posX + RANKING_X_COMBO_MARGINE, posY, RANKING_COLOR, '%03d', d.m_rankingCombo);
    }
    SetFontSize(16);
  }
}

/* ---------- デモ（動画再生） ---------- */
class DemoTask extends Task {
  constructor() { super(); g_fadeCount = 0; g_fadeFlag = false; PlayMovieToGraph(Resource.GetDemoMov()); }
  Exec(inp) {
    let nextFlag = false;
    for (let i = 0; i < 32; i++) if (inp.GetJogconState().Buttons[i] > 0 && inp.GetJogconPrvState().Buttons[i] === 0) { nextFlag = true; break; }
    // 追加：キーボードの任意キーでも戻る（原作はジョグコンのボタンとTキー）
    if (anyKeyEdge) nextFlag = true;
    if (GetMovieStateToGraph(Resource.GetDemoMov()) === 0 || inp.GetKeyReleaseCount(KEY_INPUT_T) === 1 || nextFlag) {
      PauseMovieToGraph(Resource.GetDemoMov()); SeekMovieToGraph(Resource.GetDemoMov(), 0);
      new TitleScene(); return;
    }
  }
  Render(res) { DrawExtendGraph(0, 0, WINDOW_WIDTH, WINDOW_HEIGHT, Resource.GetDemoMov(), false); }
}

/* ---------- タイトル ---------- */
class TitleBackTask extends Task {
  Render(res) {
    const s = TitleTask.m_selecting;
    DrawGraph(0, 0, res.GetSelectBackTexture(), true);
    DrawRotaGraph2(320, 0, 16, 0, 1.0, 0.0, res.GetSelectLineTex(TitleTask.SELECT_PLAY + s[TitleTask.SELECT_PLAY]), true, false);
    DrawRotaGraph2(640, 0, 156, 0, 1.0, 0.0, res.GetSelectLineTex(TitleTask.SELECT_HELP + s[TitleTask.SELECT_HELP]), true, false);
    DrawRotaGraph2(640, 480, 206, 103, 1.0, 0.0, res.GetSelectLineTex(TitleTask.SELECT_CREDIT + s[TitleTask.SELECT_CREDIT]), true, false);
    DrawRotaGraph2(0, 480, 0, 100, 1.0, 0.0, res.GetSelectLineTex(TitleTask.SELECT_EXIT + s[TitleTask.SELECT_EXIT]), true, false);
    DrawRotaGraph2(0, 0, 0, 0, 1.0, 0.0, res.GetSelectLineTex(TitleTask.SELECT_RANKING + s[TitleTask.SELECT_RANKING]), true, false);
    DrawGraph(0, 0, res.GetJinTexture(), true);
  }
}
const SELECT_ANGLE_MARGIN = M_PI * 2 / 5 * 0.8 / 2, MIN_LOGO_TIME = 90, FADE_MARGIN = 60, MENU_HELP_COUNT_MAX = 60 * 5, DEMO_MOVE_TIME = 60 * 30, CREDIT_NEXT_VIEW = 60 * 3;
class TitleTask extends Task {
  constructor() {
    super();
    this.m_count = 0; this.m_titleState = TitleTask.STATE_INIT; this.m_tnAlpha = 0; this.m_tnAlphaSpeed = 5; this.m_hnAlpha = 0; this.m_hnAlphaSpeed = 5;
    g_fadeCount = 255; g_fadeFlag = true;
    this.m_selectAngle = 0.0; this.m_selectTextPos = [];
    for (let i = 0; i < 5; i++) { TitleTask.m_selecting[i] = 0; this.m_selectTextPos[i] = { x: 320.0 + cos(-M_PI / 2 + 2 * M_PI / 5 * i) * 197.0, y: 240.0 + sin(-M_PI / 2 + 2 * M_PI / 5 * i) * 197.0 }; }
    this.m_playStylePos = { x: 320, y: 640.0 }; this.m_playStyle = OPTION_ONE_BUTTON; this.m_menuHelpCount = 0; this.m_circleScale = 0.0; this.m_demoFlag = false; this.m_creditMoveFlag = false;
  }
  Exec(inp) {
    const T = TitleTask, sel = T.m_selecting;
    JOG.originX = 320; JOG.originY = 240;
    if (rand() % 1000 <= 20) { new EffectTask(EffectTask.EFFECT_B_TITLE, { x: rand() % 880 - 120, y: 0 }, 0.0); }
    const fadeStep = idiv(256, FADE_MARGIN);
    if (this.m_titleState === T.STATE_INIT) {
      if (g_fadeFlag) { BGMTask.PlayBGM(BGM_TITLE); g_fadeCount -= fadeStep; if (g_fadeCount < 0) { g_fadeCount = 0; g_fadeFlag = false; } }
      if (this.m_count === MIN_LOGO_TIME) { this.m_count = 0; this.m_tnAlpha = 120; this.m_titleState = T.STATE_LOGO; }
    } else if (this.m_titleState === T.STATE_LOGO) {
      let nextFlag = false;
      if (CheckHitKeyAll() > 0) nextFlag = true;
      for (let i = 0; i < 32; i++) if (inp.GetJogconState().Buttons[i] > 0 && inp.GetJogconPrvState().Buttons[i] === 0) { nextFlag = true; break; }
      if (nextFlag) { this.m_titleState = T.STATE_LOGO_OUT; g_fadeFlag = true; g_fadeCount = 0; SETask.PlaySE(SE_START); this.m_menuHelpCount = 0; }
      this.m_tnAlpha += this.m_tnAlphaSpeed;
      if (this.m_tnAlpha < 120 || 300 < this.m_tnAlpha) this.m_tnAlphaSpeed *= -1;
      if (this.m_count >= DEMO_MOVE_TIME) { this.m_titleState = T.STATE_LOGO_OUT; g_fadeFlag = true; g_fadeCount = 0; this.m_demoFlag = true; }
    } else if (this.m_titleState === T.STATE_LOGO_OUT) {
      g_fadeCount += fadeStep;
      if (g_fadeCount > 255) {
        g_fadeCount = 255; g_fadeFlag = true; this.m_titleState = T.STATE_SELECT_IN;
        if (this.m_demoFlag) { g_fadeCount = 0; g_fadeFlag = false; new DemoScene(); return; }
      }
    } else if (this.m_titleState === T.STATE_SELECT_IN) {
      if (g_fadeCount === 255) BGMTask.PlayBGM(BGM_MENU);
      g_fadeCount -= fadeStep;
      this.m_selectAngle = (inp.GetJogconState().Z + 1000) / 1000.0 * M_PI;
      this.m_circleScale = (255.0 - g_fadeCount) / 255.0;
      if (g_fadeCount < 0) { g_fadeCount = 0; g_fadeFlag = false; this.m_titleState = T.STATE_SELECT; this.m_circleScale = 1.0; }
    } else if (this.m_titleState === T.STATE_SELECT) {
      this.m_selectAngle = (inp.GetJogconState().Z + 1000) / 1000.0 * M_PI;
      if (inp.GetPadPushCount(BUTTON_UP) > 0 || inp.GetKeyPushCount(KEY_INPUT_RIGHT) > 0) this.m_selectAngle += M_PI / 90;
      else if (inp.GetPadPushCount(BUTTON_DOWN) > 0 || inp.GetKeyPushCount(KEY_INPUT_LEFT) > 0) this.m_selectAngle -= M_PI / 90;
      if (0 > this.m_selectAngle) this.m_selectAngle += M_PI * 2;
      if (M_PI * 2 < this.m_selectAngle) this.m_selectAngle -= M_PI * 2;
      for (let i = 0; i < 5; i++) {
        if ((M_PI * 2 / 5 * i - SELECT_ANGLE_MARGIN < this.m_selectAngle && this.m_selectAngle < M_PI * 2 / 5 * i + SELECT_ANGLE_MARGIN) ||
          (i === 0 && M_PI * 2 / 5 * 5 - SELECT_ANGLE_MARGIN < this.m_selectAngle)) {
          if (sel[i] === 0) SETask.PlaySE(SE_SELECT);
          sel[i] = 5;
        } else sel[i] = 0;
      }
      let selectingFlag = true;
      for (let j = 0; j < 5; j++) if (sel[j] === 5) { selectingFlag = false; break; }
      if (!selectingFlag) {
        let nextFlag = false;
        if (inp.GetJogconState().Buttons[1] > 0 && inp.GetJogconPrvState().Buttons[1] === 0) nextFlag = true;
        for (let i = 0; i < MAX_PAD_BUTTON; i++) { if (i === BUTTON_UP || i === BUTTON_DOWN) continue; if (inp.GetPadPushCount(i) > 0 || inp.GetKeyPushCount(KEY_INPUT_Z) > 0) nextFlag = true; }
        if (inp.GetKeyReleaseCount(KEY_INPUT_Z) === 1) nextFlag = true;
        if (nextFlag) {
          SETask.PlaySE(SE_START); g_fadeFlag = true; g_fadeCount = 0;
          if (sel[T.SELECT_PLAY] === 5) { this.m_titleState = T.STATE_SELECT_OUT; this.m_playStylePos.x = 320; this.m_playStylePos.y = 640.0; this.m_playStyle = OPTION_ONE_BUTTON; }
          else this.m_titleState = T.STATE_SELECT_OUT;
        }
      }
    }
    if (this.m_titleState === T.STATE_SELECT_OUT) {
      g_fadeCount += fadeStep;
      if (g_fadeCount > 255) {
        g_fadeCount = 255; g_fadeFlag = true;
        if (sel[T.SELECT_PLAY] === 5) { g_optionOperation = this.m_playStyle; new PlayScene(); return; }
        if (sel[T.SELECT_HELP] === 5) { this.m_titleState = T.STATE_HELP_IN; this.m_count = 0; sel[T.SELECT_HELP] = 0; return; }
        if (sel[T.SELECT_CREDIT] === 5) { this.m_titleState = T.STATE_CREDIT_IN; this.m_count = 0; sel[T.SELECT_CREDIT] = 0; return; }
        // ブラウザー版：Exit の位置を Tutorial に置き換え（v1.1.7。原作に残っていたチュートリアル用ステージ LINE_1_1〜1_2 から開始し、続けて Stage1 へ）
        if (sel[T.SELECT_EXIT] === 5) { g_optionOperation = OPTION_ONE_BUTTON; g_tutorialMode = true; new PlayScene(); return; }
        if (sel[T.SELECT_RANKING] === 5) { new RankingViewScene(); return; }
      }
    } else if (this.m_titleState === T.STATE_HELP_IN) {
      g_fadeCount -= fadeStep;
      if (g_fadeCount < 0) { g_fadeCount = 0; g_fadeFlag = false; this.m_hnAlpha = 80; this.m_hnAlphaSpeed = 5; this.m_titleState = T.STATE_HELP; }
    } else if (this.m_titleState === T.STATE_HELP) {
      let nextFlag = false;
      if (CheckHitKeyAll() > 0) nextFlag = true;
      for (let i = 0; i < 32; i++) if (inp.GetJogconState().Buttons[i] > 0 && inp.GetJogconPrvState().Buttons[i] === 0) { nextFlag = true; break; }
      if (nextFlag) { this.m_titleState = T.STATE_HELP_OUT; g_fadeFlag = true; g_fadeCount = 0; }
      this.m_hnAlpha += this.m_hnAlphaSpeed;
      if (this.m_hnAlpha < 80 || 300 < this.m_hnAlpha) this.m_hnAlphaSpeed *= -1;
    } else if (this.m_titleState === T.STATE_HELP_OUT) {
      g_fadeCount += fadeStep;
      if (g_fadeCount > 255) { g_fadeCount = 255; g_fadeFlag = true; this.m_selectAngle = 0.0; this.m_count = 0; this.m_titleState = T.STATE_SELECT_IN; }
    } else if (this.m_titleState === T.STATE_CREDIT_IN) {
      g_fadeCount -= fadeStep;
      if (g_fadeCount < 0) { this.m_count = 0; g_fadeCount = 0; g_fadeFlag = false; this.m_hnAlpha = 80; this.m_hnAlphaSpeed = 5; this.m_titleState = T.STATE_CREDIT; }
    } else if (this.m_titleState === T.STATE_CREDIT) {
      let nextFlag = false;
      if (CheckHitKeyAll() > 0) nextFlag = true;
      for (let i = 0; i < 32; i++) if (inp.GetJogconState().Buttons[i] > 0 && inp.GetJogconPrvState().Buttons[i] === 0) { nextFlag = true; break; }
      if (CREDIT_NEXT_VIEW > this.m_count) nextFlag = false; else this.m_creditMoveFlag = true;
      if (nextFlag) { this.m_titleState = T.STATE_CREDIT_OUT; g_fadeFlag = true; g_fadeCount = 0; this.m_creditMoveFlag = false; }
      this.m_hnAlpha += this.m_hnAlphaSpeed;
      if (this.m_hnAlpha < 80 || 300 < this.m_hnAlpha) this.m_hnAlphaSpeed *= -1;
    } else if (this.m_titleState === T.STATE_CREDIT_OUT) {
      g_fadeCount += fadeStep;
      if (g_fadeCount > 255) { g_fadeCount = 255; g_fadeFlag = true; this.m_selectAngle = 0.0; this.m_count = 0; this.m_titleState = T.STATE_SELECT_IN; }
    }
    if (DEBUG && inp.GetKeyPushCount(KEY_INPUT_P) === 1) { g_optionOperation = OPTION_ONE_BUTTON; new PlayScene(); return; } // v1.1.43：P・D はデバッグ版だけ
    if (DEBUG && inp.GetKeyPushCount(KEY_INPUT_D) === 1) { new DemoScene(); return; }
    this.m_count++;
  }
  Render(res) {
    const T = TitleTask, sel = T.m_selecting, st = this.m_titleState;
    if (st === T.STATE_INIT || st === T.STATE_LOGO || st === T.STATE_LOGO_OUT) DrawGraph(0, 0, res.GetTitleTexture(), true);
    if (st === T.STATE_LOGO || st === T.STATE_LOGO_OUT) { SetDrawBlendMode(DX_BLENDMODE_ALPHA, this.m_tnAlpha); DrawGraph(0, 0, res.GetTitleNotesTexture(), true); SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0); }
    if (st === T.STATE_SELECT_IN || st === T.STATE_SELECT || st === T.STATE_SELECT_OUT || st === T.STATE_SELECT_STYLE) {
      const p = this.m_selectTextPos;
      DrawRotaGraph2(320, 240, 167, 167, this.m_circleScale, this.m_selectAngle, res.GetCursorTexture(), true, false);
      DrawRotaGraph2(p[T.SELECT_PLAY].x, p[T.SELECT_PLAY].y, 43, 21, 1.0, 0.0, res.GetSelectTextTex(T.SELECT_PLAY + sel[T.SELECT_PLAY]), true, false);
      DrawRotaGraph2(p[T.SELECT_HELP].x, p[T.SELECT_HELP].y, 43, 21, 1.0, 0.0, res.GetSelectTextTex(T.SELECT_HELP + sel[T.SELECT_HELP]), true, false);
      DrawRotaGraph2(p[T.SELECT_CREDIT].x, p[T.SELECT_CREDIT].y, 72, 21, 1.0, 0.0, res.GetSelectTextTex(T.SELECT_CREDIT + sel[T.SELECT_CREDIT]), true, false);
      DrawRotaGraph2(p[T.SELECT_EXIT].x, p[T.SELECT_EXIT].y, 72, 21, 1.0, 0.0, res.GetSelectTextTex(T.SELECT_EXIT + sel[T.SELECT_EXIT]), true, false);
      DrawRotaGraph2(p[T.SELECT_RANKING].x, p[T.SELECT_RANKING].y, 80, 21, 1.0, 0.0, res.GetSelectTextTex(T.SELECT_RANKING + sel[T.SELECT_RANKING]), true, false);
      if (sel[T.SELECT_PLAY] === 5) DrawGraph(0, 0, res.GetTitleInfoTex(Resource.TITLE_INFO_PLAY), true);
      else if (sel[T.SELECT_HELP] === 5) DrawGraph(0, 0, res.GetTitleInfoTex(Resource.TITLE_INFO_HELP), true);
      else if (sel[T.SELECT_CREDIT] === 5) DrawGraph(0, 0, res.GetTitleInfoTex(Resource.TITLE_INFO_CREDIT), true);
      else if (sel[T.SELECT_RANKING] === 5) DrawGraph(0, 0, res.GetTitleInfoTex(Resource.TITLE_INFO_RANKING), true);
      else if (sel[T.SELECT_EXIT] === 5) DrawGraph(0, 0, res.GetTitleInfoTex(Resource.TITLE_INFO_EXIT), true);
      if (this.m_menuHelpCount >= MENU_HELP_COUNT_MAX) DrawGraph(0, 0, res.GetTitleInfoTex(Resource.TITLE_INFO_M_HELP), true);
      DrawGraph(0, 0, res.GetTitleInfoTex(Resource.TITLE_INFO_MENU), true);
    }
    if (st === T.STATE_HELP_IN || st === T.STATE_HELP || st === T.STATE_HELP_OUT) {
      DrawBox(0, 0, WINDOW_WIDTH, WINDOW_HEIGHT, 0, true); DrawGraph(0, 0, res.GetHelpTexture(), true);
      SetDrawBlendMode(DX_BLENDMODE_ALPHA, this.m_hnAlpha); DrawGraph(380, 380, res.GetTitleInfoTex(Resource.TITLE_INFO_HELP_KEY), true); SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
    }
    if (st === T.STATE_CREDIT_IN || st === T.STATE_CREDIT || st === T.STATE_CREDIT_OUT) {
      DrawBox(0, 0, WINDOW_WIDTH, WINDOW_HEIGHT, 0, true); DrawGraph(0, 0, res.GetTitleInfoTex(Resource.TITLE_CREDIT), true);
      if (this.m_creditMoveFlag) { SetDrawBlendMode(DX_BLENDMODE_ALPHA, this.m_hnAlpha); DrawGraph(380, 380, res.GetTitleInfoTex(Resource.TITLE_INFO_HELP_KEY), true); SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0); }
    }
  }
}
TitleTask.m_selecting = [0, 0, 0, 0, 0];
Object.assign(TitleTask, { STATE_INIT: 0, STATE_LOGO: 1, STATE_LOGO_OUT: 2, STATE_SELECT_IN: 3, STATE_SELECT: 4, STATE_SELECT_OUT: 5, STATE_HELP_IN: 6, STATE_HELP: 7, STATE_HELP_OUT: 8, STATE_CREDIT_IN: 9, STATE_CREDIT: 10, STATE_CREDIT_OUT: 11, STATE_SELECT_STYLE: 12,
  SELECT_PLAY: 0, SELECT_HELP: 1, SELECT_CREDIT: 2, SELECT_EXIT: 3, SELECT_RANKING: 4 });

/* ---------- プレイシーン ---------- */
const PLAYER_NUM = 1;
class PlayScene extends Scene {
  constructor() {
    super();
    g_gameState = STATE_START; g_score = 0; g_combo = 0;
    g_comboMax = [0, 0, 0, 0]; g_killEnemy = [0, 0, 0, 0]; g_scoreStage = [0, 0, 0, 0];
    g_barrierState = BARRIER_OFF; g_barrierGauge = BARRIERGAUGE_MAX; g_barrierNUseFrame = 0; g_barrierDeny = false; g_bombNum = BOMB_INIT_TOTAL;
    g_bulletType = 0; g_timeRate = 1.0; g_pauseFlag = false; g_itemUseFlag = true; g_bonusCount = 0; g_bonusFlag = false; g_bonusSpeedFlag = false;
    g_recoveryNum = 0; g_oneUpFlag = false; g_triggerHappyFlag = false; g_thRemain = 0; g_thPending = false; g_feverGauge = 0; g_backUpNum = PLAYER_NUM + 2; g_playerDeathState = P_DEATH_NOT;
    if (DEBUG && !g_tutorialMode) { g_backUpNum = 30; g_bombNum = 30; } // v1.1.45：デバッグ版は残機・ボム 30 で始める（チュートリアルは除く）
    g_tutorialState = -1; g_tutorialCount = 0; g_tutorialFever = -1; g_tutorialFeverSpawn = -1; g_fadeCount = 255; g_fadeFlag = true; g_cautionTime = -1; g_warningFlag = false;
    ReadLineStage1(); ReadLineStage2(); ReadLineStage3(); stage3Reset(); // v1.1.46：Stage3 のルートは stage3Reset で作る
    for (let i = 0; i < LINE_TOTAL; i++) { g_LinePosListIt[i] = 0; g_lineSpeedListIt[i] = 0; }
    g_startingLine = { x: 0, y: 0 }; g_startingBonus = { x: 0, y: 0 }; g_lineCount = g_tutorialMode ? LINE_1_1 : (STAGE3_CHECK ? LINE_4_1 : STAGE2_CHECK ? LINE_3_1 : LINE_2_1);
    const P = PlayScene;
    let t = new SETask(); t.SetExecPriority(P.PRIORITY_SE_E); t.SetRenderPriority(P.PRIORITY_SE_R);
    t = new BGMTask(); t.SetExecPriority(P.PRIORITY_BGM_E); t.SetRenderPriority(P.PRIORITY_BGM_R);
    t = new PlayerTask(); t.SetExecPriority(P.PRIORITY_PLAYER_E); t.SetRenderPriority(P.PRIORITY_PLAYER_R);
    t = new EnemyManagerTask(); t.SetExecPriority(P.PRIORITY_ENEMY_E); t.SetRenderPriority(P.PRIORITY_ENEMY_R);
    t = new ItemTask(); t.SetExecPriority(P.PRIORITY_ITEM_E); t.SetRenderPriority(P.PRIORITY_ITEM_R);
    t = new CollisionTask(); t.SetExecPriority(P.PRIORITY_COLLISION_E); t.SetRenderPriority(P.PRIORITY_COLLISION_R);
    t = new InfomationTask(); t.SetExecPriority(P.PRIORITY_INFORMATION_E); t.SetRenderPriority(P.PRIORITY_INFORMATION_R);
    t = new StageTask(); t.SetExecPriority(P.PRIORITY_STAGE_E); t.SetRenderPriority(P.PRIORITY_STAGE_R);
  }
  dtor() { for (let i = 0; i < LINE_TOTAL; i++) { g_LinePosList[i] = []; g_lineSpeedList[i] = []; } }
}
Object.assign(PlayScene, { PRIORITY_STAGE_E: 0, PRIORITY_SE_E: 1, PRIORITY_BGM_E: 2, PRIORITY_INFORMATION_E: 3, PRIORITY_COLLISION_E: 4, PRIORITY_ITEM_E: 5, PRIORITY_ENEMY_E: 6, PRIORITY_PLAYER_E: 7, PRIORITY_EFFECT_E: 8,
  PRIORITY_COLLISION_R: 0, PRIORITY_SE_R: 1, PRIORITY_BGM_R: 2, PRIORITY_INFORMATION_R: 3, PRIORITY_EFFECT_R: 4, PRIORITY_ENEMY_R: 5, PRIORITY_PLAYER_R: 6, PRIORITY_ITEM_R: 7, PRIORITY_STAGE_R: 8 });

/* =========================================================
   PlayerTask.cpp 移植
   ========================================================= */
const RANK_POINT_P = 18.0, RANK_POINT_A = 18.0, RANK_POINT_B = 15.0, RANK_POINT_C = 12.0, RANK_POINT_D = 9.0, RANK_POINT_E = 6.0;
const RANK_KILLED_POINT_P = 15.0, RANK_KILLED_POINT_A = 12.5, RANK_KILLED_POINT_B = 10.0, RANK_KILLED_POINT_C = 7.5, RANK_KILLED_POINT_D = 5.0, RANK_KILLED_POINT_E = 2.5;
const RANK_COMBO_POINT_P = 3.0, RANK_COMBO_POINT_A = 2.5, RANK_COMBO_POINT_B = 2.0, RANK_COMBO_POINT_C = 1.5, RANK_COMBO_POINT_D = 1.0, RANK_COMBO_POINT_E = 0.5;
const RANK_S1_KILLED_A = 60, RANK_S1_KILLED_B = 45, RANK_S1_KILLED_C = 33, RANK_S1_KILLED_D = 22, RANK_S1_KILLED_E = 11;
const RANK_S1_COMBO_A = 60, RANK_S1_COMBO_B = 47, RANK_S1_COMBO_C = 35, RANK_S1_COMBO_D = 23, RANK_S1_COMBO_E = 11;
const GACHA_STOP = 20, GACHA_END = 25, INIT_GACHA_MARGIN = 3, INIT_DAMAGE_LEVEL = 255, INIT_POWER_LEVEL = 0, MAX_DAMAGE_LEVEL = 1, MAX_POWER_LEVEL = 0;
const CANNON_SCALE = 1.0, CANNON_ANIME_MIN = 0.04, CANNON_ANIME_SIZE_NORMAL = 0.10, CANNON_ANIME_SIZE_SLOW = 0.05;
const ABILITY_MAX_COUNT = 180, PLAYER_NOT_DEATH_MARGIN = 10, TUTO_B_COUNT1 = 0, TUTO_B_COUNT2 = 5 * 60, TUTO_B_COUNT_END = 10 * 60;

class PlayerTask extends Task {
  constructor() {
    super();
    const P = PlayerTask;
    this.m_count = 0;
    P.m_damageLevel = INIT_DAMAGE_LEVEL; P.m_powerLevel = INIT_POWER_LEVEL; P.m_bDiffuseBulletFlag = false; P.m_bPowerUpFlag = false;
    this.m_slowLevel = 1.0; this.m_bombCount = 0;
    BGMTask.PlayBGM(BGM_GAME_PLAY);
    this.m_shotSoundFlag = false; this.m_bombSoundFlag = false;
    P.m_pPlayerCannonTest = new PlayerCannon(0, 0, P.CANNON_TYPE1);
    this.m_playerScale = CANNON_SCALE; this.m_playerScaleAnimation = 1.0; this.m_playerScaleFlag = false; this.m_playerScaleAnimationSize = CANNON_ANIME_SIZE_NORMAL;
    this.m_playerAbilityCount = ABILITY_MAX_COUNT; this.m_playerAbilityFlag = true; this.m_passedTime = 0;
    P.m_damageEffectCount = -1; P.m_bonusFlag = 0; P.m_bonusCount = 1; P.m_gachaItem = -1;
    this.m_gachaCount = 0; this.m_gachaState = -1; this.m_gachaMargin = INIT_GACHA_MARGIN; this.m_gachaNum = 0; this.m_gachaItemArray = new Array(P.GACHA_SIZE).fill(0);
    this.m_endFlag = false; P.m_srPosRate = 0.0; this.m_srCount = 0.0; this.m_stState = 0; this.m_srScoreCount = 0; this.m_endCount = 0; this.m_keyFlag = false;
  }
  dtor() { PlayerBullet.DeleteAll(); g_fadeCount = 0; g_fadeFlag = false; g_optionShowFlag = false; }
  static GetDamageLevel() { return PlayerTask.m_damageLevel; }
  static RecoveryDamageLevel() { PlayerTask.m_damageLevel = 300; }
  static GetPowerLevel() { return PlayerTask.m_powerLevel; }
  static AddPowerLevel(p) { PlayerTask.m_powerLevel += p; }
  static AddDamageLevel(d) { PlayerTask.m_damageLevel -= d; PlayerTask.m_damageEffectCount = 0; }
  static AddDamageEffectCount(c) { PlayerTask.m_damageEffectCount += c; }
  static GetBonusFlag() { return PlayerTask.m_bonusFlag; }
  static GetBonusCount() { return PlayerTask.m_bonusCount; }
  static GetGachaItem() { return PlayerTask.m_gachaItem; }
  static GetPlayerCannonPos() { return PlayerTask.m_pPlayerCannonTest.GetPosition(); }
  static GetPlayerCannonAngle() { return PlayerTask.m_pPlayerCannonTest.GetAngle(); }
  Exec(inp) {
    const P = PlayerTask, cannon = P.m_pPlayerCannonTest;
    // 仮想ジョグの基準点＝自機の画面位置
    { const pp = cannon.GetPosition(); JOG.originX = pp.x - g_worldPos.x; JOG.originY = pp.y - g_worldPos.y; }
    P.m_damageLevel += g_recoveryNum;
    if (P.m_damageLevel > MAX_DAMAGE_LEVEL) P.m_damageLevel = MAX_DAMAGE_LEVEL;
    g_recoveryNum = 0;
    if (P.m_powerLevel > MAX_POWER_LEVEL) P.m_powerLevel = MAX_POWER_LEVEL;
    if ((!(g_gameState === STATE_START || g_gameState === STATE_BONUS || g_gameState === STATE_RESULT || g_bonusSpeedFlag) &&
      (inp.GetKeyPushCount(KEY_INPUT_P) === 1 || inp.GetPadPushCount(BUTTON_10) === 1)) ||
      (inp.GetJogconState().Buttons[9] > 0 && inp.GetJogconPrvState().Buttons[9] === 0)) {
      SwitchPauseFlag();
      if (GetPauseFlag()) { g_fadeCount = 100; g_fadeFlag = true; g_optionShowFlag = true; }
      else { g_fadeCount = 0; g_fadeFlag = false; g_optionShowFlag = false; }
    }
    if (GetPauseFlag()) {
      if (inp.GetPadPushCount(BUTTON_9) === 1 || (inp.GetJogconState().Buttons[8] > 0 && inp.GetJogconPrvState().Buttons[8] === 0) || inp.GetKeyPushCount(KEY_INPUT_O) === 1) {
        g_pauseFlag = false; new TitleScene(); return;
      }
      return;
    }
    updateTriggerHappy(); // v1.1.37
    if (rand() % 1000 <= 10) { new EffectTask(EffectTask.EFFECT_B_PLAY, { x: g_worldPos.x + rand() % 880 - 120, y: g_worldPos.y }, 0.0); }
    const pushFlag = [0, 0, 0, 0];
    let pushFlagOne = 0;
    const button = [BUTTON_3, BUTTON_1, BUTTON_2, BUTTON_LEFT], key = [KEY_INPUT_Z, KEY_INPUT_X, KEY_INPUT_C, KEY_INPUT_V];
    if (g_optionOperation === OPTION_4_BUTTON) {
      for (let i = 0; i < 4; i++) {
        if (inp.GetKeyPushCount(key[i]) === 1 || inp.GetPadPushCount(button[i]) === 1) pushFlag[i] = BUTTON_PUSH_NOW;
        else if (inp.GetKeyPushCount(key[i]) > 0 || inp.GetPadPushCount(button[i]) > 0) pushFlag[i] = BUTTON_PUSH;
      }
    } else if (g_optionOperation === OPTION_ONE_BUTTON) {
      for (let i = 0; i < 4; i++) {
        if (inp.GetKeyPushCount(key[i]) === 1 || inp.GetPadPushCount(button[i]) === 1) { for (let j = 0; j < 4; j++) pushFlag[j] = BUTTON_PUSH_NOW; }
        else if (inp.GetKeyPushCount(key[i]) > 0 || inp.GetPadPushCount(button[i]) > 0) { for (let j = 0; j < 4; j++) pushFlag[j] = BUTTON_PUSH; break; }
      }
    }
    let barrierButton = BARRIER_OFF;
    if (!this.m_keyFlag) {
      cannon.SetAngle((inp.GetJogconState().Z + 1000) / 1000.0 * M_PI);
      const jogShotButton = [2, 1];
      for (let i = 0; i < 2; i++) {
        if (inp.GetJogconState().Buttons[jogShotButton[i]] > 0) {
          const v = inp.GetJogconPrvState().Buttons[jogShotButton[i]] > 0 ? BUTTON_PUSH : BUTTON_PUSH_NOW;
          pushFlag[0] = v; pushFlag[1] = v; pushFlag[2] = v; pushFlag[3] = v;
        }
      }
      const jogBombButton = [6];
      for (let i = 0; i < 1; i++) {
        if (inp.GetJogconState().Buttons[jogBombButton[i]] > 0 && !(inp.GetJogconPrvState().Buttons[jogBombButton[i]] > 0)) {
          if (g_bombNum > 0) {
            AddCombo(P.GetPlayerCannonPos().x, P.GetPlayerCannonPos().y, bombTargets().length);
            bombClear(); this.m_bombCount = 25; this.m_bombSoundFlag = true; g_bombNum--;
          }
        }
      }
      const jogBarrierButton = [0, 3];
      if (barrierButton !== BARRIER_FORCE_OFF) {
        for (let i = 0; i < 2; i++) {
          if (inp.GetJogconState().Buttons[jogBarrierButton[i]] > 0) { barrierButton = BUTTON_PUSH; break; }
          else if (inp.GetJogconPrvState().Buttons[jogBarrierButton[i]] > 0) { barrierButton = BUTTON_RELEASE_NOW; break; }
          else barrierButton = BUTTON_RELEASE;
        }
      }
    }
    for (let i = 0; i < 4; i++) {
      if (inp.GetKeyPushCount(key[i]) === 1 || inp.GetPadPushCount(button[i]) === 1) pushFlagOne = BUTTON_PUSH_NOW;
      else if (inp.GetKeyPushCount(key[i]) > 0 || inp.GetPadPushCount(button[i]) > 0) { pushFlagOne = BUTTON_PUSH; break; }
    }
    if (g_bonusSpeedFlag) {
      this.m_count++;
      g_fadeCount += idiv(256, 60);
      if (this.m_count > 80) {
        cannon.SetPosition(g_worldPos.x + WINDOW_WIDTH / 2, g_worldPos.y + WINDOW_HEIGHT - 100);
        g_startingBonus.x = P.GetPlayerCannonPos().x; g_startingBonus.y = P.GetPlayerCannonPos().y;
        g_fadeCount = 256; StartBonusZone(); this.m_count = 0; g_bonusSpeedFlag = false;
      }
    }
    if (GetBonusZoneFlag()) {
      if (g_fadeCount > 0) g_fadeCount -= idiv(256, 60);
      else if (g_fadeFlag) { g_fadeCount = 0; g_fadeFlag = false; }
      if (P.m_bonusFlag === P.BONUS_EXPLAIN) {
        if (g_lineCount === 1) {
          if (this.m_count === TUTO_B_COUNT1) g_tutorialState = Resource.TUTORIAL_BONUS1;
          else if (this.m_count === TUTO_B_COUNT2) g_tutorialState = Resource.TUTORIAL_BONUS2;
          else if (this.m_count === TUTO_B_COUNT_END) { g_tutorialState = Resource.TUTORIAL_NON; P.m_bonusFlag = P.BONUS_COUNT; this.m_count = 0; }
        } else if (this.m_count >= 3 * 60) { P.m_bonusFlag = P.BONUS_COUNT; this.m_count = 0; }
      } else if (P.m_bonusFlag === P.BONUS_COUNT) {
        const a = cannon.GetAngle();
        if (M_PI < a && a < M_PI * 2 - M_PI / 8) P.m_bonusCount = PlayerCannon.BONUS_LEFT;
        else if (a < M_PI / 8 || M_PI * 2 - M_PI / 8 < a) P.m_bonusCount = PlayerCannon.BONUS_CENTER;
        else if (M_PI / 8 < a && a < M_PI) P.m_bonusCount = PlayerCannon.BONUS_RIGHT;
        if (this.m_count >= 5 * 60 || (inp.GetJogconState().Buttons[1] > 0 && inp.GetJogconPrvState().Buttons[1] === 0)) {
          P.m_bonusFlag = P.BONUS_DO; cannon.m_selectedLine = P.m_bonusCount; this.m_count = 0;
        }
      } else if (P.m_bonusFlag === P.BONUS_DO) {
        if (this.m_count >= 4 * 60) { P.m_bonusFlag = P.BONUS_RESULT; this.m_count = 0; }
      } else if (P.m_bonusFlag === P.BONUS_RESULT) {
        if (this.m_count >= 0) { cannon.m_selectedLine = -1; P.m_bonusCount = -1; P.m_bonusFlag = P.BONUS_END; this.m_count = 0; }
      } else if (P.m_bonusFlag === P.BONUS_END) {
        if (this.m_count >= 90) { P.m_bonusFlag = P.BONUS_EXPLAIN; g_bonusFlag = false; this.m_count = 0; g_gameState = STATE_RESULT; }
      }
      this.m_count++;
    } else {
      this.m_slowLevel = 3.0; g_timeRate = 1.0; this.m_playerScaleAnimationSize = CANNON_ANIME_SIZE_NORMAL;
      if (this.m_playerAbilityCount >= ABILITY_MAX_COUNT) { this.m_playerAbilityFlag = true; this.m_playerAbilityCount = ABILITY_MAX_COUNT; }
      else this.m_playerAbilityCount++;
    }
    if (inp.GetPadPushCount(BUTTON_UP) > 0 || inp.GetKeyPushCount(KEY_INPUT_RIGHT) > 0) cannon.RotateRihgt(this.m_slowLevel);
    else if (inp.GetPadPushCount(BUTTON_DOWN) > 0 || inp.GetKeyPushCount(KEY_INPUT_LEFT) > 0) cannon.RotateLeft(this.m_slowLevel);
    if (g_gameState === STATE_RESULT) {
      this.m_srCount += GetTimeRate();
      const nextFlag = inp.GetKeyPushCount(KEY_INPUT_Z) === 1 || inp.GetKeyPushCount(KEY_INPUT_X) === 1 || inp.GetKeyPushCount(KEY_INPUT_C) === 1 || inp.GetKeyPushCount(KEY_INPUT_V) === 1 ||
        pushFlagOne === BUTTON_PUSH_NOW || (inp.GetJogconState().Buttons[1] > 0 && inp.GetJogconPrvState().Buttons[1] === 0);
      if (this.m_stState === P.RESULT_START) {
        P.m_srPosRate += 0.04;
        if (P.m_srPosRate > 1.0) { P.m_srPosRate = 1.0; this.m_srCount = 0.0; this.m_srScoreCount = 0; this.m_stState++; }
      } else if (this.m_stState === P.RESULT_SCORE) {
        this.m_srScoreCount++;
        P.m_srScore = I(g_score * (this.m_srScoreCount / 60.0));
        if (this.m_srScoreCount === 60 || nextFlag) { P.m_srScore = g_score; this.m_stState++; }
      } else if (this.m_stState === P.RESULT_COMBO) {
        P.m_srMaxCombo++;
        if (P.m_srMaxCombo >= g_comboMax[idiv(g_lineCount, 2)] || nextFlag) { P.m_srMaxCombo = g_comboMax[idiv(g_lineCount, 2)]; this.m_stState++; this.m_srCount = 0; }
      } else if (this.m_stState === P.RESULT_RANK) {
        if (this.m_srCount > 20 || nextFlag) { P.m_srRank = this.RankJudge(); this.m_stState++; }
      } else if (this.m_stState === P.RESULT_OPE) {
        if (nextFlag) {
          // v1.1.27：Stage2（LINE_3_2）のリザルト後だけゲーム終了へ。Stage1 のリザルト後は Stage2 へ続ける（原作は Stage1 の後に終了）
          if (g_lineCount === LINE_LAST) { this.m_endCount = 0; this.m_stState = P.GAME_END_OUT; g_fadeFlag = true; g_fadeCount = 0; }
          else this.m_stState++;
        }
      } else if (this.m_stState === P.RESULT_END) {
        P.m_srPosRate -= 0.04;
        if (P.m_srPosRate < 0.0) { this.m_stState = 0; P.m_srPosRate = 0.0; this.m_srCount = 0.0; P.m_srScore = 0; P.m_srMaxCombo = 0; P.m_srRank = -1; this.m_endFlag = true; }
      } else if (this.m_stState === P.GAME_END_OUT) {
        this.m_endCount++;
        g_fadeCount = I(256.0 / 20.0 * this.m_endCount);
        if (g_fadeCount > 255) { g_fadeCount = 255; g_fadeFlag = true; new TitleScene(); return; }
      }
    } else if (g_gameState === STATE_START || g_gameState === STATE_BONUS || g_gameState === STATE_RESULT) {
    } else {
      g_barrierDeny = g_barrierState === BARRIER_FORCE_OFF && (barrierButton === BUTTON_PUSH || inp.GetKeyPushCount(KEY_INPUT_SLASH) > 0); // v1.1.49
      if (g_barrierNUseFrame <= 0) {
        if (barrierButton === BUTTON_PUSH || inp.GetKeyPushCount(KEY_INPUT_SLASH) > 0) {
          g_barrierState = BARRIER_ON; g_barrierGauge -= BARRIERGAUGE_DEC_SPEED;
          if (g_barrierGauge < 0) { g_barrierGauge = 0; g_barrierState = BARRIER_FORCE_OFF; g_barrierNUseFrame = I(BARRIERGAUGE_MAX / BARRIER_RECOVERY_SPEED); }
        } else if (barrierButton === BUTTON_RELEASE_NOW || inp.GetKeyReleaseCount(KEY_INPUT_SLASH) === 1) {
          g_barrierNUseFrame = BARRIER_NOT_USE_FRAME;
        } else if (barrierButton === BUTTON_RELEASE || inp.GetKeyReleaseCount(KEY_INPUT_SLASH) > 0) {
          g_barrierState = BARRIER_OFF; g_barrierGauge += BARRIER_RECOVERY_SPEED;
        }
      } else {
        g_barrierNUseFrame--; g_barrierGauge += BARRIER_RECOVERY_SPEED;
        if (g_barrierState !== BARRIER_FORCE_OFF) g_barrierState = BARRIER_OFF;
      }
      if (g_barrierGauge > BARRIERGAUGE_MAX) { g_barrierGauge = BARRIERGAUGE_MAX; if (g_barrierState === BARRIER_FORCE_OFF) g_barrierState = BARRIER_OFF; }
      if (g_barrierState === BARRIER_OFF || (g_barrierState === BARRIER_FORCE_OFF && g_barrierNUseFrame > 0)) {
        const fF = cannon.GetRapidFireFlag(PlayerCannon.CANNON_FORWAR), fS = cannon.GetRapidFireFlag(PlayerCannon.CANNON_SIDE);
        pierceUpdate(this, cannon, pushFlag[1] === BUTTON_PUSH || pushFlag[1] === BUTTON_PUSH_NOW); // v1.1.28
        // v1.1.30：プラズマの全方位弾は押し直したときだけ（押した瞬間に立て、撃ったら下ろす。オートの武器は押した次のフレームから撃つため）
        if (pushFlag[1] === BUTTON_PUSH_NOW) g_frontPushNow = true; else if (pushFlag[1] !== BUTTON_PUSH) g_frontPushNow = false;
        if ((pushFlag[1] === BUTTON_PUSH && fF) || (pushFlag[1] === BUTTON_PUSH_NOW && !fF) || g_triggerHappyFlag) cannon.Shoot(g_bulletType, P.m_bPowerUpFlag, PlayerCannon.CANNON2_FORWARD, -10.0, -20.0, 0.0);
        if ((pushFlag[2] === BUTTON_PUSH && fF) || (pushFlag[2] === BUTTON_PUSH_NOW && !fF) || g_triggerHappyFlag) cannon.Shoot(g_bulletType, P.m_bPowerUpFlag, PlayerCannon.CANNON3_FORWARD, 10.0, -20.0, 0.0);
        if ((pushFlag[0] === BUTTON_PUSH && fS) || (pushFlag[0] === BUTTON_PUSH_NOW && !fS) || g_triggerHappyFlag) cannon.Shoot(g_bulletType, P.m_bPowerUpFlag, PlayerCannon.CANNON1_SIDE, -40.0, 0.0, -M_PI / 2);
        if ((pushFlag[3] === BUTTON_PUSH && fS) || (pushFlag[3] === BUTTON_PUSH_NOW && !fS) || g_triggerHappyFlag) cannon.Shoot(g_bulletType, P.m_bPowerUpFlag, PlayerCannon.CANNON4_SIDE, 40.0, 0.0, M_PI / 2);
      }
    }
    if ((DEBUG && (inp.GetKeyPushCount(KEY_INPUT_S) === 1 || inp.GetKeyPushCount(KEY_INPUT_D) === 1 || inp.GetKeyPushCount(KEY_INPUT_F) === 1)) || // v1.1.43：S・D・F キーはデバッグ版だけ
      inp.GetPadPushCount(BUTTON_5) === 1 || inp.GetPadPushCount(BUTTON_7) === 1 || inp.GetPadPushCount(BUTTON_6) === 1) {
      if (P.m_gachaItem === -1 && P.m_powerLevel >= 100) {
        this.m_gachaState = 0; this.SetGacha(); this.m_gachaNum = rand() % P.GACHA_SIZE; P.m_gachaItem = this.m_gachaItemArray[this.m_gachaNum]; P.m_powerLevel -= 100;
      } else if (this.m_gachaState > -1 && this.m_gachaState < GACHA_STOP) {
        this.m_gachaState = GACHA_STOP;
      } else if (P.m_gachaItem !== -1 && this.m_gachaState === -1) {
        const g = P.m_gachaItem;
        if (g === P.GACHA_SCORE_1000) g_score += 1000;
        else if (g === P.GACHA_SCORE_5000) g_score += 5000;
        else if (g === P.GACHA_SCORE_10000) g_score += 10000;
        else if (g === P.GACHA_RECOVERY_30) g_recoveryNum = I(255 * 0.30);
        else if (g === P.GACHA_RECOVERY_50) g_recoveryNum = I(255 * 0.50);
        else if (g === P.GACHA_RECOVERY_100) g_recoveryNum = 255;
        else if (g === P.GACHA_BOMB) { AddCombo(-1000, -1000, bombTargets().length); bombClear(); this.m_bombCount = 25; this.m_bombSoundFlag = true; }
        else if (g === P.GACHA_TRIGGER_HAPPY) startTriggerHappy();
        P.m_gachaItem = -1;
      }
    }
    if (this.m_gachaState >= 0) {
      this.m_gachaCount++;
      if (this.m_gachaCount > this.m_gachaMargin) {
        this.m_gachaState++; this.m_gachaCount = 0; this.m_gachaNum++;
        if (this.m_gachaNum >= P.GACHA_SIZE) this.m_gachaNum = 0;
        P.m_gachaItem = this.m_gachaItemArray[this.m_gachaNum];
        if (this.m_gachaState > GACHA_STOP) this.m_gachaMargin += 3;
        if (this.m_gachaState >= GACHA_END) { this.m_gachaState = -1; this.m_gachaMargin = INIT_GACHA_MARGIN; }
      }
    }
    // 以下は原作リリース版に残っている開発用キー（v1.1.43：デバッグ版だけ）
    if (DEBUG && inp.GetKeyPushCount(KEY_INPUT_M) === 1) { g_bulletType++; if (g_bulletType === PlayerBullet.SHOT_TYPE_TOTAL) g_bulletType = 0; }
    if (DEBUG && inp.GetKeyPushCount(KEY_INPUT_N) === 1) { g_bulletType--; if (g_bulletType < 0) g_bulletType = PlayerBullet.SHOT_TYPE_TOTAL - 1; }
    if (DEBUG && inp.GetKeyPushCount(KEY_INPUT_B) === 1) Enemy.DeleteAll();
    PlayerBullet.ExecAll();
    if (DEBUG && inp.GetKeyReleaseCount(KEY_INPUT_Q) === 1) P.m_damageLevel = -1;
    if (DEBUG && inp.GetKeyReleaseCount(KEY_INPUT_W) === 1) return;
    if (DEBUG && (inp.GetKeyReleaseCount(KEY_INPUT_E) === 1 || inp.GetKeyPushCount(KEY_INPUT_G) > 50)) { new TitleScene(); return; }
    if (DEBUG && inp.GetKeyReleaseCount(KEY_INPUT_R) === 1) P.m_powerLevel = MAX_POWER_LEVEL;
    if (DEBUG && inp.GetKeyReleaseCount(KEY_INPUT_K) === 1) { this.m_keyFlag = !this.m_keyFlag; cannon.SetAngle(0); }
    if (this.m_bombCount > 0) this.m_bombCount--;
    if (g_playerDeathState >= P_DEATH_NOT_DAMAGE) { if (g_playerDeathState >= P_DEATH_NOT_DAMAGE_END) g_playerDeathState = P_DEATH_NOT; else g_playerDeathState++; }
    if (P.m_damageEffectCount >= 0) P.m_damageEffectCount++;
    if (P.m_damageEffectCount === 20) P.m_damageEffectCount = -1;
    if (this.m_playerScaleAnimation <= CANNON_ANIME_MIN + 0.001) { this.m_playerScaleFlag = !this.m_playerScaleFlag; this.m_playerScaleAnimation = 0.0; }
    if (0.999 <= this.m_playerScaleAnimation) this.m_playerScaleFlag = !this.m_playerScaleFlag;
    if (this.m_playerScaleFlag) this.m_playerScaleAnimation -= this.m_playerScaleAnimationSize; else this.m_playerScaleAnimation += this.m_playerScaleAnimationSize;
    if (this.m_playerScaleAnimation < CANNON_ANIME_MIN) this.m_playerScaleAnimation = CANNON_ANIME_MIN;
    cannon.UpdatePos();
    if (this.m_endFlag) { g_gameState = STATE_END; this.m_endFlag = false; }
  }
  Render(res) {
    const P = PlayerTask, cannon = P.m_pPlayerCannonTest;
    if (idiv(this.m_bombCount, 5) % 2 === 1) DrawBox(0, 0, 640, 480, 0xff7777, true);
    PlayerBullet.AllRender(res);
    if (this.m_bombSoundFlag) { SETask.PlaySE(SE_BOMB); this.m_bombSoundFlag = false; }
    const post = { x: cannon.GetPosition().x - g_worldPos.x, y: cannon.GetPosition().y - g_worldPos.y };
    if (g_playerDeathState !== P_DEATH_NOW) {
      DrawRotaGraph2(I(post.x), I(post.y), 2, 394, 1.0, cannon.GetAngle(), res.GetDebugLineTexture(), true, false);
      const B = PlayerBullet; let cannonTex;
      switch (g_bulletType) {
        case B.SHOT_TYPE_NOMAL: cannonTex = Resource.PLAYER_NORMAL_BODY; break;
        case B.SHOT_TYPE_PHOENIX: cannonTex = Resource.PLAYER_PHOENIX_BODY; break;
        case B.SHOT_TYPE_LAZER: cannonTex = Resource.PLAYER_LAZER_BODY; break;
        case B.SHOT_TYPE_SNIPER: cannonTex = Resource.PLAYER_SNIPER_BODY; break;
        case B.SHOT_TYPE_SWORD: cannonTex = Resource.PLAYER_SWORD_BODY; break;
        case B.SHOT_TYPE_SENTRY: cannonTex = Resource.PLAYER_SENTRY_BODY; break;
        case B.SHOT_TYPE_GRAVITY: cannonTex = Resource.PLAYER_GRAVITY_BODY; break;
        case B.SHOT_TYPE_CSPARK: cannonTex = Resource.PLAYER_CSPARK_BODY; break;
        case B.SHOT_TYPE_MISSILE: cannonTex = Resource.PLAYER_MISSILE_BODY; break;
        case B.SHOT_TYPE_PIERCE: cannonTex = Resource.PLAYER_PIERCE_BODY; break;
        case B.SHOT_TYPE_MAGNET: cannonTex = Resource.PLAYER_MAGNET_BODY; break;
        case B.SHOT_TYPE_PLASMA: cannonTex = Resource.PLAYER_PLASMA_BODY; break;
        default: cannonTex = 0;
      }
      if (g_playerDeathState % (PLAYER_NOT_DEATH_MARGIN * 2) > PLAYER_NOT_DEATH_MARGIN) SetDrawBlendMode(DX_BLENDMODE_ALPHA, 150);
      DrawRotaGraph3(I(post.x), I(post.y), idiv(res.GetPlayerCannonWidth(), 2), idiv(res.GetPlayerCannonHeight(), 2), this.m_playerScale * this.m_playerScaleAnimation, this.m_playerScale, cannon.GetAngle(), res.GetPlayerCannonTexture(cannonTex), true, false);
      DrawRotaGraph2(I(post.x), I(post.y), idiv(res.GetPlayerCannonWidth(), 2), idiv(res.GetPlayerCannonHeight(), 2), this.m_playerScale, cannon.GetAngle(), res.GetPlayerCannonTexture(cannonTex + 1), true, false);
      SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
      pierceChargeRender(this, cannon);
      if (g_barrierState !== BARRIER_FORCE_OFF) {
        if (g_barrierState === BARRIER_ON) SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
        else if (g_barrierState === BARRIER_OFF) SetDrawBlendMode(DX_BLENDMODE_ALPHA, g_barrierNUseFrame / BARRIER_NOT_USE_FRAME * 255.0);
        let hue = I(-((BARRIERGAUGE_MAX - g_barrierGauge) / BARRIERGAUGE_MAX) * 250);
        if (hue < -180) hue = 360 + hue;
        GraphFilterBlt(res.GetBarrierTex(), res.GetTempBarrierTex(), DX_GRAPH_FILTER_HSB, 0, hue, 0, 0);
        DrawRotaGraph2(I(post.x), I(post.y), idiv(res.GetBarrierWidth(), 2) + 1, idiv(res.GetBarrierHeight(), 2), this.m_playerScale, cannon.GetAngle(), res.GetTempBarrierTex(), true, false);
        SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
      } else if (g_barrierDeny) drawBarrierDeny(post.x, post.y - 46); // v1.1.49：回復中にバリアを押したら×印
    }
  }
  RankJudge() {
    let point = 0; const s = idiv(g_lineCount, 2);
    if (s === 0) return Resource.STAGE_RESULT_A;
    else if (s === 1) {
      const k = g_killEnemy[s];
      if (k <= RANK_S1_KILLED_E) point += RANK_KILLED_POINT_E; else if (k <= RANK_S1_KILLED_D) point += RANK_KILLED_POINT_D; else if (k <= RANK_S1_KILLED_C) point += RANK_KILLED_POINT_C;
      else if (k <= RANK_S1_KILLED_B) point += RANK_KILLED_POINT_B; else if (k <= RANK_S1_KILLED_A) point += RANK_KILLED_POINT_A; else point += RANK_KILLED_POINT_P;
      // 原作どおり：2番目以降の比較は撃破数（g_killEnemy）で行っている
      if (g_comboMax[s] <= RANK_S1_COMBO_E) point += RANK_COMBO_POINT_E; else if (k <= RANK_S1_COMBO_D) point += RANK_COMBO_POINT_D; else if (k <= RANK_S1_COMBO_C) point += RANK_COMBO_POINT_C;
      else if (k <= RANK_S1_COMBO_B) point += RANK_COMBO_POINT_B; else if (k <= RANK_S1_COMBO_A) point += RANK_COMBO_POINT_A; else point += RANK_COMBO_POINT_P;
    }
    if (point < RANK_POINT_E) return Resource.STAGE_RESULT_E;
    else if (point < RANK_POINT_D) return Resource.STAGE_RESULT_D;
    else if (point < RANK_POINT_C) return Resource.STAGE_RESULT_C;
    else if (point < RANK_POINT_B) return Resource.STAGE_RESULT_B;
    else if (point < RANK_POINT_A) return Resource.STAGE_RESULT_A;
    else if (point >= RANK_POINT_P - 0.01) return Resource.STAGE_RESULT_PERFECT;
    return Resource.STAGE_RESULT_A;
  }
  SetGacha() {
    const P = PlayerTask, d = P.m_damageLevel, A = this.m_gachaItemArray;
    const S1 = P.GACHA_SCORE_1000, S5 = P.GACHA_SCORE_5000, S10 = P.GACHA_SCORE_10000, R3 = P.GACHA_RECOVERY_30, R5 = P.GACHA_RECOVERY_50, R10 = P.GACHA_RECOVERY_100, BO = P.GACHA_BOMB, TH = P.GACHA_TRIGGER_HAPPY;
    let arr;
    if (d === 255) arr = [BO, S10, S1, S5, S10, TH, S10, S1, S5, BO, S1, TH, S5, S1, S5, S1];
    else if (d >= 255 * 0.7) arr = [R3, S5, BO, S10, S1, R3, TH, S1, S5, R3, S10, S1, R3, S1, BO, S1];
    else if (d >= 255 * 0.4) arr = [TH, S1, R5, R3, S1, TH, BO, S1, R5, S10, R3, BO, S5, R3, S5, R3];
    else if (d >= 255 * 0.1) arr = [R5, R3, R5, BO, S1, BO, R3, S5, R3, TH, R10, S1, R3, TH, R5, R3];
    else arr = [BO, R5, R3, R10, TH, R3, R5, R3, BO, R3, R5, S1, TH, R10, R3, R5];
    for (let i = 0; i < 16; i++) A[i] = arr[i];
  }
}
Object.assign(PlayerTask, { m_damageLevel: 0, m_powerLevel: 300, m_damageEffectCount: 0, m_bDiffuseBulletFlag: false, m_bPowerUpFlag: false, m_bonusFlag: 0, m_bonusCount: 0, m_gachaItem: -1,
  m_srPosRate: 0, m_srScore: 0, m_srMaxCombo: 0, m_srRank: -1, m_pPlayerCannonTest: null,
  CANNON_TYPE1: 0, CANNON_TYPE2: 1,
  BONUS_EXPLAIN: 0, BONUS_COUNT: 1, BONUS_DO: 2, BONUS_RESULT: 3, BONUS_END: 4,
  GACHA_SCORE_1000: 0, GACHA_SCORE_5000: 1, GACHA_SCORE_10000: 2, GACHA_RECOVERY_30: 3, GACHA_RECOVERY_50: 4, GACHA_RECOVERY_100: 5, GACHA_BOMB: 6, GACHA_TRIGGER_HAPPY: 7, GACHA_ITEM_TOTAL: 8, GACHA_SIZE: 16,
  RESULT_START: 0, RESULT_SCORE: 1, RESULT_COMBO: 2, RESULT_RANK: 3, RESULT_OPE: 4, RESULT_END: 5, GAME_END_OUT: 6 });

/* =========================================================
   PlayerCannon.cpp 移植
   ========================================================= */
const ROTATE_SPEED = M_PI / 90.0 / 2, ROTATE_SPEED_NORMAL = M_PI / 90.0 / 4, ROTATE_SPEED_SLOW = M_PI / 90.0 / 2, TOTAL_DIRECTION = 2, ITEM_UNIT_DIST_Y = 80, TRIGGER_HAPPY_COUNT_MAX = 60 * 5;
// ライン頂点の参照（イテレータの * 相当）。終端なら null
function linePos(line) { const l = g_LinePosList[line], i = g_LinePosListIt[line]; return i < l.length ? l[i] : null; }
function lineSpeed(line) { const l = g_lineSpeedList[line], i = g_lineSpeedListIt[line]; return i < l.length ? l[i] : 0; }
function lineAtEnd(line) { return g_LinePosListIt[line] >= g_LinePosList[line].length; }

class PlayerCannon {
  constructor(posX, posY, type) {
    const B = PlayerBullet, C = PlayerCannon, D = TOTAL_DIRECTION;
    this.m_count = 0; this.m_playerType = type; this.m_angle = 0.0; this.m_speed = 0.7; this.m_bonusStep = 0; this.m_selectedLine = -1;
    this.m_shotType = B.SHOT_TYPE_NOMAL; this.m_shotCount = [0, 0, 0, 0];
    this.m_velocity = { x: 0, y: 0 }; this.m_startingBonusWoPos = { x: 0, y: 0 }; this.m_lineCount = -1;
    const p0 = linePos(0);
    g_worldPos.x = p0.x - 320.0; g_worldPos.y = p0.y + 100.0;
    this.m_position = { x: p0.x, y: p0.y + 600.0 };
    this.m_speed = lineSpeed(g_lineCount);
    const pl = linePos(g_lineCount);
    this.m_angleForward = atan2(pl.y - this.m_position.y, pl.x - this.m_position.x);
    C.m_playerStopFlag = false; this.m_triggerHappycount = 0;
    const R = C.m_shotRange, Dm = C.m_shotDamage, F = C.CANNON_FORWAR, S = C.CANNON_SIDE;
    const set = (arr, t, f, s) => { arr[F + t * D] = f; arr[S + t * D] = s; };
    set(R, B.SHOT_TYPE_NOMAL, 500, 250); set(R, B.SHOT_TYPE_PHOENIX, 500, 70); set(R, B.SHOT_TYPE_LAZER, 300, 300); set(R, B.SHOT_TYPE_SNIPER, 300, 250); set(R, B.SHOT_TYPE_SWORD, 400, 10);
    set(R, B.SHOT_TYPE_SENTRY, 320, 320); set(R, B.SHOT_TYPE_GRAVITY, 250, 250); set(R, B.SHOT_TYPE_CSPARK, 300, 300); set(R, B.SHOT_TYPE_MISSILE, 400, 400);
    set(R, B.SHOT_TYPE_PIERCE, 500, 250); set(R, B.SHOT_TYPE_MAGNET, 9999, 200); /* v1.1.34：前方は画面の外に出るまで飛ぶ（引き寄せた敵が射程外に出て倒せなくなるのを防ぐ） */ /* v1.1.32：横は磁場が止まるまでの距離 */ set(R, B.SHOT_TYPE_PLASMA, 400, 0); // v1.1.28
    set(Dm, B.SHOT_TYPE_NOMAL, 5, 5); set(Dm, B.SHOT_TYPE_PHOENIX, 30, 1); set(Dm, B.SHOT_TYPE_LAZER, 2, 2); set(Dm, B.SHOT_TYPE_SNIPER, 15, 5); set(Dm, B.SHOT_TYPE_SWORD, 10, 10);
    set(Dm, B.SHOT_TYPE_SENTRY, 3, 3); set(Dm, B.SHOT_TYPE_GRAVITY, 4, 4); set(Dm, B.SHOT_TYPE_CSPARK, 1, 1); set(Dm, B.SHOT_TYPE_MISSILE, 0, 0);
    set(Dm, B.SHOT_TYPE_PIERCE, 3, 5); set(Dm, B.SHOT_TYPE_MAGNET, 3, 0); /* v1.1.32：横の磁場はダメージなし */ set(Dm, B.SHOT_TYPE_PLASMA, 5, 0); // v1.1.28（ピアスの前方は溜めで 3〜20）
    this.m_oneShotFlag = []; const O = this.m_oneShotFlag;
    O[B.SHOT_TYPE_NOMAL] = false; O[B.SHOT_TYPE_PHOENIX] = true; O[B.SHOT_TYPE_LAZER] = true; O[B.SHOT_TYPE_SNIPER] = true; O[B.SHOT_TYPE_SWORD] = true;
    O[B.SHOT_TYPE_SENTRY] = true; O[B.SHOT_TYPE_GRAVITY] = true; O[B.SHOT_TYPE_CSPARK] = false; O[B.SHOT_TYPE_MISSILE] = false;
    O[B.SHOT_TYPE_PIERCE] = false; O[B.SHOT_TYPE_MAGNET] = false; O[B.SHOT_TYPE_PLASMA] = true; // v1.1.28
    this.m_rapidFireFlag = []; const RF = this.m_rapidFireFlag;
    set(RF, B.SHOT_TYPE_NOMAL, true, false); set(RF, B.SHOT_TYPE_PHOENIX, false, true); set(RF, B.SHOT_TYPE_LAZER, false, false); set(RF, B.SHOT_TYPE_SNIPER, false, false); set(RF, B.SHOT_TYPE_SWORD, false, false);
    set(RF, B.SHOT_TYPE_SENTRY, false, false); set(RF, B.SHOT_TYPE_GRAVITY, false, true); set(RF, B.SHOT_TYPE_CSPARK, true, true); set(RF, B.SHOT_TYPE_MISSILE, false, false);
    set(RF, B.SHOT_TYPE_PIERCE, false, false); set(RF, B.SHOT_TYPE_MAGNET, true, true); set(RF, B.SHOT_TYPE_PLASMA, true, false); // v1.1.28
    this.m_shotInterval = []; const SI = this.m_shotInterval;
    set(SI, B.SHOT_TYPE_NOMAL, 20, 20); set(SI, B.SHOT_TYPE_PHOENIX, 180, 1); set(SI, B.SHOT_TYPE_LAZER, 50, 30); set(SI, B.SHOT_TYPE_SNIPER, 60, 20); set(SI, B.SHOT_TYPE_SWORD, 80, 60);
    set(SI, B.SHOT_TYPE_SENTRY, 120, 120); set(SI, B.SHOT_TYPE_GRAVITY, 30, 12.5); /* v1.1.24：サブの連射を 2 倍（原作 25） */ set(SI, B.SHOT_TYPE_CSPARK, 15, 15); set(SI, B.SHOT_TYPE_MISSILE, 40, 40);
    set(SI, B.SHOT_TYPE_PIERCE, 20, 20); set(SI, B.SHOT_TYPE_MAGNET, 40, 200); /* v1.1.33：横（磁場）は磁場が消えた少し後（約162フレーム後）に次が出るよう 200。v1.1.34：左右同時に撃ち、性質はサブだけで入れ替える */ /* v1.1.29：40フレームに1回（v1.1.28 は 12） */ set(SI, B.SHOT_TYPE_PLASMA, 10, 9999); // v1.1.28
  }
  GetPosition() { return { x: this.m_position.x, y: this.m_position.y }; }
  GetAngle() { return this.m_angle; }
  SetSpeed(s) { this.m_speed = s; }
  SetPosition(x, y) { this.m_position.x = x; this.m_position.y = y; }
  SetAngle(a) { this.m_angle = a; }
  CanShotFlag(n) { return this.m_shotInterval[this.m_shotType] < this.m_shotCount[n]; }
  GetRapidFireFlag(n) { return this.m_rapidFireFlag[n + this.m_shotType * 2]; }
  static ForcingPlayer(d) { if (d === PlayerCannon.PLAYER_STOP) PlayerCannon.m_playerStopFlag = true; else if (d === PlayerCannon.PLAYER_START) PlayerCannon.m_playerStopFlag = false; }
  static GetPlayerStopFlag() { return PlayerCannon.m_playerStopFlag; }
  RotateRihgt(slow) { if (slow >= 0.99) this.m_angle += ROTATE_SPEED_NORMAL * slow; else this.m_angle += ROTATE_SPEED_SLOW * slow; if (this.m_angle >= M_PI * 2) this.m_angle -= M_PI * 2; }
  RotateLeft(slow) { if (slow >= 0.99) this.m_angle -= ROTATE_SPEED_NORMAL * slow; else this.m_angle -= ROTATE_SPEED_SLOW * slow; if (0 >= this.m_angle) this.m_angle += M_PI * 2; }
  GetShootFlag() { if (this.m_shotType === PlayerBullet.SHOT_TYPE_LAZER) return PlayerBulletLazer.m_shootFlag; return true; }
  Shoot(bulletProperty, powerUpFlag, cannonNum, x, y, angle) {
    const B = PlayerBullet, C = PlayerCannon;
    x = x || 0; y = y || 0; angle = angle || 0;
    const tf = g_triggerHappyFlag ? 0.5 : 1.0, cdir = idiv(cannonNum, 2);
    if (bulletProperty === B.SHOT_TYPE_MAGNET && cdir === C.CANNON_SIDE) { // v1.1.34：マグネットのサブは左右を1組として同じフレームに撃つ
      if (!magnetSideReady(this.m_shotInterval[bulletProperty * 2 + cdir] * tf)) return;
    } else if (this.m_shotInterval[this.m_shotType * 2 + cdir] * tf > this.m_shotCount[cannonNum] || !this.GetShootFlag()) return;
    this.m_shotType = bulletProperty;
    let ang, dist; const post = { x: 0, y: 0 };
    if (this.m_oneShotFlag[bulletProperty] && cdir === C.CANNON_FORWAR) {
      ang = atan2(-100.0, 0.0); dist = sqrt(x * x + y * y);
      post.x = cos(ang + this.m_angle) * dist; post.y = sin(ang + this.m_angle) * dist;
      this.m_shotCount[C.CANNON2_FORWARD] = 0.0; this.m_shotCount[C.CANNON3_FORWARD] = 0.0;
    } else {
      ang = atan2(y, x); dist = sqrt(x * x + y * y);
      post.x = cos(ang + this.m_angle) * dist; post.y = sin(ang + this.m_angle) * dist;
      this.m_shotCount[cannonNum] = 0.0;
    }
    post.x += this.m_position.x; post.y += this.m_position.y;
    const prop = bulletProperty * 2 + cdir, dmg = C.m_shotDamage[prop], a = this.m_angle + angle, fwd = cdir === C.CANNON_FORWAR;
    switch (bulletProperty) {
      case B.SHOT_TYPE_NOMAL: new PlayerBulletNormal(post, a, prop, dmg); break;
      case B.SHOT_TYPE_PHOENIX: if (fwd) new PlayerBulletPhoenix(post, a, prop, dmg); break;
      case B.SHOT_TYPE_LAZER: if (fwd) new PlayerBulletLazer(post, a, prop, dmg); break;
      case B.SHOT_TYPE_SNIPER: if (fwd) new PlayerBulletSniper(post, a, prop, dmg); else new PlayerBulletNormal(post, a, prop, dmg); break;
      case B.SHOT_TYPE_SWORD: new PlayerBulletSword(post, a, prop, dmg); break; // v1.1.24：デモムービーのとおり、サブ（横）も剣を振る（原作のリリース版は前方のみ）
      case B.SHOT_TYPE_SENTRY: new PlayerBulletSentry(post, a, prop, dmg); break;
      case B.SHOT_TYPE_GRAVITY: new PlayerBulletGravity(post, a, prop, dmg); break;
      case B.SHOT_TYPE_CSPARK: if (fwd) new PlayerBulletCSpark(post, a, prop, dmg); else { new PlayerBulletCSpark(post, a - CSPARK_SPREAD, prop, dmg); new PlayerBulletCSpark(post, a + CSPARK_SPREAD, prop, dmg); } break; // v1.1.25：2 発はサブだけ（メインは原作どおり 1 発）
      case B.SHOT_TYPE_MISSILE: new PlayerBulletMissile(post, a, prop, dmg); break;
      // v1.1.28：ピアスの前方は溜め撃ち（PlayerTask の pierceUpdate で撃つ）。横はノーマル弾（原作の没コードと同じ）
      case B.SHOT_TYPE_PIERCE: if (!fwd) new PlayerBulletNormal(post, a, prop, dmg); break;
      case B.SHOT_TYPE_MAGNET: if (fwd) new PlayerBulletMagnet(post, a, prop, dmg, magnetPole(fwd)); else new PlayerBulletMagnetField(post, a, prop, magnetPole(fwd)); break; // v1.1.32：横は磁場
      case B.SHOT_TYPE_PLASMA: if (fwd) plasmaShoot(post, a, prop); break;
    }
  }
  UpdatePos() {
    const C = PlayerCannon;
    for (let i = 0; i < 4; i++) this.m_shotCount[i] += 1.0 * GetTimeRate();
    this.m_count++;
    if (g_bonusSpeedFlag) this.m_speed = 5.0;
    else if (!g_bonusSpeedFlag && this.m_speed === 5.0) { this.m_speed = 0.0; this.m_bonusStep = 0; }
    if (g_bonusFlag && this.m_bonusStep === 0) {
      this.m_startingBonusWoPos.x = g_worldPos.x; this.m_startingBonusWoPos.y = g_worldPos.y;
      ItemTask.AllDelete(); this.PutItems(); BGMTask.PlayBGM(BGM_STAGE_END);
      g_LinePosListIt[g_lineCount] = g_LinePosList[g_lineCount].length;
      this.m_velocity = { x: 0.0, y: -0.4 }; g_playerSpeed = { ...this.m_velocity }; this.m_count = 0; this.m_bonusStep = 1;
    }
    if (this.m_bonusStep === 1 && this.m_count > 90) {
      this.m_velocity = { x: 0, y: 0 }; this.m_position.x = this.m_startingBonusWoPos.x + 320; g_playerSpeed = { ...this.m_velocity }; this.m_bonusStep = 2;
    }
    if (this.m_bonusStep === 2 && this.m_selectedLine >= 0) {
      if (this.m_selectedLine === C.BONUS_LEFT) this.m_velocity.x = -160 / 20.0;
      else if (this.m_selectedLine === C.BONUS_CENTER) this.m_velocity.x = 0.0;
      else if (this.m_selectedLine === C.BONUS_RIGHT) this.m_velocity.x = 160 / 20.0;
      this.m_velocity.y = -5.0; g_playerSpeed = { ...this.m_velocity }; this.m_count = 0; this.m_bonusStep = 3;
    }
    if (this.m_bonusStep === 3 && this.m_count >= 20) {
      if (this.m_selectedLine === C.BONUS_LEFT) this.m_position.x = this.m_startingBonusWoPos.x + 160.0;
      else if (this.m_selectedLine === C.BONUS_CENTER) this.m_position.x = this.m_startingBonusWoPos.x + 320.0;
      else if (this.m_selectedLine === C.BONUS_RIGHT) this.m_position.x = this.m_startingBonusWoPos.x + 480.0;
      this.m_velocity.x = 0.0; g_playerSpeed = { ...this.m_velocity }; this.m_bonusStep = 4;
    }
    if (this.m_bonusStep === 4 && this.m_selectedLine === -1) {
      if ((this.m_startingBonusWoPos.x + 320) - this.m_position.x === 0.0) this.m_velocity.x = 0.0;
      else this.m_velocity.x = ((this.m_startingBonusWoPos.x + 320) - this.m_position.x) / 90.0;
      this.m_velocity.y = -0.4; g_playerSpeed = { ...this.m_velocity }; this.m_count = 0; this.m_bonusStep = 5;
    }
    if (this.m_bonusStep === 5 && this.m_count >= 90) { this.m_velocity = { x: 0, y: 0 }; g_playerSpeed = { ...this.m_velocity }; this.m_bonusStep = 100; }
    stage3RailStep(this); // v1.1.46：Stage3 のボスのレールの横移動（ボーナスの開始時は中央へ戻す）
    if (g_bonusFlag) {
      g_playerSpeed = { ...this.m_velocity };
      this.m_position.x += this.m_velocity.x * g_timeRate; this.m_position.y += this.m_velocity.y * g_timeRate;
      return;
    } else if (this.m_bonusStep !== 0) {
      this.m_bonusStep = 0; this.m_speed = 1.0; this.m_angleForward = -M_PI / 2; g_gameState = STATE_RESULT;
    }
    if (g_gameState === STATE_END) {
      ItemTask.AllDelete();
      if (g_lineCount !== LINE_LAST) {
        BGMTask.PlayBGM(BGM_GAME_PLAY);
        g_gameState = STATE_START; g_scoreStage[idiv(g_lineCount, 2)] = g_score; g_combo = 0; g_lineCount++;
        if (g_lineCount === LINE_2_1 && g_bombNum < BOMB_INIT_TOTAL) g_bombNum = BOMB_INIT_TOTAL; // v1.1.42：チュートリアルの後、Stage1 はボム 3 つで始める（ボーナスで取り逃した分）
        const lp = linePos(g_lineCount);
        this.m_position.x = lp.x; this.m_position.y = lp.y + 600;
        g_worldPos.x = this.m_position.x - 320; g_worldPos.y = this.m_position.y - 380;
        this.m_angleForward = atan2(lp.y - this.m_position.y, lp.x - this.m_position.x);
        g_changeTime = 0;
      } else { new TitleScene(); return; }
      g_bonusFlag = false;
    }
    if (this.m_lineCount !== g_lineCount) { this.m_speed = lineSpeed(g_lineCount); this.m_lineCount = g_lineCount; }
    if (stage3OrbitStep(this)) return; // v1.1.53：Stage3 の中ボスの間（v1.1.56：画面の中央で止まる）
    this.m_velocity.x = this.m_speed * cos(this.m_angleForward);
    this.m_velocity.y = this.m_speed * sin(this.m_angleForward);
    const cur = linePos(g_lineCount);
    if (g_gameState === STATE_START && cur && cur.y + 480.0 > this.m_position.y) { g_gameState = STATE_READY; this.m_position.y = g_worldPos.y + 380.0; }
    if (C.m_playerStopFlag || g_gameState === STATE_READY) { this.m_velocity.x = 0.0; this.m_velocity.y = 0.0; }
    g_playerSpeed = { ...this.m_velocity };
    this.m_position.x += this.m_velocity.x * g_timeRate; this.m_position.y += this.m_velocity.y * g_timeRate;
    if (lineAtEnd(g_lineCount)) return;
    const lp = linePos(g_lineCount);
    if ((this.m_velocity.y > 0.0 && this.m_position.y > lp.y) || (this.m_velocity.y < 0.0 && this.m_position.y < lp.y)) {
      this.m_position.x = lp.x + stage3RailOff(); this.m_position.y = lp.y; // v1.1.46：Stage3 のボスのレールの横のずれを保つ
      g_LinePosListIt[g_lineCount]++;
      if (g_gameState === STATE_GO) g_gameState = STATE_PLAY;
      if (lineAtEnd(g_lineCount)) { this.m_speed = 0.0; this.m_angleForward = -M_PI / 2; return; }
      g_lineSpeedListIt[g_lineCount]++;
      this.m_speed = lineSpeed(g_lineCount);
      const np = linePos(g_lineCount);
      this.m_angleForward = atan2(np.y - this.m_position.y, np.x + stage3RailOff() - this.m_position.x);
    }
  }
  PutItems() {
    // v1.1.39（別会話の v1.1.38 から取り込み）：ボーナスゲームの抽選テーブルをユーザー指定のものに置き換え（Stage1・Stage2 共通）。
    // item は取る順（1 番目＝最初）。0＝なし、-1＝点滅して武器が変わるアイテム（ITEM_TYPE_RAND）
    const _ = 0, S1 = ITEM_TYPE_SCORE_100, K1 = ITEM_TYPE_SCORE_1000, K5 = ITEM_TYPE_SCORE_5000, K10 = ITEM_TYPE_SCORE_10000,
      UP = ITEM_TYPE_ONE_UP, BM = ITEM_TYPE_BOMB_UP, RND = ITEM_TYPE_RAND;
    // v1.1.41：重みを、グループごとの「少なくとも1つのレーンに出る確率」が A・B 13.87%／C〜G 27.75%／Z 13.87%／H・AC 34.69%／I〜X 48.56%／Y 83.25%／AA〜AE 55.50% になるよう調整（合計 8192：rand() の範囲 32768 を割り切れる数にして、余りによる偏りをなくす）
    const itemArray = [
      { name: 'A', weight: 149, item: [S1, _, _, _, _, K1, K1, K1, K1, K1, BM, UP] },
      { name: 'B', weight: 149, item: [K5, _, _, _, _, _, _, _, _, _, BM, UP] },
      { name: 'C', weight: 125, item: [S1, _, _, _, _, K1, K1, K1, K1, K1, BM, BM] },
      { name: 'D', weight: 125, item: [K5, _, _, _, _, _, _, _, _, _, BM, BM] },
      { name: 'E', weight: 125, item: [UP, _, _, _, _, _, _, _, _, _, K5, K5] },
      { name: 'F', weight: 125, item: [K10, _, _, _, _, _, _, _, _, K5, K5, UP] },
      { name: 'G', weight: 125, item: [UP, _, _, _, _, _, _, K5, K5, K5, K5, ITEM_TYPE_SHOT_NOMAL] },
      { name: 'H', weight: 403, item: [BM, _, _, _, _, _, _, _, _, _, K5, K5] },
      { name: 'I', weight: 74, item: [ITEM_TYPE_SHOT_NOMAL, _, _, _, K5, _, K5, _, K5, _, K5, UP] },
      { name: 'J', weight: 74, item: [ITEM_TYPE_SHOT_NOMAL, _, _, _, _, _, _, K1, K1, K1, K1, K1] },
      { name: 'K', weight: 74, item: [ITEM_TYPE_SHOT_PIERCE, _, _, _, _, _, _, K1, K1, K1, K1, K1] },
      { name: 'L', weight: 74, item: [ITEM_TYPE_SHOT_PLASMA, _, _, _, _, _, _, K1, K1, K1, K1, K1] },
      { name: 'M', weight: 74, item: [ITEM_TYPE_SHOT_MISSILE, _, _, _, _, _, _, K1, K1, K1, K1, K1] },
      { name: 'N', weight: 74, item: [ITEM_TYPE_SHOT_SNIPER, _, _, _, _, _, _, K1, K1, K1, K1, K1] },
      { name: 'O', weight: 74, item: [ITEM_TYPE_SHOT_LAZER, _, _, _, _, _, _, K1, K1, K1, K1, K1] },
      { name: 'P', weight: 74, item: [ITEM_TYPE_SHOT_SENTRY, _, _, _, _, _, _, _, _, _, _, BM] },
      { name: 'Q', weight: 74, item: [ITEM_TYPE_SHOT_SENTRY, _, _, _, _, _, _, K1, K1, K1, K1, K1] },
      { name: 'R', weight: 74, item: [ITEM_TYPE_SHOT_PHOENIX, _, _, _, _, _, _, K1, K1, K1, K1, K1] },
      { name: 'S', weight: 74, item: [ITEM_TYPE_SHOT_MAGNET, _, _, _, _, _, _, K1, K1, K1, K1, K1] },
      { name: 'T', weight: 74, item: [ITEM_TYPE_SHOT_GRAVITY, _, _, _, _, _, _, _, _, _, _, BM] },
      { name: 'U', weight: 74, item: [ITEM_TYPE_SHOT_GRAVITY, _, _, _, _, _, _, K1, K1, K1, K1, K1] },
      { name: 'V', weight: 74, item: [ITEM_TYPE_SHOT_CSPARK, _, _, _, _, _, _, _, _, _, _, BM] },
      { name: 'W', weight: 74, item: [ITEM_TYPE_SHOT_CSPARK, _, _, _, _, _, _, K1, K1, K1, K1, K1] },
      { name: 'X', weight: 74, item: [ITEM_TYPE_SHOT_SWORD, _, _, _, _, _, _, K1, K1, K1, K1, K1] },
      { name: 'Y', weight: 3565, item: [RND, _, _, _, _, _, _, K1, K1, K1, K1, K1] },
      { name: 'Z', weight: 298, item: [K10, _, _, _, _, _, _, _, _, K10, K10, RND] },
      { name: 'AA', weight: 354, item: [K5, _, _, _, _, _, _, K5, K5, K5, K5, K5] },
      { name: 'AB', weight: 354, item: [S1, _, _, _, _, _, _, _, _, K10, K10, K10] },
      { name: 'AC', weight: 403, item: [K10, _, _, _, _, _, _, _, _, _, _, K10] },
      { name: 'AD', weight: 354, item: [K5, _, _, _, _, _, _, _, _, K5, K5, K5] },
      { name: 'AE', weight: 354, item: [S1, _, _, _, _, _, _, _, _, _, K10, K10] }
    ];
    // v1.1.40：チュートリアルのボーナスは武器だけの専用テーブル（12 種類の武器を均等に、レーンの最初に 1 つだけ）
    if (idiv(g_lineCount, 2) === 0) {
      itemArray.length = 0;
      // v1.1.42：どのレーンにも、ゴール側に「3 − 今のボム数」個のボムを置く（チュートリアルで使った分を取り戻す）
      const bombs = Math.max(0, BOMB_INIT_TOTAL - g_bombNum);
      for (const t of WEAPON_ITEMS) { const it = [t, _, _, _, _, _, _, _, _, _, _, _]; for (let k = 0; k < bombs; k++) it[11 - k] = BM; itemArray.push({ name: 'TUT' + t, weight: 1, item: it }); }
    }
    const laneItems = [-1, -1, -1];
    let size = 0; for (let i = itemArray.length - 1; i >= 0; i--) size += itemArray[i].weight;
    for (let i = 0; i < 3; i++) {
      let itemSize = rand() % size;
      for (let j = 0; ; j++) { itemSize -= itemArray[j].weight; if (itemSize < 0) { itemSize = j; break; } } // v1.1.39：<= を < に（重みどおりに当たるように）
      if (laneItems[0] === itemSize || laneItems[1] === itemSize || laneItems[2] === itemSize) { i--; continue; }
      laneItems[i] = itemSize;
    }
    PlayerCannon.m_lastBonusLanes = laneItems.map(k => itemArray[k].name); // 確認用
    const w = this.m_startingBonusWoPos;
    for (let i = 0; i < 12; i++) {
      ItemTask.MakeItem(w.x + 320 - 160, w.y + ITEM_UNIT_DIST_Y - i * ITEM_UNIT_DIST_Y, itemArray[laneItems[0]].item[i], true);
      ItemTask.MakeItem(w.x + 320, w.y + ITEM_UNIT_DIST_Y - i * ITEM_UNIT_DIST_Y, itemArray[laneItems[1]].item[i], true);
      ItemTask.MakeItem(w.x + 320 + 160, w.y + ITEM_UNIT_DIST_Y - i * ITEM_UNIT_DIST_Y, itemArray[laneItems[2]].item[i], true);
    }
  }
}
Object.assign(PlayerCannon, { m_shotRange: [], m_shotDamage: [], m_playerStopFlag: false, BONUS_LEFT: 0, BONUS_CENTER: 1, BONUS_RIGHT: 2,
  CANNON_FORWAR: 0, CANNON_SIDE: 1, CANNON2_FORWARD: 0, CANNON3_FORWARD: 1, CANNON1_SIDE: 2, CANNON4_SIDE: 3, PLAYER_STOP: 0, PLAYER_START: 1 });

/* =========================================================
   PlayerBullet と各弾（Normal / Missile / Explosion / Phoenix / Lazer / Sniper / Sword / Zan / Sentry / Gravity / CSpark）
   ========================================================= */
// DXライブラリ Segment_Point_MinLength（線分と点の最短距離）
function Segment_Point_MinLength(a, b, p) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const x = a.x + dx * t - p.x, y = a.y + dy * t - p.y; return Math.sqrt(x * x + y * y);
}
// 当たったことのある敵リスト（原作の m_collisionList[20] の判定を再現）
function colListHit(self, enemy) {
  for (let i = 0; ; i++) {
    if (self.m_collisionList[i] === enemy) return PlayerBullet.BULLET_NOT_HIT;
    if (i === 19) { self.m_collisionList[self.m_collisionPoint] = enemy; self.m_collisionPoint++; return PlayerBullet.BULLET_HIT_NOT_FADE; }
  }
}
class PlayerBullet {
  constructor(position, angle, bulletProperty, damage) {
    PlayerBullet.m_executeBulletList.unshift(this);
    this.m_range = 0; this.m_speed = 0; this.m_position = { x: position.x, y: position.y }; this.m_velocity = { x: 0, y: 0 };
    this.m_angle = angle; this.m_property = bulletProperty; this.m_damage = damage; this.m_size = 10.0;
    SETask.PlaySE(SE_SHOT); this.m_dFlag = false; this.m_bPowerUpFlag = false; this._deleted = false;
    this.m_collisionList = new Array(20).fill(null); this.m_collisionPoint = 0;
  }
  destroy() { if (this._deleted) return; this._deleted = true; PlayerBullet.m_deletedBulletList.push(this); }
  static GetPlayerBulletList() { return PlayerBullet.m_executeBulletList; }
  static ExecAll() {
    const l = PlayerBullet.m_executeBulletList.slice();
    for (const b of l) if (!b._deleted) b.Exec();
    if (PlayerBullet.m_deletedBulletList.length) { PlayerBullet.m_executeBulletList = PlayerBullet.m_executeBulletList.filter(b => !b._deleted); PlayerBullet.m_deletedBulletList = []; }
  }
  static AllRender(res) { for (const b of PlayerBullet.m_executeBulletList) if (!b._deleted) b.Render(res); }
  static DeleteAll() { for (const b of PlayerBullet.m_executeBulletList) b._deleted = true; PlayerBullet.m_executeBulletList = []; PlayerBullet.m_deletedBulletList = []; }
  Exec() {}
  Render(res) {}
  CollisionEnemy(enemy) {
    const r = enemy.GetSize() + this.m_size, x = enemy.GetPosition().x - this.m_position.x, y = enemy.GetPosition().y - this.m_position.y;
    return r * r >= x * x + y * y ? PlayerBullet.BULLET_HIT : PlayerBullet.BULLET_NOT_HIT;
  }
  CollisionItem(item) {
    const r = item.GetSize() + this.m_size, x = item.GetPosition().x - this.m_position.x, y = item.GetPosition().y - this.m_position.y;
    return r * r >= x * x + y * y;
  }
  CollisionWall(x, y) {
    if (x + 250 < this.m_position.x && this.m_position.x < x + 390 && y < this.m_position.y && this.m_position.y < y + 70) { this.destroy(); return true; }
    return false;
  }
  DeleteIt() { this.m_dFlag = true; }
  GetPowerUpFlag() { return this.m_bPowerUpFlag; }
  GetPosition() { return { x: this.m_position.x, y: this.m_position.y }; }
  GetAngle() { return this.m_angle; }
  GetBulletProperty() { return this.m_property % 4; }
  outOfScreen() { const p = this.m_position; return p.x < -50 + g_worldPos.x || 700 + g_worldPos.x < p.x || p.y < -50 + g_worldPos.y || 700 + g_worldPos.y < p.y; }
}
PlayerBullet.m_executeBulletList = []; PlayerBullet.m_deletedBulletList = [];
Object.assign(PlayerBullet, { BULLET_NOT_HIT: 0, BULLET_HIT: 1, BULLET_HIT_NOT_FADE: 2,
  SHOT_TYPE_NOMAL: 0, SHOT_TYPE_PHOENIX: 1, SHOT_TYPE_LAZER: 2, SHOT_TYPE_SNIPER: 3, SHOT_TYPE_SWORD: 4, SHOT_TYPE_SENTRY: 5, SHOT_TYPE_GRAVITY: 6, SHOT_TYPE_CSPARK: 7, SHOT_TYPE_MISSILE: 8, SHOT_TYPE_PIERCE: 9, SHOT_TYPE_MAGNET: 10, SHOT_TYPE_PLASMA: 11, SHOT_TYPE_TOTAL: 12 });
const wx = v => I(v) - g_worldPos.x;

class PlayerBulletNormal extends PlayerBullet {
  constructor(position, angle, prop, damage) {
    super(position, angle, prop, damage);
    this.m_speed = 12; this.m_velocity.x = this.m_speed * cos(angle - M_PI / 2); this.m_velocity.y = this.m_speed * sin(angle - M_PI / 2);
    this.m_bPowerUpFlag = idiv(prop, 4) === 1;
  }
  Exec() {
    if (this.m_dFlag) { this.destroy(); return; }
    this.m_range += this.m_speed * GetTimeRate();
    if (PlayerCannon.m_shotRange[this.m_property] < this.m_range) { this.destroy(); return; }
    this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate();
    if (this.outOfScreen()) { this.destroy(); return; }
  }
  Render(res) { DrawRotaGraph2(I(this.m_position.x) - g_worldPos.x, I(this.m_position.y) - g_worldPos.y, idiv(res.GetPlayerBulletWidth(0), 2), idiv(res.GetPlayerBulletHeight(0), 2), 1.0, this.m_angle, res.GetPlayerBulletTexture(0), true, false); }
}
class PlayerBulletMissile extends PlayerBullet {
  constructor(position, angle, prop, damage) { super(position, angle, prop, damage); this.m_speed = 1; this.m_count = 0; this.m_velocity.x = this.m_speed * cos(angle - M_PI / 2); this.m_velocity.y = this.m_speed * sin(angle - M_PI / 2); }
  Exec() {
    if (this.m_dFlag) { new PlayerBulletExplosion(this.m_position, this.m_angle, this.m_property, 7); this.destroy(); return; }
    this.m_count++;
    if (this.m_count === 5) { this.m_speed += 3.0; this.m_velocity.x = this.m_speed * cos(this.m_angle - M_PI / 2); this.m_velocity.y = this.m_speed * sin(this.m_angle - M_PI / 2); this.m_count = 0; }
    this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate();
    if (this.outOfScreen()) { this.destroy(); return; }
  }
  Render(res) { const n = Resource.BULLET_MISSILE; DrawRotaGraph2(I(this.m_position.x) - g_worldPos.x, I(this.m_position.y) - g_worldPos.y, idiv(res.GetPlayerBulletWidth(n), 2), idiv(res.GetPlayerBulletHeight(n), 2), 1.0, this.m_angle, res.GetPlayerBulletTexture(n), true, false); }
}
class PlayerBulletExplosion extends PlayerBullet {
  constructor(position, angle, prop, damage) { super(position, angle, prop, damage); this.m_speed = 12; this.m_collisionFlag = true; this.m_count = 0.0; this.m_size = 70.0; this.texNum = Resource.BULLET_EXPLOSION1; }
  Exec() {
    if (this.m_dFlag) { this.destroy(); return; }
    if (I(this.m_count) % 7 === 6) { this.texNum++; if (this.texNum === Resource.BULLET_EXPLOSION4 + 1) this.texNum = Resource.BULLET_EXPLOSION4; }
    if (this.m_count >= 30.0) { this.destroy(); return; }
    this.m_count += 1.0 * GetTimeRate();
    if (I(this.m_count) % 7 === 0) { this.texNum++; if (this.texNum === Resource.BULLET_EXPLOSION4 + 1) this.texNum = Resource.BULLET_EXPLOSION4; }
  }
  CollisionEnemy(enemy) {
    if (!this.m_collisionFlag) return PlayerBullet.BULLET_NOT_HIT;
    const r = enemy.GetSize() + this.m_size, x = enemy.GetPosition().x - this.m_position.x, y = enemy.GetPosition().y - this.m_position.y;
    if (r * r >= x * x + y * y) return colListHit(this, enemy);
    return PlayerBullet.BULLET_NOT_HIT;
  }
  CollisionItem(item) { if (!this.m_collisionFlag) return false; return super.CollisionItem(item); }
  CollisionWall() { return false; }
  Render(res) { const n = this.texNum; DrawRotaGraph3(I(this.m_position.x) - g_worldPos.x, I(this.m_position.y) - g_worldPos.y, idiv(res.GetPlayerBulletWidth(n), 2), idiv(res.GetPlayerBulletHeight(n), 2), 1.0, 1.0, this.m_angle, res.GetPlayerBulletTexture(n), true); }
}
class PlayerBulletPhoenix extends PlayerBullet {
  constructor(position, angle, prop, damage) {
    super(position, angle, prop, damage);
    this.m_speed = 0.0; this.m_velocity.x = 0; this.m_velocity.y = 0;
    this.m_acceleration = { x: 0.1 * cos(angle - M_PI / 2), y: 0.1 * sin(angle - M_PI / 2) };
    this.m_grafRate = 0.02; this.m_texNum = Resource.BULLET_PHOENIX0; this.m_texCount = 0; this.m_texAlpha = 1.0;
  }
  Exec() {
    if (this.m_dFlag) { this.destroy(); return; }
    this.m_speed += 0.1; this.m_range += this.m_speed * GetTimeRate();
    const rg = PlayerCannon.m_shotRange[this.m_property];
    if (rg < this.m_range) { this.destroy(); return; } else if (rg - 100 < this.m_range) this.m_texAlpha -= 1.0 / 10.0;
    if (this.m_grafRate < 1.6) this.m_grafRate += 0.02;
    this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate();
    this.m_velocity.x += this.m_acceleration.x * GetTimeRate(); this.m_velocity.y += this.m_acceleration.y * GetTimeRate();
    this.m_size = 150.0 * this.m_grafRate;
    this.m_texCount++;
    if (this.m_texCount > 10) { this.m_texNum++; if (this.m_texNum === Resource.BULLET_PHOENIX7 + 1) this.m_texNum = Resource.BULLET_PHOENIX6; this.m_texCount = 0; }
  }
  Render(res) {
    const n = this.m_texNum;
    SetDrawBlendMode(DX_BLENDMODE_ALPHA, this.m_texAlpha * 255.0);
    DrawRotaGraph2(I(this.m_position.x) - g_worldPos.x, I(this.m_position.y) - g_worldPos.y, idiv(res.GetPlayerBulletWidth(n), 2), idiv(res.GetPlayerBulletHeight(n), 2), 1.0, this.m_angle, res.GetPlayerBulletTexture(n), true, false);
    SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
  }
  CollisionEnemy(enemy) {
    const r = enemy.GetSize() + this.m_size, x = enemy.GetPosition().x - this.m_position.x, y = enemy.GetPosition().y - this.m_position.y;
    if (r * r >= x * x + y * y) return colListHit(this, enemy);
    return PlayerBullet.BULLET_NOT_HIT;
  }
}
const LAZER_LENGTH = 640.0;
class PlayerBulletLazer extends PlayerBullet {
  constructor(position, angle, prop, damage) {
    super(position, angle, prop, damage);
    this.m_speed = 0.0; this.m_addAngle = angle - PlayerTask.GetPlayerCannonAngle(); this.m_count = 0.0; this.m_ExtRateX = 0.0; this.m_ExtRateY = 0.0;
    PlayerBulletLazer.m_shootFlag = false; this.m_texNum = Resource.BULLET_LAZER2;
  }
  Exec() {
    if (this.m_dFlag) { this.destroy(); return; }
    this.m_angle = PlayerTask.GetPlayerCannonAngle() + this.m_addAngle; this.m_position = PlayerTask.GetPlayerCannonPos();
    if (this.m_count >= 30.0 - 5.0) this.m_ExtRateX -= 0.2 * GetTimeRate();
    else {
      if (this.m_ExtRateX < 1.0) { this.m_ExtRateX += 0.3 * GetTimeRate(); this.m_ExtRateY += 0.3 * GetTimeRate(); }
      if (this.m_ExtRateX > 1.0) { this.m_ExtRateX = 1.0; this.m_ExtRateY = 1.0; }
    }
    if (I(this.m_count) % 10 === 0) { this.m_texNum++; if (this.m_texNum === Resource.BULLET_LAZER4 + 1) this.m_texNum = Resource.BULLET_LAZER1; }
    if (this.m_count >= 30.0) { PlayerBulletLazer.m_shootFlag = true; this.destroy(); return; }
    this.m_count += 1.0 * GetTimeRate();
  }
  seg() { return [{ x: this.m_position.x, y: this.m_position.y }, { x: LAZER_LENGTH * cos(this.m_angle - M_PI / 2) + this.m_position.x, y: LAZER_LENGTH * sin(this.m_angle - M_PI / 2) + this.m_position.y }]; }
  CollisionEnemy(enemy) {
    if (I(this.m_count) % 5 === 0) { for (let i = 0; i < 20; i++) { if (!this.m_collisionList[i]) break; this.m_collisionList[i] = null; } this.m_collisionPoint = 0; }
    const [a, b] = this.seg(), dis = Segment_Point_MinLength(a, b, enemy.GetPosition());
    if (dis < 20.0 + enemy.GetSize()) return colListHit(this, enemy);
    return PlayerBullet.BULLET_NOT_HIT;
  }
  CollisionItem(item) { const [a, b] = this.seg(); return Segment_Point_MinLength(a, b, item.GetPosition()) < 20.0; }
  CollisionWall(x, y) { const [a, b] = this.seg(); return Segment_Point_MinLength(a, b, { x: x + 320.0, y: y + 45.0 }) < 70.0; }
  Render(res) { const n = this.m_texNum; DrawRotaGraph3(I(this.m_position.x) - g_worldPos.x, I(this.m_position.y) - g_worldPos.y, idiv(res.GetPlayerBulletWidth(n), 2), res.GetPlayerBulletHeight(n), this.m_ExtRateX, this.m_ExtRateY, this.m_angle, res.GetPlayerBulletTexture(n), true); }
}
PlayerBulletLazer.m_shootFlag = true;
class PlayerBulletSniper extends PlayerBullet {
  constructor(position, angle, prop, damage) {
    super(position, angle, prop, damage);
    this.m_speed = 0.0; this.m_addAngle = angle - PlayerTask.GetPlayerCannonAngle(); this.m_angle = PlayerTask.GetPlayerCannonAngle() + this.m_addAngle;
    this.m_position = PlayerTask.GetPlayerCannonPos(); this.m_count = 0.0; this.m_shootFlag = true; this.m_alpha = 0.0; this.m_alphaFlag = false;
  }
  Exec() {
    if (this.m_dFlag) { this.destroy(); return; }
    if (this.m_count !== 0.0 && this.m_shootFlag) this.m_shootFlag = false;
    if (!this.m_alphaFlag) { this.m_alpha += 0.3; if (this.m_alpha >= 1.0) { this.m_alpha = 1.0; this.m_alphaFlag = true; } }
    else this.m_alpha -= 0.05;
    if (this.m_alpha < 0.0) { this.destroy(); return; }
    this.m_count += 1.0 * GetTimeRate();
  }
  seg() { return [{ x: this.m_position.x, y: this.m_position.y }, { x: LAZER_LENGTH * cos(this.m_angle - M_PI / 2) + this.m_position.x, y: LAZER_LENGTH * sin(this.m_angle - M_PI / 2) + this.m_position.y }]; }
  CollisionEnemy(enemy) { const [a, b] = this.seg(); return (Segment_Point_MinLength(a, b, enemy.GetPosition()) < 20.0 + enemy.GetSize() && this.m_shootFlag) ? PlayerBullet.BULLET_HIT_NOT_FADE : PlayerBullet.BULLET_NOT_HIT; }
  CollisionItem(item) { const [a, b] = this.seg(); return Segment_Point_MinLength(a, b, item.GetPosition()) < 20.0 + item.GetSize() && this.m_shootFlag; }
  CollisionWall(x, y) { const [a, b] = this.seg(); return Segment_Point_MinLength(a, b, { x: x + 320.0, y: y + 45.0 }) < 70.0 && this.m_shootFlag; }
  Render(res) {
    const n = Resource.BULLET_SNIPER;
    SetDrawBlendMode(DX_BLENDMODE_ALPHA, this.m_alpha * 256);
    DrawRotaGraph3(I(this.m_position.x) - g_worldPos.x, I(this.m_position.y) - g_worldPos.y, idiv(res.GetPlayerBulletWidth(n), 2), res.GetPlayerBulletHeight(n), 1.0, 1.0, this.m_angle, res.GetPlayerBulletTexture(n), true);
    SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
  }
}
const ROTATION_SPEED_MAIN = M_PI / 180.0 * 12.0, ROTATION_SPEED_SUB = M_PI / 180.0 * 11.0, LENGTH_BACK_MAIN = 25, LENGTH_BACK_SUB = 10.0, LENGTH_TIP_SUB = 10.0 + 64.0 * 1.0;
class PlayerBulletSword extends PlayerBullet {
  constructor(position, angle, prop, damage) {
    super(position, angle, prop, damage);
    if (this.m_property % 2 === 0) { this.m_addAngle = 0.0; this.m_swingAngle = M_PI / 2; this.m_angle = PlayerTask.GetPlayerCannonAngle() + this.m_addAngle + this.m_swingAngle; this.m_zanFlag = true; }
    else {
      this.m_speed = 0.0; this.m_addAngle = angle - PlayerTask.GetPlayerCannonAngle();
      this.m_swingAngle = this.m_addAngle < 0 ? -M_PI / 4 : +M_PI / 4;
      this.m_angle = PlayerTask.GetPlayerCannonAngle() + this.m_addAngle + this.m_swingAngle;
    }
  }
  Exec() {
    if (this.m_dFlag) { this.destroy(); return; }
    if (this.m_property % 2 === 0) {
      if (this.m_swingAngle !== -M_PI / 2) {
        this.m_swingAngle -= ROTATION_SPEED_MAIN;
        if (this.m_zanFlag && this.m_swingAngle < 0) { new PlayerBulletZan(this.m_position, PlayerTask.GetPlayerCannonAngle(), this.m_property, this.m_damage); this.m_zanFlag = false; }
        if (this.m_swingAngle < -M_PI / 2) { this.m_swingAngle = -M_PI / 2; this.destroy(); return; }
      }
      this.m_angle = PlayerTask.GetPlayerCannonAngle() + this.m_addAngle + this.m_swingAngle;
      this.m_position = PlayerTask.GetPlayerCannonPos();
      this.m_position = { x: LENGTH_BACK_MAIN * cos(this.m_angle - M_PI / 2) + this.m_position.x, y: LENGTH_BACK_MAIN * sin(this.m_angle - M_PI / 2) + this.m_position.y };
    } else {
      if (this.m_addAngle < 0) {
        if (this.m_swingAngle !== M_PI) { this.m_swingAngle += ROTATION_SPEED_SUB; if (this.m_swingAngle > M_PI) { this.m_swingAngle = M_PI; this.destroy(); return; } }
      } else {
        if (this.m_swingAngle !== -M_PI) { this.m_swingAngle -= ROTATION_SPEED_SUB; if (this.m_swingAngle < -M_PI) { this.m_swingAngle = -M_PI; this.destroy(); return; } }
      }
      this.m_angle = PlayerTask.GetPlayerCannonAngle() + this.m_addAngle + this.m_swingAngle;
      this.m_position = PlayerTask.GetPlayerCannonPos();
      this.m_position = { x: LENGTH_BACK_SUB * cos(this.m_angle - M_PI / 2) + this.m_position.x, y: LENGTH_BACK_SUB * sin(this.m_angle - M_PI / 2) + this.m_position.y };
    }
  }
  seg() { return [{ x: this.m_position.x, y: this.m_position.y }, { x: LENGTH_TIP_SUB * cos(this.m_angle - M_PI / 2) + this.m_position.x, y: LENGTH_TIP_SUB * sin(this.m_angle - M_PI / 2) + this.m_position.y }]; }
  CollisionEnemy(enemy) {
    if (this.m_property % 2 === 0) return PlayerBullet.BULLET_NOT_HIT;
    const [a, b] = this.seg(); if (Segment_Point_MinLength(a, b, enemy.GetPosition()) < enemy.GetSize()) return colListHit(this, enemy);
    return PlayerBullet.BULLET_NOT_HIT;
  }
  CollisionItem(item) { if (this.m_property % 2 === 0) return false; const [a, b] = this.seg(); return Segment_Point_MinLength(a, b, item.GetPosition()) < item.GetSize(); }
  CollisionWall() { return false; }
  Render(res) {
    const n = Resource.BULLET_SWORD, x = I(this.m_position.x) - g_worldPos.x, y = I(this.m_position.y) - g_worldPos.y;
    if (this.m_property % 2 === 0) DrawRotaGraph3(x, y, 0, res.GetPlayerBulletHeight(n), 1.5, 1.5, this.m_angle - M_PI / 4, res.GetPlayerBulletTexture(n), true);
    else if (this.m_addAngle > 0) DrawRotaGraph3(x, y, 0, res.GetPlayerBulletHeight(n), 1.0, 1.0, this.m_angle - M_PI / 4, res.GetPlayerBulletTexture(n), true);
    else DrawRotaGraph3(x, y, res.GetPlayerBulletWidth(n), res.GetPlayerBulletHeight(n), 1.0, 1.0, this.m_angle + M_PI / 4, res.GetPlayerBulletTexture(n), true, true);
  }
}
const ZAN_GRAF_RENGTH = 32.0, ZAN_GRAF_SIZE = 128.0 - 32.0;
class PlayerBulletZan extends PlayerBullet {
  constructor(position, angle, prop, damage) {
    super(position, angle, prop, damage);
    this.m_speed = 13.0; this.m_velocity.x = this.m_speed * cos(this.m_angle - M_PI / 2); this.m_velocity.y = this.m_speed * sin(this.m_angle - M_PI / 2);
    this.m_alpha = 1.0; this.m_collisionFlag = true;
  }
  Exec() {
    if (this.m_dFlag) { this.destroy(); return; }
    this.m_range += this.m_speed * GetTimeRate();
    const rg = PlayerCannon.m_shotRange[this.m_property];
    if (rg < this.m_range) { this.destroy(); return; } else if (rg - this.m_speed * 10.0 < this.m_range) this.m_alpha -= 0.1;
    if (rg - this.m_speed * 5 < this.m_range) this.m_collisionFlag = false;
    this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate();
    if (this.outOfScreen()) { this.destroy(); return; }
  }
  seg() { const p = this.m_position, a = this.m_angle; return [{ x: p.x + ZAN_GRAF_SIZE * cos(a), y: p.y + ZAN_GRAF_SIZE * sin(a) }, { x: p.x + ZAN_GRAF_SIZE * cos(a + M_PI), y: p.y + ZAN_GRAF_SIZE * sin(a + M_PI) }]; }
  CollisionEnemy(enemy) {
    if (!this.m_collisionFlag) return PlayerBullet.BULLET_NOT_HIT;
    const [a, b] = this.seg(); if (Segment_Point_MinLength(a, b, enemy.GetPosition()) < enemy.GetSize() + ZAN_GRAF_RENGTH) return colListHit(this, enemy);
    return PlayerBullet.BULLET_NOT_HIT;
  }
  CollisionItem(item) { const [a, b] = this.seg(); return Segment_Point_MinLength(a, b, item.GetPosition()) < item.GetSize(); }
  Render(res) {
    const n = Resource.BULLET_ZAN;
    SetDrawBlendMode(DX_BLENDMODE_ALPHA, this.m_alpha * 256);
    DrawRotaGraph3(I(this.m_position.x) - g_worldPos.x, I(this.m_position.y) - g_worldPos.y, idiv(res.GetPlayerBulletWidth(n), 2), idiv(res.GetPlayerBulletHeight(n), 2), 1.0, 1.0, this.m_angle, res.GetPlayerBulletTexture(n), true);
    SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
  }
}
class PlayerBulletSentry extends PlayerBullet {
  constructor(position, angle, prop, damage) {
    super(position, angle, prop, damage);
    this.m_speed = 3.0; this.m_velocity.x = this.m_speed * cos(this.m_angle - M_PI / 2); this.m_velocity.y = this.m_speed * sin(this.m_angle - M_PI / 2);
    this.m_addAngle = angle - PlayerTask.GetPlayerCannonAngle();
    this.m_position.x = position.x - g_worldPos.x; this.m_position.y = position.y - g_worldPos.y; this.m_size = 30.0; this.m_count = 0.0;
  }
  Exec() {
    if (this.m_dFlag) { this.destroy(); return; }
    this.m_angle = PlayerTask.GetPlayerCannonAngle() + this.m_addAngle;
    if (this.m_count > 15.0) {
      if (I(this.m_count) % 10 === 0) new PlayerBulletNormal({ x: this.m_position.x + g_worldPos.x + 40 * cos(this.m_angle - M_PI / 2), y: this.m_position.y + g_worldPos.y + 40 * sin(this.m_angle - M_PI / 2) }, this.m_angle, this.m_property, this.m_damage);
    } else { this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate(); }
    if (this.m_count >= 100.0) { this.destroy(); return; }
    this.m_count += 1.0 * GetTimeRate();
  }
  CollisionEnemy(enemy) {
    const r = enemy.GetSize() + this.m_size, x = enemy.GetPosition().x - g_worldPos.x - this.m_position.x, y = enemy.GetPosition().y - g_worldPos.y - this.m_position.y;
    if (r * r >= x * x + y * y) { new PlayerBulletExplosion({ x: this.m_position.x + g_worldPos.x, y: this.m_position.y + g_worldPos.y }, this.m_angle, this.m_property, 10); return PlayerBullet.BULLET_HIT; }
    return PlayerBullet.BULLET_NOT_HIT;
  }
  CollisionItem(item) { const r = item.GetSize() + this.m_size, x = item.GetPosition().x - g_worldPos.x - this.m_position.x, y = item.GetPosition().y - g_worldPos.y - this.m_position.y; return r * r >= x * x + y * y; }
  CollisionWall(x, y) { // v1.1.57：球（画面座標）が壁の割れ目に触れたら壊す（球は消さない）
    const px = this.m_position.x + g_worldPos.x, py = this.m_position.y + g_worldPos.y;
    return x + 250 - this.m_size < px && px < x + 390 + this.m_size && y - this.m_size < py && py < y + 70 + this.m_size;
  }
  Render(res) { const n = Resource.BULLET_SENTRY; DrawRotaGraph3(I(this.m_position.x), I(this.m_position.y), idiv(res.GetPlayerBulletWidth(n), 2), idiv(res.GetPlayerBulletHeight(n), 2), 1.0, 1.0, this.m_angle, res.GetPlayerBulletTexture(n), true); }
}
const GRAVITY_MAX_SIZE = 1.25;   // v1.1.26：メインの効果範囲（当たり判定 80×この値）と見た目を 1.25 倍（原作 1.0）
const GRAVITY_KEEP_COUNT = 20.0; // v1.1.24：メインが広がりきった後の持続を 2 倍（原作 10 フレーム）
const CSPARK_SPREAD = 0.1;       // v1.1.24：チェインスパークのサブは 1 回の発射で 2 発（左右に ±0.1 rad）。v1.1.25 でメインは 1 発に戻した
class PlayerBulletGravity extends PlayerBullet {
  constructor(position, angle, prop, damage) {
    super(position, angle, prop, damage);
    if (this.m_property % 2 === 0) { this.m_speed = 6.0; this.m_gravitySize = 0.2; this.m_size = 80.0 * this.m_gravitySize; this.m_collisionState = 0; }
    else { this.m_speed = 9.0; this.m_size = 30.0; this.m_initAngle = angle; this.m_gravitySize = 1.0; }
    this.m_velocity.x = this.m_speed * cos(this.m_angle - M_PI / 2); this.m_velocity.y = this.m_speed * sin(this.m_angle - M_PI / 2);
    this.m_addAngle = 0.0; this.m_count = 0.0;
  }
  Exec() {
    if (this.m_dFlag) { this.destroy(); return; }
    if (this.m_property % 2 === 0) {
      this.m_range += this.m_speed * GetTimeRate();
      if (PlayerCannon.m_shotRange[this.m_property] < this.m_range && this.m_collisionState === 0) this.m_collisionState = 1;
      if (this.m_collisionState === 0) { this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate(); }
      else if (this.m_collisionState === 1) { this.m_gravitySize += 0.1; this.m_size = 80.0 * this.m_gravitySize; if (this.m_gravitySize > GRAVITY_MAX_SIZE) { this.m_gravitySize = GRAVITY_MAX_SIZE; this.m_collisionState++; } }
      else if (this.m_collisionState === 2) { this.m_count += 1.0 * GetTimeRate(); if (this.m_count > GRAVITY_KEEP_COUNT) { this.destroy(); return; } }
      this.m_addAngle += M_PI / 180.0 * 5.0;
    } else {
      this.m_range += this.m_speed * GetTimeRate();
      if (PlayerCannon.m_shotRange[this.m_property] < this.m_range) { this.destroy(); return; }
      this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate();
    }
  }
  CollisionEnemy(enemy) {
    const r = enemy.GetSize() + this.m_size, x = enemy.GetPosition().x - this.m_position.x, y = enemy.GetPosition().y - this.m_position.y, d2 = x * x + y * y;
    if (r * r >= d2) {
      if (this.m_property % 2 === 0) {
        const at = atan2(this.m_position.y - enemy.GetPosition().y, this.m_position.x - enemy.GetPosition().x);
        enemy.m_gravityCount = 1; enemy.m_gravityForce = { x: cos(at) * d2 / 500.0, y: sin(at) * d2 / 500.0 };
        for (let i = 0; ; i++) {
          if (this.m_collisionList[i] === enemy) break;
          if (i === 19) { this.m_collisionList[this.m_collisionPoint] = enemy; this.m_collisionPoint++; this.m_collisionState = 1; return PlayerBullet.BULLET_HIT_NOT_FADE; }
        }
        return PlayerBullet.BULLET_NOT_HIT;
      } else {
        enemy.m_gravityCount = 30; enemy.m_gravityForce = { x: cos(this.m_angle - M_PI / 2) * 2.0, y: sin(this.m_angle - M_PI / 2) * 2.0 };
        return PlayerBullet.BULLET_HIT;
      }
    }
    return PlayerBullet.BULLET_NOT_HIT;
  }
  CollisionWall(x, y) {
    if (x + 250 < this.m_position.x && this.m_position.x < x + 390 && y < this.m_position.y && this.m_position.y < y + 70) {
      if (this.m_property % 2 === 0) this.m_collisionState++; else this.destroy();
      return true;
    }
    return false;
  }
  Render(res) {
    const x = I(this.m_position.x) - g_worldPos.x, y = I(this.m_position.y) - g_worldPos.y;
    if (this.m_property % 2 === 0) { const n = Resource.BULLET_GRAVITY_M; DrawRotaGraph3(x, y, idiv(res.GetPlayerBulletWidth(n), 2), idiv(res.GetPlayerBulletHeight(n), 2), this.m_gravitySize, this.m_gravitySize, this.m_angle + this.m_addAngle, res.GetPlayerBulletTexture(n), true); }
    else { const n = Resource.BULLET_GRAVITY_S; DrawRotaGraph3(x, y, idiv(res.GetPlayerBulletWidth(n), 2), idiv(res.GetPlayerBulletHeight(n), 2), this.m_gravitySize, this.m_gravitySize, this.m_angle, res.GetPlayerBulletTexture(n), true); }
  }
}
class PlayerBulletCSpark extends PlayerBullet {
  constructor(position, angle, prop, damage) {
    super(position, angle, prop, damage);
    this.m_speed = 15.0; this.m_velocity.x = this.m_speed * cos(this.m_angle - M_PI / 2); this.m_velocity.y = this.m_speed * sin(this.m_angle - M_PI / 2);
    this.m_collisionFlag = true; this.m_targetE = null; this.m_wasShotE = new Array(10).fill(null); this.m_count = 0;
    this.m_forwardPos = { x: 0, y: 0 }; this.m_behindPos = { x: 0, y: 0 }; this.m_enemyDis = 0;
  }
  Exec() {
    if (this.m_dFlag) { this.destroy(); return; }
    this.m_range += this.m_speed * GetTimeRate();
    if (PlayerCannon.m_shotRange[this.m_property] < this.m_range) { this.destroy(); return; }
    if (this.m_targetE) {
      if (this.m_targetE.GetEnemyDeathCont() > -1) this.m_targetE = null;
      else {
        this.m_angle = atan2(this.m_position.y - this.m_targetE.GetPosition().y, this.m_position.x - this.m_targetE.GetPosition().x) - M_PI / 2;
        this.m_velocity.x = this.m_speed * cos(this.m_angle - M_PI / 2); this.m_velocity.y = this.m_speed * sin(this.m_angle - M_PI / 2);
      }
    }
    const p1 = { x: 30 * cos(this.m_angle - M_PI / 2) + this.m_position.x, y: 30 * sin(this.m_angle - M_PI / 2) + this.m_position.y };
    this.m_forwardPos = p1; this.m_behindPos = { x: p1.x, y: p1.y };
    this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate();
    if (this.m_count >= 60) { this.destroy(); return; }
    this.m_count += 1.0 * GetTimeRate();
  }
  CollisionEnemy(enemy) {
    for (let i = 0; i < 10; i++) if (this.m_wasShotE[i] === enemy) return PlayerBullet.BULLET_NOT_HIT;
    const dis = Segment_Point_MinLength(this.m_forwardPos, this.m_behindPos, enemy.GetPosition());
    if (dis < 20 + enemy.GetSize()) {
      let tEnemy = null;
      for (let i = 0; i < 10; i++) { if (!this.m_wasShotE[i]) { this.m_wasShotE[i] = enemy; break; } else if (i === 9) return PlayerBullet.BULLET_NOT_HIT; }
      this.m_enemyDis = 200.0 * 200.0;
      for (const e of Enemy.GetEnemyList()) {
        // v1.1.23：連鎖先は「自機の弾が当たる敵」（原作は体当たりの有無 m_collisionFlagPlayer で絞り込み、体当たりしないボスに連鎖しなかった）
        if (e.GetEnemyDeathCont() > -1 || !e.m_collisionFlagBullet) continue;
        const x = e.GetPosition().x - this.m_position.x, y = e.GetPosition().y - this.m_position.y, dest = x * x + y * y;
        if (this.m_enemyDis > dest) {
          for (let i = 0; i < 10; i++) { if (this.m_wasShotE[i] === e) break; else if (i === 9) { this.m_enemyDis = dest; tEnemy = e; break; } }
        }
      }
      if (tEnemy) { const b = new this.constructor(this.m_position, this.m_angle, this.m_property, this.m_damage); b.m_targetE = tEnemy; for (let i = 0; i < 10; i++) b.m_wasShotE[i] = this.m_wasShotE[i]; }
      return PlayerBullet.BULLET_HIT;
    }
    return PlayerBullet.BULLET_NOT_HIT;
  }
  CollisionWall(x, y) { return Segment_Point_MinLength(this.m_forwardPos, this.m_behindPos, { x: x + 320.0, y: y + 45.0 }) < 70.0; }
  Render(res) { const n = Resource.BULLET_CSPARK; DrawRotaGraph3(I(this.m_position.x) - g_worldPos.x, I(this.m_position.y) - g_worldPos.y, idiv(res.GetPlayerBulletWidth(n), 2), res.GetPlayerBulletHeight(n), 1.0, 1.0, this.m_angle, res.GetPlayerBulletTexture(n), true); }
}


/* =========================================================
   v1.1.28：新しい武器（原作の没データ「ピアス」「マグネット」と、ゲージ技を元にした「プラズマ」）
   ========================================================= */
// --- ピアス：前方は溜め撃ち。溜めるほど威力と弾速が上がり、最大（PIERCE_CHARGE_MAX）で貫通弾。横はノーマル弾
const PIERCE_CHARGE_MAX = 90, PIERCE_COOL = 20, PIERCE_COLOR = 0x33e0a8; // 撃った後 PIERCE_COOL フレームは撃てない（連打対策）
function pierceRatio(t) { return Math.min(1, (t.m_pierceCharge || 0) / PIERCE_CHARGE_MAX); }
function pierceUpdate(t, cannon, held) {
  if (g_bulletType !== PlayerBullet.SHOT_TYPE_PIERCE) { t.m_pierceCharge = 0; t.m_pierceHeld = false; return; }
  if (t.m_pierceCool > 0) t.m_pierceCool -= GetTimeRate();
  if (held) { t.m_pierceCharge = Math.min(PIERCE_CHARGE_MAX, (t.m_pierceCharge || 0) + GetTimeRate()); t.m_pierceHeld = true; return; }
  const tf = g_triggerHappyFlag ? 0.5 : 1.0;
  if (!t.m_pierceHeld) {
    // v1.1.37：トリガーハッピー中は押していなくても溜めずに連射（間隔は半分）。押して溜めているときはそちらが優先
    if (g_triggerHappyFlag && !(t.m_pierceCool > 0)) { t.m_pierceCool = PIERCE_COOL * tf; pierceFire(cannon, 0); }
    return;
  }
  if (t.m_pierceCool > 0) return; // まだ撃てない間は、溜めを残して待つ
  const r = pierceRatio(t); t.m_pierceHeld = false; t.m_pierceCharge = 0; t.m_pierceCool = PIERCE_COOL * tf;
  pierceFire(cannon, r);
}
function pierceFire(cannon, r) {
  const prop = PlayerBullet.SHOT_TYPE_PIERCE * 2 + PlayerCannon.CANNON_FORWAR;
  for (const [x, y] of [[-10, -20], [10, -20]]) {
    const p = cannonOffset(cannon, x, y);
    new PlayerBulletPierce(p, cannon.GetAngle(), prop, r);
  }
}
function cannonOffset(cannon, x, y) {
  const ang = atan2(y, x), dist = sqrt(x * x + y * y), c = cannon.GetPosition(), a = cannon.GetAngle();
  return { x: c.x + cos(ang + a) * dist, y: c.y + sin(ang + a) * dist };
}
function pierceChargeRender(t, cannon) {
  if (g_bulletType !== PlayerBullet.SHOT_TYPE_PIERCE || !t.m_pierceHeld) return;
  const r = pierceRatio(t), full = r >= 1;
  SetDrawBlendMode(DX_BLENDMODE_ADD, 200);
  for (const [x, y] of [[-10, -20], [10, -20]]) {
    const p = cannonOffset(cannon, x, y), sx = p.x - g_worldPos.x, sy = p.y - g_worldPos.y;
    DrawCircle(sx, sy, 3 + 9 * r, PIERCE_COLOR, true);
    if (full && (g_frameSerial >> 2) % 2 === 0) DrawCircle(sx, sy, 6, 0xffffff, true);
  }
  SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
}
class PlayerBulletPierce extends PlayerBullet {
  constructor(position, angle, prop, ratio) {
    super(position, angle, prop, Math.round(3 + 27 * ratio * ratio)); // 威力 3〜30（溜めの2乗で上がる）
    this.m_ratio = ratio; this.m_pierce = ratio >= 1;
    this.m_speed = 8 + 12 * ratio; this.m_size = 6 + 8 * ratio;
    this.m_velocity.x = this.m_speed * cos(angle - M_PI / 2); this.m_velocity.y = this.m_speed * sin(angle - M_PI / 2);
  }
  Exec() {
    if (this.m_dFlag) { this.destroy(); return; }
    this.m_range += this.m_speed * GetTimeRate();
    if (PlayerCannon.m_shotRange[this.m_property] < this.m_range) { this.destroy(); return; }
    this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate();
    if (this.outOfScreen()) { this.destroy(); return; }
  }
  CollisionEnemy(enemy) {
    const r = enemy.GetSize() + this.m_size, x = enemy.GetPosition().x - this.m_position.x, y = enemy.GetPosition().y - this.m_position.y;
    if (r * r < x * x + y * y) return PlayerBullet.BULLET_NOT_HIT;
    return this.m_pierce ? colListHit(this, enemy) : PlayerBullet.BULLET_HIT;
  }
  Render(res) {
    const x = this.m_position.x - g_worldPos.x, y = this.m_position.y - g_worldPos.y, a = this.m_angle - M_PI / 2, L = 6 + 14 * this.m_ratio;
    SetDrawBlendMode(DX_BLENDMODE_ADD, 230);
    for (let k = -2; k <= 2; k++) DrawCircle(x + cos(a) * L * k / 2, y + sin(a) * L * k / 2, this.m_size * (k === 2 ? 0.9 : 0.7 - Math.abs(k) * 0.08), PIERCE_COLOR, true); // 進行方向に細長い光の弾
    DrawCircle(x, y, this.m_size * 0.6, this.m_pierce ? 0xffffff : 0xb8ffe8, true);
    SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
  }
}
// --- マグネット：メイン（前方）は N（赤）、サブ（横）は S（青）。当たった敵はその性質を持ち、
// 同じ性質どうしは斥力で離れ、違う性質どうしは引力で近づく。違う性質どうしが重なったら破壊（ボスは大ダメージだけ）
// v1.1.29：撃つたびにメインとサブの性質を入れ替える（1回目：メイン N・サブ S、2回目：メイン S・サブ N、…）
// v1.1.34：メインとサブの性質はそれぞれ別に入れ替える（メイン：N→S→N…、サブ：S→N→S…）。タイミングによってメインとサブが同じ性質になることもある
let g_magnetMainFlip = false, g_magnetMainFrame = -1, g_magnetSideFlip = false, g_magnetSideFrame = -1e9;
// サブの左右は共通の間隔で撃つ。同じフレームなら左右とも撃てる
function magnetSideReady(interval) {
  if (g_frameSerial < g_magnetSideFrame) g_magnetSideFrame = -1e9; // 新しいゲームでフレーム番号が戻ったとき
  return g_frameSerial === g_magnetSideFrame || g_frameSerial - g_magnetSideFrame >= interval;
}
function magnetPole(fwd) {
  if (fwd) {
    // 前方2門は同じフレームに撃つ。前に撃ってから 10 フレーム以上たっていれば次の1回として入れ替える
    if (g_magnetMainFrame !== -1 && g_frameSerial - g_magnetMainFrame >= 10) g_magnetMainFlip = !g_magnetMainFlip;
    g_magnetMainFrame = g_frameSerial;
    return MAG_N * (g_magnetMainFlip ? -1 : 1);
  }
  if (g_magnetSideFrame !== -1e9 && g_frameSerial !== g_magnetSideFrame) g_magnetSideFlip = !g_magnetSideFlip;
  g_magnetSideFrame = g_frameSerial;
  return MAG_S * (g_magnetSideFlip ? -1 : 1);
}
const MAG_N = 1, MAG_S = -1, MAG_RANGE = 350, MAG_BOSS_DAMAGE = 30, MAG_COLOR = { 1: 0xff3030, '-1': 0x3070ff };
class PlayerBulletMagnet extends PlayerBullet {
  constructor(position, angle, prop, damage, pole) {
    super(position, angle, prop, damage);
    this.m_pole = pole; this.m_speed = 11; this.m_size = 8;
    this.m_velocity.x = this.m_speed * cos(angle - M_PI / 2); this.m_velocity.y = this.m_speed * sin(angle - M_PI / 2);
  }
  Exec() {
    if (this.m_dFlag) { this.destroy(); return; }
    this.m_range += this.m_speed * GetTimeRate();
    if (PlayerCannon.m_shotRange[this.m_property] < this.m_range) { this.destroy(); return; }
    this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate();
    const sx = this.m_position.x - g_worldPos.x, sy = this.m_position.y - g_worldPos.y, m = this.m_size;
    if (sx < -m || WINDOW_WIDTH + m < sx || sy < -m || WINDOW_HEIGHT + m < sy) { this.destroy(); return; } // v1.1.34：画面から見えなくなったら消す
  }
  CollisionEnemy(enemy) {
    const f = super.CollisionEnemy(enemy);
    if (f === PlayerBullet.BULLET_HIT) enemy.m_magPole = this.m_pole;
    return f;
  }
  Render(res) {
    const x = this.m_position.x - g_worldPos.x, y = this.m_position.y - g_worldPos.y;
    SetDrawBlendMode(DX_BLENDMODE_ADD, 220); DrawCircle(x, y, 8, MAG_COLOR[this.m_pole], true); DrawCircle(x, y, 4, 0xffffff, true); SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
  }
}
// v1.1.32：マグネットのサブ（横）は磁場。横へ少し飛んで止まり、グラビティのメインのように広がって約2秒残る。
// ダメージはなく、磁場の中に入った性質のない敵にその性質を付ける。性質を持つ敵は、違う性質なら中心へ引き寄せ、
// 同じ性質なら外へ遠ざける（磁場の半径の2倍まで）。中心で重なった違う性質の敵は破壊（ボスは大ダメージ）。
const MAG_FIELD_SIZE = 100, MAG_FIELD_KEEP = 120;
class PlayerBulletMagnetField extends PlayerBullet {
  constructor(position, angle, prop, pole) {
    super(position, angle, prop, 0);
    this.m_pole = pole; this.m_speed = 6; this.m_state = 0; this.m_scale = 0.2; this.m_count = 0; this.m_size = MAG_FIELD_SIZE * this.m_scale; this.m_spin = 0;
    this.m_velocity.x = this.m_speed * cos(angle - M_PI / 2); this.m_velocity.y = this.m_speed * sin(angle - M_PI / 2);
  }
  Exec() {
    this.m_spin += 0.05;
    if (this.m_state === 0) {
      this.m_range += this.m_speed * GetTimeRate();
      this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate();
      if (PlayerCannon.m_shotRange[this.m_property] < this.m_range) this.m_state = 1;
    } else if (this.m_state === 1) {
      this.m_scale += 0.1 * GetTimeRate(); if (this.m_scale >= 1) { this.m_scale = 1; this.m_state = 2; }
    } else {
      this.m_count += GetTimeRate(); if (this.m_count > MAG_FIELD_KEEP) { this.destroy(); return; }
    }
    this.m_size = MAG_FIELD_SIZE * this.m_scale;
  }
  CollisionEnemy() { return PlayerBullet.BULLET_NOT_HIT; }
  CollisionItem() { return false; }
  CollisionWall() { return false; }
  DeleteIt() {}
  Render(res) {
    const x = this.m_position.x - g_worldPos.x, y = this.m_position.y - g_worldPos.y, c = MAG_COLOR[this.m_pole];
    const fade = this.m_state === 2 ? Math.max(0, 1 - Math.max(0, this.m_count - MAG_FIELD_KEEP + 20) / 20) : 1;
    SetDrawBlendMode(DX_BLENDMODE_ADD, 50 * fade); DrawCircle(x, y, this.m_size, c, true);
    SetDrawBlendMode(DX_BLENDMODE_ADD, 200 * fade); DrawCircle(x, y, this.m_size, c, false); DrawCircle(x, y, this.m_size * 0.55, c, false);
    for (let k = 0; k < 6; k++) { const a = this.m_spin + k * M_PI / 3, r = this.m_size * 0.8; DrawCircle(x + cos(a) * r, y + sin(a) * r, 3, c, true); }
    DrawCircle(x, y, 5, 0xffffff, true);
    SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
  }
}
function magnetFieldStep() {
  for (const f of PlayerBullet.GetPlayerBulletList()) {
    if (f._deleted || !(f instanceof PlayerBulletMagnetField) || f.m_state === 0) continue;
    for (const e of Enemy.m_executeEnemyList) {
      if (e._deleted || e.m_deathCount >= 0 || e.m_life < 0 || !e.m_collisionFlagBullet) continue;
      const dx = f.m_position.x - e.m_position.x, dy = f.m_position.y - e.m_position.y, d = Math.hypot(dx, dy) || 0.01;
      if (!e.m_magPole) { if (d < f.m_size + e.GetSize()) e.m_magPole = f.m_pole; continue; } // 性質のない敵にだけ付ける
      if (d > f.m_size * 2) continue;
      const attract = e.m_magPole !== f.m_pole;
      if (attract && d < e.GetSize() + 10) { // 中心で重なった：破壊（ボスは大ダメージだけ）
        if (isBoss(e)) e.Damage(MAG_BOSS_DAMAGE); else e.Damage(e.m_life + 1);
        e.m_magPole = 0; g_bEnemyDeath = true; continue;
      }
      if (!e.m_gravityFlag || isBoss(e) || (e._enter && e._enter.n > 0)) continue;
      const k = (0.4 + 2.6 * (1 - d / (f.m_size * 2))) * GetTimeRate() * (attract ? 1 : -1);
      e.m_position.x += dx / d * k; e.m_position.y += dy / d * k;
    }
  }
}
const isBoss = e => e instanceof Enemy9 || e instanceof Enemy12;
function magnetStep() {
  magnetFieldStep(); // v1.1.32
  const L = Enemy.m_executeEnemyList.filter(e => !e._deleted && e.m_magPole && e.m_deathCount < 0 && e.m_life >= 0);
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j]; if (!a.m_magPole || !b.m_magPole) continue;
    const dx = b.m_position.x - a.m_position.x, dy = b.m_position.y - a.m_position.y, d = Math.hypot(dx, dy) || 0.01;
    if (d > MAG_RANGE) continue;
    const attract = a.m_magPole !== b.m_magPole;
    if (attract && d < a.GetSize() + b.GetSize()) {
      // 重なった：ボス以外は破壊、ボスは大ダメージだけ。性質は消える
      for (const [e, o] of [[a, b], [b, a]]) { if (isBoss(e)) e.Damage(MAG_BOSS_DAMAGE); else e.Damage(e.m_life + 1); }
      a.m_magPole = 0; b.m_magPole = 0; g_bEnemyDeath = true; continue;
    }
    const f = (0.4 + 2.6 * (1 - d / MAG_RANGE)) * GetTimeRate() * (attract ? 1 : -1), ux = dx / d, uy = dy / d;
    const mv = e => e.m_gravityFlag && !isBoss(e) && !(e._enter && e._enter.n > 0);
    if (mv(a)) { a.m_position.x += ux * f; a.m_position.y += uy * f; }
    if (mv(b)) { b.m_position.x -= ux * f; b.m_position.y -= uy * f; }
  }
}
function magnetRender() {
  let any = false;
  for (const e of Enemy.m_executeEnemyList) {
    if (e._deleted || !e.m_magPole || e.m_deathCount >= 0) continue;
    if (!any) { SetDrawBlendMode(DX_BLENDMODE_ALPHA, 200); any = true; }
    DrawCircle(e.m_position.x - g_worldPos.x, e.m_position.y - g_worldPos.y, e.GetSize() + 6, MAG_COLOR[e.m_magPole], false);
    DrawCircle(e.m_position.x - g_worldPos.x, e.m_position.y - g_worldPos.y, e.GetSize() + 8, MAG_COLOR[e.m_magPole], false);
  }
  if (any) SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
}
// --- プラズマ：バリアゲージを使う（前方のみ、横は発射なし）。
// 半分以上：50% を使い、全方位にチェインスパーク型の弾（v1.1.29：MAX の大きな弾は廃止）。
// それ以下：2% を使い、ノーマル型の弾（連射が速い）。2% 以下では撃てない
// v1.1.30：全方位弾はバースト（押した瞬間だけ）。押し続けている間は、ゲージ半分以上でも 2% の連射弾
let g_frontPushNow = false;
const PLASMA_COLOR = 0xff4fd8, PLASMA_SPARK_NUM = 12;
function plasmaShoot(post, a, prop) {
  const M = BARRIERGAUGE_MAX, G = g_barrierGauge;
  const fresh = g_frontPushNow; g_frontPushNow = false;
  if (G >= M / 2 && fresh) { g_barrierGauge -= M * 0.5; for (let k = 0; k < PLASMA_SPARK_NUM; k++) new PlayerBulletPlasmaSpark(post, a + k * 2 * M_PI / PLASMA_SPARK_NUM, prop, 8); }
  else if (G > M * 0.02) { g_barrierGauge -= M * 0.02; new PlayerBulletPlasmaShot(post, a, prop, 5); }
}
class PlayerBulletPlasmaShot extends PlayerBulletNormal {
  constructor(position, angle, prop, damage) { super(position, angle, prop, damage); this.m_speed = 14; this.m_velocity.x = this.m_speed * cos(angle - M_PI / 2); this.m_velocity.y = this.m_speed * sin(angle - M_PI / 2); }
  Render(res) { const x = this.m_position.x - g_worldPos.x, y = this.m_position.y - g_worldPos.y; SetDrawBlendMode(DX_BLENDMODE_ADD, 220); DrawCircle(x, y, 7, PLASMA_COLOR, true); DrawCircle(x, y, 3, 0xffffff, true); SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0); }
}
class PlayerBulletPlasmaSpark extends PlayerBulletCSpark {
  Render(res) {
    const x = this.m_position.x - g_worldPos.x, y = this.m_position.y - g_worldPos.y, a = this.m_angle - M_PI / 2;
    SetDrawBlendMode(DX_BLENDMODE_ADD, 230); DrawLine(x - cos(a) * 14, y - sin(a) * 14, x + cos(a) * 14, y + sin(a) * 14, PLASMA_COLOR, 5); DrawCircle(x, y, 3, 0xffffff, true); SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
  }
}
/* =========================================================
   Enemy / EnemyBullet / EnemyBulletNormal / TestEnemy
   ========================================================= */
const DAMAGE_ANIME_INIT_COUNT = 20, DAMAGE_ANIME_MARGIN_COUNT = 10;
const TOP_LOW_SPD = 0, TOP_MID_SPD = 1, TOP_HI_SPD = 2, TOP_MAX_SPD = 3, RIGHT_LOW_SPD = 4, RIGHT_MID_SPD = 5, RIGHT_HI_SPD = 6, RIGHT_MAX_SPD = 7,
  LEFT_LOW_SPD = 8, LEFT_MID_SPD = 9, LEFT_HI_SPD = 10, LEFT_MAX_SPD = 11, BOT_LOW_SPD = 12, BOT_MID_SPD = 13, BOT_HI_SPD = 14, BOT_MAX_SPD = 15,
  SPECIAL1 = 16, SPECIAL2 = 17, BOT_RIGHT = 18, BOT_LEFT = 19, TOP_RIGHT = 20, TOP_LEFT = 21, TOP2_RIGHT = 22, TOP2_LEFT = 23, RIGHT_TOP = 24, RIGHT_BOT = 25, LEFT_TOP = 26, LEFT_BOT = 27;
const ENEMY_PROPERTY_1 = 0, ENEMY_PROPERTY_2 = 1, ENEMY_PROPERTY_3 = 2, ENEMY_PROPERTY_4 = 3, ENEMY_PROPERTY_NORMAL = 4;
let g_bEnemyDeath = false;
// v1.1.20：ボム（ガチャのボムも）は Stage1・Stage2 のボス（Enemy9・Enemy12、分裂した体も）には効かない。
// ボス以外の敵は原作どおり消し、敵の弾もすべて消す。
function bombTargets() { return Enemy.GetEnemyList().filter(e => !(e instanceof Enemy9 || e instanceof Enemy12 || e instanceof Enemy14)); } // v1.1.46：Stage3 の仮ボス（Enemy14）も対象外
function bombClear() {
  for (const e of bombTargets()) e.destroy();
  Enemy.m_executeEnemyList = Enemy.m_executeEnemyList.filter(e => !e._deleted);
  EnemyBullet.DeleteAll();
}
class Enemy {
  constructor() {
    this.m_enemyType = 0; this.m_enemyProperty = ENEMY_PROPERTY_NORMAL; this.m_deathCount = -1;
    this.m_gravityFlag = true; this.m_gravityCount = 0; this.m_gravityForce = { x: 0, y: 0 };
    this.m_collisionFlagPlayer = true; this.m_collisionFlagBullet = true; this.m_damageAnime = -1;
    this.m_position = { x: 0, y: 0 }; this.m_velocity = { x: 0, y: 0 }; this.m_speed = 0; this.m_angle = 0; this.m_life = 0; this.m_size = 0; this.m_step = 0; this.m_count = 0;
    this._deleted = false;
    Enemy.m_executeEnemyList.push(this);
  }
  destroy() { if (this._deleted) return; this._deleted = true; if (this.dtor) this.dtor(); Enemy.m_deletedEnemyList.push(this); }
  static ExecAll() {
    magnetStep(); // v1.1.28
    for (const e of Enemy.m_executeEnemyList.slice()) {
      if (e._deleted) continue;
      if (e.m_gravityFlag && e.m_gravityCount !== 0) { e.m_position.x += e.m_gravityForce.x; e.m_position.y += e.m_gravityForce.y; e.m_gravityCount--; }
      // ブラウザー版 v1.1.6：画面外からの進入中は、出現位置までまっすぐ進むだけ（倒されたら通常処理に戻して撃破演出を出す）
      if (e._enter && e._enter.n > 0 && e.m_deathCount < 0 && e.m_life >= 0) { e.m_position.x += e._enter.dx; e.m_position.y += e._enter.dy; e._enter.n--; continue; }
      e.Exec();
    }
    if (Enemy.m_deletedEnemyList.length) { Enemy.m_executeEnemyList = Enemy.m_executeEnemyList.filter(e => !e._deleted); Enemy.m_deletedEnemyList = []; }
  }
  static AllRender(res) {
    for (const e of Enemy.m_executeEnemyList) if (!e._deleted) e.Render(res);
    magnetRender(); // v1.1.28
    if (g_bEnemyDeath) { SETask.PlaySE(SE_DEATH_ENEMY); g_bEnemyDeath = false; }
  }
  static DeleteAll() { for (const e of Enemy.m_executeEnemyList.slice()) e.destroy(); Enemy.m_executeEnemyList = []; Enemy.m_deletedEnemyList = []; }
  static GetEnemyTotal() { return Enemy.m_executeEnemyList.length; }
  static GetEnemyList() { return Enemy.m_executeEnemyList; }
  Exec() {}
  Render(res) {}
  Damage(d) { this.m_damageAnime = DAMAGE_ANIME_INIT_COUNT; this.m_life -= d; }
  DeleteIt() { g_bEnemyDeath = true; this.m_deathCount = 0; }
  SetColorFilter(tex, prop) {
    switch (prop) {
      case ENEMY_PROPERTY_2: GraphFilter(tex, DX_GRAPH_FILTER_HSB, 1, 60, 0, 0); break;
      case ENEMY_PROPERTY_3: GraphFilter(tex, DX_GRAPH_FILTER_HSB, 1, 120, 0, 0); break;
      case ENEMY_PROPERTY_4: GraphFilter(tex, DX_GRAPH_FILTER_HSB, 1, 180, 0, 0); break;
      case ENEMY_PROPERTY_NORMAL: GraphFilter(tex, DX_GRAPH_FILTER_HSB, 1, 270, 0, 0); break;
    }
  }
  GetPosition() { return { x: this.m_position.x, y: this.m_position.y }; }
  GetSize() { return this.m_size; }
  GetEnemyProperty() { return this.m_enemyProperty; }
  GetEnemyDeathCont() { return this.m_deathCount; }
}
Enemy.m_executeEnemyList = []; Enemy.m_deletedEnemyList = [];

class EnemyBullet {
  constructor(position, angle, bulletProperty) {
    EnemyBullet.m_executeBulletList.push(this);
    this.m_position = { x: position.x, y: position.y }; this.m_velocity = { x: 0, y: 0 }; this.m_angle = angle; this.m_size = 10.0; this.m_damage = 10; this.m_deleteFlag = false; this.m_speed = 0; this._deleted = false;
  }
  destroy() { if (this._deleted) return; this._deleted = true; EnemyBullet.m_deletedBulletList.push(this); }
  static ExecAll() {
    for (const b of EnemyBullet.m_executeBulletList.slice()) { if (b._deleted) continue; if (b.m_deleteFlag) b.destroy(); else b.Exec(); }
    if (EnemyBullet.m_deletedBulletList.length) { EnemyBullet.m_executeBulletList = EnemyBullet.m_executeBulletList.filter(b => !b._deleted); EnemyBullet.m_deletedBulletList = []; }
  }
  static AllRender(res) { for (const b of EnemyBullet.m_executeBulletList) if (!b._deleted) b.Render(res); }
  static DeleteAll() { for (const b of EnemyBullet.m_executeBulletList) b._deleted = true; EnemyBullet.m_executeBulletList = []; EnemyBullet.m_deletedBulletList = []; }
  static GetPlayerBulletList() { return EnemyBullet.m_executeBulletList; }
  Exec() {}
  Render(res) {}
  DeleteIt() { this.m_deleteFlag = true; }
  GetPosition() { return { x: this.m_position.x, y: this.m_position.y }; }
  GetSize() { return this.m_size; }
  GetDamage() { return this.m_damage; }
}
EnemyBullet.m_executeBulletList = []; EnemyBullet.m_deletedBulletList = []; EnemyBullet.ENEMY_BULLET_NOMAL = 0;
class EnemyBulletNormal extends EnemyBullet {
  constructor(position, angle, bulletProperty) {
    super(position, angle, bulletProperty);
    this.m_size = 10; this.m_speed = bulletProperty === 1 ? 5 : 10.0;
    this.m_velocity.x = this.m_speed * cos(angle - M_PI / 2); this.m_velocity.y = this.m_speed * sin(angle - M_PI / 2); this.m_damage = 3;
  }
  Exec() {
    this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate();
    const sx = this.m_position.x - g_worldPos.x, sy = this.m_position.y - g_worldPos.y;
    if (sx < -50 || 700 < sx || sy < -50 || 700 < sy) { this.destroy(); return; }
  }
  Render(res) { DrawRotaGraph2(I(this.m_position.x) - g_worldPos.x, I(this.m_position.y) - g_worldPos.y, idiv(res.GetEnemyBulletNormalWidth(), 2), idiv(res.GetEnemyBulletNormalHeight(), 2), 1.0, this.m_angle, res.GetEnemyBulletNormalTexture(), true, false); }
}

/* =========================================================
   EnemyType.cpp 移植（Enemy1〜Enemy13）
   ========================================================= */
const ZERO_SPEED = 0.0, SLOW_SPEED = 1.0, NORMAL_SPEED = 2.0, FAST_SPEED = 4.0, FASTEST_SPEED = 5.0;
const ANGLE_BOT = 0.0, ANGLE_LEFT = 1.570796327, ANGLE_TOP = 3.141592654, ANGLE_RIGHT = 4.71238898;
const TESTENEMY_SIZE = 20.0;
// 撃破時の共通処理（各 Exec 冒頭）。true なら Exec を抜ける
function enemyDeathStep(e, particle) {
  if (e.m_deathCount >= 0) { e.m_deathCount++; if (e.m_deathCount >= 20) e.destroy(); return true; }
  else if (e.m_life < 0) {
    g_bEnemyDeath = true; MakeScoreParticle(e.m_position.x, e.m_position.y, particle == null ? ScoreParticle.ID_WEAKENEMY : particle);
    e.m_deathCount = 0; AddCombo(e.m_position.x, e.m_position.y);
  }
  if (0 <= e.m_damageAnime) e.m_damageAnime--;
  return false;
}
function enemyOut(e, m) { m = m || 0; const p = e.m_position; return p.x < -200.0 - m + g_worldPos.x || 840.0 + m + g_worldPos.x < p.x || 680.0 + m + g_worldPos.y < p.y || p.y < -200.0 - m + g_worldPos.y; }
function enemyDrawTex(e, res, n) {
  DrawRotaGraph2(I(e.m_position.x) - g_worldPos.x, I(e.m_position.y) - g_worldPos.y, idiv(res.GetEnemyHeight(n), 2), idiv(res.GetEnemyWidth(n), 2), 1.0, e.m_angle, res.GetEnemyTexture(n), true, false);
}
function enemyDrawDeath(e, res) {
  DrawRotaGraph2(I(e.m_position.x) - g_worldPos.x, I(e.m_position.y) - g_worldPos.y, idiv(res.GetEnemyDeathHeight(), 2), idiv(res.GetEnemyDeathWidth(), 2), 1.0, 0.0, res.GetEnemyDeathTexture(e.m_deathCount), true, false);
}
function damageBright(e) { if (e.m_damageAnime % DAMAGE_ANIME_MARGIN_COUNT < DAMAGE_ANIME_MARGIN_COUNT / 2 && e.m_damageAnime !== -1) SetDrawBright(255, 0, 0); }
// 標準の描画（Enemy2 型）。normalTex は ENEMY_PROPERTY_NORMAL と default で使う画像
function enemyStdRender(e, res, normalTex, e1Style) {
  if (e.m_deathCount === -1) {
    damageBright(e);
    switch (e.m_enemyProperty) {
      case ENEMY_PROPERTY_NORMAL: enemyDrawTex(e, res, normalTex); break;
      case ENEMY_PROPERTY_1: enemyDrawTex(e, res, ENEMY_LESSER); break;
      case ENEMY_PROPERTY_2: enemyDrawTex(e, res, ENEMY_MIDDLE); break;
      case ENEMY_PROPERTY_3:
        // v1.1.13：原作では Enemy1 の PROPERTY_3（Stage2 の動かない障害物）は描かれず、見えない当たり判定だけがあった。
        // 当たり判定（半径 m_size、体力が減ると小さくなる）と同じ大きさで Middle.png を描く
        if (e1Style) { const w = Math.max(res.GetEnemyWidth(ENEMY_MIDDLE), res.GetEnemyHeight(ENEMY_MIDDLE)) || 100; DrawRotaGraph2(I(e.m_position.x) - g_worldPos.x, I(e.m_position.y) - g_worldPos.y, idiv(res.GetEnemyHeight(ENEMY_MIDDLE), 2), idiv(res.GetEnemyWidth(ENEMY_MIDDLE), 2), e.m_size * 2 / w, e.m_angle, res.GetEnemyTexture(ENEMY_MIDDLE), true, false); break; }
        enemyDrawTex(e, res, normalTex); break;
      case ENEMY_PROPERTY_4: enemyDrawTex(e, res, e1Style ? ENEMY_MIDDLE : normalTex); break;
      default: enemyDrawTex(e, res, normalTex); break;
    }
    SetDrawBright(255, 255, 255);
  } else enemyDrawDeath(e, res);
}
// ブラウザー版 v1.1.6：敵は必ず画面外から進入させる。
// 出現位置が画面内（またはスプライトが見える範囲）なら、画面外の点から出現位置まで直線で進ませてから、本来の動きを始める。
// 進入方向は初速の逆向き（初速がなければ最も近い画面端）。ボス（Enemy9・Enemy12）は瞬間移動で現れるため対象外。
const ENTER_MARGIN = 56, ENTER_MIN_SPEED = 4.0;
function enemyEnterFromOutside(e) {
  if (!e || e instanceof Enemy9 || e instanceof Enemy12 || e instanceof Enemy14) return;
  const M = ENTER_MARGIN, sx = e.m_position.x - g_worldPos.x, sy = e.m_position.y - g_worldPos.y;
  if (!(sx > -M && sx < WINDOW_WIDTH + M && sy > -M && sy < WINDOW_HEIGHT + M)) return;
  const v = e.m_velocity, sp = Math.hypot(v.x, v.y);
  let edge;
  if (sp > 0 && Math.abs(v.x) >= Math.abs(v.y)) edge = v.x > 0 ? 'L' : 'R';
  else if (sp > 0) edge = v.y > 0 ? 'T' : 'B';
  else { const d = { L: sx, R: WINDOW_WIDTH - sx, T: sy, B: WINDOW_HEIGHT - sy }; edge = Object.keys(d).reduce((a, b) => d[a] <= d[b] ? a : b); }
  let tx = sx, ty = sy;
  if (edge === 'L') tx = -M; else if (edge === 'R') tx = WINDOW_WIDTH + M; else if (edge === 'T') ty = -M; else ty = WINDOW_HEIGHT + M;
  const dx = sx - tx, dy = sy - ty, dist = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(dist / Math.max(sp, ENTER_MIN_SPEED)));
  e.m_position.x = tx + g_worldPos.x; e.m_position.y = ty + g_worldPos.y;
  e._enter = { dx: dx / n, dy: dy / n, n };
}
// 方向タイプ → 速度（Enemy1 / Enemy11 共通）
function dirVelocity(e, type) {
  const v = e.m_velocity;
  switch (type) {
    case TOP_LOW_SPD: v.x = ZERO_SPEED; v.y = -SLOW_SPEED; break;
    case TOP_MID_SPD: v.x = ZERO_SPEED; v.y = -NORMAL_SPEED; break;
    case TOP_HI_SPD: v.x = ZERO_SPEED; v.y = -FAST_SPEED; break;
    case TOP_MAX_SPD: v.x = ZERO_SPEED; v.y = -FASTEST_SPEED; break;
    case RIGHT_LOW_SPD: v.y = ZERO_SPEED; v.x = SLOW_SPEED; break;
    case RIGHT_MID_SPD: v.y = ZERO_SPEED; v.x = NORMAL_SPEED; break;
    case RIGHT_HI_SPD: v.y = ZERO_SPEED; v.x = FAST_SPEED; break;
    case LEFT_LOW_SPD: v.y = ZERO_SPEED; v.x = -SLOW_SPEED; break;
    case LEFT_MID_SPD: v.y = ZERO_SPEED; v.x = -NORMAL_SPEED; break;
    case LEFT_HI_SPD: v.y = ZERO_SPEED; v.x = -FAST_SPEED; break;
    case LEFT_MAX_SPD: v.y = ZERO_SPEED; v.x = -FASTEST_SPEED; break;
    case BOT_LOW_SPD: v.x = ZERO_SPEED; v.y = SLOW_SPEED; break;
    case BOT_MID_SPD: v.x = ZERO_SPEED; v.y = NORMAL_SPEED; break;
    case BOT_HI_SPD: v.x = ZERO_SPEED; v.y = FAST_SPEED; break;
    default: v.x = ZERO_SPEED; v.y = ZERO_SPEED; e.m_angle = 0.0; return;
  }
  e.m_angle = atan2(v.y, v.x) + ANGLE_RIGHT;
}
function enemyCommonInit(e, posX, posY, life, type, prop) {
  e.m_position.x = posX; e.m_position.y = posY; e.m_enemyType = type; e.m_enemyProperty = prop; e.m_life = life; e.m_size = TESTENEMY_SIZE; e.m_step = 0; e.m_count = 0;
}

const OBSTACLE_SHOT_INTERVAL = 120;
class Enemy1 extends Enemy {
  constructor(posX, posY, life, type, prop) {
    super(); this.m_position.x = posX; this.m_position.y = posY; dirVelocity(this, type);
    this.m_speed = 0.0; this.m_enemyType = type; this.m_enemyProperty = prop; this.m_life = life; this.m_size = TESTENEMY_SIZE;
    if (this.m_enemyProperty === ENEMY_PROPERTY_2) this.m_size = 30;
    this.m_step = 0; this.m_count = 0; this.power = this.m_life;
  }
  Exec() {
    if (enemyDeathStep(this)) return;
    this.power = this.m_life / 20;
    if (this.m_enemyProperty === ENEMY_PROPERTY_3) {
      this.m_size = Math.max(TESTENEMY_SIZE * this.power * 2, 5); // v1.1.17：直径 10 より小さくしない（当たり判定も同じ）
      // v1.1.15：動かない障害物（Stage2 のジグザグ）は 2 秒ごとに真下へ撃つ（弾は下端から）
      this.m_shotCount = (this.m_shotCount || 0) + GetTimeRate();
      if (this.m_shotCount >= OBSTACLE_SHOT_INTERVAL) { this.m_shotCount -= OBSTACLE_SHOT_INTERVAL; new EnemyBulletNormal({ x: this.m_position.x, y: this.m_position.y + this.m_size }, M_PI, 0); }
    }
    if (this.m_enemyProperty === ENEMY_PROPERTY_4) { if (this.m_position.x < WINDOW_WIDTH / 2) this.m_angle += 0.05; else this.m_angle -= 0.05; }
    this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate();
    if (enemyOut(this)) { EndCombo(); this.destroy(); return; }
  }
  Render(res) { enemyStdRender(this, res, ENEMT_SQUARE, true); }
}
class Enemy2 extends Enemy {
  constructor(posX, posY, life, type, prop) {
    super(); enemyCommonInit(this, posX, posY, life, type, prop); this.m_speed = NORMAL_SPEED; this.m_angle = 0.0;
    if (this.m_enemyProperty === ENEMY_PROPERTY_2) this.m_size = 30;
  }
  Exec() {
    if (enemyDeathStep(this, 100)) return;
    const pp = PlayerTask.GetPlayerCannonPos();
    this.m_angle = atan2(pp.y - this.m_position.y, pp.x - this.m_position.x);
    this.m_velocity.x = this.m_speed * cos(this.m_angle); this.m_velocity.y = this.m_speed * sin(this.m_angle);
    this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate();
    if (this.m_deathCount >= 0) this.m_deathCount++;
    if (enemyOut(this)) { EndCombo(); this.destroy(); return; }
  }
  Render(res) { enemyStdRender(this, res, ENEMT_SQUARE); }
}
const ENEMY3_TARGET_POSY = 80;
class Enemy3 extends Enemy {
  constructor(posX, posY, life, type, prop) {
    super(); enemyCommonInit(this, posX, posY, life, type, prop);
    this.m_velocity.x = ZERO_SPEED; this.m_velocity.y = FAST_SPEED; this.m_speed = FAST_SPEED; this.m_angle = 0.0;
    if (this.m_enemyProperty === ENEMY_PROPERTY_2) this.m_size = 30;
    this.m_targetPos = { x: type + posX, y: ENEMY3_TARGET_POSY };
  }
  Exec() {
    if (enemyDeathStep(this)) return;
    if (this.m_step === 0) {
      if (this.m_position.y > WINDOW_HEIGHT / 2) {
        this.m_step = 1; this.m_position.y = WINDOW_HEIGHT / 2;
        this.m_angle = atan2(this.m_targetPos.y - this.m_position.y, this.m_targetPos.x - this.m_position.x);
        this.m_velocity.x = this.m_speed * cos(this.m_angle); this.m_velocity.y = this.m_speed * sin(this.m_angle); this.m_angle -= M_PI / 2;
      }
    } else if (this.m_step === 1) {
      if (this.m_position.y < ENEMY3_TARGET_POSY) { this.m_step = 2; this.m_angle = 0.0; this.m_position = { x: this.m_targetPos.x, y: this.m_targetPos.y }; this.m_velocity.y = FAST_SPEED; this.m_velocity.x = 0; }
    }
    this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate();
    if (enemyOut(this)) { EndCombo(); this.destroy(); return; }
  }
  Render(res) { enemyStdRender(this, res, ENEMT_SQUARE); }
}
class Enemy4 extends Enemy {
  constructor(posX, posY, life, type, prop) {
    super(); enemyCommonInit(this, posX, posY, life, type, prop);
    this.m_velocity = { x: ZERO_SPEED, y: ZERO_SPEED }; this.m_speed = 0.0; this.m_angle = 0.0; this.m_step = 1;
    if (this.m_enemyProperty === ENEMY_PROPERTY_2) this.m_size = 30;
    const T = [[TOP_LOW_SPD, ANGLE_TOP, 50], [TOP_MID_SPD, ANGLE_TOP, 30], [TOP_HI_SPD, ANGLE_TOP, 10], [BOT_LOW_SPD, ANGLE_BOT, 50], [BOT_MID_SPD, ANGLE_BOT, 30], [BOT_HI_SPD, ANGLE_BOT, 10],
      [RIGHT_LOW_SPD, ANGLE_RIGHT, 50], [RIGHT_MID_SPD, ANGLE_RIGHT, 30], [RIGHT_HI_SPD, ANGLE_RIGHT, 10], [LEFT_LOW_SPD, ANGLE_LEFT, 50], [LEFT_MID_SPD, ANGLE_LEFT, 30], [LEFT_HI_SPD, ANGLE_LEFT, 10]];
    const f = T.find(t => t[0] === type);
    if (f) { this.m_angle = f[1]; this.m_step = f[2]; }
    else if (type === SPECIAL1) { this.m_speed = 0.03; this.m_step = 10; }
    else if (type === SPECIAL2) { this.m_speed = -0.05; this.m_step = 10; }
    else { this.m_speed = 0; this.m_step = 10; }
  }
  Exec() {
    if (enemyDeathStep(this)) return;
    if (this.m_count % this.m_step === 0) { new EnemyBulletNormal(this.m_position, this.m_angle - ANGLE_TOP, 0); this.m_count = 0; }
    this.m_count++; this.m_angle += this.m_speed;
    this.m_position.x += this.m_velocity.x; this.m_position.y += this.m_velocity.y;
    if (this.m_life < 0) { this.destroy(); return; }
    if (enemyOut(this)) { EndCombo(); this.destroy(); return; }
  }
  Render(res) { enemyStdRender(this, res, ENEMT_SQUARE); }
}
class Enemy5 extends Enemy {
  constructor(posX, posY, life, type, prop) {
    super(); this.m_position.x = posX; this.m_position.y = posY; this.m_pos = { x: posX, y: posY };
    const v = this.m_velocity;
    const T = { [TOP_LOW_SPD]: [50, -SLOW_SPEED, 20, ANGLE_TOP, true], [TOP_MID_SPD]: [100, -NORMAL_SPEED, 15, ANGLE_TOP, true], [TOP_HI_SPD]: [150, -FAST_SPEED, 10, ANGLE_TOP, true],
      [RIGHT_LOW_SPD]: [SLOW_SPEED, 50, 20, ANGLE_RIGHT, false], [RIGHT_MID_SPD]: [NORMAL_SPEED, 100, 15, ANGLE_RIGHT, false], [RIGHT_HI_SPD]: [FAST_SPEED, 150, 10, ANGLE_RIGHT, false],
      [LEFT_LOW_SPD]: [-SLOW_SPEED, 50, 20, ANGLE_LEFT, false], [LEFT_MID_SPD]: [-NORMAL_SPEED, 100, 15, ANGLE_LEFT, false], [LEFT_HI_SPD]: [-FAST_SPEED, 150, 10, ANGLE_LEFT, false],
      [BOT_LOW_SPD]: [50, SLOW_SPEED, 20, ANGLE_BOT, true], [BOT_MID_SPD]: [50, NORMAL_SPEED, 15, ANGLE_BOT, true], [BOT_HI_SPD]: [50, FAST_SPEED, 10, ANGLE_BOT, true] };
    const t = T[type];
    if (t) { v.x = t[0]; v.y = t[1]; this.m_interval = t[2]; this.m_angle = t[3]; this.m_vrtclFlag = t[4]; }
    else { v.x = ZERO_SPEED; v.y = ZERO_SPEED; this.m_interval = 0; this.m_vrtclFlag = false; }
    // 原作どおり：m_enemyType / m_enemyProperty は設定しない（基底の初期値のまま）
    this.m_speed = 0.0; this.m_life = life; this.m_size = TESTENEMY_SIZE; this.m_step = 0; this.m_count = 0;
    if (this.m_enemyProperty === ENEMY_PROPERTY_2) this.m_size = 30;
  }
  Exec() {
    if (enemyDeathStep(this)) return;
    if (this.m_vrtclFlag) { this.m_position.x = (sin(this.m_count / this.m_interval) * this.m_velocity.x) + this.m_pos.x; this.m_position.y += this.m_velocity.y * GetTimeRate(); }
    else { this.m_position.y = (sin(this.m_count / this.m_interval) * this.m_velocity.y) + this.m_pos.y; this.m_position.x += this.m_velocity.x * GetTimeRate(); }
    this.m_count++;
    this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate();
    if (enemyOut(this)) { this.destroy(); return; }
  }
  Render(res) { enemyStdRender(this, res, ENEMY_LESSER); }
}
class Enemy6 extends Enemy {
  constructor(posX, posY, life, type, prop) {
    super(); this.m_position.x = posX; this.m_position.y = posY; this.m_pos = { x: posX, y: posY }; this.m_radius = 0;
    const v = this.m_velocity;
    switch (type) {
      case TOP_LOW_SPD: case RIGHT_LOW_SPD: this.m_angle = ANGLE_TOP; v.x = 100; v.y = 100; this.m_interval = 30; break;
      case TOP_MID_SPD: case RIGHT_MID_SPD: v.x = 175; v.y = 175; this.m_interval = 45; this.m_angle = ANGLE_TOP; break;
      case TOP_HI_SPD: case RIGHT_HI_SPD: v.x = 250; v.y = 250; this.m_interval = 60; this.m_angle = ANGLE_TOP; break;
      case BOT_LOW_SPD: case LEFT_LOW_SPD: v.x = 100; v.y = 100; this.m_interval = -30; this.m_angle = ANGLE_BOT; break;
      case BOT_MID_SPD: case LEFT_MID_SPD: v.x = 175; v.y = 175; this.m_interval = -45; this.m_angle = ANGLE_BOT; break;
      case BOT_HI_SPD: case LEFT_HI_SPD: v.x = 250; v.y = 250; this.m_angle = ANGLE_BOT; this.m_interval = -60; break;
      case SPECIAL1: case SPECIAL2: v.x = 0; v.y = 0; this.m_interval = 0.0; this.m_radius = 0.008; this.m_angle = ANGLE_TOP; break;
      default: v.x = 0; v.y = 0; this.m_interval = 1; this.m_angle = 0.0; break;
    }
    this.m_speed = 0.0; this.m_enemyType = type; this.m_enemyProperty = prop; this.m_life = life; this.m_size = TESTENEMY_SIZE; this.m_step = 0; this.m_count = 0;
    this.m_interval = 0; // 原作どおり（直前の設定を上書きする）
    if (this.m_enemyProperty === ENEMY_PROPERTY_2) this.m_size = 30;
  }
  Exec() {
    if (enemyDeathStep(this)) return;
    switch (this.m_enemyType) {
      case SPECIAL1:
        this.m_position.x += (-cos(this.m_interval)) * 5; this.m_position.y += (-sin(this.m_interval)) * 5; this.m_interval += this.m_radius;
        this.m_angle = atan2(-sin(this.m_interval), -cos(this.m_interval)) + ANGLE_RIGHT; break;
      case SPECIAL2:
        this.m_position.x += (cos(this.m_interval)) * 5; this.m_position.y += (-sin(this.m_interval)) * 5;
        this.m_angle = atan2(-sin(this.m_interval), cos(this.m_interval)) + ANGLE_RIGHT; this.m_interval += this.m_radius; break;
      default:
        this.m_position.x = (cos(this.m_count / this.m_interval) * this.m_velocity.x) + this.m_pos.x;
        this.m_position.y = (sin(this.m_count / this.m_interval) * this.m_velocity.y) + this.m_pos.y;
        this.m_count++; break;
    }
    if (this.m_velocity.x > 2) this.m_velocity.x = 2; if (this.m_velocity.y > 2) this.m_velocity.y = 2;
    if (enemyOut(this, 200)) { EndCombo(); this.destroy(); return; }
  }
  Render(res) { enemyStdRender(this, res, ENEMT_SQUARE); }
}
class Enemy7 extends Enemy {
  constructor(posX, posY, life, type, prop) {
    super(); this.m_position.x = posX; this.m_position.y = posY; this.m_pos = { x: posX, y: posY };
    const v = this.m_velocity; v.x = 2.0; v.y = 2.0; this.m_interval = 30; this.m_sideFlag = false;
    const T = { [TOP_LOW_SPD]: [ZERO_SPEED, -SLOW_SPEED, 30, 3, true, false, ANGLE_TOP], [TOP_MID_SPD]: [ZERO_SPEED, -NORMAL_SPEED, 20, 7, true, false, ANGLE_TOP], [TOP_HI_SPD]: [ZERO_SPEED, -FAST_SPEED, 10, 15, true, false, ANGLE_TOP],
      [RIGHT_LOW_SPD]: [SLOW_SPEED, ZERO_SPEED, 30, 3, true, true, ANGLE_RIGHT], [RIGHT_MID_SPD]: [NORMAL_SPEED, ZERO_SPEED, 20, 7, true, true, ANGLE_RIGHT], [RIGHT_HI_SPD]: [FAST_SPEED, ZERO_SPEED, 10, 15, true, true, ANGLE_RIGHT],
      [LEFT_LOW_SPD]: [-SLOW_SPEED, ZERO_SPEED, 30, 3, false, true, ANGLE_LEFT], [LEFT_MID_SPD]: [-NORMAL_SPEED, ZERO_SPEED, 20, 7, false, true, ANGLE_LEFT], [LEFT_HI_SPD]: [-FAST_SPEED, ZERO_SPEED, 10, 15, false, true, ANGLE_LEFT],
      [BOT_LOW_SPD]: [ZERO_SPEED, SLOW_SPEED, 30, 3, false, false, ANGLE_BOT], [BOT_MID_SPD]: [ZERO_SPEED, NORMAL_SPEED, 20, 7, false, false, ANGLE_BOT], [BOT_HI_SPD]: [ZERO_SPEED, FAST_SPEED, 10, 15, false, false, ANGLE_BOT],
      [SPECIAL1]: [ZERO_SPEED, -NORMAL_SPEED, 0, 0.01, false, false, ANGLE_TOP], [SPECIAL2]: [ZERO_SPEED, -NORMAL_SPEED, 0, 0.01, false, false, ANGLE_TOP] };
    const t = T[type] || [ZERO_SPEED, ZERO_SPEED, 10, 0, false, false, 0.0];
    v.x = t[0]; v.y = t[1]; this.m_interval = t[2]; this.m_radius = t[3]; this.m_rotateRight = t[4]; this.m_sideFlag = t[5]; this.m_angle = t[6];
    this.m_speed = 0.0; this.m_enemyType = type; this.m_enemyProperty = prop; this.m_life = life; this.m_size = TESTENEMY_SIZE; this.m_step = 1; this.m_count = 0;
    if (this.m_enemyProperty === ENEMY_PROPERTY_2) this.m_size = 30;
  }
  Exec() {
    if (enemyDeathStep(this)) return;
    switch (this.m_step) {
      case 1:
        if (this.m_sideFlag) this.m_position.x += this.m_velocity.x * GetTimeRate(); else this.m_position.y += this.m_velocity.y * GetTimeRate();
        if (this.m_count > 150) { this.m_step = 2; this.m_count = 0; this.m_pos = { x: this.m_position.x, y: this.m_position.y }; }
        this.m_count++; this.m_angle = atan2(this.m_velocity.y, this.m_velocity.x) + ANGLE_RIGHT; break;
      case 2:
        switch (this.m_enemyType) {
          case SPECIAL1:
            this.m_position.x += (-sin(this.m_interval)) * 2; this.m_position.y += (-cos(this.m_interval)) * 2; this.m_interval += this.m_radius; this.m_count++;
            this.m_angle = atan2(-cos(this.m_interval), -sin(this.m_interval)) + ANGLE_RIGHT; break;
          case SPECIAL2:
            this.m_position.x += (sin(this.m_interval)) * 2; this.m_position.y += (-cos(this.m_interval)) * 2; this.m_interval += this.m_radius; this.m_count++;
            this.m_angle = atan2(-cos(this.m_interval), sin(this.m_interval)) + ANGLE_RIGHT; break;
          default:
            this.m_position.x += (-sin(this.m_count / this.m_interval)) * this.m_radius; this.m_position.y += (cos(this.m_count / this.m_interval)) * this.m_radius; this.m_count++; break;
        }
        if (this.m_count > 300) { this.m_step = 3; this.m_velocity.y *= -1; }
        break;
      case 3:
        if (this.m_sideFlag) this.m_position.x += this.m_velocity.x; else this.m_position.y += this.m_velocity.y;
        break;
    }
    if (this.m_velocity.x > 2) this.m_velocity.x = 2; if (this.m_velocity.y > 2) this.m_velocity.y = 2;
    if (enemyOut(this, 200)) { EndCombo(); this.destroy(); return; }
  }
  Render(res) { enemyStdRender(this, res, ENEMT_SQUARE); if (this.m_enemyProperty === ENEMY_PROPERTY_2) this.m_size = 30; }
}
class Enemy8 extends Enemy {
  constructor(posX, posY, life, type, prop) {
    super(); this.m_position.x = posX; this.m_position.y = posY; const v = this.m_velocity;
    switch (type) {
      case TOP_RIGHT: case TOP_LEFT: v.x = ZERO_SPEED; v.y = -NORMAL_SPEED; this.m_angle = ANGLE_TOP; break;
      case TOP2_LEFT: case TOP2_RIGHT: v.x = ZERO_SPEED; v.y = -FAST_SPEED; this.m_angle = ANGLE_TOP; break;
      case RIGHT_TOP: case RIGHT_BOT: v.y = ZERO_SPEED; v.x = NORMAL_SPEED; this.m_angle = ANGLE_RIGHT; break;
      case LEFT_TOP: case LEFT_BOT: v.y = ZERO_SPEED; v.x = -NORMAL_SPEED; this.m_angle = ANGLE_LEFT; break;
      case BOT_RIGHT: case BOT_LEFT: v.x = ZERO_SPEED; v.y = NORMAL_SPEED; this.m_angle = ANGLE_BOT; break;
      case SPECIAL1: case SPECIAL2: v.x = ZERO_SPEED; v.y = -FASTEST_SPEED; this.m_angle = ANGLE_TOP; break;
      default: v.x = ZERO_SPEED; v.y = ZERO_SPEED; this.m_angle = 0.0; break;
    }
    this.m_speed = 0.0; this.m_enemyType = type; this.m_enemyProperty = prop; this.m_life = life; this.m_size = TESTENEMY_SIZE; this.m_step = 1; this.m_count = 0;
    if (type === SPECIAL1 || type === SPECIAL2) this.m_count = -145;
  }
  Exec() {
    if (enemyDeathStep(this)) return;
    const v = this.m_velocity;
    switch (this.m_step) {
      case 1:
        this.m_position.x += v.x * GetTimeRate(); this.m_position.y += v.y * GetTimeRate(); this.m_count++;
        if (this.m_count > 80) {
          this.m_step = 2; this.m_count = 0;
          switch (this.m_enemyType) {
            case RIGHT_TOP: case LEFT_TOP: v.x = ZERO_SPEED; v.y = -NORMAL_SPEED; this.m_angle = ANGLE_TOP; break;
            case TOP_RIGHT: case TOP2_RIGHT: case BOT_RIGHT: v.y = ZERO_SPEED; v.x = NORMAL_SPEED; this.m_angle = ANGLE_RIGHT; break;
            case TOP_LEFT: case TOP2_LEFT: case BOT_LEFT: v.y = ZERO_SPEED; v.x = -NORMAL_SPEED; this.m_angle = ANGLE_LEFT; break;
            case RIGHT_BOT: case LEFT_BOT: v.x = ZERO_SPEED; v.y = NORMAL_SPEED; this.m_angle = ANGLE_BOT; break;
            case SPECIAL1: v.y = ZERO_SPEED; v.x = -FASTEST_SPEED; this.m_angle = ANGLE_LEFT; break;
            case SPECIAL2: v.y = ZERO_SPEED; v.x = FASTEST_SPEED; this.m_angle = ANGLE_RIGHT; break;
            default: v.x = ZERO_SPEED; v.y = ZERO_SPEED; break;
          }
        }
        break;
      case 2: this.m_position.x += v.x * GetTimeRate(); this.m_position.y += v.y * GetTimeRate(); break;
    }
    if (enemyOut(this)) { EndCombo(); this.destroy(); return; }
  }
  Render(res) { enemyStdRender(this, res, ENEMT_SQUARE); }
}
const BOSS_HALF = 64;
function bossWarp(e) {
  e.m_position.x = g_worldPos.x + BOSS_HALF + GetRand(WINDOW_WIDTH - BOSS_HALF * 2);
  e.m_position.y = g_worldPos.y + BOSS_HALF + GetRand(WINDOW_HEIGHT - BOSS_HALF * 2);
}
class Enemy9 extends Enemy {
  constructor(posX, posY, life, type, prop) {
    super(); this.m_position.x = posX; this.m_position.y = posY; const v = this.m_velocity;
    switch (type) {
      case TOP_RIGHT: case TOP_LEFT: v.x = ZERO_SPEED; v.y = -NORMAL_SPEED; break;
      case RIGHT_TOP: case RIGHT_BOT: v.y = ZERO_SPEED; v.x = NORMAL_SPEED; break;
      case LEFT_TOP: case LEFT_BOT: v.y = ZERO_SPEED; v.x = -NORMAL_SPEED; break;
      case BOT_RIGHT: case BOT_LEFT: v.x = ZERO_SPEED; v.y = NORMAL_SPEED; break;
      default: v.x = ZERO_SPEED; v.y = ZERO_SPEED; break;
    }
    this.m_speed = 0.0; this.m_angle = 0.0; this.m_enemyType = type; this.m_enemyProperty = prop; this.m_life = life; this.m_size = 40; this.m_step = 1; this.m_count = 0;
    this.m_collisionFlagPlayer = false;
    this.m_animecountA = []; this.m_animecountB = [];
    for (let i = 0; i < 13; i++) this.m_animecountA[i] = i;
    for (let i = 13; i < 20; i++) this.m_animecountA[i] = 12 + ((i - 1) % 4);
    for (let i = 20; i < 37; i++) this.m_animecountA[i] = 15;
    for (let i = 0; i < 22; i++) this.m_animecountB[i] = i < 11 ? i : 21 - i;
  }
  Exec() {
    if (enemyDeathStep(this)) return;
    const pp = PlayerTask.GetPlayerCannonPos();
    this.m_angle = atan2(this.m_position.x - (pp.x - 32), (pp.y - 16) - this.m_position.y);
    switch (this.m_step) {
      // ブラウザー版 v1.1.6：瞬間移動先は画面全域から選ぶ（ボス全体が画面内に収まる範囲）。原作は x を g_worldPos.x なしで決め、範囲も左／右／下寄り／上寄りに分けていた
      case 1: bossWarp(this); this.m_step = 2; break;
      case 2: this.m_count++; if (idiv(this.m_count, 5) > 21) { this.m_count = 0; this.m_step++; } break;
      case 3: bossWarp(this); this.m_step = 4; break;
      case 4: this.m_count++; if (idiv(this.m_count, 5) > 21) { this.m_count = 0; this.m_step++; } break;
      case 5: bossWarp(this); this.m_step = 6; break;
      case 6: this.m_count++; if (idiv(this.m_count, 5) > 21) { this.m_count = 0; this.m_step++; } break;
      case 7: bossWarp(this); this.m_step = 8; break;
      case 8: this.m_count++; if (idiv(this.m_count, 5) > 37) { new EnemyBulletNormal(this.m_position, this.m_angle - ANGLE_TOP, 0); this.m_count = 0; this.m_step = 1; } break;
    }
  }
  Render(res) {
    if (this.m_deathCount === -1) {
      damageBright(this);
      const fr = this.m_step === 8 ? this.m_animecountA[idiv(this.m_count, 5)] : this.m_animecountB[idiv(this.m_count, 5)];
      DrawRotaGraph2(I(this.m_position.x) - g_worldPos.x, I(this.m_position.y) - g_worldPos.y, 64, 64, 1.0, this.m_angle, res.GetBossTexture(fr), true, false);
      SetDrawBright(255, 255, 255);
    } else enemyDrawDeath(this, res);
  }
}
class Enemy10 extends Enemy {
  constructor(posX, posY, life, type, prop) {
    super(); enemyCommonInit(this, posX, posY, life, type, prop);
    this.m_velocity = { x: ZERO_SPEED, y: NORMAL_SPEED }; this.m_speed = 0.0; this.m_angle = 0.0;
    switch (type) { case -1: this.m_velocity.y = ZERO_SPEED; break; case TOP_LOW_SPD: this.m_velocity.y = SLOW_SPEED; break; case TOP_MID_SPD: this.m_velocity.y = NORMAL_SPEED; break; case TOP_HI_SPD: this.m_velocity.y = FAST_SPEED; break; case TOP_MAX_SPD: this.m_velocity.y = FASTEST_SPEED; break; }
    if (this.m_enemyProperty === ENEMY_PROPERTY_2) this.m_size = 30;
  }
  Exec() {
    if (g_tutorialState === Resource.TUTORIAL_HELP9_2) { if (g_tutorialBarrier < 3 * Resource.BARRIER_FRAME && this.m_life < 0) this.m_life = 1; }
    if (this.m_deathCount >= 0) { this.m_deathCount++; if (this.m_deathCount >= 20) this.destroy(); return; }
    else if (this.m_life < 0) {
      g_bEnemyDeath = true; MakeScoreParticle(this.m_position.x, this.m_position.y, ScoreParticle.ID_WEAKENEMY); this.m_deathCount = 0; AddCombo(this.m_position.x, this.m_position.y);
      if (g_tutorialState === Resource.TUTORIAL_HELP9_2) g_tutorialBarrier = 0;
    }
    if (0 <= this.m_damageAnime) this.m_damageAnime--;
    if (this.m_step === 0) {
      this.m_count++; this.m_angle = atan2(this.m_velocity.y, this.m_velocity.x) + ANGLE_RIGHT;
      if (this.m_count > 60 * 3) { this.m_step = 1; this.m_velocity.y = ZERO_SPEED; this.m_angle = ANGLE_BOT; }
    } else if (this.m_step === 1) {
      if (this.m_count % 100 === 0) { this.m_angle = atan2(this.m_velocity.y, this.m_velocity.x) + ANGLE_BOT; new EnemyBulletNormal(this.m_position, ANGLE_TOP, 1); this.m_count = 0; }
      this.m_count++;
    }
    this.m_position.x += this.m_velocity.x; this.m_position.y += this.m_velocity.y;
    if (enemyOut(this)) { EndCombo(); this.destroy(); return; }
  }
  Render(res) { enemyStdRender(this, res, ENEMT_SQUARE); }
}
class Enemy11 extends Enemy {
  constructor(posX, posY, life, type, prop) {
    super(); this.m_position.x = posX; this.m_position.y = posY; dirVelocity(this, type);
    this.m_speed = 0.0; this.m_enemyType = type; this.m_enemyProperty = prop; this.m_life = life; this.m_size = TESTENEMY_SIZE; this.m_step = 0; this.m_count = 0;
    if (this.m_enemyProperty === ENEMY_PROPERTY_2) this.m_size = 30;
  }
  Exec() {
    if (enemyDeathStep(this)) return;
    const pp = PlayerTask.GetPlayerCannonPos();
    if (this.m_position.y < pp.y && this.m_step === 0) { this.m_step++; this.m_speed = 5; }
    if (this.m_step > 0) { this.m_angle = atan2(pp.y - this.m_position.y, pp.x - this.m_position.x); this.m_velocity.x = this.m_speed * cos(this.m_angle); this.m_velocity.y = this.m_speed * sin(this.m_angle); }
    this.m_position.x += this.m_velocity.x * GetTimeRate(); this.m_position.y += this.m_velocity.y * GetTimeRate();
    if (this.m_step > 0) this.m_position.y = PlayerTask.GetPlayerCannonPos().y;
    this.m_angle = atan2(this.m_velocity.y, this.m_velocity.x) + ANGLE_RIGHT;
    if (enemyOut(this)) { EndCombo(); this.destroy(); return; }
  }
  Render(res) { enemyStdRender(this, res, ENEMT_SQUARE); }
}
// v1.1.15：ボス2は 1 体で登場し、体力が最初の半分以下で 2 体、さらにその半分以下で各 2 体（計 4 体）に分裂する。
// 分裂した各体は別々の体力（原作は 2 体で体力を共有）。大きさは各体の体力に比例（原作どおり）。
// 弾は自機の移動を見越して撃つ（偏差射撃）。
const ENEMY12_SPLIT_MAX = 2, ENEMY12_MAX_SPEED = 16, ENEMY12_MIN_SIZE = 15, ENEMY12_MIN_DRAW = 30 / 128;
function enemy12Lead(from, speed) {
  const pp = PlayerTask.GetPlayerCannonPos(), pv = Enemy12.m_playerVel;
  const dx = pp.x - from.x, dy = pp.y - from.y;
  const a = pv.x * pv.x + pv.y * pv.y - speed * speed, b = 2 * (dx * pv.x + dy * pv.y), c = dx * dx + dy * dy;
  let t = 0;
  if (Math.abs(a) < 1e-6) t = b < 0 ? -c / b : 0;
  else { const disc = b * b - 4 * a * c; if (disc >= 0) { const r = Math.sqrt(disc), t1 = (-b - r) / (2 * a), t2 = (-b + r) / (2 * a); t = Math.min(t1, t2) > 0 ? Math.min(t1, t2) : Math.max(t1, t2, 0); } }
  return { x: pp.x + pv.x * t, y: pp.y + pv.y * t };
}
class Enemy12 extends Enemy {
  constructor(posX, posY, life, type, prop, gen = 0, baseLife = life) {
    super(); this.m_position.x = posX; this.m_position.y = posY; this.m_velocity = { x: 0, y: 0 }; this.m_speed = 0.0; this.m_angle = 0.0;
    this.m_enemyType = type; this.m_life = life; this.m_size = 50; this.m_step = 0; this.m_count = 0; this.power = this.m_life; this.m_enemyProperty = prop;
    this.m_gen = gen; this.m_baseLife = baseLife;
    if (type === SPECIAL1) { this.m_velocity.x = GetRand(9) + 1; this.m_velocity.y = 10 - this.m_velocity.x; }
    if (type === SPECIAL2) { this.m_velocity.x = -(GetRand(9) + 1); this.m_velocity.y = -(10 - this.m_velocity.x); }
    this.m_collisionFlagPlayer = false;
  }
  Exec() {
    if (enemyDeathStep(this)) return;
    // 自機の速度（偏差射撃用。フレームごとに 1 回だけ更新）
    if (Enemy12.m_velFrame !== g_frameSerial) {
      const pp = PlayerTask.GetPlayerCannonPos(), lp = Enemy12.m_lastPlayer;
      Enemy12.m_playerVel = lp ? { x: (pp.x - lp.x) / Math.max(GetTimeRate(), 0.01), y: (pp.y - lp.y) / Math.max(GetTimeRate(), 0.01) } : { x: 0, y: 0 };
      Enemy12.m_lastPlayer = { x: pp.x, y: pp.y }; Enemy12.m_velFrame = g_frameSerial;
    }
    // 分裂
    if (this.m_gen < ENEMY12_SPLIT_MAX && this.m_life > 0 && this.m_life <= this.m_baseLife / Math.pow(2, this.m_gen + 1)) {
      this.m_gen++;
      const c = new Enemy12(this.m_position.x, this.m_position.y, this.m_life, this.m_enemyType, this.m_enemyProperty, this.m_gen, this.m_baseLife);
      const a = GetRand(359) * M_PI / 180, sp = 6;
      this.m_velocity.x = sp * cos(a); this.m_velocity.y = sp * sin(a); c.m_velocity.x = -this.m_velocity.x; c.m_velocity.y = -this.m_velocity.y;
      this.m_step = 0; this.m_count = 0; c.m_step = 0; c.m_count = 0; c.m_angle = this.m_angle + M_PI / 2;
    }
    const v = this.m_velocity, k = () => (10 - this.m_life / 40);
    switch (this.m_step) {
      case 0: if (this.m_count > 60 * 5) { this.m_step = 1; this.m_count = 0; } this.m_count++; break;
      case 1: case 2:
        if (v.x > 0) v.x -= 0.1; if (v.y > 0) v.y -= 0.1; if (v.x < 0) v.x += 0.1; if (v.y < 0) v.y += 0.1;
        if (v.x === 0) v.x = 0; else if (-0.1 < v.x || v.x < 0.1) { v.x = 0; this.m_step++; }
        if (v.y === 0) v.y = 0; else if (-0.1 < v.y || v.y < 0.1) { v.y = 0; this.m_step++; }
        break;
      case 3:
        if (this.m_count > 100) {
          const pp = enemy12Lead(this.m_position, 10.0);
          new EnemyBulletNormal(this.m_position, atan2(pp.y - this.m_position.y, pp.x - this.m_position.x) - ANGLE_RIGHT, 0);
          this.m_count = 0; v.x = 0.1; v.y = 0.1; this.m_step = 4;
        }
        this.m_count++; break;
      case 4:
        v.x += 0.1; v.y += 0.1;
        if (this.m_count > 20) {
          v.x = GetRand(10) - 5; v.y = GetRand(10) - 5;
          if (v.x >= 0) v.x += k(); else v.x -= k();
          if (v.y >= 0) v.y += k(); else v.y -= k();
          this.m_count = 0; this.m_step = 0;
        }
        this.m_count++; break;
      default: this.m_step = 0; break;
    }
    if (this.m_position.x - g_worldPos.x < 0) v.x = (GetRand(9) + 1) + k();
    if (this.m_position.x - g_worldPos.x > 640) v.x = -(GetRand(9) + 1 + k());
    if (this.m_position.y - g_worldPos.y < 0) v.y = (GetRand(9) + 1 + k());
    if (this.m_position.y - g_worldPos.y > 480) v.y = -(GetRand(9) + 1 + k());
    { const sp = Math.hypot(v.x, v.y); if (sp > ENEMY12_MAX_SPEED) { v.x *= ENEMY12_MAX_SPEED / sp; v.y *= ENEMY12_MAX_SPEED / sp; } } // v1.1.16：速さの上限
    this.m_position.x += v.x * GetTimeRate(); this.m_position.y += v.y * GetTimeRate();
    this.power = this.m_life / 120; this.m_angle += 0.05;
    DrawCircle(this.m_position.x - g_worldPos.x, this.m_position.y - g_worldPos.y, this.m_size, 0x00ffff, false);
    this.m_size = Math.max(50 * this.power, ENEMY12_MIN_SIZE); // v1.1.17：当たり判定は半径 15 まで（画像は Render で約30pxまで）
  }
  Render(res) {
    if (this.m_deathCount === -1) {
      damageBright(this);
      DrawRotaGraph2(I(this.m_position.x) - g_worldPos.x, I(this.m_position.y) - g_worldPos.y, 64, 64, Math.max(0.2 + this.power, ENEMY12_MIN_DRAW), this.m_angle, res.GetEnemyTexture(BOSS2), true, false);
      SetDrawBright(255, 255, 255);
    } else enemyDrawDeath(this, res);
  }
}
Enemy12.m_playerVel = { x: 0, y: 0 }; Enemy12.m_lastPlayer = null; Enemy12.m_velFrame = -1;
function enemy13Radius(e) {
  switch (e.m_enemyType) {
    case RIGHT_LOW_SPD: e.m_radius = 0; e.m_interval = -0.02; break;
    case BOT_LOW_SPD: e.m_radius = M_PI * 1 / 2; e.m_interval = 0.02; break;
    case BOT_MID_SPD: e.m_radius = M_PI * 1 / 2; e.m_interval = -0.02; break;
    case LEFT_LOW_SPD: e.m_radius = M_PI; e.m_interval = 0.02; break;
    case TOP_LOW_SPD: e.m_radius = M_PI * 3 / 2; e.m_interval = -0.02; break;
  }
}
function enemy13Reset(e) {
  switch (e.m_enemyType) {
    case RIGHT_LOW_SPD: e.m_radius = 0; e.m_velocity.y = 0; break;
    case BOT_LOW_SPD: case BOT_MID_SPD: e.m_radius = M_PI * 1 / 2; e.m_velocity.x = 0; break;
    case LEFT_LOW_SPD: e.m_radius = M_PI; e.m_velocity.y = 0; break;
    case TOP_LOW_SPD: e.m_radius = M_PI * 3 / 2; e.m_velocity.x = 0; break;
  }
}
class Enemy13 extends Enemy {
  constructor(posX, posY, life, type, prop) {
    super(); this.m_position.x = posX; this.m_position.y = posY; this.m_velocity = { x: 0, y: 0 }; this.m_speed = 1.5; this.m_angle = 0.0; this.m_interval = 0.0; this.m_d_count = 0.0; this.m_radius = 0;
    this.m_enemyType = type; enemy13Radius(this);
    this.m_enemyProperty = prop; this.m_life = life; this.m_size = 30; this.m_step = 0; this.m_count = 0; this.m_resetPos = { x: posX, y: posY };
  }
  Exec() {
    if (this.m_deathCount >= 0) { this.m_deathCount++; if (this.m_deathCount >= 20) this.destroy(); return; }
    else if (this.m_life < 0) {
      g_bEnemyDeath = true; MakeScoreParticle(this.m_position.x, this.m_position.y, 100); this.m_deathCount = 0; AddCombo(this.m_position.x, this.m_position.y);
      g_tutorialCount++; g_tutorialState = Resource.TUTORIAL_HELP4_2;
    }
    if (0 <= this.m_damageAnime) this.m_damageAnime--;
    const v = this.m_velocity;
    switch (this.m_step) {
      case 0:
        v.x = this.m_speed * cos(this.m_radius); v.y = this.m_speed * sin(this.m_radius);
        this.m_position.x += v.x * GetTimeRate(); this.m_position.y += v.y * GetTimeRate(); this.m_count++;
        if (this.m_count > 100) { this.m_step++; this.m_d_count = this.m_interval < 0 ? this.m_radius - (4 * M_PI) : this.m_radius + (4 * M_PI); }
        break;
      case 1:
        v.x = this.m_speed * cos(this.m_radius); v.y = this.m_speed * sin(this.m_radius);
        this.m_position.x += v.x * GetTimeRate(); this.m_position.y += v.y * GetTimeRate(); this.m_radius += this.m_interval;
        if (this.m_interval > 0) { if (this.m_radius > this.m_d_count) { this.m_step++; this.m_count = 0; enemy13Reset(this); } }
        else { if (this.m_radius <= this.m_d_count) { this.m_step++; this.m_count = 0; enemy13Reset(this); } }
        break;
      case 2:
        v.x = this.m_speed * cos(this.m_radius); this.m_position.x += v.x * GetTimeRate(); this.m_position.y += v.y * GetTimeRate(); break;
    }
    this.m_angle = atan2(v.y, v.x) + ANGLE_RIGHT;
    if ((this.m_position.x > 0 + g_worldPos.x && this.m_position.y > g_worldPos.y) && (this.m_position.x < 253 + g_worldPos.x && this.m_position.y < 159 + g_worldPos.y) && this.m_life > 0) g_tutorialState = Resource.TUTORIAL_HELP4_3;
    else g_tutorialState = Resource.TUTORIAL_HELP4_2;
    if (this.m_deathCount >= 0) this.m_deathCount++;
    if (enemyOut(this)) {
      this.m_velocity = { x: 0, y: 0 }; this.m_speed = 1.5; this.m_angle = 0.0; this.m_interval = 0.0; this.m_d_count = 0.0;
      enemy13Radius(this); this.m_step = 0; this.m_count = 0; this.m_position = { x: this.m_resetPos.x, y: this.m_resetPos.y };
    }
  }
  Render(res) { enemyStdRender(this, res, ENEMT_SQUARE); }
}

/* =========================================================
   EnemyManagerTask.cpp 移植
   ========================================================= */
const SCREEN_END_TOP = 50.0, SCREEN_END_BOTTOM = 430.0, SCREEN_END_LEFT = 50.0, SCREEN_END_RIGHT = 590.0;
const TUTORIAL_STAERT1 = 0, TUTORIAL_STAERT2 = 5 * 60, TUTORIAL_STAERT3 = 10 * 60;
class EnemyManagerTask extends Task {
  constructor() {
    super();
    this.m_nextTime = [-1, -1, -1, -1];
    this.m_s3YList = []; this.m_s3YIt = 0; this.m_s3Route = null; // v1.1.46：Stage3 の位置で出す敵・アイテム
    this.m_enemyDatalist = []; this.m_bonusZoneDatalist = []; this.m_worldSpeedDatalist = []; this.m_itemDatalist = [];
    // 原作（TOGO版）はチュートリアル（ReadStageData1）を飛ばして Stage1（ReadStageData2）から始まる並び。
    // ブラウザー版のチュートリアルでは ReadStageData1 → Stage1 の順に読み込む。
    // v1.1.27：Stage1 の後に Stage2 へ続ける。通常は Stage1 → Stage2、チュートリアルからは チュートリアル → Stage1 → Stage2
    // （原作の通常の並びは Stage1 → チュートリアルのデータ → Stage2 で、Stage1 の後はタイトルへ戻っていた）。
    // Stage2 の敵には、どの始め方でも＜！＞を自動で出す（v1.1.13）。
    g_autoCautions = [];
    const read3 = () => { const n0 = this.m_enemyDatalist.length; this.ReadStageData3(); for (let k = n0; k < this.m_enemyDatalist.length; k++) if (this.m_enemyDatalist[k].number >= 0) this.m_enemyDatalist[k]._autoCaution = true; };
    // v1.1.46：デバッグ版だけ Stage2 の後に Stage3（ReadStageData4）を続ける
    const read4 = () => { if (DEBUG) { this.AddNextStageData(); this.ReadStageData4(); } };
    if (STAGE3_CHECK && !g_tutorialMode) this.ReadStageData4(); // v1.1.46 チェック用：Stage3 から始める
    else if (STAGE2_CHECK && !g_tutorialMode) { read3(); read4(); } // v1.1.11 チェック用：Stage2 から始める
    else if (g_tutorialMode) { this.ReadStageData1(); this.AddNextStageData(); this.ReadStageData2(); this.AddNextStageData(); read3(); read4(); }
    else { this.ReadStageData2(); this.AddNextStageData(); read3(); read4(); }
    this.m_pattern = 0; this.m_startedCount = GetNowCount(); this.m_nowCount = 0; EnemyManagerTask.m_elapsedCount = 0; EnemyManagerTask.m_clearCount = 0; this.m_pauseCount = 0;
    this.m_bonusCount = -1; this.m_bonusStop = 0;
    this.m_enemyDataIt = 0; this.m_bonusZoneDataIt = 0; this.m_worldSpeedDataIt = 0; this.m_itemDataIt = 0;
    this.m_execSpeedFlagX = true; this.m_execSpeedFlagY = true; this.m_execChaseFlag = false; this.m_worldSpeed = { x: 0, y: 0 };
    this.m_fadeInFlag = true; this.m_tutolialCount = 0; this.m_soundID = -1; this.m_enemy = null;
  }
  dtor() { this.m_enemyDatalist = []; this.m_worldSpeedDatalist = []; this.m_itemDatalist = []; Enemy.DeleteAll(); }
  static GetElapsedCount() { return EnemyManagerTask.m_elapsedCount; }
  static GetClearCount() { return EnemyManagerTask.m_clearCount; }
  static GetScoreParticleList() { return EnemyManagerTask.m_scoreParticleList; }
  AddNextStateList(stage, time) { this.m_nextTime[stage - 1] = time; }
  Exec(inp) {
    const M = EnemyManagerTask;
    if (GetPauseFlag() || GetBonusZoneFlag() || GetStopTimeFlag()) {
    } else {
      if (g_gameState === STATE_PLAY) M.m_elapsedCount = I(M.m_elapsedCount + 1000.0 / 60.0 * GetTimeRate());
      else if (g_lineCount === 0) {
        if (this.m_tutolialCount === TUTORIAL_STAERT1) g_tutorialState = Resource.TUTORIAL_HELP1;
        else if (this.m_tutolialCount === TUTORIAL_STAERT2) g_tutorialState = Resource.TUTORIAL_HELP2;
        else if (this.m_tutolialCount === TUTORIAL_STAERT3) g_tutorialState = Resource.TUTORIAL_HELP3;
        this.m_tutolialCount += 1;
      }
    }
    if (g_changeTime !== -1) { M.m_elapsedCount = g_changeTime; g_changeTime = -1; }
    if (g_tutorialFever >= 0) tutorialFeverStep(); // v1.1.38
    else if (Enemy.GetEnemyTotal() === 0 && GetStopTimeFlag() && PlayerCannon.GetPlayerStopFlag()) { PlayerCannon.ForcingPlayer(PlayerCannon.PLAYER_START); SetStopTimeFlag(false); }
    const EL = this.m_enemyDatalist;
    autoCautions(EL, this.m_enemyDataIt, M.m_elapsedCount);
    while (this.m_enemyDataIt < EL.length) {
      const d = EL[this.m_enemyDataIt];
      if (d.time < M.m_elapsedCount) {
        const post = d.absoluteFlag ? { x: d.posX, y: d.posY } : { x: d.posX + g_worldPos.x, y: d.posY + g_worldPos.y };
        switch (d.number) {
          case M.CAUTION_DATA: cautionLink(new EffectTask(EffectTask.EFFECT_I_CAUTION, post, d.life), EL, this.m_enemyDataIt); break;
          case M.WORNING_DATA: g_warningFlag = true; break;
          case M.SOUND_DATA: this.m_soundID = d.life; break;
          case M.TIME_STOP_DATA: SetStopTimeFlag(true); ChangeTime(d.life); this.m_enemyDataIt++; d._brk = true; break;
          case M.PLAYER_STOP_DATA: PlayerCannon.ForcingPlayer(PlayerCannon.PLAYER_STOP); break;
          case M.TUTORIAL_DATA: g_tutorialState = d.life; break;
          case M.FEVER_WAIT_DATA: g_feverGauge = d.life; g_tutorialFever = 0; SetStopTimeFlag(true); this.m_enemyDataIt++; d._brk = true; break; // v1.1.38：チュートリアルのミッション3
          case M.ENEMY_STRAIGHT: this.m_enemy = new Enemy1(post.x, post.y, d.life, d.type, d.enemyProperty); break;
          case M.ENEMY_PATTERN2: this.m_enemy = new Enemy2(post.x, post.y, d.life, d.type, d.enemyProperty); break;
          case M.ENEMY_PATTERN3: this.m_enemy = new Enemy3(post.x, post.y, d.life, d.type, d.enemyProperty); break;
          case M.ENEMY_SHOT: this.m_enemy = new Enemy4(post.x, post.y, d.life, d.type, d.enemyProperty); break;
          case M.ENEMY_SIN_MOVE: this.m_enemy = new Enemy5(post.x, post.y, d.life, d.type, d.enemyProperty); break;
          case M.ENEMY_CIRCLE_MOVE: this.m_enemy = new Enemy6(post.x, post.y, d.life, d.type, d.enemyProperty); break;
          case M.ENEMY_STRAIGHT_CIRCLE: this.m_enemy = new Enemy7(post.x, post.y, d.life, d.type, d.enemyProperty); break;
          case M.ENEMY_STRAIGHT_STRAIGHT: this.m_enemy = new Enemy8(post.x, post.y, d.life, d.type, d.enemyProperty); break;
          case M.BOSS1: this.m_enemy = new Enemy9(post.x, post.y, d.life, d.type, d.enemyProperty); break;
          case M.ENEMY_BULLET: this.m_enemy = new Enemy10(post.x, post.y, d.life, d.type, d.enemyProperty); break;
          case M.MIDDLE_BOSS2: this.m_enemy = new Enemy11(post.x, post.y, d.life, d.type, d.enemyProperty); break;
          case M.BOSS2: this.m_enemy = new Enemy12(post.x, post.y, d.life, d.type, d.enemyProperty); break;
          case M.ENEMY_CIRCLE_TUTORIAL: this.m_enemy = new Enemy13(post.x, post.y, d.life, d.type, d.enemyProperty); break;
          case M.BOSS3: this.m_enemy = new Enemy14(post.x, post.y, d.life, d.type, d.enemyProperty); break; // v1.1.46：Stage3 の仮ボス
        }
        if (d.number >= 0) { enemyEnterFromOutside(this.m_enemy); if (d._cautionFx) { for (const fx of d._cautionFx) fx.m_link.enemy = this.m_enemy; if (this.m_enemy) this.m_enemy._cautionFx = d._cautionFx; d._cautionFx = null; } }
        if (d._brk) { d._brk = false; break; }
        this.m_enemyDataIt++;
      } else break;
    }
    const WL = this.m_worldSpeedDatalist;
    while (this.m_worldSpeedDataIt < WL.length) {
      const w = WL[this.m_worldSpeedDataIt];
      if (w.time < M.m_elapsedCount) {
        this.m_execSpeedFlagX = (w.type === M.SPEED_XA_YA || w.type === M.SPEED_XA_YR);
        this.m_execSpeedFlagY = (w.type === M.SPEED_XA_YA || w.type === M.SPEED_XR_YA);
        if (w.type === M.CHASE_CAM) { this.m_execChaseFlag = true; this.m_execSpeedFlagX = true; this.m_execSpeedFlagY = true; } else this.m_execChaseFlag = false;
        this.m_worldSpeed.x = w.speedX; this.m_worldSpeed.y = w.speedY;
        this.m_worldSpeedDataIt++;
      } else break;
    }
    stage3Exec(this); // v1.1.46：Stage3 の位置で出す敵・アイテム、分岐とボスのレールのポインタ
    const IL = this.m_itemDatalist;
    while (this.m_itemDataIt < IL.length) {
      const it = IL[this.m_itemDataIt];
      if (it.time < M.m_elapsedCount) {
        const post = it.absoluteFlag ? { x: it.posX, y: it.posY } : { x: it.posX + g_worldPos.x, y: it.posY + g_worldPos.y };
        ItemTask.MakeItem(post.x, post.y, it.type, false);
        this.m_itemDataIt++;
      } else break;
    }
    if (this.m_fadeInFlag) {
      if (g_fadeCount !== 0) g_fadeCount -= idiv(256, 20);
      if (g_fadeCount < 0) { g_fadeCount = 0; g_fadeFlag = false; this.m_fadeInFlag = false; }
    }
    if (g_gameState === STATE_READY) { this.m_execSpeedFlagX = false; this.m_execSpeedFlagY = false; }
    for (let i = 0; i < 4; i++) {
      if (this.m_nextTime[i] < M.m_elapsedCount && this.m_nextTime[i] > 0 && idiv(g_lineCount, 2) === i && g_gameState === STATE_PLAY) {
        M.m_elapsedCount = this.m_nextTime[i];
        if (Enemy.GetEnemyTotal() === 0 && (g_lineCount !== LINE_4_1 || lineAtEnd(LINE_4_1))) { // v1.1.46：Stage3 は前半のルートの終点に着いてから後半（ボスの 2 本のレール）へ
          g_lineCount++;
          const L = g_LinePosList[g_lineCount], pp = PlayerTask.GetPlayerCannonPos();
          // v1.1.12：Stage2 は前半の最後の区間（横移動）の途中で後半に切り替わることがあり、自機の位置を起点にすると
          // 後半のルートと敵の配置が横に最大100ドットずれていた。前半ルートの終点を起点にして、自機はそこまで進んでから後半へ入る。
          const prev = g_LinePosList[g_lineCount - 1], base = g_lineCount === LINE_3_2 && !lineAtEnd(g_lineCount - 1) ? prev[prev.length - 1] : pp;
          g_startingLine.x = base.x - L[0].x; g_startingLine.y = base.y - L[0].y;
          for (const v of L) { v.x += g_startingLine.x; v.y += g_startingLine.y; }
          // v1.1.19：前半の途中で切り替わったときは、前半の残りの点（と速さ）を後半の先頭につなぐ。
          // v1.1.12 は残りを飛ばして後半の最初の点へ向かったため、最後の横移動（420→320）の分だけ自機が瞬間移動して見えた。
          if (base !== pp) {
            const pl = g_lineCount - 1, ps = g_lineSpeedList[pl], it = g_LinePosListIt[pl], is = g_lineSpeedListIt[pl];
            const rest = prev.slice(it, prev.length - 1).map(v => ({ x: v.x, y: v.y })), restS = ps.slice(is, ps.length - 1);
            L.shift(); g_lineSpeedList[g_lineCount].shift();                         // 後半の最初の点＝前半の終点（重複）を外す
            L.unshift(...rest, { x: base.x, y: base.y }); g_lineSpeedList[g_lineCount].unshift(...restS, ps[ps.length - 1]);
            g_LinePosListIt[pl] = prev.length; g_lineSpeedListIt[pl] = ps.length;
          }
          this.m_nextTime[i] = -1;
        }
      }
    }
    const BL = this.m_bonusZoneDatalist;
    while (this.m_bonusZoneDataIt < BL.length) {
      if (BL[this.m_bonusZoneDataIt] < M.m_elapsedCount) {
        this.m_bonusStop = BL[this.m_bonusZoneDataIt]; M.m_elapsedCount = this.m_bonusStop;
        if (Enemy.GetEnemyTotal() === 0) {
          this.m_execSpeedFlagX = true; this.m_execSpeedFlagY = true; this.m_worldSpeed.x = 0.0; this.m_worldSpeed.y = 0.0;
          this.m_bonusCount = 0; g_fadeFlag = true; g_bonusSpeedFlag = true; g_bonusCount++; this.m_bonusZoneDataIt++;
        }
        // 原作どおり：敵が残っている間はここで抜けずにループを続けるが、同じ値の比較が続くため実質停止する
        else break;
      } else break;
    }
    if (this.m_bonusCount >= 0) {
      M.m_elapsedCount = this.m_bonusStop;
      if (this.m_bonusCount > 80) {
        g_gameState = STATE_BONUS; this.m_bonusCount = -2; this.m_worldSpeed.x = 0.0; this.m_worldSpeed.y = 0.0; this.m_execSpeedFlagX = true; this.m_execSpeedFlagY = false;
        PlayerBullet.DeleteAll(); EffectTask.s_delete = EffectTask.ALL_DELETE;
      }
      this.m_bonusCount++;
    }
    if (this.m_enemyDataIt >= EL.length && Enemy.GetEnemyTotal() === 0 && this.m_bonusZoneDataIt >= BL.length && !GetBonusZoneFlag() && !g_bonusSpeedFlag) M.m_clearCount++;
    if (!g_pauseFlag) {
      Enemy.ExecAll(); EnemyBullet.ExecAll(); ScoreParticleAllExec();
      const playerPos = PlayerTask.GetPlayerCannonPos();
      if (this.m_execSpeedFlagX) { g_worldPos.x += this.m_worldSpeed.x * GetTimeRate(); g_stageSpeed.x = this.m_worldSpeed.x * GetTimeRate(); }
      else { g_worldPos.x += (this.m_worldSpeed.x + g_playerSpeed.x) * GetTimeRate(); g_stageSpeed.x = (this.m_worldSpeed.x + g_playerSpeed.x) * GetTimeRate(); }
      if (this.m_execSpeedFlagY) { g_worldPos.y += this.m_worldSpeed.y * GetTimeRate(); g_stageSpeed.y = this.m_worldSpeed.y * GetTimeRate(); }
      else { g_worldPos.y += (this.m_worldSpeed.y + g_playerSpeed.y) * GetTimeRate(); g_stageSpeed.y = (this.m_worldSpeed.y + g_playerSpeed.y) * GetTimeRate(); }
      if (g_gameState !== STATE_START && !GetBonusZoneFlag() && !g_bonusSpeedFlag) {
        if (playerPos.x - g_worldPos.x < SCREEN_END_LEFT) g_worldPos.x = playerPos.x - SCREEN_END_LEFT;
        if (SCREEN_END_RIGHT < playerPos.x - g_worldPos.x) g_worldPos.x = playerPos.x - SCREEN_END_RIGHT;
        if (playerPos.y - g_worldPos.y < SCREEN_END_TOP) g_worldPos.y = playerPos.y - SCREEN_END_TOP;
        if (SCREEN_END_BOTTOM < playerPos.y - g_worldPos.y) g_worldPos.y = playerPos.y - SCREEN_END_BOTTOM;
      }
    }
    if (g_gameState === STATE_END) {
      if (this.m_enemyDataIt < EL.length) this.m_enemyDataIt++;
      if (this.m_bonusZoneDataIt < BL.length) this.m_bonusZoneDataIt++;
      if (this.m_itemDataIt < IL.length) this.m_itemDataIt++;
      if (this.m_worldSpeedDataIt < WL.length) this.m_worldSpeedDataIt++;
    }
  }
  Render(res) {
    Enemy.AllRender(res); EnemyBullet.AllRender(res); ScoreParticleAllRender(res);
    if (this.m_soundID !== -1) { if (BGM_TOTAL > this.m_soundID && this.m_soundID >= 0) BGMTask.PlayBGM(this.m_soundID); this.m_soundID = -1; }
  }
  AddEnemyDataListAbsPos(time, number, posX, posY, life, type, prop) { this.m_enemyDatalist.push({ time, number, posX, posY, life, type, enemyProperty: prop, absoluteFlag: true }); }
  AddEnemyDataListRelPos(time, number, posX, posY, life, type, prop) { this.m_enemyDatalist.push({ time, number, posX, posY, life, type, enemyProperty: prop, absoluteFlag: false }); }
  AddWorldSpeedDataList(time, type, speedX, speedY) { this.m_worldSpeedDatalist.push({ time, type, speedX, speedY }); }
  AddBonusZoneDataList(time) { this.m_bonusZoneDatalist.push(time); }
  AddItemDataListAbsPos(time, posX, posY, type) { this.m_itemDatalist.push({ time, posX, posY, type, absoluteFlag: true }); }
  AddItemDataListRelPos(time, posX, posY, type) { this.m_itemDatalist.push({ time, posX, posY, type, absoluteFlag: false }); }
  AddCautionData(time, posX, posY, length) { this.m_enemyDatalist.push({ time, number: EnemyManagerTask.CAUTION_DATA, posX, posY, life: length, type: 0, enemyProperty: 0, absoluteFlag: true }); }
  AddWorningData(time) { this.m_enemyDatalist.push({ time, number: EnemyManagerTask.WORNING_DATA, posX: 0, posY: 0, life: 0, type: 0, enemyProperty: 0, absoluteFlag: true }); }
  AddLoopSoundData(time, n) { this.m_enemyDatalist.push({ time, number: EnemyManagerTask.SOUND_DATA, posX: 0, posY: 0, life: n, type: 0, enemyProperty: 0, absoluteFlag: true }); }
  AddTimeStopData(time, ct) { this.m_enemyDatalist.push({ time, number: EnemyManagerTask.TIME_STOP_DATA, posX: 0, posY: 0, life: ct, type: 0, enemyProperty: 0, absoluteFlag: true }); }
  AddFeverWaitData(time, gauge) { this.m_enemyDatalist.push({ time, number: EnemyManagerTask.FEVER_WAIT_DATA, posX: 0, posY: 0, life: gauge, type: 0, enemyProperty: 0, absoluteFlag: true }); }
  AddPlayerStopData(time) { this.m_enemyDatalist.push({ time, number: EnemyManagerTask.PLAYER_STOP_DATA, posX: 0, posY: 0, life: 0, type: 0, enemyProperty: 0, absoluteFlag: true }); }
  AddTutorialDataList(time, state) { this.m_enemyDatalist.push({ time, number: EnemyManagerTask.TUTORIAL_DATA, posX: 0, posY: 0, life: state, type: 0, enemyProperty: 0, absoluteFlag: true }); }
  AddNextStageData() {
    this.m_enemyDatalist.push({ time: 9999999, number: 0, posX: -1000, posY: -1000, life: 0, type: 0, enemyProperty: 0, absoluteFlag: false });
    this.m_itemDatalist.push({ time: 9999999, posX: -10000, posY: -10000, type: 0, absoluteFlag: true });
    this.m_worldSpeedDatalist.push({ time: 9999999, type: 0, speedX: 0, speedY: 0 });
    this.m_bonusZoneDatalist.push(9999999);
  }
}
Object.assign(EnemyManagerTask, { m_elapsedCount: 0, m_clearCount: 0, m_scoreParticleList: [],
  CAUTION_DATA: -100, WORNING_DATA: -99, SOUND_DATA: -98, TIME_STOP_DATA: -97, PLAYER_STOP_DATA: -96, TUTORIAL_DATA: -95, FEVER_WAIT_DATA: -94,
  ENEMY_PATTERN1: 0, ENEMY_PATTERN2: 1, ENEMY_PATTERN3: 2, ENEMY_PATTERN4: 3, ENEMY_STRAIGHT: 10, ENEMY_SIN_MOVE: 11, ENEMY_CIRCLE_MOVE: 12, ENEMY_STRAIGHT_CIRCLE: 13,
  ENEMY_STRAIGHT_STRAIGHT: 14, ENEMY_SHOT: 15, BOSS1: 16, ENEMY_BULLET: 17, MIDDLE_BOSS2: 18, BOSS2: 19, ENEMY_CIRCLE_TUTORIAL: 20, BOSS3: 21,
  SPEED_XA_YA: 0, SPEED_XA_YR: 1, SPEED_XR_YA: 2, SPEED_XR_YR: 3, CHASE_CAM: 4 });

/* ステージデータ（ReadStageData1〜3.cpp / ReadLineStage1〜3.cpp）自動変換 */
EnemyManagerTask.prototype.ReadStageData1 = function () {
 const { ENEMY_PATTERN1, ENEMY_PATTERN2, ENEMY_PATTERN3, ENEMY_PATTERN4, ENEMY_STRAIGHT, ENEMY_SIN_MOVE, ENEMY_CIRCLE_MOVE, ENEMY_STRAIGHT_CIRCLE, ENEMY_STRAIGHT_STRAIGHT, ENEMY_SHOT, BOSS1, ENEMY_BULLET, MIDDLE_BOSS2, BOSS2, ENEMY_CIRCLE_TUTORIAL, SPEED_XA_YA, SPEED_XA_YR, SPEED_XR_YA, SPEED_XR_YR, CHASE_CAM } = EnemyManagerTask;
 const TUTORIAL_TIME1 = 10000;
 const TUTORIAL_TIME2 = 4800;
 const TUTORIAL_TIME3 = 9800;
 const TUTORIAL_TIME4 = 16000;
 const TUTORIAL_TIME5 = 24000;
 const TUTORIAL_TIME6 = 31000;
 const TUTORIAL_TIME7 = 35000;
 const TUTORIAL_TIME8 = 36000;
 const TUTORIAL_TIME9 = 37000;
 const TUTORIAL_TIME10 = 42000;

 this.AddTutorialDataList(100, Resource.TUTORIAL_HELP4);
 this.AddPlayerStopData(100);
 this.AddTimeStopData(5000, 100);
 this.AddTutorialDataList(200, Resource.TUTORIAL_HELP4_2);
 this.AddPlayerStopData(TUTORIAL_TIME2);
 this.AddCautionData(TUTORIAL_TIME2+100, 650.0-85, 290.0-20, 60*2);
 this.AddEnemyDataListRelPos( TUTORIAL_TIME2+3000, ENEMY_CIRCLE_TUTORIAL, 650, 290, 5, LEFT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddTutorialDataList(TUTORIAL_TIME2+3000, g_tutorialState);
 this.AddTimeStopData(TUTORIAL_TIME2+3000, TUTORIAL_TIME2-100);
 this.AddPlayerStopData(TUTORIAL_TIME3);
 this.AddCautionData(TUTORIAL_TIME3+100, 5.0, 240.0-20, 60*2);
 this.AddEnemyDataListRelPos( TUTORIAL_TIME3+3000, ENEMY_CIRCLE_TUTORIAL, -10, 240, 5, RIGHT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddTimeStopData(TUTORIAL_TIME3+3000, TUTORIAL_TIME3+2900);
 this.AddPlayerStopData(TUTORIAL_TIME4);
 this.AddCautionData(TUTORIAL_TIME4+100, 190.0-40, 475.0-40, 60*2);
 this.AddEnemyDataListRelPos( TUTORIAL_TIME4+3000, ENEMY_CIRCLE_TUTORIAL, 190, 470, 5, TOP_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddTimeStopData(TUTORIAL_TIME4+3000, TUTORIAL_TIME4+3000);
 this.AddPlayerStopData(TUTORIAL_TIME5);
 this.AddCautionData(TUTORIAL_TIME5+100+250*0, 220.0-40, 0.0+20, 15);
 this.AddCautionData(TUTORIAL_TIME5+100+250*1, 420.0-40, 0.0+20, 15);
 this.AddCautionData(TUTORIAL_TIME5+100+250*2, 220.0-40, 0.0+20, 15);
 this.AddCautionData(TUTORIAL_TIME5+100+250*3, 420.0-40, 0.0+20, 15);
 this.AddCautionData(TUTORIAL_TIME5+100+250*4, 220.0-40, 0.0+20, 15);
 this.AddCautionData(TUTORIAL_TIME5+100+250*5, 420.0-40, 0.0+20, 15);
 this.AddCautionData(TUTORIAL_TIME5+100+250*6, 220.0-40, 0.0+20, 15);
 this.AddCautionData(TUTORIAL_TIME5+100+250*7, 420.0-40, 0.0+20, 15);
 this.AddEnemyDataListRelPos( TUTORIAL_TIME5+3000, ENEMY_CIRCLE_TUTORIAL, 420, -50, 5, BOT_MID_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListRelPos( TUTORIAL_TIME5+3000, ENEMY_CIRCLE_TUTORIAL, 220, -50, 5, BOT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddTimeStopData(TUTORIAL_TIME5+3000, TUTORIAL_TIME5+4000);
 this.AddPlayerStopData(TUTORIAL_TIME5+5000);
 this.AddTutorialDataList(TUTORIAL_TIME5+6500, Resource.TUTORIAL_HELP5);
 this.AddTimeStopData(TUTORIAL_TIME5+12000, TUTORIAL_TIME5+6000);
 this.AddTutorialDataList(TUTORIAL_TIME5+6000, Resource.TUTORIAL_NON);
 this.AddPlayerStopData(TUTORIAL_TIME6);
 this.AddTutorialDataList(TUTORIAL_TIME6, Resource.TUTORIAL_HELP6);
 this.AddTutorialDataList(TUTORIAL_TIME6+5000, Resource.TUTORIAL_HELP7);
 this.AddTutorialDataList(TUTORIAL_TIME6+10000, Resource.TUTORIAL_HELP8);
 this.AddTutorialDataList(TUTORIAL_TIME6+15000, Resource.TUTORIAL_HELP9);
 this.AddTimeStopData(TUTORIAL_TIME6+15000, TUTORIAL_TIME7-4000);
 this.AddTutorialDataList(TUTORIAL_TIME7-1000, Resource.TUTORIAL_HELP9_2);
 this.AddPlayerStopData(TUTORIAL_TIME7);
 this.AddCautionData(TUTORIAL_TIME7+100, 320.0-32, 5.0, 90); // v1.1.6 追加
 this.AddEnemyDataListRelPos( TUTORIAL_TIME7+100, ENEMY_BULLET, 320, -100, 5, TOP_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddTimeStopData(TUTORIAL_TIME7+100, TUTORIAL_TIME7-100);
 this.AddPlayerStopData(TUTORIAL_TIME8);
 this.AddCautionData(TUTORIAL_TIME7+100, 320.0-32, 5.0, 90); // v1.1.6 追加
 this.AddEnemyDataListRelPos( TUTORIAL_TIME7+100, ENEMY_BULLET, 320, -100, 5, TOP_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddTimeStopData(TUTORIAL_TIME8+100, TUTORIAL_TIME8-100);
 this.AddPlayerStopData(TUTORIAL_TIME9);
 this.AddCautionData(TUTORIAL_TIME7+100, 320.0-32, 5.0, 90); // v1.1.6 追加
 this.AddEnemyDataListRelPos( TUTORIAL_TIME7+100, ENEMY_BULLET, 320, -100, 5, TOP_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddTimeStopData(TUTORIAL_TIME9+100, TUTORIAL_TIME10-1000);
 this.AddPlayerStopData(TUTORIAL_TIME10);
 this.AddTutorialDataList(TUTORIAL_TIME10, Resource.TUTORIAL_HELP10);
 this.AddTutorialDataList(TUTORIAL_TIME10+5000, Resource.TUTORIAL_HELP11);
 this.AddTutorialDataList(TUTORIAL_TIME10+10000, Resource.TUTORIAL_HELP12);
 // v1.1.38：ボムの説明の後に、フィーバーゲージとトリガーハッピーの説明・ミッション3・敵の群れを追加（元の 57000 以降を 20000 後ろへ）
 const TUTORIAL_TIME11 = TUTORIAL_TIME10+15000;
 this.AddTutorialDataList(TUTORIAL_TIME11, Resource.TUTORIAL_HELP13);
 this.AddTutorialDataList(TUTORIAL_TIME11+5000, Resource.TUTORIAL_HELP14);
 this.AddTutorialDataList(TUTORIAL_TIME11+10000, Resource.TUTORIAL_HELP15);
 this.AddFeverWaitData(TUTORIAL_TIME11+10000, FEVER_GAUGE_MAX - 3);
 this.AddTutorialDataList(TUTORIAL_TIME11+10050, Resource.TUTORIAL_HELP16);
 { // 敵の群れ（トリガーハッピー中に倒す。時刻順に並べて登録）
   const sw = [];
   for (let i = 0; i < 6; i++) {
     sw.push([TUTORIAL_TIME11+10500+i*1300, 690, 120+(i%3)*90, LEFT_MID_SPD]);
     sw.push([TUTORIAL_TIME11+10800+i*1300, 160+(i%3)*160, -50, BOT_MID_SPD]);
     sw.push([TUTORIAL_TIME11+11100+i*1300, -50, 160+(i%3)*90, RIGHT_MID_SPD]);
   }
   for (const [t, x, y, ty] of sw) this.AddEnemyDataListRelPos(t, ENEMY_STRAIGHT, x, y, 5, ty, ENEMY_PROPERTY_1);
 }
 this.AddTutorialDataList(TUTORIAL_TIME11+20000, Resource.TUTORIAL_NON);
 this.AddTimeStopData(TUTORIAL_TIME11+20000, 76000);
 this.AddNextStateList(idiv(LINE_1_2,2)+1, 77000);
 this.AddBonusZoneDataList(78000);
 this.AddWorldSpeedDataList( 10, SPEED_XA_YR, 0.0, 0.0);
 this.AddWorldSpeedDataList( TUTORIAL_TIME3+3500, SPEED_XA_YR, 0.0, 2.0);
 this.AddWorldSpeedDataList( TUTORIAL_TIME4-500, SPEED_XA_YR, 0.0, 0.0);
 this.AddWorldSpeedDataList( TUTORIAL_TIME4+3500, SPEED_XA_YR, 0.0, -1.0);
 this.AddWorldSpeedDataList( TUTORIAL_TIME5-500, SPEED_XA_YR, 0.0, 0.0);
};
EnemyManagerTask.prototype.ReadStageData2 = function () {
 const { ENEMY_PATTERN1, ENEMY_PATTERN2, ENEMY_PATTERN3, ENEMY_PATTERN4, ENEMY_STRAIGHT, ENEMY_SIN_MOVE, ENEMY_CIRCLE_MOVE, ENEMY_STRAIGHT_CIRCLE, ENEMY_STRAIGHT_STRAIGHT, ENEMY_SHOT, BOSS1, ENEMY_BULLET, MIDDLE_BOSS2, BOSS2, ENEMY_CIRCLE_TUTORIAL, SPEED_XA_YA, SPEED_XA_YR, SPEED_XR_YA, SPEED_XR_YR, CHASE_CAM } = EnemyManagerTask;

 this.AddCautionData(6000-2000, 100.0-32, 5.0, 60*2);
 this.AddEnemyDataListAbsPos( 6000, ENEMY_STRAIGHT, 100, 100, 5, BOT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddCautionData(11000-2000, 540.0-32, 5.0, 60*2);
 this.AddEnemyDataListAbsPos( 11000, ENEMY_STRAIGHT, 540, -100, 5, BOT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddCautionData(15000-2000, 100.0-32, 5.0, 60*4);
 this.AddEnemyDataListAbsPos( 15000, ENEMY_STRAIGHT, 100, -300, 5, BOT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 17000, ENEMY_STRAIGHT, 100, -300, 5, BOT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddCautionData(18500-2000, 640.0-64, 240.0-20, 60*4);
 this.AddEnemyDataListAbsPos( 18500, ENEMY_STRAIGHT, 740, -110, 5, LEFT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 19500, ENEMY_STRAIGHT, 740, -110, 5, LEFT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddCautionData(26000-2000, 5.0, 140.0-20, 60*2); // v1.1.6：画面のスクロールで実際の進入位置は y=140 付近（原作は 80）
 this.AddEnemyDataListAbsPos( 26000, ENEMY_STRAIGHT, -100, -300, 5, RIGHT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddCautionData(27000-2000, 5.0, 200.0-20, 60*2); // v1.1.6 追加：2体目は y=200 付近から進入
 this.AddEnemyDataListAbsPos( 27000, ENEMY_STRAIGHT, -100, -300, 5, RIGHT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddCautionData(37000-2000, 640.0-64, 340.0-20, 60*6);
 this.AddEnemyDataListAbsPos( 37000, ENEMY_SIN_MOVE, 740, -600, 5, LEFT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 38000, ENEMY_SIN_MOVE, 740, -600, 5, LEFT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 39000, ENEMY_SIN_MOVE, 740, -600, 5, LEFT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddCautionData(44000-2000, 5.0, 290.0-20, 60*6);
 this.AddEnemyDataListAbsPos( 44000, ENEMY_SIN_MOVE, -100, -650, 5, RIGHT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 45000, ENEMY_SIN_MOVE, -100, -650, 5, RIGHT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 46000, ENEMY_SIN_MOVE, -100, -650, 5, RIGHT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddCautionData(52000-2100, 490.0-32, 475.0-40, 60*2);
 this.AddCautionData(52000-2000, 150.0-32, 475.0-40, 60*2);
 this.AddEnemyDataListAbsPos( 52000, ENEMY_STRAIGHT_CIRCLE, 490, -700, 5,  SPECIAL1, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 52000, ENEMY_STRAIGHT_CIRCLE, 150, -700, 5,  SPECIAL2, ENEMY_PROPERTY_1);
 this.AddCautionData(55500-2100, 490.0-32, 475.0-40, 60*2);
 this.AddCautionData(55500-2000, 150.0-32, 475.0-40, 60*2);
 this.AddEnemyDataListAbsPos( 55500, ENEMY_STRAIGHT_CIRCLE, 490, -900, 5,  SPECIAL1, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 55500, ENEMY_STRAIGHT_CIRCLE, 150, -900, 5,  SPECIAL2, ENEMY_PROPERTY_1);
 this.AddCautionData(59000-2100, 490.0-32, 475.0-40, 60*2);
 this.AddCautionData(59000-2000, 150.0-32, 475.0-40, 60*2);
 this.AddEnemyDataListAbsPos( 59000, ENEMY_STRAIGHT_CIRCLE, 490, -1000, 5,  SPECIAL1, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 59000, ENEMY_STRAIGHT_CIRCLE, 150, -1000, 5,  SPECIAL2, ENEMY_PROPERTY_1);
 this.AddCautionData(67000, 320.0-32, 475.0-40, 60*2);
 this.AddEnemyDataListAbsPos( 69000, ENEMY_STRAIGHT, 320, -1500, 5, TOP_MID_SPD, ENEMY_PROPERTY_1);
 this.AddCautionData(70500, 5.0, 220.0-20, 60*2); // v1.1.6：実際の進入位置に合わせる（原作は 240）
 this.AddEnemyDataListAbsPos( 71500, ENEMY_STRAIGHT, -100, -1720, 5, RIGHT_MID_SPD, ENEMY_PROPERTY_1);
 this.AddCautionData(74000, 320.0-32, 5.0, 60*2);
 this.AddEnemyDataListAbsPos( 75000, ENEMY_STRAIGHT, 320, -1970, 5, BOT_MID_SPD, ENEMY_PROPERTY_1);
 this.AddCautionData(75500, 640.0-64, 220.0-20, 60*2); // v1.1.6：実際の進入位置に合わせる（原作は 240）
 this.AddEnemyDataListAbsPos( 76500, ENEMY_STRAIGHT, 740, -1720, 5, LEFT_MID_SPD, ENEMY_PROPERTY_1);
 this.AddCautionData(78500, 130.0-32, 5.0, 60*2);
 this.AddEnemyDataListAbsPos( 81000, ENEMY_STRAIGHT, 130, -2470, 5, BOT_MID_SPD, ENEMY_PROPERTY_1);
 this.AddCautionData(81500, 320.0-32, 475.0-40, 60*2);
 this.AddEnemyDataListAbsPos( 84000, ENEMY_STRAIGHT, 320, -1970, 5, TOP_HI_SPD, ENEMY_PROPERTY_1);
 this.AddCautionData(86000-2000, 100.0-32, 5.0, 60*2); // v1.1.6 追加
 this.AddCautionData(86000-2000, 540.0-32, 5.0, 60*2); // v1.1.6 追加
 this.AddCautionData(87000-2000, 200.0-32, 5.0, 60*2); // v1.1.6 追加
 this.AddCautionData(87000-2000, 440.0-32, 5.0, 60*2); // v1.1.6 追加
 this.AddEnemyDataListRelPos( 86000, ENEMY_STRAIGHT, 100, 40, 5, -1, ENEMY_PROPERTY_4);
 this.AddEnemyDataListRelPos( 86000, ENEMY_STRAIGHT, 540, 40, 5, -1, ENEMY_PROPERTY_4);
 this.AddEnemyDataListRelPos( 87000, ENEMY_STRAIGHT, 200, -40, 5, -1, ENEMY_PROPERTY_4);
 this.AddEnemyDataListRelPos( 87000, ENEMY_STRAIGHT, 440, -40, 5, -1, ENEMY_PROPERTY_4);
 this.AddCautionData(93000-2000, 220.0-32, 5.0, 60*2);
 this.AddCautionData(94000-2000, 320.0-32, 5.0, 60*2);
 this.AddCautionData(95000-2000, 420.0-32, 5.0, 60*2);
 this.AddEnemyDataListRelPos( 93000, ENEMY_STRAIGHT, 220, 0, 1, BOT_MID_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 94000, ENEMY_STRAIGHT, 320, 0, 1, BOT_MID_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 95000, ENEMY_STRAIGHT, 420, 0, 1, BOT_MID_SPD, ENEMY_PROPERTY_2);
 this.AddCautionData(97000-2000, 640.0-64, 380.0-20, 60*2);
 this.AddCautionData(97000-1900, 5.0, 100.0-20, 60*2);
 this.AddEnemyDataListRelPos( 97000, ENEMY_STRAIGHT, 0, 100, 1, RIGHT_MID_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 97000, ENEMY_STRAIGHT, 640, 380, 1, LEFT_MID_SPD, ENEMY_PROPERTY_2);
 this.AddCautionData(101000-2100, 640.0-64, 240.0-20, 60*2);
 this.AddCautionData(101000-2000, 5.0, 240.0-20, 60*2);
 this.AddEnemyDataListRelPos(101000, ENEMY_STRAIGHT, 640, 240, 1, LEFT_MID_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos(101000, ENEMY_STRAIGHT, 0, 240, 1, RIGHT_MID_SPD, ENEMY_PROPERTY_2);
 this.AddCautionData(105000-2100, 5.0, 140.0-20, 60*2);
 this.AddCautionData(105000-2000, 640.0-64, 340.0-20, 60*2);
 this.AddEnemyDataListRelPos(105000, ENEMY_STRAIGHT_STRAIGHT, 0, 140, 1, RIGHT_BOT, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos(105000, ENEMY_STRAIGHT_STRAIGHT, 640, 340, 1, LEFT_TOP, ENEMY_PROPERTY_2);
 this.AddCautionData(106500+3000-2000, 5.0, 340.0-20, 60*2);
 this.AddCautionData(106500+3000-1900, 640.0-64, 140.0-20, 60*2);
 this.AddEnemyDataListRelPos(106500+3000, ENEMY_STRAIGHT_STRAIGHT, 640, 140, 1, LEFT_BOT, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos(106500+3000, ENEMY_STRAIGHT_STRAIGHT, 0, 340, 1, RIGHT_TOP, ENEMY_PROPERTY_2);
 this.AddCautionData(109000+6000-2100, 220.0-32, 5.0, 60*2);
 this.AddCautionData(109000+6000-2000, 420.0-32, 475.0-40, 60*2);
 this.AddEnemyDataListRelPos(109000+6000, ENEMY_STRAIGHT_STRAIGHT, 220, 0, 1, BOT_RIGHT, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos(109000+6000, ENEMY_STRAIGHT_STRAIGHT, 420, 480, 1, TOP_LEFT, ENEMY_PROPERTY_2);
 this.AddCautionData(115000+6000-2100, 420.0-32, 5.0, 60*2);
 this.AddCautionData(115000+6000-2000, 220.0-32, 475.0-40, 60*2);
 this.AddEnemyDataListRelPos(115000+6000, ENEMY_STRAIGHT_STRAIGHT, 420, 0, 1, BOT_LEFT, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos(115000+6000, ENEMY_STRAIGHT_STRAIGHT, 220, 480, 1, TOP_RIGHT, ENEMY_PROPERTY_2);
 this.AddCautionData(123000-2000, 5.0, 240.0-20, 60*2);
 this.AddCautionData(123000-1900, 640.0-64, 240.0-20, 60*2);
 this.AddEnemyDataListRelPos(123000, ENEMY_STRAIGHT, 0, 240, 1, RIGHT_MID_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos(123000, ENEMY_STRAIGHT, 640, 240, 1, LEFT_MID_SPD, ENEMY_PROPERTY_2);
 this.AddCautionData(118500+8000-2100, 440.0-32, 5.0, 60*2);
 this.AddCautionData(118500+8000-2000, 200.0-32, 5.0, 60*2);
 this.AddEnemyDataListRelPos(118500+8000, ENEMY_STRAIGHT, 440, -50, 2, BOT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListRelPos(118500+8000, ENEMY_STRAIGHT, 200, -50, 2, BOT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddCautionData(125000+5000-2100, 5.0, 345.0-20, 60*2); // v1.1.6：実際の進入位置に合わせる（原作は 330）
 this.AddCautionData(125000+5000-2000, 640.0-64, 345.0-20, 60*2); // v1.1.6：実際の進入位置に合わせる（原作は 330）
 this.AddEnemyDataListRelPos(125000+5000, ENEMY_CIRCLE_MOVE, 640, 330, 5,  SPECIAL1, ENEMY_PROPERTY_1);
 this.AddEnemyDataListRelPos(125000+5000, ENEMY_CIRCLE_MOVE, 0, 330, 5,  SPECIAL2, ENEMY_PROPERTY_1);
 this.AddCautionData(127000+5000-2100, 5.0, 210.0-20, 60*2);
 this.AddCautionData(127000+5000-2000, 640.0-64, 210.0-20, 60*2);
 this.AddEnemyDataListRelPos(127000+5000, ENEMY_STRAIGHT, 740, 210, 5, LEFT_MID_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListRelPos(127000+5000, ENEMY_STRAIGHT, -100, 210, 5, RIGHT_MID_SPD, ENEMY_PROPERTY_1);
 this.AddCautionData(129000+5000-2100, 5.0, 330.0-20, 60*2);
 this.AddCautionData(129000+5000-2000, 640.0-64, 330.0-20, 60*2);
 this.AddEnemyDataListRelPos(129000+5000, ENEMY_CIRCLE_MOVE, 640, 330, 5,  SPECIAL1, ENEMY_PROPERTY_1);
 this.AddEnemyDataListRelPos(129000+5000, ENEMY_CIRCLE_MOVE, 0, 330, 5,  SPECIAL2, ENEMY_PROPERTY_1);
 this.AddCautionData(131000+5000-2100, 5.0, 110.0-20, 60*2);
 this.AddCautionData(131000+5000-2000, 640.0-64, 110.0-20, 60*2);
 this.AddEnemyDataListRelPos(131000+5000, ENEMY_STRAIGHT, 740, 110, 5, LEFT_MID_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListRelPos(131000+5000, ENEMY_STRAIGHT, -100, 110, 5, RIGHT_MID_SPD, ENEMY_PROPERTY_1);
 this.AddPlayerStopData(145000);
 this.AddCautionData(145100, 120.0-32, 5.0, 60*2);
 this.AddCautionData(145200, 520.0-32, 475.0-40, 60*2);
 this.AddEnemyDataListRelPos(147100, ENEMY_STRAIGHT, 120, -50, 5, BOT_MID_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListRelPos(147100, ENEMY_STRAIGHT_STRAIGHT, 520, 480, 1, TOP2_LEFT, ENEMY_PROPERTY_1);
 this.AddTimeStopData(147100, 147000);
 this.AddPlayerStopData(150000);
 this.AddCautionData(150100, 520.0-32, 5.0, 60*2);
 this.AddCautionData(150200, 120.0-32, 475.0-40, 60*2);
 this.AddEnemyDataListRelPos(153000, ENEMY_STRAIGHT, 520, -50, 5, BOT_MID_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListRelPos(153000, ENEMY_STRAIGHT_STRAIGHT, 120, 480, 1, TOP2_RIGHT, ENEMY_PROPERTY_1);
 this.AddTimeStopData(153000, 148000);
 this.AddWorningData(144000+10000);
 this.AddLoopSoundData(144500+10000, BGM_WARNING);
 this.AddEnemyDataListRelPos(147500+10000, BOSS1, 200, 120, 75, -1, ENEMY_PROPERTY_NORMAL); // v1.1.10：ボスの体力を 1.5 倍（原作は 50）
 this.AddLoopSoundData(147500+10000, BGM_GAME_PLAY_BOSS);
 this.AddItemDataListRelPos(0, 380, -615-400, ITEM_TYPE_RAND);
 this.AddItemDataListRelPos(0, 320, -1710-360, ITEM_TYPE_RAND);
 this.AddItemDataListRelPos(0, 320, -3715-330, ITEM_TYPE_RAND);
 this.AddWorldSpeedDataList(  0, SPEED_XA_YR, 0.0, 0.7);
 this.AddWorldSpeedDataList( 3000, SPEED_XA_YR, 0.0, 0.0);
 this.AddWorldSpeedDataList(35400, SPEED_XA_YA, 0.0, 0.0);
 this.AddWorldSpeedDataList(50000, SPEED_XA_YR, 0.0, 0.0);
 this.AddWorldSpeedDataList(66700, SPEED_XA_YA, 0.0, 0.0);
 this.AddWorldSpeedDataList(78300, SPEED_XA_YR, 0.0, 0.0);
 this.AddWorldSpeedDataList(96200, SPEED_XA_YA, 0.0, 0.0);
 this.AddWorldSpeedDataList(117000+6000, SPEED_XA_YR, 0.0, 0.0);
 this.AddWorldSpeedDataList(125600+6000, SPEED_XA_YA, 0.0, 0.0);
 this.AddWorldSpeedDataList(142100-4000, SPEED_XA_YR, 0.0, 0.0);
 this.AddNextStateList(idiv(LINE_2_2,2)+1, 123000);
 this.AddBonusZoneDataList(147500+10000);
};
EnemyManagerTask.prototype.ReadStageData3 = function () {
 const { ENEMY_PATTERN1, ENEMY_PATTERN2, ENEMY_PATTERN3, ENEMY_PATTERN4, ENEMY_STRAIGHT, ENEMY_SIN_MOVE, ENEMY_CIRCLE_MOVE, ENEMY_STRAIGHT_CIRCLE, ENEMY_STRAIGHT_STRAIGHT, ENEMY_SHOT, BOSS1, ENEMY_BULLET, MIDDLE_BOSS2, BOSS2, ENEMY_CIRCLE_TUTORIAL, SPEED_XA_YA, SPEED_XA_YR, SPEED_XR_YA, SPEED_XR_YR, CHASE_CAM } = EnemyManagerTask;

 this.AddLoopSoundData(0, BGM_GAME_PLAY2);
 this.AddEnemyDataListRelPos( 3000, ENEMY_STRAIGHT_STRAIGHT, 100, 480, 4, SPECIAL1, ENEMY_PROPERTY_1);
 this.AddEnemyDataListRelPos( 3000, ENEMY_STRAIGHT_STRAIGHT, 540, 480, 4, SPECIAL2, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 6000, ENEMY_STRAIGHT, 640, -1200, 4, LEFT_HI_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 6500, ENEMY_STRAIGHT, 760, -1400, 4, LEFT_HI_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 9000, ENEMY_STRAIGHT, 0, -1650, 4, RIGHT_MID_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 9500, ENEMY_STRAIGHT, 640, -1850, 4, LEFT_MID_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 10500, ENEMY_STRAIGHT, 220, -1300, 4, TOP_MID_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 15000, ENEMY_STRAIGHT, 0, -1650, 4, RIGHT_MID_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 15500, ENEMY_STRAIGHT, 640, -1850, 4, LEFT_MID_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 15500, ENEMY_STRAIGHT, 220, -2100, 4, BOT_LOW_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 22000, ENEMY_STRAIGHT, 640, -2300, 4, LEFT_HI_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 23000, ENEMY_STRAIGHT, 640, -2300, 4, LEFT_HI_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 24000, ENEMY_STRAIGHT, 640, -2300, 4, LEFT_HI_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 26000, ENEMY_STRAIGHT, 0, -2400, 4, RIGHT_HI_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 27000, ENEMY_STRAIGHT, 0, -2400, 4, RIGHT_HI_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 28000, ENEMY_STRAIGHT, 0, -2400, 4, RIGHT_HI_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 30000, ENEMY_STRAIGHT, 640, -2300, 4, LEFT_HI_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 30000, ENEMY_STRAIGHT, 0, -2400, 4, RIGHT_HI_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 31000, ENEMY_STRAIGHT, 640, -2300, 4, LEFT_HI_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 31000, ENEMY_STRAIGHT, 0, -2400, 4, RIGHT_HI_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 32000, ENEMY_STRAIGHT, 640, -2300, 4, LEFT_HI_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 32000, ENEMY_STRAIGHT, 0, -2400, 4, RIGHT_HI_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 35000, ENEMY_STRAIGHT, 320, -2600, 4, TOP_MAX_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 35400, ENEMY_STRAIGHT, 320, -2600, 4, TOP_MAX_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 35800, ENEMY_STRAIGHT, 320, -2600, 4, TOP_MAX_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 36600, ENEMY_STRAIGHT, 120, -2600, 4, TOP_MAX_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 37000, ENEMY_STRAIGHT, 120, -2600, 4, TOP_MAX_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListAbsPos( 37400, ENEMY_STRAIGHT, 120, -2600, 4, TOP_MAX_SPD, ENEMY_PROPERTY_1);
 this.AddEnemyDataListRelPos( 46600, MIDDLE_BOSS2, 320, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 46600, MIDDLE_BOSS2, 220, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 46600, MIDDLE_BOSS2, 420, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 48600, MIDDLE_BOSS2, 320, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 49600, MIDDLE_BOSS2, 220, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 49600, MIDDLE_BOSS2, 420, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 51600, MIDDLE_BOSS2, 220, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 52600, MIDDLE_BOSS2, 320, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 52600, MIDDLE_BOSS2, 420, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 54600, MIDDLE_BOSS2, 420, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 55600, MIDDLE_BOSS2, 220, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 55600, MIDDLE_BOSS2, 320, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 57600, MIDDLE_BOSS2, 220, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 57600, MIDDLE_BOSS2, 120, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 57600, MIDDLE_BOSS2, 320, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 59600, MIDDLE_BOSS2, 420, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 60600, MIDDLE_BOSS2, 320, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 60600, MIDDLE_BOSS2, 520, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 62600, MIDDLE_BOSS2, 220, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 63600, MIDDLE_BOSS2, 120, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 63600, MIDDLE_BOSS2, 320, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 65600, MIDDLE_BOSS2, 520, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 66600, MIDDLE_BOSS2, 320, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 67600, MIDDLE_BOSS2, 120, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 69600, MIDDLE_BOSS2, 120, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 70600, MIDDLE_BOSS2, 320, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 71600, MIDDLE_BOSS2, 520, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 73600, MIDDLE_BOSS2, 320, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 74600, MIDDLE_BOSS2, 220, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 74600, MIDDLE_BOSS2, 420, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 75600, MIDDLE_BOSS2, 120, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListRelPos( 75600, MIDDLE_BOSS2, 520, 640, 9, TOP_MAX_SPD, ENEMY_PROPERTY_2);
 this.AddEnemyDataListAbsPos( 82900, ENEMY_SHOT, 580, -13200, 5, LEFT_MID_SPD, ENEMY_PROPERTY_1); // v1.1.13：原作 81100（中ボス後の道のつなぎ直しで画面のはるか上に出て即座に消えていたため遅らせた）
 this.AddEnemyDataListAbsPos( 83400, ENEMY_SHOT, 480, -13400, 5, LEFT_MID_SPD, ENEMY_PROPERTY_1); // v1.1.13：原作 82100（中ボス後の道のつなぎ直しで画面のはるか上に出て即座に消えていたため遅らせた）
 this.AddEnemyDataListAbsPos( 85300, ENEMY_SHOT, 320, -13700, 3, BOT_LOW_SPD, ENEMY_PROPERTY_1); // v1.1.13：原作 84100（中ボス後の道のつなぎ直しで画面のはるか上に出て即座に消えていたため遅らせた）
 this.AddEnemyDataListAbsPos( 87700, ENEMY_SHOT, 60, -14200, 5, RIGHT_MID_SPD, ENEMY_PROPERTY_1); // v1.1.13：原作 86800（中ボス後の道のつなぎ直しで画面のはるか上に出て即座に消えていたため遅らせた）
 this.AddEnemyDataListAbsPos( 88700, ENEMY_SHOT, 160, -14400, 5, RIGHT_MID_SPD, ENEMY_PROPERTY_1); // v1.1.13：原作 87600（中ボス後の道のつなぎ直しで画面のはるか上に出て即座に消えていたため遅らせた）
 this.AddEnemyDataListAbsPos( 90600, ENEMY_SHOT, 320, -14700, 3, BOT_LOW_SPD, ENEMY_PROPERTY_1); // v1.1.13：原作 89100（中ボス後の道のつなぎ直しで画面のはるか上に出て即座に消えていたため遅らせた）
 this.AddEnemyDataListAbsPos( 93300, ENEMY_SHOT, 320, -15300, 8, SPECIAL1, ENEMY_PROPERTY_1); // v1.1.13：原作 92000。画面のはるか上で作られ即座に消えていたため、画面の少し上に来る時刻に遅らせた
 this.AddEnemyDataListAbsPos( 95900, ENEMY_SHOT, 320, -15800, 8, SPECIAL2, ENEMY_PROPERTY_1); // v1.1.13：原作 95000（同上）
 this.AddEnemyDataListAbsPos( 100300, ENEMY_STRAIGHT, 320, -16500, 40, -1, ENEMY_PROPERTY_3); // v1.1.13：原作 99000（同上） / v1.1.15：体力 2 倍
 this.AddEnemyDataListRelPos( 108000, ENEMY_STRAIGHT, 320, -100, 60, -1, ENEMY_PROPERTY_3); // v1.1.15：体力 2 倍（原作 30。大きさも体力に比例して 2 倍）
 this.AddEnemyDataListRelPos( 117000, ENEMY_STRAIGHT, 320, -100, 80, -1, ENEMY_PROPERTY_3); // v1.1.15：体力 2 倍（原作 40。大きさも体力に比例して 2 倍）
 this.AddEnemyDataListRelPos( 126000, ENEMY_STRAIGHT, 320, -100, 100, -1, ENEMY_PROPERTY_3); // v1.1.15：体力 2 倍（原作 50。大きさも体力に比例して 2 倍）
 this.AddWorningData(136500); // v1.1.16：原作 13000（並び順のため 126000 の直後、ボスの約14秒前に出ていた）。Stage1 と同じくボスの 3.5 秒前に
 this.AddLoopSoundData(137000, BGM_WARNING); // v1.1.16：原作 13500。WARNING に合わせて移動 / v1.1.27：曲を原作の BGM_RANK（ランキングの曲）から Stage1 と同じ BGM_WARNING に
 this.AddEnemyDataListRelPos( 140000, BOSS2, 620, -140, 400, SPECIAL1, ENEMY_PROPERTY_1);
 // v1.1.22：Stage2 にアイテム（撃つと取れる武器、Stage1 と同じ種類が順に変わるもの）を 3 個追加。レールの外に置く
 this.AddItemDataListAbsPos(0, 520, -4500, ITEM_TYPE_RAND);  // 中ボス区間の直前（T 45900 ごろ画面に入る）
 this.AddItemDataListAbsPos(0, 130, -12600, ITEM_TYPE_RAND); // 中ボス区間の直後（T 80400 ごろ）
 this.AddItemDataListAbsPos(0, 520, -16250, ITEM_TYPE_RAND); // ジグザグ区間の手前（T 99100 ごろ）
 // v1.1.15：ボス2は 1 体で登場して分裂するため、原作の 2 体目（20, -140, SPECIAL2）は出さない
 this.AddLoopSoundData(140000, BGM_GAME_PLAY_BOSS);
 this.AddNextStateList(idiv(LINE_3_1,2)+1, 78600);
 this.AddBonusZoneDataList(140000); // v1.1.11：原作は 131000 でボス（140000）より前にリザルトになっていたため、Stage1 と同じくボスの出現時刻に合わせる
 this.AddWorldSpeedDataList(    0, SPEED_XA_YR, 0.0, 0.0);
 this.AddWorldSpeedDataList(10400, SPEED_XA_YA, 0.0, 0.0);
 this.AddWorldSpeedDataList(16900, SPEED_XA_YR, 0.0, 0.0);
 this.AddWorldSpeedDataList(22200, SPEED_XA_YA, 0.0, 0.0);
 this.AddWorldSpeedDataList(32200, SPEED_XA_YR, 0.0, 0.0);
 this.AddWorldSpeedDataList(43700, SPEED_XA_YR, 0.0, 0.5);
 this.AddWorldSpeedDataList(44900, SPEED_XA_YR, 0.0, 1.0);
 this.AddWorldSpeedDataList(45600, SPEED_XA_YR, 0.0, 1.5);
 this.AddWorldSpeedDataList(46100, SPEED_XA_YR, 0.0, 2.0);
 this.AddWorldSpeedDataList(46350, SPEED_XA_YR, 0.0, 2.5);
 this.AddWorldSpeedDataList(46550, SPEED_XA_YR, 0.0, 0.0);
 this.AddWorldSpeedDataList(78200, SPEED_XA_YR, 0.0, -1.5);
 this.AddWorldSpeedDataList(83000, SPEED_XA_YR, 0.0, 0.0);
};
function ReadLineStage1() {
 AddLine(LINE_1_1, 320,700,2.0);
 AddLine(LINE_1_1, 320,100,3.0);
 AddLine(LINE_1_1, 100,99,3.0);
 AddLine(LINE_1_1, 100,-100,3.0);
 AddLine(LINE_1_1, 100,-300,3.0);
 AddLine(LINE_1_1, 540,-301,3.0);
 AddLine(LINE_1_1, 540,-500,2.0);
 AddLine(LINE_1_1, 540,-900,3.0);
 AddLine(LINE_1_1, 320,-901,3.0);
 AddLine(LINE_1_1, 320,-1200,3.0);
 AddLine(LINE_1_1, 320,-4500,3.0);
 AddLine(LINE_1_2, 320,-4600,2.0);
 AddLine(LINE_1_2, 320,-5000,1.0);
}
function ReadLineStage2() {
 AddLine(LINE_2_1, 320,700,2.0);
 AddLine(LINE_2_1, 320,500,1.0);
 AddLine(LINE_2_1, 100,499,2.0);
 AddLine(LINE_2_1, 100,300,1.0);
 AddLine(LINE_2_1, 540,299,2.5);
 AddLine(LINE_2_1, 540,100,1.0);
 AddLine(LINE_2_1, 100,99,4.0);
 AddLine(LINE_2_1, 100,-100,1.0);
 AddLine(LINE_2_1, 540,-101,1.0);
 AddLine(LINE_2_1, 540,-300,1.0);
 AddLine(LINE_2_1, 100,-301,2.0);
 AddLine(LINE_2_1, 100,-800,2.0);
 AddLine(LINE_2_1, 200,-801,1.0);
 AddLine(LINE_2_1, 200,-500,1.0);
 AddLine(LINE_2_1, 540,-501,1.0);
 AddLine(LINE_2_1, 540,-1000,2.0);
 AddLine(LINE_2_1, 530,-1010,2.0);
 AddLine(LINE_2_1, 510,-1030,2.0);
 AddLine(LINE_2_1, 450,-1050,2.0);
 AddLine(LINE_2_1, 320,-1070,2.0);
 AddLine(LINE_2_1, 190,-1090,2.0);
 AddLine(LINE_2_1, 130,-1110,2.0);
 AddLine(LINE_2_1, 110,-1130,2.0);
 AddLine(LINE_2_1, 100,-1150,2.0);
 AddLine(LINE_2_1, 110,-1170,2.0);
 AddLine(LINE_2_1, 130,-1190,2.0);
 AddLine(LINE_2_1, 190,-1210,2.0);
 AddLine(LINE_2_1, 320,-1230,2.0);
 AddLine(LINE_2_1, 450,-1250,2.0);
 AddLine(LINE_2_1, 510,-1270,2.0);
 AddLine(LINE_2_1, 530,-1290,2.0);
 AddLine(LINE_2_1, 540,-1310,2.0);
 AddLine(LINE_2_1, 530,-1330,2.0);
 AddLine(LINE_2_1, 510,-1340,2.0);
 AddLine(LINE_2_1, 450,-1370,2.0);
 AddLine(LINE_2_1, 320,-1390,2.0);
 AddLine(LINE_2_1, 190,-1410,2.0);
 AddLine(LINE_2_1, 130,-1430,2.0);
 AddLine(LINE_2_1, 110,-1450,2.0);
 AddLine(LINE_2_1, 100,-1470,2.0);
 AddLine(LINE_2_1, 100,-1870,2.0);
 AddLine(LINE_2_1, 540,-1871,2.0);
 AddLine(LINE_2_1, 540,-1570,2.0);
 AddLine(LINE_2_1, 130,-1571,2.0);
 AddLine(LINE_2_1, 130,-2270,2.0);
 AddLine(LINE_2_1, 320,-2271,2.0);
 AddLine(LINE_2_1, 320,-2670,2.0);
 AddLine(LINE_2_2, 320,-2500,2.0);
 AddLine(LINE_2_2, 320,-3382,2.0);
 AddLine(LINE_2_2, 281,-3387,2.0);
 AddLine(LINE_2_2, 245,-3402,2.0);
 AddLine(LINE_2_2, 214,-3426,2.0);
 AddLine(LINE_2_2, 190,-3457,2.0);
 AddLine(LINE_2_2, 175,-3493,2.0);
 AddLine(LINE_2_2, 170,-3532,2.0);
 AddLine(LINE_2_2, 175,-3571,2.0);
 AddLine(LINE_2_2, 190,-3607,2.0);
 AddLine(LINE_2_2, 214,-3638,2.0);
 AddLine(LINE_2_2, 245,-3662,2.0);
 AddLine(LINE_2_2, 281,-3677,2.0);
 AddLine(LINE_2_2, 320,-3682,2.0);
 AddLine(LINE_2_2, 359,-3677,2.0);
 AddLine(LINE_2_2, 395,-3662,2.0);
 AddLine(LINE_2_2, 426,-3638,2.0);
 AddLine(LINE_2_2, 450,-3607,2.0);
 AddLine(LINE_2_2, 465,-3571,2.0);
 AddLine(LINE_2_2, 470,-3532,2.0);
 AddLine(LINE_2_2, 465,-3493,2.0);
 AddLine(LINE_2_2, 450,-3457,2.0);
 AddLine(LINE_2_2, 426,-3426,2.0);
 AddLine(LINE_2_2, 395,-3402,2.0);
 AddLine(LINE_2_2, 359,-3387,2.0);
 AddLine(LINE_2_2, 320,-3382,2.0);
 AddLine(LINE_2_2, 281,-3387,2.0);
 AddLine(LINE_2_2, 245,-3402,2.0);
 AddLine(LINE_2_2, 214,-3426,2.0);
 AddLine(LINE_2_2, 190,-3457,2.0);
 AddLine(LINE_2_2, 175,-3493,2.0);
 AddLine(LINE_2_2, 170,-3532,2.0);
 AddLine(LINE_2_2, 175,-3571,2.0);
 AddLine(LINE_2_2, 190,-3607,2.0);
 AddLine(LINE_2_2, 214,-3638,2.0);
 AddLine(LINE_2_2, 245,-3662,2.0);
 AddLine(LINE_2_2, 281,-3677,2.0);
 AddLine(LINE_2_2, 320,-3682,2.0);
 AddLine(LINE_2_2, 320,-5000,1.0);
 AddLine(LINE_2_2, 540,-5001,1.0);
 AddLine(LINE_2_2, 540,-5400,1.0);
 AddLine(LINE_2_2, 140,-5401,1.0);
 AddLine(LINE_2_2, 140,-5800,1.0);
 AddLine(LINE_2_2, 540,-5801,1.0);
 AddLine(LINE_2_2, 540,-6200,1.0);
 AddLine(LINE_2_2, 140,-6201,1.0);
 AddLine(LINE_2_2, 140,-6600,1.0);
 AddLine(LINE_2_2, 540,-6601,1.0);
 AddLine(LINE_2_2, 540,-7000,1.0);
 AddLine(LINE_2_2, 140,-7001,1.0);
 AddLine(LINE_2_2, 140,-7400,1.0);
 AddLine(LINE_2_2, 540,-7401,1.0);
 AddLine(LINE_2_2, 540,-7800,1.0);
 AddLine(LINE_2_2, 140,-7801,1.0);
 AddLine(LINE_2_2, 140,-8200,1.0);
 AddLine(LINE_2_2, 540,-8201,1.0);
 AddLine(LINE_2_2, 540,-8600,1.0);
 AddLine(LINE_2_2, 140,-8601,1.0);
 AddLine(LINE_2_2, 140,-9000,1.0);
 AddLine(LINE_2_2, 540,-9001,1.0);
 AddLine(LINE_2_2, 540,-9400,1.0);
 AddLine(LINE_2_2, 140,-9801,1.0);
 AddLine(LINE_2_2, 140,-10200,1.0);
 AddLine(LINE_2_2, 540,-10201,1.0);
 AddLine(LINE_2_2, 540,-10600,1.0);
 AddLine(LINE_2_2, 140,-10601,1.0);
 AddLine(LINE_2_2, 140,-11000,1.0);
 AddLine(LINE_2_2, 320,-11001,1.0);
 AddLine(LINE_2_2, 320,-17000,1.0);
}
function ReadLineStage3() {
 AddLine(LINE_3_1, 320,700,2.0);
 AddLine(LINE_3_1, 320,500,3.0);
 AddLine(LINE_3_1, 320,  0,4.0);
 AddLine(LINE_3_1, 320,-1000,4.0);
 AddLine(LINE_3_1, 120,-1600,3.0);
 AddLine(LINE_3_1, 520,-1900,2.0);
 AddLine(LINE_3_1, 520,-1600,2.0);
 AddLine(LINE_3_1, 120,-1900,2.0);
 AddLine(LINE_3_1, 120,-2200,4.0);
 AddLine(LINE_3_1, 120,-2500,3.0);
 AddLine(LINE_3_1, 220,-2200,2.0);
 AddLine(LINE_3_1, 320,-2500,2.0);
 AddLine(LINE_3_1, 420,-2200,2.0);
 AddLine(LINE_3_1, 520,-2500,2.0);
 AddLine(LINE_3_1, 520,-2900,4.0);
 AddLine(LINE_3_1, 320,-2901,2.0);
 AddLine(LINE_3_1, 320,-3100,2.0);
 AddLine(LINE_3_1, 120,-3101,2.0);
 AddLine(LINE_3_1, 120,-3500,4.0);
 AddLine(LINE_3_1, 320,-3900,4.0);
 AddLine(LINE_3_1, 320,-5000,4.0);
 AddLine(LINE_3_1, 220,-5001,4.0);
 AddLine(LINE_3_1, 220,-6000,4.0);
 AddLine(LINE_3_1, 320,-6001,4.0);
 AddLine(LINE_3_1, 320,-7000,4.0);
 AddLine(LINE_3_1, 420,-7001,4.0);
 AddLine(LINE_3_1, 420,-8000,4.0);
 AddLine(LINE_3_1, 320,-8001,4.0);
 AddLine(LINE_3_1, 320,-9000,4.0);
 AddLine(LINE_3_1, 220,-9001,4.0);
 AddLine(LINE_3_1, 220,-10000,4.0);
 AddLine(LINE_3_1, 320,-10001,4.0);
 AddLine(LINE_3_1, 320,-11000,4.0);
 AddLine(LINE_3_1, 420,-11001,4.0);
 AddLine(LINE_3_1, 420,-12000,4.0);
 AddLine(LINE_3_1, 320,-12001,4.0);
 AddLine(LINE_3_2, 320,-12002,1.0);
 AddLine(LINE_3_2, 320,-13000,4.0);
 AddLine(LINE_3_2, 520,-13001,4.0);
 AddLine(LINE_3_2, 320,-13500,4.0);
 AddLine(LINE_3_2, 320,-14000,4.0);
 AddLine(LINE_3_2, 120,-14001,4.0);
 AddLine(LINE_3_2, 320,-14500,4.0);
 AddLine(LINE_3_2, 320,-15000,4.0);
 AddLine(LINE_3_2, 520,-15001,4.0);
 AddLine(LINE_3_2, 520,-15500,4.0);
 AddLine(LINE_3_2, 120,-15501,4.0);
 AddLine(LINE_3_2, 120,-16000,4.0);
 AddLine(LINE_3_2, 320,-16001,4.0);
 AddLine(LINE_3_2, 320,-16500,2.0);
 AddLine(LINE_3_2, 220,-16600,2.0);
 AddLine(LINE_3_2, 420,-16700,2.0);
 AddLine(LINE_3_2, 220,-16800,2.0);
 AddLine(LINE_3_2, 420,-16900,2.0);
 AddLine(LINE_3_2, 220,-17000,2.0);
 AddLine(LINE_3_2, 520,-17100,2.0);
 AddLine(LINE_3_2, 120,-17200,2.0);
 AddLine(LINE_3_2, 520,-17300,2.0);
 AddLine(LINE_3_2, 120,-17400,2.0);
 AddLine(LINE_3_2, 520,-17450,2.0);
 AddLine(LINE_3_2, 220,-17500,2.0);
 AddLine(LINE_3_2, 420,-17550,2.0);
 AddLine(LINE_3_2, 220,-17600,2.0);
 AddLine(LINE_3_2, 420,-17650,2.0);
 AddLine(LINE_3_2, 220,-17700,2.0);
 AddLine(LINE_3_2, 320,-17750,2.0);
 AddLine(LINE_3_2, 320,-18000,4.0);
 AddLine(LINE_3_2, 320,-36000,2.0);
}


/* v1.1.49：バリアゲージが 0 になって回復中（BARRIER_FORCE_OFF、満タンまで使えない）の表示
   ・ゲージのひび：ゲージの枠いっぱいに、決まった形の割れ目（暗い線＋明るい縁）を描く。c＝描画先の 2D コンテキスト
   ・×印：回復中にバリアの入力があったとき、自機の上に赤い×（黒い縁取り）を点滅させて描く */
const BARRIER_CRACKS = [
  [[0.00, 0.30], [0.07, 0.55], [0.12, 0.42], [0.19, 0.80], [0.24, 1.00]],
  [[0.30, 0.00], [0.34, 0.35], [0.41, 0.25], [0.45, 0.70], [0.52, 0.55], [0.56, 1.00]],
  [[0.45, 0.70], [0.49, 1.00]],
  [[0.66, 0.00], [0.70, 0.45], [0.77, 0.30], [0.82, 0.75], [0.88, 0.60], [0.93, 1.00]],
  [[0.77, 0.30], [0.85, 0.20], [1.00, 0.35]],
];
function drawBarrierCrack(c, x, y, w, h) {
  c.save(); c.lineJoin = 'miter'; c.lineCap = 'butt';
  const path = pts => { c.beginPath(); pts.forEach(([u, v], i) => (i ? c.lineTo : c.moveTo).call(c, x + u * w, y + v * h)); c.stroke(); };
  const lw = h >= 12 ? 1.5 : 0.6;
  c.strokeStyle = 'rgba(0,0,0,0.85)'; c.lineWidth = lw * 3; BARRIER_CRACKS.forEach(path);
  c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = lw; BARRIER_CRACKS.forEach(path);
  c.restore();
}
function drawBarrierDeny(sx, sy) {
  if (Math.floor(performance.now() / 120) % 2) return;
  const r = 11; ctx.save(); ctx.lineCap = 'round';
  for (const [col, lw] of [['#000000', 8], ['#ff3030', 4]]) {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
    ctx.moveTo(sx - r, sy - r); ctx.lineTo(sx + r, sy + r); ctx.moveTo(sx + r, sy - r); ctx.lineTo(sx - r, sy + r); ctx.stroke();
  }
  ctx.restore();
}
/* =========================================================
   v1.1.46：Stage3（試作）レール切り替え
   ・道中：分岐の手前にある切り替えポインタを撃つたびに、分岐の向き（左／右）が切り替わる。
     自機が分岐点を過ぎると切り替えられない。撃ってから S3_POINTER_COOL フレームは反応しない（常に撃っているため）。
   ・ボス戦：2 本のレールが並走し、隣のレールにポインタが流れてくる。撃つとそのレールへ横に滑らかに移る。
   ・敵とアイテムの一部は、時刻ではなく位置（画面の上端が届いたとき）で出す（ルートによって通る時刻が違うため）。
     選ばなかったルートの敵は出さない（画面外で消えてコンボが切れるのを防ぐ）。
   ========================================================= */
const S3_POINTER_SIZE = 22, S3_POINTER_COOL = 30, S3_RAIL_GAP = 100, S3_SWITCH_FRAMES = 30, S3_SPLIT_LEN = 150;
const S3_NARROW_HALF = 110; // v1.1.53：狭い分岐のレールは中央 ±110（v1.1.52 は ±80 で、選ばなかった側のアイテムまで取れた）
// v1.1.56：中ボスの定数は「中ボス（紫のライン）」の区画（S3_ZONE_*）
const S3_ROUTE_SPEED = 2.5; // v1.1.49 まで 4.0。v1.1.50：3.0。v1.1.54：2.5（全体を通して速いため）
const S3_BOSS_POINTER_INTERVAL = 150, S3_BOSS_POINTER_VY = 1.2;
let g_s3 = null;
function stage3Reset() {
  const P = (x, y, sp) => ({ x, y, sp }), c = (...pts) => ({ c: pts }), V = S3_ROUTE_SPEED, W = S3_NARROW_HALF;
  // 狭い分岐（すぐ合流、隣のルートが見える）：分岐点 yJ、レールは x 320±W、len は真っすぐな区間の長さ
  const N = (yJ, sel, len = 600) => ({ p: { x: 410, y: yJ - 80 }, sel, alts: [-1, 1].map(d =>
    [P(320 + d * W, yJ - 250, V), P(320 + d * W, yJ - 250 - len, V), P(320, yJ - 450 - len, V)]) });
  // 広い分岐（画面の外まで離れる別ルート）：左 x -260／右 x 900、分岐点から 2900 で合流
  const Wd = (yJ, sel) => ({ p: { x: 410, y: yJ - 80 }, sel, alts: [-1, 1].map(d =>
    [P(320 + d * 200, yJ - 250, V), P(320 + d * 580, yJ - 600, V), P(320 + d * 580, yJ - 2300, V), P(320 + d * 200, yJ - 2700, V), P(320, yJ - 2900, V)]) });
  g_s3 = {
    pieces: [
      // v1.1.55：分岐を間引いて道中を約 150 秒に。狭い → 広い → 狭い → 中ボス（二重の円）→ 狭い → 広い → ボス
      c(P(320, 700, 2.0), P(320, 500, 3.0), P(320, 0, V), P(320, -1400, V)),
      N(-1400, 0),        // 分岐A（狭い）：左＝障害物の奥にボム、右＝横切る敵
      c(P(320, -2900, V)),
      Wd(-2900, 0),       // 分岐B（広い）：左＝敵の群れとアイテム、右＝障害物
      c(P(320, -6300, V)),
      N(-6300, 0, 700),   // 分岐C（狭い）：左＝障害物、右＝左右から敵の群れ
      c(P(320, -7700, V)),
      // 中ボス（v1.1.56）：画面が止まり、自機は画面の中央で止まる。紫のラインの分かれ目のポインタを撃って、ピンクの敵の通り道を変える
      { zone: { cx: 320, cy: -8070 } },
      c(P(320, -8700, V)),
      N(-8700, 1),        // 分岐D（狭い）：左＝弾を撃つ敵、右＝障害物の奥に武器
      c(P(320, -10200, V)),
      Wd(-10200, 0),      // 分岐E（広い）：左＝敵の群れと 1UP、右＝障害物
      c(P(320, -13800, V)),
    ],
    branches: [], pointers: [], rail: { off: 0, target: 0, spd: 0 }, split: null, ptrCount: 0, zone: null
  };
  stage3Flatten();
  // ボス区間（後半）：最初の点は前半の終点に平行移動される（EnemyManagerTask の m_nextTime の処理）
  AddLine(LINE_4_2, 320, -13800, 1.0); AddLine(LINE_4_2, 320, -73800, 1.0);
}
// 分岐の選択に合わせて前半のルート（LINE_4_1）を作り直す。分岐点より前の点は変わらないので、自機の進み具合（添字）はそのまま使える
function stage3Flatten() {
  const pts = [], sps = []; g_s3.branches = [];
  for (const pc of g_s3.pieces) {
    if (pc.c) { for (const q of pc.c) { pts.push({ x: q.x, y: q.y }); sps.push(q.sp); } continue; }
    if (pc.zone) { // v1.1.56：中ボス。入口（中心の S3_ZONE_APPROACH 下）と中心の 2 点。入口に着くと画面が止まり、中心で敵の波が終わるまで止まる（stage3OrbitStep）
      const z = pc.zone; z.entryIdx = pts.length; z.centerIdx = pts.length + 1; g_s3.zone = z;
      pts.push({ x: z.cx, y: z.cy + S3_ZONE_APPROACH }, { x: z.cx, y: z.cy }); sps.push(S3_ROUTE_SPEED, S3_ROUTE_SPEED); continue;
    }
    pc.jIdx = pts.length - 1; pc.cool = pc.cool || 0; pc.flash = pc.flash || 0; g_s3.branches.push(pc);
    for (const q of pc.alts[pc.sel]) { pts.push({ x: q.x, y: q.y }); sps.push(q.sp); }
  }
  g_LinePosList[LINE_4_1] = pts; g_lineSpeedList[LINE_4_1] = sps;
}
// 分岐がまだ切り替えられるか（自機が分岐点に着く前）
function stage3BranchActive(pc) { return g_lineCount === LINE_4_1 && g_LinePosListIt[LINE_4_1] <= pc.jIdx; }
function stage3PtrObj(x, y) { return { m_pos: { x, y }, GetPosition() { return { x, y }; }, GetSize() { return S3_POINTER_SIZE; } }; }
function stage3OnScreen(x, y, m) { const sx = x - g_worldPos.x, sy = y - g_worldPos.y; return sx > -m && sx < WINDOW_WIDTH + m && sy > -m && sy < WINDOW_HEIGHT + m; }
function stage3RailOff() { return g_s3 && g_lineCount === LINE_4_2 ? g_s3.rail.off : 0; }
function stage3RailX(side) { return g_s3.split.x + side * S3_RAIL_GAP; } // side：-1＝左、1＝右（ワールド座標）
function stage3PlayerSide() { return g_s3 && g_s3.rail.target < 0 ? -1 : 1; }
// 自機の横移動（PlayerCannon.UpdatePos から毎フレーム）
function stage3RailStep(c) {
  if (!g_s3 || g_lineCount !== LINE_4_2 || GetPauseFlag()) return;
  const r = g_s3.rail;
  if (g_bonusFlag) { r.off = r.target = 0; g_s3.pointers = []; return; } // ボーナスの開始時に自機は中央へ置き直される（フェード中）ので、ずれだけ消す
  if (r.off === r.target) return;
  const d = r.target - r.off, st = r.spd * GetTimeRate(), mv = Math.abs(d) <= st ? d : Math.sign(d) * st;
  r.off += mv; c.m_position.x += mv;
}
function stage3Switch() {
  const r = g_s3.rail; r.target = -r.target; r.spd = S3_RAIL_GAP * 2 / S3_SWITCH_FRAMES; g_s3.pointers = []; g_s3.ptrCount = 0;
  SETask.PlaySE(SE_SELECT);
}
// 隣のレールの画面の上からポインタを流す。now＝true は画面の中（ボスが攻撃を予告したとき、ポインタが無ければすぐ出す）
function stage3SpawnPointer(now) {
  if (!g_s3 || !g_s3.split || g_s3.pointers.length || g_bonusFlag) return;
  const r = g_s3.rail; if (r.off !== r.target || r.target === 0) return;
  g_s3.pointers.push({ x: stage3RailX(-stage3PlayerSide()), y: g_worldPos.y + (now ? 60 : -30), flash: 0 });
  g_s3.ptrCount = 0;
}
function stage3Exec(mgr) {
  if (!g_s3 || idiv(g_lineCount, 2) !== 3 || GetPauseFlag()) return;
  const tr = GetTimeRate();
  for (const pc of g_s3.branches) { if (pc.cool > 0) pc.cool -= tr; if (pc.flash > 0) pc.flash--; }
  // 位置で出す敵・アイテム
  if (g_lineCount === LINE_4_1 && (g_gameState === STATE_GO || g_gameState === STATE_PLAY)) {
    const YL = mgr.m_s3YList, M = EnemyManagerTask;
    while (mgr.m_s3YIt < YL.length && g_worldPos.y <= YL[mgr.m_s3YIt].trig) {
      const d = YL[mgr.m_s3YIt++], sx = d.x - g_worldPos.x;
      if (d.route ? g_s3.branches[d.route[0]].sel !== d.route[1] : (sx < -300 || sx > WINDOW_WIDTH + 300)) continue; // 選ばなかったルート（v1.1.51：広い分岐は向きで判断）
      if (d.item != null) { ItemTask.MakeItem(d.x, d.y, d.item, false); continue; }
      switch (d.number) {
        case M.ENEMY_STRAIGHT: new Enemy1(d.x, d.y, d.life, d.type, d.prop); break;
        case M.ENEMY_BULLET: new Enemy10(d.x, d.y, d.life, d.type, d.prop); break;
      }
    }
  }
  // ボスの 2 本のレール
  if (g_lineCount === LINE_4_2 && (g_bonusFlag || g_bonusSpeedFlag)) g_s3.pointers = []; // ボスを倒した後はポインタを出さない
  else if (g_lineCount === LINE_4_2) {
    if (!g_s3.split) {
      const L0 = g_LinePosList[LINE_4_2][0];
      g_s3.split = { x: L0.x, y: L0.y }; g_s3.rail.target = -S3_RAIL_GAP; g_s3.rail.spd = S3_RAIL_GAP / S3_SPLIT_LEN; // 分かれ目から左のレールへ
    }
    if (g_gameState === STATE_PLAY && ++g_s3.ptrCount >= S3_BOSS_POINTER_INTERVAL) stage3SpawnPointer(false);
    for (const p of g_s3.pointers) { p.y += S3_BOSS_POINTER_VY * tr; if (p.flash > 0) p.flash--; }
    g_s3.pointers = g_s3.pointers.filter(p => p.y - g_worldPos.y < WINDOW_HEIGHT + 40);
  }
}
function stage3CollisionPointers(pbl) {
  if (!g_s3 || idiv(g_lineCount, 2) !== 3 || g_bonusFlag) return;
  for (const pc of g_s3.branches) {
    if (!stage3BranchActive(pc) || pc.cool > 0 || !stage3OnScreen(pc.p.x, pc.p.y, 0)) continue;
    const it = stage3PtrObj(pc.p.x, pc.p.y);
    for (const b of pbl().slice()) if (!b._deleted && b.CollisionItem(it)) {
      pc.sel ^= 1; pc.cool = S3_POINTER_COOL; pc.flash = 12; stage3Flatten(); SETask.PlaySE(SE_SELECT); break;
    }
  }
  stage3ZoneCollision(pbl); // v1.1.56：中ボスの紫のラインの分かれ目のポインタ
  for (const p of g_s3.pointers) {
    if (!stage3OnScreen(p.x, p.y, 0)) continue;
    const it = stage3PtrObj(p.x, p.y);
    for (const b of pbl().slice()) if (!b._deleted && b.CollisionItem(it)) { stage3Switch(); return; }
  }
}
// ポインタの絵（仮）：紺の角丸の札に水色の枠と矢印。dir＝矢印の向き（ラジアン、0＝右）。active＝false は暗く
function stage3DrawPointer(sx, sy, dir, active, flash) {
  const t = performance.now() / 1000, s = S3_POINTER_SIZE;
  ctx.save(); ctx.translate(sx, sy); ctx.globalAlpha = active ? 1 : 0.35;
  if (active) { ctx.strokeStyle = 'rgba(80,220,255,' + (0.5 + 0.4 * Math.sin(t * 6)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, s + 6 + 3 * Math.sin(t * 6), 0, Math.PI * 2); ctx.stroke(); }
  const r = 6; ctx.beginPath();
  ctx.moveTo(-s + r, -s); ctx.lineTo(s - r, -s); ctx.quadraticCurveTo(s, -s, s, -s + r); ctx.lineTo(s, s - r); ctx.quadraticCurveTo(s, s, s - r, s);
  ctx.lineTo(-s + r, s); ctx.quadraticCurveTo(-s, s, -s, s - r); ctx.lineTo(-s, -s + r); ctx.quadraticCurveTo(-s, -s, -s + r, -s); ctx.closePath();
  ctx.fillStyle = flash > 0 ? '#ffffff' : '#10204a'; ctx.fill(); ctx.strokeStyle = '#50dcff'; ctx.lineWidth = 3; ctx.stroke();
  ctx.rotate(dir); ctx.fillStyle = flash > 0 ? '#10204a' : '#ffe040';
  ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(0, -12); ctx.lineTo(0, -5); ctx.lineTo(-13, -5); ctx.lineTo(-13, 5); ctx.lineTo(0, 5); ctx.lineTo(0, 12); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function stage3RenderRails() {
  if (!g_s3) return;
  const wx = g_worldPos.x, wy = g_worldPos.y;
  // 道中：選ばれていない側を暗く描き、分岐点の前ならポインタを描く（選ばれている側は通常のラインの描画で黄色）
  if (g_lineCount === LINE_4_1) {
    for (const pc of g_s3.branches) {
      const J = g_LinePosList[LINE_4_1][pc.jIdx], alt = pc.alts[pc.sel ^ 1];
      SetDrawBlendMode(DX_BLENDMODE_ALPHA, 110);
      let a = J; for (const q of alt) { DrawLine(a.x - wx, a.y - wy, q.x - wx, q.y - wy, 0xFFFF00, LINE_SIZE); a = q; }
      SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
      if (stage3BranchActive(pc)) stage3DrawPointer(pc.p.x - wx, pc.p.y - wy, pc.sel ? -M_PI / 4 : -M_PI * 3 / 4, pc.cool <= 0, pc.flash);
    }
  }
  // ボス：分かれ目から 2 本のレール
  if (g_lineCount === LINE_4_2 && g_s3.split) {
    const S = g_s3.split, top = wy - 20, side = stage3PlayerSide();
    SetDrawBlendMode(DX_BLENDMODE_ALPHA, 230);
    for (const sd of [-1, 1]) {
      const x = stage3RailX(sd), y1 = S.y - S3_SPLIT_LEN;
      DrawLine(S.x - wx, S.y - wy, x - wx, y1 - wy, 0xFFFF00, LINE_SIZE);
      DrawLine(x - wx, y1 - wy, x - wx, top - wy, 0xFFFF00, sd === side ? LINE_SIZE + 1 : LINE_SIZE);
    }
    SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
    for (const p of g_s3.pointers) stage3DrawPointer(p.x - wx, p.y - wy, p.x < stage3RailX(0) ? M_PI : 0, true, p.flash); // 矢印は移る先（ポインタのあるレール）の向き
  }
}

/* v1.1.56：Stage3 の中ボス（紫のライン）。v1.1.53〜55 の二重の円から作り直し
   ・自機がルートの入口に着くと画面が止まり、自機は画面の中央（ゾーンの中心）まで進んで止まる。
   ・敵の通り道（Stage2 と同じ紫のライン）が波ごとに出る。ラインは画面の端から分かれ目まで来て、
     「自機に当たる道（中央を通る）」と「外れる道」に分かれる。分かれ目のポインタを撃つたびに向きが切り替わる（そのまま残る）。
   ・波は S3_ZONE_WAVES 個。初期の向きが「当たる道」の波（動かさないと直撃）と「外れる道」の波（動かすと直撃）を交互に。
   ・ピンクの敵（Enemy15、体力 9）は 1 波 S3_ZONE_PER_WAVE 体。撃って倒せる。道の終わり（画面の外）まで行ったら消える（コンボは切れない）。
   ・全部の敵が通り過ぎるか倒されたら、自機は上へ進み、画面はもとの高さへ戻る。 */
const S3_ZONE_APPROACH = 190, S3_ZONE_WAVES = 6, S3_ZONE_PER_WAVE = 5, S3_ZONE_WAVE_GAP = 300, S3_ZONE_E_GAP = 40, S3_ZONE_E_V = 1.6, S3_ZONE_PREVIEW = 90;
// ラインの形（自機＝ゾーンの中心 (0,0) からの相対座標）。in＝入ってくる道（最後の点が分かれ目）、hit＝中央を通る道、miss＝外れる道、hitFirst＝初期の向きが当たる道か
const S3_ZONE_LINES = [
  { in: [[0, -300], [0, -170]], hit: [[0, 0], [0, 300]], miss: [[240, -120], [400, -120]], hitFirst: true },
  { in: [[-380, -120], [-170, -120]], hit: [[0, 0], [170, 120], [380, 270]], miss: [[-170, -300]], hitFirst: false },
  { in: [[380, 0], [180, 0]], hit: [[0, 0], [-380, 0]], miss: [[180, 300]], hitFirst: true },
  { in: [[-220, 300], [-220, 100]], hit: [[0, 0], [220, -100], [380, -175]], miss: [[-380, 100]], hitFirst: false },
  { in: [[380, -220], [170, -150]], hit: [[0, 0], [-170, 150], [-380, 300]], miss: [[170, -300]], hitFirst: true },
  { in: [[0, 300], [0, 170]], hit: [[0, 0], [0, -300]], miss: [[240, 170], [400, 170]], hitFirst: false },
];
function stage3ZoneActive() { const z = g_s3 && g_s3.zone; return !!(z && z.phase && z.phase !== 'done'); }
function stage3ZoneLine(z, k) { return z.lines[k]; }
function stage3ZoneWorld(z, p) { return { x: z.cx + p[0], y: z.cy + p[1] }; }
// 自機の移動（PlayerCannon.UpdatePos から、通常の移動の前）。ゾーンの間は true を返す
function stage3OrbitStep(c) {
  const z = g_s3 && g_s3.zone;
  if (z && z.recenter && g_lineCount === LINE_4_1 && !GetPauseFlag()) { // v1.1.54：抜けた後、画面を少しずつ上へ戻す
    const d = z.camOff - (c.m_position.y - g_worldPos.y);
    if (d <= 0.5) z.recenter = false; else g_worldPos.y -= Math.min(d, Math.max(1.5, d * 0.025)) * g_timeRate;
  }
  if (!z || g_lineCount !== LINE_4_1 || z.phase === 'done') return false;
  if (!z.phase) {
    if (g_LinePosListIt[LINE_4_1] !== z.centerIdx) return false; // 入口に着いた（次の目標が中心になった）ら始める
    z.phase = 'approach'; z.camOff = c.m_position.y - g_worldPos.y; z.t = 0;
    z.lines = S3_ZONE_LINES.map((d, k) => ({ d, k, sel: 0, cool: 0, flash: 0, spawned: 0, start: 60 + k * S3_ZONE_WAVE_GAP }));
    // sel：0＝初期の向き、1＝切り替えた向き。当たる道かどうかは stage3ZoneHits で判断
  }
  g_playerSpeed = { x: 0, y: 0 }; c.m_velocity = { x: 0, y: 0 };
  if (GetPauseFlag()) return true;
  const tr = g_timeRate;
  if (z.phase === 'approach') { // 画面は止めたまま、自機だけ中心へ
    c.m_angleForward = -M_PI / 2; c.m_position.y -= S3_ROUTE_SPEED * tr;
    if (c.m_position.y <= z.cy) { c.m_position.x = z.cx; c.m_position.y = z.cy; z.phase = 'play'; }
    return true;
  }
  if (g_gameState !== STATE_PLAY) return true;
  z.t += tr;
  let total = 0;
  for (const L of z.lines) {
    if (L.cool > 0) L.cool -= tr; if (L.flash > 0) L.flash--;
    while (L.spawned < S3_ZONE_PER_WAVE && z.t >= L.start + L.spawned * S3_ZONE_E_GAP) { new Enemy15(z, L, 9); L.spawned++; }
    total += L.spawned;
  }
  if (total >= S3_ZONE_WAVES * S3_ZONE_PER_WAVE && Enemy.GetEnemyTotal() === 0) { // 全部通り過ぎるか倒された
    z.phase = 'done'; z.recenter = true;
    g_LinePosListIt[LINE_4_1] = z.centerIdx + 1; g_lineSpeedListIt[LINE_4_1] = z.centerIdx + 1;
    c.m_speed = lineSpeed(LINE_4_1); const np = linePos(LINE_4_1);
    c.m_angleForward = atan2(np.y - c.m_position.y, np.x - c.m_position.x);
    return false;
  }
  return true;
}
function stage3ZoneHits(L) { return (L.sel === 0) === L.d.hitFirst; } // いまの向きが自機に当たる道か
// ラインを見せる期間：最初の敵の S3_ZONE_PREVIEW 前から、その波の敵がいなくなるまで
function stage3ZoneLineVisible(z, L) {
  if (z.t < L.start - S3_ZONE_PREVIEW) return false;
  if (L.spawned < S3_ZONE_PER_WAVE) return true;
  return Enemy.GetEnemyList().some(e => e instanceof Enemy15 && e.m_line === L && e.m_deathCount === -1);
}
// ポインタの位置：分かれ目から中心と反対側へ 44
function stage3ZonePtrPos(z, L) {
  const j = L.d.in[L.d.in.length - 1], n = Math.hypot(j[0], j[1]) || 1;
  return stage3ZoneWorld(z, [j[0] + j[0] / n * 44, j[1] + j[1] / n * 44]);
}
function stage3ZoneCollision(pbl) {
  const z = g_s3.zone; if (!z || z.phase !== 'play') return;
  for (const L of z.lines) {
    if (L.cool > 0 || !stage3ZoneLineVisible(z, L)) continue;
    const p = stage3ZonePtrPos(z, L), it = stage3PtrObj(p.x, p.y);
    for (const b of pbl().slice()) if (!b._deleted && b.CollisionItem(it)) { L.sel ^= 1; L.cool = S3_POINTER_COOL; L.flash = 12; SETask.PlaySE(SE_SELECT); break; }
  }
}
function stage3RenderZone() {
  const z = g_s3 && g_s3.zone; if (!z || g_lineCount !== LINE_4_1 || z.phase !== 'play') return;
  const wx = g_worldPos.x, wy = g_worldPos.y, S = p => [z.cx + p[0] - wx, z.cy + p[1] - wy];
  const poly = (pts, alpha) => {
    SetDrawBlendMode(DX_BLENDMODE_ALPHA, alpha);
    for (let i = 0; i + 1 < pts.length; i++) { const a = S(pts[i]), b = S(pts[i + 1]); DrawLine(a[0], a[1], b[0], b[1], 0xff00ff, 2); }
    for (const p of pts) { const a = S(p); DrawCircle(a[0], a[1], 5, 0xff00ff, true); }
  };
  for (const L of z.lines) {
    if (!stage3ZoneLineVisible(z, L)) continue;
    const j = L.d.in[L.d.in.length - 1], hit = stage3ZoneHits(L);
    const on = hit ? L.d.hit : L.d.miss, off = hit ? L.d.miss : L.d.hit;
    poly(L.d.in, 255); poly([j, ...off], 70); poly([j, ...on], 255);
    SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
    const p = stage3ZonePtrPos(z, L), n = on[0];
    stage3DrawPointer(p.x - wx, p.y - wy, atan2(n[1] - j[1], n[0] - j[0]), L.cool <= 0, L.flash); // 矢印は今の向き
  }
}
// ピンクの敵（中ボス）：紫のラインに沿って進む。分かれ目でそのときの向きの道へ。道の終わりで消える（コンボは切れない）
class Enemy15 extends Enemy {
  constructor(z, L, life) {
    super(); this.m_life = life; this.m_size = 30; this.m_enemyType = -1; this.m_enemyProperty = ENEMY_PROPERTY_2;
    this.m_z = z; this.m_line = L; this.m_pts = L.d.in.map(p => stage3ZoneWorld(z, p)); this.m_i = 1; this.m_branched = false;
    const p0 = this.m_pts[0]; this.m_position.x = p0.x; this.m_position.y = p0.y;
  }
  Exec() {
    if (enemyDeathStep(this)) return;
    let step = S3_ZONE_E_V * GetTimeRate();
    while (step > 0) {
      if (this.m_i >= this.m_pts.length) {
        if (this.m_branched) { this.destroy(); return; } // 道の終わり（画面の外）
        const L = this.m_line, hit = stage3ZoneHits(L); this.m_branched = true;
        for (const p of (hit ? L.d.hit : L.d.miss)) this.m_pts.push(stage3ZoneWorld(this.m_z, p));
      }
      const t = this.m_pts[this.m_i], dx = t.x - this.m_position.x, dy = t.y - this.m_position.y, d = Math.hypot(dx, dy);
      if (d <= step) { this.m_position.x = t.x; this.m_position.y = t.y; step -= d; this.m_i++; }
      else { this.m_position.x += dx / d * step; this.m_position.y += dy / d * step; this.m_angle = atan2(dy, dx) + ANGLE_RIGHT; step = 0; }
    }
  }
  Render(res) { enemyStdRender(this, res, ENEMY_MIDDLE); }
}

// Stage3 の仮ボス（攻撃の形を試すためのもの。v1.1.47：絵は素材パック v6 の SN-4 スナイパー・ダイヤ）
// 自機のいるレールの真上に移って予告（赤い帯）→ そのレールに弾を連射 → 中央に戻って自機狙いの 3 方向弾（v1.1.48：体力が半分以下のときだけ）を繰り返す。v1.1.49：2 回に 1 回は連射の後に近づいてとどまる
class Enemy14 extends Enemy {
  constructor(posX, posY, life, type, prop) {
    super(); this.m_position.x = posX; this.m_position.y = posY; this.m_life = life; this.m_size = 48; this.m_enemyType = type; this.m_enemyProperty = prop;
    this.m_collisionFlagPlayer = false; this.m_step = 0; this.m_count = 0;
    this.m_sx = posX - g_worldPos.x; this.m_sy = posY - g_worldPos.y; this.m_fromX = this.m_sx; this.m_tx = this.m_sx; this.m_side = 0; this.m_shots = 0;
    this.m_maxLife = life; // v1.1.48：3 方向弾は体力が半分以下になってから
    this.m_cycle = 0; this.m_fromY = this.m_sy;
    this.m_rage = false; this.m_rageFx = 0; // v1.1.51：体力が半分以下になったら色を変える（3 方向弾を撃ち始める合図） // v1.1.49：2 回に 1 回、連射の後に近づく（射程の短い武器でも届くように）
  }
  railSX(side) { return g_s3 && g_s3.split ? stage3RailX(side) - g_worldPos.x : 320 + side * S3_RAIL_GAP; }
  Exec() {
    if (enemyDeathStep(this)) return;
    const tr = GetTimeRate(); this.m_count += tr;
    if (!this.m_rage && this.m_life <= this.m_maxLife / 2) { this.m_rage = true; this.m_rageFx = 45; SETask.PlaySE(SE_DEATH_ENEMY); }
    if (this.m_rageFx > 0) this.m_rageFx -= tr;
    const move = (to, n) => { const k = Math.min(1, this.m_count / n); this.m_sx = this.m_fromX + (to - this.m_fromX) * (1 - (1 - k) * (1 - k)); return k >= 1; };
    const moveY = (to, n) => { const k = Math.min(1, this.m_count / n); this.m_sy = this.m_fromY + (to - this.m_fromY) * (1 - (1 - k) * (1 - k)); return k >= 1; };
    const after = () => (this.m_life <= this.m_maxLife / 2 ? 5 : 1); // 中央に戻った後：体力が半分以下なら 3 方向弾
    switch (this.m_step) {
      case 0: this.m_sy += 2.5 * tr; if (this.m_sy >= 90) { this.m_sy = 90; this.next(1); } break;             // 登場
      case 1: if (this.m_count <= tr) { this.m_side = stage3PlayerSide(); this.m_cycle++; } if (move(this.railSX(this.m_side), 40)) { this.next(2); stage3SpawnPointer(true); } break; // 自機のレールの上へ
      case 2: this.m_sx = this.railSX(this.m_side); if (this.m_count >= 70) { this.next(3); this.m_shots = 0; } break; // 予告
      case 3:
        this.m_sx = this.railSX(this.m_side);
        if (this.m_count >= 4) { this.m_count = 0; new EnemyBulletNormal({ x: this.m_position.x, y: this.m_position.y + 40 }, M_PI, 0); if (++this.m_shots >= 18) this.next(this.m_cycle % 2 === 0 ? 6 : 4); } // v1.1.49：偶数回目は近づく
        break;
      case 4: if (move(320, 30)) { this.next(after()); this.m_shots = 0; } break; // 中央へ。v1.1.48：体力が半分より多いうちは 3 方向弾を撃たずに次の予告へ
      // v1.1.49：近づく（2 本のレールの間を画面の y 240 まで降りる。自機との距離は約 200 で、射程 250 の武器でも届く）→ 2.5 秒とどまる → 戻る
      case 6: { const a = move(320, 60), b = moveY(240, 60); if (a && b) this.next(7); break; }
      case 7: this.m_sx = 320 + 24 * sin(this.m_count * 0.05); if (this.m_count >= 150) this.next(8); break;
      case 8: { const a = move(320, 60), b = moveY(90, 60); if (a && b) { this.next(after()); this.m_shots = 0; } break; }
      case 5:
        if (this.m_count >= 30) {
          this.m_count = 0; const pp = PlayerTask.GetPlayerCannonPos(), a = atan2(pp.y - this.m_position.y, pp.x - this.m_position.x) - ANGLE_RIGHT;
          for (const da of [-0.25, 0, 0.25]) new EnemyBulletNormal(this.m_position, a + da, 1);
          if (++this.m_shots >= 3) this.next(1);
        }
        break;
    }
    this.m_position.x = g_worldPos.x + this.m_sx; this.m_position.y = g_worldPos.y + this.m_sy;
  }
  next(s) { this.m_step = s; this.m_count = 0; this.m_fromX = this.m_sx; this.m_fromY = this.m_sy; }
  Render(res) {
    if (this.m_deathCount !== -1) { enemyDrawDeath(this, res); return; }
    if (this.m_step === 2 || this.m_step === 3) { // 予告の赤い帯（攻撃するレール）
      const x = this.railSX(this.m_side), a = this.m_step === 2 ? (Math.floor(this.m_count / 6) % 2 ? 60 : 120) : 90;
      SetDrawBlendMode(DX_BLENDMODE_ALPHA, a); DrawBox(x - 26, this.m_sy + 30, x + 26, WINDOW_HEIGHT, 0xff2020, true); SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
    }
    // v1.1.51：体力が半分以下は赤みがかった色＋赤い光。切り替わった瞬間は赤い輪が広がる
    if (this.m_rage) {
      const t = performance.now() / 1000; ctx.save();
      const g = ctx.createRadialGradient(this.m_sx, this.m_sy, 8, this.m_sx, this.m_sy, 70);
      g.addColorStop(0, 'rgba(255,40,40,' + (0.35 + 0.15 * Math.sin(t * 8)) + ')'); g.addColorStop(1, 'rgba(255,40,40,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(this.m_sx, this.m_sy, 70, 0, Math.PI * 2); ctx.fill();
      if (this.m_rageFx > 0) { const k = 1 - this.m_rageFx / 45; ctx.strokeStyle = 'rgba(255,60,60,' + (1 - k) + ')'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(this.m_sx, this.m_sy, 40 + 160 * k, 0, Math.PI * 2); ctx.stroke(); }
      ctx.restore();
      SetDrawBright(255, 120, 120);
    }
    damageBright(this);
    // v1.1.47：絵を SN-4 スナイパー・ダイヤに。予告中はチャージの 4 枚を順に、連射中はチャージの最後の絵
    const tex = this.m_step === 2 ? res.m_s3BossChargeTex[Math.min(3, Math.floor(this.m_count / 18))] : this.m_step === 3 ? res.m_s3BossChargeTex[3] : res.m_s3BossTex;
    DrawRotaGraph2(I(this.m_sx), I(this.m_sy), 64, 64, 1.0, 0.0, tex, true, false);
    SetDrawBright(255, 255, 255);
  }
}

// Stage3（試作）の敵・ルート以外のデータ。分岐の区間の敵は位置で出す（AddS3AtY）
// v1.1.51：m_s3Route＝[分岐の番号, 向き] を設定している間に足したものは、その向きを選んだときだけ出す（広い分岐で隣のルートの敵が出ないように）
EnemyManagerTask.prototype.AddS3AtY = function (number, x, y, life, type, prop) { this.m_s3YList.push({ trig: y + 140, number, x, y, life, type, prop, route: this.m_s3Route }); };
EnemyManagerTask.prototype.AddS3ItemAtY = function (x, y, item) { this.m_s3YList.push({ trig: y + 140, x, y, item, route: this.m_s3Route }); };
EnemyManagerTask.prototype.ReadStageData4 = function () {
  const { ENEMY_STRAIGHT, ENEMY_BULLET, BOSS3, SPEED_XR_YR } = EnemyManagerTask;
  this.AddLoopSoundData(0, BGM_GAME_PLAY2); // 仮（Stage2 の曲）
  this.AddWorldSpeedDataList(0, SPEED_XR_YR, 0.0, 0.0); // 画面は自機に合わせて縦横にスクロール（長い分岐で画面の外まで離れるため）
  // 前半：時刻は 1500 で止まり、ルートの終点に着いたら後半（ボス）へ
  this.AddNextStateList(idiv(LINE_4_1, 2) + 1, 1500);
  const E = (x, y, life, type, prop) => this.AddS3AtY(ENEMY_STRAIGHT, x, y, life, type, prop);
  const OB = (x, y, life = 15) => E(x, y, life, -1, ENEMY_PROPERTY_3);          // 障害物（動かない、撃てば壊せる、下へ弾を撃つ）
  const FL = (x, y, toLeft = x > 320) => E(x, y, 4, toLeft ? LEFT_MID_SPD : RIGHT_MID_SPD, ENEMY_PROPERTY_1); // 横切る敵（画面の外側から。toLeft＝左へ進む）
  const SH = (x, y) => this.AddS3AtY(ENEMY_BULLET, x, y, 5, TOP_LOW_SPD, ENEMY_PROPERTY_1); // 弾を撃つ敵
  const IT = (x, y, t) => this.AddS3ItemAtY(x, y, t);
  // ROUTE の分岐の番号は g_s3.branches の順（分岐A＝0 … 分岐E＝4。中ボスの円は数えない）
  const ROUTE = (bi, sel, f) => { this.m_s3Route = [bi, sel]; f(); this.m_s3Route = null; };
  // v1.1.53：狭い分岐のレールは x 210／430（中央 ±S3_NARROW_HALF）。広い分岐のルートの敵は、画面が移りきった後（分岐点から 1200 以上上）に置く
  const L = 320 - S3_NARROW_HALF, R = 320 + S3_NARROW_HALF;
  // 共通の区間（スタート〜分岐A）
  FL(700, -500); FL(-60, -800); FL(700, -1100);
  // 分岐A（狭い）：左は障害物の奥にボム、右は横切る敵
  OB(L, -1850); OB(L, -2100); IT(L, -2250, ITEM_TYPE_BOMB_UP); FL(700, -1900); FL(700, -2050);
  FL(700, -2600); FL(-60, -2750);
  // 分岐B（広い）
  ROUTE(1, 0, () => {
    for (let k = 0; k < 4; k++) FL(-620, -4100 - k * 120, false);
    for (let k = 0; k < 4; k++) FL(100, -4600 - k * 120, true);
    SH(-360, -4900); SH(-160, -5000); IT(-160, -4200, ITEM_TYPE_RAND); IT(-360, -4800, ITEM_TYPE_BOMB_UP);
  });
  ROUTE(1, 1, () => { for (const y of [-3800, -4200, -4600, -5000]) OB(900, y, 20); SH(1040, -4400); });
  FL(700, -6000); FL(-60, -6150);
  // 分岐C（狭い）
  OB(L, -6650); OB(L, -6950); OB(L, -7250);
  for (let k = 0; k < 3; k++) { FL(720, -6650 - k * 200); FL(-80, -6750 - k * 200); }
  // （中ボスの敵は stage3OrbitStep で出す）
  FL(-60, -8550);
  // 分岐D（狭い）：左は弾を撃つ敵、右は障害物の奥に武器
  SH(L, -9000); SH(L - 110, -9300); OB(R, -9050); OB(R, -9350); IT(R, -9500, ITEM_TYPE_RAND);
  FL(700, -9900); FL(-60, -10050);
  // 分岐E（広い）：左は敵の群れと 1UP、右は障害物
  ROUTE(4, 0, () => {
    for (let k = 0; k < 4; k++) FL(-620, -11400 - k * 120, false);
    for (let k = 0; k < 4; k++) FL(100, -11900 - k * 120, true);
    SH(-360, -12200); IT(-160, -11500, ITEM_TYPE_ONE_UP);
  });
  ROUTE(4, 1, () => { for (const y of [-11100, -11500, -11900, -12300]) OB(900, y, 20); SH(1040, -11700); });
  // 合流後（ボスの手前）
  FL(700, -13400); FL(-60, -13550);
  this.m_s3YList.sort((a, b) => b.trig - a.trig);
  // 後半：ボス（2 本のレール）
  this.AddWorningData(4000);
  this.AddLoopSoundData(4500, BGM_WARNING);
  this.AddEnemyDataListRelPos(8000, BOSS3, 320, -120, 200, -1, ENEMY_PROPERTY_1); // v1.1.49：体力 500 → 200
  this.AddLoopSoundData(8000, BGM_GAME_PLAY_BOSS);
  this.AddBonusZoneDataList(8000);
};

/* =========================================================
   StageTask.cpp 移植（背景・ライン・壁）
   ========================================================= */
const BACK_GROUND_TEX_HEIGHT = 480, BACK_GROUND_TEX_WIDTH = 640, LINE_SIZE = 2, LINE_SIZE_BONUS = 4;
class StageTask extends Task {
  constructor() {
    super();
    this.m_stageScrollSpeed = { x: 1.5, y: 2.5 }; this.m_stageCircleScrollSpeed = { x: 2.0, y: 3.0 }; this.m_stageGreenScrollSpeed = { x: 1.0, y: 2.0 };
    this.m_stagePos = { x: 0, y: 0 }; this.m_stageCirclePos = { x: 0, y: 0 }; this.m_stageGreenPos = { x: 0, y: 0 }; this.m_testPlayLinePos = { x: 0, y: 0 };
    this.m_startingBonusPos = { x: 0.0, y: 0.0 }; this.m_stageCount = 0.0; this.m_stageBAlpha = 0.0;
  }
  GetScrollSpeed() { return this.m_stageScrollSpeed.y; }
  Exec(inp) {
    if (GetPauseFlag()) return;
    this.m_stagePos.x += g_stageSpeed.x; this.m_stagePos.y += g_stageSpeed.y;
    this.m_stageCirclePos.x += this.m_stageCircleScrollSpeed.x * GetTimeRate(); this.m_stageCirclePos.y += this.m_stageCircleScrollSpeed.y * GetTimeRate();
    this.m_stageGreenPos.x += this.m_stageGreenScrollSpeed.x * GetTimeRate(); this.m_stageGreenPos.y += this.m_stageGreenScrollSpeed.y * GetTimeRate();
    this.m_testPlayLinePos.y += 0.7 * GetTimeRate();
    if (g_gameState === STATE_END) this.m_startingBonusPos.x = 0.0;
    if (g_gameState === STATE_READY) { this.m_stageCount += M_PI / 180 * 4; this.m_stageBAlpha = (1 - cos(this.m_stageCount)) / 2 * 255; }
    else if (this.m_stageCount !== 0.0) { this.m_stageCount = 0.0; this.m_stageBAlpha = 0.0; }
  }
  Render(res) {
    const wx = g_worldPos.x, wy = g_worldPos.y;
    SetDrawBlendMode(DX_BLENDMODE_ALPHA, 255);
    const bx = WINDOW_WIDTH - (I(this.m_stagePos.x) % BACK_GROUND_TEX_WIDTH), by = WINDOW_HEIGHT - (I(this.m_stagePos.y) % BACK_GROUND_TEX_HEIGHT);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) DrawGraph(bx - BACK_GROUND_TEX_WIDTH * i, by - BACK_GROUND_TEX_HEIGHT * j, res.GetBackGroundTexture(Resource.BACK_STAGE1), true);
    drawTriggerHappyEffect(); // v1.1.45：トリガーハッピーの帯と残り秒数は背景のすぐ上
    SetDrawBlendMode(DX_BLENDMODE_ALPHA, 230);
    const first = g_LinePosList[idiv(g_lineCount, 2) * 2][0];
    if (!(g_bonusFlag || g_gameState === STATE_RESULT || g_gameState === STATE_END)) {
      if (g_lineCount % 2 === 0) DrawLine(first.x - wx, first.y + 840.0 - wy, first.x - wx, first.y - wy, 0xFFFF00, LINE_SIZE);
      for (let i = idiv(g_lineCount, 2) * 2; i < g_lineCount + 1; i++) {
        if (i === LINE_4_2) continue; // v1.1.46：Stage3 後半は 2 本のレールを stage3RenderRails で描く
        const L = g_LinePosList[i], zs = -1; // v1.1.56：中ボスは入口 → 中心も線を引く（v1.1.53〜55 は円を描くため引かなかった）
        for (let k = 0; k + 1 < L.length; k++) if (k !== zs) DrawLine(L[k].x - wx, L[k].y - wy, L[k + 1].x - wx, L[k + 1].y - wy, GetColor(255, 255, 0), LINE_SIZE);
      }
    }
    if (idiv(g_lineCount, 2) === 3 && !(g_bonusFlag || g_gameState === STATE_RESULT || g_gameState === STATE_END)) { stage3RenderZone(); stage3RenderRails(); } // v1.1.46（v1.1.53：中ボスの円）
    if (g_gameState === STATE_START || g_gameState === STATE_BONUS || g_gameState === STATE_RESULT) DrawLine(320, 0, 320, 480, 0xFFFF00, LINE_SIZE);
    if (g_gameState === STATE_BONUS || g_gameState === STATE_RESULT) {
      const s = this.m_startingBonusPos;
      if (s.x === 0.0) { s.x = wx + 320.0; s.y = g_startingBonus.y + (-0.4 * 90.0); }
      const Y = (d) => s.y + d - wy, Y1 = -5.0 * 20.0, Y2 = -5.0 * 4 * 60.0, Y3 = -5.0 * 4 * 60.0 - 0.4 * 90.0;
      DrawLine(g_startingBonus.x - wx, g_startingBonus.y - wy, s.x - wx, s.y - wy, 0xFFFF00, LINE_SIZE);
      DrawLine(s.x - wx, Y(0), s.x - wx, Y(Y3), 0xFFFF00, LINE_SIZE);
      DrawLine(s.x - wx, Y(0), s.x - 160.0 - wx, Y(Y1), 0xFFFF00, LINE_SIZE);
      DrawLine(s.x - wx, Y(0), s.x + 160.0 - wx, Y(Y1), 0xFFFF00, LINE_SIZE);
      DrawLine(s.x - 160 - wx, Y(Y1), s.x - 160.0 - wx, Y(Y2), 0xFFFF00, LINE_SIZE);
      DrawLine(s.x + 160 - wx, Y(Y1), s.x + 160.0 - wx, Y(Y2), 0xFFFF00, LINE_SIZE);
      DrawLine(s.x - 160.0 - wx, Y(Y2), s.x - wx, Y(Y3), 0xFFFF00, LINE_SIZE);
      DrawLine(s.x + 160.0 - wx, Y(Y2), s.x - wx, Y(Y3), 0xFFFF00, LINE_SIZE);
      const red = GetColor(255, 0, 0), bc = PlayerTask.GetBonusCount();
      if (bc === PlayerCannon.BONUS_LEFT) {
        DrawLine(s.x - wx, Y(0), s.x - 160.0 - wx, Y(Y1), red, LINE_SIZE_BONUS);
        DrawLine(s.x - 160 - wx, Y(Y1), s.x - 160.0 - wx, Y(Y2), red, LINE_SIZE_BONUS);
        DrawLine(s.x - 160.0 - wx, Y(Y2), s.x - wx, Y(Y3), red, LINE_SIZE_BONUS);
      } else if (bc === PlayerCannon.BONUS_CENTER) {
        DrawLine(s.x - wx, Y(0), s.x - wx, Y(Y3), red, LINE_SIZE_BONUS);
      } else if (bc === PlayerCannon.BONUS_RIGHT) {
        DrawLine(s.x - wx, Y(0), s.x + 160.0 - wx, Y(Y1), red, LINE_SIZE_BONUS);
        DrawLine(s.x + 160 - wx, Y(Y1), s.x + 160.0 - wx, Y(Y2), red, LINE_SIZE_BONUS);
        DrawLine(s.x + 160.0 - wx, Y(Y2), s.x - wx, Y(Y3), red, LINE_SIZE_BONUS);
      }
    }
    if (g_lineCount === LINE_3_1 && g_gameState === STATE_PLAY) {
      // v1.1.20：線の両端に直径 10 の●を付けて、途切れて見えないようにする
      const L = (x1, y1, x2, y2) => { DrawLine(x1 - wx, y1 - wy, x2 - wx, y2 - wy, 0xff00ff); DrawCircle(x1 - wx, y1 - wy, 5, 0xff00ff, true); DrawCircle(x2 - wx, y2 - wy, 5, 0xff00ff, true); };
      L(0, 0, 100, 0); L(100, 0, 100, -1000); L(100, -1000, 0, -1000); L(640, 0, 540, 0); L(540, 0, 540, -1000); L(540, -1000, 640, -1000);
      L(0, -1200, 640, -1200); L(0, -1400, 640, -1400); L(0, -1650, 640, -1650); L(0, -1850, 640, -1850); L(220, -1400, 220, -2000);
      L(0, -2300, 640, -2300); L(0, -2400, 640, -2400); L(320, -2600, 320, -3600); L(120, -2600, 120, -3600);
    }
    SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
    const wallX = first.x - 320.0 - wx, wallY = first.y + 150.0 - wy, bpX = first.x - 56.0 - wx;
    if (g_gameState === STATE_START || (g_lineCount === 0 && g_tutorialState < Resource.TUTORIAL_HELP3)) {
      DrawGraph(wallX, wallY, res.GetWallTex(Math.min(idiv(g_lineCount, 2), Resource.WALL_STAGE_3) /* v1.1.46：Stage3 の帯は新しく描くまで Stage2 のものを仮に使う */), true); DrawGraph(bpX, wallY, res.GetWallTex(Resource.WALL_BREAK), true);
    } else if (g_gameState === STATE_READY) {
      DrawGraph(wallX, wallY, res.GetWallTex(Math.min(idiv(g_lineCount, 2), Resource.WALL_STAGE_3) /* v1.1.46：Stage3 の帯は新しく描くまで Stage2 のものを仮に使う */), true); DrawGraph(bpX, wallY, res.GetWallTex(Resource.WALL_BREAK), true);
      SetDrawBlendMode(DX_BLENDMODE_ALPHA, this.m_stageBAlpha); DrawGraph(bpX, wallY, res.GetWallTex(Resource.WALL_BREAK_DARK), true); SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
    } else if (g_gameState === STATE_GO) {
      DrawGraph(wallX, wallY, res.GetWallTex(Math.min(idiv(g_lineCount, 2), Resource.WALL_STAGE_3) /* v1.1.46：Stage3 の帯は新しく描くまで Stage2 のものを仮に使う */), true);
    }
  }
}

/* =========================================================
   CollisionTask / ItemTask / Item
   ========================================================= */
const BARRIER_ADD_SIZE = 15.0, HP_MAX = 255;
class CollisionTask extends Task {
  constructor() { super(); this.m_playerCollisionSize = 25; }
  Exec(inp) {
    const enemyList = Enemy.GetEnemyList(), pbl = () => PlayerBullet.GetPlayerBulletList(), ebl = EnemyBullet.GetPlayerBulletList(), itemList = ItemTask.GetItemList();
    const playerPos = PlayerTask.GetPlayerCannonPos();
    for (const e of enemyList) {
      if (e.GetEnemyDeathCont() > -1 || !e.m_collisionFlagBullet) continue;
      for (const b of pbl().slice()) {
        if (b._deleted) continue;
        const f = b.CollisionEnemy(e);
        if (f === PlayerBullet.BULLET_HIT) { new EffectTask(EffectTask.EFFECT_E_HIT, e.GetPosition(), b.GetAngle()); e.Damage(b.m_damage); b.DeleteIt(); break; }
        else if (f === PlayerBullet.BULLET_HIT_NOT_FADE) { e.Damage(b.m_damage); break; }
      }
    }
    for (const e of enemyList) {
      if (g_playerDeathState !== P_DEATH_NOT) break;
      if (e.GetEnemyDeathCont() > -1 || !e.m_collisionFlagPlayer) continue;
      const r = g_barrierState === BARRIER_OFF ? e.GetSize() + this.m_playerCollisionSize : e.GetSize() + this.m_playerCollisionSize + BARRIER_ADD_SIZE;
      const x = e.GetPosition().x - playerPos.x, y = e.GetPosition().y - playerPos.y;
      if (r * r >= x * x + y * y) {
        if (g_barrierState === BARRIER_OFF || g_barrierState === BARRIER_FORCE_OFF) { PlayerTask.AddDamageLevel(10); EndCombo(); }
        else if (g_barrierState === BARRIER_ON) e.Damage(0);
        e.DeleteIt();
      }
    }
    for (const b of ebl) {
      if (g_playerDeathState !== P_DEATH_NOT) break;
      const r = b.GetSize() + this.m_playerCollisionSize, x = b.GetPosition().x - playerPos.x, y = b.GetPosition().y - playerPos.y;
      if (r * r >= x * x + y * y) {
        if (g_barrierState === BARRIER_ON) { if (g_tutorialState === Resource.TUTORIAL_HELP9_2) g_tutorialBarrier++; addFeverGauge(1); } // v1.1.38：バリアで弾を防ぐとフィーバーゲージ +1
        else PlayerTask.AddDamageLevel(b.GetDamage());
        b.DeleteIt();
      }
    }
    for (let i = 0; i < itemList.length; i++) {
      const it = itemList[i]; if (!it) continue;
      const p = it.GetPosition(), s = it.GetSize();
      if (!(g_worldPos.x - s < p.x && p.x < g_worldPos.x + WINDOW_WIDTH + s && g_worldPos.y - s < p.y && p.y < g_worldPos.y + WINDOW_HEIGHT + s)) continue;
      if (it.m_takeFlag) {
        const r = s + this.m_playerCollisionSize, x = p.x - playerPos.x, y = p.y - playerPos.y;
        if (r * r >= x * x + y * y) { it.GetItem(); itemList[i] = null; continue; }
      }
      if (it.m_shotFlag) { for (const b of pbl().slice()) if (!b._deleted && b.CollisionItem(it)) { it.GetItem(); itemList[i] = null; break; } }
    }
    stage3CollisionPointers(pbl); // v1.1.46：Stage3 のレール切り替えポインタ
    if (g_gameState === STATE_READY) {
      const first = g_LinePosList[idiv(g_lineCount, 2) * 2][0], wallX = first.x - 320.0, wallY = first.y + 150.0;
      for (const b of pbl().slice()) {
        if (b._deleted) continue;
        // v1.1.57：レーザー（線の弾）は先端の高さで判定（弾の位置は自機のまま）。セントリーの球（画面座標）と、セントリーが撃つ弾も壁を壊せるように（原作はセントリーを除外）
        let topY = b.GetPosition().y;
        if (b instanceof PlayerBulletSentry) topY += g_worldPos.y;
        else if (b.seg) { const [p0, p1] = b.seg(); topY = Math.min(p0.y, p1.y); }
        if (wallY + 70.0 > topY) {
          if (b.CollisionWall(wallX, wallY)) { if (g_lineCount === 0 && g_tutorialState < Resource.TUTORIAL_HELP3) { } else g_gameState++; break; }
          b.DeleteIt();
        }
      }
    }
  }
}
class ItemTask extends Task {
  constructor() { super(); }
  dtor() { ItemTask.m_itemList = []; }
  static MakeItem(x, y, type, bonusFlag) { ItemTask.m_itemList.push(new Item(x, y, type, bonusFlag)); }
  static AllDelete() { ItemTask.m_itemList = []; }
  static GetItemList() { return ItemTask.m_itemList; }
  Exec(inp) {
    const L = ItemTask.m_itemList;
    for (let i = 0; i < L.length; i++) if (L[i] && !L[i].Exec()) L[i] = null;
    ItemTask.m_itemList = L.filter(Boolean);
  }
  Render(res) { for (const it of ItemTask.m_itemList) if (it) it.Render(res); }
}
ItemTask.m_itemList = [];
class Item {
  constructor(x, y, type, bonusFlag) {
    this.m_pos = { x, y };
    if (0 <= type) { this.m_itemType = type; this.m_randFlag = false; } else { this.m_itemType = WEAPON_ITEMS[GetRand(WEAPON_ITEMS.length - 1)]; this.m_randFlag = true; }
    if (bonusFlag) { this.m_takeFlag = true; this.m_shotFlag = false; } else { this.m_takeFlag = false; this.m_shotFlag = true; }
    if (this.m_itemType === ITEM_TYPE_SHOT_SETRAND) this.m_itemType = WEAPON_ITEMS[GetRand(WEAPON_ITEMS.length - 1)];
    this.m_size = 35; this.m_count = 0;
  }
  GetPosition() { return { x: this.m_pos.x, y: this.m_pos.y }; }
  GetSize() { return this.m_size; }
  Exec() {
    if (this.m_randFlag && this.m_count >= 5) {
      const nx = t => WEAPON_ITEMS[(WEAPON_ITEMS.indexOf(t) + 1) % WEAPON_ITEMS.length]; // v1.1.28：武器アイテムの並びで次へ
      this.m_itemType = nx(this.m_itemType);
      if (Item.toBullet(this.m_itemType) === g_bulletType) this.m_itemType = nx(this.m_itemType);
      this.m_count = 0;
    }
    this.m_count++;
    return true;
  }
  static toBullet(t) {
    const B = PlayerBullet;
    switch (t) {
      case ITEM_TYPE_SHOT_NOMAL: return B.SHOT_TYPE_NOMAL; case ITEM_TYPE_SHOT_MISSILE: return B.SHOT_TYPE_MISSILE; case ITEM_TYPE_SHOT_PHOENIX: return B.SHOT_TYPE_PHOENIX;
      case ITEM_TYPE_SHOT_LAZER: return B.SHOT_TYPE_LAZER; case ITEM_TYPE_SHOT_SNIPER: return B.SHOT_TYPE_SNIPER; case ITEM_TYPE_SHOT_SWORD: return B.SHOT_TYPE_SWORD;
      case ITEM_TYPE_SHOT_SENTRY: return B.SHOT_TYPE_SENTRY; case ITEM_TYPE_SHOT_GRAVITY: return B.SHOT_TYPE_GRAVITY; case ITEM_TYPE_SHOT_CSPARK: return B.SHOT_TYPE_CSPARK;
      case ITEM_TYPE_SHOT_PIERCE: return B.SHOT_TYPE_PIERCE; case ITEM_TYPE_SHOT_MAGNET: return B.SHOT_TYPE_MAGNET; case ITEM_TYPE_SHOT_PLASMA: return B.SHOT_TYPE_PLASMA;
    }
    return 0;
  }
  Render(res) { DrawRotaGraph2(I(this.m_pos.x) - g_worldPos.x, I(this.m_pos.y) - g_worldPos.y, res.GetItemWidth(this.m_itemType) / 2.0, res.GetItemHeight(this.m_itemType) / 2.0, 1.0, 0.0, res.GetItemTex(this.m_itemType), true, false); }
  GetItem() {
    const t = this.m_itemType;
    if (t === ITEM_TYPE_SCORE_100) { g_score += 100; PlayerTask.AddPowerLevel(5); }
    else if (t === ITEM_TYPE_SCORE_1000) { g_score += 1000; PlayerTask.AddPowerLevel(10); }
    else if (t === ITEM_TYPE_SCORE_5000) { g_score += 5000; PlayerTask.AddPowerLevel(30); }
    else if (t === ITEM_TYPE_SCORE_10000) { g_score += 10000; PlayerTask.AddPowerLevel(50); }
    else if (t === ITEM_TYPE_RECOVERY_30) g_recoveryNum = I(HP_MAX * 0.30);
    else if (t === ITEM_TYPE_RECOVERY_50) g_recoveryNum = I(HP_MAX * 0.50);
    else if (t === ITEM_TYPE_RECOVERY_100) g_recoveryNum = HP_MAX;
    else if (t === ITEM_TYPE_ONE_UP) g_backUpNum += 1;
    else if (t === ITEM_TYPE_BOMB_UP) g_bombNum += 1;
    else if (WEAPON_ITEMS.includes(t)) g_bulletType = Item.toBullet(t);
  }
}

/* =========================================================
   EffectTask / ScoreParticle
   ========================================================= */
const COMBO_OUT_COUNT = 30, CAUTION_INTERVAL = 30, EFFECT_BACK_GRA_SIZE = 100, EFFECT_BACK_SPEED = 4.5, EFFECT_BACK_TRANS = 0.4 * 255.0;
// ブラウザー版 v1.1.8：＜！＞を、対応する敵の進入位置に追従させる。
// 原作の＜！＞は画面座標で固定のため、表示中に画面がスクロールすると、ワールド座標で出現する敵とずれていた。
// ＜！＞が出た時点で、その後に出る敵のデータ（同じ画面端から入るもの）と結び付け、毎フレーム、
// 出現前はデータの位置（絶対座標の敵はスクロールを反映）、出現後は実際の敵の位置に、画面端に沿って合わせる。
const CAUTION_W = 63, CAUTION_H = 41, CAUTION_LINK_TIME = 6000;
function cautionEdge(p) {
  if (p.x <= 10) return 'L'; if (p.x >= 560) return 'R'; if (p.y <= 25) return 'T'; if (p.y >= 430) return 'B'; return null;
}
function cautionDataScreen(d) { return d.absoluteFlag ? { x: d.posX - g_worldPos.x, y: d.posY - g_worldPos.y } : { x: d.posX, y: d.posY }; }
function cautionLink(fx, EL, idx) {
  const edge = cautionEdge(fx.m_position); if (!edge) return;
  const c = EL[idx], cx = fx.m_position.x + CAUTION_W / 2, cy = fx.m_position.y + CAUTION_H / 2;
  let best = null, bestKey = null;
  for (let pass = 0; pass < 2 && !best; pass++) // 2回目は画面端の判定を外す（画面が速くスクロールしていて、まだ反対側にいる敵）
  for (let k = idx + 1; k < EL.length; k++) {
    const d = EL[k];
    if (d.time > c.time + CAUTION_LINK_TIME) break;
    if (d.number < 0 || d.number === EnemyManagerTask.BOSS1 || d.number === EnemyManagerTask.BOSS2) continue;
    const p = cautionDataScreen(d);
    const onEdge = edge === 'L' ? p.x < WINDOW_WIDTH / 2 : edge === 'R' ? p.x > WINDOW_WIDTH / 2 : edge === 'T' ? p.y < WINDOW_HEIGHT / 2 : p.y > WINDOW_HEIGHT / 2;
    if (!onEdge && pass === 0) continue;
    const along = edge === 'L' || edge === 'R' ? Math.abs(p.y - cy) : Math.abs(p.x - cx);
    const key = [d._cautionClaimed ? 1 : 0, d.time, along];
    if (!bestKey || key[0] < bestKey[0] || (key[0] === bestKey[0] && (key[1] < bestKey[1] || (key[1] === bestKey[1] && key[2] < bestKey[2])))) { best = d; bestKey = key; }
  }
  if (!best) return;
  best._cautionClaimed = true;
  (best._cautionFx = best._cautionFx || []).push(fx);
  fx.m_link = { d: best, enemy: null, edge };
  cautionFollow(fx);
}
// v1.1.13：Stage2 は原作に＜！＞が無いため、敵ごとに出現の AUTO_CAUTION_LEAD 前から＜！＞を自動で出す。
// 画面端は予測位置で決める（画面外ならはみ出している側、画面内なら初速の逆側、初速が無ければ最も近い端）。
// 重なった＜！＞は既存の cautionCovered で隠れる。
const AUTO_CAUTION_LEAD = 2000, AUTO_CAUTION_LIFE = 120;
let g_autoCautions = [];
function autoCautions(EL, from, now) {
  g_autoCautions = g_autoCautions.filter(f => !f._deleted);
  for (let k = from; k < EL.length; k++) {
    const d = EL[k];
    if (d.time - AUTO_CAUTION_LEAD > now) break;
    if (!d._autoCaution || d._autoDone) continue;
    d._autoDone = true;
    const p = cautionDataScreen(d);
    let edge;
    const ox = p.x < 0 ? -p.x : p.x > WINDOW_WIDTH ? p.x - WINDOW_WIDTH : 0, oy = p.y < 0 ? -p.y : p.y > WINDOW_HEIGHT ? p.y - WINDOW_HEIGHT : 0;
    if (ox > 0 || oy > 0) edge = ox >= oy ? (p.x < 0 ? 'L' : 'R') : (p.y < 0 ? 'T' : 'B');
    else {
      const t = { m_velocity: { x: 0, y: 0 } }; dirVelocity(t, d.type); const v = t.m_velocity;
      if (v.x || v.y) edge = Math.abs(v.x) >= Math.abs(v.y) ? (v.x > 0 ? 'L' : 'R') : (v.y > 0 ? 'T' : 'B');
      else { const dd = { L: p.x, R: WINDOW_WIDTH - p.x, T: p.y, B: WINDOW_HEIGHT - p.y }; edge = Object.keys(dd).reduce((a, b) => dd[a] <= dd[b] ? a : b); }
    }
    const pos = edge === 'L' ? { x: 5, y: 0 } : edge === 'R' ? { x: WINDOW_WIDTH - 64, y: 0 } : edge === 'T' ? { x: 0, y: 5 } : { x: 0, y: WINDOW_HEIGHT - 45 };
    const fx = new EffectTask(EffectTask.EFFECT_I_CAUTION, pos, AUTO_CAUTION_LIFE);
    fx.m_link = { d, enemy: null, edge }; d._cautionClaimed = true; (d._cautionFx = d._cautionFx || []).push(fx);
    cautionFollow(fx); g_autoCautions.push(fx);
  }
}
const CAUTION_EXTRA = 240, CAUTION_COVER_PAD = 24;
// v1.1.9：＜！＞が画面内の敵と重なっている間は描かない（同じ場所から続けて出る敵が＜！＞に隠れないように。ユーザー指定）
function cautionCovered(fx) {
  const x0 = fx.m_position.x - CAUTION_COVER_PAD, y0 = fx.m_position.y - CAUTION_COVER_PAD;
  const x1 = fx.m_position.x + CAUTION_W + CAUTION_COVER_PAD, y1 = fx.m_position.y + CAUTION_H + CAUTION_COVER_PAD;
  for (const e of Enemy.GetEnemyList()) {
    if (e._deleted || e.m_deathCount >= 0) continue;
    const sx = e.m_position.x - g_worldPos.x, sy = e.m_position.y - g_worldPos.y;
    if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) return true;
  }
  return false;
}
function cautionWaiting(fx) {
  const e = fx.m_link.enemy;
  if (!e) return true;
  if (e._deleted || e.m_deathCount >= 0) return false;
  const sx = e.m_position.x - g_worldPos.x, sy = e.m_position.y - g_worldPos.y;
  return !(sx >= 0 && sx <= WINDOW_WIDTH && sy >= 0 && sy <= WINDOW_HEIGHT);
}
function cautionFollow(fx) {
  const L = fx.m_link; let p;
  if (L.enemy) { if (!cautionWaiting(fx)) return; p = { x: L.enemy.m_position.x - g_worldPos.x, y: L.enemy.m_position.y - g_worldPos.y }; } // 画面に入った後は動かさない
  else p = cautionDataScreen(L.d);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  if (L.edge === 'L' || L.edge === 'R') fx.m_position.y = clamp(p.y - CAUTION_H / 2, 5, WINDOW_HEIGHT - CAUTION_H - 5);
  else fx.m_position.x = clamp(p.x - CAUTION_W / 2, 5, WINDOW_WIDTH - CAUTION_W - 5);
}
class EffectTask extends Task {
  constructor(type, position, angle) {
    super();
    const E = EffectTask;
    this.m_type = type; this.m_kind = E.EFFECT_ANIMATION; this.m_position = { x: position.x, y: position.y }; this.m_velocity = { x: 0, y: 0 };
    this.m_angle = angle || 0; this.m_scale = 1.0;
    this.m_execPriority = PlayScene.PRIORITY_EFFECT_E; this.m_renderPriority = PlayScene.PRIORITY_EFFECT_R;
    this.m_frameTime = null; this.m_graHandle = null; this.m_centerPos = { x: 0, y: 0 }; this.m_nowGraphicNum = 0; this.m_nowCount = 0; this.m_comboCount = 0; this.m_cautionLimit = 0; this.m_length = 0;
    if (type === E.EFFECT_E_HIT) { this.SetRenderPriority(PlayScene.PRIORITY_ENEMY_R); this.SetEffectData(Resource.EFFECT_HIT, 2); this.SetGraHandleArray(Resource.GetEffectHit()); this.SetGraCenter(64, 0); }
    else if (type === E.EFFECT_P_DEATH) { g_playerDeathState = P_DEATH_NOW; endTriggerHappy(); this.SetRenderPriority(PlayScene.PRIORITY_PLAYER_R); this.SetEffectData(Resource.EFFECT_PLAYER_DEATH, 1); this.SetGraHandleArray(Resource.GetEffectPlayerDeath()); this.SetGraCenter(128, 128); }
    else if (type === E.EFFECT_P_RIVIVE) { this.SetRenderPriority(PlayScene.PRIORITY_PLAYER_R); this.SetEffectData(Resource.EFFECT_PLAYER_REVIVE, 1); this.SetGraHandleArray(Resource.GetEffectPlayerRevive()); this.SetGraCenter(128, 128); }
    else if (type === E.EFFECT_C_COUNT) { this.m_kind = E.EFFECT_COMBO; this.m_comboCount = g_combo; this.m_velocity = { x: 0.0, y: -0.3 }; }
    else if (type === E.EFFECT_I_CAUTION) { this.m_kind = E.EFFECT_CAUTION; this.SetRenderPriority(PlayScene.PRIORITY_INFORMATION_R); }
    else if (type === E.EFFECT_B_PLAY) { this.m_kind = E.EFFECT_BACK; this.SetRenderPriority(PlayScene.PRIORITY_STAGE_R); this.m_velocity.y = EFFECT_BACK_SPEED; this.m_scale = 1.0 + (rand() % 100) / 100.0 * 4.0; this.SetGraCenter(EFFECT_BACK_GRA_SIZE / 2, EFFECT_BACK_GRA_SIZE); }
    else if (type === E.EFFECT_B_TITLE) { this.m_kind = E.EFFECT_BACK; this.SetRenderPriority(TitleScene.PRIORITY_TITLE_BACK_R); this.m_velocity.y = EFFECT_BACK_SPEED; this.m_scale = 1.0 + (rand() % 100) / 100.0 * 4.0; this.SetGraCenter(EFFECT_BACK_GRA_SIZE / 2, EFFECT_BACK_GRA_SIZE); }
  }
  dtor() {
    const E = EffectTask;
    if (this.m_type === E.EFFECT_P_DEATH) { if (g_backUpNum >= 0 && !EffectTask._sceneClearing) new EffectTask(E.EFFECT_P_RIVIVE, this.m_position, this.m_angle); }
    else if (this.m_type === E.EFFECT_P_RIVIVE) g_playerDeathState = P_DEATH_NOT_DAMAGE;
  }
  SetEffectData(length, frame) { this.m_length = length; this.m_frameTime = new Array(length).fill(frame || 1); this.m_graHandle = new Array(length).fill(null); }
  SetFrameTime(n, t) { this.m_frameTime[n] = t; }
  SetGraHandleArray(arr) { for (let i = 0; i < this.m_length; i++) this.m_graHandle[i] = arr[i]; }
  SetGraCenter(x, y) { this.m_centerPos.x = x; this.m_centerPos.y = y; }
  Exec(inp) {
    const E = EffectTask;
    if (GetPauseFlag()) return;
    this.m_position.x += this.m_velocity.x; this.m_position.y += this.m_velocity.y;
    if (this.m_type === E.EFFECT_P_DEATH || this.m_type === E.EFFECT_P_RIVIVE) { this.m_position = PlayerTask.GetPlayerCannonPos(); this.m_angle = PlayerTask.GetPlayerCannonAngle(); }
    if (this.m_kind === E.EFFECT_ANIMATION) {
      if (this.m_nowGraphicNum >= this.m_length || E.s_delete > 0) { this.destroy(); return; }
      if (this.m_nowCount >= this.m_frameTime[this.m_nowGraphicNum]) { this.m_nowGraphicNum++; this.m_nowCount = 0; }
    } else if (this.m_kind === E.EFFECT_COMBO) {
      if (this.m_nowCount > COMBO_OUT_COUNT) { this.destroy(); return; }
    } else if (this.m_kind === E.EFFECT_CAUTION) {
      // v1.1.8：結び付いた敵がまだ画面に入っていなければ、入るまで（最大 CAUTION_EXTRA フレーム）表示を続ける
      if (this.m_angle < this.m_cautionLimit && !(this.m_link && cautionWaiting(this) && this.m_cautionLimit < this.m_angle + CAUTION_EXTRA)) { this.destroy(); return; }
      if (this.m_link) cautionFollow(this);
      this.m_cautionLimit++;
    } else if (this.m_kind === E.EFFECT_BACK) {
      if (this.m_position.y - g_worldPos.y > 480.0 + EFFECT_BACK_GRA_SIZE * this.m_scale) { this.destroy(); return; }
    }
    this.m_nowCount++;
  }
  Render(res) {
    const E = EffectTask, px = this.m_position.x - g_worldPos.x, py = this.m_position.y - g_worldPos.y;
    if (this.m_kind === E.EFFECT_ANIMATION) {
      DrawRotaGraph2(px, py, this.m_centerPos.x, this.m_centerPos.y, this.m_scale, this.m_angle, this.m_graHandle[this.m_nowGraphicNum], true);
    } else if (this.m_kind === E.EFFECT_COMBO) {
      DrawRotaGraph2(px, py, idiv(res.GetComboWordWidth(), 2), idiv(res.GetComboWordHeight(), 2), this.m_scale, this.m_angle, res.GetComboWordTex(), true);
      const digit = I(Math.log10(this.m_comboCount)) + 1;
      for (let i = digit; i > 0; i--) {
        let par = 1; for (let j = 0; j < i - 1; j++) par *= 10;
        DrawGraph(px - 12 * i + 6 * digit, py, res.GetScoreNumTex(idiv(this.m_comboCount, par) % 10), true);
      }
    } else if (this.m_kind === E.EFFECT_CAUTION) {
      if (this.m_cautionLimit % CAUTION_INTERVAL < CAUTION_INTERVAL / 2 && !cautionCovered(this)) DrawRotaGraph3(this.m_position.x, this.m_position.y, 0, 0, this.m_scale, this.m_scale, 0.0, res.GetCautionTexture(), true);
    } else if (this.m_kind === E.EFFECT_BACK) {
      SetDrawBlendMode(DX_BLENDMODE_ALPHA, EFFECT_BACK_TRANS);
      DrawRotaGraph3(px, py, this.m_centerPos.x, this.m_centerPos.y, this.m_scale, this.m_scale, 0.0, Resource.GetEffectBackAnimation(), true);
      SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
    }
  }
}
Object.assign(EffectTask, { ALL_DELETE: 2, s_delete: 0, _sceneClearing: false,
  EFFECT_E_HIT: 0, EFFECT_P_DEATH: 1, EFFECT_P_RIVIVE: 2, EFFECT_C_COUNT: 3, EFFECT_I_CAUTION: 4, EFFECT_B_TITLE: 5, EFFECT_B_PLAY: 6,
  EFFECT_ANIMATION: 0, EFFECT_COMBO: 1, EFFECT_CAUTION: 2, EFFECT_BACK: 3 });

/* ---------- ScoreParticle ---------- */
const SP_INIT_SPEED = 15.0, SP_INIT_ACCELARATION = -0.4, ANGULER_VEC_TO_PLAYER = M_PI / 180.0 * 10.0, ANGULER_ACC_TO_PLAYER = M_PI / 180.0 * -0.4;
function ApartAngie() { return (rand() / RAND_MAX) * M_PI * 2.0; }
function MakeScoreParticle(x, y, enemyId) {
  const L = EnemyManagerTask.GetScoreParticleList();
  if (enemyId === ScoreParticle.ID_WEAKENEMY) {
    let score = 100;
    for (let i = rand() % 3 + 3; i > 0; i--) { const sub = 10 + rand() % 10; L.push(new ScoreParticle(x, y, ApartAngie(), 100, sub)); score -= sub; }
    const sub = idiv(score, 2) - 15; L.push(new ScoreParticle(x, y, ApartAngie(), 100, sub)); score -= sub;
    L.push(new ScoreParticle(x, y, ApartAngie(), 100, score));
  } else L.push(new ScoreParticle(x, y, -M_PI / 2, 20, 100));
}
function ScoreParticleAllExec() {
  const L = EnemyManagerTask.GetScoreParticleList();
  for (let i = 0; i < L.length; i++) if (L[i] && L[i].Exec()) L[i] = null;
  EnemyManagerTask.m_scoreParticleList = L.filter(Boolean);
}
function ScoreParticleAllRender(res) { for (const p of EnemyManagerTask.GetScoreParticleList()) if (p) p.Render(res); }
class ScoreParticle {
  constructor(x, y, angle, distance, score) {
    this.m_speed = SP_INIT_SPEED; this.m_angle = angle; this.m_score = score; this.m_size = I(score / 2.0);
    this.m_pos = { x, y };
    this.m_velocity = { x: this.m_speed * cos(angle), y: this.m_speed * sin(angle) };
    this.m_acceleration = { x: SP_INIT_ACCELARATION * cos(angle), y: SP_INIT_ACCELARATION * sin(angle) };
    this.m_targetPos = { x: distance * cos(angle) + x, y: distance * sin(angle) + y };
    this.m_velocityTemp = { x: 0, y: 0 }; this.m_angularVel = 0.0; this.m_angularAcc = 0.0; this.m_step = 0;
  }
  Exec() {
    const pp = PlayerTask.GetPlayerCannonPos();
    if (this.m_step === 0) {
      this.m_speed += SP_INIT_ACCELARATION;
      if ((this.m_velocity.y > 0 && this.m_pos.y > this.m_targetPos.y) || (this.m_velocity.y < 0 && this.m_pos.y < this.m_targetPos.y)) {
        this.m_acceleration = { x: 0, y: 0 };
        let nearFlag = -1;
        if (M_PI < fabs(this.m_angle - atan2(pp.y - this.m_pos.y, pp.x - this.m_pos.x))) nearFlag = 1;
        this.m_angularVel = ANGULER_VEC_TO_PLAYER * nearFlag; this.m_angularAcc = ANGULER_ACC_TO_PLAYER * nearFlag;
        this.m_velocity = { x: this.m_speed * cos(this.m_angle), y: this.m_speed * sin(this.m_angle) };
        this.m_step++;
      }
    } else if (this.m_step === 1) {
      const t = atan2(pp.y - this.m_pos.y, pp.x - this.m_pos.x);
      this.m_velocityTemp = { x: this.m_speed * cos(t), y: this.m_speed * sin(t) };
      this.m_velocity.x += this.m_velocityTemp.x / 10.0; this.m_velocity.y += this.m_velocityTemp.y / 10.0;
      this.m_velocity.x /= 1.1; this.m_velocity.y /= 1.1;
    } else {
      this.m_speed += 0.01; this.m_angle = atan2(pp.y - this.m_pos.y, pp.x - this.m_pos.x);
      this.m_velocity = { x: this.m_speed * cos(this.m_angle), y: this.m_speed * sin(this.m_angle) };
    }
    this.m_pos.x += this.m_velocity.x; this.m_pos.y += this.m_velocity.y;
    this.m_velocity.x += this.m_acceleration.x; this.m_velocity.y += this.m_acceleration.y;
    this.m_angle += this.m_angularVel; this.m_angularVel += this.m_angularAcc;
    const x = pp.x - this.m_pos.x, y = pp.y - this.m_pos.y;
    if (40.0 * 40.0 >= x * x + y * y) { g_score += this.m_score; PlayerTask.AddPowerLevel(1); return true; }
    return false;
  }
  Render(res) { DrawCircle(I(this.m_pos.x) - g_worldPos.x, I(this.m_pos.y) - g_worldPos.y, this.m_size, 0x0000ff, false); }
}
ScoreParticle.ID_WEAKENEMY = 0;

/* =========================================================
   InfomationTask.cpp 移植（UI・リザルト・チュートリアル表示）
   ========================================================= */
const HP_DIGIT = 8, END_LIFE = 0, END_COUNT = 240, MOTO_SCORE = 1000000, ROTATE_LOGO = M_PI / 90, CUT_POWER_LEVEL = 300;
const DAMAGE_EXTENT1 = 4, DAMAGE_EXTENT2 = 2, WARNING_END = 180, RATE_SPEED_X = 0.1, RATE_SPEED_Y = 0.098;
const UI_BARRIER_X = 23, UI_BARRIER_Y = 455, UI_BARRIER_WID = 227, UI_BARRIER_HEI = 18, UI_BARRIER_MINI_WID = 62, UI_BARRIER_MINI_HEI = 7;
const UI_SHIP_COUNT_X = 291, UI_SHIP_COUNT_Y = 448, UI_SHIP_COUNT_WIDTH = 31, UI_BOMB_COUNT_X = 400, UI_BOMB_COUNT_Y = 448, UI_BOMB_COUNT_WIDTH = 37;
class InfomationTask extends Task {
  constructor() {
    super();
    g_pRankingManeger.LoadScoreData();
    this.m_showHighestCount = g_pRankingManeger.m_rankingData[0].m_rankingScore;
    this.m_showCount = 0; this.m_damageLevel = 255; this.m_powerLevel = 0; this.m_damageFlag = 0; this.m_rotateLogo = 0.0; this.m_clearCount = 0; this.m_endCount = 0;
    this.m_binaryNumFlag = new Array(HP_DIGIT).fill(false); this.m_PwLeGaugeLength = 0; this.m_PwLeGaugeTotal = 0;
    this.m_cautionCount = 0; this.m_cautionFlag = false; this.m_warningCount = -1; this.m_warningRateX = 1.0; this.m_warningRateY = 1.0; this.m_alpha = 1.0; this.m_alphaFlag = true; this.m_bonusCount = 0.0;
  }
  Exec(inp) {
    this.m_showCount = MOTO_SCORE - EnemyManagerTask.GetElapsedCount();
    const dl = PlayerTask.GetDamageLevel();
    if (dl > this.m_damageLevel) this.m_damageLevel++;
    if (dl < this.m_damageLevel) this.m_damageLevel--;
    if (this.m_damageLevel <= END_LIFE || this.m_showCount < 0) {
      if (g_backUpNum >= 0) new EffectTask(EffectTask.EFFECT_P_DEATH, PlayerTask.GetPlayerCannonPos(), PlayerTask.GetPlayerCannonAngle());
      if (g_backUpNum <= 0) {
        g_backUpNum--; this.m_showCount = 0; this.m_damageLevel = END_LIFE; this.m_endCount++;
        if (this.m_endCount >= END_COUNT) { new TitleScene(); return; }
      } else {
        PlayerTask.RecoveryDamageLevel();
        if (idiv(g_lineCount, 2) !== 0) g_backUpNum--;
      }
    }
    let hp = this.m_damageLevel;
    for (let i = 0; i < HP_DIGIT; i++) { this.m_binaryNumFlag[i] = hp % 2 !== 0; hp = idiv(hp, 2); }
    this.m_damageFlag = this.m_damageLevel > DAMAGE_EXTENT1 ? 0 : this.m_damageLevel > DAMAGE_EXTENT2 ? 1 : 2;
    if (inp.GetKeyPushCount(KEY_INPUT_DOWN) > 0 || inp.GetKeyPushCount(KEY_INPUT_LEFT) > 0 || inp.GetPadPushCount(BUTTON_DOWN) > 0) this.m_rotateLogo -= ROTATE_LOGO;
    else if (inp.GetKeyPushCount(KEY_INPUT_UP) > 0 || inp.GetKeyPushCount(KEY_INPUT_RIGHT) > 0 || inp.GetPadPushCount(BUTTON_UP) > 0) this.m_rotateLogo += ROTATE_LOGO;
    this.m_clearCount = EnemyManagerTask.GetClearCount();
    if (this.m_clearCount >= END_COUNT) { new SaveRecodeScene(g_score, GetMaxCombo()); return; }
    const pl = PlayerTask.GetPowerLevel();
    if (pl > this.m_powerLevel) this.m_powerLevel++;
    if (pl < this.m_powerLevel) this.m_powerLevel--;
    this.m_PwLeGaugeTotal = idiv(this.m_powerLevel, CUT_POWER_LEVEL);
    this.m_PwLeGaugeLength = (this.m_powerLevel % CUT_POWER_LEVEL) / CUT_POWER_LEVEL;
    if (g_cautionTime !== -1 && g_cautionFlag) {
      g_cautionFlag = false; new EffectTask(EffectTask.EFFECT_I_CAUTION, g_cautionPos, g_cautionTime);
      this.m_cautionFlag = false; this.m_cautionCount = 0; g_cautionTime = -1;
    }
    if (g_warningFlag) { this.m_warningCount = 0; g_warningFlag = false; }
    if (this.m_warningCount !== -1) {
      if (this.m_warningCount > WARNING_END - 10) { this.m_alpha = 1.0; this.m_warningRateX -= RATE_SPEED_X; }
      else if (this.m_warningCount > WARNING_END - 20) { this.m_alpha = 1.0; this.m_warningRateY -= RATE_SPEED_Y; }
      else this.m_alpha = 0.5 + 0.7 * sin(this.m_warningCount * M_PI / 180.0 * 5.0);
      this.m_warningCount++;
      if (this.m_warningCount > WARNING_END) this.m_warningCount = -1;
    }
    const bf = PlayerTask.GetBonusFlag();
    if (bf === PlayerTask.BONUS_EXPLAIN) { } else if (bf === PlayerTask.BONUS_COUNT) this.m_bonusCount += 0.016666; else this.m_bonusCount = 0.0;
  }
  Render(res) {
    const R = Resource, P = PlayerTask;
    let hue = I(-((BARRIERGAUGE_MAX - g_barrierGauge) / BARRIERGAUGE_MAX) * 250);
    if (hue < -180) hue = 360 + hue;
    if (g_barrierGauge < BARRIERGAUGE_MAX * 0.4) {
      const mx = P.GetPlayerCannonPos().x - 34 - g_worldPos.x, my = P.GetPlayerCannonPos().y + 40 - g_worldPos.y;
      GraphFilterBlt(res.GetInterfaceTex(R.UI_B_GAUGE_MINI), res.GetInterfaceTex(R.UI_B_GAUGE_MINI_TEMP), DX_GRAPH_FILTER_HSB, 0, hue, 0, 0);
      DrawExtendGraph(I(mx + 3), I(my + 3), I(mx + 3 + UI_BARRIER_MINI_WID * g_barrierGauge / BARRIERGAUGE_MAX), I(my + 3 + UI_BARRIER_MINI_HEI), res.GetInterfaceTex(R.UI_B_GAUGE_MINI_TEMP), false);
      DrawGraph(mx, my, res.GetInterfaceTex(R.UI_FRAME_MIMI), true);
      if (g_barrierState === BARRIER_FORCE_OFF) drawBarrierCrack(ctx, mx + 3, my + 3, UI_BARRIER_MINI_WID, UI_BARRIER_MINI_HEI); // v1.1.49
    }
    // ブラウザー版：バリアゲージ・残機・ボム・スコア・枠は画面外（18_hud.js）に描く
    if (this.m_warningCount !== -1) {
      SetDrawBlendMode(DX_BLENDMODE_ALPHA, this.m_alpha * 255);
      DrawRotaGraph3(320, 240, idiv(res.GetWarningWidth(), 2), idiv(res.GetWarningHeight(), 2), this.m_warningRateX, this.m_warningRateY, 0.0, res.GetWarningTexture(), true);
      SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
    }
    if (this.m_clearCount > 0) {
      if (g_fadeCount !== 255) { g_fadeCount = idiv(256, 20) * (this.m_clearCount - 200); g_fadeFlag = true; }
      if (g_fadeCount > 255) g_fadeCount = 255;
    } else if (this.m_endCount > 0) {
      DrawRotaGraph2(320, 250, idiv(res.GetGameOverWidth(), 2), idiv(res.GetGameOverHeight(), 2), 1.0, 0.0, res.GetGameOverTexture(), true);
    }
    if (GetBonusZoneFlag()) {
      const bf = P.GetBonusFlag();
      if (bf === P.BONUS_EXPLAIN) {
        DrawRotaGraph2(WINDOW_WIDTH / 2, 230, idiv(res.GetBonusInfoWidth(R.BONUS_INFO_SELECT), 2), idiv(res.GetBonusInfoHeight(R.BONUS_INFO_SELECT), 2), 1.0, 0.0, res.GetBonusInfoTex(R.BONUS_INFO_SELECT), true, false);
      } else if (bf === P.BONUS_COUNT) {
        DrawRotaGraph2(WINDOW_WIDTH / 2 - res.GetNumberWidth(0), 200, idiv(res.GetNumberWidth(0), 2), idiv(res.GetNumberHeight(0), 2), 1.0, 0.0, res.GetNumberTex(I(5.0 - this.m_bonusCount) % 10), true, false);
        DrawRotaGraph2(WINDOW_WIDTH / 2, 200, idiv(res.GetNumberWidth(1), 2), idiv(res.GetNumberHeight(1), 2), 1.0, 0.0, res.GetNumberTex(10), true, false);
        DrawRotaGraph2(WINDOW_WIDTH / 2 + res.GetNumberWidth(0), 200, idiv(res.GetNumberWidth(0), 2), idiv(res.GetNumberHeight(0), 2), 1.0, 0.0, res.GetNumberTex(I((5.0 - this.m_bonusCount) * 10) % 10), true, false);
      } else if (bf === P.BONUS_DO) {
        DrawRotaGraph2(WINDOW_WIDTH / 2, 200, idiv(res.GetBonusInfoWidth(R.BONUS_INFO_GO), 2), idiv(res.GetBonusInfoHeight(R.BONUS_INFO_GO), 2), 1.0, 0.0, res.GetBonusInfoTex(R.BONUS_INFO_GO), true, false);
      }
    }
    if (g_gameState === STATE_RESULT) {
      SetDrawBlendMode(DX_BLENDMODE_ALPHA, P.m_srPosRate * 140); DrawBox(0, 0, WINDOW_WIDTH, WINDOW_HEIGHT, 0, true); SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
      const LW = res.GetStageResultWidth(R.STAGE_RESULT_LEFT), RW = res.GetStageResultWidth(R.STAGE_RESULT_RIGHT);
      DrawRotaGraph2(-LW + LW * P.m_srPosRate, 0, 0, 0, 1.0, 0.0, res.GetStageResultTex(R.STAGE_RESULT_LEFT), true, false);
      DrawRotaGraph2(WINDOW_WIDTH - RW * P.m_srPosRate, WINDOW_HEIGHT, 0, res.GetStageResultHeight(R.STAGE_RESULT_RIGHT), 1.0, 0.0, res.GetStageResultTex(R.STAGE_RESULT_RIGHT), true, false);
      const rate = 0.3, nw = res.GetNumberWidth(0), nh = res.GetNumberHeight(0);
      for (let i = 0; i < 7; i++) {
        let par = 1; for (let j = 0; j < i; j++) par *= 10;
        const x = WINDOW_WIDTH + 550 - RW * P.m_srPosRate - i * nw * rate;
        DrawRotaGraph2(x, WINDOW_HEIGHT - 240, idiv(nw, 2), nh, rate, 0.0, res.GetNumberTex(idiv(P.m_srScore, par) % 10), true, false);
        if (i >= 3) continue;
        DrawRotaGraph2(x, WINDOW_HEIGHT - 170, idiv(nw, 2), nh, rate, 0.0, res.GetNumberTex(idiv(P.m_srMaxCombo, par) % 10), true, false);
      }
      if (P.m_srRank >= 0) DrawRotaGraph2(WINDOW_WIDTH + 500 - RW * P.m_srPosRate, WINDOW_HEIGHT - 60, idiv(res.GetStageResultWidth(P.m_srRank), 2), res.GetStageResultHeight(P.m_srRank), 1.0, 0.0, res.GetStageResultTex(P.m_srRank), true, false);
    }
    if (g_tutorialState >= 0) DrawGraph(0, 0, res.GetTutorialTex(g_tutorialState), true);
    // v1.1.40：ミッションの進み具合（原作 20140116 版 InfomationTask.cpp の表示を移植）
    switch (g_tutorialState) {
      case Resource.TUTORIAL_HELP4: SetFontSize(18); DrawFormatString(140, 135, GetColor(255, 255, 255), '%d/5', g_tutorialCount); break;
      case Resource.TUTORIAL_HELP4_2: case Resource.TUTORIAL_HELP4_3: SetFontSize(18); DrawFormatString(140, 45, GetColor(255, 255, 255), '%d/5', g_tutorialCount); break;
      case Resource.TUTORIAL_HELP9: SetFontSize(18); DrawFormatString(140, 135, GetColor(255, 255, 255), '%d/3', idiv(g_tutorialBarrier, Resource.BARRIER_FRAME)); break;
      case Resource.TUTORIAL_HELP9_2:
        SetFontSize(18); DrawFormatString(140, 45, GetColor(255, 255, 255), '%d/3', Math.min(3, idiv(g_tutorialBarrier, Resource.BARRIER_FRAME)));
        if (idiv(g_tutorialBarrier, Resource.BARRIER_FRAME) >= 3) { SetFontSize(26); DrawFormatString(220, 145, GetColor(255, 255, 255), 'ショットで倒せ！'); }
        break;
    }
    if (g_tutorialState === Resource.TUTORIAL_HELP15) { // v1.1.38：ミッション3 のフィーバーゲージ
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.font = "400 22px 'Noto Sans JP', 'Yu Gothic UI', 'Meiryo UI', sans-serif";
      ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
      ctx.fillText(Math.min(FEVER_GAUGE_MAX, Math.floor(g_feverGauge)) + ' / ' + FEVER_GAUGE_MAX, 140, 120); ctx.restore();
    }
  }
}

/* =========================================================
   SaveRecodeTask.cpp 移植（ランキング名前入力）
   ========================================================= */
const SRTASK_TEXT_NUM = 13;
const SR_SCORE_POS_X = 525, SR_SCORE_POS_Y = 105, SR_COMBO_POS_X = 570, SR_COMBO_POS_Y = 142, SR_RANK_POS_X = 545, SR_RANK_POS_Y = 180;
const SR_NAME_POS_X = 170, SR_NAME_POS_Y = 205, SR_NAME_MARGIN = 30;
const SR_WORD_POS_X = 335, SR_WORD_POS_Y = 384, SR_WORD_RADIUS = 107, SR_WORD_INIT_ANGLE = -M_PI * 5 / 4, SR_WORD_ANGLE_COUNT_MAX = 180, SR_WORD_ANGLE_CHANGE = M_PI / 8 / SR_WORD_ANGLE_COUNT_MAX;
class SaveRecodeTask extends Task {
  constructor(nowScore, maxCombo) {
    super();
    this.m_nowScore = nowScore; this.m_nowMaxCombo = maxCombo; this.m_nowRank = this.CheckRankingEntry(nowScore);
    this.m_SaveRecodeTaskStep = SaveRecodeTask.JUDGE; this.m_nameCursorPos = 0;
    this.m_nowName = new Array(MAX_NAME_SIZE).fill(0); this.m_drawname = new Array(MAX_NAME_SIZE).fill(0);
    this.m_nameNum = 0; this.m_viewWordAngCount = 0;
    this.m_viewWordPos = []; for (let i = 0; i < SRTASK_TEXT_NUM; i++) this.m_viewWordPos.push({ x: 0, y: 0 });
    this.TextPosExec();
    g_pRankingManeger.LoadScoreData();
    BGMTask.PlayBGM(BGM_RANK);
    JOG.originX = SR_WORD_POS_X; JOG.originY = SR_WORD_POS_Y; // 仮想ジョグ：文字ホイール中心
  }
  Exec(inp) {
    const S = SaveRecodeTask;
    switch (this.m_SaveRecodeTaskStep) {
      case S.JUDGE:
        if (this.m_nowRank >= 0) { this.m_SaveRecodeTaskStep = S.NAMEENTRY; break; }
        new TitleScene(); return;
      case S.NAMEENTRY: {
        const dn = this.m_drawname, n = this.m_nameNum;
        if (inp.GetKeyPushCount(KEY_INPUT_RIGHT) % 10 === 1 || inp.GetPadPushCount(BUTTON_DOWN) % 20 === 1) dn[n]++;
        if (inp.GetKeyPushCount(KEY_INPUT_LEFT) % 10 === 1 || inp.GetPadPushCount(BUTTON_UP) % 20 === 1) dn[n]--;
        const pz = inp.GetJogconPrvState().Z, z = inp.GetJogconState().Z;
        if (500 < pz - z) this.m_viewWordAngCount += pz + z;
        else if (pz - z < -500) this.m_viewWordAngCount += -pz - z;
        else this.m_viewWordAngCount += pz - z;
        if (this.m_viewWordAngCount > SR_WORD_ANGLE_COUNT_MAX / 2) { this.m_viewWordAngCount = -SR_WORD_ANGLE_COUNT_MAX / 2; dn[n]++; }
        if (this.m_viewWordAngCount < -SR_WORD_ANGLE_COUNT_MAX / 2) { this.m_viewWordAngCount = SR_WORD_ANGLE_COUNT_MAX / 2; dn[n]--; }
        if (dn[n] < 0) dn[n] = 25;
        if (25 < dn[n]) dn[n] = 0;
        this.TextPosExec();
        const js = inp.GetJogconState(), jp = inp.GetJogconPrvState();
        if (inp.GetKeyReleaseCount(KEY_INPUT_Z) === 1 || inp.GetPadReleaseCount(BUTTON_3) === 1 || inp.GetPadReleaseCount(BUTTON_1) === 1 || inp.GetPadReleaseCount(BUTTON_2) === 1 ||
          (js.Buttons[1] > 0 && jp.Buttons[1] === 0)) {
          if (this.m_nameCursorPos === MAX_NAME_SIZE - 2) { for (let i = 0; i < MAX_NAME_SIZE - 1; i++) this.m_nowName[i] = dn[i] + 0x41; this.m_SaveRecodeTaskStep = S.RANKINGENTRY; }
          else if (this.m_nameCursorPos < MAX_NAME_SIZE - 1) { this.m_nameCursorPos++; this.m_nameNum++; }
        }
        if (inp.GetKeyReleaseCount(KEY_INPUT_X) === 1 || inp.GetPadReleaseCount(BUTTON_5) === 1 || inp.GetPadReleaseCount(BUTTON_7) === 1 || inp.GetPadReleaseCount(BUTTON_6) === 1 ||
          (js.Buttons[0] > 0 && jp.Buttons[0] === 0)) {
          if (this.m_nameCursorPos > 0) { this.m_nameCursorPos--; this.m_nameNum--; }
        }
        if (inp.GetKeyReleaseCount(KEY_INPUT_C) === 1 || inp.GetPadReleaseCount(BUTTON_LEFT) === 1 || (js.Buttons[9] > 0 && jp.Buttons[9] === 0)) {
          for (let i = 0; i < MAX_NAME_SIZE - 1; i++) this.m_nowName[i] = dn[i] + 0x41;
          this.m_SaveRecodeTaskStep = S.RANKINGENTRY;
        }
        break;
      }
      case S.RANKINGENTRY: {
        const name = this.m_nowName.filter(c => c).map(c => String.fromCharCode(c)).join('');
        this.EntryRanking(MAX_RANKING - 1, this.m_nowScore, this.m_nowMaxCombo, name);
        this.SortRanking();
        g_pRankingManeger.SaveScoreData();
        new RankingViewScene(); return;
      }
    }
  }
  Render(res) {
    if (this.m_SaveRecodeTaskStep !== SaveRecodeTask.NAMEENTRY) return;
    const W = GetColor(255, 255, 255);
    DrawGraph(0, 0, res.GetNameEntryTexture(Resource.NAME_ENTRY_BACK), false);
    SetFontSize(25);
    DrawFormatString(SR_SCORE_POS_X, SR_SCORE_POS_Y, W, '%07d', this.m_nowScore);
    DrawFormatString(SR_COMBO_POS_X, SR_COMBO_POS_Y, W, '%03d', this.m_nowMaxCombo);
    SetFontSize(45);
    const r = this.m_nowRank;
    DrawString(SR_RANK_POS_X, SR_RANK_POS_Y, r === 0 ? '1st' : r === 1 ? '2nd' : r === 2 ? '3rd' : (r + 1) + 'th', W);
    const ch = (c) => String.fromCharCode(c);
    for (let i = 0; i < MAX_NAME_SIZE - 1; i++) {
      const x = SR_NAME_POS_X + i * SR_NAME_MARGIN;
      if (i < this.m_nameCursorPos) { DrawString(x, SR_NAME_POS_Y, ch(this.m_drawname[i] + 0x41), W); DrawString(x, SR_NAME_POS_Y + 5, '_', W); }
      else if (i === this.m_nameCursorPos) { DrawString(x, SR_NAME_POS_Y, ch(this.m_drawname[i] + 0x41), W); DrawString(x, SR_NAME_POS_Y + 5, '_', GetColor(255, 255, 60)); }
      else DrawString(x, SR_NAME_POS_Y + 5, '_', W);
    }
    for (let i = 0; i < SRTASK_TEXT_NUM; i++) {
      let t = this.m_drawname[this.m_nameCursorPos] + 0x41 - idiv(SRTASK_TEXT_NUM, 2) + i;
      if (t < 65) t += 26;
      if (90 < t) t -= 26;
      const p = this.m_viewWordPos[i];
      if (i === idiv(SRTASK_TEXT_NUM, 2)) { SetFontSize(50); DrawString(p.x, p.y, ch(t), W); SetFontSize(45); }
      else DrawString(p.x, p.y, ch(t), GetColor(155, 155, 155));
    }
    SetFontSize(16);
    DrawGraph(0, 0, res.GetNameEntryTexture(Resource.NAME_ENTRY_OBI), true);
  }
  CheckRankingEntry(nowScore) {
    let rank = -1;
    for (let i = MAX_RANKING - 1; i >= 0; i--) { if (nowScore < g_pRankingManeger.m_rankingData[i].m_rankingScore) break; else rank = i; }
    return rank;
  }
  SortRanking() {
    const d = g_pRankingManeger.m_rankingData;
    for (let i = 0; i < MAX_RANKING; i++) for (let j = MAX_RANKING - 1; j > i; j--) {
      if (d[j - 1].m_rankingScore < d[j].m_rankingScore) { const t = d[j - 1]; d[j - 1] = d[j]; d[j] = t; }
    }
  }
  EntryRanking(rank, score, combo, name) { g_pRankingManeger.SetRankingName(rank, name); g_pRankingManeger.SetRankingScore(rank, score); g_pRankingManeger.SetRankingCombo(rank, combo); }
  TextPosExec() {
    for (let i = 0; i < SRTASK_TEXT_NUM; i++) {
      const a = SR_WORD_INIT_ANGLE - this.m_viewWordAngCount * SR_WORD_ANGLE_CHANGE + 2 * M_PI / 16 * i;
      this.m_viewWordPos[i].x = SR_WORD_POS_X + cos(a) * SR_WORD_RADIUS; this.m_viewWordPos[i].y = SR_WORD_POS_Y + sin(a) * SR_WORD_RADIUS;
    }
  }
}
Object.assign(SaveRecodeTask, { JUDGE: 1, NAMEENTRY: 2, RANKINGENTRY: 3 });

/* =========================================================
   現在のショット表示（ブラウザー版で追加。ゲーム画面の外に表示）
   ★の段階は原作の数値から算出（引き継ぎメモ参照）
   威力：≦3=1 / 4–6=2 / 7–12=3 / 13–20=4 / 21以上=5
   射程：≦250=1 / ≦320=2 / ≦400=3 / ≦500=4 / それ以上・無制限=5
   連射：押し続けで連射できる＝オート、できない＝バースト
   リロード（次弾までのフレーム数、速いほど★が多い）：≦15=5 / ≦25=4 / ≦50=3 / ≦80=2 / それより遅い=1
   ========================================================= */
const SHOT_INFO = (() => {
  const B = PlayerBullet, A = 'オート', R = 'バースト';
  const t = {};
  // [名前, アイコン, 前方[威力, 連射, リロード, 射程], 横[...] または null（発射なし）]
  t[B.SHOT_TYPE_NOMAL]   = ['ノーマル',         'weapon_normal',  [2, A, 4, 4], [2, R, 4, 1]];
  t[B.SHOT_TYPE_PHOENIX] = ['フェニックス',     'weapon_phoenix', [5, R, 1, 4], null];
  t[B.SHOT_TYPE_LAZER]   = ['レーザー',         'waepon_beam',    [3, R, 3, 5], null];
  t[B.SHOT_TYPE_SNIPER]  = ['スナイパー',       'weapon_sniper',  [4, R, 2, 5], [2, R, 4, 1]];
  t[B.SHOT_TYPE_SWORD]   = ['ソード',           'weapon_blead',   [3, R, 2, 3], [3, R, 2, 1]];
  t[B.SHOT_TYPE_SENTRY]  = ['セントリー',       'weapon_sentry',  [1, R, 1, 2], [1, R, 1, 2]];
  t[B.SHOT_TYPE_GRAVITY] = ['グラビティ',       'weapon_gravity', [2, R, 3, 1], [2, A, 5, 1]];
  t[B.SHOT_TYPE_CSPARK]  = ['チェインスパーク', 'weapon_chain',   [1, A, 5, 2], [1, A, 5, 2]];
  t[B.SHOT_TYPE_MISSILE] = ['ミサイル',         'weapon_missile', [3, R, 3, 5], [3, R, 3, 5]];
  t[B.SHOT_TYPE_PIERCE]  = ['ピアス',           'weapon_pierce',  [4, '溜め', 2, 4], [2, R, 4, 2]];
  t[B.SHOT_TYPE_MAGNET]  = ['マグネット',       'weapon_magnet',  [1, A, 3, 5], [0, A, 1, 2]];
  t[B.SHOT_TYPE_PLASMA]  = ['プラズマ',         'weapon_plasma',  [4, A, 4, 3], null];
  return t;
})();

const ShotPanel = (() => {
  let shown = null, type = -1, el = null, side = null;
  const stars = n => `<span class="stars" role="img" aria-label="5段階中${n}">${'★'.repeat(n)}<span class="off">${'☆'.repeat(5 - n)}</span></span>`;
  function render(tp) {
    const d = SHOT_INFO[tp]; if (!d) return;
    el.querySelector('#shotname').textContent = d[0];
    const ic = el.querySelector('#shoticon'); ic.src = 'Resource/Texture/Item/' + d[1] + '.png'; ic.alt = '';
    const f = d[2], s = d[3];
    const side = i => s ? (i === 1 ? `<td>${s[1]}</td>` : `<td>${stars(s[i])}</td>`) : (i === 0 ? '<td rowspan="4" class="none">発射なし</td>' : '');
    el.querySelector('#shottable tbody').innerHTML =
      `<tr><th scope="row">威力</th><td>${stars(f[0])}</td>${side(0)}</tr>` +
      `<tr><th scope="row">連射</th><td>${f[1]}</td>${side(1)}</tr>` +
      `<tr><th scope="row">リロード</th><td>${stars(f[2])}</td>${side(2)}</tr>` +
      `<tr><th scope="row">射程</th><td>${stars(f[3])}</td>${side(3)}</tr>`;
  }
  // v1.1.26：デバッグ用の武器の選択欄（リリース時に消す。原作の開発用キー M / N も同じ）
  let sel = null;
  function initSelect() {
    if (!DEBUG) { const box = document.getElementById('dbgbox'); if (box) { box.hidden = true; box.style.display = 'none'; } return; } // v1.1.43：通常版では出さない
    sel = document.getElementById('dbgweapon'); if (!sel) return;
    for (const k of Object.keys(SHOT_INFO).map(Number).sort((a, b) => a - b)) { const o = document.createElement('option'); o.value = String(k); o.textContent = SHOT_INFO[k][0]; sel.appendChild(o); }
    sel.addEventListener('change', () => {
      g_bulletType = Number(sel.value);
      const sc = document.getElementById('screen'); if (sc && !document.body.classList.contains('touch')) sc.focus();
    });
  }
  function update() {
    if (!el) { el = document.getElementById('shotinfo'); side = document.getElementById('side'); initSelect(); }
    const sc = Scene.list[Scene.list.length - 1];
    const play = sc instanceof PlayScene;
    if (play !== shown) { side.classList.toggle('hidden', !play); shown = play; if (!play) type = -1; }
    HudPanel.update(play);
    if (!play) return;
    if (g_bulletType !== type) {
      const first = type === -1; type = g_bulletType; render(type);
      if (sel && sel.value !== String(type)) sel.value = String(type);
      if (!first) { el.classList.remove('changed'); void el.offsetWidth; el.classList.add('changed'); }
    }
  }
  return { update };
})();

/* =========================================================
   画面外のステータス表示（ブラウザー版で追加）
   原作では InfomationTask がゲーム画面下部（y=429〜474）に描いていた
   バリアゲージ・残機・ボム・スコアを、原作の画像のまま右側の列に描く。
   ========================================================= */
const HUD_W = 256, HUD_H = 196; // v1.1.37：フィーバーゲージの行を追加（156 → 196）
const HudPanel = (() => {
  let hcv = null, hctx = null, wide = false;
  // 原作 UI/Frame.png の切り出し位置 [sx, sy, w, h] と描画先 [dx, dy]
  const L_STD = {
    LABEL: { barrier: [21, 429, 232, 46, 12, 6], player: [292, 429, 71, 19, 12, 62], bomb: [407, 431, 57, 15, 132, 64], score: [549, 433, 67, 15, 12, 130] },
    W: HUD_W, H: HUD_H, GAUGE_X: 14, GAUGE_Y: 32, SHIP_X: 12, SHIP_Y: 86, BOMB_X: 132, BOMB_Y: 86, SCORE_X: 120, SCORE_Y: 130,
    HL: { barrier: [6, 2, 244, 56], player: [6, 58, 120, 60], bomb: [126, 58, 124, 60], score: [6, 124, 244, 28] },
    FEVER_LX: 12, FEVER_LY: 158, FEVER_NX: 246, FEVER_BX: 14, FEVER_BY: 176, FEVER_BW: 232, FEVER_BH: 12
  };
  // 縦画面用：バリア・プレイヤー・ボムを1行、スコアを下の行に
  const L_WIDE = {
    LABEL: { barrier: [21, 429, 232, 46, 8, 6], player: [292, 429, 71, 19, 254, 6], bomb: [407, 431, 57, 15, 360, 8], score: [549, 433, 67, 15, 8, 66] },
    HL: { barrier: [3, 2, 242, 56], player: [249, 2, 104, 56], bomb: [355, 2, 122, 56], score: [3, 62, 204, 24] },
    W: 480, H: 108, GAUGE_X: 10, GAUGE_Y: 32, SHIP_X: 254, SHIP_Y: 27, BOMB_X: 360, BOMB_Y: 26, SCORE_X: 116, SCORE_Y: 66,
    FEVER_LX: 8, FEVER_LY: 90, FEVER_NX: 240, FEVER_BX: 254, FEVER_BY: 90, FEVER_BW: 216, FEVER_BH: 12
  };
  let L = L_STD;
  function setWide(w) {
    if (w === wide && hcv) return;
    wide = w; L = w ? L_WIDE : L_STD;
    if (!hcv) { hcv = document.getElementById('hud'); hctx = hcv.getContext('2d'); }
    hcv.width = L.W; hcv.height = L.H;
  }
  function draw(res) {
    const { LABEL, GAUGE_X, GAUGE_Y, SHIP_X, SHIP_Y, BOMB_X, BOMB_Y, SCORE_X, SCORE_Y } = L;
    const R = Resource, frame = res.GetInterfaceTex(R.UI_FRAME);
    hctx.setTransform(1, 0, 0, 1, 0, 0); hctx.globalAlpha = 1; hctx.globalCompositeOperation = 'source-over'; hctx.filter = 'none';
    hctx.clearRect(0, 0, L.W, L.H);
    const saved = ctx; ctx = hctx;  // DXライブラリ互換関数の描画先を一時的に切り替える
    try {
      // バリアゲージ（原作と同じく残量で色相を変える）
      let hue = I(-((BARRIERGAUGE_MAX - g_barrierGauge) / BARRIERGAUGE_MAX) * 250);
      if (hue < -180) hue = 360 + hue;
      GraphFilterBlt(res.GetInterfaceTex(R.UI_B_GAUGE), res.GetInterfaceTex(R.UI_B_GAUGE_TEMP), DX_GRAPH_FILTER_HSB, 0, hue, 0, 0);
      DrawExtendGraph(GAUGE_X, GAUGE_Y, I(GAUGE_X + UI_BARRIER_WID * g_barrierGauge / BARRIERGAUGE_MAX), GAUGE_Y + UI_BARRIER_HEI, res.GetInterfaceTex(R.UI_B_GAUGE_TEMP), false);
      if (g_barrierState === BARRIER_FORCE_OFF) drawBarrierCrack(hctx, GAUGE_X, GAUGE_Y, UI_BARRIER_WID, UI_BARRIER_HEI); // v1.1.49：0 になってから満タンまでひび
      // 残機・ボム（3 以下は原作どおり並べる。v1.1.14：4 以上は原作の「1 個だけ表示」をやめ、アイコン 1 個＋「×数」で表示）
      const countX = (n, x, y, w, tex) => {
        if (n <= 3) { for (let i = n - 1; i >= 0; i--) DrawGraph(x + w * i, y, tex, true); return; }
        DrawGraph(x, y, tex, true);
        const h = (tex && tex.h) || 28;
        hctx.save(); hctx.font = "700 18px 'Noto Sans JP', 'Yu Gothic UI', 'Meiryo UI', sans-serif"; hctx.fillStyle = '#ffffff'; hctx.textBaseline = 'middle';
        hctx.fillText('×' + n, x + w + 4, y + h / 2); hctx.restore();
      };
      countX(g_backUpNum, SHIP_X, SHIP_Y, UI_SHIP_COUNT_WIDTH, res.GetInterfaceTex(R.UI_SHIP_COUNT));
      countX(g_bombNum, BOMB_X, BOMB_Y, UI_BOMB_COUNT_WIDTH, res.GetInterfaceTex(R.UI_BOMB_COUNT));
      // スコア（7桁）
      for (let i = 0; i < 7; i++) { let par = 1; for (let j = 0; j < 6 - i; j++) par *= 10; DrawGraph(SCORE_X + 12 * i, SCORE_Y, res.GetScoreNumTex(idiv(g_score, par) % 10), true); }
    } finally { ctx = saved; }
    // v1.1.37：フィーバーゲージ（v1.1.37 ではコンボゲージ）
    {
      const { FEVER_LX, FEVER_LY, FEVER_NX, FEVER_BX, FEVER_BY, FEVER_BW, FEVER_BH } = L;
      hctx.save(); hctx.font = "700 14px 'Noto Sans Mono', 'Consolas', monospace"; hctx.fillStyle = '#ffffff'; hctx.textBaseline = 'top';
      hctx.textAlign = 'left'; hctx.fillText('FEVER', FEVER_LX, FEVER_LY - 2); // v1.1.38：コンボゲージ → フィーバーゲージ
      hctx.textAlign = 'right';
      hctx.fillText(Math.floor(g_feverGauge) + ' / ' + FEVER_GAUGE_MAX, FEVER_NX, FEVER_LY - 2);
      hctx.strokeStyle = '#ffffff'; hctx.lineWidth = 2; hctx.strokeRect(FEVER_BX - 1, FEVER_BY - 1, FEVER_BW + 2, FEVER_BH + 2);
      hctx.fillStyle = g_thRemain > 0 ? '#FFD600' : '#FF8C00';
      hctx.fillRect(FEVER_BX + 1, FEVER_BY + 1, Math.round((FEVER_BW - 2) * Math.min(1, g_feverGauge / FEVER_GAUGE_MAX)), FEVER_BH - 2);
      hctx.restore();
    }
    // ラベルと枠（UI/Frame.png から切り出し）
    if (frame && frame.img && frame.img.complete) for (const k in LABEL) { const [sx, sy, w, h, dx, dy] = LABEL[k]; hctx.drawImage(frame.img, sx, sy, w, h, dx, dy, w, h); }
    // v1.1.40：チュートリアルの説明中は、説明しているステータスを黄色の枠で点滅させる（元はゲーム画面の下のステータスを矢印で指していた）
    const R2 = Resource, hl = g_tutorialState === R2.TUTORIAL_HELP5 ? ['player', 'score'] : g_tutorialState === R2.TUTORIAL_HELP8 ? ['barrier'] : g_tutorialState === R2.TUTORIAL_HELP11 ? ['bomb'] : null;
    if (hl && (g_frameSerial % 40) < 26) {
      hctx.save(); hctx.lineWidth = 3; hctx.strokeStyle = '#FFD43D';
      for (const k of hl) { const [x, y, w, h] = L.HL[k]; hctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3); }
      hctx.restore();
    }
  }
  function update(play) {
    if (!hcv) { hcv = document.getElementById('hud'); hctx = hcv.getContext('2d'); }
    if (play) draw(g_pResource);
  }
  return { update, setWide };
})();

/* =========================================================
   Main.cpp 移植（メインループ）＋ ブラウザ用シェル
   ========================================================= */
let g_frameSerial = 0; // v1.1.15：フレーム番号（ボス2の自機速度の計算用）
let anyKeyEdge = false;
let g_pInput = null, g_pResource = null;
(function () {
  cv = document.getElementById('screen'); ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  let pendingKeyEdge = false;

  /* ---- 画面座標変換 ---- */
  function toGame(cx, cy) { const r = cv.getBoundingClientRect(); return { x: (cx - r.left) / r.width * WINDOW_WIDTH, y: (cy - r.top) / r.height * WINDOW_HEIGHT }; }
  const isTouch = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  function place(parent, ...els) { for (const el of els) if (el.parentNode !== parent) parent.appendChild(el); }
  function fit() {
    const bar = document.getElementById('touchbar'), head = document.getElementById('head');
    const main = document.getElementById('main'), left = document.getElementById('left'), side = document.getElementById('side');
    const padA = document.getElementById('padA'), padB = document.getElementById('padB');
    const gMain = document.getElementById('grpMain'), gSys = document.getElementById('grpSys');
    const W = window.innerWidth, H = window.innerHeight;
    const touch = isTouch(), land = touch && W > H, port = touch && !land;
    document.body.classList.toggle('touch', touch); document.body.classList.toggle('landscape', land); document.body.classList.toggle('portrait', port);
    HudPanel.setWide(port);
    if (land) {
      place(padA); place(padB);
      place(padA, head, gSys, side); place(padB, gMain);
    } else {
      document.body.insertBefore(head, main); place(bar, gMain, gSys);
      main.insertBefore(side, padB); place(left, bar);
    }
    main.classList.toggle('narrow', !touch && W < 760); // 狭い画面ではショット表示を下へ回す
    let availW, availH;
    if (land) { availW = W - 2 * 160 - 4 * 8; availH = H - 8; }
    else if (port) { availW = W - 16; availH = H - head.offsetHeight - bar.offsetHeight - 32; }
    else { const PANEL_W = 288 + 16, narrow = W < 760; availW = W - 16 - (narrow ? 0 : PANEL_W); availH = H - bar.offsetHeight - head.offsetHeight - 24; }
    const s = Math.max(0.3, Math.min(availW / WINDOW_WIDTH, availH / WINDOW_HEIGHT));
    stage.style.width = Math.floor(WINDOW_WIDTH * s) + 'px'; stage.style.height = Math.floor(WINDOW_HEIGHT * s) + 'px';
  }
  window.addEventListener('resize', fit);
  // iOS Safari は user-scalable=no を無視するため、ピンチとダブルタップの拡大を止める（v1.1.3）
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
  let lastTouchEnd = 0;
  document.addEventListener('touchend', (e) => { const now = Date.now(); if (now - lastTouchEnd < 400) e.preventDefault(); lastTouchEnd = now; }, { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  window.addEventListener('orientationchange', () => setTimeout(fit, 200));

  /* ---- キーボード ---- */
  const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Backspace', 'Slash', 'Tab', 'Enter', 'Escape']);
  window.addEventListener('keydown', (e) => {
    if (!started) return;
    if (e.target && e.target.tagName === 'BUTTON' && (e.code === 'Enter' || e.code === 'Space')) return;
    if (PREVENT.has(e.code)) e.preventDefault();
    if (!e.repeat) pendingKeyEdge = true;
    RAW.keys.add(e.code); unlockAudio();
  });
  window.addEventListener('keyup', (e) => { RAW.keys.delete(e.code); });
  window.addEventListener('blur', () => { RAW.keys.clear(); RAW.mouse = [false, false, false]; RAW.touch = false; TOUCH.id = null; TOUCH.last = null; for (const k in RAW.vbtn) RAW.vbtn[k] = false; });

  /* ---- マウス・タッチ（キャンバス） ---- */
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    if (!started) return;
    e.preventDefault(); unlockAudio(); cv.setPointerCapture(e.pointerId);
    const p = toGame(e.clientX, e.clientY);
    if (e.pointerType === 'touch' || e.pointerType === 'pen') { if (TOUCH.id === null) { TOUCH.id = e.pointerId; TOUCH.sx = e.clientX; TOUCH.sy = e.clientY; TOUCH.last = null; RAW.touch = true; RAW.latch.touch = true; RAW.touchX = p.x; RAW.touchY = p.y; } }
    else { RAW.mouse[e.button === 2 ? 2 : e.button === 1 ? 1 : 0] = true; RAW.mouseX = p.x; RAW.mouseY = p.y; RAW.mouseMoved = true; }
  });
  cv.addEventListener('pointermove', (e) => {
    const p = toGame(e.clientX, e.clientY);
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      if (e.pointerId !== TOUCH.id) return;
      RAW.touchX = p.x; RAW.touchY = p.y;
      const dx = e.clientX - TOUCH.sx, dy = e.clientY - TOUCH.sy;
      if (Math.hypot(dx, dy) < TOUCH_DEAD) { TOUCH.last = null; return; }
      const a = Math.atan2(dy, dx);
      if (TOUCH.last !== null) { let d = a - TOUCH.last; if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2; TOUCH.delta += d; }
      TOUCH.last = a;
    }
    else { RAW.mouseX = p.x; RAW.mouseY = p.y; RAW.mouseMoved = true; }
  });
  const up = (e) => {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') { if (e.pointerId === TOUCH.id) { TOUCH.id = null; TOUCH.last = null; RAW.touch = false; } }
    else RAW.mouse[e.button === 2 ? 2 : e.button === 1 ? 1 : 0] = false;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  /* ---- 「タイトルへ」はポーズ中だけ表示（v1.1.4）。位置がずれないよう visibility で隠す ---- */
  const retBtn = document.querySelector('[data-vbtn="ret"]');
  let retShown = null;
  function updateRetButton() {
    const show = Scene.list[Scene.list.length - 1] instanceof PlayScene && GetPauseFlag();
    if (show === retShown) return;
    retShown = show;
    retBtn.style.visibility = show ? '' : 'hidden';
    retBtn.setAttribute('aria-hidden', show ? 'false' : 'true');
    if (!show) { if (retBtn._disarm) retBtn._disarm(); RAW.vbtn.ret = false; retBtn.classList.remove('on'); }
  }

  /* ---- タッチ用ボタン ---- */
  for (const b of document.querySelectorAll('[data-vbtn]')) {
    const k = b.dataset.vbtn;
    let armTimer = 0; const label = b.textContent;
    const disarm = () => { clearTimeout(armTimer); armTimer = 0; b.classList.remove('armed'); b.textContent = label; };
    if (k === 'ret') b._disarm = disarm;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); unlockAudio();
      if (k === 'ret' && document.body.classList.contains('touch')) { // 誤操作防止：3秒以内にもう一度押すと実行
        if (!armTimer) { b.classList.add('armed'); b.textContent = 'もう一度押す'; armTimer = setTimeout(disarm, 3000); return; }
        disarm();
      }
      RAW.vbtn[k] = true; RAW.latch[k] = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (_) {}
    });
    const off = () => { RAW.vbtn[k] = false; b.classList.remove('on'); };
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
    b.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); RAW.vbtn[k] = true; } });
    b.addEventListener('keyup', (e) => { if (e.code === 'Enter' || e.code === 'Space') RAW.vbtn[k] = false; });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const muteBtn = document.getElementById('mute');
  const syncMute = () => { muteBtn.textContent = SOUND.muted ? '音：オフ' : '音：オン'; muteBtn.setAttribute('aria-pressed', SOUND.muted ? 'true' : 'false'); };
  muteBtn.addEventListener('click', () => { setMuted(!SOUND.muted); syncMute(); });
  const volSel = document.getElementById('volume'); // v1.1.36：音量（10%刻み）
  if (volSel) { volSel.value = String(Math.round(SOUND.volume * 10) * 10); volSel.addEventListener('change', () => { setVolume(parseInt(volSel.value, 10) / 100); const sc = document.getElementById('screen'); if (sc && !document.body.classList.contains('touch')) sc.focus(); }); }
  syncMute();

  /* ---- 1フレーム（Main.cpp のループ本体） ---- */
  let alphaPause = 0, alphaSpeed = 5;
  // v1.1.18：プレイ中は常に、ゲーム画面の左上へステージ内の時刻（敵データの時刻と同じ数値 m_elapsedCount）を表示する
  // v1.1.37：トリガーハッピーの帯（左右、半透明50%、残り時間に合わせて上から短くなる）と残り秒数（上中央）
  function drawTriggerHappy() { // v1.1.45：BGM の速さだけ。帯と秒数は drawTriggerHappyEffect（背景の上）
    const inPlay = Scene.list[Scene.list.length - 1] instanceof PlayScene;
    setBgmRate(inPlay && g_thRemain > 0 ? TRIGGER_HAPPY_BGM_RATE : 1);
  }
  function drawStageTime() {
    if (!DEBUG) return; // v1.1.43：デバッグ版だけ
    if (!(Scene.list[Scene.list.length - 1] instanceof PlayScene)) return;
    const t = 'T ' + Math.floor(EnemyManagerTask.m_elapsedCount);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.font = "700 16px 'Noto Sans Mono', 'Consolas', monospace"; ctx.textBaseline = 'top';
    const w = Math.ceil(ctx.measureText(t).width) + 12;
    ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(4, 4, w, 24);
    ctx.fillStyle = '#ffffff'; ctx.fillText(t, 10, 8); ctx.restore();
  }
  function frame() {
    g_frameSerial++;
    anyKeyEdge = pendingKeyEdge; pendingKeyEdge = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, WINDOW_WIDTH, WINDOW_HEIGHT);       // ClearDrawScreen
    g_pInput.CheckKey();                                                             // Input情報の更新
    Task.AllRender(g_pResource);                                                     // 描画
    drawTriggerHappy();                                                              // v1.1.37：トリガーハッピーの帯・残り秒数
    if (g_fadeFlag) {
      alphaPause += alphaSpeed;
      if (alphaPause < 60) { alphaPause = 60; alphaSpeed *= -1; } else if (255 < alphaPause) { alphaPause = 255; alphaSpeed *= -1; }
      SetDrawBlendMode(DX_BLENDMODE_ALPHA, g_fadeCount); DrawBox(0, 0, WINDOW_WIDTH, WINDOW_HEIGHT, 0, true); SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
      if (GetPauseFlag() && g_optionShowFlag) {
        const R = Resource, res = g_pResource;
        DrawRotaGraph2(WINDOW_WIDTH / 2, 100, idiv(res.GetPauseInfoWidth(R.PAUSE_INFO), 2), idiv(res.GetPauseInfoHeight(R.PAUSE_INFO), 2), 1.0, 0.0, res.GetPauseInfoTex(R.PAUSE_INFO), true, false);
        SetDrawBlendMode(DX_BLENDMODE_ALPHA, alphaPause);
        DrawRotaGraph2(WINDOW_WIDTH / 2, 300, idiv(res.GetPauseInfoWidth(R.PAUSE_INFO_RETURN), 2), idiv(res.GetPauseInfoHeight(R.PAUSE_INFO_RETURN), 2), 1.0, 0.0, res.GetPauseInfoTex(R.PAUSE_INFO_RETURN), true, false);
        SetDrawBlendMode(DX_BLENDMODE_NOBLEND, 0);
      }
    }
    drawStageTime();                                                                 // v1.1.18：ステージ内の時刻（デバッグ用）
    Task.AllExec(g_pInput);                                                          // タスクの更新
    if (g_tutorialMode && g_lineCount < LINE_2_1 && Scene.list[Scene.list.length - 1] instanceof PlayScene) g_score = 0; // v1.1.40：チュートリアル中はスコアが増えない
    Scene.WatchSceneList();                                                          // シーンの監視
    ShotPanel.update();                                                              // 現在のショット表示（画面外）
    updateRetButton();
  }

  /* ---- 60fps 固定ステップ ---- */
  const STEP = 1000 / 60; let acc = 0, last = 0, errShown = false;
  function loop(t) {
    if (!last) last = t;
    acc += Math.min(250, t - last); last = t;
    let n = 0;
    try { while (acc >= STEP && n < 4) { frame(); acc -= STEP; n++; } }
    catch (err) { if (!errShown) { errShown = true; console.error(err); showError(err); } }
    if (n >= 4) acc = 0;
    requestAnimationFrame(loop);
  }
  function showError(err) {
    const box = document.getElementById('error'); box.hidden = false;
    box.querySelector('pre').textContent = String(err && err.stack || err);
  }
  window.__direcshotFrame = frame; // テスト用

  /* ---- 起動 ---- */
  let started = false;
  document.getElementById('ver').textContent = 'v' + VERSION + (DEBUG ? '（デバッグ版）' : '') + (STAGE2_CHECK ? '（Stage2 チェック）' : '') + (STAGE3_CHECK ? '（Stage3 試作）' : '');
  fit();
  if (isTouch()) document.getElementById('startbtn').textContent = 'タップして開始';
  g_pRankingManeger = new RankingManeger();
  g_pInput = new Input();
  g_pResource = new Resource();
  const startBtn = document.getElementById('startbtn'), startBox = document.getElementById('start'), loadMsg = document.getElementById('loadmsg');
  function waitAssets() {
    const total = _assets.length, done = _assets.filter(i => i.complete).length;
    loadMsg.textContent = `画像読み込み中… ${done} / ${total}`;
    if (done < total) { setTimeout(waitAssets, 100); return; }
    const bad = _assets.filter(i => !i.naturalWidth).length;
    loadMsg.textContent = bad ? `読み込めない画像が ${bad} 件あります。Resource フォルダーが HTML と同じ場所にあるか確認してください。` : '準備完了';
    startBtn.hidden = false; startBtn.focus();
  }
  waitAssets();
  startBtn.addEventListener('click', () => {
    if (started) return;
    started = true; unlockAudio(); startBox.hidden = true;
    new TitleScene();
    requestAnimationFrame(loop);
    if (!isTouch()) cv.focus();
  });
})();



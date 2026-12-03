// =====================================================
// 筋トレ: 3D の体（ライブラリなし。WebGL で人体のメッシュを描く）
//  - 形は data/body.bin（細い体の頂点と、部位ごとの「太くなる分」＝頂点のずれ）。
//    Anny（NAVER の人体モデル。MakeHuman 系・Apache 2.0）から作った。作り方は README
//  - 部位ごとの太さ（0＝ひょろひょろ 〜 1＝ムキムキ）= 胸・背中・肩・腕・腹筋・脚
//    頂点 = 細い体 + Σ 太さ × その部位のずれ。法線は形が変わるたびに計算し直す
//  - 描くのは変わったときだけ（太さの変化・回転のあいだ）。止まっているあいだは GPU を使わない
// =====================================================
const Body = (() => {
  const DATA_URL = 'data/body.bin?v=4';
  const LINES_URL = 'data/lines.png?v=4';
  const VERT = `
attribute vec3 aPos;
attribute vec3 aNor;
attribute float aTint;  // 鍛えた部位の色の強さ
attribute vec3 aRef;     // 細い体での位置（m）。線の絵を貼る場所・パンツの範囲・顔を決める
uniform float uYaw;
uniform float uAspect;
uniform float uH;
uniform float uOut;     // 輪郭線の太さ（m）。0 なら体そのもの
varying vec3 vNor;
varying vec3 vPos;
varying float vTint;
varying vec3 vRef;
varying float vFB;
void main() {
  float c = cos(uYaw), s = sin(uYaw);
  mat3 R = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
  // 顔の中（目・口の中の形）には輪郭線を出さない: のっぺらぼうにして、目は絵で描く
  float face = step(abs(aRef.x), .066) * step(1.60, aRef.y) * step(aRef.y, 1.775) * step(.03, aRef.z);
  vec3 p = R * (aPos + aNor * uOut * (1. - face) - vec3(0., uH * .5, 0.));
  vNor = R * aNor;
  vec3 e = vec3(p.x, p.y, p.z - 4.6);   // 視点は正面 4.6m
  vPos = e;
  float f = 4.6 / (uH * .54);              // 身長より少し広い範囲が画面いっぱい
  float d = -e.z;                         // 奥行き 3〜6m を深度に
  gl_Position = vec4(e.x * f / uAspect, e.y * f, ((d - 3.) * 2. / 3. - 1.) * d, d);
  vTint = aTint; vRef = aRef; vFB = aNor.z;
}`;
  // 漫画の線画のように描く: 白い体・黒い輪郭・筋肉の線（絵を貼る）・黒いパンツ
  const FRAG = `
precision highp float;
#define BUMP 9.
#define SH0 .12
#define TONE .66
uniform float uOut;
uniform float uYaw;
uniform sampler2D uTex;   // 筋肉の線の絵（左 = 正面、右 = 背面）
uniform vec3 uLvA;        // 部位の太さ: 胸・背中・肩
uniform vec3 uLvB;        // 腕・腹筋・脚
varying vec3 vNor;
varying vec3 vPos;
varying float vTint;
varying vec3 vRef;
varying float vFB;
void main() {
  if (uOut > 0.) { gl_FragColor = vec4(.04, .04, .04, 1.); return; }
  vec3 n = normalize(vNor);
  // 線の絵: R = 線、G = 部位の番号（7 = 目）、B = 盛り上がりの高さ。体の横（前後の絵の境目）では消す
  vec2 uv = vec2(clamp((vRef.x + .45) / .9, 0., 1.) * .5 + (vFB < 0. ? .5 : 0.), 1. - vRef.y / 1.85);
  vec3 tx = texture2D(uTex, uv).rgb;
  float id = floor(tx.g * 255. / 36. + .5);
  float lv = id < .5 || id > 6.5 ? 0. : id < 1.5 ? uLvA.x : id < 2.5 ? uLvA.y : id < 3.5 ? uLvA.z : id < 4.5 ? uLvB.x : id < 5.5 ? uLvB.y : uLvB.z;
  float side = smoothstep(.08, .3, abs(vFB));
  // 鍛えた部位は、線を谷にして筋肉を丸く盛り上げる（高さの傾きで面の向きを変え、影を落とす）
  float e = 3. / 2048.;
  vec2 g = vec2(texture2D(uTex, uv + vec2(e, 0.)).b - texture2D(uTex, uv - vec2(e, 0.)).b,
                texture2D(uTex, uv - vec2(0., e)).b - texture2D(uTex, uv + vec2(0., e)).b);
  float c = cos(uYaw), s = sin(uYaw);
  vec3 lk = normalize(vec3(.45, .6, .65));
  float d0 = dot(n, lk);
  n = normalize(n - vec3(c * g.x, g.y, -s * g.x) * BUMP * smoothstep(.03, .6, lv) * side);
  float d1 = dot(n, lk);
  // 影は2階調: 体の形そのものの影と、盛り上がりの陰（もとの面より暗くなった所だけ）
  float sh = min(smoothstep(-.06, .0, d0), 1. - (1. - smoothstep(SH0, SH0 + .07, d1)) * smoothstep(.05, .12, d0 - d1));
  if (vRef.y > 1.585) sh = 1.;                              // 頭には影を付けない（のっぺらぼう）
  vec3 col = vec3(mix(TONE, 1., sh));
  float ink = tx.r * side * (id > 6.5 ? step(0., vFB) : smoothstep(.03, .45, lv));
  col = mix(col, vec3(.04), ink);
  if (vRef.y > .738 && vRef.y < .993 && abs(vRef.x) < .21) col = vec3(.1) + vec3(.1) * sh;   // パンツ（腰から太ももの途中まで。腕と手は外側なので入らない）
  gl_FragColor = vec4(col, 1.);
}`;

  const N = 6, OUTLINE = 0.009, GAIN = 1.35;   // GAIN = 太くなる分を強める倍率（部位の差をはっきり）
  let gl = null, canvas = null, uYaw, uAspect, uH, uOut, uLvA, uLvB;
  let mesh = null;        // { v, f, base, idx, parts: [{ ids, d, w }] }
  let pos = null, nor = null, tint = null, bufPos, bufNor, bufTint, bufCloth;
  let cur = new Float32Array(N), from = new Float32Array(N), to = new Float32Array(N);
  let tweenAt = 0, shapeDirty = true;
  const TWEEN_MS = 900;
  const FRONT = -0.42;
  let yaw = FRONT, yawTo = null, dragging = false, raf = 0;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  // data/body.bin: [uint32 見出しの長さ][見出し JSON][本体]
  function parse(buf) {
    const hl = new DataView(buf).getUint32(0, true);
    const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
    const at = 4 + hl;
    const q = new Int16Array(buf, at + h.pos, h.v * 3);
    const base = new Float32Array(h.v * 3);
    for (let i = 0; i < base.length; i++) base[i] = q[i] * h.posScale;
    const idx = new Uint16Array(buf, at + h.idx, h.f * 3);
    const parts = h.parts.map(p => {
      const ids = new Uint16Array(buf, at + p.ids, p.n);
      const dq = new Int16Array(buf, at + p.d, p.n * 3);
      const d = new Float32Array(p.n * 3), w = new Float32Array(p.n);
      for (let i = 0; i < d.length; i++) d[i] = dq[i] * p.scale;
      // 色を付ける強さ: よく動く頂点ほどその部位（一番動く所の 3 割で頭打ち）
      for (let i = 0; i < p.n; i++) w[i] = Math.min(1, Math.max(0, (Math.hypot(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]) / p.max - 0.22) / 0.33));   // 大きく動く所だけ色づける（つられて少し動く所は白のまま）
      return { ids, d, w };
    });
    return { v: h.v, f: h.f, height: h.height, base, idx, parts };
  }

  function setup() {
    const pr = gl.createProgram();
    gl.attachShader(pr, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(pr, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    uYaw = gl.getUniformLocation(pr, 'uYaw');
    uAspect = gl.getUniformLocation(pr, 'uAspect');
    uH = gl.getUniformLocation(pr, 'uH');
    uOut = gl.getUniformLocation(pr, 'uOut');
    uLvA = gl.getUniformLocation(pr, 'uLvA'); uLvB = gl.getUniformLocation(pr, 'uLvB');
    // 線の絵。読めるまで（読めなくても）線なしで描く
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(3));
    const img = new Image();
    img.onload = () => {
      if (!gl || gl.isContextLost()) return;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      request();
    };
    img.src = LINES_URL;
    const attr = (name, size) => {
      const b = gl.createBuffer(), loc = gl.getAttribLocation(pr, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      return b;
    };
    bufPos = attr('aPos', 3); bufNor = attr('aNor', 3); bufTint = attr('aTint', 1); bufCloth = attr('aRef', 3);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.frontFace(gl.CW);   // このメッシュの面は時計回りが表
    gl.clearColor(0, 0, 0, 0);
    if (mesh) upload();
  }
  function upload() {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufCloth); gl.bufferData(gl.ARRAY_BUFFER, mesh.base, gl.STATIC_DRAW);   // 細い体での位置
    shapeDirty = true;
  }

  function init(cv) {
    canvas = cv;
    try {
      gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'low-power' });
      if (!gl) return false;
      setup();
    } catch (e) {
      console.warn('3D の体を描けません', e);
      gl = null;
      return false;
    }
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
    canvas.addEventListener('webglcontextrestored', () => { try { setup(); request(); } catch {} });
    window.addEventListener('resize', request);
    fetch(DATA_URL).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(buf => {
      mesh = parse(buf);
      pos = new Float32Array(mesh.v * 3); nor = new Float32Array(mesh.v * 3); tint = new Float32Array(mesh.v);
      upload(); request();
    }).catch(e => { console.warn('3D の体のデータを読めません', e); canvas.dispatchEvent(new Event('bodyfail')); });
    return true;
  }

  // 今の太さ cur から頂点・法線・色を作る
  function reshape() {
    const { base, idx, parts, v } = mesh;
    pos.set(base); tint.fill(0);
    for (let p = 0; p < N; p++) {
      const k = cur[p] * GAIN; if (k <= 0) continue;
      const { ids, d, w } = parts[p];
      for (let i = 0; i < ids.length; i++) {
        const o = ids[i] * 3, j = i * 3;
        pos[o] += d[j] * k; pos[o + 1] += d[j + 1] * k; pos[o + 2] += d[j + 2] * k;
        const t = w[i] * k; if (t > tint[ids[i]]) tint[ids[i]] = t;
      }
    }
    nor.fill(0);
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; // 面積で重み付け
      nor[a] += nx; nor[a + 1] += ny; nor[a + 2] += nz;
      nor[b] += nx; nor[b + 1] += ny; nor[b + 2] += nz;
      nor[c] += nx; nor[c + 1] += ny; nor[c + 2] += nz;
    }
    for (let i = 0; i < v * 3; i += 3) {
      const l = -(Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1);   // 面は時計回りが表なので、外向きにするため符号を返す
      nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, bufPos); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufNor); gl.bufferData(gl.ARRAY_BUFFER, nor, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufTint); gl.bufferData(gl.ARRAY_BUFFER, tint, gl.DYNAMIC_DRAW);
    shapeDirty = false;
  }

  const ease = (x) => 1 - Math.pow(1 - x, 3);

  function frame(now) {
    raf = 0;
    if (!gl || !mesh || gl.isContextLost()) return;
    let more = false;
    if (tweenAt) {
      const k = Math.min(1, (now - tweenAt) / TWEEN_MS);
      for (let i = 0; i < N; i++) cur[i] = from[i] + (to[i] - from[i]) * ease(k);
      shapeDirty = true;
      if (k < 1) more = true; else tweenAt = 0;
    }
    if (yawTo != null && !dragging) {
      const d = yawTo - yaw;
      if (Math.abs(d) < 0.004) { yaw = yawTo; yawTo = null; } else { yaw += d * 0.14; more = true; }
    }
    if (shapeDirty) reshape();

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(uYaw, yaw);
    gl.uniform1f(uAspect, w / h);
    gl.uniform1f(uH, mesh.height);
    gl.uniform3f(uLvA, cur[0], cur[1], cur[2]); gl.uniform3f(uLvB, cur[3], cur[4], cur[5]);
    gl.cullFace(gl.BACK); gl.uniform1f(uOut, 0);
    gl.drawElements(gl.TRIANGLES, mesh.idx.length, gl.UNSIGNED_SHORT, 0);
    gl.cullFace(gl.FRONT); gl.uniform1f(uOut, OUTLINE);   // 少し膨らませた裏側を黒で描く = 輪郭線
    gl.drawElements(gl.TRIANGLES, mesh.idx.length, gl.UNSIGNED_SHORT, 0);
    if (more) request();
  }
  function request() { if (gl && !raf) raf = requestAnimationFrame(frame); }

  // levels: [胸, 背中, 肩, 腕, 腹筋, 脚]（0〜1）。animate=false なら一気に変える（起動時）
  function set(levels, animate = true) {
    const next = Float32Array.from(levels, v => Math.max(0, Math.min(1, v || 0)));
    if (next.every((v, i) => Math.abs(v - to[i]) < 1e-4)) return;
    to = next;
    if (animate && gl && mesh) { from = Float32Array.from(cur); tweenAt = performance.now(); }
    else { cur = Float32Array.from(next); tweenAt = 0; shapeDirty = true; }
    request();
  }

  // back=true で背中を、false で正面を向ける
  function face(back) {
    const base = back ? Math.PI + FRONT : FRONT;
    yawTo = base + Math.round((yaw - base) / (2 * Math.PI)) * 2 * Math.PI; // 近いほうへ回る
    request();
  }

  // 指で左右に回す
  function drag(el) {
    let x0 = null, y0 = 0, lock = null, yaw0 = 0;
    el.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; lock = null; yaw0 = yaw; });
    el.addEventListener('pointermove', (e) => {
      if (x0 == null) return;
      const dx = e.clientX - x0, dy = e.clientY - y0;
      if (!lock) { if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return; lock = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v'; }
      if (lock !== 'h') return;
      if (!dragging) { dragging = true; yawTo = null; try { el.setPointerCapture(e.pointerId); } catch {} }
      yaw = yaw0 + dx * 0.012;
      request();
    });
    const end = () => { x0 = null; dragging = false; };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  // 確かめるとき用: 向きをじかに決める
  function turn(y) { yaw = y; yawTo = null; request(); }

  return { init, set, face, drag, turn, get ok() { return !!gl; }, get ready() { return !!mesh; } };
})();

// =====================================================
// 筋トレ: 3D の体（ライブラリなし。WebGL で人体のメッシュを描く）
//  - 形は data/body.bin（細い体の頂点と、部位ごとの「太くなる分」＝頂点のずれ）。
//    Anny（NAVER の人体モデル。MakeHuman 系・Apache 2.0）から作った。作り方は README
//  - 部位ごとの太さ（0＝ひょろひょろ 〜 1＝ムキムキ）= 胸・背中・肩・腕・腹筋・脚
//    頂点 = 細い体 + Σ 太さ × その部位のずれ。法線は形が変わるたびに計算し直す
//  - 描くのは変わったときだけ（太さの変化・回転のあいだ）。止まっているあいだは GPU を使わない
// =====================================================
const Body = (() => {
  const DATA_URL = 'data/body.bin?v=2';
  const VERT = `
attribute vec3 aPos;
attribute vec3 aNor;
attribute float aTint;  // 鍛えた部位の色の強さ
attribute vec2 aRef;     // 細い体での位置（横 m・高さ 0〜1）。パンツの範囲を決める
uniform float uYaw;
uniform float uAspect;
uniform float uH;
uniform float uOut;     // 輪郭線の太さ（m）。0 なら体そのもの
varying vec3 vNor;
varying vec3 vPos;
varying float vTint;
varying vec2 vRef;
void main() {
  float c = cos(uYaw), s = sin(uYaw);
  mat3 R = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
  vec3 p = R * (aPos + aNor * uOut - vec3(0., uH * .5, 0.));
  vNor = R * aNor;
  vec3 e = vec3(p.x, p.y, p.z - 4.6);   // 視点は正面 4.6m
  vPos = e;
  float f = 4.6 / (uH * .54);              // 身長より少し広い範囲が画面いっぱい
  float d = -e.z;                         // 奥行き 3〜6m を深度に
  gl_Position = vec4(e.x * f / uAspect, e.y * f, ((d - 3.) * 2. / 3. - 1.) * d, d);
  vTint = aTint; vRef = aRef;
}`;
  // 漫画の線画のように描く: 白い体・黒い輪郭・筋肉の溝に線・黒いパンツ
  const FRAG = `
#ifdef GL_OES_standard_derivatives
#extension GL_OES_standard_derivatives : enable
#endif
precision highp float;
uniform float uOut;
varying vec3 vNor;
varying vec3 vPos;
varying float vTint;
varying vec2 vRef;
void main() {
  if (uOut > 0.) { gl_FragColor = vec4(.04, .04, .04, 1.); return; }
  vec3 n = normalize(vNor);
  vec3 lk = normalize(vec3(.5, .55, .65));
  float sh = smoothstep(-.12, -.02, dot(n, lk));          // 影は2階調
  float t = smoothstep(.04, .55, vTint);
  vec3 col = mix(vec3(1.), vec3(1., .62, .42), t * 0.) * mix(.8, 1., sh);
  float ink = 0.;
#ifdef GL_OES_standard_derivatives
  // へこんだ溝（筋肉の境目）に線を引く: 曲がり具合を m 単位で測る
  vec3 px = dFdx(vPos), py = dFdy(vPos), nx = dFdx(n), ny = dFdy(n);
  float k = -(dot(nx, px) + dot(ny, py)) / max(dot(px, px) + dot(py, py), 1e-9);
  ink = smoothstep(KLO, KHI, k) * (1. - smoothstep(.855, .875, vRef.y));
#endif
  col = mix(col, vec3(.04), ink);
  if (vRef.y > .335 && vRef.y < .545 && abs(vRef.x) < .21) col = vec3(.1) + vec3(.1) * sh;   // パンツ（腰から太ももの途中まで。腕と手は外側なので入らない）
  gl_FragColor = vec4(col, 1.);
}`.replace('KLO', (window.__klo || 11).toFixed(1)).replace('KHI', (window.__khi || 22).toFixed(1));

  const N = 6, OUTLINE = 0.009;
  let gl = null, canvas = null, uYaw, uAspect, uH, uOut;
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
    gl.getExtension('OES_standard_derivatives');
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
    const attr = (name, size) => {
      const b = gl.createBuffer(), loc = gl.getAttribLocation(pr, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      return b;
    };
    bufPos = attr('aPos', 3); bufNor = attr('aNor', 3); bufTint = attr('aTint', 1); bufCloth = attr('aRef', 2);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.frontFace(gl.CW);   // このメッシュの面は時計回りが表
    gl.clearColor(0, 0, 0, 0);
    if (mesh) upload();
  }
  function upload() {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.STATIC_DRAW);
    const cl = new Float32Array(mesh.v * 2), b = mesh.base;
    for (let i = 0; i < mesh.v; i++) { cl[i * 2] = b[i * 3]; cl[i * 2 + 1] = b[i * 3 + 1] / mesh.height; }
    gl.bindBuffer(gl.ARRAY_BUFFER, bufCloth); gl.bufferData(gl.ARRAY_BUFFER, cl, gl.STATIC_DRAW);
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
      const k = cur[p]; if (k <= 0) continue;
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

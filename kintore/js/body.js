// =====================================================
// 筋トレ: 3D の体（ライブラリなし。WebGL のフラグメントシェーダで距離関数をレイマーチングする）
//  - 体は楕円体とカプセルをなめらかにつないだもの。左右は x = |x| で折り返す
//  - 部位ごとの太さ uM[6]（0＝ひょろひょろ 〜 1＝ムキムキ）= 胸・背中・肩・腕・腹筋・脚
//  - 描くのは変わったときだけ（太さの変化・回転のあいだ）。止まっているあいだは GPU を使わない
// =====================================================
const Body = (() => {
  const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uYaw;
uniform float uM[6];

float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float ell(vec3 p, vec3 c, vec3 r) {
  p -= c;
  float k0 = length(p / r), k1 = length(p / (r * r));
  return k0 * (k0 - 1.) / max(k1, 1e-4);
}
float cap(vec3 p, vec3 a, vec3 b, float ra, float rb) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.);
  return length(pa - ba * h) - mix(ra, rb, h);
}

// 腕は背中・肩が大きいほど外へ開く
vec3 shoulderJ() { return vec3(.178 + .022 * uM[2] + .012 * uM[1], 1.395, 0.); }
vec3 elbowJ()    { return vec3(.232 + .034 * uM[1] + .018 * uM[2] + .01 * uM[3], 1.115, -.012); }
vec3 wristJ()    { return vec3(.262 + .04 * uM[1] + .02 * uM[2] + .012 * uM[3], .87, .04); }

float dChest(vec3 p) {
  float C = uM[0];
  return ell(p, vec3(.066 + .006 * C, 1.305, .044 + .032 * C), vec3(.07 + .024 * C, .052 + .02 * C, .02 + .034 * C));
}
float dBack(vec3 p) {
  float B = uM[1];
  float d = ell(p, vec3(.1 + .042 * B, 1.215, -.026 - .014 * B), vec3(.034 + .042 * B, .13 + .03 * B, .034 + .034 * B)); // 広背筋
  d = smin(d, ell(p, vec3(.058, 1.425, -.022 - .006 * B), vec3(.07 + .024 * B, .018 + .044 * B, .034 + .026 * B)), .03);        // 僧帽筋
  d = smin(d, ell(p, vec3(.034, 1.08, -.062 - .012 * B), vec3(.026 + .008 * B, .13, .018 + .014 * B)), .02);        // 脊柱起立筋
  return d;
}
float dShoulder(vec3 p) {
  float S = uM[2];
  return ell(p, shoulderJ() + vec3(.008 + .008 * S, .002, 0.), vec3(.04 + .044 * S, .044 + .04 * S, .042 + .044 * S));
}
float dArm(vec3 p) {
  float A = uM[3];
  vec3 J = shoulderJ(), E = elbowJ(), W = wristJ();
  float d = cap(p, J, E, .033 + .012 * A, .028 + .008 * A);
  d = smin(d, ell(p, mix(J, E, .52) + vec3(0., 0., .02 + .014 * A), vec3(.028 + .02 * A, .082, .026 + .024 * A)), .025);        // 上腕二頭筋
  d = smin(d, ell(p, mix(J, E, .45) + vec3(.006, 0., -.022 - .012 * A), vec3(.028 + .018 * A, .09, .025 + .022 * A)), .025);   // 上腕三頭筋
  d = smin(d, cap(p, E, W, .029 + .009 * A, .021 + .004 * A), .02);
  d = smin(d, ell(p, mix(E, W, .27) + vec3(.004, 0., .004), vec3(.03 + .016 * A, .072, .03 + .014 * A)), .025);                // 前腕
  d = smin(d, ell(p, W + vec3(.006, -.068, .012), vec3(.021, .054, .033)), .02);                                              // 手
  return d;
}
float dAbs(vec3 p) {
  float G = uM[4];
  vec3 r = vec3(.03, .028, .01 + .012 * G);
  float z = .054 + .02 * G;
  float d = ell(p, vec3(.036, 1.14, z + .004), r);
  d = min(d, ell(p, vec3(.036, 1.073, z + .002), r));
  d = min(d, ell(p, vec3(.036, 1.006, z), r));
  d = min(d, ell(p, vec3(.034, .938, z - .008), vec3(.028, .032, .01 + .009 * G)));
  d = smin(d, ell(p, vec3(.098 + .006 * G, 1.05, .018), vec3(.018 + .014 * G, .095, .05)), .02); // 腹斜筋
  return d;
}
float dLeg(vec3 p) {
  float L = uM[5];
  vec3 H = vec3(.08 + .008 * L, .9, 0.), K = vec3(.088 + .012 * L, .5, .012), N = vec3(.094 + .012 * L, .075, -.012);
  float d = cap(p, H, K, .056 + .02 * L, .041 + .008 * L);
  d = smin(d, ell(p, mix(H, K, .44) + vec3(.01, 0., .02 + .014 * L), vec3(.05 + .03 * L, .17, .042 + .032 * L)), .03);    // 大腿四頭筋
  d = smin(d, ell(p, mix(H, K, .5) + vec3(0., 0., -.03 - .012 * L), vec3(.044 + .022 * L, .15, .038 + .024 * L)), .03);   // ハムストリング
  d = smin(d, ell(p, vec3(.07, .915, -.046 - .014 * L), vec3(.072 + .012 * L, .082, .04 + .028 * L)), .035);            // 尻
  d = smin(d, cap(p, K, N, .037 + .006 * L, .026 + .003 * L), .025);
  d = smin(d, ell(p, mix(K, N, .3) + vec3(0., 0., -.026 - .012 * L), vec3(.034 + .02 * L, .1, .032 + .024 * L)), .025);   // ふくらはぎ
  d = smin(d, ell(p, N + vec3(0., -.045, .05), vec3(.042, .032, .105)), .02);                                            // 足
  return d;
}

float map(vec3 p) {
  p.x = abs(p.x);
  float C = uM[0], B = uM[1], S = uM[2], G = uM[4], L = uM[5];
  float n = max(B, S);
  float d = ell(p, vec3(0., 1.26, 0.), vec3(.14 + .014 * B + .008 * C, .2, .088 + .008 * C + .008 * B));        // 胸郭
  d = smin(d, ell(p, vec3(0., 1.05, .005), vec3(.11 + .006 * G, .17, .076 + .004 * G)), .07);                  // 腹
  d = smin(d, ell(p, vec3(0., .93, 0.), vec3(.132 + .01 * L, .1, .088 + .008 * L)), .06);                      // 骨盤
  d = smin(d, cap(p, vec3(0., 1.42, -.005), vec3(0., 1.55, .006), .043 + .014 * n, .039 + .009 * n), .03);     // 首
  d = smin(d, ell(p, vec3(0., 1.637, .012), vec3(.077, .104, .091)), .02);                                     // 頭
  if (p.y > .82) {
    d = smin(d, dChest(p), .022);
    d = smin(d, dBack(p), .035);
    d = smin(d, dAbs(p), .012 + .006 * (1. - G));
    d = smin(d, dShoulder(p), .045);
  }
  if (p.y > .7) d = smin(d, dArm(p), .03);
  if (p.y < 1.08) d = smin(d, dLeg(p), .045);
  return d;
}

// 鍛えた部位ほど血色がよく見えるように、表面の点がどの部位に近いかを調べる
float tintAt(vec3 p) {
  p.x = abs(p.x);
  float t = 0.;
  t = max(t, uM[0] * smoothstep(.09, .01, dChest(p)));
  t = max(t, uM[1] * smoothstep(.09, .01, dBack(p)));
  t = max(t, uM[2] * smoothstep(.03, 0., dShoulder(p)));
  t = max(t, uM[3] * smoothstep(.03, 0., dArm(p)));
  t = max(t, uM[4] * smoothstep(.07, .01, dAbs(p)));
  t = max(t, uM[5] * smoothstep(.04, 0., dLeg(p)));
  t = max(t, max(uM[1], uM[2]) * smoothstep(.02, 0., cap(p, vec3(0., 1.42, -.005), vec3(0., 1.52, .004), .06, .05)));
  return t;
}

vec3 normalAt(vec3 p) {
  const vec2 e = vec2(1., -1.) * .0012;
  return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
}

void main() {
  vec2 uv = (gl_FragCoord.xy * 2. - uRes) / uRes.y;
  float cy = cos(uYaw), sy = sin(uYaw);
  mat3 R = mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy);
  vec3 ro = R * vec3(0., .875, 4.6);
  vec3 rd = R * normalize(vec3(uv.x, uv.y * 1.03, -4.6));

  // 体を包む楕円体に当たらない光線は何もしない
  const vec3 BC = vec3(0., .88, 0.), BR = vec3(.56, .95, .34);
  vec3 o = (ro - BC) / BR, dd = rd / BR;
  float a = dot(dd, dd), b = dot(o, dd), c = dot(o, o) - 1.;
  float h = b * b - a * c;
  if (h < 0.) { gl_FragColor = vec4(0.); return; }
  h = sqrt(h);
  float t = max((-b - h) / a, 0.), tMax = (-b + h) / a;

  bool hit = false;
  for (int i = 0; i < 72; i++) {
    float d = map(ro + rd * t);
    if (d < .0008) { hit = true; break; }
    t += d * .85;
    if (t > tMax) break;
  }
  if (!hit) { gl_FragColor = vec4(0.); return; }

  vec3 p = ro + rd * t, n = normalAt(p);
  vec3 lk = normalize(R * vec3(.55, .75, .7));   // 光は見る向きについて回る（背中も暗くならない）
  vec3 lf = normalize(R * vec3(-.7, .1, .5));
  float dif = max(dot(n, lk), 0.);
  float fil = max(dot(n, lf), 0.);
  float ao = clamp(.5 + .5 * map(p + n * .05) / .05, 0., 1.);
  float fre = pow(1. - max(dot(n, -rd), 0.), 3.);
  float spe = pow(max(dot(n, normalize(lk - rd)), 0.), 24.);

  float tint = tintAt(p);
  vec3 skin = mix(vec3(.5, .52, .58), vec3(.98, .58, .36), tint);
  vec3 col = skin * (.16 + .92 * dif + .22 * fil) * mix(.55, 1., ao);
  col += vec3(.5, .6, .8) * fre * .35;
  col += vec3(1.) * spe * (.06 + .2 * tint);
  col = pow(col, vec3(.4545));
  gl_FragColor = vec4(col, 1.);
}`;

  const N = 6;
  let gl = null, canvas = null, uRes, uYaw, uM;
  let cur = new Float32Array(N), from = new Float32Array(N), to = new Float32Array(N);
  let tweenAt = 0;
  const TWEEN_MS = 900;
  const FRONT = -0.42;
  let yaw = FRONT, yawTo = null, dragging = false, raf = 0, sharp = true, sharpTimer = 0;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  function init(cv) {
    canvas = cv;
    try {
      gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
      if (!gl) return false;
      const pr = gl.createProgram();
      gl.attachShader(pr, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(pr, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, 'a');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      uRes = gl.getUniformLocation(pr, 'uRes');
      uYaw = gl.getUniformLocation(pr, 'uYaw');
      uM = gl.getUniformLocation(pr, 'uM');
    } catch (e) {
      console.warn('3D の体を描けません', e);
      gl = null;
      return false;
    }
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
    canvas.addEventListener('webglcontextrestored', () => { init(canvas); request(); });
    window.addEventListener('resize', request);
    request();
    return true;
  }

  const ease = (x) => 1 - Math.pow(1 - x, 3);

  function frame(now) {
    raf = 0;
    if (!gl || gl.isContextLost()) return;
    let more = false;

    if (tweenAt) {
      const k = Math.min(1, (now - tweenAt) / TWEEN_MS);
      for (let i = 0; i < N; i++) cur[i] = from[i] + (to[i] - from[i]) * ease(k);
      if (k < 1) more = true; else tweenAt = 0;
    }
    if (yawTo != null && !dragging) {
      const d = yawTo - yaw;
      if (Math.abs(d) < 0.004) { yaw = yawTo; yawTo = null; } else { yaw += d * 0.14; more = true; }
    }

    // 動いているあいだは粗く描き、止まったら細かく描き直す
    const moving = more || dragging;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * (moving || !sharp ? 0.55 : 1);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(uRes, w, h);
    gl.uniform1f(uYaw, yaw);
    gl.uniform1fv(uM, cur);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (more) request();
    else if (moving || !sharp) {
      sharp = false;
      clearTimeout(sharpTimer);
      sharpTimer = setTimeout(() => { sharp = true; request(); }, dragging ? 400 : 60);
    }
  }
  function request() { if (gl && !raf) raf = requestAnimationFrame(frame); }

  // levels: [胸, 背中, 肩, 腕, 腹筋, 脚]（0〜1）。animate=false なら一気に変える（起動時）
  function set(levels, animate = true) {
    const next = Float32Array.from(levels, v => Math.max(0, Math.min(1, v || 0)));
    if (next.every((v, i) => Math.abs(v - to[i]) < 1e-4)) return;
    to = next;
    if (animate && gl) { from = Float32Array.from(cur); tweenAt = performance.now(); }
    else { cur = Float32Array.from(next); tweenAt = 0; }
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
    const end = () => { x0 = null; if (dragging) { dragging = false; request(); } };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  // 確かめるとき用: 向きをじかに決める
  function turn(y) { yaw = y; yawTo = null; request(); }

  return { init, set, face, drag, turn, get ok() { return !!gl; } };
})();

// =====================================================
// 筋トレ: 部位ごとに「今週やったか」をトグルで管理する PWA（ラボ片付けの兄弟）
//  - オン＝まだ・オフ＝済み。毎週月曜の朝7時にすべてオンに戻る
//  - 3D の体は、やった部位だけ太くなる（今週の分 + 過去4週の達成率。js/body.js）
//  - 重さ・回数は記録しない（PFCログの運動タブの役目）
//  - データは localStorage（kintore.v1）のみ
// =====================================================
const APP_VERSION = 'v4';
const KEY = 'kintore.v1';
const WD = ['日', '月', '火', '水', '木', '金', '土'];

// 並びは js/body.js の uM[6] と同じ
const PARTS = [
  { id: 'chest', name: '胸', hint: 'ベンチプレス・腕立て' },
  { id: 'back', name: '背中', hint: '懸垂・ローイング', back: true },
  { id: 'shoulder', name: '肩', hint: 'ショルダープレス・サイドレイズ' },
  { id: 'arm', name: '腕', hint: 'カール・プレスダウン' },
  { id: 'abs', name: '腹筋', hint: 'クランチ・レッグレイズ' },
  { id: 'leg', name: '脚', hint: 'スクワット・デッドリフト', back: false },
];

// 1週間の区切りは月曜の朝7時（月曜の7時前はまだ前の週の扱い）
const RESET_HOUR = 7;
// 体の太さ = 今週やった割合 × W_NOW + 過去 PAST_WEEKS 週の達成率 ×（1 − W_NOW）
// W_NOW を 1 にすると「今週やった部位だけ太い（月曜に全身が元に戻る）」になる
const W_NOW = 0.6;
const PAST_WEEKS = 4;
const MAX_FREQ = 3;
const KEEP_DAYS = 400; // これより古い記録は捨てる

const NATIVE_SWITCH = 'switch' in HTMLInputElement.prototype;
const buzz = (ms = 10) => { try { navigator.vibrate?.(ms); } catch {} };
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function ymd(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const fromYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
// その時刻が属する週の月曜（年月日）
function weekOf(ts = Date.now()) {
  const d = new Date(ts - RESET_HOUR * 3600000);
  return ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7));
}
function addWeeks(wk, n) {
  const d = fromYmd(wk);
  return ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * n));
}

// ---------- データ ----------
// { since: 使い始めた週, parts: { id: { freq, note, off } }, log: [{ p: 部位, t: 時刻 }] }
let data = load();
function load() {
  let j = null;
  try { j = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
  const d = { since: weekOf(), parts: {}, log: [] };
  if (j && typeof j === 'object') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(j.since)) d.since = j.since;
    const old = Date.now() - KEEP_DAYS * 86400000;
    if (Array.isArray(j.log)) d.log = j.log.filter(e => e && PARTS.some(p => p.id === e.p) && Number.isFinite(e.t) && e.t > old).map(e => ({ p: e.p, t: e.t }));
    for (const p of PARTS) {
      const s = j.parts?.[p.id];
      if (s && typeof s === 'object') d.parts[p.id] = { freq: Math.min(MAX_FREQ, Math.max(1, Math.round(s.freq) || 1)), note: String(s.note || '').slice(0, 60), off: !!s.off };
    }
  }
  for (const p of PARTS) d.parts[p.id] ||= { freq: 1, note: '', off: false };
  return d;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { toast('保存できませんでした'); }
}

const conf = (id) => data.parts[id];
const active = () => PARTS.filter(p => !conf(p.id).off);
const count = (id, wk) => data.log.reduce((n, e) => n + (e.p === id && weekOf(e.t) === wk ? 1 : 0), 0);
// その週にその部位をどれだけやったか（0〜1）
const rate = (id, wk) => Math.min(count(id, wk), conf(id).freq) / conf(id).freq;
const isDone = (id) => count(id, weekOf()) >= conf(id).freq;

// 体の太さ（0〜1）。使っていない部位は 0
function level(id) {
  if (conf(id).off) return 0;
  const wk = weekOf();
  let past = 0;
  for (let i = 1; i <= PAST_WEEKS; i++) past += rate(id, addWeeks(wk, -i));
  return W_NOW * rate(id, wk) + (1 - W_NOW) * past / PAST_WEEKS;
}
// 週全体の達成率（0〜1）
function weekRate(wk) {
  const a = active();
  const total = a.reduce((n, p) => n + conf(p.id).freq, 0);
  return total ? a.reduce((n, p) => n + Math.min(count(p.id, wk), conf(p.id).freq), 0) / total : 0;
}

function setCount(id, n) {
  const wk = weekOf();
  let c = count(id, wk);
  for (; c < n; c++) data.log.push({ p: id, t: Date.now() });
  for (; c > n; c--) {
    let last = -1;
    data.log.forEach((e, i) => { if (e.p === id && weekOf(e.t) === wk && (last < 0 || e.t >= data.log[last].t)) last = i; });
    if (last < 0) break;
    data.log.splice(last, 1);
  }
  save();
}

// スイッチを切った＝1回やった。入れ直した＝今週の最後の1回を取り消す
function toggle(id, off) {
  const part = PARTS.find(p => p.id === id); if (!part) return;
  const before = count(id, weekOf()), f = conf(id).freq;
  const after = off ? Math.min(f, before + 1) : Math.max(0, before - 1);
  setCount(id, after);
  buzz();
  if (off && Body.ok && part.back != null) Body.face(part.back);
  else if (off && Body.ok) Body.face(false);
  if (off && after < f) toast(`${part.name} ${after}/${f}回`, '元に戻す', () => { setCount(id, before); renderAnimated(); });
  clearTimeout(toggle.timer);
  toggle.timer = setTimeout(renderAnimated, 280);
}

// 並べ替えを滑らかに（FLIP: 前の位置から新しい位置へ動かす）
function renderAnimated() {
  const before = new Map([...document.querySelectorAll('.item')].map(el => [el.dataset.id, el.getBoundingClientRect().top]));
  render();
  document.querySelectorAll('.item').forEach(el => {
    const top = before.get(el.dataset.id);
    if (top == null) return;
    const dy = top - el.getBoundingClientRect().top;
    if (!dy) return;
    el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
  });
}

// ---------- 描画 ----------
let showOff = false;
let first = true;

function itemHtml(p) {
  const c = conf(p.id), n = count(p.id, weekOf()), done = n >= c.freq;
  const parts = [];
  if (c.off) parts.push('使っていない');
  else if (c.freq > 1) parts.push(`${n}/${c.freq}回`);
  parts.push(esc(c.note || p.hint));
  return `<div class="item${done && !c.off ? ' done' : ''}${c.off ? ' rest' : ''}" data-id="${p.id}">
    <div class="item-in">
      <div class="body">
        <div class="title">${p.name}</div>
        <div class="sub">${parts.join('、')}</div>
      </div>
      <input type="checkbox" switch class="tg${NATIVE_SWITCH ? '' : ' custom'}" data-tg="${p.id}" ${done ? '' : 'checked'} ${c.off ? 'disabled' : ''} aria-label="${p.name} まだ">
    </div>
  </div>`;
}

function render() {
  const wk = weekOf();
  const act = active();
  const left = act.filter(p => !isDone(p.id));
  const mon = fromYmd(wk), sun = fromYmd(addWeeks(wk, 1)); sun.setDate(sun.getDate() - 1);
  const span = `${mon.getMonth() + 1}/${mon.getDate()}（月）〜${sun.getMonth() + 1}/${sun.getDate()}（日）`;
  const pct = Math.round(weekRate(wk) * 100);

  if (!act.length) {
    $('#summary').innerHTML = `<div class="meta">${span}</div>`;
  } else if (!left.length) {
    $('#summary').innerHTML = `<div class="big all">完了</div>
      <div class="meta">${span} ・ 今週の分はすべて済んでいます</div>
      <div class="bar-prog"><i style="width:100%"></i></div>`;
  } else {
    $('#summary').innerHTML = `<div class="big">残り ${left.length}<small>部位</small></div>
      <div class="meta">${span} ・ 今週 ${pct}%</div>
      <div class="bar-prog"><i style="width:${pct}%"></i></div>`;
  }

  // これまでの週（新しい順に 8 週まで。使い始める前の週は出さない）
  const weeks = [];
  for (let i = 1; i <= 8; i++) { const w = addWeeks(wk, -i); if (w < data.since) break; weeks.push(w); }
  $('#history').hidden = !weeks.length;
  $('#history').innerHTML = weeks.length ? `<div class="hist-h">これまでの週</div><div class="hist">${weeks.map((w, i) => {
    const r = Math.round(weekRate(w) * 100), d = fromYmd(w);
    return `<div class="wk"><div class="col"><i style="height:${r}%"></i></div><div class="p">${r}%</div><div class="d">${i === 0 ? '先週' : `${d.getMonth() + 1}/${d.getDate()}`}</div></div>`;
  }).join('')}</div>` : '';

  const sorted = act.slice().sort((a, b) => isDone(a.id) - isDone(b.id)); // まだの部位を上に
  const off = PARTS.filter(p => conf(p.id).off);
  let html = sorted.map(itemHtml).join('');
  if (!act.length) html = `<div class="empty">使う部位がありません<br>下の一覧から部位を選んで「この部位を使う」をオンにしてください</div>`;
  if (off.length) {
    html += `<button class="more" id="toggle-off">${showOff || !act.length ? '使っていない部位を隠す' : `使っていない部位 ${off.length}`}</button>`;
    if (showOff || !act.length) html += off.map(itemHtml).join('');
  }
  $('#list').innerHTML = html;

  Body.set(PARTS.map(p => level(p.id)), !first);
  first = false;
}

// ---------- 部位の設定シート ----------
let cur = null; // { id, freq, n, note, off }

function openSheet(id) {
  const p = PARTS.find(x => x.id === id); if (!p) return;
  const c = conf(id);
  cur = { id, freq: c.freq, n: Math.min(count(id, weekOf()), c.freq), note: c.note, off: c.off };
  $('#sh-title').textContent = p.name;
  $('#sh-note').value = c.note;
  $('#sh-note').placeholder = `メモ（例: ${p.hint}）`;
  syncSheet();
  $('#sheet').hidden = false;
}
function closeSheet() { $('#sheet').hidden = true; cur = null; }

function syncSheet() {
  $('#sh-freq').innerHTML = Array.from({ length: MAX_FREQ }, (_, i) => `<button data-freq="${i + 1}" class="${cur.freq === i + 1 ? 'sel' : ''}">${i + 1}回</button>`).join('');
  cur.n = Math.min(cur.n, cur.freq);
  $('#sh-n').textContent = `${cur.n}回`;
  $('#sh-minus').disabled = cur.n <= 0;
  $('#sh-plus').disabled = cur.n >= cur.freq;
  const use = $('#sh-use');
  use.checked = !cur.off;
  use.className = 'tg' + (NATIVE_SWITCH ? '' : ' custom');
  $('#g-freq').hidden = $('#g-n').hidden = cur.off;
}

function saveSheet() {
  const c = conf(cur.id);
  c.freq = cur.freq;
  c.note = $('#sh-note').value.trim();
  c.off = cur.off;
  setCount(cur.id, cur.off ? count(cur.id, weekOf()) : cur.n);
  save(); closeSheet(); render();
}

// ---------- トースト ----------
let toastTimer;
function toast(msg, actLabel, act) {
  document.querySelector('.toast')?.remove();
  clearTimeout(toastTimer);
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${esc(msg)}</span>${actLabel ? `<button>${esc(actLabel)}</button>` : ''}`;
  if (act) el.querySelector('button').onclick = () => { el.remove(); act(); };
  document.body.appendChild(el);
  toastTimer = setTimeout(() => el.remove(), 4000);
}

// ---------- イベント ----------
$('#list').addEventListener('change', (e) => {
  const tg = e.target.closest('[data-tg]');
  if (tg) toggle(tg.dataset.tg, !tg.checked);
});
$('#list').addEventListener('click', (e) => {
  if (e.target.closest('[data-tg]')) return;
  if (e.target.closest('#toggle-off')) { showOff = !showOff; render(); return; }
  const row = e.target.closest('.item');
  if (row) openSheet(row.dataset.id);
});

$('#sh-freq').addEventListener('click', (e) => {
  const b = e.target.closest('[data-freq]'); if (!b) return;
  cur.freq = Number(b.dataset.freq); syncSheet();
});
$('#sh-minus').onclick = () => { cur.n = Math.max(0, cur.n - 1); syncSheet(); };
$('#sh-plus').onclick = () => { cur.n = Math.min(cur.freq, cur.n + 1); syncSheet(); };
$('#sh-use').addEventListener('change', (e) => { cur.off = !e.target.checked; syncSheet(); });
$('#sh-cancel').onclick = closeSheet;
$('#sh-save').onclick = saveSheet;
$('#sh-note').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) saveSheet(); });
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });

// シートを下に引いて閉じる
(() => {
  const sheet = document.querySelector('.sheet');
  let y0 = null, dy = 0;
  sheet.addEventListener('touchstart', (e) => {
    if (!e.target.closest('.grab, .sheet-head') || e.target.closest('button')) { y0 = null; return; }
    y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = 'none';
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    sheet.style.transform = `translateY(${dy}px)`;
    e.preventDefault();
  }, { passive: false });
  sheet.addEventListener('touchend', () => {
    if (y0 == null) return;
    y0 = null;
    sheet.style.transition = 'transform .22s ease-out';
    if (dy > 110) { sheet.style.transform = 'translateY(100%)'; setTimeout(() => { closeSheet(); sheet.style.transform = ''; }, 200); }
    else sheet.style.transform = '';
  });
})();

// 3D の体（描けない端末では枠ごと隠す。一覧はそのまま使える）
$('#body').addEventListener('bodyfail', () => { $('#stage').hidden = true; });   // 形のデータを読めなかった
if (Body.init($('#body'))) Body.drag($('#stage'));
else $('#stage').hidden = true;

// 週が変わったら（月曜の朝にアプリを開いたとき）すべてオンに戻して描き直す
let lastWeek = weekOf();
function checkWeek() { if (weekOf() !== lastWeek) { lastWeek = weekOf(); render(); } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkWeek(); });
setInterval(checkWeek, 60000);

render();

// ---------- ホーム画面に追加の案内（ブラウザで開いているときだけ・一度閉じたら出さない） ----------
(() => {
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  let seen = false; try { seen = !!localStorage.getItem('kintore.installHint'); } catch {}
  if (standalone || seen) return;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const el = $('#install');
  const show = () => { el.hidden = false; document.body.classList.add('has-install'); };
  const done = () => { el.hidden = true; document.body.classList.remove('has-install'); try { localStorage.setItem('kintore.installHint', '1'); } catch {} };
  el.querySelector('.x').onclick = done;
  if (ios) {
    el.querySelector('.msg').innerHTML = 'ホーム画面に追加すると、アプリとして全画面で使えます。<br>下の <b>共有</b> ボタン → <b>ホーム画面に追加</b>';
    show();
  } else {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      el.querySelector('.msg').textContent = 'アプリとしてインストールできます';
      const b = el.querySelector('.go'); b.hidden = false;
      b.onclick = async () => { e.prompt(); await e.userChoice.catch(() => {}); done(); };
      show();
    });
  }
})();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

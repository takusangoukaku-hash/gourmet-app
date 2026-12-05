// =====================================================
// 表示系: 地図(§6) / 一覧・検索(§7,8) / 写真(§9) / 統計・ランキング(§11)
// / 店舗詳細モーダル
// =====================================================
const Views = (() => {
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  // ---------- 星評価の表示（角丸SVG・ゴールドグラデ・半星対応） ----------
  // 文字の「★」ベタ塗りをやめ、丸みのある星形にグラデーションで立体感を出す。
  // 平均値は 0.5 刻みに丸めて半星で表現する（例: 4.3 → ★4.5相当の半星）
  const STAR_PATH = 'M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2-5.6-3.2-5.6 3.2 1.3-6.2L3 9.5l6.3-.7z';
  const STAR_EMPTY = 'var(--star-empty, #e8e0d0)'; // v426: 暗色では濃く（style で入れる。属性の fill は var() を読まない）
  const starIc = (kind, size) => {
    const p = `d="${STAR_PATH}" stroke-width="3" stroke-linejoin="round"`;
    let body;
    if (kind === 'full') body = `<path ${p} fill="url(#star-grad)" stroke="#f5a300"/>`;
    else if (kind === 'half') body = `<path ${p} style="fill:${STAR_EMPTY};stroke:${STAR_EMPTY}"/>` +
      `<path ${p} clip-path="url(#star-half)" fill="url(#star-grad)" stroke="#f5a300"/>`;
    else body = `<path ${p} style="fill:${STAR_EMPTY};stroke:${STAR_EMPTY}"/>`;
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  };
  // 星5個の並び。size は星1個の1辺(px)
  const starSvg = (r, size = 14) => {
    const v = Math.max(0, Math.min(5, Math.round((+r || 0) * 2) / 2));
    let h = '';
    for (let i = 1; i <= 5; i++) h += starIc(v >= i ? 'full' : v >= i - 0.5 ? 'half' : 'empty', size);
    return `<span class="stars-svg" role="img" aria-label="星${v}">${h}</span>`;
  };
  // 入力用ボタンの星（塗りはCSSの .on で切り替える）
  const starBtn = () => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR_PATH}"/></svg>`;
  // 味の評価の入力（0.5刻み対応）: 星の左半分タップ＝◯.5、右半分タップ＝◯.0
  // 登録フォームと記録の編集フォームで共用する
  // ★の意味を1語で（v374〜。登録・編集シートの星の右に）: 1〜1.5 いまいち／2〜2.5 まあまあ／3〜3.5 ふつう／4〜4.5 満足／5 最高
  function ratingWord(r) {
    r = Number(r) || 0;
    if (r <= 0) return '';
    if (r < 2) return 'いまいち';
    if (r < 3) return 'まあまあ';
    if (r < 4) return 'ふつう';
    if (r < 5) return '満足';
    return '最高';
  }
  function mountRatingStars(el, initial, onChange) {
    el.innerHTML = '';
    const btns = [];
    let cur = +initial || 0;
    const paint = (val) => {
      btns.forEach((b, idx) => {
        const i = idx + 1;
        b.classList.toggle('on', val >= i);
        b.classList.toggle('half', val >= i - 0.5 && val < i);
      });
    };
    for (let i = 1; i <= 5; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `星${i}（左半分で${i - 0.5}）`);
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path class="sb-base" d="${STAR_PATH}"/><path class="sb-fill" d="${STAR_PATH}" clip-path="url(#star-half)"/></svg>`;
      // キーボード操作（Enter/Space）は整数の星
      b.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cur = i; paint(cur); onChange(cur); }
      });
      el.appendChild(b);
      btns.push(b);
    }
    // 指の位置 → 値。星の左半分なら i-0.5、右半分なら i。星と星の隙間は近い方に寄せる
    const valueAt = (x) => {
      for (let idx = 0; idx < btns.length; idx++) {
        const r = btns[idx].getBoundingClientRect();
        if (x < r.left + r.width / 2) return idx + 0.5;
        const next = btns[idx + 1];
        const edge = next ? (r.right + next.getBoundingClientRect().left) / 2 : r.right;
        if (x <= edge) return idx + 1;
      }
      return btns.length;
    };
    // スマホでも0.5刻みを確実に選べるように:
    //  - 指でなぞる（ドラッグ）と、その位置の値を追いかけて表示
    //  - すでに選んでいる値と同じ場所をもう一度タップすると、.5 と整数を切り替える
    //    （小さな星の左半分を正確に狙わなくても .5 にできる）
    let pressed = false, dragging = false, startX = 0;
    el.addEventListener('pointerdown', (e) => {
      if (e.button != null && e.button !== 0) return;
      pressed = true; dragging = false; startX = e.clientX;
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      paint(valueAt(e.clientX));
      e.preventDefault();
    });
    el.addEventListener('pointermove', (e) => {
      if (!pressed) return;
      if (Math.abs(e.clientX - startX) > 6) dragging = true;
      paint(valueAt(e.clientX));
    });
    const finish = (e) => {
      if (!pressed) return;
      pressed = false;
      let v = valueAt(e.clientX);
      if (!dragging && v === cur) v = Number.isInteger(cur) ? cur - 0.5 : cur + 0.5;
      v = Math.min(5, Math.max(0.5, v));
      cur = v;
      paint(cur);
      onChange(cur);
    };
    el.addEventListener('pointerup', finish);
    el.addEventListener('pointercancel', () => { pressed = false; paint(cur); }); // 縦スクロール等で中断
    paint(cur);
  }
  // グラデーション・クリップの定義を文書に1回だけ入れる（各星が url(#…) で参照）
  (function () {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    d.innerHTML = '<svg><defs><linearGradient id="star-grad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#ffd75e"/><stop offset="1" stop-color="#f5a300"/></linearGradient>' +
      '<clipPath id="star-half"><rect x="0" y="0" width="12" height="24"/></clipPath></defs></svg>';
    document.body.appendChild(d);
  })();
  // 白黒ピクトグラム（駅・住所）
  const IC_STATION = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="3" width="12" height="13" rx="3"/><path d="M6 11h12"/><path d="M9 20l1.5-4"/><path d="M15 20l-1.5-4"/></svg>';
  const IC_PIN = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2"/></svg>';
  const IC_EDIT = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
  // Instagram風の「⋯」（横に点3つ）。投稿ヘッダー右端のメニューボタンに使う
  const IC_MORE = '<svg class="ic" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>';
  const IC_HEART = '<svg class="heart-ic" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.5S3.5 15 3.5 9.2A4.2 4.2 0 0 1 12 6.8a4.2 4.2 0 0 1 8.5 2.4C20.5 15 12 20.5 12 20.5z"/></svg>';
  // ナビ用の白黒ピクトグラム（ナビ矢印・車・電車・徒歩）
  const IC_NAV = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l18-8-8 18-2.2-7.8z"/></svg>';
  const IC_BOOKMARK = '<svg class="ic bm-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-4.5L5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';
  const IC_COMMENT = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a8.4 8.4 0 0 1-.9-4A8.4 8.4 0 0 1 12.5 3 8.4 8.4 0 0 1 21 11.5z"/></svg>';
  // ---------- 線画アイコン（v332〜 絵文字の置き換え。1組・同じ太さ。.ic=14px / .btn内16px、閉じる=.x-ic 18px、
  //            写真の仮表示=.ph-ic（箱の36%）、プロフィール写真の仮表示=.av-ic（箱の56%）） ----------
  const svgIc = (cls, body) => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const IC_X = svgIc('x-ic', '<path d="M6 6l12 12M18 6L6 18"/>');
  const IC_BOWL = svgIc('av-ic', '<path d="M3.5 11h17a8.5 8.5 0 0 1-17 0z"/><path d="M8.5 20h7"/><path d="M14 3l-6.5 8M19 4l-9 7"/>');
  const IC_DISH = svgIc('ph-ic', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/>');
  const IC_CAMERA = svgIc('ic', '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>');
  const IC_PEOPLE = svgIc('ic', '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M17.5 13.5a6.5 6.5 0 0 1 4 6.5"/>');
  const IC_SEARCH = svgIc('ic', '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>');
  const IC_MAP = svgIc('ic', '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>');
  const IC_CHECK = svgIc('ic', '<path d="M5 12.5l4.5 4.5L19 7"/>');
  const IC_CLOCK = svgIc('ic', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>');
  const IC_AI = svgIc('ic', '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="10" y="10" width="4" height="4"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>');
  const IC_IMAGES = svgIc('ic', '<rect x="3" y="7" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/><path d="M3 17l4-4 3 3 3-3 4 4"/>');
  const IC_FORK = svgIc('ic', '<path d="M7 3v7a2.5 2.5 0 0 0 5 0V3M9.5 3v18"/><path d="M17 3c-2 2-2.5 5-2.5 8h2.5v10"/>');
  const ICONS = { x: IC_X, bowl: IC_BOWL, dish: IC_DISH, camera: IC_CAMERA, people: IC_PEOPLE, search: IC_SEARCH, map: IC_MAP, check: IC_CHECK, clock: IC_CLOCK, ai: IC_AI, images: IC_IMAGES, fork: IC_FORK, bookmark: IC_BOOKMARK };
  // お気に入りマーク（小さな塗りハート）: 絵文字⭐の置き換え
  const IC_FAV = '<svg class="ic-fav" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20.5S3.5 15 3.5 9.2A4.2 4.2 0 0 1 12 6.8a4.2 4.2 0 0 1 8.5 2.4C20.5 15 12 20.5 12 20.5z"/></svg>';

  // 空状態・スケルトン（読み込み中の仮枠）の共通部品
  const emptyBox = (icon, msg, extra) => `<div class="empty">${icon ? `<div class="empty-ic">${icon}</div>` : ''}<p>${msg}</p>${extra || ''}</div>`;
  const BIG = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  const EMPTY_IC_PEOPLE = BIG('<circle cx="9" cy="8" r="3.4"/><path d="M2.6 20c0-3.4 2.9-5.5 6.4-5.5s6.4 2.1 6.4 5.5"/><path d="M16.5 5.2a3.4 3.4 0 0 1 0 6.4"/><path d="M18 14.9c2.6.5 4.5 2.4 4.5 5.1"/>');
  const EMPTY_IC_PHOTO = BIG('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.6"/><path d="m3 17 5-4 4 3 4-3 5 4"/>');
  const EMPTY_IC_FORK = BIG('<path d="M6 3v7a2 2 0 0 0 4 0V3M8 10v11"/><path d="M16 3c-1.5 0-2.5 2-2.5 4.5S15 12 16 12v9"/>');
  const EMPTY_IC_CHECK = BIG('<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>'); // 達成（v375〜）
  const SKEL_FEED = (() => {
    const card = '<div class="skel-card"><div class="skel-head"><div class="skeleton skel-avatar"></div><div class="skeleton skel-line" style="width:38%"></div></div><div class="skeleton skel-photo"></div><div class="skel-body"><div class="skeleton skel-line" style="width:28%;margin-bottom:8px"></div><div class="skeleton skel-line" style="width:62%"></div></div></div>';
    return card + card;
  })();
  const SKEL_GRID = '<div class="skel-grid">' + Array(9).fill('<div class="skeleton"></div>').join('') + '</div>';
  const SKEL_CATS = '<div class="skel-cats">' + Array(7).fill('<div class="skeleton"></div>').join('') + '</div>'; // 発見のくくり（v375〜）
  // 地図の店舗シート「フォロワーの写真」読み込み中の骨組み（人の行×2）
  const SKEL_FROWS = Array(2).fill(
    '<div class="msh-frow"><div class="skeleton skel-favatar"></div>'
    + '<div class="msh-fphotos">' + Array(3).fill('<div class="skeleton skel-fph"></div>').join('') + '</div></div>').join('');
  const IC_CAR = '<svg class="nm-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l1.6-4.2A2 2 0 0 1 7.5 6.5h9A2 2 0 0 1 18.4 7.8L20 12"/><rect x="3" y="12" width="18" height="5" rx="1.6"/><circle cx="7.5" cy="17" r="1.6"/><circle cx="16.5" cy="17" r="1.6"/></svg>';
  const IC_TRAIN = '<svg class="nm-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="3" width="12" height="13" rx="3"/><path d="M6 11h12"/><circle cx="9" cy="13.5" r="0.6"/><circle cx="15" cy="13.5" r="0.6"/><path d="M9 20l1.5-3"/><path d="M15 20l-1.5-3"/></svg>';
  const IC_WALK = '<svg class="nm-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="4.2" r="1.6"/><path d="M13 8l-1.5 3.5L14 14l1 6"/><path d="M11.5 11.5L8.5 13"/><path d="M14 12.5l3 1"/><path d="M11.5 13.5L9 20"/></svg>';
  // 「11月1日」（今年以外は「2025年11月1日」）。一覧の日付用（v338〜）
  function fmtDateJa(iso) { const d = new Date(iso); if (isNaN(d)) return ''; const y = d.getFullYear() !== new Date().getFullYear() ? `${d.getFullYear()}年` : ''; return `${y}${d.getMonth() + 1}月${d.getDate()}日`; }
  const fmtDate = (iso) => iso ? (fmtDateJa(iso) || '－') : '－'; // v341〜 「11月1日」（今年以外は「2025年11月1日」）で統一
  // 評価の数値表示は全て小数第一位まで（3 → 3.0）。値なしは呼び出し側で分岐する
  const fmtR = (r) => (Math.round((+r || 0) * 10) / 10).toFixed(1);
  // 「2時間前」「3日前」のような相対表記（フォロワーの写真の撮影時期表示用）
  const relTime = (iso) => {
    if (!iso) return '';
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 3600) return `${Math.max(1, Math.floor(s / 60))}分前`;
    if (s < 86400) return `${Math.floor(s / 3600)}時間前`;
    if (s < 86400 * 7) return `${Math.floor(s / 86400)}日前`;
    if (s < 86400 * 30) return `${Math.floor(s / 86400 / 7)}週間前`;
    if (s < 86400 * 365) return `${Math.floor(s / 86400 / 30)}ヶ月前`;
    return `${Math.floor(s / 86400 / 365)}年前`;
  };
  // date input用 YYYY-MM-DD（ローカル日付）
  const toDateInput = (iso) => {
    const d = new Date(iso);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  };

  // object URL のキャッシュ（photoId → url）。v403: 本体（大きい画像）の URL は新しい順に FULL_URL_MAX 枚まで。
  //   以前は一度作ると閉じるまで手放さず、全画面で何百枚も送るとメモリを使い続けた。
  //   古いものは、画面のどの <img> も使っていなければ手放す（使っている URL を消すと iOS が描き直すときに写真が消える）
  const urlCache = new Map();
  const FULL_URL_MAX = 24;
  const urlPinned = new Set(); // 同期版 photoUrl() で渡した URL は投稿のデータに残るので手放さない
  function cacheGet(id) {
    const u = urlCache.get(id);
    if (u) { urlCache.delete(id); urlCache.set(id, u); } // 使ったものを新しい側へ
    return u;
  }
  function cachePut(id, blob) {
    const u = URL.createObjectURL(blob);
    urlCache.set(id, u);
    if (urlCache.size > FULL_URL_MAX) {
      const inUse = new Set([...document.images].map(i => i.src));
      for (const [k, v] of urlCache) {
        if (urlCache.size <= FULL_URL_MAX) break;
        if (k === id || inUse.has(v) || urlPinned.has(k)) continue;
        urlCache.delete(k);
        setTimeout(() => URL.revokeObjectURL(v), 4000); // 読み込み途中の先読みがあっても間に合うよう少し待つ
      }
    }
    return u;
  }
  // 同期版: 本体を持つレコード、または既に作ったURLがあるときだけ返す（一覧用のメタ情報では非同期版を使う）
  function photoUrl(rec) {
    if (!rec) return null;
    if (urlCache.has(rec.id)) { urlPinned.add(rec.id); return cacheGet(rec.id); }
    if (rec.blob) { urlPinned.add(rec.id); return cachePut(rec.id, rec.blob); }
    // 別端末から取り込んだ写真はローカルにblobが無く、クラウドの公開URLで表示する
    return rec.remoteUrl || null;
  }
  // 非同期版: 本体（元画像）のURL。必要なときだけ IndexedDB から1枚読む（拡大表示・大きい表示用）
  async function fullPhotoUrl(rec) {
    if (!rec) return null;
    if (urlCache.has(rec.id)) return cacheGet(rec.id);
    if (rec.blob) return photoUrl(rec);
    if (rec.hasBlob) {
      const blob = await Store.getPhotoBlob(rec.id).catch(() => null);
      if (blob) return urlCache.has(rec.id) ? cacheGet(rec.id) : cachePut(rec.id, blob);
    }
    return rec.remoteUrl || null;
  }

  // ---------- サムネイル（グリッド・一覧用の縮小画像） ----------
  // 元の写真は大きい（数MB）ので、一覧では縮小した画像を使って表示を軽くする。
  // 一度作ったサムネイルはIndexedDBに保存し、次回からは生成せずに即表示する。
  // Retina画面でぼやけないよう長辺640px。THUMB_Vを上げると古いサムネは作り直される
  const THUMB_DIM = 640, THUMB_V = 2;
  const thumbCache = new Map(); // photoId → Promise<url>
  function thumbUrl(rec) {
    if (!rec) return Promise.resolve(null);
    if (!rec.blob && !rec.hasBlob && !rec.thumbV) return Promise.resolve(rec.remoteUrl || null); // 別端末の写真は公開URLのまま
    if (thumbCache.has(rec.id)) return thumbCache.get(rec.id);
    const p = (async () => {
      // 保存済みのサムネイル（今の規格のもの）を1枚だけ読む。古い規格（小さい320px）のものは作り直す
      let blob = null;
      if (rec.thumbV === THUMB_V) {
        const t = await Store.getThumb(rec.id).catch(() => null);
        if (t && t.v === THUMB_V && t.blob) blob = t.blob;
      }
      let full = null;
      if (!blob) {
        full = rec.blob || (rec.hasBlob ? await Store.getPhotoBlob(rec.id).catch(() => null) : null);
        if (!full) return rec.remoteUrl || null;
        try {
          const bmp = await createImageBitmap(full);
          const ar = bmp.width ? bmp.height / bmp.width : 0; // 縦横比を meta に残す（並び替え用。v331〜）
          const scale = Math.min(1, THUMB_DIM / Math.max(bmp.width, bmp.height));
          const w = Math.max(1, Math.round(bmp.width * scale));
          const h = Math.max(1, Math.round(bmp.height * scale));
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(bmp, 0, 0, w, h);
          bmp.close();
          blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
          if (blob) { rec.thumbV = THUMB_V; if (ar && !rec.ar) rec.ar = ar; Store.putPhotoThumb(rec.id, blob, THUMB_V, ar).catch(() => {}); }
        } catch (e) { blob = null; } // 生成に失敗したら元画像で表示
      }
      return URL.createObjectURL(blob || full);
    })();
    thumbCache.set(rec.id, p);
    return p;
  }
  // 保存した直後にサムネイルを作っておく（v358〜。最初にアルバムを開いたときに全部まとめて作らずに済む）。失敗しても表示時に作り直す
  function warmThumb(id, blob, ar) {
    if (!id || !blob) return;
    thumbUrl({ id, blob, hasBlob: true, ar: Number(ar) || Number(blob.aspect) || 0 }).catch(() => {});
  }
  // <img> にサムネイルを非同期で差し込む
  function setThumb(img, rec) {
    thumbUrl(rec).then(u => { if (u && img.isConnected !== false && img._fullId !== rec.id) img.src = u; }); // 本体を表示済みなら上書きしない（v392）
  }
  // 縦向きに撮った写真は横長・正方形の枠で切り抜くと大きく見切れるので、
  // 全ての<img>で読み込み完了時に縦横を比べ、縦長なら .portrait を付ける。
  // どの枠で「全体を収める」表示に切り替えるかはCSS側で指定する（アバター等は対象外）。
  // loadイベントはバブリングしないため、キャプチャで文書全体の<img>を拾う
  document.addEventListener('load', (e) => {
    const img = e.target;
    if (img && img.tagName === 'IMG' && img.naturalWidth) {
      img.classList.toggle('portrait', img.naturalHeight > img.naturalWidth);
    }
  }, true);
  // 大きく表示する写真用: サムネイルを即出ししつつ、フル解像度が読めたら差し替える
  function setFullPhoto(img, rec) {
    img._fullId = '';
    img._fullReq = rec.id; // v403: 途中で取り下げられたら（全画面の遠い写真をサムネに戻した）本体を入れない
    setThumb(img, rec);
    fullPhotoUrl(rec).then(full => {
      if (!full) return;
      const pre = new Image();
      pre.onload = () => { if (img.isConnected !== false && img._fullReq === rec.id) { img._fullId = rec.id; img.src = full; } };
      pre.src = full;
    });
  }
  // <img> を1つ作って、サムネイル→元画像の順に表示する（大きく見せる枠用）
  function fullImg(rec, extraClass) {
    const img = document.createElement('img');
    img.alt = ''; img.decoding = 'async'; if (extraClass) img.className = extraClass;
    setFullPhoto(img, rec);
    return img;
  }

  // ========== 地図（MapLibre GLネイティブ: 2本指で回転可能） ==========
  let map = null, heatOn = false, mapLoaded = false, pendingRefresh = false, mapPopup = null;
  let userMarker = null;      // 現在地マーカー（青い点）
  let placeMarker = null;     // 地名検索の目印ピン（検索した場所を示す。タップで消える）
  let lastKnownPos = null;    // 直近の現在地 { lat, lon }（ナビの出発地・ホームの「近く」に使う）
  const LAST_POS_LS = 'gourmet.lastPos', LAST_POS_TTL = 30 * 60 * 1000;
  // 現在地は端末に控え、30分以内ならホームを開いたときに位置情報の許可を求めずに使う（v325〜）
  let lastPosAt = 0;          // v394: lastKnownPos を取った時刻（古い位置を「現在地」・経路の出発地に使わない）
  const posFresh = (ms) => !!lastKnownPos && Date.now() - lastPosAt < ms;
  function rememberPos(lat, lon) {
    lastKnownPos = { lat, lon }; lastPosAt = Date.now();
    try { localStorage.setItem(LAST_POS_LS, JSON.stringify({ lat, lon, time: Date.now() })); } catch { /* noop */ }
  }
  try {
    const j = JSON.parse(localStorage.getItem(LAST_POS_LS) || 'null');
    if (j && isFinite(j.lat) && isFinite(j.lon) && Date.now() - (j.time || 0) < LAST_POS_TTL) { lastKnownPos = { lat: j.lat, lon: j.lon }; lastPosAt = j.time || 0; }
  } catch { /* noop */ }
  let mapScope = 'me';        // 地図の表示範囲: 'me' 自分のみ(既定) / 'all' 自分＋フォロー中 / 'wish' 行きたい店のみ
  let prevScope = 'me';       // 「行きたい店だけ」に入る前の表示範囲（戻すときに使う）
  let mapHasView = false;     // 一度でも視点が決まったらtrue。以降の再描画では視点を勝手に動かさない
                              // （店舗詳細を閉じたりタブを往復してもズームが戻らないように）
  let networkLoaded = false;  // フォロー中の人の記録を読み込み済みか（地図を開いたとき自動で読む）
  let networkPosts = [];      // つながっている人の投稿（地図「みんな」用）
  const mapContrib = new Map(); // 自分の店ピンに合算されたフォロワー（shopId → [{username, avatar}]）

  // 店名の表記ゆれを吸収して比較（全角半角・空白・大文字小文字の違いを無視）
  // v410: 検索の文字をそろえる（全角半角・大文字小文字・ひらがな→カタカナ・空白）。「らーめん」で「ラーメン」、「ﾗｰﾒﾝ」でも見つかる
  const searchNorm = (x) => String(x || '').normalize('NFKC').toLowerCase().replace(/[\u3041-\u3096]/g, ch => String.fromCharCode(ch.charCodeAt(0) + 0x60)).replace(/\s+/g, '');
  const searchHay = (arr) => arr.map(searchNorm).join('\u0000'); // 欄ごとにそろえてからつなぐ（欄をまたいで一致させない）
  // v396: 店×投稿の照合で何万回も呼ばれるので結果を覚えておく（NFKC の正規化が重い）
  const normNameMemo = new Map();
  const normShopName = (x) => {
    const k = String(x || '');
    let v = normNameMemo.get(k);
    if (v === undefined) { v = searchNorm(k); if (normNameMemo.size > 5000) normNameMemo.clear(); normNameMemo.set(k, v); }
    return v;
  };
  // 店名が同じ店を指しているか。完全一致に加えて「片方がもう片方を含む」も同一とみなす
  // （Google検索は「〇〇 渋谷店」、OSM検索は「〇〇」のように登録経路で名前の形式が違うため）
  function shopNamesMatch(x, y) {
    const a = normShopName(x), b = normShopName(y);
    if (!a || !b) return false;
    return a === b || (a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a)));
  }
  // フォロー中の人の投稿がこの店のものか（店名が同一視でき＋300m以内）
  // 座標が無い場合だけは、誤結合を防ぐため完全一致のみ
  function postMatchesShop(p, s) {
    if (!p || !s) return false;
    // v396: 位置が両方あれば先に距離で外す（安い判定を先に。名前の照合はその後）
    if (p.lat != null && p.lon != null && s.lat != null && s.lon != null && Store.distMeters(s.lat, s.lon, p.lat, p.lon) >= 300) return false;
    if (!shopNamesMatch(p.shopName, s.name)) return false;
    if (p.lat == null || p.lon == null || s.lat == null || s.lon == null) {
      return normShopName(p.shopName) === normShopName(s.name);
    }
    return Store.distMeters(s.lat, s.lon, p.lat, p.lon) < 300;
  }
  const followerPostsForShop = (s) => networkPosts.filter(p => postMatchesShop(p, s));

  // ========== 味覚一致率・あなた向け評価（BITEMAPの核） ==========
  // 全員の平均ではなく「自分と味覚が近い人の評価」を重視した、自分専用の店舗評価を作る。
  //  - 味覚一致率: 共通して評価した店舗での評価の近さを 0〜100% に数値化
  //  - あなた向け評価: 一致率が高い人の評価ほど重くした加重平均（自分の実体験は最重視）
  let tasteKey = '';
  let tasteRates = new Map(); // username → { rate, common }
  // 1人ぶんの投稿と自分の店から味覚一致率を出す（v394 まではホームの一致率と公開プロフィールの「食の一致度」が別の式だった。v395〜 同じ関数）。
  // myShops = [{ s, avg }]（自分の評価のある店）。返り値 { rate, common, conf }
  function matchOfPosts(posts, myShops) {
    const pairs = []; // 共通店舗ごとに [自分の平均, その人の平均]
    for (const { s, avg } of myShops) {
      const rs = posts.filter(p => p.rating && postMatchesShop(p, s)).map(p => Number(p.rating) || 0).filter(Boolean);
      if (!rs.length) continue;
      pairs.push([avg, rs.reduce((a, b) => a + b, 0) / rs.length]);
    }
    const n = pairs.length;
    if (!n) return { rate: null, common: 0, conf: 'none' };
    // 仕様: ピアソン相関係数を基本に0〜1へ正規化。相関は「上下の付け方の一致」を見るので、
    // 評価水準のずれ（常に+2上に付ける等）を拾うため評価差の近さも3割混ぜる
    const avgDiff = pairs.reduce((a, [x, y]) => a + Math.abs(x - y), 0) / n;
    const closeness = 1 - avgDiff / 4; // 差0→1、真逆(差4)→0
    let sim = closeness;
    if (n >= 3) {
      const mx = pairs.reduce((a, p) => a + p[0], 0) / n;
      const my = pairs.reduce((a, p) => a + p[1], 0) / n;
      let sxy = 0, sxx = 0, syy = 0;
      for (const [x, y] of pairs) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; }
      if (sxx > 0 && syy > 0) sim = ((sxy / Math.sqrt(sxx * syy) + 1) / 2) * 0.7 + closeness * 0.3;
    }
    // 信頼度: 共通5件未満は非表示・5〜19件は薄く・20件以上で通常表示（仕様書4-3）
    const conf = n < 5 ? 'low' : n < 20 ? 'mid' : 'high';
    return { rate: Math.max(0, Math.min(100, Math.round(sim * 100))), common: n, conf };
  }
  const myRatedShops = () => Store.shops().map(s => ({ s, avg: Store.avgRating(s.id) })).filter(x => x.avg);
  function tasteData() {
    const key = networkPosts.length + ':' + ((networkPosts[0] || {}).id || '') + ':' + Store.visits().length + ':' + (Store.rev ? Store.rev() : 0);
    if (key === tasteKey) return tasteRates;
    tasteKey = key;
    tasteRates = new Map();
    const myShops = myRatedShops();
    const byUser = new Map();
    for (const p of networkPosts) {
      if (!p.username || !p.rating) continue;
      if (!byUser.has(p.username)) byUser.set(p.username, []);
      byUser.get(p.username).push(p);
    }
    for (const [name, posts] of byUser) tasteRates.set(name, matchOfPosts(posts, myShops));
    return tasteRates;
  }
  function tasteMatch(username) {
    return tasteData().get(username) || { rate: null, common: 0 };
  }
  // 店（{name, lat, lon} があれば何でも）の「全体評価」と「あなた向け評価」。
  //  全体 = 自分＋評価した人たちの単純平均 ／ あなた向け = 一致率の2乗で重み付けした平均
  function ratingPair(shopLike) {
    const my = Store.matchShop({ name: shopLike.name, lat: shopLike.lat, lon: shopLike.lon });
    const mine = my ? Store.avgRating(my.id) : 0;
    const byUser = new Map();
    for (const p of networkPosts) {
      if (!p.rating || !postMatchesShop(p, shopLike)) continue;
      if (!byUser.has(p.username)) byUser.set(p.username, []);
      byUser.get(p.username).push(p.rating);
    }
    const parts = []; // { r, w }
    let sum = 0, n = 0, reliable = 0;
    if (mine) { parts.push({ r: mine, w: 1.0 }); sum += mine; n++; } // 自分の評価は一致率100%扱い
    for (const [name, arr] of byUser) {
      const r = arr.reduce((a, b) => a + b, 0) / arr.length;
      sum += r; n++;
      const m = tasteMatch(name);
      // 重み＝味覚一致率。一致率が出せない人はごく弱く反映
      const w = m.rate == null ? 0.15 : Math.max(0.05, m.rate / 100);
      if (m.rate != null && m.conf !== 'low') reliable++; // 一致率が計算できる（共通5件以上）人の数
      parts.push({ r, w });
    }
    if (!n) return { personal: 0, overall: 0, raters: 0, reliable: 0, conf: 'none' };
    const personal = parts.reduce((a, x) => a + x.r * x.w, 0) / parts.reduce((a, x) => a + x.w, 0);
    // 信頼度（v323〜）: 人数が少ないと「あなた向け 4.8」が誇張になるため、数字を出す条件を決める
    //   ok   … 3人以上の評価があり、一致率が計算できる人が2人以上（十分なデータ。ホームのカードにも出す）
    //   ref  … 2人以上の評価があり、一致率が計算できる人が1人以上（参考。詳細では「参考」と添えて出す）
    //   none … それ以外（データ不足。数字は出さない）
    const conf = (n >= 3 && reliable >= 2) ? 'ok' : (n >= 2 && reliable >= 1) ? 'ref' : 'none';
    return {
      personal: Math.round(personal * 10) / 10,
      overall: Math.round(sum / n * 10) / 10,
      raters: n, reliable, conf,
    };
  }
  // 「★5 を付けた人」の数（v318〜）。平均は人数が増えるほど 4 点台に寄り ★5 の店が見分けにくくなるため、平均とは別に数える。
  // 数えるのは自分と、味覚一致率 FIVE_MATCH_MIN% 以上（共通5件以上）の人だけ。誰でも数えると、ほとんどの店に付いて意味が薄れる
  const FIVE_MATCH_MIN = 70;
  const FIVE_MIN_RATING = 4.5; // v356〜 ★5 だけでなく ★4.5 以上を「最高評価」として数える（利用者の希望）
  function fiveStarFans(shopLike) {
    const users = new Set();
    let mine = false;
    const my = Store.matchShop({ name: shopLike.name, lat: shopLike.lat, lon: shopLike.lon });
    if (my && Store.visitsOf(my.id).some(v => (Number(v.rating) || 0) >= FIVE_MIN_RATING)) mine = true;
    const meName = (Store.getProfile() || {}).username;
    for (const p of networkPosts) {
      if ((Number(p.rating) || 0) < FIVE_MIN_RATING || !p.username || p.username === meName || !postMatchesShop(p, shopLike)) continue;
      const m = tasteMatch(p.username);
      if (m.rate != null && m.conf !== 'low' && m.rate >= FIVE_MATCH_MIN) users.add(p.username);
    }
    return { n: users.size + (mine ? 1 : 0), mine };
  }

  // 一致率バッジ（緑）: 一致率が計算できる人にだけ出す
  // 一致率と一緒に共通店舗数と信頼度を出す（v323〜）: 「82%」だけでは根拠が分からないため
  //   共通5件未満 … 「共通2店」（%は出さない。v335〜「データ不足」の文字はやめた） ／ 5〜19件 … 「一致 82%・共通7店」を薄く（参考）
  //   20件以上   … 「一致 82%・共通24店」を通常表示
  function tasteBadge(username, small) {
    const m = tasteMatch(username);
    if (!m.common) return '';
    const sm = small ? ' small' : '';
    if (m.rate == null || m.conf === 'low') {
      return `<span class="tm-badge low${sm}" title="共通して評価した店が5件未満のため、一致率はまだ出せません">共通${m.common}店</span>`;
    }
    const tip = m.conf === 'mid' ? `共通して評価した店が${m.common}件。20件以上で十分なデータになります` : `共通して評価した店が${m.common}件`;
    return `<span class="tm-badge${sm}${m.conf === 'mid' ? ' dim' : ''}" title="${tip}">味覚一致 ${m.rate}%<span class="tm-n">・共通${m.common}店${m.conf === 'mid' ? '・参考' : ''}</span></span>`;
  }

  const networkById = new Map(); // ピンfeature id → 投稿データ（他人のピンのポップアップ用）
  // ピンfeature id → 本人＋フォロワーの評価プール（味＝各評価、店の3軸＝人ごとの値）
  //  { taste:[], casual:[], atmosphere:[], speed:[] }。ポップアップで平均を出すのに使う
  const mapStats = new Map();
  // 平均を出す小ヘルパー: 味は小数第1位、店の3軸(気軽さ/雰囲気/早さ)は .0/.5 に丸める
  const avgOf = (rs) => rs.length ? Math.round(rs.reduce((a, b) => a + b, 0) / rs.length * 10) / 10 : 0;
  const bandOf = (avg) => (Math.round(avg * 10) % 10) >= 5 ? 1 : 0; // .5以上か（白い点の有無）
  function fmtStatAvg(rs, half) {
    if (!rs || !rs.length) return null;
    let a = rs.reduce((x, y) => x + y, 0) / rs.length;
    a = half ? Math.round(a * 2) / 2 : Math.round(a * 10) / 10;
    return a.toFixed(1);
  }


  // ベクトル地図（MapLibre GL）: iPhone の「マップ」（Apple Maps）を手本にした自前スタイル
  //  - ラベルは「都市名（広域のみ）・駅名（ズーム12以上）・主要施設」だけに限定
  //  - 道路名・番地・細かな地名は非表示ですっきりさせる
  //  - ベクトル描画なのでズーム中のちらつき（白黒タイル）も起きない
  const JA_NAME = ['coalesce', ['get', 'name:ja'], ['get', 'name']];
  const FONT = ['NotoSansCJKjp-Regular'];

  function baseMapStyle(dark) {
    // Apple Maps参考の配色（ライト/ダーク）
    const c = dark ? {
      bg: '#212227', water: '#17344d', park: '#26372a', wood: '#223125',
      building: '#2a2b31', roadMinor: '#33353b', roadMain: '#4a4d56',
      roadCasing: '#1b1c20', highway: '#8d7439', rail: '#50525a',
      boundary: '#4a4658', text: '#c9c7c2', halo: '#1a1b1f',
      station: '#8fb0e8', poi: '#98938a',
    } : {
      // iPhone のマップ（標準）の配色: 明るい生成りの陸・澄んだ水色の海・やわらかい緑の公園・
      // 白い道路に淡い縁・黄色い高速道路・薄いグレーの建物
      bg: '#f6f4ef', water: '#9fd2f3', park: '#c4e6af', wood: '#b7dea0',
      // v323: 幹線道路の縁・鉄道・駅名を少し強くし、位置関係をつかみやすくする（全体の薄さは保つ）
      building: '#e6e3dd', roadMinor: '#ffffff', roadMain: '#ffffff',
      roadCasing: '#d6d0c4', highway: '#fdd56a', rail: '#b9b4aa',
      boundary: '#b7aec9', text: '#4a4844', halo: '#ffffff',
      station: '#2457b8', poi: '#7d796f',
    };
    const label = (id, layer, filter, minzoom, size, color, haloW) => ({
      id, type: 'symbol', source: 'omt', 'source-layer': layer, minzoom,
      filter,
      layout: {
        'text-field': JA_NAME, 'text-font': FONT, 'text-size': size,
        'text-max-width': 9, 'text-padding': 4,
      },
      paint: {
        'text-color': color,
        'text-halo-color': c.halo, 'text-halo-width': haloW,
      },
    });
    // 周辺施設（POI）: Google/Apple地図のように拡大すると店舗・コンビニ等を表示
    //  種別で色分け（飲食=オレンジ / 買い物・コンビニ=青 / その他=緑）
    const POI_COLOR = ['match', ['get', 'class'],
      ['restaurant', 'fast_food', 'cafe', 'bar', 'beer', 'pub', 'ice_cream', 'food_court'], '#ef6c34',
      ['convenience', 'grocery', 'supermarket', 'shop', 'clothing_store', 'bakery',
        'books', 'gift', 'florist', 'butcher', 'bicycle', 'car', 'laundry', 'department_store'], '#3478f6',
      '#12a56b'];
    // 名前があり、かつ別途表示している種別（駅・大学・公園など）を除いたPOIのみ
    const POI_FILTER = ['all',
      ['has', 'name'],
      ['!', ['in', ['get', 'class'],
        ['literal', ['railway', 'bus', 'college', 'stadium', 'museum', 'zoo', 'aquarium',
          'theme_park', 'castle', 'airport', 'park', 'cemetery', 'ferry_terminal', 'harbor']]]]];
    return {
      version: 8,
      glyphs: 'https://maps.gsi.go.jp/xyz/noto-jp/{fontstack}/{range}.pbf',
      sources: {
        omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': c.bg } },
        { id: 'landcover-wood', type: 'fill', source: 'omt', 'source-layer': 'landcover',
          filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-color': c.wood, 'fill-opacity': 0.6 } },
        { id: 'landcover-grass', type: 'fill', source: 'omt', 'source-layer': 'landcover',
          filter: ['==', ['get', 'class'], 'grass'], paint: { 'fill-color': c.park, 'fill-opacity': 0.5 } },
        { id: 'landuse-green', type: 'fill', source: 'omt', 'source-layer': 'landuse',
          filter: ['in', ['get', 'class'], ['literal', ['pitch', 'cemetery', 'stadium']]],
          paint: { 'fill-color': c.park, 'fill-opacity': 0.6 } },
        { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park',
          paint: { 'fill-color': c.park, 'fill-opacity': 0.75 } },
        { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water',
          paint: { 'fill-color': c.water } },
        { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway',
          paint: { 'line-color': c.water, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.7, 16, 3] } },
        { id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14,
          paint: { 'fill-color': c.building, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0.4, 16, 0.9] } },
        // 道路（細い順に重ねる）
        { id: 'road-service', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 14,
          filter: ['in', ['get', 'class'], ['literal', ['service', 'track', 'path']]],
          paint: { 'line-color': c.roadMinor, 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 0.6, 18, 4] } },
        { id: 'road-minor-casing', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 13,
          filter: ['==', ['get', 'class'], 'minor'],
          layout: { 'line-cap': 'round' },
          paint: { 'line-color': c.roadCasing, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1.6, 18, 9] } },
        { id: 'road-minor', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12,
          filter: ['==', ['get', 'class'], 'minor'],
          layout: { 'line-cap': 'round' },
          paint: { 'line-color': c.roadMinor, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.7, 13, 1, 18, 7.5] } },
        { id: 'road-mid-casing', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 10,
          filter: ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary']]],
          layout: { 'line-cap': 'round' },
          paint: { 'line-color': c.roadCasing,
            'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.0, 13, 2.2, 18, 12] } },
        { id: 'road-mid', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 10,
          filter: ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary']]],
          layout: { 'line-cap': 'round' },
          paint: { 'line-color': c.roadMain,
            'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 13, 1.5, 18, 10] } },
        { id: 'road-major-casing', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 7,
          filter: ['in', ['get', 'class'], ['literal', ['primary', 'trunk']]],
          layout: { 'line-cap': 'round' },
          paint: { 'line-color': c.roadCasing,
            'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.0, 12, 2.8, 14, 5.5, 18, 16] } },
        { id: 'road-major', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 7,
          filter: ['in', ['get', 'class'], ['literal', ['primary', 'trunk']]],
          layout: { 'line-cap': 'round' },
          paint: { 'line-color': c.roadMain,
            'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.7, 12, 2.0, 14, 4.0, 18, 14] } },
        { id: 'motorway-casing', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 6,
          filter: ['==', ['get', 'class'], 'motorway'],
          layout: { 'line-cap': 'round' },
          paint: { 'line-color': dark ? '#5c4c22' : '#e8bd50',
            'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.7, 10, 1.7, 13, 4.5, 18, 15] } },
        { id: 'motorway', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 6,
          filter: ['==', ['get', 'class'], 'motorway'],
          layout: { 'line-cap': 'round' },
          paint: { 'line-color': c.highway,
            'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.5, 10, 1.2, 13, 3.2, 18, 12] } },
        { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 11,
          filter: ['==', ['get', 'class'], 'rail'],
          paint: { 'line-color': c.rail, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.8, 16, 2.2] } },
        // 国・都道府県の境界。世界全体まで引いても国の形が分かるよう z0 から表示する
        { id: 'boundary', type: 'line', source: 'omt', 'source-layer': 'boundary',
          filter: ['<=', ['get', 'admin_level'], 4],
          paint: { 'line-color': c.boundary,
            'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.5, 5, 1],
            'line-dasharray': [3, 2] } },
        // ===== ラベル（国名・都市名・駅名・主要施設のみ）=====
        // 国名: 広域（z1〜）で表示。Googleマップのように引いた状態でも地名が分かる
        label('place-country', 'place',
          ['==', ['get', 'class'], 'country'], 1,
          ['interpolate', ['linear'], ['zoom'], 1, 10, 5, 13], c.text, 1.4),
        label('place-city', 'place',
          ['==', ['get', 'class'], 'city'], 4,
          ['interpolate', ['linear'], ['zoom'], 5, 10, 12, 13], c.text, 1.4),
        label('place-town', 'place',
          ['==', ['get', 'class'], 'town'], 9,
          ['interpolate', ['linear'], ['zoom'], 9, 9.5, 14, 12], c.text, 1.3),
        // 駅名: ある程度拡大したとき（z12〜）のみ表示
        label('station-label', 'poi',
          ['==', ['get', 'class'], 'railway'], 12,
          ['interpolate', ['linear'], ['zoom'], 12, 10.5, 16, 13.5], c.station, 1.5),
        // 主要施設のみ: 大学・スタジアム・博物館・動物園・遊園地・城など
        // （病院はOSM上でクリニックとの区別が曖昧なため表示しない）
        label('poi-major', 'poi',
          ['any',
            ['all', ['==', ['get', 'class'], 'college'], ['==', ['get', 'subclass'], 'university']],
            ['in', ['get', 'class'], ['literal', ['stadium', 'museum', 'zoo', 'aquarium', 'theme_park', 'castle']]],
          ], 14,
          10.5, c.poi, 1.2),
        // 空港
        label('airport-label', 'aerodrome_label',
          ['has', 'iata'], 9, 10.5, c.poi, 1.2),
        // 周辺施設の名前（拡大したz16〜）。点は出さず名前のみ。種別で色分け
        // 駅名などより優先度は低く、重なると隠れる
        { id: 'poi-labels', type: 'symbol', source: 'omt', 'source-layer': 'poi', minzoom: 16,
          filter: POI_FILTER,
          layout: {
            'text-field': JA_NAME, 'text-font': FONT, 'text-size': 10.5,
            'text-max-width': 8,
            'symbol-sort-key': ['coalesce', ['get', 'rank'], 100], // rankが小さい=重要を優先
          },
          paint: {
            'text-color': POI_COLOR, 'text-halo-color': c.halo, 'text-halo-width': 1.2,
          } },
      ],
    };
  }

  // 味の評価(0〜5)→ピンの色（凡例のr1〜r5と同じ）
  // 評価の色（色相を大きく離してくっきり）: ★1灰→★2青→★3緑→★4橙→★5赤。[0]=評価なし（薄灰）
  const PIN_COLORS = ['#CBD5E1', '#94A3B8', '#3B82F6', '#22C55E', '#F59E0B', '#EF4444'];
  const WISH_COLOR = '#8B5CF6'; // 行きたい店のピン（評価色と混ざらない紫）
  // ピンの拡大率（地図の倍率 → 何倍で描くか）。拡大したとき小さすぎないよう、z15で1.4倍・z18で1.75倍（v310〜）
  const PIN_SCALE_STOPS = [[4, 0.85], [12, 1], [15, 1.4], [18, 1.75]];
  const pinScaleAt = (z) => {
    const st = PIN_SCALE_STOPS;
    if (z <= st[0][0]) return st[0][1];
    for (let i = 1; i < st.length; i++) {
      if (z <= st[i][0]) { const [z0, s0] = st[i - 1], [z1, s1] = st[i]; return s0 + (s1 - s0) * (z - z0) / (z1 - z0); }
    }
    return st[st.length - 1][1];
  };
  // 倍率に合わせて変わる値（ピンの大きさ・ラベル位置など）を MapLibre の式にする
  const byPinScale = (f) => ['interpolate', ['linear'], ['zoom'], ...PIN_SCALE_STOPS.flatMap(([z, sc]) => [z, f(sc)])];
  const colorByR = (prop) => ['match', ['get', prop],
    0, PIN_COLORS[0], 1, PIN_COLORS[1], 2, PIN_COLORS[2], 3, PIN_COLORS[3], 4, PIN_COLORS[4], 5, PIN_COLORS[5],
    PIN_COLORS[3]];
  // v431: まとまりの件数の文字は丸と同じ色みの濃い色（グラデーションの丸に黒い文字が浮いていた）
  const CLUSTER_TEXT = ['#1E293B', '#1E293B', '#0E1838', '#0B3A1E', '#4A2203', '#3A0808'];
  const clusterTextByR = (prop) => ['match', ['get', prop],
    0, CLUSTER_TEXT[0], 1, CLUSTER_TEXT[1], 2, CLUSTER_TEXT[2], 3, CLUSTER_TEXT[3], 4, CLUSTER_TEXT[4], 5, CLUSTER_TEXT[5],
    CLUSTER_TEXT[3]];
  // 料理ジャンルフィルタ（複数選択可。空 = すべて表示）
  const mapGenreFilter = new Set();
  let buildMapGenreChips = null; // 地図の絞り込みパネルのジャンルチップを組み直す（initMapで実体を設定）

  function shopMatchesGenre(shopId) {
    if (!mapGenreFilter.size) return true;
    return Store.visitsOf(shopId).some(v => (v.dishGenres || []).some(g => mapGenreFilter.has(g)));
  }

  // 地図上の検索バーによるキーワード絞り込み（店名・駅・地名・ジャンル）
  let mapKeyword = '';
  function shopMatchesKeyword(s) {
    const kw = searchNorm(mapKeyword);
    if (!kw) return true;
    const hay = searchHay([s.name, s.station, s.city, s.pref, s.address, s.shopGenre,
      ...Store.visitsOf(s.id).flatMap(v => v.dishGenres || [])]);
    return hay.includes(kw);
  }

  // 星評価フィルタ（味＝メイン＋店の評価3軸）
  const AXIS_LABEL = { taste: '味', casual: 'カジュアル度', atmosphere: '雰囲気', speed: '提供の早さ' };
  function shopMatchesAxes(shop) {
    const tasteMin = +($('#mf-taste').value || 0);
    // 味は平均だけでなく、1回でも★tasteMin以上の記録があれば通す（検索タブと同じ基準。
    // ピンの色は平均評価のままなので、平均で超えている店との違いは色でわかる）
    if (tasteMin > 0 && Store.avgRating(shop.id) < tasteMin
      && !Store.visitsOf(shop.id).some(v => (v.rating || 0) >= tasteMin)) return false;
    for (const k of ['casual', 'atmosphere', 'speed']) {
      const min = +($('#mf-' + k).value || 0);
      if (min > 0 && (shop[k] || 0) < min) return false;
    }
    return true;
  }

  // ピンの見方（v323〜）: 色・頭の印・まとまりの意味。凡例の ? から開け、地図を初めて開いたときに一度だけ出す
  function showMapLegendHelp() {
    const body = $('#modal-body');
    modalShopId = null;
    const pin = (color, mark) => `<span class="lg-pin" style="--c:${color}"><i class="lg-head ${mark}"></i></span>`;
    body.innerHTML = `<h2>ピンの見方</h2>
      <div class="lg-sec">色＝味の平均</div>
      <div class="lg-row">${[1, 2, 3, 4, 5].map(r => pin(PIN_COLORS[r], 'dot')).join('')}${pin(WISH_COLOR, 'dot')}
        <span class="lg-txt">★1 → ★5。紫は「行きたい店」</span></div>
      <div class="lg-sec">頭の印</div>
      <div class="lg-row">${pin(PIN_COLORS[4], 'dot')}<span class="lg-txt"><b>白丸</b>　ふつう（平均 ○.0〜○.4）</span></div>
      <div class="lg-row">${pin(PIN_COLORS[4], 'half')}<span class="lg-txt"><b>白の半月</b>　平均 ○.5 以上</span></div>
      <div class="lg-row">${pin(PIN_COLORS[4], 'star')}<span class="lg-txt"><b>金の★</b>　あなたか味覚の近い人が ★4.5 以上を付けた店</span></div>
      <div class="lg-sec">引いたとき</div>
      <div class="lg-row"><span class="lg-cluster"><i></i><b>12</b></span><span class="lg-txt">近い店は丸にまとまり、中に件数。色はその中で一番評価が高い店の色</span></div>
      <div class="lg-sec">長押し</div>
      <div class="lg-row">${pin(WISH_COLOR, 'dot')}<span class="lg-txt">地図を長押しすると、その場所に行きたい店を追加できます</span></div>
      <p class="hint" style="margin:12px 0 0">この説明は地図の左下の「?」からいつでも開けます。</p>`;
    $('#modal').classList.remove('modal-full');
    $('#modal').classList.remove('hidden');
  }
  // v398: まとまりの波紋。描くのは地図タブを開いていて、画面にまとまりがあるときだけ（それ以外は止めて電池を食わない）。
  //   約 20 回/秒に間引き、動きを減らす設定の端末では出さない
  let clusterPulseOn = false;
  const CLUSTER_R = 21;
  function startClusterPulse() {
    if (clusterPulseOn || !map) return;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    clusterPulseOn = true;
    const PERIOD = 2400, W1 = 6, OP0 = 0.5;
    let last = 0, hasClusters = false, checkedAt = 0, idle = true;
    // v406: 地図を開いていない・裏に回ったときはループごと止める（以前は描かないだけで毎フレーム起きていた）。
    //   再開は地図タブに入ったとき（enterMapTab）と前面に戻ったとき。まとまりが無いあいだは 1 秒に1回の見回りだけ
    const frame = (now) => {
      if (!map || !map.getLayer('cluster-pulse')) { clusterPulseOn = false; return; }
      const active = document.body.dataset.tab === 'map' && !document.hidden;
      if (!active) {
        if (!idle) { map.setPaintProperty('cluster-pulse', 'circle-stroke-opacity', 0); idle = true; }
        clusterPulseOn = false; return;
      }
      if (now - checkedAt > 1000) { // まとまりが見えているか（1 秒に1回だけ数える）
        checkedAt = now;
        try { hasClusters = map.queryRenderedFeatures({ layers: ['clusters'] }).length > 0; } catch { hasClusters = false; }
      }
      if (!hasClusters) {
        if (!idle) { map.setPaintProperty('cluster-pulse', 'circle-stroke-opacity', 0); idle = true; }
        setTimeout(() => requestAnimationFrame(frame), 1000);
        return;
      }
      requestAnimationFrame(frame);
      if (now - last < 50) return;
      last = now;
      idle = false;
      const t = (now % PERIOD) / PERIOD;
      const e = 1 - (1 - t) * (1 - t); // ease-out（現在地の波紋と同じ）
      map.setPaintProperty('cluster-pulse', 'circle-stroke-width', W1 * e);
      map.setPaintProperty('cluster-pulse', 'circle-stroke-opacity', OP0 * (1 - e));
    };
    requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && document.body.dataset.tab === 'map') startClusterPulse(); });

  function initMap() {
    if (map) return;
    const help = $('#map-legend-help');
    if (help) help.addEventListener('click', showMapLegendHelp);
    const dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    // MapLibre GLネイティブ: 2本指ドラッグ（スマホ）/右ドラッグ（PC）で回転できる
    map = new maplibregl.Map({
      container: 'map-canvas',
      style: baseMapStyle(dark),
      // minZoom 0: Googleマップのように世界全体まで引いて見られるようにする
      center: [139.7671, 35.6812], zoom: 11, minZoom: 0, maxZoom: 20,
      attributionControl: { compact: true },
    });
    // ズーム＋コンパス（回転リセット）は右下へ（左上は検索バーが重なるため）
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    wireMapLongPress(); // 長押しで「ここに行きたい店を追加」（v370〜）
    // 現在地ボタン: ワンタップで現在地周辺へ移動（ズーム16まで寄る）。現在地は青い点で表示
    map.addControl(new maplibregl.GeolocateControl({
      positionOptions: { enableHighAccuracy: true, timeout: 8000 },
      fitBoundsOptions: { maxZoom: 16 },
      trackUserLocation: false,
      showUserLocation: true,
    }), 'bottom-right');
    // v429: 「行きたい店を追加」の ＋ は右下のボタンの列（現在地・拡大縮小・方位・ⓘ）の上に置く。
    // 固定の bottom: 168px では、iPhone で ⓘ が列の下に入ると列が上へ伸び、＋ が現在地のボタンに重なっていた
    const placeAddBtn = () => {
      const btn = $('#map-add'), view = $('#view-map');
      const grp = document.querySelector('#map-canvas .maplibregl-ctrl-bottom-right');
      if (!btn || !view || !grp) return;
      const tops = [...grp.children].filter(c => c.offsetHeight > 0).map(c => c.getBoundingClientRect().top);
      const vb = view.getBoundingClientRect().bottom;
      if (!tops.length || !vb) return; // 地図を開いていない（大きさ 0）ときは測らない
      btn.style.bottom = Math.max(120, Math.round(vb - Math.min(...tops) + 12)) + 'px';
    };
    map.on('load', placeAddBtn); map.on('resize', placeAddBtn);
    if (window.ResizeObserver) { const g = document.querySelector('#map-canvas .maplibregl-ctrl-bottom-right'); if (g) new ResizeObserver(placeAddBtn).observe(g); }
    window.__placeMapAddBtn = placeAddBtn;
    // 出典表示(ⓘ)は初期状態では閉じておき、タップしたときだけ詳細を開く
    // （MapLibreはデータ読み込みのたびに開き直すことがあるため、読み込み完了後に閉じる）
    const closeAttrib = () => {
      const attrib = document.querySelector('#map-canvas details.maplibregl-ctrl-attrib');
      if (!attrib) return;
      // MapLibreはopen属性とcompact-showクラスの両方で開閉を管理しているため、両方閉じる
      attrib.removeAttribute('open');
      attrib.classList.remove('maplibregl-compact-show');
    };
    map.once('idle', () => setTimeout(closeAttrib, 150));
    map.on('error', (e) => console.warn('MapLibre:', e && e.error));

    map.on('load', () => {
      mapLoaded = true;

      // 店のピン: 細身の涙型（v307〜）。グラデーションや縁取りを使わない平らな一色で、頭に丸
      //   白丸   … 平均が .0〜.4 の店と、行きたい店（紫）
      //   白半月 … 平均が .5 以上（あと一歩でワンランク上）の店（v322〜。v309〜v321 は金丸だったが ★と紛らわしいため白の◐に）
      //   金の★ … 自分か味覚一致率 FIVE_MATCH_MIN% 以上の人が ★5 を付けた店（v320〜。fiveStarFans。半月より優先）
      //   金色は「★5 の印」だけに使う
      // 色は凡例（★1〜★5・行きたい紫）と同じ。地図に沈まないよう足元に薄い影だけ付ける
      const DROP_ZOOM = 13; // 店名ラベルを出し始める倍率
      const MK_W = 32, MK_H = 31; // 画像の大きさ（1倍）。ピン本体は左寄せの幅19・高さ30、先端は (10, 30)、右側は影（v311〜幅15→19）
      const PIN_STAR = '#ffcf40'; // ★5 の印の金
      const PIN_PX = 4; // 最大1.75倍に拡大しても粗くならないよう4倍の解像度で描く
      const makeMarker = (color, mark) => { // mark: 'dot' | 'half' | 'star'
        const PX = PIN_PX;
        const c = document.createElement('canvas');
        c.width = MK_W * PX; c.height = MK_H * PX;
        const g = c.getContext('2d');
        g.scale(PX, PX);
        // 足元の影（先端から右上へ斜めに伸びる、ぼかした楕円）
        g.save();
        g.translate(14.5, 27.5); g.rotate(-0.6); g.scale(1, 0.38);
        const sg = g.createRadialGradient(0, 0, 0, 0, 0, 8.5);
        sg.addColorStop(0, 'rgba(0,0,0,0.28)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = sg; g.beginPath(); g.arc(0, 0, 8.5, 0, Math.PI * 2); g.fill();
        g.restore();
        // 本体（涙型・一色）: 頭の丸は半径9.3、先端まで高さ30
        g.beginPath();
        g.moveTo(10, 30);
        g.bezierCurveTo(8.7, 24.8, 0.7, 17, 0.7, 9.5);
        g.arc(10, 9.5, 9.3, Math.PI, 0);
        g.bezierCurveTo(19.3, 17, 11.3, 24.8, 10, 30);
        g.closePath();
        g.fillStyle = color; g.fill();
        g.beginPath();
        if (mark === 'star') {
          // 頭の中の小さな金の★（外半径5.4・内半径2.3、角を少し丸める）
          for (let k = 0; k < 10; k++) {
            const rr = k % 2 ? 2.3 : 5.4, a = -Math.PI / 2 + k * Math.PI / 5;
            g[k ? 'lineTo' : 'moveTo'](10 + rr * Math.cos(a), 9.7 + rr * Math.sin(a));
          }
          g.closePath();
          // 橙（★4）のピンでも金が沈まないよう、細い白の縁を下に敷いてから金で塗る
          g.lineJoin = 'round'; g.lineWidth = 2.2; g.strokeStyle = '#ffffff'; g.stroke();
          g.fillStyle = PIN_STAR; g.fill();
          g.lineWidth = 0.6; g.strokeStyle = PIN_STAR; g.stroke();
        } else {
          g.arc(10, 9.5, 3.8, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
          if (mark === 'half') {
            // 白の半月（◐）: 左半分をピンの色でくり抜き、細い白の縁だけ残す
            g.beginPath(); g.arc(10, 9.5, 2.7, Math.PI / 2, Math.PI * 3 / 2); g.closePath();
            g.fillStyle = color; g.fill();
          }
        }
        return g.getImageData(0, 0, c.width, c.height);
      };
      PIN_COLORS.forEach((col, i) => {
        map.addImage('mk-' + i, makeMarker(col, 'dot'), { pixelRatio: PIN_PX });            // 白丸
        map.addImage('mk-' + i + '-hi', makeMarker(col, 'half'), { pixelRatio: PIN_PX });    // 平均 .5 以上は白の半月
        map.addImage('mk-' + i + '-five', makeMarker(col, 'star'), { pixelRatio: PIN_PX });  // ★5 の印は金の★
      });
      map.addImage('mk-wish', makeMarker(WISH_COLOR, 'dot'), { pixelRatio: PIN_PX });
      // 先端を店の位置に合わせる（画像の左下を基準に、先端までの 10px だけ左へ・1px 下へ）
      const MARKER_LAYOUT = {
        'icon-size': byPinScale(sc => sc),
        'icon-anchor': 'bottom-left', 'icon-offset': [-10, 1],
        'icon-allow-overlap': true, 'icon-ignore-placement': true,
      };

      // 店舗ピン（クラスター付き）。近い店の点は1つにまとめ、件数を丸の中に出す
      map.addSource('shops', {
        type: 'geojson', data: { type: 'FeatureCollection', features: [] },
        cluster: true, clusterMaxZoom: 11, clusterRadius: 40, // z12以上でピンが個別化し店名を表示できる
        clusterProperties: { maxR: ['max', ['get', 'r']] }, // まとまりの色＝中で一番評価の高い店の色
      });
      // まとまり（クラスター）の見た目: Leaflet.markercluster 風の「丸＋外側の淡い輪」（v321〜）
      //   丸も輪も、中で一番評価の高い店の評価色（★5 の店を含めば赤）。中に件数を黒文字で出す
      //   v320 までの「乗せると範囲を囲む」表示と、件数での色分けはやめた
      // v398: まとまりの丸から、現在地と同じ「波紋」が広がる。v430〜 丸の縁（半径 21px）から外へ 6px だけ広がる帯（縁取りの幅を 0 → 6px。塗りの円だと丸の中に透けて見えた）
      map.addLayer({ id: 'cluster-pulse', type: 'circle', source: 'shops',
        filter: ['has', 'point_count'],
        paint: { 'circle-radius': CLUSTER_R, 'circle-opacity': 0, 'circle-blur': 0.1,
          'circle-stroke-width': 0, 'circle-stroke-color': colorByR('maxR'), 'circle-stroke-opacity': 0,
          'circle-stroke-width-transition': { duration: 0 }, 'circle-stroke-opacity-transition': { duration: 0 } } });
      startClusterPulse();
      // v430〜 丸は濃い内側＋薄い輪の2色をやめ、中心が濃く縁へ薄くなるグラデーション。
      //   縁のはっきりした薄い丸（clusters。タップもこれ）に、中心から縁へ消えていく丸（circle-blur 1）を重ねる
      map.addLayer({ id: 'clusters', type: 'circle', source: 'shops',
        filter: ['has', 'point_count'],
        paint: { 'circle-radius': CLUSTER_R, 'circle-color': colorByR('maxR'), 'circle-opacity': 0.28 } });
      map.addLayer({ id: 'cluster-core', type: 'circle', source: 'shops',
        filter: ['has', 'point_count'],
        paint: { 'circle-radius': CLUSTER_R, 'circle-color': colorByR('maxR'), 'circle-opacity': 0.92, 'circle-blur': 1 } });
      map.addLayer({ id: 'cluster-count', type: 'symbol', source: 'shops',
        filter: ['has', 'point_count'],
        layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': FONT,
          'text-size': 13, 'text-allow-overlap': true, 'text-ignore-placement': true },
        // 地図の文字は細字しか無い（地理院の noto-jp）ので、同じ色の縁取り 0.35px で太字に見せる
        paint: { 'text-color': clusterTextByR('maxR'), 'text-halo-color': clusterTextByR('maxR'), 'text-halo-width': 0.35 } });
      // symbol-sort-key: 値が大きいほど上に描画される。
      // ピンが重なったとき、評価（平均）の高い店が上に来るよう ravg を指定する。
      const RATING_ONTOP = ['coalesce', ['get', 'ravg'], 0];
      map.addLayer({ id: 'pins', type: 'symbol', source: 'shops',
        filter: ['!', ['has', 'point_count']],
        layout: Object.assign({}, MARKER_LAYOUT, {
          'icon-image': ['concat', 'mk-', ['to-string', ['get', 'r']],
            ['case', ['==', ['get', 'five'], 1], '-five', ['==', ['get', 'hi'], 1], '-hi', '']],
          'symbol-sort-key': RATING_ONTOP, // 重なり時は評価の高い方を上に
        }) });
      // お気に入り★（ピンの頭の右上）は v323 で廃止（「行きたい」のしおりと紛らわしいため。データの favorite は残す）
      // 店名＋ジャンルのラベル。拡大（z13〜）してからピンの上に表示する。
      // symbol-sort-key: 値が小さいほど優先。評価が高い店を優先表示したいので -ravg を使う
      // （重なって片方しか出せないときは評価が高いほうの店名が残る）
      // 店名ラベルはピンの頭のすぐ上（文字10px＝1em、ピンの高さ30px×拡大率＋2px）
      const PIN_LABEL_OFFSET = byPinScale(sc => ['literal', [0, -+((30 * sc + 2) / 10).toFixed(2)]]);
      const labelLayout = {
        'text-field': ['case', ['==', ['get', 'genre'], ''], ['get', 'name'],
          ['concat', ['get', 'name'], '\n', ['get', 'genre']]],
        'text-font': FONT, 'text-size': 10, 'text-anchor': 'bottom', 'text-max-width': 12,
        'symbol-sort-key': ['-', 0, ['coalesce', ['get', 'ravg'], 0]],
      };
      const labelPaint = { 'text-color': dark ? '#e8e6e1' : '#3a3833',
        'text-halo-color': dark ? '#1a1b1f' : '#ffffff', 'text-halo-width': 1.2 };
      map.addLayer({ id: 'pin-labels-hi', type: 'symbol', source: 'shops', minzoom: DROP_ZOOM,
        filter: ['!', ['has', 'point_count']],
        layout: Object.assign({}, labelLayout, { 'text-offset': PIN_LABEL_OFFSET }), paint: labelPaint });
      // v379〜 引いているとき（z10〜DROP_ZOOM）は評価の高い店（★4.5 以上か金の★）だけ店名を出す。重なれば自動で隠れる（text-optional）。
      // まとまり（cluster）のある 'shops' に z13 未満の文字の層を足すとタイルが描けなくなったため、評価の高い店だけの別ソース 'shops-hi' に描く
      map.addSource('shops-hi', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'pin-labels-lo', type: 'symbol', source: 'shops-hi', minzoom: 10, maxzoom: DROP_ZOOM,
        layout: { 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 9.5, 'text-anchor': 'bottom', 'text-max-width': 10,
          'text-offset': PIN_LABEL_OFFSET, 'text-optional': true, 'symbol-sort-key': ['-', 0, ['coalesce', ['get', 'ravg'], 0]] },
        paint: labelPaint });

      // 行きたい店（紫のピン）。評価色と混ざらないよう独立したソースで描く
      map.addSource('wishes', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'wish-pins', type: 'symbol', source: 'wishes',
        layout: Object.assign({}, MARKER_LAYOUT, { 'icon-image': 'mk-wish' }) });
      map.addLayer({ id: 'wish-labels-hi', type: 'symbol', source: 'wishes', minzoom: DROP_ZOOM,
        layout: { 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 10,
          'text-anchor': 'bottom', 'text-offset': PIN_LABEL_OFFSET, 'text-max-width': 12 },
        paint: { 'text-color': WISH_COLOR,
          'text-halo-color': dark ? '#1a1b1f' : '#ffffff', 'text-halo-width': 1.2 } });

      // タップ: ピン → 店舗ポップアップ / クラスター → ズームイン / 行きたい → 行きたいポップアップ
      // ピンが重なっているとき（同じビルの店など）は一覧から選ぶ（v371〜）
      map.on('click', 'pins', (e) => {
        if (mapPick) return; // v423: 位置を指定している間はピンのシートを開かない（指定の印と決定のボタンが隠れていた）
        // 描かれているピンだけでなく、重なって隠れているピン（同じ座標の店）も元データから拾う
        const q = map.project(e.features[0].geometry.coordinates);
        const near = map.querySourceFeatures('shops').filter(x => !x.properties.cluster && x.geometry && x.geometry.type === 'Point')
          .filter(x => { const s2 = map.project(x.geometry.coordinates); return Math.abs(s2.x - q.x) <= 14 && Math.abs(s2.y - q.y) <= 20; });
        const uniq = [...new Map([...near, e.features[0]].map(x => [x.properties.id, x.properties])).values()];
        if (uniq.length > 1) { openClusterList(uniq); return; }
        openPinPopup(e.features[0]);
      });
      map.on('click', 'wish-pins', (e) => { if (!mapPick) openWishPopup(e.features[0]); });
      const zoomCluster = (e) => {
        const f = e.features[0];
        const src = map.getSource('shops');
        src.getClusterExpansionZoom(f.properties.cluster_id).then(z => {
          if (mapPick) { map.easeTo({ center: f.geometry.coordinates, zoom: z }); return; } // v423: 位置の指定中は一覧を出さず寄せるだけ
          // ズームしても分かれないほど近いまとまりは、中の店の一覧を出す（v371〜）。
          // v394: clusterMaxZoom が 11 なので展開の z は 12 までしか返らず、以前の「z15 以上」は一度も成り立たなかった。
          // 中の店が 120m 以内に収まっていれば一覧、それ以外はズーム
          if ((f.properties.point_count || 0) <= 40) {
            src.getClusterLeaves(f.properties.cluster_id, 40, 0).then(leaves => {
              const pts = leaves.map(l => l.geometry && l.geometry.coordinates).filter(Boolean);
              const c0 = pts[0];
              const tight = c0 && pts.every(c => haversine({ lat: c0[1], lon: c0[0] }, { lat: c[1], lon: c[0] }) <= 120);
              if (tight) openClusterList(leaves.map(l => l.properties));
              else map.easeTo({ center: f.geometry.coordinates, zoom: z });
            }).catch(() => map.easeTo({ center: f.geometry.coordinates, zoom: z }));
            return;
          }
          map.easeTo({ center: f.geometry.coordinates, zoom: z });
        });
      };
      map.on('click', 'clusters', zoomCluster);
      ['pins', 'clusters', 'wish-pins'].forEach(id => {
        map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; });
      });

      refreshMapData(true);
      // 初めて地図を開いたときだけ、ピンの見方を案内する（記録が1件以上あるとき）
      try {
        if (!localStorage.getItem('gourmet.mapLegendSeen') && Store.shops().length) {
          localStorage.setItem('gourmet.mapLegendSeen', '1');
          setTimeout(showMapLegendHelp, 600);
        } else {
          $('.map-legend-float').classList.add('mini'); // 2回目からは色の凡例を畳み「?」だけ（v340〜）
        }
      } catch { /* noop */ }
      ensureNetworkLoaded(); // 初回の地図読み込み後にもフォロー中の記録を重ねる
      if (pendingRefresh) { pendingRefresh = false; }
      // 現在地を青い点で表示（地図は動かさない。許可済みなら再確認なしで表示される）
      locateUser(false);
    });

    // 料理ジャンルフィルタのチップ（複数選択可）。記録したことのあるジャンルだけ出す
    const bar = $('#map-genre-filter');
    buildMapGenreChips = () => {
      const used = [...new Set(Store.visits().flatMap(v => v.dishGenres || []))];
      bar.innerHTML = used.map(g =>
        `<button type="button" class="chip${mapGenreFilter.has(g) ? ' on' : ''}" data-g="${esc(g)}">${esc(g)}</button>`).join('');
      bar.classList.toggle('hidden', !used.length);
    };
    buildMapGenreChips();
    bar.addEventListener('click', (e) => {
      const c = e.target.closest('.chip');
      if (!c) return;
      const g = c.dataset.g;
      if (mapGenreFilter.has(g)) { mapGenreFilter.delete(g); c.classList.remove('on'); }
      else { mapGenreFilter.add(g); c.classList.add('on'); }
      refitMap();
    });

    // 味の評価の星チップ（★3以上/★4以上/★5だけ。もう一度押すと解除）→ 内部の#mf-tasteへ
    document.querySelectorAll('.map-star-chip').forEach(b => b.addEventListener('click', () => {
      const next = $('#mf-taste').value === b.dataset.r ? '0' : b.dataset.r;
      $('#mf-taste').value = next;
      document.querySelectorAll('.map-star-chip').forEach(x => x.classList.toggle('on', x.dataset.r === next && next !== '0'));
      refitMap();
    }));

    // 店の評価3軸（気軽さ・雰囲気・早さ）のセレクト
    ['#mf-casual', '#mf-atmosphere', '#mf-speed'].forEach(sel =>
      $(sel).addEventListener('change', refitMap));

    // 「詳細」で絞り込み（ジャンル・味・お店の評価）を開閉
    $('#map-detail-toggle').addEventListener('click', () => {
      $('#map-detail-filters').classList.toggle('hidden');
      $('#map-detail-toggle').classList.toggle('on', !$('#map-detail-filters').classList.contains('hidden'));
    });

    // 検索バー: タップで絞り込みパネルを開き、入力でピンをキーワード絞り込み
    // 地図の検索欄は普段は丸いボタンだけ。タップで開き、空のまま離れたら閉じる（v340〜）
    const msf = $('.map-search-field');
    $('#map-search-open').addEventListener('click', () => { msf.classList.remove('collapsed'); setTimeout(() => $('#map-search').focus(), 50); });
    // v417: 欄にまだフォーカスがあるときは閉じない（× で消して欄へ戻したとき、閉じて打てなくなる）
    $('#map-search').addEventListener('blur', () => { setTimeout(() => { if (!$('#map-search').value.trim() && document.activeElement !== $('#map-search')) msf.classList.add('collapsed'); }, 200); });
    // v417: 検索の語を消す ×（探すの検索欄と同じ。語があるときだけ出る）。消すと絞り込みと目印を外し、続けて打てるよう欄へ
    $('#map-kw-clear').addEventListener('click', () => { const i = $('#map-search'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); });
    $('#map-search').addEventListener('focus', () => {
      $('#map-filter-panel').classList.remove('hidden');
      $('.map-scope').classList.add('hidden'); // 詳細検索と重なるため、パネル表示中は隠す
      $('#map-detail-filters').classList.add('hidden'); // 開くたびに詳細は閉じた状態から
      $('#map-detail-toggle').classList.remove('on');
      buildMapGenreChips(); // 記録済みジャンルでチップを作り直す
      // 星チップの選択状態を現在の絞り込みに合わせる
      const tv = $('#mf-taste').value;
      document.querySelectorAll('.map-star-chip').forEach(x => x.classList.toggle('on', x.dataset.r === tv && tv !== '0'));
    });
    // 検索した場所へ移動して目印ピンを立てる（候補タップ・Enterの両方から使う）
    const gotoPlace = (r, label) => {
      hideMapSuggest();
      $('#map-search').blur(); // キーボードと絞り込みパネルを閉じて地図を見せる
      $('#map-filter-panel').classList.add('hidden');
      $('.map-scope').classList.remove('hidden');
      // 地名で自分のピンまで絞り込まれて消えないよう、キーワード絞り込みは解除して移動する
      if (mapKeyword) { mapKeyword = ''; if (mapLoaded) refreshMapData(false); }
      showPlaceMarker(r.lat, r.lon, label || r.name);
      map.easeTo({ center: [r.lon, r.lat], zoom: Math.max(map.getZoom(), 14), duration: 800 });
      mapHasView = true;
    };

    // 入力中の地名・駅名の候補（Photon。Nominatimは規約上、自動補完に使えない）
    const sugBox = $('#map-suggest');
    let sugTimer = null, sugSeq = 0;
    const hideMapSuggest = () => { sugBox.classList.add('hidden'); sugBox.innerHTML = ''; };
    const showMapSuggest = (q) => {
      clearTimeout(sugTimer);
      if (q.length < 2) { hideMapSuggest(); return; }
      sugTimer = setTimeout(async () => {
        const seq = ++sugSeq;
        const c = map ? map.getCenter() : null;
        const rows = await Api.suggestPlaces(q, c && c.lat, c && c.lng).catch(() => []);
        // 追い越された応答や、入力がもう変わっている場合は捨てる
        if (seq !== sugSeq || $('#map-search').value.trim() !== q) return;
        if (!rows.length) { hideMapSuggest(); return; }
        sugBox.innerHTML = rows.map((r, i) => `
          <button type="button" class="map-sug-row" data-i="${i}">
            <span class="ms-sug-name">${esc(r.name)}</span>
            ${r.kind ? `<span class="ms-sug-kind">${esc(r.kind)}</span>` : ''}
            <span class="ms-sug-addr">${esc(r.address || '')}</span>
          </button>`).join('');
        sugBox.classList.remove('hidden');
        sugBox.querySelectorAll('.map-sug-row').forEach(b => {
          b.addEventListener('click', () => {
            const r = rows[+b.dataset.i];
            $('#map-search').value = r.name;
            gotoPlace(r);
          });
        });
      }, 350);
    };
    // 候補の外（地図など）をタップしたら候補を閉じる
    document.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('#map-suggest') && !e.target.closest('.map-search-field')) hideMapSuggest();
    }, true);

    let mapKwTimer = null;
    $('#map-search').addEventListener('input', () => {
      clearTimeout(mapKwTimer);
      const q = $('#map-search').value.trim();
      // 入力を消したら地名検索の目印も片付ける
      if (!q && placeMarker) { placeMarker.remove(); placeMarker = null; }
      showMapSuggest(q);
      mapKwTimer = setTimeout(() => {
        mapKeyword = q;
        refitMap();
      }, 300);
    });
    // 検索キー（Enter）: 駅名・地名をジオコーディングしてその周辺へ飛び、目印ピンを立てる
    $('#map-search').addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const q = $('#map-search').value.trim();
      if (!q) return;
      clearTimeout(mapKwTimer);
      clearTimeout(sugTimer);
      hideMapSuggest();
      App.toast('場所を検索中…');
      try {
        const results = await Api.searchPlaces(q);
        const r = (results || []).find(x => x.lat != null && x.lon != null);
        if (!r) { App.toast('場所が見つかりませんでした'); return; }
        gotoPlace(r, r.name || q);
      } catch { App.toast('場所の検索に失敗しました'); }
    });
    $('#map-panel-close').addEventListener('click', () => {
      $('#map-filter-panel').classList.add('hidden');
      $('.map-scope').classList.remove('hidden');
      $('#map-search').blur();
    });

    // 表示範囲の切替（自分のみ / 自分＋つながり）
    document.querySelectorAll('.ms-btn').forEach(b => b.addEventListener('click', async () => {
      const scope = b.dataset.scope;
      if (scope === mapScope) return;
      const me = (typeof Cloud !== 'undefined') ? Cloud.getUser() : null;
      if (scope === 'all' && !me) { App.toast('「フォロー中」はログインすると使えます'); return; }
      mapScope = scope;
      $('#map-wish-btn').classList.remove('on'); // 行きたいのみ表示は解除
      document.querySelectorAll('.ms-btn').forEach(x => x.classList.toggle('on', x === b));
      if (scope === 'all') { App.toast('フォロー中の人の店を読み込み中…'); await loadNetworkPosts(); }
      refitMap();
    }));

    // 検索バー横のしおり: 行きたい店（紫ピン）だけの表示に切り替え（もう一度押すと元へ）
    $('#map-wish-btn').addEventListener('click', () => {
      if (mapScope === 'wish') {
        mapScope = prevScope || 'me';
        $('#map-wish-btn').classList.remove('on');
        refitMap();
        return;
      }
      if (!Store.wishes().some(w => w.lat != null)) {
        App.toast('行きたい店はまだありません。ホームの投稿のしおりマークから保存できます');
        return;
      }
      prevScope = mapScope;
      mapScope = 'wish';
      $('#map-wish-btn').classList.add('on');
      refitMap();
    });

    $('#map-pick-ok').addEventListener('click', () => {
      if (!mapPick) return;
      const c = map.getCenter(); const cb = mapPick.cb;
      endMapPick();
      cb({ lat: c.lat, lon: c.lng });
    });
    $('#map-pick-cancel').addEventListener('click', endMapPick);
    $('#map-locate').addEventListener('click', () => locateUser(true));
    // 行きたい店を追加（v376〜）: 画面の中央の位置で、長押しと同じ流れ（周辺の店の候補 → 店名）
    const addBtn = $('#map-add');
    if (addBtn) addBtn.addEventListener('click', () => { if (!map) return; const c = map.getCenter(); onMapLongPress(c.lat, c.lng); });
    $('#map-nearby').addEventListener('click', () => openNearby());
    $('#map-heat').addEventListener('click', toggleHeat);
  }

  // 地名検索の目印ピン（墨色のピン＋場所名のラベル）。もう一度検索すると付け替え、
  // ピンをタップするか検索欄を空にすると消える
  function showPlaceMarker(lat, lon, name) {
    if (placeMarker) { placeMarker.remove(); placeMarker = null; }
    const el = document.createElement('div');
    el.className = 'place-marker';
    el.innerHTML = `
      <span class="place-marker-label">${esc(name)}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 22s7-7.6 7-12.5A7 7 0 0 0 5 9.5C5 14.4 12 22 12 22z" fill="#1F1E1D" stroke="#fff" stroke-width="1.5"/>
        <circle cx="12" cy="9.5" r="2.6" fill="#fff"/>
      </svg>`;
    el.addEventListener('click', () => { if (placeMarker) { placeMarker.remove(); placeMarker = null; } });
    placeMarker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([lon, lat]).addTo(map);
  }

  // 現在地を取得して地図上に青い点で表示（recenter=true なら地図を現在地へ移動）
  function locateUser(recenter) {
    if (!navigator.geolocation) { App.toast('位置情報が利用できません'); return; }
    if (recenter) App.toast('現在地を取得中…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const ll = [pos.coords.longitude, pos.coords.latitude];
        rememberPos(pos.coords.latitude, pos.coords.longitude);
        if (!userMarker) {
          const el = document.createElement('div');
          el.className = 'user-loc';
          el.innerHTML = '<span class="user-loc-pulse"></span><span class="user-loc-dot"></span>';
          userMarker = new maplibregl.Marker({ element: el }).setLngLat(ll).addTo(map);
        } else {
          userMarker.setLngLat(ll);
        }
        if (recenter) map.easeTo({ center: ll, zoom: Math.max(map.getZoom(), 15) });
      },
      () => { if (recenter) App.toast('現在地を取得できませんでした（位置情報を許可してください）'); }, // v393: 黙って呼ぶ地図の読み込み時はトーストを出さない
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  }

  // 指定した店舗へのナビ: 車/電車/徒歩を選んで地図アプリ（Googleマップ）でルート表示
  function openNav(s) {
    if (!s || s.lat == null || s.lon == null) { App.toast('この店には位置がありません'); return; }
    const dest = `${s.lat},${s.lon}`;
    const modes = [
      { key: 'driving', label: '車', icon: IC_CAR },
      { key: 'transit', label: '電車', icon: IC_TRAIN },
      { key: 'walking', label: '徒歩', icon: IC_WALK },
    ];
    const ov = document.createElement('div');
    ov.className = 'modal nav-sheet';
    ov.innerHTML = `<div class="nav-sheet-box">
        <div class="nav-sheet-title">${esc(s.name)} へのルート</div>
        <div class="nav-sheet-sub">移動手段を選ぶと地図アプリでルートを表示します</div>
        <div class="nav-modes">
          ${modes.map(m => `<button type="button" class="nav-mode" data-mode="${m.key}">
            <span class="nm-ic">${m.icon}</span><span class="nm-label">${m.label}</span></button>`).join('')}
        </div>
        <button type="button" class="btn nav-cancel">キャンセル</button>
      </div>`;
    const close = () => ov.remove();
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    ov.querySelector('.nav-cancel').addEventListener('click', close);
    ov.querySelectorAll('.nav-mode').forEach(btn => btn.addEventListener('click', () => {
      const origin = posFresh(10 * 60 * 1000) ? `&origin=${lastKnownPos.lat},${lastKnownPos.lon}` : ''; // 古ければ地図アプリの現在地に任せる（v394）
      const url = `https://www.google.com/maps/dir/?api=1&destination=${dest}${origin}&travelmode=${btn.dataset.mode}`;
      window.open(url, '_blank', 'noopener');
      close();
    }));
    document.body.appendChild(ov);
  }

  // 現在地を取得（キャッシュがあれば即返す）。Promiseで返す
  function currentPosition() {
    return new Promise((resolve, reject) => {
      // v394: 控えは2分以内のものだけ即返す。古ければ取り直し、取れなければ控え（30分以内）で代用
      if (posFresh(2 * 60 * 1000)) { resolve(lastKnownPos); return; }
      const fallback = () => (posFresh(LAST_POS_TTL) ? resolve(lastKnownPos) : reject());
      if (!navigator.geolocation) { fallback(); return; }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          rememberPos(pos.coords.latitude, pos.coords.longitude);
          resolve(lastKnownPos);
        },
        () => fallback(),
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
      );
    });
  }

  // 2点間の直線距離（メートル）: ハーサイン公式
  function haversine(a, b) {
    const R = 6371000, toRad = (d) => d * Math.PI / 180;
    const dLat = toRad(b.lat - a.lat), dLon = toRad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // 移動手段ごとの平均速度（m/分）。直線距離に道のり係数1.3を掛けて概算
  const NEARBY_SPEED = { walk: 80, car: 400 };
  const DETOUR = 1.3;
  const fmtDist = (m) => m < 1000 ? `${Math.round(m / 10) * 10}m` : `${(m / 1000).toFixed(1)}km`;
  const etaMin = (straightM, mode) => Math.max(1, Math.round(straightM * DETOUR / NEARBY_SPEED[mode]));
  // 分を「◯分／◯時間◯分」に整形（60分以上は時間表記）
  const fmtEta = (min) => {
    if (min < 60) return `約${min}分`;
    const h = Math.floor(min / 60), m = min % 60;
    return m ? `約${h}時間${m}分` : `約${h}時間`;
  };

  // 出発地（現在地または指定した駅・地名）から、絞り込み条件に合う店を近い順に一覧表示
  async function openNearby() {
    // 地図と同じ絞り込み（ジャンル・星・キーワード）＋位置情報のある店だけ
    const shops = Store.shops().filter(s =>
      s.lat != null && s.lon != null &&
      shopMatchesGenre(s.id) && shopMatchesAxes(s) && shopMatchesKeyword(s));

    // 絞り込み条件の見出し
    const axisActive = ['taste', 'casual', 'atmosphere', 'speed']
      .filter(k => +($('#mf-' + k).value || 0) > 0)
      .map(k => AXIS_LABEL[k] + '★' + $('#mf-' + k).value + '+');
    const cond = [...mapGenreFilter, ...axisActive].join('・') || 'すべての店';

    let mode = 'walk';
    let origin = null;      // { lat, lon }
    let originLabel = '';   // 表示用（「現在地」や駅名）
    let rows = [];

    const ov = document.createElement('div');
    ov.className = 'modal nearby-modal';
    ov.innerHTML = `<div class="nearby-box">
        <div class="nearby-head">
          <div>
            <div class="nearby-title">近い順に表示</div>
            <div class="nearby-cond">${esc(cond)}　${shops.length}件</div>
          </div>
          <button type="button" class="nearby-close" aria-label="閉じる">${IC_X}</button>
        </div>
        <div class="nearby-origin">
          <div class="nb-origin-row">
            <input type="text" class="nb-origin-input" placeholder="駅・地名で出発地を指定" autocomplete="off">
            <button type="button" class="btn small nb-origin-search">検索</button>
            <button type="button" class="btn small nb-origin-here">現在地</button>
          </div>
          <div class="nb-origin-label"></div>
          <div class="nb-origin-results hidden"></div>
        </div>
        <div class="nearby-modes">
          <button type="button" class="nb-mode on" data-mode="walk">${IC_WALK}<span>徒歩</span></button>
          <button type="button" class="nb-mode" data-mode="car">${IC_CAR}<span>車</span></button>
        </div>
        <div class="nearby-list"></div>
      </div>`;
    const listEl = ov.querySelector('.nearby-list');
    const labelEl = ov.querySelector('.nb-origin-label');
    const resultsEl = ov.querySelector('.nb-origin-results');
    const inputEl = ov.querySelector('.nb-origin-input');

    const renderRows = () => {
      labelEl.textContent = origin ? `出発地: ${originLabel}` : '';
      if (!origin) {
        listEl.innerHTML = '<div class="empty"><p>出発地を指定してください。<br>「現在地」または駅・地名で検索できます。</p></div>';
        return;
      }
      if (!rows.length) {
        listEl.innerHTML = '<div class="empty"><p>条件に合う店が見つかりません</p></div>';
        return;
      }
      listEl.innerHTML = rows.map((r, i) => {
        const avg = Store.avgRating(r.s.id);
        return `<div class="nearby-row" data-shop="${r.s.id}">
            <span class="nb-rank">${i + 1}</span>
            <div class="nb-main">
              <div class="nb-name">${esc(r.s.name)}</div>
              <div class="nb-sub">${esc(shopLabelGenre(r.s) || '')}${avg ? '　★' + fmtR(avg) : ''}</div>
            </div>
            <div class="nb-eta">
              <div class="nb-time">${fmtEta(etaMin(r.dist, mode))}</div>
              <div class="nb-dist">${fmtDist(r.dist * DETOUR)}</div>
            </div>
            <button type="button" class="btn small nb-go" data-shop="${r.s.id}">ここへ行く</button>
          </div>`;
      }).join('');
    };

    const recompute = () => {
      rows = origin
        ? shops.map(s => ({ s, dist: haversine(origin, { lat: s.lat, lon: s.lon }) }))
            .sort((a, b) => a.dist - b.dist)
        : [];
      renderRows();
    };

    const setOrigin = (lat, lon, label) => {
      origin = { lat, lon }; originLabel = label;
      resultsEl.classList.add('hidden'); resultsEl.innerHTML = '';
      recompute();
    };

    // 現在地を出発地にする
    const useCurrent = async () => {
      try { App.toast('現在地を取得中…'); const p = await currentPosition(); locateUser(false); setOrigin(p.lat, p.lon, '現在地'); }
      catch { App.toast('現在地を取得できませんでした（位置情報を許可してください）'); }
    };
    // 駅・地名で検索して出発地の候補を出す
    const searchOrigin = async () => {
      const q = inputEl.value.trim();
      if (!q) return;
      resultsEl.classList.remove('hidden');
      resultsEl.innerHTML = '<div class="nb-origin-loading">検索中…</div>';
      try {
        const places = await Api.searchPlaces(q);
        if (!places.length) { resultsEl.innerHTML = '<div class="nb-origin-loading">見つかりませんでした</div>'; return; }
        resultsEl.innerHTML = places.slice(0, 6).map((p, i) =>
          `<button type="button" class="nb-origin-item" data-i="${i}">
             <span class="nb-oi-name">${esc(p.name)}</span>
             <span class="nb-oi-addr">${esc(p.address || '')}</span>
           </button>`).join('');
        resultsEl.querySelectorAll('.nb-origin-item').forEach(btn => btn.addEventListener('click', () => {
          const p = places[+btn.dataset.i];
          setOrigin(p.lat, p.lon, p.name);
        }));
      } catch { resultsEl.innerHTML = '<div class="nb-origin-loading">検索に失敗しました</div>'; }
    };

    const close = () => ov.remove();
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    ov.querySelector('.nearby-close').addEventListener('click', close);
    ov.querySelector('.nb-origin-here').addEventListener('click', useCurrent);
    ov.querySelector('.nb-origin-search').addEventListener('click', searchOrigin);
    inputEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); searchOrigin(); } });
    ov.querySelectorAll('.nb-mode').forEach(btn => btn.addEventListener('click', () => {
      mode = btn.dataset.mode;
      ov.querySelectorAll('.nb-mode').forEach(b => b.classList.toggle('on', b === btn));
      renderRows();
    }));
    listEl.addEventListener('click', (e) => {
      const go = e.target.closest('.nb-go');
      if (go) { openNav(Store.getShop(go.dataset.shop)); return; }
      const row = e.target.closest('.nearby-row');
      if (row) { close(); showShop(row.dataset.shop); }
    });
    document.body.appendChild(ov);
    renderRows();

    // 初期は現在地を試す（取れなければ駅・地名の指定を促す）
    try { const p = await currentPosition(); locateUser(false); if (!origin) setOrigin(p.lat, p.lon, '現在地'); } // v396: 待っている間に駅・地名を選んでいたら上書きしない
    catch { /* 現在地が取れなければユーザーが駅・地名を指定 */ }
  }

  // 店の代表ジャンル: よく食べる料理ジャンル → なければ店舗ジャンル
  function shopLabelGenre(s) {
    const tally = new Map();
    for (const v of Store.visitsOf(s.id)) {
      for (const g of (v.dishGenres || [])) tally.set(g, (tally.get(g) || 0) + 1);
    }
    const top = [...tally.entries()].sort((a, b) => b[1] - a[1])[0];
    return top ? top[0] : (s.shopGenre || '');
  }





  // ピンをタップ → 自分の店はデザイン案準拠の店舗シート（上に地図が見えたまま）
  // つながりの人だけの店はポップアップ（誰の訪問か・平均・投稿へ）
  // まとまり・重なったピンの中の店を一覧で選ぶ（v371〜）。評価の高い順。自分の店は店シート、フォロワーだけの店はその人の店シート
  function openClusterList(props) {
    const items = [...new Map(props.map(p => [p.id, p])).values()].map(p => {
      const mine = p.kind !== 'other';
      const s = mine ? Store.getShop(p.id) : null;
      const g = !mine ? networkById.get(p.id) : null;
      const r = mine ? (s ? Store.avgRating(s.id) : 0) : (g && g.rating ? g.rating : 0);
      return { p, mine, s, g, r, name: p.name || (s && s.name) || (g && g.name) || '' };
    }).filter(x => x.mine ? !!x.s : !!x.g).sort((a, b) => b.r - a.r);
    if (!items.length) return;
    if (mapPopup) { try { mapPopup.remove(); } catch { /* noop */ } }
    openActionSheet(items.slice(0, 40).map(x => ({ // v394: 12 店で黙って切らない（シートはスクロールする）
      label: `${x.name}${x.r ? `　★${fmtR(x.r)}` : ''}${x.mine ? '' : '　フォロー中'}`,
      onClick: () => { if (x.mine) showMapShopSheet(x.s.id); else showNetShopSheet(x.g); },
    })));
  }
  function openPinPopup(feature) {
    if (mapPopup) mapPopup.remove();
    if (feature.properties.kind === 'other') {
      // フォロワーだけの店も自分の店と同じ店舗シートで表示する
      const g = networkById.get(feature.properties.id);
      if (g) showNetShopSheet(g);
      return;
    }
    showMapShopSheet(feature.properties.id);
  }

  // 地図で自分の店をタップしたときの画面（デザイン案準拠）。
  // 上部は透過で地図（ピン）が見えたまま、下からシートが上がる:
  //  ＜戻る・♥・共有 / 店の写真＋名前＋★平均(N件の投稿)＋ジャンル・駅＋ボタン /
  //  あなたの写真（横スワイプ、★と日付） / フォロワーの写真（人ごとに3枚＋相対時刻）

  // ---------- 店シートの共通部品（v336〜。モック: 写真→店名→駅→タイル4つ→要点行） ----------
  // 現在地（控え）からの徒歩の目安（分）。控えが無ければ 0
  function walkMinutes(lat, lon) {
    if (!posFresh(LAST_POS_TTL) || lat == null || lon == null) return 0; // v396: 30分より古い現在地では出さない
    return Math.max(1, Math.round(haversine(lastKnownPos, { lat, lon }) / 80));
  }
  const IC_SHARE_S = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4"/><path d="M8 7l4-3.5L16 7"/><path d="M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7"/></svg>';
  const IC_PLUS = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>';
  // 「5/30」のような短い日付（写真タイルの隅用）
  function fmtDateShort(iso) { const d = new Date(iso); return isNaN(d) ? '' : `${d.getMonth() + 1}/${d.getDate()}`; }
  // 店シートのつまみを上に引き上げたら全画面へ（v377〜）。上端（scrollTop 0 付近）で 40px 以上上へ動かしたときだけ
  function wireSheetPullUp(ov, onUp) {
    const sheet = ov.querySelector('.msh-sheet');
    const handle = ov.querySelector('.msh-handle');
    if (!sheet || !handle) return;
    let y0 = null;
    const start = (e) => { const t = e.touches ? e.touches[0] : e; y0 = t.clientY; };
    const move = (e) => {
      if (y0 == null) return;
      const t = e.touches ? e.touches[0] : e;
      if (y0 - t.clientY > 40) { y0 = null; onUp(); }
    };
    const end = () => { y0 = null; };
    for (const el of [handle, sheet]) {
      el.addEventListener('touchstart', (e) => { if (el === sheet && sheet.scrollTop > 4) return; start(e); }, { passive: true });
      el.addEventListener('touchmove', (e) => { if (el === sheet && sheet.scrollTop > 4) { y0 = null; return; } move(e); }, { passive: true });
      el.addEventListener('touchend', end, { passive: true });
    }
    handle.addEventListener('click', onUp);
  }
  // o = { hasPhoto, name, station, heroLabel, tiles: [{cls, icon, label, primary}], facts: [{k, v, star}] }
  function sheetHeadHtml(o) {
    const facts = (o.facts || []).filter(f => f && f.v !== '' && f.v != null);
    const tiles = (o.tiles || []).filter(Boolean);
    return `
      <div class="msh-handle"></div>
      <button type="button" class="msh-close" aria-label="閉じる">${IC_X}</button>
      <button type="button" class="msh-hero" aria-label="${esc(o.heroLabel || '開く')}">${o.hasPhoto ? '<img alt="" decoding="async">' : IC_DISH}</button>
      <button type="button" class="msh-name">${esc(o.name || '')}</button>
      ${o.station ? `<div class="msh-meta">${esc(o.station)}</div>` : ''}
      <div class="msh-tiles">${tiles.map(t => `<button type="button" class="msh-tile ${t.cls}${t.primary ? ' pri' : ''}">${t.icon}<span>${esc(t.label)}</span></button>`).join('')}</div>
      ${facts.length ? `<div class="msh-facts">${facts.map(f => `<div class="msh-fact"><div class="k">${esc(f.k)}</div><div class="v">${f.star ? starIc('full', 13) : ''}${esc(f.v)}</div></div>`).join('')}</div>` : ''}`;
  }
  let mapSheetSeq = 0;
  async function showMapShopSheet(shopId) {
    const s = Store.getShop(shopId);
    if (!s) return;
    const vs = Store.visitsOf(shopId);
    const mySeq = ++mapSheetSeq;
    const photos = (await Store.allPhotos()).filter(p => p.shopId === shopId);
    if (mySeq !== mapSheetSeq) return; // v423: 読み込みの間に別のピンを押したら、後の方だけ開く（シートが2枚重なっていた）
    const vById = new Map(vs.map(v => [v.id, v]));
    const shotTime = (p) => {
      const v = vById.get(p.visitId);
      return (v && v.datetime) ? new Date(v.datetime).getTime() : (p.createdAt || 0);
    };
    photos.sort((a, b) => shotTime(b) - shotTime(a) || (b.createdAt || 0) - (a.createdAt || 0));
    const fposts = followerPostsForShop(s)
      .slice().sort((a, b) => new Date(b.datetime || 0) - new Date(a.datetime || 0));
    // ★平均と件数は自分の訪問＋フォロワーの投稿を合算（地図ピンの集計と同じ考え方）
    const pool = [...vs.map(v => v.rating), ...fposts.map(p => p.rating)].filter(Boolean);
    const avg = avgOf(pool);
    const genre = shopLabelGenre(s) || '';
    const hasPos = s.lat != null && s.lon != null;

    const ov = document.createElement('div');
    ov.className = 'modal mapshop-modal';
    const pair0 = ratingPair({ name: s.name, lat: s.lat, lon: s.lon });
    const myAvg = Store.avgRating(s.id) || 0;
    const mins = hasPos ? walkMinutes(s.lat, s.lon) : 0;
    ov.innerHTML = `
      <div class="msh-top"></div>
      <div class="msh-sheet">
        ${sheetHeadHtml({
          hasPhoto: !!photos.length, name: s.name, station: s.station, heroLabel: '店の詳細を開く',
          tiles: [
            hasPos ? { cls: 'msh-navbtn', icon: IC_NAV, label: mins ? `${mins}分` : '経路', primary: true } : null,
            { cls: 'msh-revisit', icon: IC_PLUS, label: 'また来た' },
            { cls: 'msh-share', icon: IC_SHARE_S, label: '共有' },
          ],
          facts: [
            myAvg ? { k: 'あなた', v: fmtR(myAvg), star: true } : null,
            pair0.conf !== 'none' ? { k: 'みんな', v: fmtR(pair0.overall), star: true } : null,
            vs.length >= 2 ? { k: '訪問', v: `${vs.length}回` } : null,
          ],
        })}
        <div class="msh-myrow ${photos.length ? '' : 'hidden'}"></div>
        <button type="button" class="row-toggle msh-all"><span class="ri">すべて見る（記録 ${vs.length}件${photos.length ? `・写真 ${photos.length}枚` : ''}）</span><span class="chev">›</span></button><!-- v377〜 店舗の詳細へ -->
        <div class="msh-sec msh-follow hidden">
          <div class="msh-sechead"><b>フォロワーの写真</b><span class="msh-n msh-fn"></span>
            <button type="button" class="msh-sort">新しい順 ⇅</button>
          </div>
          <div class="msh-frows"></div>
        </div>
      </div>`;
    const close = () => { ov.remove(); document.body.classList.remove('msh-open'); }; // 開いている間はアプリの見出しと検索バーを隠す（v336〜）
    ov.querySelector('.msh-close').addEventListener('click', close);
    ov.querySelector('.msh-top').addEventListener('click', (e) => { if (e.target === e.currentTarget) close(); });
    ov.querySelector('.msh-share').addEventListener('click', () => shareShop(shopId, `${s.name}${genre ? `（${genre}）` : ''}${s.station ? ` / ${s.station}` : ''} - BITEMAP`)); // v381〜
    // 店の写真・名前 → 全画面の店舗詳細（記録の閲覧・編集はこちらから）
    if (photos.length) setFullPhoto(ov.querySelector('.msh-hero img'), photos[0]);
    ov.querySelector('.msh-hero').addEventListener('click', () => showShop(shopId));
    ov.querySelector('.msh-name').addEventListener('click', () => showShop(shopId));
    ov.querySelector('.msh-all').addEventListener('click', () => showShop(shopId));
    // v377〜 つまみを上に 40px 以上引き上げると店舗の詳細（シートは要点だけ、すべては詳細で）
    wireSheetPullUp(ov, () => showShop(shopId));
    const navBtn = ov.querySelector('.msh-navbtn');
    if (navBtn) navBtn.addEventListener('click', () => openNav(s));
    ov.querySelector('.msh-revisit').addEventListener('click', () => { close(); openRegisterFor(shopId); }); // v350〜 店を選んだ状態の登録画面へ
    wireLongPress(ov.querySelector('.msh-revisit'), () => quickRevisit(shopId, () => { close(); refreshMapData(false); })); // v382〜 長押しで写真なしの記録

    // あなたの写真: 角丸のタイルを 3 列で折り返して並べる（v361〜 横スクロールをやめ、シートごと上下に）。左上に日付だけ（見出し・枚数・★は出さない。v336〜）
    const myrow = ov.querySelector('.msh-myrow');
    photos.slice(0, 6).forEach(ph => { // v377〜 シートは要点だけ: 写真は新しい 6 枚（2段）まで。残りは「すべて見る ›」
      const v = vById.get(ph.visitId) || {};
      const c = document.createElement('button');
      c.type = 'button';
      c.className = 'msh-mycard';
      c.innerHTML = `<img alt="" loading="lazy" decoding="async">
        ${v.datetime ? `<span class="msh-mydate">${fmtDateShort(v.datetime)}</span>` : ''}`;
      setThumb(c.querySelector('img'), ph);
      c.addEventListener('click', () => { // v385〜 写真だけの全画面。「記録を見る」で投稿詳細（シートは閉じる）
        const six = photos.slice(0, 6);
        openPhotoViewer(six.map(x => { const vv = vById.get(x.visitId) || {}; return { ph: x, rating: vv.rating || 0, date: vv.datetime ? fmtDate(vv.datetime) : '' }; }), six.indexOf(ph),
          { onRecord: () => { close(); showPostDetail(buildOwnShopPost({ shopId, photos })); }, shop: s, onChange: () => { close(); App.refreshCurrent(); } });
      });
      myrow.appendChild(c);
    });

    // フォロワーの写真: 人ごとに1行（共通部品 renderFollowSection を使用）
    const renderFollow = () => {
      renderFollowSection(ov, followerPostsForShop(Store.getShop(shopId) || s));
    };
    ov.querySelector('.msh-sort').addEventListener('click', () => {
      const sec = ov.querySelector('.msh-follow');
      sec.dataset.sort = { match: 'new', new: 'old', old: 'match' }[sec.dataset.sort || 'match'];
      renderFollow();
    });
    // 要点行（あなた／みんな／訪問）。フォロー中データが後から届いたら「みんな」を足す
    const updateHeader = () => {
      const pair2 = ratingPair({ name: s.name, lat: s.lat, lon: s.lon });
      const facts = ov.querySelector('.msh-facts');
      if (pair2.conf === 'none' || !facts || [...facts.querySelectorAll('.k')].some(k => k.textContent === 'みんな')) return; // v396: 自分だけの評価で「みんな」を出さない（v392 の決めごと）
      const el = document.createElement('div'); el.className = 'msh-fact';
      el.innerHTML = `<div class="k">みんな</div><div class="v">${starIc('full', 13)}${esc(fmtR(pair2.overall))}</div>`;
      const last = facts.lastElementChild;
      if (last && last.querySelector('.k').textContent === '訪問') facts.insertBefore(el, last); else facts.appendChild(el);
    };
    renderFollow();
    // フォロー中の投稿が未読込なら骨組みを見せて、読み込み完了後にもう一度描く
    if ((!networkLoaded || networkLoading) && typeof Cloud !== 'undefined' && Cloud.getUser() && !followerPostsForShop(Store.getShop(shopId) || s).length) {
      const sec = ov.querySelector('.msh-follow');
      sec.classList.remove('hidden');
      ov.querySelector('.msh-fn').textContent = '';
      ov.querySelector('.msh-frows').innerHTML = SKEL_FROWS;
    }
    ensureNetworkLoaded(() => { if (!ov.isConnected) return; renderFollow(); updateHeader(); }); // v396: 閉じた後は描かない

    document.body.classList.add('msh-open');
    document.body.appendChild(ov);
  }

  // 店舗シートの「フォロワーの写真」欄を描く共通部品（自分の店・フォロワーの店で共用）。
  // 人ごとに1行: アイコン・名前・@ID・投稿数（全店の合計）＋その店の写真最大3枚。
  // 他人の投稿には日付・相対時刻を一切出さない（自分の店でもフォロワーの店でも同じ）
  function renderFollowSection(ov, posts) {
    const sec = ov.querySelector('.msh-follow');
    const list = (posts || []).slice().sort((a, b) => new Date(b.datetime || 0) - new Date(a.datetime || 0));
    if (!list.length) { sec.classList.add('hidden'); return; }
    const byUser = new Map();
    for (const p of list) {
      const g = byUser.get(p.username) || { username: p.username, avatar: p.avatar || '', name: p.displayName || '', posts: [] };
      if (!g.avatar && p.avatar) g.avatar = p.avatar;
      g.posts.push(p);
      byUser.set(p.username, g);
    }
    let rowsData = [...byUser.values()]; // 各ユーザーのposts[0]が最新（新しい順で回収済み）
    // 既定は「一致率順」（自分と味覚が近い人を先に）。タップで 新しい順 → 古い順 と切替
    const mode = sec.dataset.sort || 'match';
    rowsData.sort((a, b) => new Date(b.posts[0].datetime || 0) - new Date(a.posts[0].datetime || 0));
    if (mode === 'match') {
      rowsData.sort((a, b) => (tasteMatch(b.username).rate ?? -1) - (tasteMatch(a.username).rate ?? -1));
    } else if (mode === 'old') rowsData.reverse();
    sec.classList.remove('hidden');
    ov.querySelector('.msh-fn').textContent = `(${rowsData.length}人)`;
    ov.querySelector('.msh-sort').textContent = ({ match: '一致率順', new: '新しい順', old: '古い順' })[mode] + ' ⇅';
    const rows = ov.querySelector('.msh-frows');
    rows.innerHTML = '';
    // v359〜 人ごとの小さな行ではなく、投稿詳細と同じ並び（投稿者 → 写真（★）→ ♥・コメント・経路・共有・保存 → ジャンル ・ 詳細 ›）で
    // 1投稿ずつ縦に並べる。店名と場所はシートの上にあるので出さない（inShop）
    const close = () => { ov.remove(); document.body.classList.remove('msh-open'); };
    const ordered = [];
    for (const u of rowsData) for (const p of u.posts) ordered.push(p);
    const frag = document.createDocumentFragment();
    for (const p of ordered) frag.appendChild(buildPostSection(p, close, { inShop: true }));
    rows.appendChild(frag);
  }

  // 地図でフォロワーだけが行っている店をタップしたときの画面。
  // 自分の店の店舗シートと同じ見た目（上に地図が見えたまま下からシート）。
  // 自分の記録が無いので「あなたの写真」欄は無し。他人の記録なので日付・相対時刻は出さない。
  // 右上は♥の代わりに「行きたい」のしおり（保存で色が付く）
  function showNetShopSheet(g) {
    const posts = g.posts.slice().sort((a, b) => new Date(b.datetime || 0) - new Date(a.datetime || 0));
    const latest = posts[0];
    if (!latest) return;
    const avg = avgOf(posts.map(p => p.rating).filter(Boolean));
    const genre = latest.genre || '';
    const station = (posts.find(p => p.station) || {}).station || '';
    const hasPos = g.lat != null && g.lon != null;

    const ov = document.createElement('div');
    ov.className = 'modal mapshop-modal';
    const name0 = g.name || latest.shopName || '';
    const pair0 = ratingPair({ name: name0, lat: g.lat, lon: g.lon });
    const mins = hasPos ? walkMinutes(g.lat, g.lon) : 0;
    const wishOn = wishStateForPost(latest);
    ov.innerHTML = `
      <div class="msh-top"></div>
      <div class="msh-sheet">
        ${sheetHeadHtml({
          hasPhoto: !!latest.photoUrl, name: name0, station, heroLabel: '投稿を見る',
          tiles: [
            hasPos ? { cls: 'msh-navbtn', icon: IC_NAV, label: mins ? `${mins}分` : '経路', primary: true } : null,
            { cls: 'msh-wishbtn' + (wishOn ? ' on' : ''), icon: IC_BOOKMARK, label: '行きたい' },
            { cls: 'msh-share', icon: IC_SHARE_S, label: '共有' },
          ],
          facts: [
            pair0.conf !== 'none' ? { k: 'みんな', v: fmtR(pair0.overall), star: true } : (avg ? { k: 'みんな', v: fmtR(avg), star: true } : null),
            { k: '投稿', v: `${posts.length}件` },
          ],
        })}
        <div class="msh-sec msh-follow hidden">
          <div class="msh-sechead"><b>フォロワーの写真</b><span class="msh-n msh-fn"></span>
            <button type="button" class="msh-sort">新しい順 ⇅</button>
          </div>
          <div class="msh-frows"></div>
        </div>
      </div>`;
    const close = () => { ov.remove(); document.body.classList.remove('msh-open'); }; // 開いている間はアプリの見出しと検索バーを隠す（v336〜）
    ov.querySelector('.msh-close').addEventListener('click', close);
    ov.querySelector('.msh-top').addEventListener('click', (e) => { if (e.target === e.currentTarget) close(); });
    ov.querySelector('.msh-wishbtn').addEventListener('click', (e) => {
      toggleWishForPost(latest, null);
      e.currentTarget.classList.toggle('on', wishStateForPost(latest));
    });
    ov.querySelector('.msh-share').addEventListener('click', async () => {
      const text = `${name0}${genre ? `（${genre}）` : ''}${station ? ` / ${station}` : ''} - BITEMAP`;
      if (navigator.share) { navigator.share({ title: name0, text }).catch(() => {}); return; }
      try { await navigator.clipboard.writeText(text); App.toast('店の情報をコピーしました'); } catch { /* noop */ }
    });
    // 店の写真・名前 → 最新の投稿（下スクロールでこの店の他の投稿へ）
    const openLatest = () => showPostDetail(latest, { list: posts, index: 0 });
    if (latest.photoUrl) ov.querySelector('.msh-hero img').src = latest.photoUrl;
    ov.querySelector('.msh-hero').addEventListener('click', openLatest);
    ov.querySelector('.msh-name').addEventListener('click', openLatest);
    const navBtn = ov.querySelector('.msh-navbtn');
    if (navBtn) navBtn.addEventListener('click', () => openNav({ name: g.name, lat: g.lat, lon: g.lon }));
    // フォロワーの写真（相対時刻なし）。並び替えも共通部品で
    renderFollowSection(ov, posts);
    ov.querySelector('.msh-sort').addEventListener('click', () => {
      const sec = ov.querySelector('.msh-follow');
      sec.dataset.sort = { match: 'new', new: 'old', old: 'match' }[sec.dataset.sort || 'match'];
      renderFollowSection(ov, posts);
    });

    document.body.classList.add('msh-open');
    document.body.appendChild(ov);
  }

  // フィルタ適用後の店舗一覧 → GeoJSONに変換して地図へ反映
  function refreshMapData(fit) {
    // 「行きたい」モード: 行った店のピンを消して、行きたい店（紫）だけを表示
    // 位置つきの行きたい店が無くなったら（外した・記録して達成した）、空の地図にせず元の表示に戻す（v334〜）
    if (mapScope === 'wish' && !Store.wishes().some(w => w.lat != null && w.lon != null)) {
      mapScope = prevScope || 'me';
      $('#map-wish-btn').classList.remove('on');
      document.querySelectorAll('.ms-btn').forEach(x => x.classList.toggle('on', x.dataset.scope === mapScope));
      App.toast('行きたい店がなくなったので、行った店の表示に戻しました');
    }
    if (mapScope === 'wish') {
      networkById.clear();
      map.getSource('shops').setData({ type: 'FeatureCollection', features: [] });
      const hiSrc0 = map.getSource('shops-hi'); if (hiSrc0) hiSrc0.setData({ type: 'FeatureCollection', features: [] });
      refreshWishData();
      $('#map-filter-count').textContent = '';
      const pts = Store.wishes().filter(w => w.lat != null && w.lon != null).map(w => [w.lon, w.lat]);
      if (fit && pts.length && !mapHasView) { // v396: 行きたい店だけの表示でも、見ている範囲を勝手に変えない（外す・元に戻すで全体へ飛んでいた）
        const b = new maplibregl.LngLatBounds();
        pts.forEach(c => b.extend(c));
        try { map.fitBounds(b, { padding: 70, maxZoom: 16, duration: 0 }); mapHasView = true; } catch { /* noop */ }
      }
      return;
    }
    refreshWishData(); // 行きたい店の紫ピンは通常表示でも出す
    const shops = Store.shops().filter(s =>
      s.lat != null && s.lon != null && shopMatchesGenre(s.id) && shopMatchesAxes(s) && shopMatchesKeyword(s));
    // フィルタ選択中は件数を表示
    const axisActive = ['taste', 'casual', 'atmosphere', 'speed']
      .filter(k => +($('#mf-' + k).value || 0) > 0)
      .map(k => AXIS_LABEL[k] + '★' + $('#mf-' + k).value + '+');
    const labels = [...mapGenreFilter, ...axisActive];
    $('#map-filter-count').textContent = labels.length ? `${labels.join('・')}: ${shops.length}件` : '';

    // 店ごとの評価プール（自分の評価。「みんな」ではフォロー中の人の評価も合算して平均し直す）
    //  味＝各訪問の評価、店の3軸(気軽さ/雰囲気/早さ)＝人ごとに1つの値
    mapStats.clear();
    mapContrib.clear();
    for (const s of shops) {
      mapStats.set(s.id, {
        taste: Store.visitsOf(s.id).map(v => v.rating || 0).filter(r => r > 0),
        casual: (s.casual > 0) ? [s.casual] : [],
        atmosphere: (s.atmosphere > 0) ? [s.atmosphere] : [],
        speed: (s.speed > 0) ? [s.speed] : [],
      });
    }

    const featureByShopId = new Map();
    const features = shops.map(s => {
      const f = { type: 'Feature', geometry: { type: 'Point', coordinates: [s.lon, s.lat] },
        properties: { id: s.id, kind: 'me', mine: 1, name: s.name, genre: shopLabelGenre(s),
          r: 0, hi: 0, five: 0, ravg: 0, fav: s.favorite ? 1 : 0 } };
      featureByShopId.set(s.id, f);
      return f;
    });

    // 「みんな」モード: フォロー中の人の投稿もピンで表示。
    // 同じ店への複数人の投稿は1つのピンにまとめ、評価は全員の平均にする
    networkById.clear();
    const bounds = shops.map(s => [s.lon, s.lat]);
    if (mapScope === 'all') {
      const kw = searchNorm(mapKeyword);
      const netGroups = [];
      for (const p of networkPosts) {
        // フィルタ: ジャンル・キーワード・味の星（他人の投稿にある情報の範囲で）
        if (mapGenreFilter.size && !genresFromStr(p.genre).some(g => mapGenreFilter.has(g))) continue;
        const minT = +($('#mf-taste').value || 0);
        if (minT && (p.rating || 0) < minT) continue;
        if (kw) {
          const hay = searchHay([p.shopName, p.username, p.displayName, p.comment]);
          if (!hay.includes(kw)) continue;
        }
        // 自分も行った店なら自分のピンへ合算（1つのピン・全員の平均になる）
        // 照合は表記ゆれ＋300mまで許容（登録時のピン位置ズレ対策）
        const mine = shops.find(x => postMatchesShop(p, x)) || null;
        if (mine && mapStats.has(mine.id)) {
          const st = mapStats.get(mine.id);
          if (p.rating) st.taste.push(p.rating);
          if (p.casual > 0) st.casual.push(p.casual);
          if (p.atmosphere > 0) st.atmosphere.push(p.atmosphere);
          if (p.speed > 0) st.speed.push(p.speed);
          // 誰の記録が混ざっているかを覚えておく（ポップアップにアイコンを出す）
          if (!mapContrib.has(mine.id)) mapContrib.set(mine.id, []);
          if (!mapContrib.get(mine.id).some(c => c.username === p.username)) {
            mapContrib.get(mine.id).push({ username: p.username || '', avatar: p.avatar || '' });
          }
          continue;
        }
        // 座標のない投稿（店名だけで登録された店）はピンにできない
        if (p.lat == null || p.lon == null) continue;
        // 他人だけの店: 店名が同一視でき＋300m以内なら1つにまとめる（登録経路の名前差も吸収）
        let g = netGroups.find(x => shopNamesMatch(x.name, p.shopName) &&
          Store.distMeters(x.lat, x.lon, p.lat, p.lon) < 300);
        if (!g) { g = { name: p.shopName || '', lat: p.lat, lon: p.lon, posts: [] }; netGroups.push(g); }
        g.posts.push(p);
      }
      netGroups.forEach((g, i) => {
        g.posts.sort((a, b) => new Date(b.datetime || 0) - new Date(a.datetime || 0)); // 先頭が最新
        const fid = 'net_' + i;
        // このグループの評価プール（フォロー中の人だけ・全員分）
        mapStats.set(fid, {
          taste: g.posts.map(p => p.rating || 0).filter(r => r > 0),
          casual: g.posts.map(p => p.casual || 0).filter(r => r > 0),
          atmosphere: g.posts.map(p => p.atmosphere || 0).filter(r => r > 0),
          speed: g.posts.map(p => p.speed || 0).filter(r => r > 0),
        });
        let avg = avgOf(mapStats.get(fid).taste);
        const pairN = ratingPair({ name: g.name, lat: g.lat, lon: g.lon });
        if (pairN.conf !== 'none') avg = pairN.personal; // 信頼できるときだけ「あなた向け」の色（v323〜）
        g.avg = avg;
        networkById.set(fid, g);
        features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [g.lon, g.lat] },
          properties: { id: fid, kind: 'other', mine: 0, name: g.name, genre: '',
            r: Math.floor(avg) || 0, hi: bandOf(avg), ravg: avg || 0, fav: 0,
            five: fiveStarFans({ name: g.name, lat: g.lat, lon: g.lon }).n ? 1 : 0 } });
        bounds.push([g.lon, g.lat]);
      });
    }

    // 自分の店のピンの色は「あなた向け評価」（味覚一致率で重み付け。仕様書6-地図）。
    // フォロー中のデータが無い店は従来どおり自分の平均
    for (const s of shops) {
      let avg = avgOf(mapStats.get(s.id).taste);
      const pair = ratingPair({ name: s.name, lat: s.lat, lon: s.lon });
      if (pair.conf !== 'none') avg = pair.personal; // 信頼できるときだけ「あなた向け」の色（v323〜）
      const f = featureByShopId.get(s.id);
      f.properties.r = Math.floor(avg) || 0;
      f.properties.hi = bandOf(avg);
      f.properties.ravg = avg || 0;
      f.properties.five = fiveStarFans({ name: s.name, lat: s.lat, lon: s.lon }).n ? 1 : 0;
    }
    map.getSource('shops').setData({ type: 'FeatureCollection', features });
    const hiSrc = map.getSource('shops-hi'); // 引いたときの店名（評価の高い店だけ。v379〜）
    if (hiSrc) hiSrc.setData({ type: 'FeatureCollection', features: features.filter(f => f.properties && (f.properties.five === 1 || (f.properties.ravg || 0) >= 4.5)) });
    refreshWishData();

    // 視点合わせは「まだ視点が決まっていないとき」だけ。決まった後の再描画
    // （店舗詳細を閉じた・タブを往復した等）では現在のズーム・位置を維持する。
    // 絞り込みや表示範囲の切り替えは refitMap() 経由で mapHasView をリセットして再フィットする
    if (pendingMapFocus) applyPendingFocus(); // 「地図で見る」からの移動を優先
    if (fit && bounds.length && !mapHasView) {
      const b = new maplibregl.LngLatBounds();
      bounds.forEach(c => b.extend(c));
      try { map.fitBounds(b, { padding: 70, maxZoom: 16, duration: 0 }); mapHasView = true; } catch { /* noop */ }
    }
    if (heatOn) buildHeat();
  }

  // 地図を特定の場所へ寄せる（v325〜）。地図がまだ初期化前なら控えておき、読み込み後の最初の描画で寄せる
  // （以前は 350ms 待って jumpTo していたが、初回の fitBounds に上書きされることがあった）
  let pendingMapFocus = null;
  function focusMap(lon, lat, zoom) {
    pendingMapFocus = { lon, lat, zoom: zoom || 15 };
    if (map && mapLoaded) applyPendingFocus();
  }
  function applyPendingFocus() {
    if (!pendingMapFocus || !map) return;
    const f = pendingMapFocus; pendingMapFocus = null;
    if (f.bounds) { // 複数の店の範囲（v380〜 駅の店を地図で見る）
      const b = new maplibregl.LngLatBounds();
      f.bounds.forEach(c => b.extend(c));
      try { map.fitBounds(b, { padding: 70, maxZoom: 16, duration: 0 }); } catch { /* noop */ }
    } else map.jumpTo({ center: [f.lon, f.lat], zoom: f.zoom });
    mapHasView = true; // 以降の再描画で視点を動かさない
  }

  // 行きたい店のピンを地図へ反映（保存/削除のたびに呼べる）
  // 行きたいピン（紫）はどの表示モードでも出す。訪問を記録すると
  // Store.addVisit が行きたいから自動で外すので、ピンは訪問済み（通常ピン）に変わる
  function refreshWishData() {
    if (!map || !mapLoaded || !map.getSource('wishes')) return;
    const features = Store.wishes().filter(w => w.lat != null && w.lon != null)
      .map(w => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [w.lon, w.lat] },
        properties: { id: w.id, name: w.name || '' } }));
    map.getSource('wishes').setData({ type: 'FeatureCollection', features });
  }

  // 行きたいピンをタップ → 記録する / ここへ行く / リストから外す
  function openWishPopup(feature) {
    const w = Store.wishes().find(x => x.id === feature.properties.id);
    if (!w) return;
    const node = document.createElement('div');
    node.className = 'popup';
    node.innerHTML = `
        <div class="p-who">${IC_BOOKMARK} 行きたい店${w.fromUsername ? '（@' + esc(w.fromUsername) + ' さんの投稿から）' : ''}</div>
        <div class="p-name">${esc(w.name || '')}</div>
        ${w.genre ? `<div class="p-sub">${esc(w.genre)}</div>` : ''}
        <div class="p-actions">
          <button class="btn small primary popup-record">記録する</button>
          <button class="btn small popup-nav">${IC_NAV} ここへ行く</button>
          <button class="btn small popup-unwish">外す</button>
        </div>`;
    node.querySelector('.popup-record').addEventListener('click', () => {
      if (mapPopup) mapPopup.remove();
      Register.prefillWish(w);
      App.switchTab('register');
    });
    node.querySelector('.popup-nav').addEventListener('click', () => openNav({ name: w.name, lat: w.lat, lon: w.lon }));
    node.querySelector('.popup-unwish').addEventListener('click', () => {
      // v393: 即削除せず、行きたい一覧と同じく保留＋元に戻す
      const id = w.id;
      Store.deferDelete('wish', id);
      if (mapPopup) mapPopup.remove();
      refreshWishData();
      refreshMap(); // 「行きたい店だけ」表示で最後の1件を外したときは元の表示に戻る
      App.toastUndo('外しました', { undo: () => { Store.undoDelete('wish', id); refreshWishData(); refreshMap(); }, commit: () => { Store.removeWish(id); refreshWishData(); } });
    });
    if (mapPopup) mapPopup.remove();
    // ピン（細身の涙型・高さ30px×その倍率での拡大率）の頭の上に出す
    const ph = Math.round(30 * pinScaleAt(map.getZoom())), pw = Math.round(11 * pinScaleAt(map.getZoom()));
    const PIN_POPUP_OFFSET = { 'bottom': [0, -ph], 'bottom-left': [0, -ph], 'bottom-right': [0, -ph],
      'top': [0, 4], 'top-left': [0, 4], 'top-right': [0, 4], 'left': [pw, -ph / 2], 'right': [-pw, -ph / 2], 'center': [0, -ph / 2] };
    mapPopup = new maplibregl.Popup({ offset: PIN_POPUP_OFFSET, maxWidth: '240px' })
      .setLngLat([w.lon, w.lat]).setDOMContent(node).addTo(map);
  }

  // つながっている人の投稿を読み込む（地図「みんな」用）。
  // 前回の結果を端末に控えておき、次回は即表示→裏で最新に差し替える
  const NET_LS = 'gourmet.netCache';
  // v394: 他人の投稿の位置・★は数値にして範囲を確かめる（文字や範囲外の値で地図のピン・まとまり・範囲の計算が壊れないように）
  function cleanNetPosts(arr) {
    const out = [];
    for (const p of Array.isArray(arr) ? arr : []) {
      if (!p || typeof p !== 'object') continue;
      const lat = Number(p.lat), lon = Number(p.lon);
      if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
      const r = Number(p.rating) || 0;
      out.push({ ...p, lat, lon, rating: r >= 0 && r <= 5 ? r : 0, ar: Number(p.ar) || 0 });
    }
    return out;
  }
  function loadCachedNetwork() {
    if (networkPosts.length) return;
    try {
      const c = JSON.parse(localStorage.getItem(NET_LS) || 'null');
      if (c && Array.isArray(c.posts)) networkPosts = cleanNetPosts(c.posts);
    } catch { /* noop */ }
  }
  async function loadNetworkPosts() {
    const gen = socialGen;
    try {
      const got = cleanNetPosts((typeof Cloud !== 'undefined') ? await Cloud.fetchNetworkPosts() : []);
      if (gen !== socialGen) return; // v423: 取得中にアカウント・フォローが変わったら前の人の投稿を入れない
      networkPosts = got;
      try { localStorage.setItem(NET_LS, JSON.stringify({ posts: networkPosts, time: Date.now() })); } catch { /* noop */ }
    } catch {
      loadCachedNetwork(); // 取得失敗時は前回の控えを使う
      if (gen === socialGen) { networkLoaded = false; netFailAt = Date.now(); } // v423: 次に地図・店を開いたとき取り直す（以前は起動中ずっと古い控えのまま）
    }
  }

  function refreshMap() {
    // 地図ライブラリ（約800KB）は初めて地図を開いたときに読み込む（起動を軽くする）
    if (typeof maplibregl === 'undefined') {
      if (!refreshMap._loading) {
        refreshMap._loading = App.loadLib('maplibre').then(() => { refreshMap._loading = null; refreshMap(); })
          .catch(e => { refreshMap._loading = null; App.toast('地図の読み込みに失敗しました: ' + (e && e.message || e)); });
      }
      return;
    }
    initMap();
    map.resize(); // タブ切り替えで表示された直後はキャンバスサイズが0のため
    if (!mapLoaded) { pendingRefresh = true; return; } // load後に反映される
    refreshMapData(true);
    ensureNetworkLoaded();
  }

  // 絞り込み・表示範囲の切り替え用: 視点を捨てて対象のピン全体に合わせ直す
  function refitMap() {
    mapHasView = false;
    refreshMap();
  }

  // 下のバーで地図タブを開いたとき: 表示範囲は必ず「自分」から始める
  // （視点は動かさない ― 店舗詳細を閉じたときにズームが戻らない仕様と揃える）
  function enterMapTab() {
    mapScope = 'me';
    document.querySelectorAll('.ms-btn').forEach(x => x.classList.toggle('on', x.dataset.scope === 'me'));
    const wb = $('#map-wish-btn');
    if (wb) wb.classList.remove('on'); // 「行きたいのみ」も解除
    refreshMap();
    setTimeout(() => { if (window.__placeMapAddBtn) window.__placeMapAddBtn(); }, 0); // v429: タブを開いて大きさが決まってから ＋ の位置を測り直す
    setTimeout(startClusterPulse, 0); // v406: 地図を離れると波紋のループは止まるので、入るたびに再開（タブの切り替えが済んでから）
  }

  // フォロー中の人の訪問記録を自動で読み込む（ログイン中・初回のみ）。cbで読み込み後の再描画もできる
  let netFailAt = 0; // v423: フォロー中の投稿の取得に失敗した時刻
  let networkLoading = null; // v394: 読み込み中の Promise（読み込み中に開いたシートも、届いたら描き直す）
  function ensureNetworkLoaded(cb) {
    if (networkLoading) { if (cb) networkLoading.then(cb, cb); return; }
    if (networkLoaded || typeof Cloud === 'undefined' || !Cloud.getUser()) return;
    if (Date.now() - netFailAt < 60000) return; // v423: 失敗したら1分は取り直さない（店の詳細の描き直しと繰り返さないため）
    networkLoaded = true;
    // 前回の控えがあれば、取得を待たずまず地図へ反映（体感を速くする）
    loadCachedNetwork();
    if (networkPosts.length && mapLoaded) refreshMapData(false);
    const pr = networkLoading = loadNetworkPosts().then(() => {
      if (mapLoaded) refreshMapData(false);
    }).catch(() => {}).finally(() => { if (networkLoading === pr) networkLoading = null; }); // v423: 切り替えで捨てた読み込みが新しい方を消さない
    if (cb) networkLoading.then(cb, cb); // 失敗しても骨組み表示のままにしない
  }

  // ログイン同期の完了直後に、ホーム・地図のフォロー中データと写真を裏で先読みする
  // （タブを開いた瞬間に読み込みを始めるのではなく、開く前に温めておく）
  function warmNetwork() {
    if (typeof Cloud === 'undefined' || !Cloud.getUser()) return;
    refetchFeed(false).catch(() => {});
    ensureNetworkLoaded(() => warmPhotos(networkPosts, 8));
  }

  function toggleHeat() {
    heatOn = !heatOn;
    $('#map-heat').classList.toggle('primary', heatOn);
    if (heatOn) buildHeat();
    else {
      if (map.getLayer('heat')) map.removeLayer('heat');
      if (map.getSource('heat')) map.removeSource('heat');
    }
  }
  function buildHeat() {
    const features = [];
    for (const v of Store.visits()) {
      // ジャンルフィルタ選択中は該当する訪問だけを対象にする
      if (mapGenreFilter.size && !(v.dishGenres || []).some(g => mapGenreFilter.has(g))) continue;
      const s = Store.getShop(v.shopId);
      if (s && s.lat != null && shopMatchesKeyword(s)) {
        features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [s.lon, s.lat] }, properties: {} });
      }
    }
    const data = { type: 'FeatureCollection', features };
    if (map.getSource('heat')) { map.getSource('heat').setData(data); return; }
    map.addSource('heat', { type: 'geojson', data });
    map.addLayer({ id: 'heat', type: 'heatmap', source: 'heat',
      paint: {
        'heatmap-radius': 32, 'heatmap-opacity': 0.6,
        'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 8, 0.8, 15, 2],
      } }, 'cluster-pulse'); // ピンとまとまりの下に描画
  }

  // ========== 一覧 ==========
  function initList() {
    ['#flt-keyword', '#flt-group', '#flt-sort', '#flt-pref', '#flt-dish-genre', '#flt-rating']
      .forEach(sel => $(sel).addEventListener($(sel).tagName === 'INPUT' && $(sel).type === 'text' ? 'input' : 'change', renderList));
    // フィルタ選択肢
    $('#flt-dish-genre').innerHTML = '<option value="">料理ジャンル</option>' + Api.DISH_GENRES.map(g => `<option>${g}</option>`).join('');
    // 検索バーをタップしたら発見グリッドから店舗検索へ切り替え、絞り込みを開く（インスタと同じ操作感）
    // 最初は地図・詳細のみ。細かい絞り込みは「詳細」で開く
    $('#flt-keyword').addEventListener('focus', () => {
      // プロフィールの「お店をさがす」へ移動中はグリッド切り替えをせず、絞り込みだけ開く
      if ($('#view-list').contains($('#flt-keyword'))) setListMode(false);
      $('#list-filter-panel').classList.remove('hidden');
      $('#list-detail-filters').classList.add('hidden'); // 開くたびに詳細は閉じた状態から
      buildListGenreChips(); // 記録済みジャンルでチップを作り直す
    });
    $('#list-detail-toggle').addEventListener('click', openFilterSheet); // v373〜 下からのシート
    // v416: 検索の語を消す ×（語があるときだけ CSS の :placeholder-shown で出る）。消したら描き直して、続けて打てるよう欄へ
    $('#flt-kw-clear').addEventListener('click', () => { const i = $('#flt-keyword'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); });
    // 条件を外す（v367〜。ジャンル・★・都道府県をまとめて外す。並び替え・まとめては残す）
    $('#flt-clear').addEventListener('click', () => {
      $('#flt-dish-genre').value = ''; $('#flt-rating').value = ''; $('#flt-pref').value = ''; photoStation = '';
      document.querySelectorAll('#list-genre-chips .chip, .star-chip').forEach(x => x.classList.remove('on'));
      renderList();
    });
    // 料理ジャンルのチップ（1つ選択。もう一度押すと解除）— 値は内部のセレクトへ書き込む
    // 全ジャンル(70種以上)ではなく、自分が記録したことのあるジャンルだけを出す
    const gbar = $('#list-genre-chips');
    const buildListGenreChips = () => {
      const used = [...new Set(Store.visits().flatMap(v => v.dishGenres || []))];
      const cur = $('#flt-dish-genre').value;
      gbar.innerHTML = used.map(g =>
        `<button type="button" class="chip${g === cur ? ' on' : ''}" data-g="${esc(g)}">${esc(g)}</button>`).join('');
      gbar.classList.toggle('hidden', !used.length);
    };
    gbar.addEventListener('click', (e) => {
      const c = e.target.closest('.chip');
      if (!c) return;
      const next = $('#flt-dish-genre').value === c.dataset.g ? '' : c.dataset.g;
      $('#flt-dish-genre').value = next;
      gbar.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x.dataset.g === next));
      renderList();
    });
    // 星のチップ（★3以上/★4以上/★5。もう一度押すと解除）
    document.querySelectorAll('.star-chip').forEach(b => b.addEventListener('click', () => {
      const next = $('#flt-rating').value === b.dataset.r ? '' : b.dataset.r;
      $('#flt-rating').value = next;
      document.querySelectorAll('.star-chip').forEach(x => x.classList.toggle('on', x.dataset.r === next));
      renderList();
    }));
    // 検索結果の「お店/写真」切り替え（写真＝「ラーメン」等の検索で写真一覧を出すモード）
    document.querySelectorAll('#list-mode-segs .vl-seg').forEach(b => b.addEventListener('click', () => {
      listResultMode = b.dataset.m;
      document.querySelectorAll('#list-mode-segs .vl-seg').forEach(x => x.classList.toggle('on', x === b));
      renderList();
    }));
    // ←（戻る）で最初の画面（発見グリッド）へ。下の検索タブの再タップでも戻れる
    $('#list-back').addEventListener('click', enterListTab);
    // 行きたい店リスト
    $('#list-wishes').addEventListener('click', openWishlist);

    // パネルの外側をタップしたら閉じて検索バーだけに戻す（地図・一覧共通）
    // captureで登録: 地図などがタップイベントの伝播を止めても先に検知できる
    document.addEventListener('pointerdown', (e) => {
      const mapPanel = $('#map-filter-panel');
      if (mapPanel && !mapPanel.classList.contains('hidden') && !e.target.closest('.map-overlay')) {
        mapPanel.classList.add('hidden');
        $('.map-scope').classList.remove('hidden'); // パネルを閉じたら表示範囲アイコンを戻す
      }
      const listPanel = $('#list-filter-panel');
      if (listPanel && !listPanel.classList.contains('hidden') && !e.target.closest('.filters')) {
        listPanel.classList.add('hidden');
      }
    }, true);
  }

  // 行きたい店の一覧（保存した順に新しい方から）。上に達成度、下に「行けた店」
  // ========== 行きたい店の追加（v327〜） ==========
  // 店名、または Google マップ／Apple マップの共有リンク（共有シートの文章ごとでも可）を貼り付けると、店名・位置・住所を取り出す。
  //   Google: /maps/place/<店名>/@lat,lon…（data=…!3d<lat>!4d<lon> があればそちら）、/maps/search/?query=…、?q=…
  //           maps.app.goo.gl の短縮リンクは中身を読めないので、一緒に貼られた店名の行を使う
  //   Apple:  maps.apple.com/?q=<店名>&ll=lat,lon、/place?coordinate=lat,lon&name=<店名>、?address=…
  // 戻り値: { name, lat, lon, address, source }（source: google / apple / text / ''）
  function parseWishInput(text) {
    const out = { name: '', lat: null, lon: null, address: '', source: '' };
    const raw = String(text || '').trim();
    if (!raw) return out;
    const dec = (s) => { try { return decodeURIComponent(String(s).replace(/\+/g, ' ')); } catch { return String(s); } };
    const numPair = (s) => { const m = /(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/.exec(String(s || '')); if (!m) return null; const la = +m[1], lo = +m[2]; return (Math.abs(la) <= 90 && Math.abs(lo) <= 180) ? { lat: la, lon: lo } : null; };
    const urls = raw.match(/https?:\/\/[^\s<>"]+/g) || [];
    for (const u0 of urls) {
      let u; try { u = new URL(u0); } catch { continue; }
      const host = u.hostname.toLowerCase(), q = u.searchParams;
      if (/(^|\.)google\.[a-z.]+$|goo\.gl$|google\.co\.jp$/.test(host) && /maps|goo\.gl/.test(host + u.pathname)) {
        out.source = 'google';
        const m = /\/maps\/place\/([^/]+)/.exec(u.pathname);
        if (m) out.name = out.name || dec(m[1]);
        const d = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(u0);
        const at = /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(u.pathname);
        const pos = d ? { lat: +d[1], lon: +d[2] } : at ? { lat: +at[1], lon: +at[2] } : numPair(q.get('query') || q.get('q') || q.get('ll') || q.get('center') || '');
        if (pos && out.lat == null) { out.lat = pos.lat; out.lon = pos.lon; }
        const qn = q.get('query') || q.get('q');
        if (qn && !numPair(qn)) out.name = out.name || dec(qn);
      } else if (/(^|\.)apple\.com$/.test(host) && /maps/.test(host)) {
        out.source = 'apple';
        const pos = numPair(q.get('ll') || q.get('coordinate') || q.get('sll') || q.get('daddr') || '');
        if (pos) { out.lat = pos.lat; out.lon = pos.lon; }
        const nm = q.get('name') || (q.get('q') && !numPair(q.get('q')) ? q.get('q') : '');
        if (nm) out.name = out.name || dec(nm);
        if (q.get('address')) out.address = out.address || dec(q.get('address'));
      }
    }
    // URL 以外の行: 店名（最初の行）と住所（〒・都道府県で始まる行）
    const lines = raw.split(/\r?\n/).map(l => l.replace(/https?:\/\/[^\s<>"]+/g, '').trim()).filter(Boolean);
    const addrRe = /^(〒\s*\d|日本[、,\s]|(北海道|東京都|京都府|大阪府|[^\s]{2,3}県)\S*[市区町村郡])/; // v392: 都道府県名＋市区町村で始まる行だけを住所に（「京都勝牛」「焼肉道場」を住所にしない）
    for (const l of lines) {
      if (addrRe.test(l)) { if (!out.address) out.address = l.replace(/^日本、?\s*/, ''); continue; }
      if (!out.name) out.name = l;
    }
    if (!out.name && !urls.length && out.address) { out.name = out.address; out.address = ''; } // 住所らしい1行だけなら店名として扱う（保存できなくなるのを防ぐ。v392）
    if (!out.source && out.name) out.source = 'text';
    out.name = out.name.replace(/\s+/g, ' ').trim().slice(0, 100);
    return out;
  }
  // 追加シート。prefill があれば（共有から開いたとき）最初から解析して出す
  function openWishAdd(prefill, pos) { // pos = { lat, lon }: 地図の長押しから（v370〜。周辺の店を候補に出す）
    const body = $('#modal-body');
    modalShopId = null;
    body.innerHTML = `<h2 class="wish-title">${IC_BOOKMARK} 行きたい店を追加</h2>
      <textarea id="wa-text" class="wa-text" rows="3" maxlength="2000" placeholder="店名、または Google／Apple マップの共有リンクを貼り付け"></textarea>
      <div id="wa-parsed" class="wa-parsed hidden"></div>
      <div id="wa-cands" class="wa-cands"></div>
      <div class="wa-actions">
        <button type="button" class="btn" id="wa-search">${IC_SEARCH} 場所を探す</button>
        <button type="button" class="btn primary" id="wa-save" disabled>保存</button>
      </div>`;
    $('#modal').classList.remove('modal-full');
    $('#modal').classList.remove('hidden');
    const ta = $('#wa-text'), parsed = $('#wa-parsed'), cands = $('#wa-cands'), saveBtn = $('#wa-save'), searchBtn = $('#wa-search');
    let cur = parseWishInput('');
    if (pos && pos.lat != null) { cur.lat = pos.lat; cur.lon = pos.lon; }
    let picked = null; // 候補から選んだ店 { name, lat, lon, address, genre }
    const paint = () => {
      const p = picked || cur;
      saveBtn.disabled = !p.name;
      searchBtn.disabled = !cur.name;
      if (!cur.name && !cur.lat) { parsed.classList.add('hidden'); return; }
      parsed.classList.remove('hidden');
      parsed.innerHTML = `<div class="wa-name">${esc(p.name || '（店名なし）')}</div>
        <div class="wa-sub">${p.lat != null ? `${IC_PIN} 位置あり（地図にピンが出ます）` : '位置なし（「場所を探す」で候補から選べます）'}${p.address ? '　' + esc(p.address) : ''}${cur.source === 'google' ? '　Google マップ' : cur.source === 'apple' ? '　Apple マップ' : ''}</div>`;
    };
    ta.addEventListener('input', () => { cur = parseWishInput(ta.value); if (cur.lat == null && pos && pos.lat != null) { cur.lat = pos.lat; cur.lon = pos.lon; } picked = null; cands.innerHTML = ''; paint(); });
    // 地図の長押しから: その場所の周りの店を先に出して、タップで店名と位置を入れる（v370〜）
    if (pos && pos.lat != null) {
      cands.innerHTML = '<p class="hint">この場所の近くの店を探しています…</p>';
      Api.nearbyShops(pos.lat, pos.lon, 150).then(list => {
        list = (list || []).filter(c => c && c.name && c.name !== '(名称不明)').sort((a, b) => (a.distance || 0) - (b.distance || 0)).slice(0, 8);
        if (!list.length) { cands.innerHTML = '<p class="hint">近くの店が見つかりませんでした。店名を入れると、この場所に行きたい店として保存できます。</p>'; return; }
        cands.innerHTML = list.map((c, i) => `<button type="button" class="wa-cand" data-i="${i}"><b>${esc(c.name || '')}</b><span>${esc(c.address || '')}${c.distance != null && isFinite(c.distance) ? `　${Math.round(c.distance)}m` : ''}</span></button>`).join('');
        cands.querySelectorAll('.wa-cand').forEach(b => b.addEventListener('click', () => {
          const c = list[+b.dataset.i];
          picked = { name: c.name || '', lat: c.lat ?? pos.lat, lon: c.lon ?? pos.lon, address: c.address || '', genre: (Api.guessGenres(c) || {}).shop || c.shopGenre || '' };
          cands.querySelectorAll('.wa-cand').forEach(x => x.classList.toggle('on', x === b));
          paint();
        }));
      }).catch(() => { cands.innerHTML = '<p class="hint">近くの店を探せませんでした。店名を入れると、この場所に行きたい店として保存できます。</p>'; });
      paint();
    }
    searchBtn.addEventListener('click', async () => {
      if (!cur.name) return;
      searchBtn.disabled = true; cands.innerHTML = '<p class="hint">探しています…</p>';
      let list = [];
      const asked = ta.value;
      try { list = await Api.searchShopsFast(cur.name + (cur.address ? ' ' + cur.address : ''), cur.name, cur.lat != null ? { lat: cur.lat, lon: cur.lon } : lastKnownPos); } catch { list = []; }
      searchBtn.disabled = false;
      if (ta.value !== asked || !cands.isConnected) { paint(); return; } // v423: 探している間に店名を打ち替えた・閉じたら、古い候補を出さない
      list = (list || []).slice(0, 6);
      if (!list.length) { cands.innerHTML = '<p class="hint">候補が見つかりませんでした。このまま保存すると、位置なしの行きたい店になります。</p>'; return; }
      cands.innerHTML = list.map((c, i) => `<button type="button" class="wa-cand" data-i="${i}"><b>${esc(c.name || '')}</b><span>${esc(c.address || '')}${c.distance != null ? `　${c.distance < 1000 ? Math.round(c.distance) + 'm' : (c.distance / 1000).toFixed(1) + 'km'}` : ''}</span></button>`).join('');
      cands.querySelectorAll('.wa-cand').forEach(b => b.addEventListener('click', () => {
        const c = list[+b.dataset.i];
        picked = { name: c.name || cur.name, lat: c.lat ?? null, lon: c.lon ?? null, address: c.address || '', genre: (Api.guessGenres(c) || {}).shop || c.shopGenre || '' };
        cands.querySelectorAll('.wa-cand').forEach(x => x.classList.toggle('on', x === b));
        paint();
      }));
    });
    saveBtn.addEventListener('click', () => {
      const p = picked || cur;
      if (!p.name) return;
      if (Store.matchShop({ name: p.name, lat: p.lat, lon: p.lon })) { App.toast('この店はすでに記録があります'); return; }
      const w = Store.addWish({ name: String(p.name).slice(0, 100), lat: p.lat, lon: p.lon, genre: p.genre || '', address: String(p.address || '').slice(0, 300) }); // v407: 貼り付けた長い文がそのまま店名にならないよう
      App.toast(w.lat != null ? '行きたい店に保存しました。地図に紫のピンで表示されます' : '行きたい店に保存しました（位置なし）', 4000);
      closeModal();
      refreshWishData();
      if (App.currentTab && App.currentTab() === 'feed') renderHomeMine();
      else if (App.currentTab && App.currentTab() === 'profile') App.refreshCurrent(); // v392: マイページの「行きたい」から足したとき一覧に出す
    });
    if (prefill) { ta.value = prefill; cur = parseWishInput(prefill); paint(); if (cur.name && cur.lat == null) searchBtn.click(); }
  }

  let wishTab = 'todo', wishSort = 'added'; // 行きたい店の一覧の表示（v367〜。行きたい／行けた、追加順／近い順／名前順）
  // 行きたい店の一覧（v374〜 マイページの小タブ「行きたい」。v367〜v373 は全画面モーダルだった）
  function openWishlist() { App.switchTab('profile'); showProfileTab('wishes'); }
  function renderWishlist(body) {
    const all = Store.allWishes();
    const pos = posFresh(LAST_POS_TTL) ? lastKnownPos : null; // v396: 古い現在地で「近く」を出さない
    const dist = (w) => (pos && w.lat != null && w.lon != null) ? Store.distMeters(pos.lat, pos.lon, w.lat, w.lon) : null;
    const fmtDist = (d) => d == null ? '' : (d < 1000 ? `${Math.round(d)}m` : `${(d / 1000).toFixed(1)}km`);
    let wishes = all.filter(w => !w.doneAt);
    if (wishSort === 'near' && pos) wishes.sort((a, b) => (dist(a) == null ? 1e12 : dist(a)) - (dist(b) == null ? 1e12 : dist(b)));
    else if (wishSort === 'name') wishes.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ja'));
    else wishes.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const done = all.filter(w => w.doneAt).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
    const pg = Store.wishProgress();
    const seg = (k, label) => `<button type="button" class="vl-seg${wishTab === k ? ' on' : ''}" data-wt="${k}">${label}</button>`;
    // v382〜 現在地から 1km 以内の行きたい店は「近く」として先頭にまとめ、徒歩の分数を添える（近い順のときは全体が距離順なので分けない）
    const NEAR_M = 1000;
    const near = (pos && wishSort !== 'near') ? wishes.filter(w => { const d = dist(w); return d != null && d <= NEAR_M; }).sort((a, b) => dist(a) - dist(b)) : [];
    const rest = near.length ? wishes.filter(w => !near.includes(w)) : wishes;
    const wishRow = (w) => { const d = dist(w); const nearRow = near.includes(w); return `
        <div class="wish-row${nearRow ? ' wish-near' : ''}" data-id="${esc(w.id)}">
          <div class="wish-main">
            <div class="wish-name">${esc(w.name || '')}</div>
            <div class="wish-sub">${esc([w.genre, nearRow ? `徒歩${walkMinutes(w.lat, w.lon)}分` : fmtDist(d), w.fromUsername ? '@' + w.fromUsername + ' さんの投稿から' : ''].filter(Boolean).join(' ・ '))}</div>
          </div>
          <button class="btn small primary wish-rec" data-id="${esc(w.id)}">記録する</button>
          <button class="btn small icon-only wish-more" data-id="${esc(w.id)}" aria-label="メニュー">${IC_MORE}</button>
        </div>`; };
    body.innerHTML = `<button type="button" class="btn small wish-add" id="wish-add">＋ 店名やリンクを貼って追加</button>`
      + (pg.total ? `<div class="wish-pg"><div class="wish-pg-l">達成度</div>${wishProgressHtml(pg)}</div>` : '')
      + `<div class="wish-tools"><div class="vl-segs list-segs">${seg('todo', `行きたい ${wishes.length}`)}${seg('done', `行けた ${done.length}`)}</div>
          ${wishTab === 'todo' && wishes.length > 1 ? `<select id="wish-sort"><option value="added"${wishSort === 'added' ? ' selected' : ''}>追加順</option><option value="near"${wishSort === 'near' ? ' selected' : ''}>近い順</option><option value="name"${wishSort === 'name' ? ' selected' : ''}>名前順</option></select>` : ''}</div>`
      + (wishTab === 'todo'
        ? (wishes.length ? (near.length ? `<div class="wish-group">近く</div>${near.map(wishRow).join('')}${rest.length ? '<div class="wish-group">ほか</div>' : ''}` : '') + rest.map(wishRow).join('')
          : emptyBox(EMPTY_IC_FORK, done.length ? 'まだ行っていない店はありません' : 'まだありません。<br>投稿のしおりや地図の長押しから入れられます'))
        : (done.length ? done.map(w => `
        <div class="wish-row wish-done" data-id="${esc(w.id)}">
          <div class="wish-main">
            <div class="wish-name">${IC_CHECK} ${esc(w.name || '')}</div>
            <div class="wish-sub">${esc(fmtDate(new Date(w.doneAt).toISOString()))} に達成${w.fromUsername ? '　@' + esc(w.fromUsername) + ' さんの投稿から' : ''}</div>
          </div>
          ${w.doneShopId && Store.getShop(w.doneShopId) ? `<button class="btn small wish-shop" data-id="${esc(w.doneShopId)}">記録</button>` : ''}
          <button class="btn small icon-only wish-more" data-id="${esc(w.id)}" aria-label="メニュー">${IC_MORE}</button>
        </div>`).join('') : emptyBox(EMPTY_IC_CHECK, '行きたい店に行って記録すると、ここに並びます')));
    const again = () => renderWishlist(body);
    body.querySelector('#wish-add').addEventListener('click', () => openWishAdd());
    body.querySelectorAll('.vl-seg[data-wt]').forEach(b => b.addEventListener('click', () => { wishTab = b.dataset.wt; again(); }));
    const sortSel = body.querySelector('#wish-sort');
    if (sortSel) sortSel.addEventListener('change', () => { wishSort = sortSel.value; if (wishSort === 'near' && !pos) { currentPosition().then(again, () => { App.toast('現在地を取れませんでした'); again(); }); return; } again(); }); // v394: その場で現在地を取る（以前は「地図かホームを開くと取れます」）
    body.querySelectorAll('.wish-rec').forEach(b => b.addEventListener('click', () => {
      const w = all.find(x => x.id === b.dataset.id);
      if (!w) return;
      Register.prefillWish(w);
      App.switchTab('register');
    }));
    // v391〜 「記録する」の長押し: 店を登録（同じ名前・近くの店があればそれ）して今日の記録を写真なし・評価なしで1件。トーストの「元に戻す」で取り消せる
    body.querySelectorAll('.wish-rec').forEach(b => wireLongPress(b, () => { const w = all.find(x => x.id === b.dataset.id); if (w) quickRecordWish(w, again); }));
    body.querySelectorAll('.wish-shop').forEach(b => b.addEventListener('click', () => showShop(b.dataset.id)));
    // 「…」のシート。v389〜 行（店名の部分）の長押しでも同じものを開く
    const openWishSheet = (id) => {
      const w = all.find(x => x.id === id);
      if (!w) return;
      const acts = [];
      if (!w.doneAt && w.lat != null) acts.push({ label: '地図で見る', onClick: () => { focusMap(w.lon, w.lat, 15); App.switchTab('map'); } });
      if (!w.doneAt && w.lat != null) acts.push({ label: 'ここへ行く', onClick: () => openNav({ name: w.name, lat: w.lat, lon: w.lon }) });
      if (w.doneAt) acts.push({ label: '達成を取り消す（行きたいに戻す）', onClick: () => { Store.undoWish(w.id); refreshWishData(); App.toast('行きたい店に戻しました'); again(); } });
      acts.push({ label: w.doneAt ? '一覧から外す' : '行きたい店から外す', danger: true, onClick: () => {
        Store.deferDelete('wish', w.id); refreshWishData(); again(); // v375〜 元に戻せる
        App.toastUndo('外しました', { undo: () => { Store.undoDelete('wish', w.id); refreshWishData(); again(); }, commit: () => { Store.removeWish(w.id); refreshWishData(); if (body.isConnected) again(); /* v393: 達成度の行を最新に */ } });
      } });
      openActionSheet(acts);
    };
    body.querySelectorAll('.wish-more').forEach(b => b.addEventListener('click', () => openWishSheet(b.dataset.id)));
    body.querySelectorAll('.wish-row .wish-main').forEach(m => wireLongPress(m, () => openWishSheet(m.parentElement.dataset.id)));
    // v390〜 行（店名の部分）のタップ: 登録済みの店が同じ名前ならその店の詳細、無ければ「探す」をその店名で開く
    body.querySelectorAll('.wish-row .wish-main').forEach(m => m.addEventListener('click', () => {
      const w = all.find(x => x.id === m.parentElement.dataset.id);
      if (!w) return;
      const hit = (w.doneShopId && Store.getShop(w.doneShopId)) || Store.shops().find(s => mergeNorm(s.name) === mergeNorm(w.name));
      if (hit) { showShop(hit.id); return; }
      App.switchTab('list'); // enterListTab で条件が空になってから入れる
      setListMode(false);
      $('#flt-keyword').value = w.name || '';
      renderList();
    }));
  }

  // 付いている絞り込みの数を「詳細」ボタンに出し、「条件を外す」を出し入れする（v367〜）
  // 絞り込み・並び替えのシート（v373〜）: #list-detail-filters（チップ・選択肢と配線はそのまま）をシートへ移して見せ、
  // 閉じたら元の場所へ戻す。下のボタンに今の件数を出す
  function openFilterSheet() {
    const panel = $('#list-detail-filters');
    if (!panel || document.querySelector('.flt-modal')) return;
    const home = panel.parentElement;
    const ov = document.createElement('div');
    ov.className = 'modal action-sheet flt-modal';
    ov.innerHTML = `<div class="as-box flt-sheet">
        <div class="as-handle"></div>
        <div class="flt-head"><span>絞り込み・並び替え</span><button type="button" class="sheet-x flt-x" aria-label="閉じる">${IC_X}</button></div>
        <div class="flt-body"></div>
        <button type="button" class="btn primary big flt-done">閉じる</button>
      </div>`;
    document.body.appendChild(ov); // 先に文書へ入れる（中の #flt-* を $() で引けるように）
    ov.querySelector('.flt-body').appendChild(panel);
    panel.classList.remove('hidden');
    const done = ov.querySelector('.flt-done');
    const updateDone = () => {
      if (listResultMode === 'photo') { done.textContent = '閉じる'; return; }
      done.textContent = `${filteredShops().length} 件を表示`;
    };
    updateDone();
    // v393: 開くたびに常設の panel へ足すと増えるので、閉じると捨てられる .flt-body に付ける
    const fltBody = ov.querySelector('.flt-body');
    fltBody.addEventListener('change', () => setTimeout(updateDone, 0));
    fltBody.addEventListener('click', () => setTimeout(updateDone, 0));
    const close = () => { panel.classList.add('hidden'); home.appendChild(panel); ov.remove(); };
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    done.addEventListener('click', close);
    ov.querySelector('.flt-x').addEventListener('click', close);
  }
  function updateFilterBadge() {
    const n = [$('#flt-dish-genre').value, $('#flt-rating').value, $('#flt-pref').value].filter(Boolean).length;
    const b = $('#list-detail-toggle');
    let badge = b.querySelector('.flt-n');
    if (n) { if (!badge) { badge = document.createElement('span'); badge.className = 'flt-n'; b.appendChild(badge); } badge.textContent = n; }
    else if (badge) badge.remove();
    b.classList.toggle('has-flt', n > 0);
    $('#flt-clear').classList.toggle('hidden', !n);
  }
  // 付いている条件を結果の上にチップで出す（v381〜。お店・写真の両方）。× で1つずつ外せる。無ければ何も出さない
  function activeFilterChips(count, unit) {
    const dg = $('#flt-dish-genre').value, r = $('#flt-rating').value, pref = $('#flt-pref').value;
    const st = listResultMode === 'photo' ? photoStation : ''; // v383〜 写真モードの駅
    const items = [st ? ['station', st] : null, dg ? ['genre', dg] : null, r ? ['rating', `★${r}以上`] : null, pref ? ['pref', pref] : null].filter(Boolean);
    if (!items.length) return null;
    const row = document.createElement('div');
    row.className = 'flt-active';
    row.innerHTML = `<span class="flt-active-n">${count}${unit}</span>` + items.map(([k, label]) => `<button type="button" class="chip on flt-chip" data-k="${k}" aria-label="${esc(label)} を外す">${esc(label)}<span class="x">✕</span></button>`).join('');
    row.querySelectorAll('.flt-chip').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.k;
      if (k === 'station') photoStation = '';
      else if (k === 'genre') { $('#flt-dish-genre').value = ''; document.querySelectorAll('#list-genre-chips .chip').forEach(x => x.classList.remove('on')); }
      else if (k === 'rating') { $('#flt-rating').value = ''; document.querySelectorAll('.star-chip').forEach(x => x.classList.remove('on')); }
      else $('#flt-pref').value = '';
      renderList();
    }));
    return row;
  }
  function refreshPrefOptions() {
    const cur = $('#flt-pref').value;
    const prefs = [...new Set(Store.shops().map(s => prefKey(s.pref)).filter(Boolean))].sort(); // v412: 「東京」と「東京都」を1つに
    $('#flt-pref').innerHTML = '<option value="">都道府県</option>' + prefs.map(p => `<option>${esc(p)}</option>`).join('');
    $('#flt-pref').value = cur;
  }

  function filteredShops() {
    const kw = searchNorm($('#flt-keyword').value);
    const pref = $('#flt-pref').value;
    const dg = $('#flt-dish-genre').value;
    const minR = +($('#flt-rating').value || 0);

    return Store.shops().filter(s => {
      if (pref && prefKey(s.pref) !== pref) return false;
      const vs = Store.visitsOf(s.id);
      if (dg && !vs.some(v => (v.dishGenres || []).includes(dg))) return false;
      // 星の絞り込みは平均だけでなく、1回でも★minR以上の記録があれば表示する
      //（平均で超えている店とそうでない店はカード上のバッジで見分けられる）
      if (minR && (Store.avgRating(s.id) || 0) < minR
        && !vs.some(v => (v.rating || 0) >= minR)) return false;
      if (kw) {
        // v412: 「渋谷」と入れた店も「渋谷駅」で見つかる。v427: 店のジャンルと記録の料理のジャンルも対象に（「ラーメン」で店が1件も出なかった）
        const hay = searchHay([s.name, s.station, s.station ? stationKey(s.station) + '駅' : '', s.pref, s.city, s.address, s.shopGenre, shopLabelGenre(s),
          ...vs.flatMap(v => [v.comment || '', ...(v.dishGenres || [])])]);
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }

  function sortShops(list) {
    const mode = $('#flt-sort').value;
    // v375〜 並べ替えの鍵（訪問から求める値）は先に店ごとに1回だけ計算する。比較のたびに visitsOf（全訪問の走査）を呼ぶと
    // 店150・訪問300 で数十msかかっていた（CPU プロファイルで visitsOf が search list の最上位）
    const keyed = (f) => { const k = new Map(list.map(s => [s.id, f(s)])); return (a, b) => k.get(b.id) - k.get(a.id); };
    const by = {
      newest: (a, b) => b.createdAt - a.createdAt,
      visitDate: () => keyed(s => new Date(Store.lastVisitDate(s.id) || 0).getTime()),
      visitCount: () => keyed(s => Store.visitCount(s.id)),
      rating: () => keyed(s => Store.avgRating(s.id)),
      casual: (a, b) => (b.casual || 0) - (a.casual || 0),
      atmosphere: (a, b) => (b.atmosphere || 0) - (a.atmosphere || 0),
      speed: (a, b) => (b.speed || 0) - (a.speed || 0),
      name: (a, b) => a.name.localeCompare(b.name, 'ja'),
      // 一致率で重み付けした自分向けの評価が高い順
      personal: () => keyed(s => ratingPair({ name: s.name, lat: s.lat, lon: s.lon }).personal),
      // 現在地から近い順（現在地が未取得なら★順に落とす）
      distance: () => {
        if (!posFresh(LAST_POS_TTL)) return keyed(s => Store.avgRating(s.id)); // v396: 古い現在地では近い順にしない
        const d = (s) => (s.lat != null && s.lon != null)
          ? Store.distMeters(lastKnownPos.lat, lastKnownPos.lon, s.lat, s.lon) : Infinity;
        return keyed(s => -d(s));
      },
    };
    const LAZY = { visitDate: 1, visitCount: 1, rating: 1, personal: 1, distance: 1 }; // 鍵を先に作る種類（関数を返す）
    const f = by[mode] || by.newest;
    return list.sort(LAZY[mode] ? f() : f);
  }

  function groupKeyFns(mode) {
    switch (mode) {
      case 'station': return (s) => [s.station || '最寄駅なし'];
      case 'pref': return (s) => [s.country && s.country !== '日本' ? s.country : (s.pref || '都道府県なし')];
      case 'city': return (s) => [s.city || '市区町村なし'];
      case 'dishGenre': return (s) => {
        const gs = new Set();
        Store.visitsOf(s.id).forEach(v => (v.dishGenres || []).forEach(g => gs.add(g)));
        return gs.size ? [...gs] : ['料理ジャンルなし'];
      };
      case 'rating': return (s) => {
        const r = Math.round(Store.avgRating(s.id));
        return [r ? '★' + r : '評価なし'];
      };
      default: return null;
    }
  }

  // ---------- 発見（Podcast風: カテゴリータイル → ジャンル別の写真一覧） ----------
  // 検索タブの初期はカテゴリー一覧。「すべて」or各ジャンルをタップすると写真グリッドへ
  let exploreMode = true;      // true = 発見（カテゴリー/写真）、false = 店舗検索
  let exploreNetCache = null;  // { posts, time }: フォロー中の人の投稿の短時間キャッシュ
  let exploreItems = null;     // 読み込み済みの発見アイテム（写真＋ジャンル）
  // 複数ジャンルをまとめて1つのキーにするときの区切り。ジャンル名には「・」を含むもの
  //（例:「油そば・まぜそば」）があるため、「・」は区切りに使えない
  const GKEY_SEP = '|';
  // 表示用に「・」で連結されたジャンル文字列を配列へ戻す。
  // 「・」入りのジャンル名を先に取り出してから残りを分割する（そのままsplitすると
  //「油そば・まぜそば」が2つに割れて、どのジャンルにも一致しなくなる）
  function genresFromStr(str) {
    let rest = String(str || '');
    const out = [];
    for (const g of Api.DISH_GENRES) {
      if (!g.includes('・')) continue;
      while (rest.includes(g)) { out.push(g); rest = rest.replace(g, ''); }
    }
    for (const g of rest.split('・')) if (g) out.push(g);
    return out;
  }
  let exploreSub = null;       // 開いている大きなくくり（麺類・和食…）。nullなら最初の画面
  let exploreGenre = null;     // 開いている写真グリッド { genre, label }。nullならグリッド以外の画面
  let listResultMode = 'shop'; // 店舗検索の結果表示: 'shop'=店舗カード / 'photo'=写真グリッド
  let searchPhotoSeq = 0;      // 写真グリッドの描画順を守る（連続入力時に古い結果で上書きしない）

  // カテゴリータイルの配色（Podcastアプリ風のカラフルなタイル）

  // ========== カテゴリー/ジャンルの手描き風イラスト（線画SVG） ==========
  // デザイン案準拠: 温かい線画（茶色の輪郭＋クリーム系の塗り）。外部画像は使わず
  // インラインSVGで描く（オフラインでも表示され、Retinaでも滲まない）
  const GI = (body) => `<svg class="gi" viewBox="0 0 48 48" fill="none" stroke="#6E4F38" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  // 湯気（2本）。x は中心
  const gSteam = (x, y = 6) => `<path d="M${x - 4} ${y + 2}c-1.6 2 1.6 3.2 0 5.4M${x + 3} ${y}c-1.6 2 1.6 3.2 0 5.4" stroke-opacity=".55"/>`;
  // 茶碗/丼の器（下半分）
  const gBowl = (fill = '#F7EFE3') => `<path d="M7 23h34c0 8-5.5 13.5-12 15v3H19v-3C12.5 36.5 7 31 7 23z" fill="${fill}"/>`;
  // 平皿
  const gPlate = (y = 34) => `<ellipse cx="24" cy="${y}" rx="17" ry="5" fill="#FFFDF8"/>`;
  const GENRE_ICONS = {
    subete: GI('<rect x="10" y="10" width="11" height="11" rx="3" stroke="#D97757"/><rect x="27" y="10" width="11" height="11" rx="3" stroke="#D97757"/><rect x="10" y="27" width="11" height="11" rx="3" stroke="#D97757"/><rect x="27" y="27" width="11" height="11" rx="3" stroke="#D97757"/>'),
    ramen: GI(gSteam(20) + '<path d="M31 6l6 3M30 10l8-2" />' + gBowl() + '<path d="M12 23c2-4 6-7 12-7s10 3 12 7" fill="#F0D5B8"/><path d="M15 20c2.5-2 5-3 9-3M18 23c2-1.5 4-2 7-2" stroke-opacity=".7"/>'),
    tsukemen: GI('<path d="M27 8l7 4M26 12l9-1"/><rect x="6" y="18" width="17" height="8" rx="2" fill="#FFFDF8"/><path d="M8 22h13M9 25h11" stroke-opacity=".6"/><path d="M27 24h14c0 6-3.5 9.5-7 10.5V37h-1v-2.5c-3.5-1-6-4.5-6-10.5z" fill="#F7EFE3"/><path d="M6 30h17c-1 4-4 6-8.5 6S7 34 6 30z" fill="#F0D5B8"/>'),
    abura: GI(gBowl() + '<path d="M11 23c2-4.5 6.5-7.5 13-7.5S35 18.5 37 23" fill="#F0D5B8"/><circle cx="24" cy="17" r="4" fill="#FFFDF8"/><circle cx="24" cy="17" r="1.6" fill="#E8A33D" stroke="none"/><path d="M13 20c2-1.5 3.5-2 6-2.5M31 17.5c2 .5 3.5 1.2 5 2.5" stroke-opacity=".6"/>'),
    tantan: GI('<path d="M20 5c-2 2.5 2 4 0 6.5" stroke="#C8542E"/><path d="M27 4c-2 2.5 2 4 0 6.5" stroke="#C8542E"/>' + gBowl() + '<path d="M11 23c2-4 6.5-6.5 13-6.5S35 19 37 23" fill="#E8B27D"/><circle cx="24" cy="16.5" r="3.2" fill="#C8542E" stroke="none" opacity=".85"/>'),
    yakisoba: GI(gSteam(31, 8) + gPlate(33) + '<path d="M10 32c2-5 7-8 14-8s12 3 14 8" fill="#F0D5B8"/><path d="M13 28.5c3-2 6-3 10-3M20 30c3-1.5 6-2 9-2" stroke-opacity=".65"/><path d="M33 12v10M30 13.5l3-1.5 3 1.5" />'),
    udon: GI(gSteam(24) + '<path d="M32 7l6 4M31 11l8 0"/>' + gBowl() + '<path d="M12 23c2-3.5 6-6 12-6s10 2.5 12 6" fill="#FFFDF8"/><path d="M16 20.5c2-1.5 4.5-2.5 8-2.5M22 21c2.5-1 5-1.2 8 0" stroke-opacity=".7"/>'),
    soba: GI('<rect x="9" y="17" width="30" height="14" rx="3" fill="#FFFDF8"/><path d="M9 24h30"/><path d="M13 21.5c3-2 6-2.5 9-2M20 22c3-1.5 6-2 9-1.5M15 20.5c4-1.5 12-1.5 17 .5" stroke-opacity=".65"/><path d="M13 31v3M35 31v3"/>'),
    pasta: GI(gPlate(33) + '<path d="M11 32c2-4 6.5-7 13-7s11 3 13 7" fill="#F0D5B8"/><path d="M29 8v13M33 8v10M25 8v10"/><path d="M29 21a5 4.5 0 1 1-6-3.5" stroke-opacity=".8"/>'),
    sushi: GI('<path d="M8 20c0-3 3.5-5 8-5s8 2 8 5l-1 4H9z" fill="#F49A8A"/><path d="M9 24h14v5a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2z" fill="#FFFDF8"/><path d="M26 24c0-3 3.5-5 8-5s8 2 8 5l-1 4h-14z" fill="#F4A96B"/><path d="M27 28h14v4a2 2 0 0 1-2 2H29a2 2 0 0 1-2-2z" fill="#FFFDF8"/><path d="M11 18.5c2-1 3.5-1.2 5.5-1M29 22.5c2-1 3.5-1.2 5.5-1" stroke-opacity=".55"/>'),
    fish: GI('<path d="M8 26c4-6 10-9 17-9 6 0 10 3 13 7-3 4-7 7-13 7-7 0-13-1-17-5z" fill="#BFD3E0"/><path d="M38 24l6-6-1 8 1 6-6-6" fill="#BFD3E0"/><circle cx="15" cy="24" r="1.2" fill="#6E4F38" stroke="none"/><path d="M22 19c1.5 2 1.5 6 0 9M28 18.5c1.5 2.5 1.5 7 0 10" stroke-opacity=".55"/>'),
    washoku: GI(gSteam(24) + '<path d="M11 20c2.5-4 7-6.5 13-6.5S34.5 16 37 20" fill="#FFFDF8"/><path d="M8 21h32c0 7-5 12-12 13.5V38H20v-3.5C13 33 8 28 8 21z" fill="#F7EFE3"/><path d="M14 27h20" stroke-opacity=".35"/>'),
    tempura: GI(gPlate(34) + '<path d="M20 12c1-2 3-2 4 0l7 14-5 3-8-1z" fill="#F0C27D"/><path d="M22 9c.5-2 3-2.5 4-1"/><path d="M16 20c-4 1-6 4-6 8l7 3z" fill="#F0D5B8"/><path d="M21 15l6 11M24 13l5 9" stroke-opacity=".5"/>'),
    katsu: GI(gPlate(34) + '<path d="M10 22c0-4 5-7 14-7s14 3 14 7-5 8-14 8-14-4-14-8z" fill="#E0A45B"/><path d="M17 16v13M23 15.5v14M29 16v13" stroke-opacity=".7"/><path d="M13 19c1.5-1 3-1.6 5-2" stroke-opacity=".5"/>'),
    kushi: GI('<path d="M12 8v32"/><circle cx="12" cy="13" r="3.4" fill="#DB8A63"/><circle cx="12" cy="21" r="3.4" fill="#A9BC8B"/><circle cx="12" cy="29" r="3.4" fill="#DB8A63"/><path d="M28 8v32"/><rect x="24" y="10" width="8" height="6" rx="2" fill="#DB8A63"/><rect x="24" y="18" width="8" height="6" rx="2" fill="#F0D5B8"/><rect x="24" y="26" width="8" height="6" rx="2" fill="#DB8A63"/>'),
    unagi: GI('<rect x="8" y="14" width="32" height="22" rx="3" fill="#3F3A35" stroke="#3F3A35"/><rect x="11" y="17" width="26" height="16" rx="1.5" fill="#FFFDF8" stroke="#6E4F38"/><path d="M13 25c4-3 8-3 11 0s7 3 11 0" stroke="#B9885C" stroke-width="4"/><path d="M15 21h6M27 29h6" stroke-opacity=".4"/>'),
    konamon: GI(gSteam(20) + '<ellipse cx="22" cy="28" rx="14" ry="8" fill="#E0A45B"/><ellipse cx="22" cy="26" rx="14" ry="7.5" fill="#F0C27D"/><path d="M12 24c3 1.5 7 2 10 2s7-.5 10-2" stroke-opacity=".4"/><path d="M39 14l3 14M36.5 15.5l5-1"/>'),
    takoyaki: GI('<ellipse cx="24" cy="33" rx="15" ry="5" fill="#FFFDF8"/><circle cx="15" cy="25" r="5.5" fill="#E0A45B"/><circle cx="27" cy="23" r="5.5" fill="#E0A45B"/><circle cx="34" cy="29" r="5" fill="#E0A45B"/><path d="M27 10v8"/><path d="M13 22c1-1 2.5-1.5 4-1.5M25 20c1-1 2.5-1.5 4-1.5" stroke-opacity=".5"/>'),
    nabe: GI(gSteam(24) + '<path d="M10 20h28v3c0 8-6 13-14 13s-14-5-14-13z" fill="#D97757" stroke="#B85F41"/><path d="M12 18c3-2.5 7.5-4 12-4s9 1.5 12 4" fill="#FFFDF8"/><circle cx="24" cy="12" r="2" fill="#F7EFE3"/><path d="M4 22h6M38 22h6"/>'),
    bento: GI('<rect x="7" y="15" width="34" height="20" rx="3" fill="#FFFDF8"/><path d="M24 15v20M24 25h17"/><circle cx="15.5" cy="25" r="4.5" fill="#F0D5B8"/><rect x="28" y="18.5" width="9" height="3.5" rx="1.5" fill="#DB8A63"/><rect x="28" y="28.5" width="9" height="3.5" rx="1.5" fill="#A9BC8B"/>'),
    don: GI(gSteam(24) + gBowl('#F7EFE3') + '<path d="M10 23c2.5-5 7.5-8 14-8s11.5 3 14 8" fill="#E0A45B"/><path d="M14 19.5c2-1.5 4-2.5 7-3M27 16.5c3 .5 5.5 1.5 7.5 3" stroke-opacity=".55"/>'),
    yakiniku: GI(gSteam(24, 4) + '<path d="M14 18c3-4 9-5 13-2 3 2 8 2 8 7 0 4-4 7-10 7s-13-2-13-7c0-2 1-4 2-5z" fill="#E2917C"/><path d="M17 21c2-1.5 4-2 7-2M22 25c2-1 4-1.2 6-1" stroke-opacity=".5"/><path d="M8 36h32M12 36l-2 4M24 36v4M36 36l2 4"/>'),
    steak: GI(gPlate(34) + '<path d="M10 24c0-5 5-8 12-8 8 0 16 2 16 8 0 5-6 8-14 8s-14-3-14-8z" fill="#B96A4B"/><path d="M15 20l16 9M15 27l14-8" stroke-opacity=".45"/><path d="M34 18c2 1.5 3.5 3.5 3.5 6" stroke-opacity=".5"/>'),
    wok: GI(gSteam(21, 4) + '<path d="M8 20h26c-1 8-6.5 13-13 13S9 28 8 20z" fill="#4A413A" stroke="#4A413A"/><path d="M10 20h22c-.8 6.5-5.5 11-11 11s-10.2-4.5-11-11z" fill="#F0D5B8" stroke="#6E4F38"/><path d="M34 21l10-4"/>'),
    gyoza: GI('<ellipse cx="24" cy="34" rx="16" ry="5" fill="#FFFDF8"/><path d="M10 28c0-6 5-10 11-10 3.5 0 5 2 3 4-4 4-8 6-14 6z" fill="#F0D5B8"/><path d="M22 28c0-6 5-10 11-10 3.5 0 5 2 3 4-4 4-8 6-14 6z" fill="#F0D5B8"/><path d="M13 24c2-.5 4-1.5 6-3M25 24c2-.5 4-1.5 6-3" stroke-opacity=".5"/>'),
    korean: GI(gSteam(24) + '<path d="M9 20h30v2c0 8-6.5 14-15 14S9 30 9 22z" fill="#4A413A" stroke="#4A413A"/><path d="M12 20c2-3.5 6.5-6 12-6s10 2.5 12 6" fill="#F0D5B8"/><circle cx="24" cy="16" r="3" fill="#FFFDF8"/><circle cx="24" cy="16" r="1.3" fill="#E8A33D" stroke="none"/><path d="M15 17.5c1.5-1 3-1.6 5-2M29 15.5c2 .4 3.5 1 5 2" stroke="#C8542E" stroke-opacity=".8"/>'),
    thai: GI(gSteam(28, 5) + gBowl() + '<path d="M11 23c2-4 6.5-6.5 13-6.5S35 19 37 23" fill="#E8B27D"/><path d="M18 15c1.5-3 5-4 7.5-2.5-1 2.5-4 4-7.5 2.5z" fill="#A9BC8B"/><path d="M27 13c2.5-1.5 5 .5 5 3-2.5 1-5-.5-5-3z" fill="#F49A8A"/>'),
    indian: GI('<path d="M8 18c0-5 5-8 10-8 4 0 7 2 6 6-1.5 6-6 12-12 12-3 0-4-2-4-4z" fill="#F0C27D"/><path d="M12 16c1.5-1.5 3.5-2.5 6-3" stroke-opacity=".5"/><circle cx="33" cy="28" r="8" fill="#FFFDF8"/><path d="M27.5 26.5c1.5-2 4-3 6.5-2.5s4 2 4.5 4.5" stroke="#C8542E"/><path d="M22 40h22"/>'),
    curry: GI(gPlate(32) + '<path d="M9 30c1.5-4 5-6.5 9-6.5 2.5 0 4 1 6 1s4.5-2.5 8-2.5c4.5 0 8 3.5 7 8H9z" fill="#B9885C"/><path d="M10 23c2-3 5-5 9-5.5" stroke-opacity=".55"/><path d="M40 14l-6 12M37 12.5l6 3"/>'),
    yoshoku: GI(gPlate(33) + '<path d="M12 30c0-4 4-7 9-7s9 3 9 7z" fill="#E0A45B"/><path d="M30 26c3-2 7-2 8 1 1 2-1 4-4 4s-4-2-4-5z" fill="#A9BC8B"/><circle cx="33" cy="22" r="2.5" fill="#D97757"/><path d="M15 26c1.5-1 3-1.6 5-2" stroke-opacity=".5"/>'),
    italian: GI('<path d="M20 8h6v5l2 3v16a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3V16l2-3z" fill="#F2E4B8"/><path d="M18 22h10" stroke-opacity=".5"/><circle cx="35" cy="30" r="5.5" fill="#D97757"/><path d="M35 24.5c-.5-2 .5-3.5 2-4M33 25c.5-1.5 2-2.5 3.5-2.5" stroke="#5E7A44"/><path d="M8 38h32"/>'),
    pizza: GI('<path d="M12 10c8-4 18-4 26 0L25 40z" fill="#F0C27D"/><path d="M12 10c8-4 18-4 26 0l-1.5 3.5c-7.5-3.5-15.5-3.5-23 0z" fill="#D97757" stroke="#B85F41"/><circle cx="22" cy="20" r="2.5" fill="#D97757"/><circle cx="29" cy="24" r="2.2" fill="#D97757"/><circle cx="24" cy="29" r="2" fill="#D97757"/>'),
    french: GI('<path d="M12 8c0 6 3 9 6 9v13h-4v2h10v-2h-4V17c3 0 6-3 6-9z" fill="#F2E4EF" fill-opacity=".5"/><path d="M12 11h14" stroke-opacity=".4"/><ellipse cx="34" cy="32" rx="9" ry="3.5" fill="#FFFDF8"/><circle cx="34" cy="28" r="4" fill="#DB8A63"/>'),
    spanish: GI('<circle cx="24" cy="27" r="13" fill="#E8B27D"/><circle cx="24" cy="27" r="13" fill="none" stroke="#B85F41" stroke-width="2.4"/><path d="M4 27h7M37 27h7"/><path d="M19 23c2-2 5-2.5 7-1M25 29c2-.5 4-2 4.5-4" stroke="#C8542E"/><circle cx="18" cy="29" r="2" fill="#A9BC8B"/><circle cx="28" cy="33" r="1.8" fill="#F49A8A"/>'),
    burger: GI('<path d="M10 20c0-6 6-10 14-10s14 4 14 10z" fill="#F0C27D"/><path d="M10 23h28M8 27h32c-1 2.5-2 3-4 3H12c-2 0-3-.5-4-3z" fill="#A9BC8B"/><path d="M10 33h28v2a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4z" fill="#F0C27D"/><circle cx="18" cy="15" r=".8" fill="#6E4F38" stroke="none"/><circle cx="25" cy="14" r=".8" fill="#6E4F38" stroke="none"/><circle cx="31" cy="16" r=".8" fill="#6E4F38" stroke="none"/>'),
    sandwich: GI('<path d="M8 30l16-18 16 18z" fill="#F2E4B8"/><path d="M11 27l13-14 13 14" stroke="#DB8A63"/><path d="M8 30h32v4H8z" fill="#F0C27D"/>'),
    bread: GI('<path d="M7 24c0-5 4-8 9-8s9 3 9 8v9H7z" fill="#F0C27D"/><path d="M10 16.5c1-2 3-3.5 6-3.5s5 1.5 6 3.5" stroke-opacity=".55"/><path d="M28 32c4-6 9-8 12-6s2 7-4 10c-3 1.5-6 1-8-4z" fill="#E0A45B"/><path d="M31 30l6 4M34 27.5l4 5" stroke-opacity=".5"/>'),
    cafe: GI(gSteam(21) + '<path d="M10 17h22v9a10 10 0 0 1-10 10h-2a10 10 0 0 1-10-10z" fill="#FFFDF8"/><path d="M32 19h4a4 4 0 0 1 0 8h-4"/><path d="M13 20c5 2 11 2 16 0" stroke="#B9885C" stroke-opacity=".7"/><ellipse cx="21" cy="39" rx="12" ry="2.6"/>'),
    drink: GI('<path d="M14 14h20l-2.5 24a3 3 0 0 1-3 2.5h-9a3 3 0 0 1-3-2.5z" fill="#F7EFE3"/><path d="M13 20h22" stroke-opacity=".5"/><path d="M27 14l4-9 4 1.5"/><circle cx="20" cy="30" r="1.6" fill="#B9885C" stroke="none"/><circle cx="26" cy="27" r="1.6" fill="#B9885C" stroke="none"/><circle cx="24" cy="33" r="1.6" fill="#B9885C" stroke="none"/>'),
    pancake: GI('<ellipse cx="24" cy="15" rx="12" ry="4" fill="#F0C27D"/><path d="M12 15v5c0 2.2 5.4 4 12 4s12-1.8 12-4v-5" fill="#F0C27D"/><path d="M12 20v5c0 2.2 5.4 4 12 4s12-1.8 12-4v-5" fill="#E0A45B"/><rect x="20" y="11" width="8" height="4" rx="1" fill="#F2E4B8"/><ellipse cx="24" cy="33" rx="15" ry="3.5" fill="#FFFDF8"/>'),
    cake: GI('<path d="M10 22h20v14H10z" fill="#FFFDF8"/><path d="M10 27h20" stroke="#F49A8A"/><path d="M10 31h20" stroke="#F49A8A"/><path d="M30 22l8 14H30z" fill="#F7EFE3"/><path d="M17 17c0-2 1.5-3.5 3.5-3.5S24 15 24 17c0 1.5-1.5 3-3.5 4-2-1-3.5-2.5-3.5-4z" fill="#D97757"/><path d="M20.5 13v-3"/>'),
    parfait: GI('<path d="M14 12h20l-3 16h-14z" fill="#F7EFE3"/><path d="M15 17c3 1.5 6-1.5 9 0s6-1.5 9 0" stroke="#F49A8A"/><path d="M24 28v8M18 40h12M24 36h0"/><circle cx="24" cy="9" r="2.6" fill="#C8542E"/><path d="M19 12c1.5-2 3-3 5-3s3.5 1 5 3" stroke-opacity=".5"/>'),
    crepe: GI('<path d="M12 40L22 12c6-2 12 0 14 4z" fill="#F2E4B8"/><path d="M22 12c2 4 8 6 14 4" stroke-opacity=".7"/><path d="M24 13c2-3 5.5-4.5 8-3.5M28 15c2-1.5 4.5-2 6-1" stroke="#F49A8A"/><circle cx="31" cy="10" r="2" fill="#C8542E"/>'),
    ice: GI('<path d="M17 22h14L24 42z" fill="#E0A45B"/><path d="M19 26h10M21 31h6" stroke-opacity=".5"/><circle cx="24" cy="14" r="8" fill="#F7EFE3"/><path d="M18 11c1.5-1.5 3.5-2.5 6-2.5" stroke-opacity=".5"/>'),
    donut: GI('<circle cx="24" cy="26" r="14" fill="#F0C27D"/><path d="M11 24c3-3 7 1 13 0s9-3 13 0" fill="#DB8A63" stroke="#B85F41"/><circle cx="24" cy="26" r="4.5" fill="#FFFDF8"/><path d="M17 18l2 2M29 17l-1.5 2.5M33 22l-2 1.5" stroke="#FFFDF8"/>'),
    kakigori: GI('<path d="M12 20c0-7 5.5-12 12-12s12 5 12 12z" fill="#FFFDF8"/><path d="M15 14c1.5-2 3.5-3.5 6-4" stroke-opacity=".45"/><path d="M10 22h28l-3 4H13z" fill="#F7EFE3"/><path d="M14 26h20l-3 12H17z" fill="#F49A8A" fill-opacity=".45"/><path d="M31 8l3-5 3 1"/>'),
    wagashi: GI('<path d="M10 34h28"/><path d="M8 38h32" stroke-opacity=".4"/><path d="M14 30c8-6 12-6 20 0" stroke-opacity="0"/><path d="M12 12l24 18"/><circle cx="16" cy="16" r="4.5" fill="#F49A8A"/><circle cx="24" cy="22" r="4.5" fill="#FFFDF8"/><circle cx="32" cy="28" r="4.5" fill="#A9BC8B"/>'),
    tapioca: GI('<path d="M15 12h18l-2 26a3 3 0 0 1-3 2.5h-8a3 3 0 0 1-3-2.5z" fill="#F0D5B8" fill-opacity=".6"/><path d="M14 18h20" stroke-opacity=".5"/><path d="M26 12l3-8 4 1"/><circle cx="20" cy="34" r="1.8" fill="#4A413A" stroke="none"/><circle cx="25" cy="36" r="1.8" fill="#4A413A" stroke="none"/><circle cx="28" cy="32" r="1.8" fill="#4A413A" stroke="none"/><circle cx="22" cy="30" r="1.8" fill="#4A413A" stroke="none"/>'),
    cloche: GI('<path d="M8 32c1-9 7-15 16-15s15 6 16 15z" fill="#F7EFE3"/><circle cx="24" cy="13" r="2.5" fill="#FFFDF8"/><path d="M12 26c1.5-4 4.5-7 8.5-8.5" stroke-opacity=".5"/><path d="M5 34h38"/>'),
  };
  // ジャンル名 → アイコンの割り当て（専用の絵が無いジャンルは近い絵を使う）
  const GENRE_ICON_MAP = {
    'すべて': 'subete',
    '麺類': 'ramen', 'ラーメン': 'ramen', 'つけ麺': 'tsukemen', '油そば・まぜそば': 'abura', '担々麺': 'tantan',
    '焼きそば': 'yakisoba', 'うどん': 'udon', 'そば': 'soba', 'パスタ': 'pasta',
    '和食': 'washoku', '寿司': 'sushi', '海鮮・魚介': 'fish', '海鮮丼': 'fish', '日本料理': 'washoku',
    '天ぷら': 'tempura', 'とんかつ': 'katsu', '串揚げ': 'kushi', '焼鳥': 'kushi', 'うなぎ': 'unagi',
    'お好み焼き': 'konamon', 'たこ焼き': 'takoyaki', 'もんじゃ焼き': 'konamon',
    '鍋': 'nabe', 'もつ鍋': 'nabe', 'しゃぶしゃぶ': 'nabe', 'すき焼き': 'nabe', 'おでん': 'nabe',
    '釜飯': 'washoku', '郷土料理': 'washoku', '沖縄料理': 'washoku', '定食': 'washoku', '弁当': 'bento',
    '丼もの': 'don', '牛丼': 'don', '親子丼': 'don',
    '肉料理': 'yakiniku', '焼肉': 'yakiniku', 'ホルモン': 'yakiniku', 'ジンギスカン': 'yakiniku',
    'ステーキ': 'steak', 'ハンバーグ': 'steak',
    '中華': 'wok', '中華料理': 'wok', 'チャーハン': 'wok', '餃子': 'gyoza', '小籠包': 'gyoza',
    'アジア': 'thai', '韓国料理': 'korean', 'タイ料理': 'thai', 'ベトナム料理': 'thai', 'インド料理': 'indian', 'エスニック': 'thai',
    'カレー': 'curry', 'スープカレー': 'curry',
    '洋食': 'yoshoku', 'イタリアン': 'italian', 'ピザ': 'pizza', 'フレンチ': 'french', 'スペイン料理': 'spanish',
    'ハンバーガー': 'burger', 'サンドイッチ': 'sandwich', 'パン': 'bread',
    'カフェ・スイーツ': 'cake', 'カフェメニュー': 'cafe', 'パンケーキ': 'pancake', 'ケーキ': 'cake', 'パフェ': 'parfait',
    'クレープ': 'crepe', 'アイス・ジェラート': 'ice', 'ドーナツ': 'donut', 'かき氷': 'kakigori',
    '和菓子': 'wagashi', 'タピオカ': 'tapioca', 'スイーツ': 'cake', 'ドリンク': 'drink',
    'その他': 'cloche', 'ビュッフェ': 'cloche',
  };
  // デザイン案の画像から切り出した本物のイラスト（icons/genre/*.png）。
  // ここにあるジャンルは画像を使い、無いジャンルだけ上の線画SVGで補う
  const GENRE_IMG = {
    'すべて': 'subete',
    '麺類': 'ramen', 'ラーメン': 'ramen', 'つけ麺': 'tsukemen', '油そば・まぜそば': 'aburasoba',
    '担々麺': 'tantan', 'うどん': 'udon', 'そば': 'soba', 'パスタ': 'pasta', '焼きそば': 'yakisoba',
    'カレー': 'curry', 'スープカレー': 'soupcurry', '寿司': 'sushi',
    '肉料理': 'yakiniku', '焼肉': 'yakiniku', 'ホルモン': 'horumon', 'ジンギスカン': 'jingisukan',
    'ステーキ': 'steak', 'ハンバーグ': 'hamburg', 'ハンバーガー': 'burger', 'ピザ': 'pizza',
    '中華': 'chuka', '中華料理': 'chuka', 'チャーハン': 'chahan',
    'アジア': 'thai', '韓国料理': 'korean', 'タイ料理': 'thai', 'ベトナム料理': 'vietnam', 'エスニック': 'ethnic', 'インド料理': 'indian',
    'カフェ・スイーツ': 'sweets', 'カフェメニュー': 'cafe', 'スイーツ': 'sweets', 'ケーキ': 'cake', 'パン': 'bread',
    '和食': 'washoku', '日本料理': 'washoku', '定食': 'teishoku', '郷土料理': 'kyodo', '沖縄料理': 'okinawa',
    '洋食': 'yoshoku', 'イタリアン': 'italian', 'フレンチ': 'french', 'スペイン料理': 'spanish',
    '和菓子': 'dessert',
    // 2枚目のデザイン案（不足分33種）から切り出したイラスト
    '海鮮・魚介': 'kaisen', '海鮮丼': 'kaisendon', '天ぷら': 'tempura', 'とんかつ': 'tonkatsu', '串揚げ': 'kushiage',
    '焼鳥': 'yakitori', 'うなぎ': 'unagi', 'お好み焼き': 'okonomiyaki', 'たこ焼き': 'takoyaki', 'もんじゃ焼き': 'monja',
    '鍋': 'nabe', 'もつ鍋': 'motsunabe', 'しゃぶしゃぶ': 'shabushabu', 'すき焼き': 'sukiyaki', 'おでん': 'oden',
    '釜飯': 'kamameshi', '弁当': 'bento', '丼もの': 'donburi', '牛丼': 'gyudon', '親子丼': 'oyakodon',
    '餃子': 'gyoza', '小籠包': 'shoronpo', 'サンドイッチ': 'sandwich',
    'パンケーキ': 'pancake', 'パフェ': 'parfait', 'クレープ': 'crepe', 'アイス・ジェラート': 'icecream',
    'ドーナツ': 'donut', 'かき氷': 'kakigori', 'タピオカ': 'tapioca', 'ドリンク': 'drink',
    'ビュッフェ': 'buffet', 'その他': 'sonota',
  };
  // 「◯◯すべて」のような複合ラベルにも対応（先頭一致で探す）
  function genreIcon(label) {
    const l = String(label || '');
    // まず本物のイラスト（画像）から
    let img = GENRE_IMG[l];
    if (!img) {
      for (const name of Object.keys(GENRE_IMG)) {
        if (name !== 'すべて' && l.startsWith(name)) { img = GENRE_IMG[name]; break; }
      }
    }
    if (!img && l.endsWith('すべて')) img = 'subete';
    if (img) return `<img class="gi" src="icons/genre/${img}.png" alt="" loading="lazy" decoding="async">`;
    // 画像が無いジャンルは線画SVGで補う
    let key = GENRE_ICON_MAP[l];
    if (!key) {
      for (const name of Object.keys(GENRE_ICON_MAP)) {
        if (name !== 'すべて' && l.startsWith(name)) { key = GENRE_ICON_MAP[name]; break; }
      }
    }
    return GENRE_ICONS[key || 'cloche'];
  }

  const CAT_COLORS = ['#C6613F', '#C08A2E', '#6E8B54', '#5B84A8', '#8B6FA8', '#B04A3D',
    '#4E8E7F', '#A56A32', '#B65C77', '#4B7BA8', '#7C8F3F', '#96658F'];

  function setListMode(explore) {
    exploreMode = explore;
    $('#shop-list').classList.toggle('hidden', explore);
    $('#list-back').classList.toggle('hidden', explore); // 店舗検索モード中だけ←（戻る）を出す
    $('#list-mode-segs').classList.toggle('hidden', explore); // お店/写真の切り替えも検索モード中だけ
    if (explore) showExploreCats(); else { hideExplore(); renderList(); }
  }

  // 発見の各パーツの表示切替
  function hideExplore() {
    $('#explore-cats').classList.add('hidden');
    $('#explore-head').classList.add('hidden');
    $('#explore-grid').classList.add('hidden');
  }
  function showExploreCats() {
    mzSelEnd(); // v396: 選択モードを残さない（‹ で戻ったとき、見えない格子の選択が残っていた）
    exploreSub = null;
    exploreGenre = null;
    $('#shop-list').classList.add('hidden');
    $('#explore-head').classList.add('hidden');
    $('#explore-grid').classList.add('hidden');
    $('#explore-cats').classList.remove('hidden');
    $('#list-back').classList.add('hidden');
    renderExploreCats();
  }

  // 検索タブを開いたときは常に最初の画面（発見グリッド）から始める
  function enterListTab() {
    mzSelEnd(); // v392: 選択モードを残さない（renderList を通らない戻り方で帯が残っていた）
    $('#flt-keyword').value = '';
    photoStation = ''; // v383〜 写真モードの駅も毎回まっさらに
    photoSort = 'new'; // v387〜 写真モードの並び替えも
    // 絞り込みも毎回まっさらに（見えない絞り込みが残って「表示されない」と混乱しないように）
    $('#flt-dish-genre').value = '';
    $('#flt-rating').value = '';
    $('#flt-pref').value = '';
    $('#flt-group').value = '';
    document.querySelectorAll('#list-genre-chips .chip, .star-chip').forEach(x => x.classList.remove('on'));
    $('#list-filter-panel').classList.add('hidden');
    // 結果表示は「お店」から（写真モードのまま残さない）
    listResultMode = 'shop';
    document.querySelectorAll('#list-mode-segs .vl-seg').forEach(x => x.classList.toggle('on', x.dataset.m === 'shop'));
    setListMode(true);
  }

  // 自分の写真から、ホームの投稿と同じ形のデータを組み立てる
  function buildOwnPost(ph) {
    const shop = Store.getShop(ph.shopId) || {};
    const v = Store.visits().find(x => x.id === ph.visitId) || {};
    const prof = Store.getProfile();
    return {
      id: ph.visitId, username: prof.username || '', displayName: prof.name || 'BITEMAP',
      avatar: prof.avatar || '', photoUrl: photoUrl(ph),
      rating: v.rating || 0, shopName: shop.name || '', genre: (v.dishGenres || []).join('・'),
      comment: v.comment || '', datetime: v.datetime || '',
      lat: shop.lat, lon: shop.lon, address: shop.address || '',
      pref: shop.pref || '', city: shop.city || '', station: shop.station || '',
      casual: shop.casual, atmosphere: shop.atmosphere, speed: shop.speed,
    };
  }

  // 発見アイテム（自分の写真＋フォロー中の人の写真つき投稿）をジャンル付きで読み込む
  // v394: 同時に呼ばれたら1回の読み込みを分け合う（以前は発見・写真モード・描き直しが重なると、同じ取得を何本も走らせていた）
  let exploreLoading = null;
  function loadExploreItems() {
    if (!exploreLoading) exploreLoading = loadExploreItems0().finally(() => { exploreLoading = null; });
    return exploreLoading;
  }
  async function loadExploreItems0() {
    // v396: フォロー中の投稿（通信）を先に待ち、自分の写真はその後で読む（待っている間に消した写真が一覧に戻らないように）
    let net = [];
    try {
      if (typeof Cloud !== 'undefined' && Cloud.getUser()) {
        if (!exploreNetCache || Date.now() - exploreNetCache.time > 60000) {
          exploreNetCache = { posts: await Cloud.fetchNetworkPosts(), time: Date.now() };
        }
        net = exploreNetCache.posts;
      }
    } catch { /* 未ログイン・通信失敗時は自分の写真のみ */ }
    const photos = await Store.allPhotos();
    const vById = new Map(Store.visits().map(v => [v.id, v]));
    const items = photos.map(ph => {
      const v = vById.get(ph.visitId);
      return { kind: 'mine', ph,
        time: (v && v.datetime ? new Date(v.datetime).getTime() : 0) || ph.createdAt || 0,
        genres: (v && v.dishGenres) || [] };
    });
    try {
      {
        for (const p of net) {
          if (p.photoUrl) items.push({ kind: 'net', p,
            time: p.datetime ? new Date(p.datetime).getTime() : 0,
            genres: genresFromStr(p.genre) });
        }
      }
    } catch { /* 未ログイン・通信失敗時は自分の写真のみ */ }
    items.sort((a, b) => b.time - a.time);
    exploreItems = items;
    return items;
  }

  // ジャンルごとの件数（記録がまだ無いジャンルは0件として扱う）
  function genreCounts(items) {
    const count = new Map();
    for (const it of items) for (const g of it.genres) count.set(g, (count.get(g) || 0) + 1);
    return count;
  }
  // Podcast風カラータイル1枚。keyは開いたときに絞り込むジャンル（「・」区切りで複数可）
  function catTile(key, label, n, color, opt) {
    const o = opt || {};
    return `<button type="button" class="ex-cat${n ? '' : ' off'}${o.wide ? ' ex-all' : ''}"
      data-cat="${esc(key)}"${o.sub ? ` data-sub="${esc(o.sub)}"` : ''} style="--cat-c:${color}">
      <span class="ex-cat-ic">${genreIcon(label)}</span>
      <span class="ex-cat-label">${esc(label)}</span>
      <span class="ex-cat-count">${n}件</span>
    </button>`;
  }

  // v372〜 0件のくくり・ジャンルは畳んでおき「記録のないジャンル N」で開く（開いたかどうかは覚える）
  let exShowOff = false;
  const offToggleHtml = (n) => n ? `<button type="button" class="ex-showoff">${exShowOff ? '記録のないジャンルを隠す' : `記録のないジャンル ${n}`}</button>` : '';
  function wireOffToggle(box, force) {
    box.classList.toggle('show-off', force || exShowOff);
    const b = box.querySelector('.ex-showoff');
    if (!b) return;
    b.addEventListener('click', () => {
      exShowOff = !exShowOff;
      box.classList.toggle('show-off', exShowOff);
      b.textContent = exShowOff ? '記録のないジャンルを隠す' : `記録のないジャンル ${box.querySelectorAll('.ex-cat.off').length}`;
    });
  }
  // 最初の画面: 「すべて」＋大きなくくり（麺類・和食…）。0件のくくりは畳む
  // v395: 発見の描画の順番。読み込みを待つ間に別のくくり・ジャンル・戻るへ移ったら、遅れて届いた結果で上書きしない
  let exploreSeq = 0;
  async function renderExploreCats() {
    const box = $('#explore-cats');
    const seq = ++exploreSeq;
    box.innerHTML = SKEL_CATS; // v375〜 文字ではなく骨組み
    const items = await loadExploreItems();
    if (seq !== exploreSeq) return;
    if (!items.length) {
      box.innerHTML = emptyBox(EMPTY_IC_PHOTO, 'まだ写真がありません<br>最初の一皿を記録してみましょう', // v393: 文末の。を外す
        '<button class="btn primary empty-add">写真を登録する</button>');
      box.querySelector('.empty-add').addEventListener('click', () => Register.openCamera());
      return;
    }
    const count = genreCounts(items);
    const catCount = (c) => c.genres.reduce((s, g) => s + (count.get(g) || 0), 0);
    // v368〜 記録の多いくくりを先に、0件は後ろに薄く（色はくくりごとに固定）
    const cats = Api.DISH_CATEGORIES.map((c, i) => ({ c, i, n: catCount(c) })).sort((a, b) => b.n - a.n || a.i - b.i);
    box.innerHTML = catTile('', 'すべて', items.length, CAT_COLORS[0], { wide: true }) +
      cats.map(({ c, i, n }) => catTile('', c.name, n, CAT_COLORS[(i + 1) % CAT_COLORS.length], { sub: c.name })).join('') +
      offToggleHtml(cats.filter(x => !x.n).length) +
      stationRowHtml();
    wireOffToggle(box);
    box.querySelectorAll('.ex-cat').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.sub) openExploreSub(b.dataset.sub);   // 大きなくくり → 詳しいジャンル一覧へ
      else openExploreCat('', 'すべて');                   // すべて → 写真グリッドへ
    }));
    box.querySelectorAll('.ex-station').forEach(b => b.addEventListener('click', () => {
      // 駅の入口: その駅名で検索モードへ（v368〜）
      setListMode(false);
      $('#flt-keyword').value = b.dataset.st;
      renderList();
    }));
  }
  // よく行く駅（訪問の多い順に n 個）
  // v412: 駅の名前の比べ方（全角半角・空白・大文字小文字・末尾の「駅」の有無を無視）。「渋谷駅」と手で打った「渋谷」を同じ駅に
  const stationKey = (s) => String(s || '').normalize('NFKC').replace(/\s+/g, '').toLowerCase().replace(/駅$/, '');
  const sameStation = (a, b) => !!a && !!b && stationKey(a) === stationKey(b);
  function topStations(n) {
    const byKey = new Map(); // key → { n, names: Map(表記 → 回数) }
    for (const v of Store.visits()) {
      const s = Store.getShop(v.shopId); const st = s && s.station; if (!st) continue;
      const k = stationKey(st); if (!k) continue;
      const e = byKey.get(k) || { n: 0, names: new Map() };
      e.n++; e.names.set(st, (e.names.get(st) || 0) + 1); byKey.set(k, e);
    }
    // 表記は多いもの（同じ数なら「駅」付き）を出す
    const label = (e) => [...e.names.entries()].sort((a, b) => b[1] - a[1] || (/駅$/.test(b[0]) ? 1 : 0) - (/駅$/.test(a[0]) ? 1 : 0))[0][0];
    return [...byKey.values()].map(e => [label(e), e.n]).sort((a, b) => b[1] - a[1]).slice(0, n);
  }
  // よく行く駅（訪問の多い順に8つ）。駅の無い記録ばかりなら出さない
  function stationRowHtml() {
    const top = topStations(8);
    if (!top.length) return '';
    return `<div class="ex-stations"><div class="fl-label">駅から</div><div class="ex-station-row">${top.map(([st, n]) => `<button type="button" class="chip ex-station" data-st="${esc(st)}">${esc(st)}<span>${n}</span></button>`).join('')}</div></div>`;
  }

  // 大きなくくりを開く → 中の詳しいジャンル（ラーメン・うどん…）。0件のジャンルも表示
  async function openExploreSub(catName) {
    mzSelEnd();
    const cat = Api.DISH_CATEGORIES.find(c => c.name === catName);
    if (!cat) { showExploreCats(); return; }
    exploreSub = catName;
    exploreGenre = null;
    $('#explore-grid').classList.add('hidden');
    $('#explore-cats').classList.remove('hidden');
    const head = $('#explore-head');
    head.classList.remove('hidden');
    head.innerHTML = `<button type="button" class="ex-back" aria-label="カテゴリーへ戻る">‹</button><span class="ex-head-title">${esc(catName)}</span>`;
    head.querySelector('.ex-back').addEventListener('click', showExploreCats);
    const box = $('#explore-cats');
    const seq = ++exploreSeq;
    box.innerHTML = SKEL_CATS; // v375〜 文字ではなく骨組み
    const items = await loadExploreItems();
    if (seq !== exploreSeq) return;
    const count = genreCounts(items);
    const total = cat.genres.reduce((s, g) => s + (count.get(g) || 0), 0);
    const gs = cat.genres.map((g, i) => ({ g, i, n: count.get(g) || 0 })).sort((a, b) => b.n - a.n || a.i - b.i); // v368〜 多い順・0件は後ろ
    box.innerHTML = catTile(cat.genres.join(GKEY_SEP), catName + 'すべて', total, CAT_COLORS[0], { wide: true }) +
      gs.map(({ g, i, n }) => catTile(g, g, n, CAT_COLORS[(i + 1) % CAT_COLORS.length])).join('') +
      (total ? offToggleHtml(gs.filter(x => !x.n).length) : '');
    wireOffToggle(box, !total); // くくり全体が0件なら全部出す
    box.querySelectorAll('.ex-cat').forEach(b => b.addEventListener('click', () =>
      openExploreCat(b.dataset.cat, b.querySelector('.ex-cat-label').textContent)));
  }

  // ジャンルを開く → 写真グリッド（戻ると開いていたくくりのジャンル一覧へ）
  function openExploreCat(genre, label) {
    mzSelEnd();
    exploreGenre = { genre, label };
    $('#explore-cats').classList.add('hidden');
    const back = exploreSub;
    const head = $('#explore-head');
    head.classList.remove('hidden');
    head.innerHTML = `<button type="button" class="ex-back" aria-label="戻る">‹</button><span class="ex-head-title">${esc(label || 'すべて')}</span><button type="button" class="btn small ex-sel">選択</button>`;
    head.querySelector('.ex-back').addEventListener('click', () =>
      back ? openExploreSub(back) : showExploreCats());
    head.querySelector('.ex-sel').addEventListener('click', () => mzSelStart($('#explore-grid .mz-grid'))); // v372〜 長押しの代わりの見えるボタン
    $('#explore-grid').classList.remove('hidden');
    renderExploreGrid(genre);
  }

  // 選んだジャンルの写真を敷き詰める（genreが空なら全部、GKEY_SEP区切りで複数可）。タップで投稿表示
  // ---------- Pinterest 風の写真の並び（v312〜。プロフィールの写真・検索の写真） ----------
  // 縦横比がばらばらな写真を、列ごとに隙間なく詰めて並べる。CSS grid の行を 4px に細かく刻み、
  // 写真が読み込まれて高さが決まったら「何行ぶん使うか」を合わせる（並び順は左上から右へ）。
  // 極端に細長い写真は 縦/横 = 0.75〜1.5 に収めて切り抜く（一覧が間延びしないように）
  const MZ_ROW = 4, MZ_GAP = 10;
  // v358〜 高さの読み取りと行数の書き込みを分けて一度にまとめる（写真1枚ごとに getBoundingClientRect で
  // レイアウトをやり直していたのを、1フレームに1回に。300枚で約170ms→数ms）
  const mzApply = (item, h) => { if (item && h) item.style.gridRowEnd = 'span ' + Math.ceil((h + MZ_GAP) / MZ_ROW); };
  const mzRO = (typeof ResizeObserver !== 'undefined')
    ? new ResizeObserver(entries => { for (const e of entries) mzApply(e.target.parentElement, e.contentRect.height); }) : null;
  const mzQueue = new Set();
  let mzRaf = 0;
  function mzFit(item) {
    if (!item || !item.firstElementChild) return;
    mzQueue.add(item);
    if (mzRaf) return;
    mzRaf = requestAnimationFrame(() => {
      mzRaf = 0;
      const items = [...mzQueue]; mzQueue.clear();
      const hs = items.map(it => it.firstElementChild ? it.firstElementChild.getBoundingClientRect().height : 0); // 読む
      items.forEach((it, i) => mzApply(it, hs[i])); // 書く
    });
  }
  // 画面外の項目は後から描く（v359〜）: 先頭 CHUNK 件だけ作り、末尾の番兵が近づいたら次の CHUNK 件を足す。
  // grid に番兵（全列ぶん）を置く。make(i) が i 番目の要素を返す。並び順の計算は呼び出し側で先に済ませる
  function appendChunked(grid, total, make, chunk, initial) {
    const CH = chunk || 40;
    let pos = 0;
    let first = Math.max(CH, initial || 0); // v423: 描き直しでは前に描いていた数まで最初に描く
    if (grid.__chunkIO) { grid.__chunkIO.disconnect(); grid.__chunkIO = null; } // v394: 同じ格子に描き直したら前の監視を切る
    const sentinel = document.createElement('div');
    sentinel.className = 'mz-more';
    grid.appendChild(sentinel);
    const fill = () => {
      const frag = document.createDocumentFragment();
      const lim = first || CH; first = 0;
      for (let n = 0; n < lim && pos < total; n++, pos++) frag.appendChild(make(pos));
      grid.insertBefore(frag, sentinel);
      if (pos >= total) sentinel.remove();
    };
    fill();
    if (pos >= total) return;
    const io = new IntersectionObserver((es) => {
      if (!es.some(en => en.isIntersecting)) return;
      if (!grid.isConnected || !sentinel.isConnected) { io.disconnect(); return; }
      fill();
      if (pos >= total) { io.disconnect(); return; }
      io.unobserve(sentinel); io.observe(sentinel);
    }, { rootMargin: '1200px 0px' });
    grid.__chunkIO = io;
    io.observe(sentinel);
  }
  // 写真カード1枚。o = { name, sub, badge, count, meta, onClick, rec }。img は呼び出し側で setThumb / src。
  // meta を渡すと写真の下に1行（訪問回数など）を出す。rec（自分の写真のメタ）を渡すと読み込み時に縦横比を後追いで保存する
  function mzItem(o) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'mz-item';
    item.innerHTML = `${o.meta != null ? '<span class="mz-body">' : ''}
      <span class="mz-card">
        <img alt="" loading="lazy" decoding="async">
        ${o.badge ? `<span class="mz-badge">${esc(o.badge)}</span>` : ''}
        ${o.count ? `<span class="mz-count">${esc(o.count)}</span>` : ''}
        <span class="mz-cap">
          <span class="mz-name">${esc(o.name || '')}</span>
          ${o.sub ? `<span class="mz-sub">${esc(o.sub)}</span>` : ''}
        </span>
      </span>${o.meta != null ? `<span class="mz-meta">${esc(o.meta)}</span></span>` : ''}`;
    mzWatch(item, item.querySelector('img'), o.rec);
    if (o.onClick) item.addEventListener('click', (e) => { if (mzSelActive(item)) { mzSelToggle(item, o.rec); return; } o.onClick(e); });
    if (o.rec && o.rec.id) mzSelWatch(item, o.rec); // 自分の写真は長押しで選択モード（v367〜）
    return item;
  }
  // ---------- 写真をまとめて選ぶ（v367〜。検索の写真モード・発見の格子で自分の写真を長押し → 複数選んで 移す／削除） ----------
  const mzSel = { grid: null, items: new Map(), bar: null };
  const mzSelActive = (item) => !!(mzSel.grid && item.closest('.mz-grid') === mzSel.grid);
  function mzSelWatch(item, rec) {
    let timer = 0, sx = 0, sy = 0, fired = false;
    const clear = () => { if (timer) { clearTimeout(timer); timer = 0; } };
    item.addEventListener('pointerdown', (e) => {
      fired = false; // v394: 押すたびに戻す（以前は 300ms で消える印で判定し、0.75 秒以上押してから離すと click が選択を外していた）
      if (mzSel.grid) return;
      sx = e.clientX; sy = e.clientY; clear();
      timer = setTimeout(() => { timer = 0; fired = true; mzSelStart(item.closest('.mz-grid')); mzSelToggle(item, rec); item.classList.add('mz-pressed'); setTimeout(() => item.classList.remove('mz-pressed'), 300); }, 450);
    });
    item.addEventListener('pointermove', (e) => { if (timer && (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8)) clear(); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) item.addEventListener(ev, clear);
    item.addEventListener('contextmenu', (e) => { e.preventDefault(); });
    // 長押しのあと指を離したときの click は選択の切り替えにしない（長押しで既に選んでいる）
    item.addEventListener('click', (e) => { if (fired) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  }
  function mzSelStart(grid) {
    if (!grid || mzSel.grid) return;
    mzSel.grid = grid; mzSel.items = new Map();
    grid.classList.add('mz-selecting');
    const bar = document.createElement('div');
    bar.className = 'mz-selbar';
    bar.innerHTML = `<span class="mz-seln">0枚を選択</span><button type="button" class="btn small mz-sel-move">移す</button><button type="button" class="btn small mz-sel-del">削除</button><button type="button" class="btn small mz-sel-cancel">キャンセル</button>`;
    bar.querySelector('.mz-sel-cancel').addEventListener('click', () => mzSelEnd());
    bar.querySelector('.mz-sel-move').addEventListener('click', () => {
      const recs = [...mzSel.items.values()];
      if (!recs.length) { App.toast('写真を選んでください'); return; }
      openPhotoMove(recs, 'shop', () => { mzSelEnd(); App.refreshCurrent(); });
    });
    bar.querySelector('.mz-sel-del').addEventListener('click', async () => {
      const recs = [...mzSel.items.values()];
      if (!recs.length) { App.toast('写真を選んでください'); return; }
      // v375〜 確認ダイアログの代わりに、一覧から外して「元に戻す」付きのトースト。数秒後に本当に消す
      for (const r of recs) Store.deferDelete('photo', r.id);
      mzSelEnd(); App.refreshCurrent();
      App.toastUndo(`${recs.length}枚を削除しました`, {
        undo: () => { for (const r of recs) Store.undoDelete('photo', r.id); App.refreshCurrent(); },
        commit: async () => { for (const r of recs) await Store.deletePhoto(r.id).catch(() => {}); },
      });
    });
    document.body.appendChild(bar);
    mzSel.bar = bar;
  }
  function mzSelToggle(item, rec) {
    if (!rec || !rec.id) return;
    if (mzSel.items.has(rec.id)) { mzSel.items.delete(rec.id); item.classList.remove('mz-sel'); }
    else { mzSel.items.set(rec.id, rec); item.classList.add('mz-sel'); }
    const n = mzSel.bar && mzSel.bar.querySelector('.mz-seln');
    if (n) n.textContent = `${mzSel.items.size}枚を選択`;
  }
  const isSelecting = () => !!(mzSel.grid && mzSel.grid.isConnected);
  function mzSelEnd() {
    if (mzSel.grid) { mzSel.grid.classList.remove('mz-selecting'); mzSel.grid.querySelectorAll('.mz-sel').forEach(x => x.classList.remove('mz-sel')); }
    if (mzSel.bar) mzSel.bar.remove();
    mzSel.grid = null; mzSel.items = new Map(); mzSel.bar = null;
  }
  // 写真が読み込まれたら縦横比（0.75〜1.5に収める）を決め、カードの高さに合わせて行数を取り直す。
  // rec（自分の写真のメタ）があり縦横比が未保存なら、ここで覚えて次回の並び替えに使う（v331〜）
  function mzWatch(item, img, rec) {
    if (img) img.addEventListener('load', () => {
      const r = img.naturalWidth ? img.naturalHeight / img.naturalWidth : 1;
      img.style.aspectRatio = `1 / ${Math.min(1.5, Math.max(0.75, r)).toFixed(3)}`;
      if (rec && rec.id && !rec.ar && img.naturalWidth) { rec.ar = r; Store.setPhotoAspect(rec.id, r).catch(() => {}); }
      mzFit(item);
    });
    if (mzRO && item.firstElementChild) mzRO.observe(item.firstElementChild);
  }
  // ---------- 見た目が整う並び（v331〜） ----------
  // 新着順を土台に、次の2つだけ手を入れる（写真が動くのは最大3つ分。「だいたい新しい順」の感覚は残る）:
  //   1. 同じ列に縦長／横長が続きそうなら、直近3枚の中から形の違う写真を先に置く（列の境目がジグザグになる）
  //   2. 最後の4枚は、列の底がいちばん揃う順にする
  // 縦横比（縦/横）は保存済みのメタ（ar）を使い、無いものは正方形とみなす（正方形はどちらとも組める）。
  // 描いたあとに並べ替えない（写真が動いて見えるため）。使うのは検索タブの写真モードとホーム。
  // プロフィールの写真（自分のアルバム）は新着順のまま。
  const MZ_LOOK = 3, MZ_TAIL = 4;
  const mzClampAr = (ar) => Math.min(1.5, Math.max(0.75, Number(ar) > 0 ? Number(ar) : 1));
  const mzShape = (ar) => ar > 1.1 ? 'tall' : ar < 0.9 ? 'wide' : 'square';
  // 今の画面幅での列数（CSS の .mz-grid と同じ: スマホは2列、広い画面は 170px+10px 刻み）
  function mzCols(box) {
    const w = (box && box.clientWidth) || window.innerWidth || 390;
    if ((window.innerWidth || 390) <= 560) return 2;
    return Math.max(1, Math.floor((w + 10) / 180));
  }
  // list を見た目が整う順に並べ替えた新しい配列を返す。arOf(item) は縦/横（0 や undefined は不明）。extra は写真以外の高さ（列幅比）
  function mzOrder(list, arOf, cols, extra) {
    if (!Array.isArray(list) || list.length < 3 || !(cols > 1)) return (list || []).slice();
    const add = extra || 0;
    const ars = list.map(it => mzClampAr(arOf(it)));
    const idx = list.map((_, i) => i);
    const out = [];
    const heights = new Array(cols).fill(0);   // 列ごとの高さ（列幅 = 1 として）
    const lastShape = new Array(cols).fill(''); // 列の一番下の写真の形
    const shortest = (hs) => hs.indexOf(Math.min(...hs)); // CSS grid の自動配置と同じく、いちばん短い列に入る
    const place = (i) => { const c = shortest(heights); heights[c] += ars[i] + add; lastShape[c] = mzShape(ars[i]); out.push(list[i]); };
    while (idx.length > MZ_TAIL) {
      const c = shortest(heights);
      let pick = 0;
      const s0 = mzShape(ars[idx[0]]);
      if (s0 !== 'square' && s0 === lastShape[c]) { // 1. 同じ形が続く → 直近3枚から形の違うものを先に
        for (let j = 1; j < Math.min(MZ_LOOK + 1, idx.length); j++) if (mzShape(ars[idx[j]]) !== s0) { pick = j; break; }
      }
      place(idx.splice(pick, 1)[0]);
    }
    // 2. 残りは列の底がいちばん揃う順（同点なら元の順に近いほう）
    let best = null, bestKey = Infinity;
    const perm = (rest, acc) => {
      if (!rest.length) {
        const hs = heights.slice();
        for (const i of acc) { const c = shortest(hs); hs[c] += ars[i] + add; }
        const spread = Math.max(...hs) - Math.min(...hs);
        const move = acc.reduce((a, i, pos) => a + Math.abs(idx.indexOf(i) - pos), 0);
        const key = spread * 100 + move;
        if (key < bestKey) { bestKey = key; best = acc.slice(); }
        return;
      }
      for (let k = 0; k < rest.length; k++) perm(rest.filter((_, m) => m !== k), acc.concat(rest[k]));
    };
    perm(idx, []);
    for (const i of best || idx) place(i);
    return out;
  }
  // 発見アイテム（自分の写真／フォロー中の人の投稿）の縦横比
  const mzArOfItem = (it) => it.kind === 'mine' ? Number(it.ph && it.ph.ar) || 0 : Number(it.p && it.p.ar) || 0;

  // 写真の下に出す「ジャンル ・ 都道府県」
  const mzSub = (genre, pref) => [genre, normPref(pref) || pref].filter(Boolean).join(' ・ ');
  // 自分の写真／フォロー中の人の投稿 → カードの文字
  function mzLabelFor(it, vById) {
    if (it.kind === 'mine') {
      const shop = Store.getShop(it.ph.shopId) || {};
      const v = (vById && vById.get(it.ph.visitId)) || {};
      const genre = (v.dishGenres && v.dishGenres[0]) || shopLabelGenre(shop) || '';
      return { name: shop.name || '', sub: mzSub(genre, shop.pref) };
    }
    const p = it.p || {};
    return { name: p.shopName || '', sub: mzSub(String(p.genre || p.shopGenre || '').split('・')[0], p.pref) };
  }

  async function renderExploreGrid(genre) {
    const box = $('#explore-grid');
    const seq = ++exploreSeq;
    box.innerHTML = SKEL_GRID;
    const items = exploreItems || await loadExploreItems();
    if (seq !== exploreSeq) return;
    const keys = String(genre || '').split(GKEY_SEP).filter(Boolean);
    const list = keys.length ? items.filter(it => it.genres.some(g => keys.includes(g))) : items;
    if (!list.length) {
      box.innerHTML = emptyBox(EMPTY_IC_PHOTO, 'このカテゴリーの写真はまだありません');
      return;
    }
    box.innerHTML = '';
    const ordered = mzOrder(list, mzArOfItem, mzCols(box)); // 見た目が整う順（v331〜）。詳細の左右送りもこの順
    // タップした写真から始めて、下スクロールで並び順に次の投稿が出るようリストごと渡す
    const posts = ordered.map(it => it.kind === 'net' ? it.p : buildOwnPost(it.ph));
    const vById = new Map(Store.visits().map(v => [v.id, v]));
    const grid = document.createElement('div');
    grid.className = 'mz-grid';
    appendChunked(grid, ordered.length, (i) => {
      const it = ordered[i];
      const cell = mzItem(Object.assign(mzLabelFor(it, vById), { onClick: () => showPostDetail(posts[i], { list: posts, index: i }), rec: it.kind === 'mine' ? it.ph : null }));
      if (it.kind === 'mine') setThumb(cell.querySelector('img'), it.ph);
      else cell.querySelector('img').src = it.p.photoUrl;
      return cell;
    });
    box.appendChild(grid);
  }

  function renderList() {
    mzSelEnd(); // 描き直すときは選択モードを解く（v367〜）
    if (exploreMode) {
      // 同期完了などの再描画(App.refreshCurrent)で呼ばれても、開いている画面
      //（写真グリッド・ジャンル一覧）からカテゴリー一覧へ勝手に戻らないよう、
      // 今の画面をそのまま新しいデータで描き直す
      exploreItems = null; // 追加された写真を拾い直す
      if (exploreGenre) renderExploreGrid(exploreGenre.genre);
      else if (exploreSub) openExploreSub(exploreSub);
      else showExploreCats();
      return;
    }
    hideExplore();
    refreshPrefOptions();
    updateFilterBadge(); // 「詳細」に付いている条件の数（v367〜）
    if (listResultMode === 'photo') { listSeq++; exploreItems = null; renderSearchPhotos(); return; } // listSeq: 走っているお店の描画を無効に（v392） // 写真の付け替え・削除・同期を拾い直す（v366〜）
    const box = $('#shop-list');
    searchPhotoSeq++; // v392: 走っている写真の描画を無効に（写真→お店と続けて押すと、お店の下に写真の格子が出ていた）
    listSeq++; // v390〜 空の状態で終わるときも番号を進め、直前の非同期の描画（renderListSections）が上から描かないように
    const shops = sortShops(filteredShops());

    if (!Store.shops().length) {
      box.innerHTML = emptyBox(EMPTY_IC_FORK,
        'まだ記録がありません<br>「＋」から料理の写真を登録してみましょう',
        '<button class="btn primary" id="seed-btn">サンプルデータで試す</button>');
      $('#seed-btn').addEventListener('click', () => App.seedSample());
      return;
    }
    if (!shops.length) {
      // v391〜 条件を外すボタンと、キーワードがあれば「行きたい店に入れる」（未登録の店を探したとき＝行きたい店の行のタップなど）
      const kw = $('#flt-keyword').value.trim();
      box.innerHTML = emptyBox(EMPTY_IC_FORK, '条件に合う店がありません',
        `<div class="empty-acts"><button type="button" class="btn small" id="empty-clear">条件を外す</button>${kw ? `<button type="button" class="btn small primary" id="empty-wish">「${esc(kw)}」を行きたい店に入れる</button>` : ''}</div>`);
      $('#empty-clear').addEventListener('click', () => { $('#flt-keyword').value = ''; $('#flt-clear').click(); }); // ジャンル・★・都道府県・駅も外して描き直す
      if (kw) $('#empty-wish').addEventListener('click', () => openWishAdd(kw));
      return;
    }

    const groupFn = groupKeyFns($('#flt-group').value);
    box.innerHTML = '';
    // v380〜 キーワードが登録済みの駅名なら、その駅の店を地図で見る行（発見の「駅から」→ 検索 → 地図）
    const st = stationOfKeyword($('#flt-keyword').value);
    let head = null;
    if (st) {
      head = document.createElement('button');
      head.type = 'button'; head.className = 'list-station-map';
      head.innerHTML = `<span class="ri">${IC_MAP}<span>${esc(st)}の店を地図で見る</span></span><span class="arrow">›</span>`;
      head.addEventListener('click', () => showStationOnMap(st));
    }
    const chips = activeFilterChips(shops.length, '件');
    // v385〜 一覧の上の行: 左に 件数（条件があればそのチップ）、右に並び替えの今の値「★が高い順 ⌄」（タップでその場で切り替え）
    const row = document.createElement('div');
    row.className = 'list-head';
    if (chips) row.appendChild(chips);
    else { const n = document.createElement('span'); n.className = 'flt-active-n'; n.textContent = `${shops.length}件`; row.appendChild(n); }
    row.appendChild(sortHeadButton());
    const wrap = document.createElement('div'); if (head) wrap.appendChild(head); wrap.appendChild(row); head = wrap;
    renderListSections(box, shops, groupFn, head);
  }
  // 並び替えの今の値のボタン（v385〜）。タップでアクションシート（今の値に ✓）。
  // 引数なし＝お店（#flt-sort に書いて描き直す）。v387〜 options([[値, 表示]...], current, onPick) で写真モードにも使う
  function sortHeadButton(options, current, onPick) {
    const sel = $('#flt-sort');
    const opts = options || [...sel.options].map(op => [op.value, op.textContent]);
    const cur = options ? current : sel.value;
    const pick = options ? onPick : (k) => { if (sel.value !== k) { sel.value = k; renderList(); } };
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'list-sort';
    b.innerHTML = `<span>${esc((opts.find(([k]) => k === cur) || opts[0] || ['', ''])[1])}</span><span class="chev">⌄</span>`;
    b.addEventListener('click', () => openActionSheet(opts.map(([k, label]) => ({ label: (k === cur ? '✓ ' : '') + label, onClick: () => { if (k !== cur) pick(k); } }))));
    return b;
  }
  // キーワードと一致する駅名（登録済みの店の最寄駅。空白・全角半角・大文字小文字と末尾の「駅」の有無は無視）
  function stationOfKeyword(kw) {
    const k = stationKey(kw);
    if (!k) return '';
    const s = Store.shops().find(x => x.station && stationKey(x.station) === k);
    return s ? s.station : '';
  }
  // その駅の店（位置のあるもの）に地図を合わせる（v380〜）。地図はその店の範囲に寄せる
  function showStationOnMap(st) {
    const shops = Store.shops().filter(s => sameStation(s.station, st) && s.lat != null && s.lon != null);
    if (!shops.length) { App.toast('位置のある店がありません'); return; }
    pendingMapFocus = { bounds: shops.map(s => [s.lon, s.lat]) };
    App.switchTab('map');
    if (map && mapLoaded) applyPendingFocus();
  }

  // 検索の「お店」一覧（v357〜）: お店の記録・投稿詳細と同じ .sfs の並び（写真 → 操作行 → 店名 → 場所 → あなた向け）。
  // 写真はサムネだけ（lite）。まとめ（都道府県・ジャンル…）があれば見出しで区切る
  let listSeq = 0;
  async function renderListSections(box, shops, groupFn, head) { // head: 一覧の上に置く部品（v380〜 駅の店を地図で見る）
    const seq = ++listSeq;
    const all = await Store.allPhotos().catch(() => []);
    if (seq !== listSeq || !box.isConnected) return;
    const vById = new Map(Store.visits().map(v => [v.id, v]));
    const t = (p) => { const v = vById.get(p.visitId); return (v && v.datetime) ? new Date(v.datetime).getTime() : (p.createdAt || 0); };
    const byShop = new Map();
    for (const p of all) { if (!byShop.has(p.shopId)) byShop.set(p.shopId, []); byShop.get(p.shopId).push(p); }
    const section = (sh) => {
      const photos = (byShop.get(sh.id) || []).slice().sort((a, b) => t(b) - t(a) || (b.createdAt || 0) - (a.createdAt || 0));
      return buildShopFeedSection({ shopId: sh.id, photos }, { lite: true });
    };
    // 見出しと店を1列に並べ、画面に近い先頭 12 件だけ先に描く。残りはスクロールで近づいたら足す（v358〜。150 店を一度に描くと 0.6 秒かかった）
    const items = [];
    if (!groupFn) {
      shops.forEach(sh => items.push({ shop: sh }));
    } else {
      const groups = new Map();
      for (const sh of shops) {
        for (const key of groupFn(sh)) {
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(sh);
        }
      }
      [...groups.entries()].sort((a, b) => b[1].length - a[1].length).forEach(([key, list]) => {
        items.push({ header: `${esc(key)} <span class="count">${list.length}件</span>` });
        list.forEach(sh => items.push({ shop: sh }));
      });
    }
    const wrap = document.createElement('div');
    wrap.className = 'pf-shopfeed list-feed';
    const sentinel = document.createElement('div');
    wrap.appendChild(sentinel);
    let pos = 0;
    const CHUNK = 12;
    const appendChunk = () => {
      const frag = document.createDocumentFragment();
      for (let n = 0; n < CHUNK && pos < items.length; n++, pos++) {
        const it = items[pos];
        if (it.header) { const h = document.createElement('div'); h.className = 'group-header'; h.innerHTML = it.header; frag.appendChild(h); }
        else frag.appendChild(section(it.shop));
      }
      wrap.insertBefore(frag, sentinel);
    };
    appendChunk();
    box.innerHTML = '';
    if (head) box.appendChild(head);
    box.appendChild(wrap);
    if (pos < items.length) {
      const io = new IntersectionObserver((es) => {
        if (!es.some(en => en.isIntersecting)) return;
        if (seq !== listSeq || !wrap.isConnected) { io.disconnect(); return; }
        appendChunk();
        io.unobserve(sentinel); io.observe(sentinel);
        if (pos >= items.length) io.disconnect();
      }, { rootMargin: '1200px 0px' });
      io.observe(sentinel);
    }
  }

  // 検索結果を写真グリッドで表示（「お店/写真」切り替えで写真を選んだとき）。
  // キーワード・ジャンル・星・お気に入り・都道府県の絞り込みを写真1枚ごとに適用する
  let photoStation = ''; // 写真モードの「駅から」の絞り込み（v383〜。探すを開き直す・条件を外すで消える）
  let photoSort = 'new'; // 写真モードの並び替え（v387〜。new 新しい順／rating ★が高い順／old 古い順。探すを開き直すと new）
  const PHOTO_SORTS = [['new', '新しい順'], ['rating', '★が高い順'], ['old', '古い順']];
  async function renderSearchPhotos() {
    mzSelEnd(); // v396: 駅のチップ・並び替えで描き直したときも
    const seq = ++searchPhotoSeq;
    const box = $('#shop-list');
    box.innerHTML = `<div class="explore-grid">${SKEL_GRID}</div>`;
    const kw = searchNorm($('#flt-keyword').value);
    const st = photoStation;
    const dg = $('#flt-dish-genre').value;
    const minR = +($('#flt-rating').value || 0);
    const pref = $('#flt-pref').value;
    const items = exploreItems || await loadExploreItems();
    if (seq !== searchPhotoSeq) return; // 入力が続いた場合は新しい方の描画に任せる
    const vById = new Map(Store.visits().map(v => [v.id, v]));
    const list = items.filter(it => {
      if (dg && !it.genres.includes(dg)) return false;
      if (it.kind === 'mine') {
        const shop = Store.getShop(it.ph.shopId) || {};
        const v = vById.get(it.ph.visitId) || {};
        if (st && !sameStation(shop.station, st)) return false;
        if (pref && prefKey(shop.pref) !== pref) return false;
        if (minR && (v.rating || 0) < minR) return false;
        if (kw) {
          const hay = searchHay([shop.name, shop.station, shop.station ? stationKey(shop.station) + '駅' : '', shop.pref, shop.city, shop.address,
            v.comment, ...it.genres]);
          if (!hay.includes(kw)) return false;
        }
        return true;
      }
      // フォロー中の人の投稿
      const p = it.p;
      if (st && !sameStation(p.station, st)) return false;
      if (pref && prefKey(p.pref) !== pref) return false;
      if (minR && (p.rating || 0) < minR) return false;
      if (kw) {
        const hay = searchHay([p.shopName, p.station, p.pref, p.city, p.comment, p.username,
          p.displayName, ...it.genres]);
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
    // v393: 駅のチップ行を部品に（0件でも出して、駅の絞り込みを外せるようにする）
    const makeStationRow = () => {
      const stTop = topStations(8);
      if (!stTop.length) return null;
      const row = document.createElement('div');
      row.className = 'ex-station-row ph-stations';
      row.innerHTML = stTop.map(([name, n]) => `<button type="button" class="chip ex-station${sameStation(name, st) ? ' on' : ''}" data-st="${esc(name)}">${esc(name)}<span>${n}</span></button>`).join('');
      row.querySelectorAll('.ex-station').forEach(b => b.addEventListener('click', () => { photoStation = sameStation(photoStation, b.dataset.st) ? '' : b.dataset.st; renderSearchPhotos(); }));
      return row;
    };
    if (!list.length) {
      box.innerHTML = '';
      const row0 = makeStationRow(); if (row0) box.appendChild(row0);
      const chips0 = activeFilterChips(0, '枚');
      if (chips0) { const t = document.createElement('div'); t.className = 'mz-tools'; t.appendChild(chips0); box.appendChild(t); }
      box.insertAdjacentHTML('beforeend', emptyBox(EMPTY_IC_PHOTO, '条件に一致する写真がありません'));
      return;
    }
    const grid = document.createElement('div');
    grid.className = 'mz-grid';
    // v387〜 並び替え（既定は新しい順＝loadExploreItems の順）。★は自分の写真はその記録、フォロー中の投稿は投稿の★
    const ratingOf = (it) => it.kind === 'mine' ? ((vById.get(it.ph.visitId) || {}).rating || 0) : (Number(it.p.rating) || 0);
    if (photoSort === 'old') list.reverse();
    else if (photoSort === 'rating') list.sort((a, b) => ratingOf(b) - ratingOf(a) || b.time - a.time);
    const ordered = mzOrder(list, mzArOfItem, mzCols(box)); // 見た目が整う順（v331〜）
    // タップした写真から始めて、下スクロールで並び順に次の投稿が出るようリストごと渡す
    const posts = ordered.map(it => it.kind === 'net' ? it.p : buildOwnPost(it.ph));
    appendChunked(grid, ordered.length, (i) => {
      const it = ordered[i];
      const cell = mzItem(Object.assign(mzLabelFor(it, vById), { onClick: () => showPostDetail(posts[i], { list: posts, index: i }), rec: it.kind === 'mine' ? it.ph : null }));
      if (it.kind === 'mine') setThumb(cell.querySelector('img'), it.ph);
      else cell.querySelector('img').src = it.p.photoUrl;
      return cell;
    });
    box.innerHTML = '';
    // v383〜 「駅から」のチップ（記録の多い駅 8 つ。タップでその駅の写真だけ、もう一度で解除）
    const stRow = makeStationRow();
    if (stRow) box.appendChild(stRow);
    const chips = activeFilterChips(list.length, '枚'); // v381〜 写真モードにも付いている条件（× で外す）
    { // v372〜 自分の写真があれば「選択」（長押しの代わりの見えるボタン）。v387〜 並び替えの今の値も
      const tools = document.createElement('div');
      tools.className = 'mz-tools';
      if (chips) tools.appendChild(chips);
      else { const n = document.createElement('span'); n.className = 'flt-active-n'; n.textContent = `${list.length}枚`; tools.appendChild(n); }
      tools.appendChild(sortHeadButton(PHOTO_SORTS, photoSort, (k) => { photoSort = k; renderSearchPhotos(); }));
      if (list.some(it => it.kind === 'mine')) {
        const sel = document.createElement('button'); sel.type = 'button'; sel.className = 'btn small mz-selbtn'; sel.textContent = '選択';
        sel.addEventListener('click', () => mzSelStart(grid));
        tools.appendChild(sel);
      }
      box.appendChild(tools);
    }
    box.appendChild(grid);
  }

  // 店舗一覧の1行（検索タブ・プロフィールの検索サブタブ共通）。
  // デザインカンプ準拠のカード型: 左＝代表写真、右＝店名・ジャンル・駅・★平均＋大きな数字・訪問回数
  // 検索の店カード shopCard() / openShopPostFeed() / loadThumbs() は v357 で廃止（一覧は renderListSections の .sfs）

  // ========== 写真ギャラリー ==========
  // 写真だけの全画面（v384〜 店の詳細の写真の帯から）: 左右送り（スナップ）・ピンチと2回タップで拡大・下に日付と★・「記録を見る」
  // items: [{ph, rating, date}]。opts.onRecord(i) があれば「記録を見る」を出す
  const pvNavOff = () => { try { return !!localStorage.getItem('gourmet.pvNavOff'); } catch { return false; } };
  function openPhotoViewer(items, index, opts) {
    if (!items || !items.length) return;
    const o = opts || {};
    const ov = document.createElement('div');
    ov.className = 'modal pv-modal';
    ov.innerHTML = `<button type="button" class="pv-close" aria-label="閉じる">${IC_X}</button>
      <div class="pv-count"></div>
      <div class="pv-track">${items.map(() => '<div class="pv-slide"><img class="pv-img" alt="" decoding="async"></div>').join('')}</div>
      ${items.length > 1 && !pvNavOff() ? `<button type="button" class="pv-nav pv-prev" aria-label="前の写真">‹</button><button type="button" class="pv-nav pv-next" aria-label="次の写真">›</button>` : ''}
      <div class="pv-foot"><span class="pv-cap"></span><span class="pv-btns">${o.shop ? `<button type="button" class="btn small pv-share">${IC_SHARE_S} 共有</button>` : ''}${o.onRecord ? '<button type="button" class="btn small pv-rec">記録を見る</button>' : ''}${items.some(it => it.ph) ? `<button type="button" class="btn small icon-only pv-more" aria-label="メニュー">${IC_MORE}</button>` : ''}</span></div>`;
    const track = ov.querySelector('.pv-track');
    const slides = [...track.children];
    const loaded = new Set();
    let cur = Math.max(0, Math.min(items.length - 1, index || 0));
    const load = (i) => { if (i < 0 || i >= items.length || loaded.has(i)) return; loaded.add(i); const im = slides[i].querySelector('img'); if (items[i].ph) setFullPhoto(im, items[i].ph); else im.src = items[i].url || ''; }; // v385〜 他人の投稿は url
    // v403: 今の写真から 3 枚より離れた写真は本体を手放してサムネに戻す（何十枚も送ると大きい画像を持ち続けていた）。戻れば読み直す
    const unload = (i) => { const it = items[i]; if (!it.ph) return; const im = slides[i].querySelector('img'); im._fullReq = ''; im._fullId = ''; loaded.delete(i); setThumb(im, it.ph); };
    const update = () => {
      for (let i = cur - 1; i <= cur + 1; i++) load(i);
      for (const i of [...loaded]) if (Math.abs(i - cur) > 3) unload(i);
      ov.querySelector('.pv-count').textContent = items.length > 1 ? `${cur + 1} / ${items.length}` : '';
      const it = items[cur];
      ov.querySelector('.pv-cap').textContent = [it.date, it.rating ? `★${fmtR(it.rating)}` : ''].filter(Boolean).join(' ・ ');
      const prev = ov.querySelector('.pv-prev'), next = ov.querySelector('.pv-next');
      if (prev) { prev.classList.toggle('hidden', cur <= 0); next.classList.toggle('hidden', cur >= items.length - 1); }
      const more = ov.querySelector('.pv-more'); if (more) more.classList.toggle('hidden', !(it.ph && Store.getShop(it.ph.shopId))); // 端末内の写真のときだけ
    };
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
    // v387〜 左右の ‹ › と ← → キーで送る（iPad・PC 用。スワイプは従来どおり）。v389〜 設定→表示「全画面の ‹ ›」で出さないこともできる（`gourmet.pvNavOff`）
    const go = (d) => { const i = cur + d; if (i < 0 || i >= items.length) return; track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' }); };
    const onKey = (e) => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); };
    ov.querySelectorAll('.pv-nav').forEach(b => b.addEventListener('click', () => go(b.classList.contains('pv-prev') ? -1 : 1)));
    // v387〜 「…」: いま見ている写真（端末内のもの）の 別の記録へ／別の店へ／削除（投稿詳細の「…」と同じ動作）。終わったら閉じて呼び元を描き直す
    const more = ov.querySelector('.pv-more');
    if (more) more.addEventListener('click', () => {
      const ph = items[cur].ph;
      if (!ph || !Store.getShop(ph.shopId)) return;
      const done = () => { close(); if (o.onChange) o.onChange(); else App.refreshCurrent(); };
      const acts = [];
      if (Store.visitsOf(ph.shopId).length > 1) acts.push({ label: 'この写真を別の記録へ', onClick: () => openPhotoMove(ph, 'visit', done) });
      acts.push({ label: 'この写真を別の店へ', onClick: () => openPhotoMove(ph, 'shop', done) });
      acts.push({ label: 'この写真を削除', danger: true, onClick: () => {
        Store.deferDelete('photo', ph.id); // v375〜 元に戻せる（数秒後に本当に消す）
        done();
        App.toastUndo('写真を削除しました', { undo: () => { Store.undoDelete('photo', ph.id); if (o.onChange) o.onChange(); else App.refreshCurrent(); }, commit: () => Store.deletePhoto(ph.id) });
      } });
      openActionSheet(acts);
    });
    ov.querySelector('.pv-close').addEventListener('click', close);
    if (o.onRecord) ov.querySelector('.pv-rec').addEventListener('click', () => { const i = cur; close(); o.onRecord(i); });
    // v386〜 共有: いま見ている写真（正方形は次の1枚も）で画像カード。投稿詳細の共有と同じシート
    if (o.shop) ov.querySelector('.pv-share').addEventListener('click', () => {
      const sh = o.shop;
      const urlOf = (it) => it ? (it.ph ? fullPhotoUrl(it.ph) : Promise.resolve(it.url || '')) : Promise.resolve('');
      shareCardSheet(async () => {
        const urls = (await Promise.all([items[cur], items[cur + 1]].map(urlOf))).filter(Boolean);
        return { photoUrl: urls[0] || '', photoUrls: urls, shopName: sh.name || '', rating: items[cur].rating || 0, station: sh.station, pref: sh.pref, city: sh.city, date: items[cur].date || '' };
      }, `${sh.name || ''}${sh.station ? ` / ${sh.station}` : ''} - BITEMAP`, sh.name || '');
    });
    track.addEventListener('scroll', () => { const i = Math.round(track.scrollLeft / track.clientWidth); if (i !== cur && i >= 0 && i < items.length) { resetZoom(); cur = i; update(); } }, { passive: true });
    // 拡大: 2本指のピンチ（pointer）と2回タップ。拡大中は1本指で動かす。等倍に戻すと左右送りに戻る
    let scale = 1, tx = 0, ty = 0; const pts = new Map(); let pinch = null, lastTap = 0, drag = null;
    const img = () => slides[cur].querySelector('img');
    const apply = () => { img().style.transform = scale > 1 ? `translate(${tx}px, ${ty}px) scale(${scale})` : ''; track.classList.toggle('zoomed', scale > 1); };
    const resetZoom = () => { if (scale !== 1) { scale = 1; tx = 0; ty = 0; apply(); } };
    track.addEventListener('pointerdown', (e) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: scale }; drag = null; }
      else if (pts.size === 1 && scale > 1) drag = { x: e.clientX - tx, y: e.clientY - ty };
    });
    track.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; scale = Math.max(1, Math.min(4, pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d)); if (scale === 1) { tx = 0; ty = 0; } apply(); }
      else if (drag && scale > 1) { tx = e.clientX - drag.x; ty = e.clientY - drag.y; apply(); }
    });
    const end = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) drag = null; };
    track.addEventListener('pointerup', end); track.addEventListener('pointercancel', end);
    track.addEventListener('click', (e) => { const now = Date.now(); if (now - lastTap < 300) { if (scale > 1) resetZoom(); else { scale = 2; tx = 0; ty = 0; apply(); } lastTap = 0; } else lastTap = now; });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(ov);
    update();
    if (cur) track.scrollLeft = cur * track.clientWidth;
  }

  // ========== プロフィール（インスタ風・将来の共有機能の土台） ==========
  function initProfile() {
    setupPullToRefresh(); // 検索・プロフィールでも引っ張って更新できるよう起動時に用意（v363〜）
    // カウントのタップ: 画面移動（店舗）／フォロー・フォロワーは一覧を表示
    document.querySelectorAll('.pstat').forEach(b =>
      b.addEventListener('click', () => {
        if (b.dataset.ptab) { showProfileTab(b.dataset.ptab); return; } // v373〜 「写真」の数 → 写真の小タブ
        if (b.dataset.goto) { App.switchTab(b.dataset.goto); return; }
        const me = (typeof Cloud !== 'undefined') ? Cloud.getUser() : null;
        if (!me) { App.toast('ログインするとフォロー機能が使えます'); return; }
        openFollowList(me.uid, b.dataset.social, Store.getProfile().name);
      }));

    // ユーザーを探す
    $('#pf-search').addEventListener('click', () => {
      const me = (typeof Cloud !== 'undefined') ? Cloud.getUser() : null;
      if (!me) { App.toast('ログインするとユーザーを探せます'); return; }
      openUserSearch();
    });

    // ヘッダーのお知らせ（フォロー通知）
    $('#notif-btn').addEventListener('click', () => openNotifications());

    // プロフィール写真の変更（端末から選択 → 小さく圧縮して保存）
    $('#pf-avatar-btn').addEventListener('click', () => $('#pf-avatar-input').click());
    $('#pf-avatar-input').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const blob = await Api.compressImage(file, 256, 0.85); // アイコン用に小さく
        const dataUrl = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(r.result); r.onerror = () => rej(r.error);
          r.readAsDataURL(blob);
        });
        Store.setProfile({ avatar: dataUrl });
        renderProfile();
        App.toast('プロフィール写真を変更しました');
      } catch { App.toast('写真の設定に失敗しました'); }
      e.target.value = '';
    });

    // クラウド同期（Googleログイン）
    if (typeof Cloud !== 'undefined' && Cloud.isSupported()) {
      // 設定は行リスト型なので、文字は行内の .set-label を書き換える
      const loginLabel = () => $('#pf-login').querySelector('.set-label') || $('#pf-login');
      $('#pf-login').addEventListener('click', async () => {
        loginLabel().textContent = 'ログイン中…';
        try { await Cloud.login(); }
        catch (e) {
          App.toast('ログインに失敗しました: ' + (e && e.message || e));
        }
        // v423: ポップアップを閉じたとき（Cloud.login は投げずに戻る）も「ログイン中…」のままにしない
        if (!Cloud.getUser()) loginLabel().textContent = 'Googleでログインして同期';
      });
      $('#pf-logout').addEventListener('click', () => Cloud.logout());
      // 写真の強制再同期（Storageルール修正後の穴埋め・別端末への取り込み）
      $('#pf-resync').addEventListener('click', async () => {
        const btn = $('#pf-resync');
        const lab = btn.querySelector('.set-label') || btn;
        btn.disabled = true; lab.textContent = '再同期中…';
        try {
          const r = await Cloud.resyncPhotos(({ phase, i, total }) => {
            const label = phase === 'upload' ? '↑' : '↓';
            lab.textContent = `${label}${i}/${total}…`;
          });
          const detail = r.fail ? `／失敗${r.fail}${r.error ? '（' + r.error + '）' : ''}` : '';
          App.toast(`写真同期: ↑${r.up} ↓${r.down} ${detail}`);
          // Storageルールで拒否されている場合は、アプリ側では直せないため対処法を案内する
          if (r.error && String(r.error).includes('unauthorized')) {
            setTimeout(() => App.toast(
              'Firebase側で写真の保存が拒否されています。Firebaseコンソール → Storage → ルール を「本人のみ読み書き可」に修正してください（READMEに設定例あり）', 9000), 400);
          }
        } catch (e) { App.toast('' + (e && e.message || e)); }
        btn.disabled = false; lab.textContent = '写真を再同期';
      });
      // 同期状態の表示更新
      const SYNC_MSG = { loading: 'ログイン中…', syncing: '同期中…', synced: '同期済み', error: '同期エラー' };
      Cloud.onStatus((state, u, detail) => {
        const inNow = !!u;
        $('#pf-login').classList.toggle('hidden', inNow);
        $('#pf-account-in').classList.toggle('hidden', !inNow);
        if (inNow) {
          let msg = SYNC_MSG[state] || '';
          if (state === 'error' && detail) {
            const code = detail.code || detail.message || String(detail);
            // 原因の切り分け用にエラーコードを表示。権限エラーはルール未設定の案内を出す
            msg += /permission|denied/i.test(code)
              ? '（アクセス権の設定が必要です: Firebaseのルール設定を確認）'
              : `（${String(code).slice(0, 60)}）`;
          }
          $('#pf-sync').textContent = msg;
        }
        if (state === 'synced') { refreshNotifBadge(); } // v392: ここで renderProfile() しない（synced は5分おき・変更のたびに来て、マイページのスクロールが先頭へ戻っていた。データが届いたときは App.refreshCurrent() が呼ばれている） // 復元されたデータ・通知を反映
        if (state === 'signedout') { const bd = $('#notif-badge'); if (bd) bd.classList.add('hidden'); }
      });
    } else {
      const l0 = $('#pf-login').querySelector('.set-label') || $('#pf-login');
      l0.textContent = 'この端末では同期を利用できません';
      $('#pf-login').disabled = true;
    }

    $('#pf-share').addEventListener('click', () => openShareProfile());
    // 自分のアルバムの絞り込み（打つたびに少し待ってから描き直す）
    let pfQTimer = null;
    $('#pf-photo-q').addEventListener('input', () => {
      clearTimeout(pfQTimer);
      pfQTimer = setTimeout(() => renderProfilePhotos(), 180);
    });
    const cardBtn = $('#stat-share-card');
    if (cardBtn) cardBtn.addEventListener('click', () => shareRecordCard());
    // 設定内の行: プロフィール行→マイページへ、共有→共有シート
    const hideSettings = () => { const m = $('#settings-modal'); if (m) m.classList.add('hidden'); };
    const setProf = $('#set-profile');
    if (setProf) setProf.addEventListener('click', () => { hideSettings(); App.switchTab('profile'); });
    const setShare = $('#set-share');
    if (setShare) setShare.addEventListener('click', () => { hideSettings(); openShareProfile(); });
    $('#pf-edit').addEventListener('click', () => {
      const p = Store.getProfile();
      $('#pf-name-input').value = p.name;
      $('#pf-bio-input').value = p.bio;
      $('#pf-edit-form').classList.toggle('hidden');
    });
    $('#pf-save').addEventListener('click', () => {
      Store.setProfile({
        name: $('#pf-name-input').value.trim() || 'BITEMAP',
        bio: $('#pf-bio-input').value.trim(),
      });
      $('#pf-edit-form').classList.add('hidden');
      renderProfile();
      App.toast('プロフィールを保存しました');
    });
    // 一覧の詳細検索から地図を開けるように
    $('#list-open-map').addEventListener('click', () => App.switchTab('map'));

    // プロフィール内の 写真 / 統計 タブ切り替え（ヘッダーは常に表示）
    document.querySelectorAll('#profile-subtabs .psub').forEach(b =>
      b.addEventListener('click', () => showProfileTab(b.dataset.ptab)));
  }

  let pfTab = 'photos'; // いま開いている小タブ（写真／統計）。同期の描き直しで勝手に写真へ戻さない（v367〜）
  let pfStation = ''; // マイページの写真の「駅から」（v388〜。タブで開き直すと消える）
  function enterProfileTab() { pfTab = 'photos'; pfStation = ''; renderProfile(); }
  function showProfileTab(name) {
    pfTab = name;
    document.querySelectorAll('#profile-subtabs .psub').forEach(b => b.classList.toggle('active', b.dataset.ptab === name));
    $('#ptab-photos').classList.toggle('hidden', name !== 'photos');
    $('#ptab-stats').classList.toggle('hidden', name !== 'stats');
    $('#ptab-wishes').classList.toggle('hidden', name !== 'wishes');
    // v315〜 マイページは「写真（自分のアルバム）」と「統計」、v374〜「行きたい」。条件で探すのは探す
    if (name === 'stats') {
      // グラフは表示中のcanvasでないと大きさが0になるため、表示時に描画する
      renderStats();
    } else if (name === 'wishes') {
      renderWishlist($('#ptab-wishes'));
    } else {
      renderProfilePhotos();
    }
  }

  // プロフィールの写真グリッド（全写真・撮影日の新しい順・タップで拡大）
  let pfPhotoSeq = 0;
  async function renderProfilePhotos() {
    const box = $('#pf-photo-grid');
    const seq = ++pfPhotoSeq;
    // v423: 描き直し（同期の refreshCurrent など）では骨組みに戻さず、描いていた枚数まで一度に描く（スクロールが先頭へ戻っていた）
    const prevN = box.classList.contains('pf-mz') ? box.querySelectorAll(':scope > :not(.mz-more)').length : 0;
    if (!prevN) { box.className = 'photo-grid'; box.innerHTML = SKEL_GRID; } // 骨組み・空表示はグリッド、カード一覧のときだけ切り替える
    let photos;
    try { photos = await Store.allPhotos(); } catch { photos = []; }
    if (seq !== pfPhotoSeq) return; // 後から始めた描き直しに任せる
    // 撮影日（訪問日）の新しい順。日付が無ければ登録順で補完
    const vById = new Map(Store.visits().map(v => [v.id, v]));
    const shotTime = (p) => {
      const v = vById.get(p.visitId);
      const t = v && v.datetime ? new Date(v.datetime).getTime() : 0;
      return t || p.createdAt || 0;
    };
    if (!photos.length) {
      // v393: 写真が0枚になったら駅のチップと件数を残さない
      pfStation = '';
      const stRow0 = $('#pf-stations'); if (stRow0) { stRow0.innerHTML = ''; stRow0.classList.add('hidden'); }
      const nEl0 = $('#pf-photo-n'); if (nEl0) nEl0.textContent = '';
      box.innerHTML = emptyBox(EMPTY_IC_PHOTO, 'まだ写真がありません<br>最初の一皿を記録してみましょう',
        '<button class="btn primary empty-add">写真を登録する</button>');
      box.querySelector('.empty-add').addEventListener('click', () => Register.openCamera());
      return;
    }
    // 同じ店舗の写真（複数訪問・複数枚）を1つのグループにまとめる
    const byShop = new Map();
    for (const ph of photos) {
      const g = byShop.get(ph.shopId) || { shopId: ph.shopId, photos: [] };
      g.photos.push(ph);
      byShop.set(ph.shopId, g);
    }
    // グループ内は新しい写真順。グループ自体も最新写真の新しい順
    const groups = [...byShop.values()].map(g => {
      g.photos.sort((a, b) => shotTime(b) - shotTime(a) || b.createdAt - a.createdAt);
      g.time = shotTime(g.photos[0]);
      return g;
    }).sort((a, b) => b.time - a.time);
    // 最初の画面はお店ごとの写真カード一覧: 写真に★平均バッジ（左上）と
    // ×訪問回数（右下）、下に店名・駅・ジャンル＋カテゴリ色の点。
    // カードをタップすると、その店舗から始まる連続スクロールのフィード画面が開く
    // 上の検索欄で絞り込む（店名・ジャンル・料理・地名・駅・コメント）。v315〜
    const q = String(($('#pf-photo-q') || {}).value || '').trim().toLowerCase();
    // v388〜 絞り込み欄の下に「駅から」のチップ（記録の多い駅 8 つ。探すの写真モードと同じ形）
    let stRow = $('#pf-stations');
    if (!stRow) { stRow = document.createElement('div'); stRow.id = 'pf-stations'; stRow.className = 'ex-station-row ph-stations pf-stations'; box.before(stRow); }
    stRow.classList.remove('hidden'); // v393: 写真が0枚のときに隠したものを戻す
    const stTop = topStations(8);
    stRow.classList.toggle('hidden', !stTop.length);
    stRow.innerHTML = stTop.map(([name, n]) => `<button type="button" class="chip ex-station${sameStation(name, pfStation) ? ' on' : ''}" data-st="${esc(name)}">${esc(name)}<span>${n}</span></button>`).join('');
    stRow.querySelectorAll('.ex-station').forEach(b => b.addEventListener('click', () => { pfStation = sameStation(pfStation, b.dataset.st) ? '' : b.dataset.st; renderProfilePhotos(); }));
    const shown = (!q && !pfStation) ? groups : groups.filter(g => {
      const shop = Store.getShop(g.shopId) || {};
      if (pfStation && !sameStation(shop.station, pfStation)) return false;
      if (!q) return true;
      const vs = Store.visitsOf(g.shopId);
      const hay = searchHay([shop.name, shopLabelGenre(shop), shop.pref, normPref(shop.pref), shop.city, shop.station, shop.address,
        ...vs.flatMap(v => [v.comment, ...(v.dishGenres || [])])]);
      return q.split(/\s+/).map(searchNorm).filter(Boolean).every(w => hay.includes(w)); // v410: ひらがな・カタカナ・全角半角をそろえる
    });
    const nEl = $('#pf-photo-n');
    if (nEl) nEl.textContent = (q || pfStation) ? `${shown.length}店` : '';
    if (!shown.length) {
      box.className = 'photo-grid';
      box.innerHTML = emptyBox(EMPTY_IC_PHOTO, q ? `「${esc(q)}」に合うお店はアルバムにありません。<br>条件で探すときは「探す」を使ってください。` : `${esc(pfStation)}の店はアルバムにありません`);
      return;
    }
    // v312〜: Pinterest 風（写真の縦横比のまま詰めて並べ、写真の上に店名と「ジャンル ・ 都道府県」、下に訪問回数と前回）
    box.className = 'mz-grid pf-mz';
    box.innerHTML = '';
    appendChunked(box, shown.length, (idx) => {
      const g = shown[idx];
      const shop = Store.getShop(g.shopId) || {};
      const avg = Store.avgRating(g.shopId);
      const card = mzItem({
        name: shop.name || '', sub: mzSub(shopLabelGenre(shop) || '', shop.pref),
        badge: avg ? '★' + fmtR(avg) : '',
        // v433〜 写真のタップはお店の記録（利用者の希望。v386〜v432 は黒地の写真だけの全画面を挟んでいた）。
        //   絞り込み中は、絞り込んだ店の中で前後へ送る。写真だけの全画面はお店の記録の写真のタップから開ける
        onClick: () => showShopFeed(shown, idx),
      });
      setThumb(card.querySelector('img'), g.photos[0]); // 代表＝最新の写真
      return card;
    }, 40, prevN);
  }

  // 「上への継ぎ足し」や「写真の非同期読み込み」で前方の内容が伸び縮みしても、
  // いま見ている投稿が画面から動かないようにする仕組み。
  // 基準となるセクション要素とその画面内位置(rel)を覚えておき、レイアウトが
  // 変わるたびに scrollTop を合わせ直す。挿入時に高さぶんを足すだけの方式だと、
  // 写真が未読込で内容が画面より短い間は scrollTop が端で切り詰められ、
  // 「タップした投稿より前の写真」が表示されてしまう
  function makeScrollAnchor(scroller, getSections) {
    let el = null, rel = 0, lastWrite = 0, lastUser = 0, timer = null, raf = 0;
    const applyFix = () => {
      if (!el || !el.isConnected) return;
      const d = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top - rel;
      if (Math.abs(d) < 0.5) return;
      lastWrite = performance.now();
      scroller.scrollTop += d;
    };
    // 指やホイールで動かしている最中に scrollTop を書き換えると慣性スクロールが
    // 止まってガタつくので、操作が止まってから合わせ直す
    const fix = () => {
      if (performance.now() - lastUser < 160) {
        clearTimeout(timer);
        timer = setTimeout(fix, 180);
        return;
      }
      applyFix();
    };
    // 利用者が自分でスクロールしたら、一番上に見えているセクションを新しい基準にする
    // （位置の取得はレイアウト計算を伴うので1フレームに1回だけ）
    scroller.addEventListener('scroll', () => {
      if (performance.now() - lastWrite < 120) return; // 直前の自動補正によるスクロールは無視
      lastUser = performance.now();
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const top = scroller.getBoundingClientRect().top;
        for (const sec of getSections()) {
          const r = sec.getBoundingClientRect();
          if (r.bottom > top + 1) { el = sec; rel = r.top - top; break; }
        }
      });
    }, { passive: true });
    return {
      set(newEl, newRel) { el = newEl; rel = newRel || 0; },
      fix,
      // セクションの高さ変化（写真読み込みなど）に追従して合わせ直す
      watch(sec) { const ro = new ResizeObserver(fix); ro.observe(sec); return ro; },
    };
  }

  // 写真タップ後の画面（デザイン案準拠）: 店舗ごとのセクションを縦に並べ、
  // ページ内スクロールで前後の店舗へ途切れず送れる。タップした店舗から表示を始め、
  // 下へスクロールすると次の店舗、上へスクロールすると前の店舗が現れる。
  // 一度に全件は作らず、スクロールが近づいた側に数件ずつ継ぎ足す
  function showShopFeed(groups, startIndex) {
    const ov = document.createElement('div');
    ov.className = 'modal modal-full visitlist-modal shopfeed-modal';
    ov.innerHTML = `<div class="modal-box">
        <div class="vl-topbar">
          <button type="button" class="modal-close sfm-close" aria-label="閉じる">${IC_X}</button>
          <span class="vl-title">お店の記録</span>
        </div>
        <div class="vl-body"><div class="pf-shopfeed"></div></div>
      </div>`;
    const scroller = ov.querySelector('.vl-body');
    const box = ov.querySelector('.pf-shopfeed');
    const ros = []; // セクションの高さ変化の監視（閉じるときに解除）
    const anchorCtl = makeScrollAnchor(scroller, () => box.querySelectorAll('.sfs'));
    ov.querySelector('.sfm-close').addEventListener('click', () => { ros.forEach(r => r.disconnect()); ov.remove(); });

    const CHUNK = 3;
    let below = startIndex; // 次に下へ足す添字
    let above = startIndex; // ここより手前(above-1以前)を上へ足す
    const topSentinel = document.createElement('div');
    const botSentinel = document.createElement('div');
    box.appendChild(topSentinel);
    box.appendChild(botSentinel);
    const appendChunk = () => {
      for (let n = 0; n < CHUNK && below < groups.length; n++, below++) {
        const sec = buildShopFeedSection(groups[below]);
        box.insertBefore(sec, botSentinel);
        if (below === startIndex) anchorCtl.set(sec, 0); // タップした店舗を画面最上部に固定
        ros.push(anchorCtl.watch(sec));
      }
    };
    const prependChunk = () => {
      // 上に足すと中身が押し下がるので、基準の店舗が動かないよう位置を合わせ直す
      const frag = document.createDocumentFragment();
      const from = Math.max(0, above - CHUNK);
      const added = [];
      for (let i = from; i < above; i++) { const sec = buildShopFeedSection(groups[i]); added.push(sec); frag.appendChild(sec); }
      above = from;
      topSentinel.after(frag);
      anchorCtl.fix();
      added.forEach(sec => ros.push(anchorCtl.watch(sec)));
    };
    const ioBot = new IntersectionObserver((es) => {
      if (es.some(en => en.isIntersecting)) {
        appendChunk();
        ioBot.unobserve(botSentinel); ioBot.observe(botSentinel); // 交差したままでも連続で継ぎ足す
        if (below >= groups.length) ioBot.disconnect();
      }
    }, { root: scroller, rootMargin: '1200px 0px' });
    const ioTop = new IntersectionObserver((es) => {
      if (es.some(en => en.isIntersecting)) {
        prependChunk();
        ioTop.unobserve(topSentinel); ioTop.observe(topSentinel);
        if (above <= 0) ioTop.disconnect();
      }
    }, { root: scroller, rootMargin: '600px 0px' });

    appendChunk();
    document.body.appendChild(ov);
    ioBot.observe(botSentinel);
    if (above > 0) ioTop.observe(topSentinel);
  }

  // ---------- 投稿詳細とお店の記録で共通の部品（v343〜） ----------
  // ＋（記録を追加）: 開いている画面を閉じ、その店を選んだ状態で登録画面へ（v346〜。写真なしの「また来た」ではない）
  // 長押し（v382〜 「また来た」のタイル）: 600ms・8px 動いたら取り消し。成立したら直後の click を1回だけ握りつぶす
  function wireLongPress(el, onLong, ms) {
    let timer = 0, sx = 0, sy = 0, fired = false;
    const clear = () => { if (timer) { clearTimeout(timer); timer = 0; } };
    el.addEventListener('pointerdown', (e) => { if (e.button !== 0 && e.pointerType === 'mouse') return; sx = e.clientX; sy = e.clientY; fired = false; clear(); timer = setTimeout(() => { timer = 0; fired = true; onLong(); }, ms || 600); });
    el.addEventListener('pointermove', (e) => { if (timer && (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8)) clear(); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, clear);
    el.addEventListener('click', (e) => { if (fired) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    el.addEventListener('contextmenu', (e) => e.preventDefault()); // iOS の長押しメニューを出さない
    el.style.webkitTouchCallout = 'none'; el.style.userSelect = 'none'; el.style.webkitUserSelect = 'none';
  }
  // 写真なしで今日の記録を1件足す（v382〜 「また来た」の長押し）。★とジャンルは前回の記録と同じ。トーストの「元に戻す」で取り消せる
  function quickRevisit(shopId, afterChange) {
    const s = Store.getShop(shopId);
    if (!s) return;
    const last = Store.visitsOf(shopId).slice().sort((a, b) => new Date(b.datetime) - new Date(a.datetime))[0];
    const rating = last ? (Number(last.rating) || 0) : 0;
    const v = Store.addVisit({ shopId, rating, dishGenres: last && last.dishGenres ? last.dishGenres.slice() : [], datetime: new Date().toISOString(), visitType: last && last.visitType || '店内飲食' });
    if (afterChange) afterChange();
    App.toastUndo(`写真なしで記録しました ・ ${rating ? '★' + fmtR(rating) : '評価なし'}`, {
      undo: async () => { await Store.deleteVisit(v.id); if (afterChange) afterChange(); },
      commit: () => {},
    });
  }
  // 行きたい店をそのまま今日の記録に（v391〜 「記録する」の長押し）。登録済みの店（matchShop: 同じ名前で 50m 以内か、位置なしで同じ名前）が
  // あればその店に、無ければ行きたい店の名前・位置・住所・ジャンルで店を作る（foundBy: 'wish'。駅・県・市は位置から後追いで補う）。
  // 記録は写真なし・評価なし（★0）。addVisit が行きたい店を達成にする。「元に戻す」は記録を消し（達成も戻る）、作った店も消す
  function quickRecordWish(w, afterChange) {
    const m = Store.matchShop({ name: w.name, lat: w.lat, lon: w.lon });
    const created = !m;
    const s = m || Store.addShop({ name: w.name || '', lat: w.lat != null ? w.lat : null, lon: w.lon != null ? w.lon : null, address: w.address || '', shopGenre: w.genre || 'その他', foundBy: 'wish' });
    const openBefore = Store.wishes().length;
    const v = Store.addVisit({ shopId: s.id, rating: 0, dishGenres: [], datetime: new Date().toISOString(), visitType: '店内飲食' });
    if (Store.wishes().length < openBefore) confetti(); // v434: 行きたい店を達成したごほうび
    if (created && s.lat != null && s.lon != null) { // 駅・県・市・住所を位置から補う（できる範囲で。失敗しても記録はそのまま）
      Promise.all([Api.reverseGeocode(s.lat, s.lon).catch(() => ({})), Api.nearestStation(s.lat, s.lon).catch(() => '')]).then(([geo, station]) => {
        const cur = Store.getShop(s.id); if (!cur) return;
        const patch = {};
        if (station && !cur.station) patch.station = station;
        for (const k of ['pref', 'city', 'address']) if (geo && geo[k] && !cur[k]) patch[k] = geo[k];
        if (Object.keys(patch).length) { Store.updateShop(s.id, patch); if (afterChange) afterChange(); }
      });
    }
    if (afterChange) afterChange();
    App.toastUndo(`${s.name} を写真なしで記録しました ・ 評価なし`, {
      undo: async () => { await Store.deleteVisit(v.id); if (created) await Store.deleteShop(s.id); if (afterChange) afterChange(); },
      commit: () => {},
    });
  }
  // v434〜 動きの部品（参考: 「AIでアプリを作る時に使う、動きの名前24」）。動きを減らす設定の端末では何もしない
  const motionOK = () => !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  // シェイク: まちがえた・足りない欄を横に震わせる（トーストで理由を言うのは今までどおり）
  function shake(el) {
    if (!el || !motionOK()) return;
    el.classList.remove('shake'); void el.offsetWidth; // 続けて押しても毎回震える
    el.classList.add('shake');
    el.addEventListener('animationend', () => el.classList.remove('shake'), { once: true });
  }
  // コンフェッティ: 行きたい店を達成したときだけの小さなごほうび（1.4 秒・画面の上半分から。押す操作は邪魔しない）
  function confetti() {
    if (!motionOK()) return;
    const cv = document.createElement('canvas');
    cv.className = 'confetti-cv';
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    document.body.appendChild(cv);
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const COLORS = ['#C6613F', '#F2C14E', '#3B82F6', '#22C55E', '#EF4444', '#8B5CF6'];
    const ps = Array.from({ length: 70 }, () => ({
      x: W / 2 + (Math.random() - .5) * 60, y: H * .32,
      vx: (Math.random() - .5) * 9, vy: -4 - Math.random() * 7,
      w: 5 + Math.random() * 4, h: 8 + Math.random() * 5,
      r: Math.random() * Math.PI, vr: (Math.random() - .5) * .3,
      c: COLORS[(Math.random() * COLORS.length) | 0],
    }));
    const t0 = performance.now(), DUR = 1400;
    const step = (now) => {
      const t = now - t0;
      g.clearRect(0, 0, W, H);
      const fade = Math.max(0, 1 - Math.max(0, t - DUR * .6) / (DUR * .4));
      for (const q of ps) {
        q.vy += .28; q.vx *= .985; q.x += q.vx; q.y += q.vy; q.r += q.vr;
        g.save(); g.globalAlpha = fade; g.translate(q.x, q.y); g.rotate(q.r);
        g.fillStyle = q.c; g.fillRect(-q.w / 2, -q.h / 2, q.w, q.h * Math.abs(Math.cos(q.r * 2)) + 1);
        g.restore();
      }
      if (t < DUR) requestAnimationFrame(step); else cv.remove();
    };
    requestAnimationFrame(step);
  }
  // 地図の店シートを片付ける（v392〜）。シートは自分の close() でしか消えず、詳細から「また来た」で記録へ移ると記録の画面の上に残っていた
  function closeMapSheets() {
    document.querySelectorAll('.modal.mapshop-modal').forEach(m => m.remove());
    document.body.classList.remove('msh-open');
  }
  function openRegisterFor(shopId) {
    closeMapSheets();
    document.querySelectorAll('.modal.shopfeed-modal, .modal.visitlist-modal, .modal.postdetail-modal').forEach(m => m.remove());
    // v396: シートは取り消しのボタンで閉じる（ただ外すと、保存の確認の Promise が終わらず「保存中…」のまま固まる・ジャンルの選択肢が戻らない）
    document.querySelectorAll('.modal.action-sheet').forEach(m => { const c = m.querySelector('.as-cancel, .gp-x'); if (c) c.click(); else m.remove(); });
    closeModal();
    App.switchTab('register');
    Register.preselectShop(shopId);
  }
  // いいね・コメントはログインしたことのある端末だけ取りに行く（Firebase SDK を読み込ませないため）
  function socialReady() {
    if (typeof Cloud === 'undefined' || !Cloud.getLikeInfo) return false;
    try { return !!(Cloud.getUser() || localStorage.getItem('gourmet.lastUid')); } catch { return false; }
  }
  // 場所の行: 駅 ・ 県 市（無いものは出さない）
  function locHtml(station, pref, city) {
    return [station ? IC_STATION + ' ' + esc(station) : '', esc([pref, city].filter(Boolean).join(' '))].filter(Boolean).join('　');
  }
  // 操作行: ♥（数）・コメント（数）・経路・共有 … 右端（o.right: 保存／また来た／…）
  function actRowHtml(o) {
    return `<div class="act-row">
        <button type="button" class="act-btn fa-like pd-like" data-post="${esc(o.postId || '')}" aria-label="いいね">${IC_HEART}<span class="fa-n fa-like-n"></span></button>
        <button type="button" class="act-btn pd-cmt-btn" aria-label="コメント">${IC_COMMENT}<span class="fa-n pd-cmt-n"></span></button>
        ${o.hasPos ? `<button type="button" class="act-btn pd-nav" aria-label="ここへ行く">${IC_NAV}</button>` : ''}
        <button type="button" class="act-btn pd-share" aria-label="共有">${IC_SHARE_S}</button>
        <span class="act-sp"></span>${o.right || ''}
      </div>`;
  }
  function cmtBoxHtml() {
    return `<div class="pd-cmtbox hidden">
        <div class="pd-comments"></div>
        <div class="pd-cadd">
          <input type="text" class="pd-cinput" placeholder="コメントを追加…" maxlength="300" autocomplete="off">
          <button type="button" class="btn small primary pd-csend">送信</button>
        </div>
      </div>`;
  }
  // 操作行とコメント欄の配線。いいね数・コメント数は feedStats に控える。コメント一覧は欄を開いたときに読む
  function wireSocial(root, postId, o) {
    const likeBtn = root.querySelector('.pd-like');
    const cmtBtn = root.querySelector('.pd-cmt-btn');
    if (!postId) { likeBtn.classList.add('hidden'); cmtBtn.classList.add('hidden'); } // v396: 写真の無い店（公開投稿が無い）では いいね・コメントを出さない
    const applyStats = (st) => {
      likeBtn.querySelector('.fa-like-n').textContent = st.likes || '';
      likeBtn.classList.toggle('liked', !!st.liked);
      cmtBtn.querySelector('.pd-cmt-n').textContent = st.comments || '';
    };
    const cached = feedStats.get(postId);
    if (cached) applyStats(cached);
    else if (postId && socialReady() && !(o && o.noStats)) { // noStats: 探すの一覧（数を出さない）では読まない（v396。12件ごとに数十回の読み込みになっていた）
      Promise.all([Cloud.getLikeInfo(postId), Cloud.commentCount(postId).catch(() => 0)])
        .then(([info, n]) => { const st = { likes: info.count, liked: info.liked, comments: n || 0 }; feedStats.set(postId, st); applyStats(st); })
        .catch(() => {});
    }
    likeBtn.addEventListener('click', () => toggleLikeUI(likeBtn));
    const box = root.querySelector('.pd-cmtbox');
    const list = root.querySelector('.pd-comments');
    const loadComments = async () => {
      let arr = [];
      try { arr = await Cloud.getComments(postId); } catch { arr = []; }
      const me = Cloud.getUser();
      list.innerHTML = arr.length ? arr.map(c => {
        const av2 = c.avatar ? `<img src="${esc(c.avatar)}" alt="">` : IC_BOWL;
        return `<div class="pd-crow">
            <span class="pd-cav">${av2}</span>
            <div class="pd-cmain"><b>${esc(c.displayName || 'BITEMAP')}</b> ${esc(c.text)}</div>
            ${me && c.uid === me.uid ? `<button type="button" class="pd-cdel" data-cid="${esc(c.cid)}" aria-label="削除">${IC_X}</button>` : ''}
          </div>`;
      }).join('') : '<div class="pd-cempty">まだコメントはありません</div>';
      const st = feedStats.get(postId); if (st) { st.comments = arr.length; applyStats(st); }
      list.querySelectorAll('.pd-cdel').forEach(b => b.addEventListener('click', async () => {
        b.disabled = true;
        try { await Cloud.deleteComment(postId, b.dataset.cid); } catch (e) { b.disabled = false; App.toast('コメントを削除できませんでした'); return; }
        loadComments();
      }));
    };
    let loaded = false;
    cmtBtn.addEventListener('click', () => {
      const hidden = box.classList.toggle('hidden');
      if (hidden) return;
      const me = (typeof Cloud !== 'undefined') ? Cloud.getUser() : null;
      // v375〜 未ログインなら入力欄の代わりに「ログイン」ボタン（設定のログインと同じ処理）
      const add = root.querySelector('.pd-cadd');
      if (!me) {
        add.classList.add('hidden');
        if (!list.querySelector('.pd-clogin')) {
          list.innerHTML = '<div class="pd-clogin"><span>コメントするにはログインが必要です</span>' +
            ((typeof Cloud !== 'undefined' && Cloud.isSupported()) ? '<button type="button" class="btn small primary">ログイン</button>' : '') + '</div>';
          const b = list.querySelector('button');
          if (b) b.addEventListener('click', () => { const l = $('#pf-login'); if (l) l.click(); });
        }
        return;
      }
      add.classList.remove('hidden');
      if (!loaded) { loaded = true; if (socialReady()) loadComments(); else list.innerHTML = '<div class="pd-cempty">まだコメントはありません</div>'; }
    });
    const sendComment = async () => {
      const input = root.querySelector('.pd-cinput');
      const t = input.value.trim();
      if (!t) return;
      if (typeof Cloud === 'undefined' || !Cloud.getUser()) { App.toast('コメントするにはログインが必要です'); return; }
      input.value = '';
      try { await Cloud.addComment(postId, t); await loadComments(); }
      catch (e) { if (!input.value) input.value = t; App.toast('コメントを送れませんでした'); } // v396: 送れなかったら打った文を戻す
    };
    root.querySelector('.pd-csend').addEventListener('click', sendComment);
    root.querySelector('.pd-cinput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sendComment(); } });
    const nav = root.querySelector('.pd-nav');
    if (nav && o.nav) nav.addEventListener('click', o.nav);
    root.querySelector('.pd-share').addEventListener('click', () => shareCardSheet(o.card, o.shareText || '', o.shareTitle || ''));
  }
  // 投稿の共有（v370〜。v386 で部品に）: card() があれば形を選ぶシート「縦長／正方形／文字だけ」（前回の形を先頭に）、無ければ文字だけ。
  // card() は {photoUrl, photoUrls, shopName, rating, station, pref, city, date}。写真が無い・読めなければ文字で共有
  async function shareCardSheet(card, text, title) {
    const shareText = async () => {
      if (navigator.share) { navigator.share({ title: title || '', text }).catch(() => {}); return; }
      try { await navigator.clipboard.writeText(text); App.toast('店の情報をコピーしました'); } catch { /* noop */ }
    };
    const shareImage = async (shape) => {
      try {
        const info = await card();
        const urls = (info && (info.photoUrls || (info.photoUrl ? [info.photoUrl] : [])) || []).filter(Boolean);
        if (!urls.length) { App.toast('写真が無いので文字で共有します'); await shareText(); return; }
        const blob = await buildPostCard(Object.assign({}, info, { photoUrls: urls }), shape);
        await shareImageBlob(blob, `bitemap-${shape}.png`, text, info.shopName || '記録');
      } catch (e) { console.warn('画像カードを作れませんでした（文字で共有）:', e); await shareText(); }
    };
    if (!card) { await shareText(); return; }
    let last = ''; try { last = localStorage.getItem('gourmet.shareShape') || ''; } catch { /* noop */ }
    const remember = (k, fn) => () => { try { localStorage.setItem('gourmet.shareShape', k); } catch { /* noop */ } fn(); };
    const acts = [
      { k: 'story', label: '縦長の画像（ストーリー向け）', onClick: remember('story', () => shareImage('story')) },
      { k: 'square', label: '正方形の画像（投稿向け・写真2枚まで）', onClick: remember('square', () => shareImage('square')) },
      { k: 'text', label: '文字だけ', onClick: remember('text', shareText) },
    ];
    acts.sort((a, b) => (b.k === last) - (a.k === last));
    openActionSheet(acts);
  }

  // 店舗セクション1つぶん（v338〜。v343〜 投稿詳細と同じ並び: 写真（★1つ）→ 操作行（♥・コメント・経路・共有 … 記録を追加・…）→ 店名 → 駅 ・ 県 市 → 日付 → 訪問の写真）
  // 枠や影は無し。「N回訪問」「最終訪問」「すべての訪問履歴」の文字と店ごとの大きなボタンは廃止。
  // いいね・コメントは最新の写真の訪問（＝公開投稿の id）に付く
  function buildShopFeedSection(g, opt) {
    const o = opt || {}; // lite: 写真はサムネだけ（検索の一覧。v357〜）
    const s = Store.getShop(g.shopId) || {};
    const vs = Store.visitsOf(g.shopId);
    const last = Store.lastVisitDate(g.shopId);
    const hasPos = s.lat != null && s.lon != null;
    const postId = (g.photos[0] || {}).visitId || '';
    const loc = locHtml(s.station, s.pref, s.city);
    // フォロワーの評価があるお店は「あなた向け」を1行（検索で比べるため。conf が none なら出さない）
    const pair = ratingPair({ name: s.name, lat: s.lat, lon: s.lon });
    const youLine = pair.conf !== 'none' ? `<div class="pd-sub sfs-you">あなた向け ${starIc('full', 12)}<b>${fmtR(pair.personal)}</b>${pair.conf === 'ref' ? ' <i>参考</i>' : ''}</div>` : '';
    const el = document.createElement('div');
    el.className = 'sfs';
    el.innerHTML = `
      <div class="sfs-photos"><div class="sfs-carousel"></div></div>
      ${actRowHtml({ postId, hasPos, right: `
        <button type="button" class="act-btn sfs-revisit" aria-label="記録を追加">${IC_PLUS}</button>
        <button type="button" class="act-btn sfs-menu" aria-label="メニュー">${IC_MORE}</button>` })}
      <div class="sfs-body">
        <button type="button" class="pd-shop sfs-name">${esc(s.name || '')}</button>
        ${loc ? `<div class="pd-sub">${loc}</div>` : ''}
        ${youLine}
        ${last ? `<div class="pd-sub">${esc(fmtDateJa(last))}</div>` : ''}
        <div class="sfs-visits"></div>
        ${cmtBoxHtml()}
      </div>`;
    // 大きな写真はその店の全写真を左右スワイプで見られるカルーセル（新しい順）。
    // 全幅表示なのでサムネではなくフル解像度で（サムネ→即差し替え）。ただし全枚数を
    // いきなりフルで読むと重いので、フル化は先頭と「スワイプで近づいた写真」だけ
    const vByIdSec = new Map(vs.map(v => [v.id, v]));
    const car = el.querySelector('.sfs-carousel');
    const slides = g.photos.map((ph, i) => {
      const vv = vByIdSec.get(ph.visitId) || {};
      const r = vv.rating || 0;
      const slide = document.createElement('button');
      slide.type = 'button';
      slide.className = 'sfs-slide';
      slide.setAttribute('aria-label', o.lite ? '店の詳細を開く' : '写真を大きく見る');
      slide.innerHTML = `<img alt="" loading="lazy" decoding="async">${r ? `<span class="pd-photo-star">★${fmtR(r)}</span>` : ''}`;
      if (i === 0 && !o.lite) { setFullPhoto(slide.querySelector('img'), ph); slide.dataset.full = '1'; }
      else setThumb(slide.querySelector('img'), ph);
      // 探すの一覧（lite）は店の詳細へ。お店の記録は写真だけの全画面（v385 の決めごと。v395 まで店の詳細を開いていた）
      slide.addEventListener('click', () => {
        if (o.lite) { showShop(g.shopId); return; }
        openPhotoViewer(g.photos.map(x => { const v2 = vByIdSec.get(x.visitId) || {}; return { ph: x, rating: v2.rating || 0, date: v2.datetime ? fmtDate(v2.datetime) : '' }; }), i,
          { shop: Store.getShop(g.shopId) || {}, onChange: () => { document.querySelectorAll('.modal.shopfeed-modal').forEach(m => m.remove()); App.refreshCurrent(); } }); // 移した・消した写真が残らないよう、お店の記録は閉じる
      });
      car.appendChild(slide);
      return slide;
    });
    if (!g.photos.length) {
      // 写真の無い店（検索の一覧）: 淡い地に器の印。★は自分の平均
      const avg = Store.avgRating(g.shopId);
      car.innerHTML = `<div class="sfs-slide vlc-noph">${IC_DISH}${avg ? `<span class="pd-photo-star">★${fmtR(avg)}</span>` : ''}</div>`;
      car.firstElementChild.addEventListener('click', () => showShop(g.shopId));
    }
    const upgrade = (i) => {
      const sl = slides[i];
      if (!sl || sl.dataset.full || o.lite) return;
      sl.dataset.full = '1';
      setFullPhoto(sl.querySelector('img'), g.photos[i]);
    };
    if (g.photos.length > 1) {
      // 何枚目かを示すドット（写真の上に重ねる）
      const dots = document.createElement('div');
      dots.className = 'pd-dots sfs-dots';
      dots.innerHTML = g.photos.map((_, i) => `<span class="pd-dot${i === 0 ? ' on' : ''}"></span>`).join('');
      el.querySelector('.sfs-photos').appendChild(dots);
      const dotEls = [...dots.querySelectorAll('.pd-dot')];
      car.addEventListener('scroll', () => {
        const i = Math.round(car.scrollLeft / car.clientWidth);
        dotEls.forEach((d, j) => d.classList.toggle('on', j === i));
        upgrade(i); upgrade(i + 1);
      }, { passive: true });
    }
    // 訪問の写真: 訪問が2回以上のときだけ、訪問ごとの代表写真を小さく並べる（タップで訪問の一覧）
    const row = el.querySelector('.sfs-visits');
    const withPhoto = vs.map(x => ({ v: x, ph: g.photos.find(p => p.visitId === x.id) })).filter(x => x.ph).slice(0, 8);
    if (vs.length >= 2 && withPhoto.length) {
      withPhoto.forEach(({ ph }) => {
        const t = document.createElement('button');
        t.type = 'button';
        t.className = 'dvt';
        t.setAttribute('aria-label', '店の詳細を開く');
        t.innerHTML = `<span class="dvt-ph"><img alt="" loading="lazy" decoding="async"></span>`;
        setThumb(t.querySelector('img'), ph);
        t.addEventListener('click', () => showShop(g.shopId)); // v372〜 訪問の一覧は店舗の詳細に統合
        row.appendChild(t);
      });
    } else {
      row.remove();
    }
    // 操作
    el.querySelector('.sfs-name').addEventListener('click', () => showShop(g.shopId));
    el.querySelector('.sfs-revisit').addEventListener('click', () => openRegisterFor(g.shopId));
    wireSocial(el, postId, {
      noStats: !!o.lite,
      nav: () => openNav(s),
      shareTitle: s.name || '',
      shareText: `${s.name || ''}${s.station ? ` / ${s.station}` : ''} - BITEMAP`,
      card: async () => { // 最新の写真で画像カード（v370〜）
        const urls = []; for (const ph of (g.photos || []).slice(0, 2)) { const u = await fullPhotoUrl(ph); if (u) urls.push(u); }
        const v0 = vs[0];
        return { photoUrl: urls[0] || '', photoUrls: urls, shopName: s.name || '', rating: v0 ? (v0.rating || 0) : 0, station: s.station, pref: s.pref, city: s.city, date: v0 ? fmtDate(v0.datetime) : '' };
      },
    });
    el.querySelector('.sfs-menu').addEventListener('click', () => {
      const latest = vs[0];
      openActionSheet([
        { label: '店の詳細を見る', onClick: () => showShop(g.shopId) },
        ...(latest ? [{ label: '最新の記録を編集', onClick: () => openVisitEdit(latest.id, () => { document.querySelectorAll('.modal.shopfeed-modal').forEach(m => m.remove()); App.refreshCurrent(); }) }] : []), // v372〜 シートで直す（訪問の一覧は廃止）
        ...(hasPos ? [{ label: '地図で見る', onClick: () => focusMapAt(s.lat, s.lon) }] : []),
      ]);
    });
    return el;
  }

  // 同じ店舗の写真グループ → 1つの投稿オブジェクトにまとめる。
  // 主評価はその店の平均、各写真にはその訪問の評価(photoItems)を添える
  function buildOwnShopPost(g) {
    const shop = Store.getShop(g.shopId) || {};
    const prof = Store.getProfile();
    const vById = new Map(Store.visitsOf(g.shopId).map(v => [v.id, v]));
    const repVisit = vById.get(g.photos[0].visitId) || {};
    const photoItems = g.photos.map(ph => ({ ph, rating: (vById.get(ph.visitId) || {}).rating || 0 }));
    // グループ内の各写真の訪問から料理ジャンルを集める（重複は除く）。
    // 例: 1枚目がラーメン・2枚目がつけ麺 → 「ラーメン・つけ麺」の2種類を表示
    const genres = [];
    for (const ph of g.photos) {
      for (const gn of ((vById.get(ph.visitId) || {}).dishGenres || [])) {
        if (gn && !genres.includes(gn)) genres.push(gn);
      }
    }
    return {
      id: repVisit.id || g.photos[0].visitId, username: prof.username || '', displayName: prof.name || 'BITEMAP',
      avatar: prof.avatar || '', photoUrl: photoUrl(g.photos[0]),
      rating: Store.avgRating(g.shopId), // 主評価＝店の平均
      shopName: shop.name || '', genre: genres.join('・'),
      comment: repVisit.comment || '', datetime: repVisit.datetime || '',
      lat: shop.lat, lon: shop.lon, address: shop.address || '',
      pref: shop.pref || '', city: shop.city || '', station: shop.station || '',
      casual: shop.casual, atmosphere: shop.atmosphere, speed: shop.speed,
      photoItems, // グループの各写真＋その訪問の評価（カルーセル用）
    };
  }

  async function renderProfile() {
    const p = Store.getProfile();
    $('#pf-name').textContent = p.name;
    // @ユーザー名（設定済みなら表示）
    $('#pf-username').textContent = p.username ? '@' + p.username : '';
    $('#pf-username').classList.toggle('hidden', !p.username);
    $('#pf-bio').textContent = p.bio;
    $('#pf-bio').classList.toggle('hidden', !p.bio);
    // プロフィール写真（未設定なら🍜）
    const av = $('#pf-avatar');
    if (p.avatar) av.innerHTML = `<img src="${esc(p.avatar)}" alt="">`;
    else av.innerHTML = IC_BOWL;
    $('#pf-shops').textContent = Store.shops().length;
    Store.allPhotos().then(ps => { const el = $('#pf-photos'); if (el) el.textContent = ps.length; }).catch(() => {}); // v373〜
    // フォロー/フォロワー数（ログイン中はクラウドから実数を取得）
    $('#pf-following').textContent = p.following || 0;
    $('#pf-followers').textContent = p.followers || 0;
    const me = (typeof Cloud !== 'undefined') ? Cloud.getUser() : null;
    if (me) {
      Cloud.followCounts(me.uid).then(c => {
        $('#pf-following').textContent = c.following;
        $('#pf-followers').textContent = c.followers;
      }).catch(() => {});
    }
    // タブで開いたときは「写真」（enterProfileTab）。同期などの描き直しでは今の小タブのまま（v367〜）
    showProfileTab(pfTab);
  }

  // ========== 統計・ランキング ==========
  const charts = {};
  function chart(id, cfg) {
    if (charts[id]) charts[id].destroy();
    charts[id] = new Chart(document.getElementById(id), cfg);
  }
  // 円グラフの凡例: 画面が狭いスマホでは右に置くと文字が切れるため下に並べる（v322〜）
  const legendOpt = () => ({ position: window.innerWidth < 560 ? 'bottom' : 'right',
    labels: { font: { size: 11 }, boxWidth: 12, boxHeight: 12, padding: 10 } });
  // Instagram風パレット（CSSのアクセントと統一）
  const PALETTE = ['#C6613F', '#D97757', '#8B6FA8', '#5B84A8', '#D9B36B', '#B04A3D', '#96658F', '#A56A32', '#B65C77', '#4E8E7F', '#E0C98F', '#C9705E', '#7C8F3F', '#A6A49B', '#6E8B54'];

  // 味覚が近いユーザー TOP5 と、自分の味覚の傾向（統計タブ）
  function renderTasteSections() {
    const rankBox = $('#taste-rank');
    const traitBox = $('#taste-traits');
    if (!rankBox || !traitBox) return;
    // --- 味覚が近いユーザー TOP5 ---
    loadCachedNetwork(); // 未読込なら前回の控えから
    const profs = new Map(networkPosts.map(p => [p.username, p]));
    const ranked = [...tasteData().entries()]
      .filter(([, m]) => m.rate != null && m.conf !== 'low') // 共通5件未満は信頼できないため載せない
      .sort((a, b) => b[1].rate - a[1].rate)
      .slice(0, 5);
    if (!ranked.length) {
      rankBox.classList.add('hidden');
    } else {
      rankBox.classList.remove('hidden');
      rankBox.innerHTML = '<h2>味覚が近いユーザー TOP5</h2>' + ranked.map(([name, m], i) => {
        const p = profs.get(name) || {};
        const av = p.avatar ? `<img src="${esc(p.avatar)}" alt="">` : IC_BOWL;
        return `<button type="button" class="tr-row" data-user="${esc(name)}">
          <span class="tr-rank">${i + 1}位</span>
          <span class="tr-avatar">${av}</span>
          <span class="tr-names"><b>${esc(p.displayName || name)}さん</b><span>共通${m.common}店</span></span>
          <span class="tr-rate">${m.rate}%</span>
        </button>`;
      }).join('');
      rankBox.querySelectorAll('.tr-row').forEach(b =>
        b.addEventListener('click', () => showPublicProfile(b.dataset.user)));
    }
    // --- あなたの味覚の特徴（カテゴリーごとの評価の偏り） ---
    const visits = Store.visits().filter(v => v.rating);
    const all = visits.length ? visits.reduce((s, v) => s + v.rating, 0) / visits.length : 0;
    const lines = [];
    if (visits.length >= 5) {
      for (const c of Api.DISH_CATEGORIES) {
        const rs = visits.filter(v => (v.dishGenres || []).some(g => c.genres.includes(g))).map(v => v.rating);
        if (rs.length < 3) continue; // 数件では傾向と言えない
        const avg = rs.reduce((a, b) => a + b, 0) / rs.length;
        if (avg <= all - 0.4) lines.push(`${c.name}は評価が厳しめです`);
        else if (avg >= all + 0.4) lines.push(`${c.name}は高評価をつける傾向があります`);
      }
    }
    if (!lines.length) {
      traitBox.classList.add('hidden');
    } else {
      traitBox.classList.remove('hidden');
      traitBox.innerHTML = '<h2>あなたの味覚の傾向</h2><div class="trait-box">' +
        lines.slice(0, 4).map(l => `・${esc(l)}`).join('<br>') + '</div>';
    }
  }

  // 統計の「もっと見る」（v323〜）: 主役の4タイル以外を畳む。開閉は端末に記憶
  let statMoreBound = false;
  function bindStatMore() {
    if (statMoreBound) return;
    statMoreBound = true;
    const btn = $('#stat-more-btn'), box = $('#stat-more');
    if (!btn || !box) return;
    const apply = (open) => {
      box.classList.toggle('hidden', !open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.textContent = open ? '閉じる' : 'もっと見る';
      if (open) Object.values(charts).forEach(c => { try { c.resize(); } catch { /* noop */ } });
    };
    let open = false;
    try { open = localStorage.getItem('gourmet.statMore') === '1'; } catch { /* noop */ }
    apply(open);
    btn.addEventListener('click', () => {
      open = box.classList.contains('hidden');
      apply(open);
      try { localStorage.setItem('gourmet.statMore', open ? '1' : '0'); } catch { /* noop */ }
    });
  }
  async function renderStats() {
    bindStatMore();
    renderRecordCards(); // よく行く店・制覇マップ・行きたい達成度（グラフ部品を待たずに出す）
    renderTasteSections();
    const shops = Store.shops();
    const visits = Store.visits();
    const now0 = new Date();
    const year = now0.getFullYear();
    const yearVisits = visits.filter(v => new Date(v.datetime).getFullYear() === year).length;
    const monthVisits = visits.filter(v => {
      const d = new Date(v.datetime);
      return d.getFullYear() === year && d.getMonth() === now0.getMonth();
    }).length;
    // 訪れた都道府県（制覇マップと同じ判定: 表記ゆれをまとめ、位置だけの店も県を割り出す）
    const prefCount = new Set(shops.filter(s => Store.visitCount(s.id)).map(s => shopPref(prefGeoCache, s)).filter(Boolean)).size;
    const rated = visits.filter(v => (v.rating || 0) > 0); // 星0＝評価なし（「また来た」の記録）は平均に入れない
    const allAvg = rated.length ? Math.round(rated.reduce((s, v) => s + v.rating, 0) / rated.length * 10) / 10 : 0;

    // 「1年前の今日ごろ」の振り返り（ホームにも出す。v325〜 共通化）
    const memBox = $('#stat-memory');
    const mem = memoryVisit();
    if (mem) {
      memBox.innerHTML = `<span class="sm-ic">${IC_CLOCK}</span> ${mem.yearsAgo}年前の今ごろ、<b>${esc(mem.shop ? mem.shop.name : '')}</b> に行きました（${starSvg(mem.visit.rating || 0, 12)}）`;
      memBox.classList.remove('hidden');
    } else {
      memBox.classList.add('hidden');
    }

    // 主役の4つ（v323〜）: 店の数・今年の訪問・自分が★5を付けた店・行きたい店の達成。残りは「もっと見る」へ
    const tile = ([v, l]) => `<div class="stat-card"><div class="v">${v}</div><div class="l">${l}</div></div>`;
    const fiveShops = shops.filter(s => Store.visitsOf(s.id).some(v => (Number(v.rating) || 0) >= 5)).length;
    const pg = Store.wishProgress();
    $('#stat-cards').innerHTML = [
      [shops.length, '行った店'],
      [yearVisits, `${year}年の訪問`],
      [fiveShops, '★5をつけた店'],
      [pg.total ? `${pg.done}<small>/${pg.total}</small>` : '－', '行きたい店の達成'],
    ].map(tile).join('');
    // v340〜 上の4タイルと重なるもの（総訪問回数・今月の訪問・保存写真枚数）は出さない
    const visitedShops = shops.filter(s => Store.visitCount(s.id) > 0).length; // v373〜 再訪率＝2回以上行った店 ÷ 行った店
    const revisited = shops.filter(s => Store.visitCount(s.id) >= 2).length;
    $('#stat-cards-more').innerHTML = [
      [allAvg ? fmtR(allAvg) : '－', '味の平均'],
      [`<span id="stat-pref-n">${prefCount}</span><small>/47</small>`, '訪れた都道府県'],
      [visitedShops ? `${Math.round(revisited / visitedShops * 100)}<small>%</small>` : '－', '再訪率'],
    ].map(tile).join('');

    // ここから下はグラフ（Chart.js）。読み込めなくても上のタイルやカードは出ている
    if (typeof Chart === 'undefined') {
      try { await App.loadLib('chart'); } catch (e) {
        // v394: グラフのカードを空のまま残さない（オフラインなど）。次に読めたときに戻す
        document.querySelectorAll('canvas[id^="chart-"]').forEach(c => { const card = c.closest('.card'); if (card) card.classList.add('hidden'); });
        App.toast('グラフの読み込みに失敗しました'); return;
      }
    }
    document.querySelectorAll('canvas[id^="chart-"]').forEach(c => { const card = c.closest('.card'); if (card) card.classList.remove('hidden'); });
    // 月別訪問。最初の記録の月から今月までを全部並べ、横スクロールで見られるようにする
    // （画面に収まらないので、幅は月数ぶん確保して .chart-scroll でスクロールさせる）
    const now = new Date();
    const monthCount = new Map(); // 'YYYY/M' → 件数
    for (const v of visits) {
      const d = new Date(v.datetime);
      if (isNaN(d)) continue;
      const k = `${d.getFullYear()}/${d.getMonth() + 1}`;
      monthCount.set(k, (monthCount.get(k) || 0) + 1);
    }
    let start = new Date(now.getFullYear(), now.getMonth() - 11, 1); // 記録が少なくても直近12ヶ月は出す
    const times = visits.map(v => new Date(v.datetime).getTime()).filter(t => t && !isNaN(t));
    if (times.length) {
      const f = new Date(Math.min(...times));
      const firstMonth = new Date(f.getFullYear(), f.getMonth(), 1);
      if (firstMonth < start) start = firstMonth;
    }
    let span = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth()) + 1;
    if (span > 120) { span = 120; start = new Date(now.getFullYear(), now.getMonth() - 119, 1); } // 上限10年
    const months = [], counts = [];
    for (let i = 0; i < span; i++) {
      const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
      const key = `${d.getFullYear()}/${d.getMonth() + 1}`;
      months.push(key);
      counts.push(monthCount.get(key) || 0);
    }
    // 1ヶ月あたりの幅を確保（画面より狭くならないよう最低は画面幅）
    const wide = document.querySelector('.chart-wide');
    const scroller = document.querySelector('.chart-scroll');
    if (wide && scroller) wide.style.width = Math.max(scroller.clientWidth, months.length * 46) + 'px';
    const hint = document.querySelector('.chart-hint');
    if (hint) hint.classList.toggle('hidden', months.length <= 12);
    chart('chart-monthly', {
      type: 'bar',
      data: { labels: months, datasets: [{ label: '訪問件数', data: counts, backgroundColor: '#C6613F', borderRadius: 6 }] },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } },
          x: { ticks: { autoSkip: false, maxRotation: 60, minRotation: 60, font: { size: 10 } } } },
      },
    });
    // 最新の月が見えるよう右端から表示する（グラフの描画完了後にもう一度合わせる）
    if (scroller) {
      const toEnd = () => { scroller.scrollLeft = scroller.scrollWidth; };
      requestAnimationFrame(toEnd);
      setTimeout(toEnd, 300);
    }

    // 味の評価（★1〜5）の割合。★1から右回り（時計回り）に★5まで並べる。
    // 色は星の値ごとに固定（★5→★1で濃い順）
    const RATING_COLORS = ['#C6613F', '#D97757', '#D9A23C', '#6E8B54', '#A6A49B'];
    const ratingEntries = [1, 2, 3, 4, 5]
      .map(r => [r, visits.filter(v => Math.floor(v.rating || 0) === r).length]) // v394: ★4.5 は★4 に数える（四捨五入で★5 にすると「★5をつけた店」のタイルと食い違う）
      .filter(e => e[1] > 0);
    const rTotal = ratingEntries.reduce((a, e) => a + e[1], 0);
    chart('chart-rating', {
      type: 'doughnut',
      data: {
        labels: ratingEntries.map(e => '★'.repeat(e[0]) + `（${e[1]}件 ${rTotal ? Math.round(e[1] / rTotal * 100) : 0}%）`),
        datasets: [{ data: ratingEntries.map(e => e[1]),
          backgroundColor: ratingEntries.map(e => RATING_COLORS[5 - e[0]]) }],
      },
      options: {
        plugins: {
          legend: legendOpt(),
          tooltip: { callbacks: { label: (c) => {
            const total = c.dataset.data.reduce((a, b) => a + b, 0);
            return `${c.raw}件（${total ? Math.round(c.raw / total * 100) : 0}%）`;
          } } },
        },
      },
    });

    // ジャンル割合
    const tally = (arr) => {
      const m = new Map();
      arr.forEach(k => { if (k) m.set(k, (m.get(k) || 0) + 1); });
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    const doughnut = (id, entries) => {
      const total = entries.reduce((a, e) => a + e[1], 0);
      return chart(id, {
        type: 'doughnut',
        data: { labels: entries.map(e => `${e[0]} ${total ? Math.round(e[1] / total * 100) : 0}%`),
          datasets: [{ data: entries.map(e => e[1]), backgroundColor: PALETTE }] },
        options: { plugins: {
          legend: legendOpt(),
          tooltip: { callbacks: { label: (c) => `${c.raw}件（${total ? Math.round(c.raw / total * 100) : 0}%）` } },
        } },
      });
    };
    // 料理ジャンルを大きなくくり（麺類・和食…）へ畳み込んで集計する。
    // 1回の訪問で同じくくりに複数該当（ラーメン＋つけ麺など）しても1件として数える。
    const catOfGenre = new Map();
    Api.DISH_CATEGORIES.forEach(c => (c.genres || []).forEach(g => catOfGenre.set(g, c.name)));
    const catTally = () => {
      const m = new Map();
      visits.forEach(v => {
        const cats = new Set();
        (v.dishGenres || []).forEach(g => { if (g) cats.add(catOfGenre.get(g) || 'その他'); });
        cats.forEach(c => m.set(c, (m.get(c) || 0) + 1));
      });
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    doughnut('chart-dish-genre', catTally());

    // 都道府県別
    // v394: 「東京」と「東京都」を同じに、記録の無い店（行きたい店から作っただけの店など）は数えない
    const visitedShop = new Set(visits.map(v => v.shopId));
    const prefEntries = tally(shops.filter(s => visitedShop.has(s.id)).map(s => (s.country && s.country !== '日本') ? s.country : (normPref(s.pref) || normPref(s.address) || s.pref)));
    chart('chart-pref', {
      type: 'bar',
      data: { labels: prefEntries.map(e => e[0]), datasets: [{ label: '店の数', data: prefEntries.map(e => e[1]), backgroundColor: '#D97757', borderRadius: 6 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { stepSize: 1 } } } },
    });

    // ランキング（§11）
    const rank = (el, entries, fmt) => {
      $(el).innerHTML = entries.slice(0, 5).map(e => `<li>${fmt(e)}</li>`).join('') || '<li>データなし</li>';
    };
    rank('#rank-rating',
      shops.filter(s => Store.avgRating(s.id) > 0).sort((a, b) => Store.avgRating(b.id) - Store.avgRating(a.id)),
      s => `${esc(s.name)} <span class="rv">★${fmtR(Store.avgRating(s.id))}</span>`);
    const visitTallyByShopField = (field) => {
      const m = new Map();
      visits.forEach(v => {
        const s = Store.getShop(v.shopId);
        const k = s && s[field];
        if (k) m.set(k, (m.get(k) || 0) + 1);
      });
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    rank('#rank-station', visitTallyByShopField('station'), e => `${esc(e[0])} <span class="rv">${e[1]}回</span>`);
    rank('#rank-city', visitTallyByShopField('city'), e => `${esc(e[0])} <span class="rv">${e[1]}回</span>`);
    rank('#rank-dish', tally(visits.flatMap(v => v.dishGenres || [])), e => `${esc(e[0])} <span class="rv">${e[1]}回</span>`);
  }

  // ========== 記録を楽しむ機能（v303）: また来た・よく行く店・制覇マップ・行きたい達成度・記録カード ==========

  // 「また来た」は v350〜 すべて openRegisterFor()（店を選んだ状態の登録画面）。写真なしのワンタップ記録 quickRevisit は廃止

  // ---- 都道府県 ----
  const PREFS47 = ['北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県', '茨城県', '栃木県', '群馬県',
    '埼玉県', '千葉県', '東京都', '神奈川県', '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県',
    '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県', '鳥取県', '島根県',
    '岡山県', '広島県', '山口県', '徳島県', '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県', '熊本県',
    '大分県', '宮崎県', '鹿児島県', '沖縄県'];
  // 「東京」「東京都渋谷区…」などの表記ゆれ → 正式名（該当なしは ''）
  const prefKey = (p) => normPref(p) || String(p || '').trim(); // v412: 絞り込みの都道府県（「東京」→「東京都」。47 に無い表記はそのまま）
  function normPref(p) {
    const t = String(p || '').replace(/^日本[、,]?\s*/, '').replace(/^〒?\d{3}-?\d{4}\s*/, '').trim();
    if (!t) return '';
    if (PREFS47.includes(t)) return t;
    return PREFS47.find(n => t.startsWith(n) || n.replace(/[都府県]$/, '') === t) || '';
  }
  // 都道府県の形（data/japan-prefs.json。国土数値情報を加工）。必要になったときに1回だけ読む
  let prefGeoPromise = null, prefGeoCache = null;
  function loadPrefGeo() {
    if (!prefGeoPromise) {
      prefGeoPromise = fetch('data/japan-prefs.json?v=' + String(Api.FILE_VERSION || '').replace(/^v/, ''))
        .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(g => {
          if (!g || !Array.isArray(g.prefs)) throw new Error('形式が違います');
          // 位置から県を判定するための Path2D（描画はしない）
          if (typeof Path2D !== 'undefined') g.prefs.forEach(p => { try { p.path = new Path2D(p.d); } catch { p.path = null; } });
          prefGeoCache = g;
          return g;
        });
      prefGeoPromise.catch(() => { prefGeoPromise = null; });
    }
    return prefGeoPromise;
  }
  let hitCtx = null;
  // 緯度経度 → 都道府県名（輪郭の中→だめなら一番近い県の代表点。日本の外は ''）
  function prefAt(geo, lat, lon) {
    if (!geo || !geo.proj || lat == null || lon == null || !isFinite(lat) || !isFinite(lon)) return '';
    if (lat < 20 || lat > 46.5 || lon < 122 || lon > 154) return '';
    const P = geo.proj;
    let la = lat, lo = lon;
    if (la < 28 && lo < 131) { lo += P.okinawa[0]; la += P.okinawa[1]; }
    const x = (lo - P.lon0) * P.k * P.s + P.dx, y = (P.lat1 - la) * P.s + P.dy;
    if (!hitCtx) { try { hitCtx = document.createElement('canvas').getContext('2d'); } catch { hitCtx = null; } }
    if (hitCtx) for (const p of geo.prefs) { if (p.path && hitCtx.isPointInPath(p.path, x, y)) return p.name; }
    let best = '', bd = Infinity;
    for (const p of geo.prefs) {
      const d = (p.c[0] - x) ** 2 + (p.c[1] - y) ** 2;
      if (d < bd) { bd = d; best = p.name; }
    }
    return bd < 60 * 60 ? best : ''; // 代表点から遠すぎる（海外など）は不明
  }
  const shopPref = (geo, s) => (s.country && s.country !== '日本') ? '' : (normPref(s.pref) || normPref(s.address) || prefAt(geo, s.lat, s.lon));

  // 県ごとの集計: Map(県名 → { shops, visits, wishTotal, wishDone })
  function conquestData(geo) {
    const m = new Map(PREFS47.map(n => [n, { shops: 0, visits: 0, wishTotal: 0, wishDone: 0 }]));
    for (const s of Store.shops()) {
      const p = shopPref(geo, s);
      if (!p || !m.has(p)) continue;
      const vc = Store.visitCount(s.id);
      if (!vc) continue;
      const e = m.get(p); e.shops++; e.visits += vc;
    }
    for (const w of Store.allWishes()) {
      const ds = w.doneShopId ? Store.getShop(w.doneShopId) : null;
      const p = (ds && shopPref(geo, ds)) || prefAt(geo, w.lat, w.lon);
      if (!p || !m.has(p)) continue;
      const e = m.get(p); e.wishTotal++; if (w.doneAt) e.wishDone++;
    }
    return m;
  }
  // 色の段階（行った店の数）: 0 / 1〜2 / 3〜9 / 10〜29 / 30〜
  const CQ_STEPS = [[0, '未訪問'], [1, '1〜2店'], [3, '3〜9店'], [10, '10〜29店'], [30, '30店〜']];
  const cqLevel = (n) => (n >= 30 ? 4 : n >= 10 ? 3 : n >= 3 ? 2 : n >= 1 ? 1 : 0);

  // ---- よく行く店（来店回数の多い順。メダルは上位3店） ----
  const MEDAL = (rank) => `<span class="rg-medal rg-m${rank}" aria-label="${rank}位">${rank}</span>`;
  // ---- よく食べたジャンル（訪問に付けた料理ジャンルの多い順。上位6つ。タップで「探す」をそのジャンルで絞る。v373〜） ----
  function renderGenreRank() {
    const box = $('#stat-genres');
    if (!box) return;
    const count = new Map();
    for (const v of Store.visits()) for (const g of (v.dishGenres || [])) count.set(g, (count.get(g) || 0) + 1);
    const rows = [...count.entries()].sort((a, b) => b[1] - a[1] || Api.DISH_GENRES.indexOf(a[0]) - Api.DISH_GENRES.indexOf(b[0])).slice(0, 6);
    if (!rows.length) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    const total = [...count.values()].reduce((s, n) => s + n, 0);
    const max = rows[0][1];
    box.innerHTML = `<h2>よく食べたジャンル</h2>` + rows.map(([g, n]) => `
      <button type="button" class="gr-row" data-g="${esc(g)}">
        <span class="gr-name">${esc(g)}</span>
        <span class="gr-n"><b>${n}</b>回 ・ ${Math.round(n / total * 100)}%</span>
        <span class="gr-bar"><i style="width:${Math.round(n / max * 100)}%"></i></span>
      </button>`).join('');
    box.classList.remove('hidden');
    box.querySelectorAll('.gr-row').forEach(b => b.addEventListener('click', () => {
      App.switchTab('list'); // enterListTab で条件が空になってから入れる
      setListMode(false);
      $('#flt-dish-genre').value = b.dataset.g;
      // v388〜 料理のジャンルは写真に付いているので、お店の一覧ではなく写真モードで開く
      listResultMode = 'photo';
      document.querySelectorAll('#list-mode-segs .vl-seg').forEach(x => x.classList.toggle('on', x.dataset.m === 'photo'));
      renderList();
    }));
  }

  function renderRegulars() {
    const box = $('#stat-regulars');
    if (!box) return;
    const rows = Store.shops().map(s => ({ s, n: Store.visitCount(s.id), last: Store.lastVisitDate(s.id) }))
      .filter(x => x.n > 0)
      .sort((a, b) => b.n - a.n || new Date(b.last || 0) - new Date(a.last || 0))
      .slice(0, 10);
    box.innerHTML = `<h2>よく行く店</h2>`
      + (rows.length ? `<ol class="rg-list">${rows.map((x, i) => `
          <li class="rg-row" data-id="${esc(x.s.id)}">
            ${i < 3 ? MEDAL(i + 1) : `<span class="rg-rank">${i + 1}</span>`}
            <button type="button" class="rg-main">
              <span class="rg-name">${esc(x.s.name)}</span>
              <span class="rg-sub">${esc([normPref(x.s.pref) || x.s.pref, x.s.city].filter(Boolean).join(' '))}${x.last ? `${x.s.pref || x.s.city ? '・' : ''}前回 ${esc(relTime(x.last))}` : ''}</span>
            </button>
            <span class="rg-side">
              <span class="rg-count"><b>${x.n}</b>回</span>
              <button type="button" class="btn small rg-again" aria-label="${esc(x.s.name)}にまた来た">＋また来た</button>
            </span>
          </li>`).join('')}</ol>`
        : emptyBox(EMPTY_IC_FORK, '記録した店が、来店回数の多い順に並びます'));
    box.querySelectorAll('.rg-row').forEach(li => {
      const id = li.dataset.id;
      li.querySelector('.rg-main').addEventListener('click', () => showShop(id));
      li.querySelector('.rg-again').addEventListener('click', () => openRegisterFor(id));
    });
  }

  // ---- 行きたい店の達成度 ----
  function wishProgressHtml(pg) {
    return `<div class="wp-box">
        <div class="wp-num"><b>${pg.done}</b><span> / ${pg.total} 店</span></div>
        <div class="wp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pg.rate}"><span style="width:${pg.rate}%"></span></div>
        <div class="wp-rate">${pg.rate}%</div>
      </div>`;
  }
  function renderWishCard() {
    const box = $('#stat-wish');
    if (!box) return;
    const pg = Store.wishProgress();
    const recent = Store.doneWishes().sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 3);
    box.innerHTML = `<h2>${IC_BOOKMARK} 行きたい店の達成度</h2>`
      + (pg.total ? wishProgressHtml(pg)
        + (recent.length ? `<div class="wp-recent">${recent.map(w => `<div class="wp-ritem">${IC_CHECK} ${esc(w.name || '')}<span>${esc(fmtDate(new Date(w.doneAt).toISOString()))}</span></div>`).join('')}</div>` : '')
        + `<button type="button" class="btn small wp-open">行きたい店の一覧</button>`
        : emptyBox(EMPTY_IC_CHECK, '行きたい店に行けた割合がここに出ます')); // v375〜 他の空の状態と同じ部品
    const b = box.querySelector('.wp-open');
    if (b) b.addEventListener('click', openWishlist);
  }

  // ---- 制覇マップ（都道府県の塗り分け） ----
  async function renderConquest() {
    const box = $('#stat-conquest');
    if (!box) return;
    let geo = null;
    try { geo = await loadPrefGeo(); } catch { geo = null; }
    const data = conquestData(geo);
    const visited = [...data.values()].filter(e => e.shops > 0).length;
    const pn = $('#stat-pref-n'); if (pn) pn.textContent = visited; // 上の数字カードと揃える
    const pg = Store.wishProgress();
    const svg = geo ? `<svg class="cq-svg" viewBox="${geo.viewBox.join(' ')}" role="img" aria-label="都道府県の制覇マップ（${visited}/47）">
        ${geo.prefs.map(p => { const e = data.get(p.name) || { shops: 0 }; return `<path class="cq-l${cqLevel(e.shops)}" data-pref="${esc(p.name)}" d="${p.d}"><title>${esc(p.name)} ${e.shops}店</title></path>`; }).join('')}
        <rect class="cq-okibox" x="${geo.okinawaBox[0]}" y="${geo.okinawaBox[1]}" width="${geo.okinawaBox[2]}" height="${geo.okinawaBox[3]}" rx="6"/>
      </svg>` : '<p class="hint">地図を読み込めませんでした。通信できる場所で開き直してください。</p>';
    const rows = [...data.entries()].filter(([, e]) => e.shops || e.wishTotal)
      .sort((a, b) => b[1].shops - a[1].shops || b[1].visits - a[1].visits || PREFS47.indexOf(a[0]) - PREFS47.indexOf(b[0]));
    box.innerHTML = `<h2>制覇マップ</h2>
      <div class="cq-head">
        <div class="cq-big"><b>${visited}</b><span>/47 都道府県</span></div>
        ${pg.total ? `<div class="cq-wish">行きたい店 <b>${pg.done}/${pg.total}</b> 達成</div>` : ''}
      </div>
      <div class="cq-map">${svg}</div>
      <div class="cq-legend">${CQ_STEPS.map(([, l], i) => `<span><i class="cq-sw cq-l${i}"></i>${l}</span>`).join('')}</div>
      ${rows.length ? `<div class="cq-list">${rows.map(([name, e]) => `
        <button type="button" class="cq-row" data-pref="${esc(name)}">
          <i class="cq-sw cq-l${cqLevel(e.shops)}"></i>
          <span class="cq-name">${esc(name)}</span>
          <span class="cq-n">${e.shops}店<small>・${e.visits}回</small></span>
          <span class="cq-w">${e.wishTotal ? `行きたい ${e.wishDone}/${e.wishTotal}` : ''}</span>
        </button>`).join('')}</div>` : emptyBox('', '店を記録すると、行った都道府県が塗られていきます')}
      ${geo ? `<p class="cq-src">地図: <a href="${esc(geo.attributionUrl)}" target="_blank" rel="noopener">国土数値情報（行政区域データ）</a>を加工して作成（CC BY 4.0）</p>` : ''}`;
    const open = (name) => openPrefShops(name, geo);
    box.querySelectorAll('.cq-row').forEach(b => b.addEventListener('click', () => open(b.dataset.pref)));
    box.querySelectorAll('.cq-svg path').forEach(p => p.addEventListener('click', () => {
      const e = data.get(p.dataset.pref);
      if (e && (e.shops || e.wishTotal)) open(p.dataset.pref);
      else App.toast(`${p.dataset.pref}はまだ記録がありません`);
    }));
  }
  // ある県で行った店と行きたい店の一覧
  function openPrefShops(pref, geo) {
    const shops = Store.shops().filter(s => Store.visitCount(s.id) && shopPref(geo, s) === pref)
      .sort((a, b) => Store.visitCount(b.id) - Store.visitCount(a.id));
    const wishes = Store.allWishes().filter(w => {
      const ds = w.doneShopId ? Store.getShop(w.doneShopId) : null;
      return ((ds && shopPref(geo, ds)) || prefAt(geo, w.lat, w.lon)) === pref;
    });
    const wd = wishes.filter(w => w.doneAt).length;
    const body = $('#modal-body');
    modalShopId = null;
    body.innerHTML = `<h2>${esc(pref)}</h2>
      <div class="cq-mhead">${shops.length}店に行きました${wishes.length ? `・行きたい店 ${wd}/${wishes.length} 達成` : ''}</div>
      ${shops.map(s => `<button type="button" class="cq-mrow" data-id="${esc(s.id)}">
          <span class="cq-mname">${esc(s.name)}</span>
          <span class="cq-msub">${esc(s.city || '')}${Store.lastVisitDate(s.id) ? '・前回 ' + esc(relTime(Store.lastVisitDate(s.id))) : ''}</span>
          <span class="cq-mn">${Store.visitCount(s.id)}回</span></button>`).join('')}
      ${wishes.length ? `<h3 class="cq-mh3">${IC_BOOKMARK} 行きたい店</h3>${wishes.map(w => `<div class="cq-mrow cq-mwish${w.doneAt ? ' done' : ''}">
          <span class="cq-mname">${w.doneAt ? IC_CHECK + ' ' : ''}${esc(w.name || '')}</span>
          <span class="cq-msub">${w.doneAt ? esc(fmtDate(new Date(w.doneAt).toISOString())) + ' に達成' : 'まだ'}</span></div>`).join('')}` : ''}`;
    body.querySelectorAll('button.cq-mrow').forEach(b => b.addEventListener('click', () => showShop(b.dataset.id)));
    $('#modal').classList.remove('modal-full');
    $('#modal').classList.remove('hidden');
  }

  // ---- 記録カード（会員証）を画像にして共有 ----
  // canvas で 1080×1350 の画像を作り、端末の共有シート（X・LINE・写真に保存など）へ渡す
  const CARD_FONT = '-apple-system, BlinkMacSystemFont, "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Meiryo", "Noto Sans CJK JP", sans-serif';
  async function buildRecordCard() {
    let geo = null;
    try { geo = await loadPrefGeo(); } catch { geo = null; }
    const p = Store.getProfile();
    const shops = Store.shops();
    const visits = Store.visits();
    const data = conquestData(geo);
    const visited = [...data.values()].filter(e => e.shops > 0).length;
    const pg = Store.wishProgress();
    const top = shops.map(s => ({ s, n: Store.visitCount(s.id) })).filter(x => x.n > 0)
      .sort((a, b) => b.n - a.n).slice(0, 3);
    const first = visits.map(v => new Date(v.datetime).getTime()).filter(t => t && !isNaN(t)).sort((a, b) => a - b)[0];

    const W = 1080, H = 1350;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch { /* noop */ }
    const F = (w, px) => `${w} ${px}px ${CARD_FONT}`;
    const fit = (text, max, w, px) => { let t = String(text || ''); g.font = F(w, px); while (t.length > 1 && g.measureText(t).width > max) t = t.slice(0, -2) + '…'; return t; };
    // 地: 生成りの紙＋上部にテラコッタの帯
    g.fillStyle = '#F5F3EC'; g.fillRect(0, 0, W, H); // 下地（--field）
    g.fillStyle = '#C6613F'; g.fillRect(0, 0, W, 300); // v375〜 グラデーションをやめアクセント1色（デザインシステム）
    g.fillStyle = '#FFFFFF';
    g.font = F(800, 64); g.textBaseline = 'alphabetic'; g.fillText('BITEMAP', 72, 128);
    g.font = F(600, 30); g.globalAlpha = 0.85; g.fillText('グルメ記録 会員証', 72, 180); g.globalAlpha = 1;
    // アバター
    const ax = W - 72 - 150, ay = 70;
    g.save(); g.beginPath(); g.arc(ax + 75, ay + 75, 75, 0, Math.PI * 2); g.closePath();
    g.fillStyle = '#F6EAE4'; g.fill(); g.clip();
    if (p.avatar && /^data:image\//.test(p.avatar)) {
      try {
        const im = new Image(); im.src = p.avatar; await im.decode();
        const sz = Math.min(im.width, im.height);
        g.drawImage(im, (im.width - sz) / 2, (im.height - sz) / 2, sz, sz, ax, ay, 150, 150);
      } catch { /* 画像が読めなければ無地 */ }
    } else { g.fillStyle = '#C6613F'; g.font = F(800, 70); g.textAlign = 'center'; g.fillText((p.name || 'B').slice(0, 1), ax + 75, ay + 100); g.textAlign = 'left'; }
    g.restore();
    g.lineWidth = 6; g.strokeStyle = '#FFFFFF'; g.beginPath(); g.arc(ax + 75, ay + 75, 75, 0, Math.PI * 2); g.stroke();
    // 名前
    g.fillStyle = '#1F1E1D';
    g.font = F(800, 58); g.fillText(fit(p.name || 'BITEMAP', 900, 800, 58), 72, 390);
    g.fillStyle = '#706F68'; g.font = F(500, 30);
    g.fillText([p.username ? '@' + p.username : '', first ? new Date(first).getFullYear() + '年から記録' : ''].filter(Boolean).join('　'), 72, 440);
    // 数字（4つ）
    const stats = [[String(shops.length), '店'], [String(visits.length), '回 来店'], [visited + '/47', '都道府県'], [pg.total ? `${pg.done}/${pg.total}` : '－', '行きたい達成']];
    const cw = (W - 144) / 4;
    stats.forEach(([v, l], i) => {
      const x = 72 + cw * i;
      g.fillStyle = '#FFFFFF'; roundRect(g, x + 6, 490, cw - 12, 170, 39); g.fill();
      g.strokeStyle = '#EAE8DF'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#C6613F'; g.textAlign = 'center';
      g.font = F(800, v.length > 5 ? 46 : 60); g.fillText(v, x + cw / 2, 590);
      g.fillStyle = '#706F68'; g.font = F(600, 26); g.fillText(l, x + cw / 2, 636);
      g.textAlign = 'left';
    });
    // 制覇マップ（左下）
    if (geo && typeof Path2D !== 'undefined') {
      const [, , vw, vh] = geo.viewBox;
      const box = { x: 40, y: 700, w: 560, h: 560 };
      const sc = Math.min(box.w / vw, box.h / vh);
      g.save();
      g.translate(box.x + (box.w - vw * sc) / 2, box.y + (box.h - vh * sc) / 2);
      g.scale(sc, sc);
      const FILL = ['#ECE6DC', '#F3C9B0', '#E59A72', '#D06A43', '#9E4425'];
      for (const pr of geo.prefs) {
        const e = data.get(pr.name) || { shops: 0 };
        const path = pr.path || new Path2D(pr.d);
        g.fillStyle = FILL[cqLevel(e.shops)]; g.fill(path);
        g.strokeStyle = '#F5F3EC'; g.lineWidth = 1.6 / sc; g.stroke(path);
      }
      const ob = geo.okinawaBox; g.strokeStyle = '#CFC6B8'; g.lineWidth = 2 / sc; g.strokeRect(ob[0], ob[1], ob[2], ob[3]);
      g.restore();
    }
    // よく行く店（右下）
    const rx = 630;
    g.fillStyle = '#1F1E1D'; g.font = F(800, 34); g.fillText('よく行く店', rx, 760);
    const MC = ['#E2B33C', '#B9BCC2', '#C98A55'];
    if (!top.length) { g.fillStyle = '#706F68'; g.font = F(500, 26); g.fillText('まだ記録がありません', rx, 820); }
    top.forEach((x, i) => {
      const y = 830 + i * 120;
      g.fillStyle = MC[i]; g.beginPath(); g.arc(rx + 26, y - 10, 26, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#FFFFFF'; g.font = F(800, 28); g.textAlign = 'center'; g.fillText(String(i + 1), rx + 26, y);
      g.textAlign = 'left';
      g.fillStyle = '#1F1E1D'; g.fillText(fit(x.s.name, 330, 700, 30), rx + 68, y - 6);
      g.fillStyle = '#706F68'; g.font = F(500, 24); g.fillText(`${x.n}回`, rx + 68, y + 30);
    });
    // フッター
    g.fillStyle = '#706F68'; g.font = F(500, 22);
    g.fillText(fit(location.host + location.pathname.replace(/index\.html$/, ''), 640, 500, 22), 72, H - 40);
    if (geo) { g.textAlign = 'right'; g.font = F(400, 18); g.fillText('地図: 国土数値情報を加工', W - 72, H - 40); g.textAlign = 'left'; }
    return new Promise((resolve, reject) => c.toBlob(b => (b ? resolve(b) : reject(new Error('画像を作れませんでした'))), 'image/png'));
  }
  // 共有シートへ画像を渡す（非対応なら表示して保存してもらう）。記録カードと今年のまとめで共用（v364〜）
  async function shareImageBlob(blob, filename, text, title) {
    const file = new File([blob], filename, { type: 'image/png' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const url = URL.createObjectURL(blob);
    const ov = document.createElement('div');
    ov.className = 'modal share-modal';
    ov.innerHTML = `<div class="modal-box rc-box">
        <button type="button" class="modal-close" aria-label="閉じる">${IC_X}</button>
        <h2 class="sh-title">${esc(title)}</h2>
        <img class="rc-img" alt="${esc(title)}" src="${url}">
        <p class="sh-note">長押しでも保存できます</p>
        <div class="sh-actions">
          <a class="btn primary small" href="${url}" download="${esc(filename)}">画像を保存</a>
          <a class="btn small" href="https://x.com/intent/post?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">Xに投稿（画像は保存して添付）</a>
        </div>
      </div>`;
    const close = () => { ov.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    ov.querySelector('.modal-close').addEventListener('click', close);
    document.body.appendChild(ov);
  }

  // ---- 今年のまとめ（v364〜）: 統計の「もっと見る」に出すカードと、共有用の画像 ----
  function yearSummary(year) {
    const y = year || new Date().getFullYear();
    const visits = Store.visits().filter(v => new Date(v.datetime).getFullYear() === y);
    const allVisits = Store.visits();
    const byShop = new Map();
    for (const v of visits) byShop.set(v.shopId, (byShop.get(v.shopId) || 0) + 1);
    const shops = [...byShop.keys()].map(id => Store.getShop(id)).filter(Boolean);
    const firstYear = new Map(); // 店ごとの初訪問の年
    for (const v of allVisits) { const fy = new Date(v.datetime).getFullYear(); if (!firstYear.has(v.shopId) || fy < firstYear.get(v.shopId)) firstYear.set(v.shopId, fy); }
    const newShops = shops.filter(s => firstYear.get(s.id) === y).length;
    const top = shops.map(s => ({ s, n: byShop.get(s.id) })).sort((a, b) => b.n - a.n).slice(0, 3);
    const rated = shops.map(s => { const rs = visits.filter(v => v.shopId === s.id && (v.rating || 0) > 0).map(v => v.rating); return { s, avg: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : 0, n: rs.length }; })
      .filter(x => x.avg > 0).sort((a, b) => b.avg - a.avg || b.n - a.n).slice(0, 3);
    const gCount = new Map();
    for (const v of visits) for (const g of (v.dishGenres || [])) gCount.set(g, (gCount.get(g) || 0) + 1);
    const genres = [...gCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    const prefs = new Set(shops.map(s => shopPref(prefGeoCache, s) || s.pref).filter(Boolean));
    return { year: y, visits: visits.length, shops: shops.length, newShops, top, rated, genres, prefs: prefs.size };
  }
  let yearSel = 0; // まとめで見ている年（訪問のある年だけ ‹ › で切り替え。v365〜）
  function renderYearCard() {
    const box = $('#stat-year');
    if (!box) return;
    const years = [...new Set(Store.visits().map(v => new Date(v.datetime).getFullYear()).filter(y => y > 1970))].sort((a, b) => b - a);
    if (!years.length) { box.classList.add('hidden'); return; }
    const thisYear = new Date().getFullYear();
    if (!years.includes(yearSel)) yearSel = years.includes(thisYear) ? thisYear : years[0];
    const d = yearSummary(yearSel);
    const i = years.indexOf(yearSel);
    box.classList.remove('hidden');
    const li = (t, v) => `<div class="yc-row"><span>${t}</span><b>${v}</b></div>`;
    // v383〜 店名はタップで店の詳細へ（.yc-shop）
    const shopsLi = (t, arr, tail) => `<div class="yc-row"><span>${t}</span><b>${arr.map(x => `<button type="button" class="yc-shop" data-id="${esc(x.s.id)}">${esc(x.s.name)}</button>${esc(tail(x))}`).join('、')}</b></div>`;
    const nav = (cls, label, on) => years.length > 1 ? `<button type="button" class="yc-nav ${cls}" aria-label="${label}"${on ? '' : ' disabled'}>${cls === 'yc-prev' ? '‹' : '›'}</button>` : '';
    box.innerHTML = `
      <div class="yc-head"><div class="yc-title">${nav('yc-prev', '前の年', i < years.length - 1)}<b>${d.year}年のまとめ</b>${nav('yc-next', '次の年', i > 0)}</div><button type="button" class="btn small yc-share">${IC_SHARE_S} 画像で共有</button></div>
      <div class="yc-nums">
        <div><b>${d.shops}</b><span>店</span></div><div><b>${d.visits}</b><span>回</span></div><div><b>${d.newShops}</b><span>新しい店</span></div><div><b>${d.prefs}</b><span>都道府県</span></div>
      </div>
      ${d.top.length ? shopsLi('よく行った', d.top, x => `（${x.n}回）`) : ''}
      ${d.rated.length ? shopsLi('★が高かった', d.rated, x => ` ${fmtR(x.avg)}`) : ''}
      ${d.genres.length ? li('よく食べた', esc(d.genres.map(([g, n]) => `${g} ${n}回`).join('、'))) : ''}`;
    box.querySelectorAll('.yc-shop').forEach(b => b.addEventListener('click', () => showShop(b.dataset.id))); // v383〜
    const prev = box.querySelector('.yc-prev'), next = box.querySelector('.yc-next');
    if (prev) prev.addEventListener('click', () => { yearSel = years[i + 1]; renderYearCard(); });
    if (next) next.addEventListener('click', () => { yearSel = years[i - 1]; renderYearCard(); });
    box.querySelector('.yc-share').addEventListener('click', async () => {
      App.toast('画像を作成中…', 1500);
      let blob;
      try { blob = await buildYearCard(d); } catch (e) { App.toast('' + (e && e.message || '画像を作れませんでした')); return; }
      shareImageBlob(blob, `bitemap-${d.year}.png`, `${d.year}年は ${d.shops}店・${d.visits}回 #BITEMAP`, `${d.year}年のまとめ`);
    });
  }
  async function buildYearCard(d) {
    const W = 1080, H = 1350;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch { /* noop */ }
    const F = (w, px) => `${w} ${px}px ${CARD_FONT}`;
    const fit = (text, max, w, px) => { let t = String(text || ''); g.font = F(w, px); while (t.length > 1 && g.measureText(t).width > max) t = t.slice(0, -2) + '…'; return t; };
    g.fillStyle = '#F5F3EC'; g.fillRect(0, 0, W, H); // 下地（--field）
    g.fillStyle = '#C6613F'; g.fillRect(0, 0, W, 300); // v375〜 グラデーションをやめアクセント1色（デザインシステム）
    g.fillStyle = '#FFFFFF'; g.font = F(800, 96); g.fillText(String(d.year), 72, 150);
    g.font = F(600, 34); g.globalAlpha = 0.85; g.fillText(`BITEMAP　${d.year === new Date().getFullYear() ? '今年' : d.year + '年'}のまとめ`, 72, 215); g.globalAlpha = 1;
    const p = Store.getProfile();
    g.fillStyle = '#1F1E1D'; g.font = F(800, 44); g.fillText(fit(p.name || 'BITEMAP', 936, 800, 44), 72, 380);
    const stats = [[String(d.shops), '店'], [String(d.visits), '回 来店'], [String(d.newShops), '新しい店'], [String(d.prefs), '都道府県']];
    const cw = (W - 144) / 4;
    stats.forEach(([v, l], i) => {
      const x = 72 + cw * i;
      g.fillStyle = '#FFFFFF'; roundRect(g, x + 6, 430, cw - 12, 170, 39); g.fill();
      g.strokeStyle = '#EAE8DF'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#C6613F'; g.textAlign = 'center';
      g.font = F(800, v.length > 4 ? 46 : 60); g.fillText(v, x + cw / 2, 530);
      g.fillStyle = '#706F68'; g.font = F(600, 26); g.fillText(l, x + cw / 2, 576);
      g.textAlign = 'left';
    });
    const section = (title, rows, x, y, w) => {
      g.fillStyle = '#1F1E1D'; g.font = F(800, 32); g.fillText(title, x, y);
      if (!rows.length) { g.fillStyle = '#706F68'; g.font = F(500, 24); g.fillText('－', x, y + 54); return; }
      rows.forEach((r, i) => {
        const yy = y + 52 + i * 52; // 行の基線（3行で 1 区画 ≒ 210px に収める）
        g.fillStyle = ['#E2B33C', '#B9BCC2', '#C98A55'][i] || '#DDD'; g.beginPath(); g.arc(x + 17, yy - 9, 17, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#FFFFFF'; g.font = F(800, 20); g.textAlign = 'center'; g.fillText(String(i + 1), x + 17, yy - 2); g.textAlign = 'left';
        g.fillStyle = '#1F1E1D'; g.fillText(fit(r[0], w - 180, 700, 28), x + 50, yy - 2);
        g.fillStyle = '#706F68'; g.font = F(600, 24); g.textAlign = 'right'; g.fillText(r[1], x + w, yy - 2); g.textAlign = 'left';
      });
    };
    section('よく行った店', d.top.map(x => [x.s.name, `${x.n}回`]), 72, 690, 936);
    section('★が高かった店', d.rated.map(x => [x.s.name, `★${fmtR(x.avg)}`]), 72, 905, 936);
    section('よく食べた', d.genres.map(([gn, n]) => [gn, `${n}回`]), 72, 1120, 936);
    g.fillStyle = '#706F68'; g.font = F(500, 22);
    g.fillText(fit(location.host + location.pathname.replace(/index\.html$/, ''), 640, 500, 22), 72, H - 28);
    return new Promise((resolve, reject) => c.toBlob(b => (b ? resolve(b) : reject(new Error('画像を作れませんでした'))), 'image/png'));
  }
  // 店のまとめの画像（v381〜）: 1080×1350。帯に店名・駅 県 市、あなた／みんな／訪問のタイル、写真（1枚目は大きく、2〜4枚目は下に3つ）
  async function buildShopCard(shopId) {
    const s = Store.getShop(shopId);
    if (!s) throw new Error('店がありません');
    const vs = Store.visitsOf(shopId);
    const vById = new Map(vs.map(x => [x.id, x]));
    const t = (p) => { const x = vById.get(p.visitId); return (x && x.datetime) ? new Date(x.datetime).getTime() : (p.createdAt || 0); };
    const photos = (await Store.allPhotos()).filter(p => p.shopId === shopId).sort((a, b) => t(b) - t(a) || (b.createdAt || 0) - (a.createdAt || 0));
    const W = 1080, H = 1350;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch { /* noop */ }
    const F = (w, px) => `${w} ${px}px ${CARD_FONT}`;
    const fit = (text, max, w, px) => { let x = String(text || ''); g.font = F(w, px); while (x.length > 1 && g.measureText(x).width > max) x = x.slice(0, -2) + '…'; return x; };
    g.fillStyle = '#F5F3EC'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#C6613F'; g.fillRect(0, 0, W, 240);
    g.fillStyle = '#FFFFFF'; g.font = F(800, 64); g.fillText(fit(s.name, 936, 800, 64), 72, 120);
    const loc = [s.station, [s.pref, s.city].filter(Boolean).join(' '), shopLabelGenre(s)].filter(Boolean).join(' ・ ');
    g.font = F(600, 30); g.globalAlpha = 0.85; g.fillText(fit(loc, 936, 600, 30), 72, 185); g.globalAlpha = 1;
    const pair = ratingPair({ name: s.name, lat: s.lat, lon: s.lon });
    const myAvg = Store.avgRating(shopId) || 0;
    const stats = [
      myAvg ? [fmtR(myAvg), 'あなた', true] : null,
      pair.conf !== 'none' ? [fmtR(pair.overall), 'みんな', true] : null,
      vs.length ? [String(vs.length), '回 来店', false] : null,
    ].filter(Boolean);
    const cw = (W - 144) / Math.max(1, stats.length);
    stats.forEach(([val, l, star], i) => {
      const x = 72 + cw * i;
      g.fillStyle = '#FFFFFF'; roundRect(g, x + 6, 290, cw - 12, 150, 39); g.fill();
      g.strokeStyle = '#EAE8DF'; g.lineWidth = 2; g.stroke();
      g.fillStyle = star ? '#1F1E1D' : '#C6613F'; g.textAlign = 'center';
      g.font = F(800, 56); g.fillText((star ? '★' : '') + val, x + cw / 2, 375);
      g.fillStyle = '#706F68'; g.font = F(600, 24); g.fillText(l, x + cw / 2, 418);
      g.textAlign = 'left';
    });
    // 写真: 1枚目は全幅、2〜4枚目は下に3つ。読めない写真は飛ばす
    const imgs = [];
    for (const ph of photos) {
      if (imgs.length >= 4) break;
      try {
        const u = await fullPhotoUrl(ph); if (!u) continue;
        imgs.push(await new Promise((res, rej) => { const img = new Image(); if (!/^blob:|^data:/.test(u) && !u.startsWith(location.origin)) img.crossOrigin = 'anonymous'; img.onload = () => res(img); img.onerror = () => rej(new Error('x')); img.src = u; }));
      } catch { /* noop */ }
    }
    if (!imgs.length) throw new Error('写真がありません');
    const cover = (img, x, y, w, h) => {
      g.save(); roundRect(g, x, y, w, h, 39); g.clip();
      const r = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * r, dh = img.naturalHeight * r;
      g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
      g.restore();
    };
    const y0 = stats.length ? 490 : 290;
    const bigH = imgs.length > 1 ? 460 : 800;
    cover(imgs[0], 72, y0, 936, bigH);
    const gap = 15, cell = (936 - gap * 2) / 3;
    imgs.slice(1).forEach((img, i) => cover(img, 72 + i * (cell + gap), y0 + bigH + gap, cell, cell));
    g.fillStyle = '#C6613F'; g.font = F(800, 36); g.textAlign = 'right'; g.fillText('BITEMAP', W - 72, H - 28); g.textAlign = 'left';
    g.fillStyle = '#706F68'; g.font = F(500, 22);
    g.fillText(fit(location.host + location.pathname.replace(/index\.html$/, ''), 640, 500, 22), 72, H - 28);
    return new Promise((resolve, reject) => c.toBlob(b => (b ? resolve(b) : reject(new Error('画像を作れませんでした'))), 'image/png'));
  }
  // 店の共有（v381〜。店舗の詳細・店シート）: 写真があれば「店のまとめ（画像）／文字だけ」、無ければ文字だけ
  async function shareShop(shopId, text) {
    const s = Store.getShop(shopId);
    if (!s) return;
    const shareText = async () => {
      if (navigator.share) { navigator.share({ title: s.name, text }).catch(() => {}); return; }
      try { await navigator.clipboard.writeText(text); App.toast('店の情報をコピーしました'); } catch { /* noop */ }
    };
    const hasPhoto = (await Store.allPhotos()).some(p => p.shopId === shopId);
    if (!hasPhoto) { await shareText(); return; }
    openActionSheet([
      { label: '店のまとめ（画像）', onClick: async () => {
        App.toast('画像を作成中…', 1500);
        let blob;
        try { blob = await buildShopCard(shopId); } catch (e) { console.warn('店のまとめを作れませんでした（文字で共有）:', e); await shareText(); return; }
        await shareImageBlob(blob, 'bitemap-shop.png', text, s.name || '店のまとめ');
      } },
      { label: '文字だけ', onClick: shareText },
    ]);
  }
  // 月の振り返りの画像（v380〜）: 1080×1350。年のまとめと同じ帯・名前・数のタイル。その下にその月の写真（最大6枚、3列）、写真が無ければよく行った店
  async function buildMonthCard(d) {
    const W = 1080, H = 1350;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch { /* noop */ }
    const F = (w, px) => `${w} ${px}px ${CARD_FONT}`;
    const fit = (text, max, w, px) => { let t = String(text || ''); g.font = F(w, px); while (t.length > 1 && g.measureText(t).width > max) t = t.slice(0, -2) + '…'; return t; };
    g.fillStyle = '#F5F3EC'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#C6613F'; g.fillRect(0, 0, W, 300);
    g.fillStyle = '#FFFFFF'; g.font = F(800, 96); g.fillText(`${d.month}月`, 72, 150);
    g.font = F(600, 34); g.globalAlpha = 0.85; g.fillText(`BITEMAP　${d.year}年${d.month}月の振り返り`, 72, 215); g.globalAlpha = 1;
    const p = Store.getProfile();
    g.fillStyle = '#1F1E1D'; g.font = F(800, 44); g.fillText(fit(p.name || 'BITEMAP', 936, 800, 44), 72, 380);
    const stats = [[String(d.shops), '店'], [String(d.visits), '回 来店'], [String(d.newShops), '新しい店']];
    const cw = (W - 144) / 3;
    stats.forEach(([val, l], i) => {
      const x = 72 + cw * i;
      g.fillStyle = '#FFFFFF'; roundRect(g, x + 6, 430, cw - 12, 170, 39); g.fill();
      g.strokeStyle = '#EAE8DF'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#C6613F'; g.textAlign = 'center';
      g.font = F(800, val.length > 4 ? 46 : 60); g.fillText(val, x + cw / 2, 530);
      g.fillStyle = '#706F68'; g.font = F(600, 26); g.fillText(l, x + cw / 2, 576);
      g.textAlign = 'left';
    });
    // 写真: 新しい順に6枚まで。読めない写真（他端末の写真の CORS など）は飛ばす
    const imgs = [];
    for (const ph of d.photos || []) {
      if (imgs.length >= 6) break;
      try {
        const u = await fullPhotoUrl(ph); if (!u) continue;
        imgs.push(await new Promise((res, rej) => { const img = new Image(); if (!/^blob:|^data:/.test(u) && !u.startsWith(location.origin)) img.crossOrigin = 'anonymous'; img.onload = () => res(img); img.onerror = () => rej(new Error('x')); img.src = u; }));
      } catch { /* 読めない写真は飛ばす */ }
    }
    const gap = 15, cell = (936 - gap * 2) / 3;
    imgs.forEach((img, i) => {
      const x = 72 + (i % 3) * (cell + gap), y = 650 + Math.floor(i / 3) * (cell + gap);
      g.save(); roundRect(g, x, y, cell, cell, 39); g.clip();
      const r = Math.max(cell / img.naturalWidth, cell / img.naturalHeight);
      const dw = img.naturalWidth * r, dh = img.naturalHeight * r;
      g.drawImage(img, x + (cell - dw) / 2, y + (cell - dh) / 2, dw, dh);
      g.restore();
    });
    // よく行った店（写真が1行以下のとき、その下。2行なら入らないので出さない）
    const rows = Math.ceil(imgs.length / 3);
    if (rows < 2 && (d.top || []).length) {
      const y0 = rows ? 1030 : 690;
      g.fillStyle = '#1F1E1D'; g.font = F(800, 32); g.fillText('よく行った店', 72, y0);
      d.top.forEach((r, i) => {
        const yy = y0 + 52 + i * 52;
        g.fillStyle = ['#E2B33C', '#B9BCC2', '#C98A55'][i] || '#DDD'; g.beginPath(); g.arc(89, yy - 9, 17, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#FFFFFF'; g.font = F(800, 20); g.textAlign = 'center'; g.fillText(String(i + 1), 89, yy - 2); g.textAlign = 'left';
        g.fillStyle = '#1F1E1D'; g.font = F(700, 28); g.fillText(fit(r.s.name, 756, 700, 28), 122, yy - 2);
        g.fillStyle = '#706F68'; g.font = F(600, 24); g.textAlign = 'right'; g.fillText(`${r.n}回`, 1008, yy - 2); g.textAlign = 'left';
      });
    }
    g.fillStyle = '#706F68'; g.font = F(500, 22);
    g.fillText(fit(location.host + location.pathname.replace(/index\.html$/, ''), 640, 500, 22), 72, H - 28);
    return new Promise((resolve, reject) => c.toBlob(b => (b ? resolve(b) : reject(new Error('画像を作れませんでした'))), 'image/png'));
  }
  // 使い方（v380〜）: 設定→ヘルプ「使い方を見る」。今の画面（ホーム／探す／記録／地図／マイページ）に合わせた短い説明。初回の「ようこそ」は別
  function showHelp() {
    const sect = (ic, title, lines) => `<div class="hp-sect"><span class="hp-ic">${ic}</span><div class="hp-body"><b>${title}</b>${lines.map(l => `<div class="hp-line">${l}</div>`).join('')}</div></div>`;
    const html = `
      ${sect(IC_PLUS, '記録', ['写真を撮る／写真から選ぶ → 店名・ジャンル・★を付けて「記録する」', '過去の写真は「まとめて取り込む」（日付と場所で訪問にまとめる）', '書きかけは「下書き」で残せる（記録の画面の上の「下書き N 件」から続きを書く）', '写真なしで記録、行きたい店に入れる もここから'])}
      ${sect(IC_SEARCH, '探す', ['発見: ジャンルと駅から写真を見る。検索: 店名・駅・ジャンルで探し、「絞り込み」で★・都道府県・並び替え', '「お店／写真」で見方を切り替え。写真は「選択」か長押しでまとめて移す・削除', '駅名で検索すると、その駅の店を地図で見られる'])}
      ${sect(IC_MAP, '地図', ['ピンの色は評価（★1 灰 → ★5 赤）。金の★は、自分か味の合う人が ★4.5 以上を付けた店', 'ピンをタップで店シート。つまみを引き上げると店の詳細', '「＋」か長押しで行きたい店を追加。しおりで行きたい店だけ表示'])}
      ${sect(svgIc('ic', '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>'), 'マイページ', ['写真: 店ごとのアルバム（上の欄で絞り込み）', '統計: 年のまとめ・月の振り返り・よく食べたジャンル・制覇マップ。「画像で共有」で画像に', '行きたい: 行きたい N／行けた M。「記録する」でそのまま登録へ'])}
      ${sect(svgIc('ic', '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'), 'ホーム', ['ログインしてフォローすると、その人の投稿が並ぶ（おすすめ／最新）', '上から引っ張ると最新の記録と写真を取り込む'])}
      ${sect(IC_MORE, '店の詳細と記録', ['店名の下のタイル: 経路／また来た／共有／その他（地図で見る・店の情報を編集・削除）', '記録の「…」で編集・写真の付け替え・削除。削除は5秒のあいだ「元に戻す」で戻せる'])}
      ${sect(IC_SHARE_S, 'バックアップ', ['記録は端末に保存。週に1回、端末内に自動バックアップ（設定→バックアップ）', 'ファイルへの書き出し・読み込みも設定から。ログインすると別の端末とも同期'])}`;
    const ov = document.createElement('div');
    ov.className = 'modal panel-modal help-modal';
    ov.innerHTML = `<div class="modal-box"><div class="modal-head"><h2>使い方</h2><button type="button" class="modal-close" aria-label="閉じる"><svg class="x-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="modal-scroll help-scroll">${html}</div></div>`;
    const close = () => ov.remove();
    ov.querySelector('.modal-close').addEventListener('click', close);
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }
  // 投稿の画像カード（v370〜）: 1080×1920（ストーリー向け）。写真を角丸で大きく、下に 店名・★・場所・日付・BITEMAP
  async function buildPostCard(info, shape) {
    const square = shape === 'square';
    const W = 1080, H = square ? 1080 : 1920;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch { /* noop */ }
    const F = (w, px) => `${w} ${px}px ${CARD_FONT}`;
    const fit = (text, max, w, px) => { let t = String(text || ''); g.font = F(w, px); while (t.length > 1 && g.measureText(t).width > max) t = t.slice(0, -2) + '…'; return t; };
    g.fillStyle = '#F5F3EC'; g.fillRect(0, 0, W, H); // 下地（--field）
    const urls = (info.photoUrls || [info.photoUrl]).filter(Boolean).slice(0, square ? 2 : 1);
    const load = (u) => new Promise((res, rej) => {
      const img = new Image();
      if (!/^blob:|^data:/.test(u) && !u.startsWith(location.origin)) img.crossOrigin = 'anonymous'; // 他人の写真は CORS を頼む。駄目なら例外 → 呼び元が文字で共有
      img.onload = () => res(img); img.onerror = () => rej(new Error('写真を読めませんでした')); img.src = u;
    });
    const imgs = await Promise.all(urls.map(load));
    const cover = (img, x, y, w, h) => {
      g.save(); roundRect(g, x, y, w, h, 39); g.clip(); // 角丸 14px 相当（1080/390 倍）
      const r = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * r, dh = img.naturalHeight * r;
      g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
      g.restore();
    };
    const px = 60, py = square ? 60 : 140, pw = W - px * 2, ph = square ? 700 : 1300;
    if (imgs.length === 2) { const gap = 14; const w2 = (pw - gap) / 2; cover(imgs[0], px, py, w2, ph); cover(imgs[1], px + w2 + gap, py, w2, ph); }
    else cover(imgs[0], px, py, pw, ph);
    // ★バッジ（写真の右上。投稿詳細と同じ黒地に金）
    if (info.rating) {
      const label = `★${fmtR(info.rating)}`; g.font = F(800, 44);
      const bw = g.measureText(label).width + 56;
      g.fillStyle = 'rgba(20,16,12,.82)'; roundRect(g, px + pw - bw - 28, py + 28, bw, 76, 38); g.fill();
      g.fillStyle = '#F2C14E'; g.textBaseline = 'middle'; g.fillText(label, px + pw - bw, py + 66); g.textBaseline = 'alphabetic'; // 金は★の印だけ（投稿詳細のバッジと同じ）
    }
    let y = py + ph + (square ? 90 : 110);
    g.fillStyle = '#1F1E1D'; g.font = F(800, square ? 56 : 64); g.fillText(fit(info.shopName, pw - (square ? 220 : 0), 800, square ? 56 : 64), px, y);
    y += square ? 66 : 80;
    const loc = [info.station, [info.pref, info.city].filter(Boolean).join(' ')].filter(Boolean).join(' ・ ');
    if (loc) { g.fillStyle = '#6B6964'; g.font = F(600, square ? 32 : 36); g.fillText(fit(loc, pw - (square ? 220 : 0), 600, square ? 32 : 36), px, y); y += square ? 50 : 60; }
    if (info.date) { g.fillStyle = '#706F68'; g.font = F(500, square ? 28 : 32); g.fillText(info.date, px, y); }
    g.fillStyle = '#C6613F'; g.font = F(800, 40); g.textAlign = 'right'; g.fillText('BITEMAP', W - px, square ? H - 60 : H - 90); g.textAlign = 'left';
    if (!square) { g.fillStyle = '#706F68'; g.font = F(500, 24); g.fillText(fit(location.host + location.pathname.replace(/index\.html$/, ''), 600, 500, 24), px, H - 90); }
    return new Promise((resolve, reject) => c.toBlob(b => (b ? resolve(b) : reject(new Error('画像を作れませんでした'))), 'image/png'));
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  async function shareRecordCard() {
    App.toast('記録カードを作成中…', 1500);
    let blob;
    try { blob = await buildRecordCard(); } catch (e) { App.toast('' + (e && e.message || '画像を作れませんでした')); return; }
    await shareImageBlob(blob, 'bitemap-card.png', '私のグルメ記録 #BITEMAP', '記録カード');
  }

  // 統計タブの上部（グラフの読み込みを待たずに出す）
  function renderRecordCards() {
    renderYearCard();
    renderMonthCard(); // 月ごとの振り返り（v366〜）
    renderGenreRank(); // よく食べたジャンル（v373〜）
    renderRegulars();
    renderWishCard();
    renderConquest().catch(() => {});
  }

  // ========== 店舗詳細モーダル ==========
  // 編集モードの料理ジャンル選択状態（vid → Set）
  let editGenreSets = new Map();

  let shopVisitMode = 'list'; // 店舗の詳細の訪問: 'list'（写真主役）| 'tl'（タイムライン）。v372〜（訪問の一覧の画面から移した）
  // v395: 上下スクロールでの店送り（bindShopNavOnce／shopNavState）は入口が無くなっていたので削除（v386 でマイページのカードが全画面に変わった）

  let shopModalToken = 0;
  async function showShop(shopId) { // v368〜 第2引数以降は使わない（店舗情報は openShopEdit、記録は openVisitEdit。v395 で店送りも削除）
    const s = Store.getShop(shopId);
    if (!s) return;
    const vs = Store.visitsOf(shopId);
    const body = $('#modal-body');
    modalShopId = shopId; // v394: いま店の詳細に出している店（削除の確定などで、別の画面に変わっていたら描き直さない）
    const myToken = ++shopModalToken; // 別の店を開いたり編集に入ったりしたら、この描画は古いものとして扱う

    // フォロー中の人のこの店の記録（未読込なら読み込んでから描き直す）
    if (!networkLoaded || networkLoading) { // v396: 読み込み中に開いたときも、届いたら描き直す
      ensureNetworkLoaded(() => {
        // 読み込み中に編集画面へ移った・別の店へ移った・閉じた場合は描き直さない（入力中の内容を消さないため）
        if (shopModalToken !== myToken) return;
        if (!isShopOpen(shopId)) return;
        // v423: この店のフォロー中の投稿が変わったときだけ描き直す（開いた「お店の評価」・スクロールが戻っていた）。描き直すときもスクロールは保つ
        const s2 = Store.getShop(shopId);
        const key = (ps) => ps.map(p => p.id || '').sort().join(',');
        if (!s2 || key(followerPostsForShop(s2)) === fpKey) return;
        const sc = $('#modal'); const top = sc ? sc.scrollTop : 0; // 店の詳細は #modal（全画面）がスクロールする
        showShop(shopId).then(() => { if (sc && isShopOpen(shopId)) sc.scrollTop = top; });
      });
    }
    // 店舗詳細は「店」が主役: 地図の表示切替に関係なく、この店に行った
    // フォロー中の人の記録も常に表示する（味覚一致率の高い順に並ぶ）
    loadCachedNetwork();
    const fps = followerPostsForShop(s).sort((a, b) => new Date(b.datetime || 0) - new Date(a.datetime || 0));
    const fpKey = fps.map(p => p.id || '').sort().join(',');
    // 評価は本人＋フォロワーの合算平均（小数第1位）
    const allRatings = [...vs.map(v => v.rating || 0), ...fps.map(p => p.rating || 0)].filter(r => r > 0);
    const avg = allRatings.length ? Math.round(allRatings.reduce((a, b) => a + b, 0) / allRatings.length * 10) / 10 : 0;

    // ヘッダー
    const headHtml = `
      <div class="detail-head">
        <h2>${esc(s.name)}</h2>
        <div class="d-sub">${esc(shopLabelGenre(s) || '')}${s.status === 'closed' ? '<span class="badge gray">閉店</span>' : ''}</div>
        <div class="d-sub">${s.station ? IC_STATION + ' ' + esc(s.station) + '　' : ''}${esc([s.pref, s.city].filter(Boolean).join(' '))}</div>
        <div class="d-sub">${esc(s.address || '')}</div>
        ${s.posLevel === 'town' ? `<button type="button" class="d-posfix" id="d-posfix">ピンの位置は町名までのおおよそです ・ 直す</button>` : ''}
      </div>`;

    // 「詳細」の中身: お店の評価（3軸）＋店舗の操作（訪問を追加・店舗情報・閉店・削除）。
    // よく使う「ここへ行く」とお気に入り♥だけを外に出し、残りはここへ畳む
    const axisHtml = `
      <button type="button" class="row-toggle" id="d-detail-toggle"><span class="ri">${starIc('full', 16)} お店の評価</span><span class="chev">›</span></button>
      <div class="axis-box hidden" id="d-detail-box">
        <div class="axis-title">お店の評価（タップで変更・その場で保存されます）</div>
        ${['casual', 'atmosphere', 'speed'].map(k => `
          <div class="axis-row"><span>${AXIS_LABEL[k]}</span>
            <div class="stars small d-axis" data-axis="${k}">
              ${[1, 2, 3, 4, 5].map(i => `<button type="button" data-v="${i}" class="${(s[k] || 0) >= i ? 'on' : ''}">${starBtn()}</button>`).join('')}
            </div>
          </div>`).join('')}
      </div>`;
    // タイル（店シートと同じ）と要点行（v341〜）。操作の残りは「その他」の一覧へ
    const hasPos0 = s.lat != null && s.lon != null;
    const mins0 = hasPos0 ? walkMinutes(s.lat, s.lon) : 0;
    const pair0 = ratingPair({ name: s.name, lat: s.lat, lon: s.lon });
    const myAvg0 = Store.avgRating(shopId) || 0;
    const facts0 = [
      myAvg0 ? { k: 'あなた', v: fmtR(myAvg0), star: true } : null,
      pair0.conf !== 'none' ? { k: 'みんな', v: fmtR(pair0.overall), star: true } : null,
      vs.length >= 2 ? { k: '訪問', v: `${vs.length}回` } : null,
    ].filter(Boolean);
    const tilesHtml = `
      <div class="msh-tiles d-tiles">
        ${hasPos0 ? `<button type="button" class="msh-tile pri" id="d-nav">${IC_NAV}<span>${mins0 ? `${mins0}分` : '経路'}</span></button>` : ''}
        <button type="button" class="msh-tile" id="d-revisit">${IC_PLUS}<span>また来た</span></button>
        <button type="button" class="msh-tile" id="d-share">${IC_SHARE_S}<span>共有</span></button>
        <button type="button" class="msh-tile" id="d-more">${IC_MORE}<span>その他</span></button>
      </div>
      ${facts0.length ? `<div class="msh-facts">${facts0.map(f => `<div class="msh-fact"><div class="k">${esc(f.k)}</div><div class="v">${f.star ? starIc('full', 13) : ''}${esc(f.v)}</div></div>`).join('')}</div>` : ''}`;

    const actionsHtml = `
      <div class="d-mainrow hidden">
        ${false ? `
        <button class="btn d-map-btn" id="d-showmap"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14"/><path d="M15 6v14"/></svg> 地図で見る</button>
        <button class="btn primary d-nav-btn" id="d-nav">${IC_NAV} ここへ行く</button>` : ''}
      </div>`;

    // 編集モードは「店舗情報のみ」。各訪問の編集は表示モードの訪問カードから個別に行う
    // ここへ行く＋♥は一番下（スクロール中も画面下に張り付く）。
    // 訪問記録の見出しの右に✎（記録を見る）を置く
    body.innerHTML = `
      ${headHtml}
      ${tilesHtml}
      ${axisHtml}
      <div id="d-visits"></div>
      ${actionsHtml}`;

    // 「詳細」ボタンでお店の評価（3軸）を開閉
    const detailToggle = $('#d-detail-toggle');
    if (detailToggle) {
      detailToggle.addEventListener('click', () => {
        const box = $('#d-detail-box');
        const closed = box.classList.toggle('hidden'); // true = 閉じた
        detailToggle.classList.toggle('open', !closed);
      });
    }

    // 店の評価3軸: タップで即保存（同じ星をもう一度タップすると解除）
    body.querySelectorAll('.d-axis').forEach(row => {
      row.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        const axis = row.dataset.axis;
        const v = +btn.dataset.v;
        const newVal = (s[axis] === v) ? 0 : v;
        Store.updateShop(shopId, { [axis]: newVal });
        row.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v <= newVal));
        s[axis] = newVal;
      });
    });

    {
      const navBtn = $('#d-nav');
      if (navBtn) navBtn.addEventListener('click', () => openNav(s));
      $('#d-revisit').addEventListener('click', () => openRegisterFor(shopId)); // v350〜 店を選んだ状態の登録画面へ
      wireLongPress($('#d-revisit'), () => quickRevisit(shopId, () => { if (isShopOpen(shopId)) showShop(shopId); App.refreshCurrent(); })); // v382〜 長押しで写真なしの記録。v396: 閉じた後の「元に戻す」で開き直さない
      $('#d-share').addEventListener('click', () => shareShop(shopId, `${s.name}${s.station ? ` / ${s.station}` : ''} - BITEMAP`)); // v381〜 店のまとめ（画像）か文字
      const posFix = $('#d-posfix');
      if (posFix) posFix.addEventListener('click', () => openShopEdit(shopId, () => showShop(shopId)));
      // 「その他」: 地図で見る／訪問を追加／店舗情報／閉店／削除（v341〜。ボタンの列をやめて一覧に）
      $('#d-more').addEventListener('click', () => openActionSheet([
        ...(hasPos0 ? [{ label: '地図で見る', onClick: () => { closeModal(); focusMapAt(s.lat, s.lon); } }] : []),
        ...(vs.length ? [{ label: '最新の記録に写真を足す', onClick: () => pickPhotos(async (files) => { if (await addPhotosToVisit(vs[0], files)) showShop(shopId); }) }] : []), // v388〜（長押しで付けた写真なしの記録向け）
        { label: '店の情報を編集', onClick: () => openShopEdit(shopId, () => showShop(shopId)) },
        { label: s.status === 'closed' ? '営業中に戻す' : '閉店にする', onClick: () => { Store.updateShop(shopId, { status: s.status === 'closed' ? 'open' : 'closed' }); showShop(shopId); } },
        { label: 'この店を削除', onClick: async () => {
          if (!confirm(`「${s.name}」と訪問記録・写真をすべて削除します。よろしいですか？`)) return;
          await Store.deleteShop(shopId);
          closeModal();
          closeMapSheets(); // v395: 下に開いていた地図の店シート（消した店）も閉じる
          App.refreshCurrent();
          App.toast('削除しました');
        } },
      ]));
    }

    // 訪問の一覧（v364〜 訪問の一覧と同じ部品。v367〜 編集はシート）
    {
      const vbox = $('#d-visits');
      {
        // v365〜 店の写真を横にスワイプで見る帯を先頭に戻した（v338〜v363 と同じ。写真が無ければ出さない。タップで投稿として開く）
        const strip = document.createElement('div');
        strip.className = 'visit-block d-photoblock hidden';
        strip.innerHTML = '<div class="pd-photos d-swipe"></div>';
        vbox.appendChild(strip);
        Store.allPhotos().then(all => {
          const vMap = new Map(vs.map(v => [v.id, v]));
          const shot = (p) => { const v = vMap.get(p.visitId); return (v && v.datetime ? new Date(v.datetime).getTime() : 0) || p.createdAt || 0; };
          const photos = all.filter(p => p.shopId === shopId).sort((a, b) => shot(b) - shot(a) || b.createdAt - a.createdAt);
          if (!photos.length || vs.length < 2 || !strip.isConnected) return; // v372〜 訪問が1回なら下の記録と同じ写真なので帯は出さない
          const post = buildOwnShopPost({ shopId, photos });
          const box = strip.querySelector('.d-swipe');
          const items = post.photoItems;
          for (const it of items) {
            const slide = document.createElement('div'); slide.className = 'pd-slide';
            slide.appendChild(fullImg(it.ph, 'pd-photo'));
            if (it.rating) slide.insertAdjacentHTML('beforeend', `<span class="pd-photo-star">★${fmtR(it.rating)}</span>`);
            box.appendChild(slide);
          }
          if (items.length > 1) {
            box.classList.add('pd-carousel');
            const dots = document.createElement('div');
            dots.className = 'pd-dots';
            dots.innerHTML = items.map((_, i) => `<span class="pd-dot${i === 0 ? ' on' : ''}"></span>`).join('');
            box.after(dots);
            box.addEventListener('scroll', () => {
              const i = Math.round(box.scrollLeft / box.clientWidth);
              [...dots.children].forEach((d, j) => d.classList.toggle('on', j === i));
            }, { passive: true });
          }
          // v384〜 帯の写真をタップ → 写真だけの全画面（左右送り・拡大）。投稿詳細へはそこから「記録を見る」
          const viewerItems = items.map(it => { const vv = vMap.get(it.ph.visitId); return { ph: it.ph, rating: it.rating, date: vv && vv.datetime ? fmtDate(vv.datetime) : '' }; });
          box.querySelectorAll('.pd-photo').forEach((img, i) => img.addEventListener('click', () => openPhotoViewer(viewerItems, i, { onRecord: () => showPostDetail(post), shop: s, onChange: () => { App.refreshCurrent(); showShop(shopId); } })));
          strip.classList.remove('hidden');
        });
        // v364〜 訪問の一覧・お店の記録と同じ部品で、訪問を新しい順に縦に並べる（写真→操作行→日付→ジャンル ・ 詳細）
        // v372〜 訪問が2回以上なら リスト／タイムライン の切り替え（別画面だった「訪問の一覧」をここに統合）
        const ctx = {
          editVisit: (v) => openVisitEdit(v.id, (how) => { App.refreshCurrent(); if (!isShopOpen(shopId)) return; if (how === 'deleted' && !Store.visitsOf(shopId).length) closeModal(); else showShop(shopId, false); }), // v367〜 その場のシート
          delVisit: (v) => deleteVisitWithUndo(v.id, () => { if (isShopOpen(shopId)) { if (Store.visitsOf(shopId).length) showShop(shopId, false); else closeModal(); } }), // v375〜 元に戻せる。v394: その店の詳細のままのときだけ
        };
        const vlist = document.createElement('div');
        const renderVisits = () => {
          vlist.innerHTML = '';
          if (vs.length >= 2) {
            const segs = document.createElement('div');
            segs.className = 'd-vsegs';
            segs.innerHTML = `<div class="vl-segs">${[['list', 'リスト'], ['tl', 'タイムライン']].map(([m, l]) => `<button type="button" class="vl-seg${shopVisitMode === m ? ' on' : ''}" data-m="${m}">${l}</button>`).join('')}</div>`;
            segs.querySelectorAll('.vl-seg').forEach(b => b.addEventListener('click', () => { shopVisitMode = b.dataset.m; renderVisits(); }));
            vlist.appendChild(segs);
          }
          if (vs.length >= 2 && shopVisitMode === 'tl') { vlist.appendChild(buildTimeline(s, vs, ctx.editVisit)); return; }
          const feed = document.createElement('div');
          feed.className = 'pf-shopfeed d-visitfeed';
          for (const v of vs) feed.appendChild(buildVisitSection(shopId, v, ctx));
          vlist.appendChild(feed);
        };
        renderVisits();
        vbox.appendChild(vlist);
      }
      // フォロー中の人のこの店の記録（写真＋★＋アカウントアイコン。タップで投稿を表示）
      // 他人の記録なので日付は出さず、@ユーザー名のみ表示する。味覚一致率の高い人を先に
      fps.sort((a, b) => (tasteMatch(b.username).rate ?? -1) - (tasteMatch(a.username).rate ?? -1));
      for (const p of fps) {
        const block = document.createElement('div');
        block.className = 'visit-block';
        block.innerHTML = `
          <button type="button" class="v-cover">
            ${p.photoUrl ? `<img src="${esc(p.photoUrl)}" alt="">` : '<span class="v-cover-ph">' + IC_DISH + '</span>'}
            <span class="v-badge">★${p.rating ? fmtR(p.rating) : '－'}</span>
            <span class="v-user">${p.avatar ? `<img src="${esc(p.avatar)}" alt="">` : IC_BOWL}</span>
          </button>
          <div class="v-caption">@${esc(p.username || '')} ${tasteBadge(p.username, true)}</div>`;
        block.querySelector('.v-cover').addEventListener('click', () => showPostDetail(p));
        vbox.appendChild(block);
      }
    }

    $('#modal').classList.add('modal-full'); // 店舗詳細は全画面表示
    $('#modal').classList.remove('hidden');
  }

  // ---------- 重複した店の統合（v364〜） ----------
  // 同じ店が名前違い・位置違いで二重に登録されているものを探す。
  //  候補: 正規化した名前が同じ ／ 80m 以内で名前の似た店（二文字の一致率 0.5 以上）／ 名前がかなり似ていて（0.8 以上）500m 以内か位置なし
  const MERGE_IGN_KEY = 'gourmet.mergeIgnored';
  const mergeNorm = (n) => searchNorm(n) // v411: ひらがな→カタカナもそろえる（「らーめん大和」と「ラーメン大和」）
    .replace(/[\s　・･\-ー－—–~〜/／()（）「」『』【】\[\]'’"”!！?？.。,、&＆]/g, '');
  function bigramDice(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    if (a.length < 2 || b.length < 2) return 0;
    const grams = (x) => { const m = new Map(); for (let i = 0; i < x.length - 1; i++) { const g = x.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return m; };
    const ga = grams(a), gb = grams(b);
    let hit = 0;
    for (const [g, n] of ga) hit += Math.min(n, gb.get(g) || 0);
    return (2 * hit) / ((a.length - 1) + (b.length - 1));
  }
  // 2店が同じ店らしいか（統合の候補・登録時の重複の確認で共用。v365〜）
  function isSimilarShop(na, nb, dist) {
    const sim = bigramDice(na, nb);
    const same = !!na && na === nb && (dist == null || dist < 2000); // v396: 名前が同じでも 2km より離れていればチェーン店の別の店舗とみなす
    const near = dist != null && dist < 80 && sim >= 0.5;
    const alike = sim >= 0.8 && (dist == null || dist < 500);
    return (same || near || alike) ? sim : 0;
  }
  // 登録しようとしている店名・位置に似た登録済みの店（register.js が使う。似ている順）
  function similarShops(name, lat, lon, excludeId) {
    const nn = mergeNorm(name);
    if (!nn) return [];
    const out = [];
    for (const s of Store.shops()) {
      if (s.id === excludeId) continue;
      const hasPos = lat != null && lon != null && s.lat != null && s.lon != null;
      const dist = hasPos ? Store.distMeters(lat, lon, s.lat, s.lon) : null;
      const sim = isSimilarShop(nn, mergeNorm(s.name), dist);
      if (sim) out.push({ shop: s, dist, sim });
    }
    return out.sort((a, b) => b.sim - a.sim || ((a.dist == null ? 1e9 : a.dist) - (b.dist == null ? 1e9 : b.dist)));
  }
  function findDuplicateShops() {
    let ignored = [];
    try { ignored = JSON.parse(localStorage.getItem(MERGE_IGN_KEY) || '[]'); } catch { ignored = []; }
    const ign = new Set(ignored);
    const shops = Store.shops();
    const out = [];
    for (let i = 0; i < shops.length; i++) {
      for (let j = i + 1; j < shops.length; j++) {
        const a = shops[i], b = shops[j];
        const key = [a.id, b.id].sort().join('|');
        if (ign.has(key)) continue;
        const hasPos = a.lat != null && a.lon != null && b.lat != null && b.lon != null;
        const dist = hasPos ? Store.distMeters(a.lat, a.lon, b.lat, b.lon) : null;
        const sim = isSimilarShop(mergeNorm(a.name), mergeNorm(b.name), dist);
        if (sim) out.push({ a, b, key, dist, sim });
      }
    }
    // 訪問の多い方を「残す側」に
    return out.map(c => {
      const na = Store.visitCount(c.a.id), nb = Store.visitCount(c.b.id);
      return na >= nb ? { keep: c.a, drop: c.b, key: c.key, dist: c.dist } : { keep: c.b, drop: c.a, key: c.key, dist: c.dist };
    });
  }
  async function openMergeShops() {
    const cands = findDuplicateShops();
    if (!cands.length) { App.toast('重複した店は見つかりませんでした'); return; }
    const ov = document.createElement('div');
    ov.className = 'modal modal-full visitlist-modal merge-modal';
    ov.innerHTML = `<div class="modal-box">
        <div class="vl-topbar">
          <button type="button" class="modal-close mg-close" aria-label="閉じる">${IC_X}</button>
          <span class="vl-title">重複した店</span>
        </div>
        <div class="vl-body"><div class="mg-list"></div></div>
      </div>`;
    const close = () => ov.remove();
    ov.querySelector('.mg-close').addEventListener('click', close);
    const list = ov.querySelector('.mg-list');
    let all = await Store.allPhotos().catch(() => []);
    const photoN = (id) => all.filter(p => p.shopId === id).length;
    const shopLine = (sh) => `<div class="mg-shop"><b>${esc(sh.name)}</b><span>${esc([sh.station, [sh.pref, sh.city].filter(Boolean).join(' ')].filter(Boolean).join(' ・ '))}</span><span>${Store.visitCount(sh.id)}回 ・ 写真${photoN(sh.id)}枚${sh.address ? ' ・ ' + esc(sh.address) : ''}</span></div>`;
    const render = () => {
      const cs = findDuplicateShops();
      if (!cs.length) { list.innerHTML = '<div class="empty"><p>重複した店はありません</p></div>'; return; }
      list.innerHTML = '';
      cs.forEach((c) => {
        const row = document.createElement('div');
        row.className = 'mg-pair';
        row.innerHTML = `
          ${shopLine(c.keep)}
          <div class="mg-arrow">${c.dist != null ? `${Math.round(c.dist)}m` : ''}</div>
          ${shopLine(c.drop)}
          <div class="mg-btns">
            <button type="button" class="btn small primary mg-merge">「${esc(c.keep.name)}」にまとめる</button>
            <button type="button" class="btn small mg-swap">逆にまとめる</button>
            <button type="button" class="btn small mg-ignore">別の店</button>
          </div>`;
        const doMerge = async (keep, drop) => {
          if (!confirm(`「${drop.name}」の記録と写真を「${keep.name}」へ移して、「${drop.name}」を消します。よろしいですか？`)) return;
          App.toast('まとめています…');
          try { await Store.mergeShops(keep.id, drop.id); } catch (e) { App.toast('まとめられませんでした: ' + (e && e.message || e)); return; }
          App.toast(`「${keep.name}」にまとめました`);
          App.refreshCurrent();
          all = await Store.allPhotos().catch(() => all); // v395: 移した写真の枚数を数え直す（以前はまとめる前の枚数のまま）
          render();
        };
        row.querySelector('.mg-merge').addEventListener('click', () => doMerge(c.keep, c.drop));
        row.querySelector('.mg-swap').addEventListener('click', () => doMerge(c.drop, c.keep));
        row.querySelector('.mg-ignore').addEventListener('click', () => {
          let ignored = [];
          try { ignored = JSON.parse(localStorage.getItem(MERGE_IGN_KEY) || '[]'); } catch { ignored = []; }
          ignored.push(c.key);
          try { localStorage.setItem(MERGE_IGN_KEY, JSON.stringify(ignored)); } catch { /* noop */ }
          render();
        });
        list.appendChild(row);
      });
    };
    render();
    document.body.appendChild(ov);
  }

  // ---------- 店舗情報の編集シート（v368〜。記録の編集と同じ形。店名・駅・県市・住所・位置） ----------
  function openShopEdit(shopId, onDone) {
    const s = Store.getShop(shopId);
    if (!s) return;
    const ov = document.createElement('div');
    ov.className = 'modal ve-modal se-modal';
    ov.innerHTML = `<div class="modal-box ve-box">
        <button type="button" class="modal-close ve-close" aria-label="閉じる">${IC_X}</button>
        <div class="ve-head"><b>店の情報</b></div>
        <div class="form-grid se-grid">
          <label class="full">店名<input type="text" id="de-name" maxlength="100" value="${esc(s.name)}"></label>
          <label>最寄駅<input type="text" id="de-station" maxlength="50" value="${esc(s.station || '')}"></label>
          <label>都道府県<input type="text" id="de-pref" maxlength="10" value="${esc(s.pref || '')}"></label>
          <label>市区町村<input type="text" id="de-city" maxlength="50" value="${esc(s.city || '')}"></label>
          <label class="full">住所<input type="text" id="de-address" maxlength="300" value="${esc(s.address || '')}"></label>
          <div class="full de-pos">
            <span class="de-pos-l">位置${POS_LEVEL_LABEL[s.posLevel] ? `: ${POS_LEVEL_LABEL[s.posLevel]}` : (s.lat != null ? '' : ': 未設定')}</span>
            <button type="button" class="btn small" id="de-pos-addr">住所から探す</button>
            <button type="button" class="btn small" id="de-pos-map">地図で指定</button>
          </div>
        </div>
        <div class="v-btns ve-btns">
          <button type="button" class="btn primary" id="d-save-all">保存</button>
          <button type="button" class="btn" id="d-cancel">キャンセル</button>
        </div>
      </div>`;
    const close = () => ov.remove();
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    ov.querySelector('.ve-close').addEventListener('click', close);
    ov.querySelector('#d-cancel').addEventListener('click', close);
    ov.querySelector('#de-pos-addr').addEventListener('click', () => { const typed = ov.querySelector('#de-address').value.trim(); close(); fixPosByAddress(shopId, typed); }); // v393: 打ちかけの住所を使う
    // v376〜 住所を入れたら（入力を離れたとき）、空いている 最寄駅・都道府県・市区町村 を住所から埋める（登録画面と同じ仕組み）
    let fillSeq = 0;
    const addrInput = ov.querySelector('#de-address');
    const autoFill = async () => {
      const address = addrInput.value.trim();
      const st = ov.querySelector('#de-station'), pf = ov.querySelector('#de-pref'), ct = ov.querySelector('#de-city');
      if (!address || address === (s.address || '') || (st.value && pf.value && ct.value)) return;
      const seq = ++fillSeq;
      const empties = [st, pf, ct].filter(i => !i.value);
      empties.forEach(i => { i.dataset.ph = i.placeholder || ''; i.placeholder = '住所から探しています…'; });
      try {
        const hit = (await Api.geocodeAddress(address))[0];
        if (seq !== fillSeq || !hit || !ov.isConnected) return;
        const [geo, station] = await Promise.all([
          (!pf.value || !ct.value) ? Api.reverseGeocode(hit.lat, hit.lon).catch(() => ({})) : Promise.resolve({}),
          !st.value ? Api.nearestStation(hit.lat, hit.lon).catch(() => '') : Promise.resolve(''),
        ]);
        if (seq !== fillSeq || !ov.isConnected) return;
        if (geo.pref && !pf.value) pf.value = geo.pref;
        if (geo.city && !ct.value) ct.value = geo.city;
        if (station && !st.value) st.value = station;
      } catch { /* 探せなければそのまま */ }
      finally { empties.forEach(i => { i.placeholder = i.dataset.ph || ''; }); }
    };
    addrInput.addEventListener('change', autoFill);
    ov.querySelector('#de-pos-map').addEventListener('click', () => { close(); pickOnMap({ lat: s.lat, lon: s.lon }, (c) => {
      Store.updateShop(shopId, { lat: c.lat, lon: c.lon, posLevel: 'manual' });
      App.toast('位置を直しました');
      refreshMap();
    }); });
    // 保存（v362〜 住所が変わったら住所から位置を求め直す。v363〜 国土地理院 → Nominatim）
    ov.querySelector('#d-save-all').addEventListener('click', async () => {
      const name = ov.querySelector('#de-name').value.trim();
      if (!name) { App.toast('店名は空にできません'); return; }
      const address = ov.querySelector('#de-address').value.trim();
      const addrChanged = address && address !== (s.address || '');
      Store.updateShop(shopId, {
        name,
        station: ov.querySelector('#de-station').value.trim(),
        pref: ov.querySelector('#de-pref').value.trim(),
        city: ov.querySelector('#de-city').value.trim(),
        address,
      });
      close();
      if (onDone) onDone();
      App.refreshCurrent();
      if (!addrChanged) { App.toast('保存しました'); return; }
      App.toast('保存しました。住所から位置を探しています…');
      let hit = null;
      try { hit = (await Api.geocodeAddress(address))[0] || null; } catch { hit = null; }
      if (hit) {
        Store.updateShop(shopId, { lat: +hit.lat, lon: +hit.lon, posLevel: hit.level || 'geocode' });
        if (typeof maplibregl !== 'undefined' && map && mapLoaded) refreshMapData();
        if (isShopOpen(shopId)) showShop(shopId); // v396: 位置を求めている間に別の店を開いていたら描き直さない
        App.toast(`位置を更新しました（${hit.name || '住所から'}）`);
      } else {
        App.toast('住所から位置が見つかりませんでした。店の情報の「住所から探す」か「地図で指定」で直してください');
      }
    });
    document.body.appendChild(ov);
  }

  // ---------- 記録の編集シート（v367〜。投稿詳細・訪問の一覧・店舗の詳細から、その場で ★・ジャンル・日付・ひとことを直す） ----------
  function openVisitEdit(visitId, onDone) {
    const v = Store.visits().find(x => x.id === visitId);
    if (!v) return;
    const s = Store.getShop(v.shopId) || {};
    const ov = document.createElement('div');
    ov.className = 'modal ve-modal';
    ov.innerHTML = `<div class="modal-box ve-box">
        <button type="button" class="modal-close ve-close" aria-label="閉じる">${IC_X}</button>
        <div class="ve-head"><b>${esc(s.name || '記録')}</b><span>${esc(fmtDate(v.datetime))}</span></div>
        <div class="ve-row">味の評価 <span class="stars small ve-stars"></span><span class="ve-rword">${esc(ratingWord(v.rating))}</span></div>
        <div class="ve-sub">料理ジャンル</div>
        <div class="ve-genres"></div>
        <div class="ve-row">訪問日 <input type="date" class="ve-date" aria-label="訪問日" value="${toDateInput(v.datetime)}" max="${toDateInput(new Date())}" min="2000-01-01"></div>
        <div class="ve-row ve-photos">写真 <span class="ve-pn">…</span><button type="button" class="btn small ve-addphoto">${IC_PLUS} 写真を足す</button><input type="file" class="ve-file" accept="image/*" multiple hidden></div>
        <textarea rows="2" class="ve-comment" placeholder="ひとこと">${esc(v.comment || '')}</textarea>
        <div class="v-btns ve-btns">
          <button type="button" class="btn primary ve-save">保存</button>
          <button type="button" class="btn ve-del">削除</button>
        </div>
      </div>`;
    const close = () => ov.remove();
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    ov.querySelector('.ve-close').addEventListener('click', close);
    let rating = v.rating || 0;
    mountRatingStars(ov.querySelector('.ve-stars'), rating, (val) => { rating = val; ov.querySelector('.ve-rword').textContent = ratingWord(val); });
    const set = new Set(v.dishGenres || []);
    Api.buildGenrePicker(ov.querySelector('.ve-genres'), set);
    // v383〜 写真を足す（写真なしの記録にあとから付ける・枚数を増やす）。圧縮して保存し、サムネを作り、公開投稿を出し直す
    const pn = ov.querySelector('.ve-pn');
    const countPhotos = () => Store.photosOfVisit(v.id).then(ps => { pn.textContent = ps.length ? `${ps.length}枚` : 'なし'; }).catch(() => { pn.textContent = ''; });
    countPhotos();
    const file = ov.querySelector('.ve-file');
    ov.querySelector('.ve-addphoto').addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const files = [...file.files || []]; file.value = '';
      if (!(await addPhotosToVisit(v, files))) return; // v388 で部品に
      countPhotos();
      if (onDone) onDone('saved');
    });
    ov.querySelector('.ve-save').addEventListener('click', () => {
      const dateVal = ov.querySelector('.ve-date').value;
      if (!dateVal) { App.toast('訪問日を入力してください'); return; }
      if (dateVal > toDateInput(new Date())) { App.toast('先の日付は選べません'); return; } // v414: 未来の訪問は今年の数・月の振り返りを狂わせる
      Store.updateVisit(v.id, {
        // v392: 日付だけを差し替え、時刻は元のまま（以前は保存のたびに 12:00 になり、同じ日の並びが変わっていた）
        datetime: (() => { const [y, m, d] = dateVal.split('-').map(Number); const nd = new Date(v.datetime); if (isNaN(nd)) return new Date(dateVal + 'T12:00:00').toISOString(); nd.setFullYear(y, m - 1, d); return nd.toISOString(); })(),
        rating: rating || 0, // v392: 評価なし（★0）のまま保存できる（以前は ★3 に変わり、平均と公開投稿に入っていた）
        dishGenres: [...set],
        comment: ov.querySelector('.ve-comment').value.trim(),
      });
      if (typeof Cloud !== 'undefined' && Cloud.getUser()) Cloud.publishPostForVisit(v.id).catch(() => {});
      App.toast('保存しました');
      close();
      if (onDone) onDone('saved');
    });
    ov.querySelector('.ve-del').addEventListener('click', () => {
      close();
      deleteVisitWithUndo(v.id, () => { if (onDone) onDone(Store.visitsOf(v.shopId).length ? 'saved' : 'deleted'); }, () => { if (onDone) onDone('deleted'); }); // v375〜 元に戻せる
    });
    document.body.appendChild(ov);
  }

  // 記録に写真を足す（v383〜。v388 で部品に）: 圧縮して保存し、サムネを作り、ログイン中は公開投稿を出し直す。足した枚数を返す（0 なら失敗）
  async function addPhotosToVisit(v, files) {
    if (!files || !files.length) return 0;
    App.toast('写真を保存しています…', 2000);
    let n = 0, quota = false;
    for (const f of files) {
      try {
        const blob = await Api.compressImage(f);
        const pid = await Store.addPhoto(v.shopId, v.id, 'dish', blob, await Api.fileHash(f));
        warmThumb(pid, blob); n++;
      } catch (e) { console.warn('写真を足せませんでした', e); if (Store.isQuotaError(e)) { quota = true; break; } }
    }
    if (quota) App.toast((n ? `写真を${n}枚足しました ・ ` : '') + Store.QUOTA_MSG, 6000);
    if (!n) { if (!quota) App.toast('写真を保存できませんでした'); return 0; }
    if (typeof Cloud !== 'undefined' && Cloud.getUser()) Cloud.publishPostForVisit(v.id).catch(() => {});
    if (!quota) App.toast(`写真を${n}枚足しました`);
    exploreItems = null; // 探すの写真を拾い直す
    return n;
  }
  // 写真を選ぶだけの隠した input（v388〜 店の詳細の「その他 → 最新の記録に写真を足す」）
  function pickPhotos(onFiles) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true; inp.hidden = true; inp.className = 'pick-photos';
    inp.addEventListener('change', () => { const files = [...inp.files || []]; inp.remove(); if (files.length) onFiles(files); });
    document.body.appendChild(inp);
    inp.click();
  }

  // ---------- 写真の付け替え（v366〜） ----------
  // mode = 'visit': 同じ店の別の訪問を選ぶ ／ 'shop': 店を選んでからその店の訪問を選ぶ（訪問が1つならそのまま）
  function openPhotoMove(phOrList, mode, done) {
    const phs = Array.isArray(phOrList) ? phOrList : [phOrList]; // v367〜 まとめて選んだ写真も同じ画面で移す
    const ph = phs[0];
    if (!ph) return;
    const ov = document.createElement('div');
    ov.className = 'modal modal-full visitlist-modal pk-modal';
    ov.innerHTML = `<div class="modal-box">
        <div class="vl-topbar">
          <button type="button" class="modal-close pk-close" aria-label="閉じる">${IC_X}</button>
          <span class="vl-title">${phs.length > 1 ? `${phs.length}枚を` : ''}${mode === 'shop' ? '移す先の店' : '移す先の記録'}</span>
        </div>
        <div class="vl-body"><div class="pk-body"></div></div>
      </div>`;
    const close = () => ov.remove();
    ov.querySelector('.pk-close').addEventListener('click', close);
    const body = ov.querySelector('.pk-body');
    const move = async (shopId, visitId) => {
      let n = 0;
      for (const p of phs) { if (await Store.movePhoto(p.id, shopId, visitId).catch(() => false)) n++; }
      close();
      if (!n) { App.toast('移せませんでした'); return; }
      const s = Store.getShop(shopId) || {};
      App.toast(phs.length > 1 ? `${n}枚を「${s.name || ''}」の記録へ移しました` : `「${s.name || ''}」の記録へ移しました`);
      if (done) done();
    };
    const row = (main, sub, onClick) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'pk-row';
      b.innerHTML = `<span class="pk-main">${main}</span>${sub ? `<span class="pk-sub">${sub}</span>` : ''}`;
      b.addEventListener('click', onClick);
      return b;
    };
    const visitRows = (shopId) => {
      body.innerHTML = '';
      const vs = Store.visitsOf(shopId).filter(v => v.id !== ph.visitId);
      if (!vs.length) { body.innerHTML = '<div class="empty"><p>移せる記録がありません</p></div>'; return; }
      for (const v of vs) body.appendChild(row(esc(fmtDate(v.datetime)), `${v.rating ? '★' + fmtR(v.rating) : '評価なし'}${v.comment ? ' ・ ' + esc(v.comment.slice(0, 20)) : ''}`, () => move(shopId, v.id)));
    };
    if (mode === 'visit') { visitRows(ph.shopId); }
    else {
      const input = document.createElement('input');
      input.type = 'search'; input.className = 'pk-filter'; input.placeholder = '店名で絞り込む'; input.autocomplete = 'off';
      const list = document.createElement('div');
      body.append(input, list);
      const lastAt = new Map();
      for (const v of Store.visits()) { const t = new Date(v.datetime).getTime() || 0; if (t > (lastAt.get(v.shopId) || 0)) lastAt.set(v.shopId, t); }
      const render = () => {
        const q = searchNorm(input.value);
        list.innerHTML = '';
        const shops = Store.shops().filter(s => s.id !== ph.shopId && (!q || searchNorm(s.name).includes(q)))
          .sort((a, b) => (lastAt.get(b.id) || 0) - (lastAt.get(a.id) || 0)).slice(0, 60);
        if (!shops.length) { list.innerHTML = '<div class="empty"><p>店がありません</p></div>'; return; }
        for (const s of shops) list.appendChild(row(esc(s.name), esc([s.station, [s.pref, s.city].filter(Boolean).join(' ')].filter(Boolean).join(' ・ ')), () => {
          const vs = Store.visitsOf(s.id);
          if (vs.length === 1) move(s.id, vs[0].id); else if (!vs.length) App.toast('この店には記録がありません'); else { ov.querySelector('.vl-title').textContent = `${s.name} の訪問`; visitRows(s.id); }
        }));
      };
      input.addEventListener('input', render);
      render();
    }
    document.body.appendChild(ov);
  }

  // ---------- 月ごとの振り返り（v366〜。統計の「もっと見る」、今年のまとめの下） ----------
  let monthSel = ''; // 見ている月 'YYYY-MM'（訪問のある月だけ ‹ › で切り替え）
  function renderMonthCard() {
    const box = $('#stat-month');
    if (!box) return;
    const mkey = (d) => { const t = new Date(d); return isNaN(t) ? '' : `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`; };
    const all = Store.visits();
    const months = [...new Set(all.map(v => mkey(v.datetime)).filter(Boolean))].sort().reverse();
    if (!months.length) { box.classList.add('hidden'); return; }
    const now = mkey(new Date());
    if (!months.includes(monthSel)) monthSel = months.includes(now) ? now : months[0];
    const i = months.indexOf(monthSel);
    const vs = all.filter(v => mkey(v.datetime) === monthSel).sort((a, b) => new Date(b.datetime) - new Date(a.datetime));
    const shopIds = new Set(vs.map(v => v.shopId));
    const firstAt = new Map();
    for (const v of all) { const t = new Date(v.datetime).getTime() || 0; if (!firstAt.has(v.shopId) || t < firstAt.get(v.shopId)) firstAt.set(v.shopId, t); }
    const newShops = [...shopIds].filter(id => mkey(firstAt.get(id)) === monthSel).length;
    const [y, m] = monthSel.split('-');
    const nav = (cls, label, on) => months.length > 1 ? `<button type="button" class="yc-nav ${cls}" aria-label="${label}"${on ? '' : ' disabled'}>${cls === 'yc-prev' ? '‹' : '›'}</button>` : '';
    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="yc-head"><div class="yc-title">${nav('yc-prev', '前の月', i < months.length - 1)}<b>${y}年${+m}月</b>${nav('yc-next', '次の月', i > 0)}</div><button type="button" class="btn small yc-share">${IC_SHARE_S} 画像で共有</button></div>
      <div class="yc-nums mc-nums"><div><b>${shopIds.size}</b><span>店</span></div><div><b>${vs.length}</b><span>回</span></div><div><b>${newShops}</b><span>新しい店</span></div></div>
      <div class="mc-strip"></div>`;
    const prev = box.querySelector('.yc-prev'), next = box.querySelector('.yc-next');
    if (prev) prev.addEventListener('click', () => { monthSel = months[i + 1]; renderMonthCard(); });
    if (next) next.addEventListener('click', () => { monthSel = months[i - 1]; renderMonthCard(); });
    // その月の写真（訪問の新しい順）。帯と共有の画像で共用
    const monthPhotos = (allPh) => {
      const vIdx = new Map(vs.map((v, j) => [v.id, j]));
      return allPh.filter(p => vIdx.has(p.visitId)).sort((a, b) => vIdx.get(a.visitId) - vIdx.get(b.visitId) || a.createdAt - b.createdAt);
    };
    // v380〜 年のまとめと同じ「画像で共有」（1080×1350。店数・回数・新しい店・その月の写真6枚・よく行った店）
    box.querySelector('.yc-share').addEventListener('click', async () => {
      App.toast('画像を作成中…', 1500);
      const byShop = new Map();
      for (const x of vs) byShop.set(x.shopId, (byShop.get(x.shopId) || 0) + 1);
      const top = [...byShop.entries()].map(([id, n]) => ({ s: Store.getShop(id), n })).filter(x => x.s).sort((a, b) => b.n - a.n).slice(0, 3);
      const d = { year: +y, month: +m, shops: shopIds.size, visits: vs.length, newShops, top, photos: monthPhotos(await Store.allPhotos().catch(() => [])) };
      let blob;
      try { blob = await buildMonthCard(d); } catch (e) { App.toast('' + (e && e.message || '画像を作れませんでした')); return; }
      shareImageBlob(blob, `bitemap-${y}-${m}.png`, `${y}年${+m}月は ${d.shops}店・${d.visits}回 #BITEMAP`, `${y}年${+m}月の振り返り`);
    });
    // その月の写真の帯（訪問の新しい順）。タップで投稿として開く
    const strip = box.querySelector('.mc-strip');
    Store.allPhotos().then(allPh => {
      if (!strip.isConnected) return;
      const vIdx = new Map(vs.map((v, j) => [v.id, j]));
      const phs = monthPhotos(allPh);
      if (!phs.length) { strip.remove(); return; }
      const seen = new Map(); const posts = [];
      for (const p of phs) if (!seen.has(p.visitId)) { seen.set(p.visitId, posts.length); posts.push(buildOwnPost(p)); }
      for (const p of phs.slice(0, 40)) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'mc-ph'; b.setAttribute('aria-label', '写真を開く');
        b.innerHTML = '<img alt="" loading="lazy" decoding="async">';
        setThumb(b.querySelector('img'), p);
        b.addEventListener('click', () => showPostDetail(posts[seen.get(p.visitId)], { list: posts, index: seen.get(p.visitId) }));
        strip.appendChild(b);
      }
    });
  }

  // 訪問1件の部品（v364〜 訪問の一覧と店舗の詳細で共用。v344 の並び: 写真（★）→ 操作行（♥・コメント・経路・共有 … ＋・…）→ 日付 → ジャンル ・ 詳細 ›）
  // 記録の削除（v375〜）: すぐには消さず一覧から外し、トーストの「元に戻す」で戻せる。確定したら本当に消す。
  // afterHide: 外した直後の描き直し。afterCommit: 本当に消えたあと（省略時は afterHide と同じ）
  function deleteVisitWithUndo(visitId, afterHide, afterCommit) {
    const v = Store.visits().find(x => x.id === visitId);
    if (!v) return;
    Store.deferDelete('visit', visitId);
    App.refreshCurrent();
    if (afterHide) afterHide();
    App.toastUndo('記録を削除しました', {
      undo: () => { Store.undoDelete('visit', visitId); App.refreshCurrent(); if (afterHide) afterHide(); },
      commit: async () => { await Store.deleteVisit(visitId); App.refreshCurrent(); if (afterCommit) afterCommit(); else if (afterHide) afterHide(); },
    });
  }
  // ctx = { editVisit(v), delVisit(v) }
  function buildVisitSection(shopId, v, ctx) {
    const s = Store.getShop(shopId) || {};
    const hasPos = s.lat != null && s.lon != null;
    const shareText = `${s.name || ''}${s.station ? ` / ${s.station}` : ''} - BITEMAP`;
    const card = document.createElement('div');
    card.className = 'sfs vl-visit';
    const gtxt = (v.dishGenres || []).join('・');
    card.innerHTML = `
      <div class="sfs-photos"><div class="sfs-carousel"></div></div>
      ${actRowHtml({ postId: v.id, hasPos, right: `
        <button type="button" class="act-btn vl-revisit" aria-label="記録を追加">${IC_PLUS}</button>
        <button type="button" class="act-btn vl-menu" aria-label="メニュー">${IC_MORE}</button>` })}
      <div class="sfs-body">
        <div class="pd-shop">${esc(fmtDate(v.datetime))}</div>
        ${(gtxt || v.comment) ? `<div class="pd-sub pd-genrow"><span>${esc(gtxt)}</span>
          ${v.comment ? `<button type="button" class="pd-more row-toggle"><span class="ri">詳細</span><span class="chev">›</span></button>` : ''}</div>` : ''}
        ${v.comment ? `<div class="pd-morebox hidden"><div class="pd-comment">${esc(v.comment)}</div></div>` : ''}
        ${cmtBoxHtml()}
      </div>`;
    const car = card.querySelector('.sfs-carousel');
    const badge = v.rating ? `<span class="pd-photo-star">★${fmtR(v.rating)}</span>` : '';
    let visitPhs = []; // 画像カードの共有に使う（v370〜）
    Store.photosOfVisit(v.id).then(ps => {
      visitPhs = ps;
      if (!ps.length) { car.innerHTML = `<div class="sfs-slide vlc-noph">${IC_DISH}${badge}</div>`; return; }
      const slides = ps.map((ph, i) => {
        const slide = document.createElement('button');
        slide.type = 'button';
        slide.className = 'sfs-slide';
        slide.setAttribute('aria-label', '写真を拡大');
        slide.innerHTML = `<img alt="" loading="lazy" decoding="async">${badge}`;
        if (i === 0) { setFullPhoto(slide.querySelector('img'), ph); slide.dataset.full = '1'; }
        else setThumb(slide.querySelector('img'), ph);
        slide.addEventListener('click', () => openPhotoViewer(ps.map(x => ({ ph: x, rating: v.rating || 0, date: fmtDate(v.datetime) })), i, { shop: s, onChange: () => { App.refreshCurrent(); if (!$('#modal').classList.contains('hidden')) showShop(s.id); } })); // v385〜 写真だけの全画面
        car.appendChild(slide);
        return slide;
      });
      if (ps.length > 1) {
        const dots = document.createElement('div');
        dots.className = 'pd-dots sfs-dots';
        dots.innerHTML = ps.map((_, i) => `<span class="pd-dot${i === 0 ? ' on' : ''}"></span>`).join('');
        card.querySelector('.sfs-photos').appendChild(dots);
        const dotEls = [...dots.querySelectorAll('.pd-dot')];
        const upgrade = (i) => { const sl = slides[i]; if (!sl || sl.dataset.full) return; sl.dataset.full = '1'; setFullPhoto(sl.querySelector('img'), ps[i]); };
        car.addEventListener('scroll', () => {
          const i = Math.round(car.scrollLeft / car.clientWidth);
          dotEls.forEach((d, j) => d.classList.toggle('on', j === i));
          upgrade(i); upgrade(i + 1);
        }, { passive: true });
      }
    });
    const moreBtn = card.querySelector('.pd-more');
    if (moreBtn) moreBtn.addEventListener('click', () => {
      const hidden = card.querySelector('.pd-morebox').classList.toggle('hidden');
      moreBtn.classList.toggle('open', !hidden);
    });
    card.querySelector('.vl-revisit').addEventListener('click', () => openRegisterFor(shopId));
    card.querySelector('.vl-menu').addEventListener('click', () => openActionSheet([
      { label: 'この記録を編集', onClick: () => ctx.editVisit(v) },
      { label: 'この記録を削除', danger: true, onClick: () => ctx.delVisit(v) },
    ]));
    wireSocial(card, v.id, { nav: () => openNav(s), shareTitle: s.name || '', shareText,
      card: async () => { const urls = []; for (const ph of visitPhs.slice(0, 2)) { const u = await fullPhotoUrl(ph); if (u) urls.push(u); }
        return { photoUrl: urls[0] || '', photoUrls: urls, shopName: s.name || '', rating: v.rating || 0, station: s.station, pref: s.pref, city: s.city, date: fmtDate(v.datetime) }; } }); // v370〜
    return card;
  }

  // 訪問の一覧（v344〜 投稿詳細・お店の記録と同じ並び: 写真（★）→ 操作行（♥・コメント・経路・共有 … また来た・…）→ 日付 → ジャンル ・ 詳細 ›）
  // 上の統計タイル・下の「＋ 新しい記録を追加」・左スワイプの編集/削除は廃止（編集・削除は「…」）
  // 訪問のタイムライン: 縦の線と点で時系列に並べる（v372〜 店舗の詳細の「タイムライン」。v344〜v371 は「訪問の一覧」の画面にあった）
  function buildTimeline(shop, list, editVisit) {
    const tl = document.createElement('div');
    tl.className = 'vl-tl';
    for (const v of list) {
      const it = document.createElement('div');
      it.className = 'vl-tli';
      const gtxt = (v.dishGenres || []).join('・');
      it.innerHTML = `
        <div class="vl-tldate">${esc(fmtDate(v.datetime))}<span>${relTime(v.datetime)}</span></div>
        <div class="vl-tlrow">
          <button type="button" class="vl-tlph" aria-label="写真を大きく見る">${IC_DISH}</button>
          <div class="vl-tlinfo">
            <div class="vl-tlstars">${starSvg(v.rating, 14)}${v.rating ? `<b>${fmtR(v.rating)}</b>` : ''}</div>
            ${gtxt ? `<div class="vl-tlg">${esc(gtxt)}</div>` : ''}
            ${v.comment ? `<div class="vl-tlcm">${esc(v.comment)}</div>` : ''}
          </div>
          <button type="button" class="v-edit-link icon-only ve-edit" title="この記録を編集"
            aria-label="この記録を編集">${IC_EDIT}</button>
        </div>`;
      Store.photosOfVisit(v.id).then(ps => {
        if (!ps.length) return;
        const ph = ps[0];
        const holder = it.querySelector('.vl-tlph');
        holder.innerHTML = ''; holder.appendChild(fullImg(ph));
        holder.addEventListener('click', () => openPhotoViewer(ps.map(x => ({ ph: x, rating: v.rating || 0, date: fmtDate(v.datetime) })), 0, { shop, onChange: () => { App.refreshCurrent(); if (!$('#modal').classList.contains('hidden')) showShop(shop.id); } })); // v385〜
      });
      it.querySelector('.ve-edit').addEventListener('click', () => editVisit(v));
      tl.appendChild(it);
    }
    return tl;
  }

  // ========== SNS: 公開プロフィールの共有 / 閲覧 ==========
  const shareUrlFor = (username) => location.origin + location.pathname + '?u=' + encodeURIComponent(username);

  // 自分のプロフィールを共有（@ユーザー名の設定 → 共有リンクのコピー）
  function openShareProfile() {
    const cloudReady = (typeof Cloud !== 'undefined') && Cloud.isSupported();
    const loggedIn = cloudReady && Cloud.getUser();
    const p = Store.getProfile();
    const ov = document.createElement('div');
    ov.className = 'modal share-modal';
    ov.innerHTML = `<div class="modal-box">
        <button type="button" class="modal-close sh-close" aria-label="閉じる">${IC_X}</button>
        <h2 class="sh-title">プロフィールを共有</h2>
        <div class="sh-body"></div>
      </div>`;
    const body = ov.querySelector('.sh-body');
    let editingUsername = false; // v393: 「ユーザー名を変更」中だけ入力欄を出す（モーダルごとの状態＝閉じれば消える）
    const close = () => ov.remove();
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    ov.querySelector('.sh-close').addEventListener('click', close);

    // 記録カード（画像）はログインなしでも作れる
    const cardRow = document.createElement('div');
    cardRow.className = 'sh-card-row';
    cardRow.innerHTML = `<button type="button" class="btn primary small sh-card">記録カードを画像で共有</button>
      <span class="sh-note">行った店の数・制覇マップ・よく行く店を1枚の画像にします</span>`;
    cardRow.querySelector('.sh-card').addEventListener('click', () => { close(); shareRecordCard(); });
    body.after(cardRow);
    if (!loggedIn) {
      body.innerHTML = `<p class="sh-note">プロフィールのURLを共有するにはGoogleログイン（同期）が必要です。<br>設定の「ログイン」からサインインしてください。</p>`;
      document.body.appendChild(ov);
      return;
    }

    const renderShare = () => {
      const cur = Store.getProfile();
      if (!cur.username || editingUsername) { // v393: 変更中は保存済みの名前を消さず、入力欄だけ出す
        body.innerHTML = `
          <p class="sh-note">共有用の<strong>ユーザー名（@ハンドル）</strong>を決めてください。<br>半角英数字と _ が使えます（3〜20文字）。</p>
          <div class="sh-row"><span class="sh-at">@</span>
            <input type="text" class="sh-input" placeholder="username" maxlength="20" autocomplete="off">
            <button type="button" class="btn primary small sh-set">決定</button>
          </div>
          <div class="sh-msg"></div>`;
        const input = body.querySelector('.sh-input');
        if (editingUsername) input.value = cur.username || '';
        const msg = body.querySelector('.sh-msg');
        body.querySelector('.sh-set').addEventListener('click', async () => {
          msg.textContent = '設定中…';
          try {
            await Cloud.setUsername(input.value);
            editingUsername = false;
            App.toast('ユーザー名を設定しました');
            renderProfile();
            renderShare();
          } catch (e) { msg.textContent = '' + (e && e.message || e); }
        });
      } else {
        const url = shareUrlFor(cur.username);
        body.innerHTML = `
          <p class="sh-note">あなたのプロフィールURL（@${esc(cur.username)}）です。コピーして共有できます。</p>
          <div class="sh-row">
            <input type="text" class="sh-input sh-url" value="${esc(url)}" readonly>
            <button type="button" class="btn primary small sh-copy">コピー</button>
          </div>
          <div class="sh-actions">
            <button type="button" class="btn small sh-refresh">公開内容を最新に更新</button>
            <button type="button" class="btn small sh-rename">ユーザー名を変更</button>
          </div>
          <div class="sh-msg"></div>`;
        const msg = body.querySelector('.sh-msg');
        body.querySelector('.sh-copy').addEventListener('click', async () => {
          try { await navigator.clipboard.writeText(url); App.toast('リンクをコピーしました'); }
          catch { body.querySelector('.sh-url').select(); App.toast('リンクを選択しました。コピーしてください'); }
        });
        body.querySelector('.sh-refresh').addEventListener('click', async () => {
          msg.textContent = '更新中…';
          try { await Cloud.publishPublicProfile(); msg.textContent = '最新の内容を公開しました'; }
          catch (e) { msg.textContent = '' + (e && e.message || e); }
        });
        body.querySelector('.sh-rename').addEventListener('click', () => {
          editingUsername = true; // v393: 保存済みの名前は触らない（やめても投稿の公開が止まらない。旧名の解放は setUsername が行う）
          renderShare();
        });
      }
    };
    renderShare();
    document.body.appendChild(ov);
  }

  // ========== ホーム／フィード ==========
  const feedPosts = new Map();     // id → 投稿データ（詳細表示用）
  const homeSquareOn = () => { try { return !!localStorage.getItem('gourmet.homeSquare'); } catch { return false; } };
  let socialGen = 0;               // v423: ログアウト・別アカウント・フォローの変更で進める（取得中の古い結果を捨てる）
  let feedCache = null;            // { posts, time }：短時間の再表示は再取得しない
  const feedStats = new Map();     // id → { likes, liked, comments }（いいね/コメント数のキャッシュ）
  const FEED_TTL = 45000;          // キャッシュ有効時間（ミリ秒）
  // 前回のフィードを端末に控えておき、次回起動では即表示→裏で最新に差し替える
  // （フォロー中の人の写真の読み込み待ちを見せない）
  const FEED_LS = 'gourmet.feedCache';
  try {
    const c = JSON.parse(localStorage.getItem(FEED_LS) || 'null');
    if (c && Array.isArray(c.posts) && c.posts.length) feedCache = { posts: c.posts, time: 0 }; // time0=要再取得
  } catch { /* noop */ }
  // 写真のURLを先読みしてブラウザのキャッシュを温める（表示時に待たせない）
  function warmPhotos(posts, n) {
    posts.slice(0, n || 6).forEach(p => { if (p.photoUrl) { const im = new Image(); im.src = p.photoUrl; } });
  }

  // ---------- 下に引っ張って更新（プルリフレッシュ） ----------
  // v363〜 ホームだけでなく 検索・プロフィール でも使える。引っ張ると App.refreshAll()＝クラウドと同期 → 新しい版の確認 → 画面の描き直し
  // （地図は引っ張ると地図が動くので対象外。地図は開くたびに作り直している）
  let ptrSetup = false;
  function setupPullToRefresh() {
    if (ptrSetup) return;
    ptrSetup = true;
    initFeedSegs();
    const views = ['#view-feed', '#view-list', '#view-profile'].map(id => $(id)).filter(Boolean);
    const bars = new Map();
    views.forEach(v => {
      const b = document.createElement('div');
      b.className = 'ptr';
      b.innerHTML = '<span class="ptr-spin"></span>';
      v.insertBefore(b, v.firstChild);
      bars.set(v, b);
    });
    let startY = 0, pulling = false, busy = false, bar = null;
    const atTop = () => (document.scrollingElement.scrollTop <= 0);
    document.addEventListener('touchstart', (e) => {
      const view = views.find(v => v.classList.contains('active'));
      if (busy || !view || !atTop() || document.querySelector('.modal:not(.hidden)')) { pulling = false; return; } // v392: 開いているモーダルの中の操作では発火させない（入力中のシートごと再読み込みされることがあった）
      bar = bars.get(view);
      startY = e.touches[0].clientY;
      pulling = true;
    }, { passive: true });
    document.addEventListener('touchmove', (e) => {
      if (!pulling) return;
      const dy = e.touches[0].clientY - startY;
      if (dy <= 0) { bar.style.height = '0px'; bar.classList.remove('ready'); return; }
      const h = Math.min(72, dy * 0.4); // 指の動きの4割だけ開く（引っ張り感を出す）
      bar.style.height = h + 'px';
      bar.classList.toggle('ready', h >= 58);
    }, { passive: true });
    // v396: OS が指を取り消した（端からの操作・通知など）ときも閉じる。以前は引っ張った帯が開いたまま残った
    document.addEventListener('touchcancel', () => {
      if (!pulling) return;
      pulling = false;
      if (bar) { bar.classList.remove('ready'); bar.style.height = '0px'; }
    }, { passive: true });
    document.addEventListener('touchend', () => {
      if (!pulling) return;
      pulling = false;
      if (bar.classList.contains('ready')) {
        busy = true;
        bar.classList.add('loading');
        bar.style.height = '48px';
        Promise.resolve(App.refreshAll()).catch(() => {}).finally(() => {
          busy = false;
          bar.classList.remove('ready', 'loading');
          bar.style.height = '0px';
        });
      } else {
        bar.classList.remove('ready');
        bar.style.height = '0px';
      }
    }, { passive: true });
  }

  // 「N年前の今ごろ」の訪問（同じ月日±3日の過去の訪問のうち最新）。統計とホームで使う
  function memoryVisit() {
    const now = new Date(), year = now.getFullYear();
    const past = Store.visits().filter(v => {
      const d = new Date(v.datetime);
      if (isNaN(d) || d.getFullYear() >= year) return false;
      const thisYear = new Date(year, d.getMonth(), d.getDate());
      return Math.abs(thisYear - new Date(year, now.getMonth(), now.getDate())) <= 3 * 86400000;
    }).sort((a, b) => new Date(b.datetime) - new Date(a.datetime));
    if (!past.length) return null;
    const v = past[0];
    return { visit: v, shop: Store.getShop(v.shopId), yearsAgo: year - new Date(v.datetime).getFullYear() };
  }

  // ========== ホームの「まずは1皿」案内（v325〜） ==========
  // v325 で入れた「近くの行きたい店／しばらく行っていない名店／近くの自分の店／N年前の今ごろ／最近の記録」の段と
  // 「行きたい店を追加」ボタンは、利用者の希望で v328 で廃止した（ホームはフォロー中の投稿だけ）。戻さない。
  // 記録がまったく無いときの案内だけ残す。
  async function renderHomeMine() {
    const box = $('#home-mine');
    if (!box) return;
    const shops = Store.shops();
    const wishes = Store.wishes();
    if (!shops.length && !wishes.length) {
      // まだ何も無い: 最初の一歩だけ案内する（統計やSNSの説明はしない）
      box.innerHTML = `<div class="hm-first">
        <div class="hm-first-t">まずは1皿、残してみましょう</div>
        <div class="hm-first-s">写真を選ぶと店の候補と料理ジャンルが自動で入ります。店名と★だけで保存できます。</div>
        <div class="hm-first-b"><button type="button" class="btn primary" id="hm-go-register">＋ 記録する</button>
        <button type="button" class="btn" id="hm-go-wish">${IC_BOOKMARK} 行きたい店を入れる</button>
        <button type="button" class="btn" data-import-open>${IC_IMAGES} 過去の写真から</button></div>
      </div>`;
      $('#hm-go-register').addEventListener('click', () => App.switchTab('register'));
      box.querySelectorAll('[data-import-open]').forEach(b => b.addEventListener('click', () => { if (typeof Import !== 'undefined') Import.open(); }));
      $('#hm-go-wish').addEventListener('click', () => openWishAdd());
      return;
    }
    box.innerHTML = '';
  }

  async function renderFeed(force) {
    setupPullToRefresh();
    renderHomeMine(); // 自分の記録からの提案（フォローが無くても出る）
    // 味覚一致率・あなた向け評価はフォロー中の記録(networkPosts)から計算するため、
    // 地図を開いていなくてもホーム表示時に読み込む（取得後は並びとバッジを描き直す）
    loadCachedNetwork();
    ensureNetworkLoaded(() => { if (feedCache) paintFeed(feedCache.posts); });
    const box = $('#feed-list');
    const me = (typeof Cloud !== 'undefined') ? Cloud.getUser() : null;
    const segs = $('#feed-segs'); if (segs) segs.classList.toggle('hidden', !me); // v376〜 未ログインでは並びの切り替えを出さない
    if (!me) {
      // v375〜 他の空の状態と同じ部品（絵＋1行＋ボタン）。ボタンは設定のログインと同じ処理
      box.innerHTML = emptyBox(EMPTY_IC_PEOPLE, 'ログインすると、フォロー中の人の投稿がここに並びます',
        (typeof Cloud !== 'undefined' && Cloud.isSupported()) ? '<button class="btn primary" id="feed-login-btn">ログイン</button>' : '');
      const lb = $('#feed-login-btn');
      if (lb) lb.addEventListener('click', () => { const l = $('#pf-login'); if (l) l.click(); });
      return;
    }
    const fresh = feedCache && (Date.now() - feedCache.time < FEED_TTL);
    if (!force && fresh) {
      paintFeed(feedCache.posts); // 直近に取得済みなら再取得せず即描画
      return;
    }
    if (!force && feedCache) {
      // 前回の内容（端末の控え含む）をまず即表示し、裏で最新を取り直す
      paintFeed(feedCache.posts);
      refetchFeed(true);
      return;
    }
    // キャッシュが無い初回・プルリフレッシュは取得を待って描画
    if (!feedCache) box.innerHTML = SKEL_FEED;
    const got = await refetchFeed(false);
    if (!got && !feedCache) { // v423: 読めなかったときは空の状態ではなく、読み直しのボタン
      box.innerHTML = emptyBox(EMPTY_IC_PEOPLE, '投稿を読み込めませんでした', '<button class="btn" id="feed-retry">読み直す</button>');
      const rb = $('#feed-retry'); if (rb) rb.addEventListener('click', () => renderFeed(true));
      return;
    }
    paintFeed(feedCache ? feedCache.posts : []);
  }

  // フィードを取得し直して控えを更新する。repaintChanged=true なら内容が変わったときだけ描き直す
  async function refetchFeed(repaintChanged) {
    const gen = socialGen;
    let posts;
    try { posts = await Cloud.fetchFeed(); }
    catch { return false; } // v423: 失敗を「空のフィード」として控えない（45秒は取り直さず「まだ投稿がありません」が出ていた）
    if (gen !== socialGen) return false; // v423: 取得中にログアウト・別アカウント・フォローの変更があったら捨てる
    const changed = !feedCache || JSON.stringify(feedCache.posts) !== JSON.stringify(posts);
    feedCache = { posts, time: Date.now() };
    try { localStorage.setItem(FEED_LS, JSON.stringify({ posts, time: Date.now() })); } catch { /* 容量超過時は諦める */ }
    if (changed) feedStats.clear(); // 取り直したら数値キャッシュも作り直す
    warmPhotos(posts);
    if (repaintChanged && changed) paintFeed(posts);
    return true;
  }

  // 投稿一覧の描画（renderFeedの表示部分。裏の再取得後の差し替えでも使う）
  // ホームの表示モード: おすすめ（味覚一致率の高い人を優先）／最新／フォロー中
  let feedSeg = 'reco'; // 'reco' おすすめ／'new' 最新（v376〜 「フォロー中」は最新と同じ並びだったので外した）
  function initFeedSegs() {
    document.querySelectorAll('#feed-segs .feed-seg').forEach(b => b.addEventListener('click', () => {
      feedSeg = b.dataset.seg;
      document.querySelectorAll('#feed-segs .feed-seg').forEach(x => x.classList.toggle('active', x === b));
      if (feedCache) paintFeed(feedCache.posts);
    }));
  }
  // モードに応じた並び。おすすめ = 投稿者の味覚一致率 → 新しさ、他 = 新しい順
  function orderFeed(posts) {
    const list = posts.slice();
    if (feedSeg === 'reco') {
      list.sort((a, b) => {
        const ma = tasteMatch(a.username).rate ?? -1;
        const mb = tasteMatch(b.username).rate ?? -1;
        return (mb - ma) || (new Date(b.datetime || 0) - new Date(a.datetime || 0));
      });
    } else {
      list.sort((a, b) => new Date(b.datetime || 0) - new Date(a.datetime || 0));
    }
    return list;
  }

  function paintFeed(rawPosts) {
    const posts = orderFeed(rawPosts);
    const note = $('#feed-note'); // v335 で廃止（残っていれば隠す）
    if (note) note.classList.add('hidden');
    const box = $('#feed-list');
    if (!posts.length) {
      box.className = 'feed-list';
      box.innerHTML = emptyBox(EMPTY_IC_PEOPLE,
        'まだ投稿がありません。<br>ユーザーを探してフォローすると、その人の投稿が並びます',
        '<button class="btn primary" id="feed-search-btn">ユーザーを探す</button>');
      const b = $('#feed-search-btn');
      if (b) b.addEventListener('click', () => { if (Cloud.getUser()) openUserSearch(); else App.toast('ログインが必要です'); });
      return;
    }
    feedPosts.clear();
    posts.forEach(p => feedPosts.set(p.id, p));
    // ホームは Pinterest 風の並び（v314〜）: 写真の縦横比のまま列に詰め、写真に店名と「ジャンル ・ 都道府県」を重ね、
    // 下に投稿者といいね。写真をタップすると従来どおり投稿詳細（buildPostSection）が開く。
    // （更新は下に引っ張るプルリフレッシュ）
    box.className = 'feed-list mz-grid feed-mz';
    box.innerHTML = '';
    // 見た目が整う順（v331〜）: おすすめ／新着の順を土台に、直近4件の中から列が揃う写真を選ぶ。カードの下の段ぶん（投稿者といいね）は extra で見込む
    const square = homeSquareOn(); // v378〜 設定→表示「ホームの写真」
    box.classList.toggle('feed-square', square);
    const shown = mzOrder(posts, p => (square ? 1 : (Number(p.ar) || 0)), mzCols(box), 0.28);
    appendChunked(box, shown.length, (i) => buildFeedCard(shown[i], shown, i));
  }



  // 地図タブへ切り替えて指定の場所を表示（ホームカードのミニ地図から）
  // 店の位置を地図で指定する（v340〜）。地図タブへ移り、中央の印に合わせて「この位置にする」で cb({lat, lon})
  // 地図の長押し（600ms・8px 動いたら取り消し）→ その場所に行きたい店を追加（v370〜）。位置指定中は無効
  function wireMapLongPress() {
    const cv = map.getCanvas();
    let timer = 0, sx = 0, sy = 0, armed = null; // armed: 長押しが成立した位置。指を離したときに開く（離した瞬間の click でシートが閉じないように）
    const clear = () => { if (timer) { clearTimeout(timer); timer = 0; } };
    const start = (x, y) => {
      if (mapPick) return;
      sx = x; sy = y; armed = null; clear();
      timer = setTimeout(() => {
        timer = 0;
        const r = cv.getBoundingClientRect();
        armed = map.unproject([sx - r.left, sy - r.top]);
      }, 600);
    };
    // v394: 成立した後でも、指を動かしたら（地図を動かし始めたら）取り消す。以前は成立後のドラッグでも離した所でシートが開いた
    const moved = (x, y) => { if ((timer || armed) && (Math.abs(x - sx) > 8 || Math.abs(y - sy) > 8)) { clear(); armed = null; } };
    const end = () => {
      clear();
      if (!armed) return;
      const ll = armed; armed = null;
      setTimeout(() => onMapLongPress(ll.lat, ll.lng), 80);
    };
    // 指: touch イベント（MapLibre の canvas では pointer の up/cancel が指を離す前に来ることがあるため）。マウス: pointer
    cv.addEventListener('touchstart', (e) => { if (e.touches.length !== 1) { clear(); armed = null; return; } start(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
    cv.addEventListener('touchmove', (e) => { if (e.touches.length !== 1) { clear(); armed = null; return; } moved(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
    cv.addEventListener('touchend', end);
    cv.addEventListener('touchcancel', () => { clear(); armed = null; });
    cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 0) start(e.clientX, e.clientY); });
    cv.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') moved(e.clientX, e.clientY); });
    cv.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') end(); });
    for (const ev of ['pointercancel', 'pointerleave']) cv.addEventListener(ev, (e) => { if (e.pointerType === 'mouse') { clear(); armed = null; } });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  function onMapLongPress(lat, lon) {
    if (mapPopup) { try { mapPopup.remove(); } catch { /* noop */ } }
    openActionSheet([
      { label: 'ここに行きたい店を追加', onClick: () => openWishAdd('', { lat, lon }) },
    ]);
  }
  let mapPick = null;
  function pickOnMap(center, cb) {
    closeModal();
    App.switchTab('map');
    const t0 = Date.now();
    const start = () => {
      // v423: 地図を離れた・30秒たっても地図が描けない（接続なし）ときはやめる（以前は待ち続け、あとで急に位置指定が始まった）
      if (document.body.dataset.tab !== 'map') return;
      if (!map || !mapLoaded) {
        if (Date.now() - t0 > 30000) { App.toast('地図を読み込めませんでした'); return; }
        setTimeout(start, 200); return;
      }
      if (center && center.lat != null) map.jumpTo({ center: [center.lon, center.lat], zoom: 17 });
      mapHasView = true;
      mapPick = { cb };
      $('#map-pick').classList.remove('hidden');
      document.body.classList.add('map-picking');
    };
    setTimeout(start, 350);
  }
  function endMapPick() {
    mapPick = null;
    $('#map-pick').classList.add('hidden');
    document.body.classList.remove('map-picking');
  }
  // 住所から位置を探し直す（Nominatim）。候補を出して選ばせる
  async function fixPosByAddress(shopId, addrOverride) {
    const s = Store.getShop(shopId);
    const addr = (addrOverride && String(addrOverride).trim()) || (s && s.address); // v393: シートで打った住所を優先
    if (!s || !addr) { App.toast('住所が入っていません'); return; }
    App.toast('住所から探しています…');
    let list = [];
    try { list = await Api.geocodeAddress(addr); } catch { list = []; } // 国土地理院 → Nominatim（v363〜）
    list = (list || []).filter(x => x && x.lat != null && x.lon != null).slice(0, 5);
    if (!list.length) { App.toast('住所から位置が見つかりませんでした。「地図で指定」をお試しください'); return; }
    openActionSheet(list.map(x => ({
      label: `${x.name || '候補'}${s.lat != null ? `　今の位置から ${Math.round(haversine({ lat: s.lat, lon: s.lon }, { lat: x.lat, lon: x.lon }))}m` : ''}`,
      onClick: () => { Store.updateShop(shopId, { lat: +x.lat, lon: +x.lon, posLevel: x.level || 'geocode' }); App.toast('位置を直しました'); showShop(shopId); if (typeof maplibregl !== 'undefined' && map && mapLoaded) refreshMapData(); App.refreshCurrent(); },
    })));
  }
  const POS_LEVEL_LABEL = { town: '町名までのおおよその位置', gps: '写真の位置', manual: '地図で指定した位置', geocode: '住所から求めた位置', block: '' };

  function focusMapAt(lat, lon) { // v394: setTimeout(350)+jumpTo をやめ focusMap に（初期化前でも最初の描画で寄せる）
    focusMap(lon, lat, 15);
    App.switchTab('map');
  }

  // ホームのフィードカード1枚ぶん（デザインカンプ準拠）
  //  写真の上: 店名・最寄駅・ジャンルチップ（左上）／★評価バッジ（右上）／
  //            ミニ地図（左下）・ここへ行く（右下）
  //  写真の下: 投稿者、いいね・コメント・行きたい保存
  function buildFeedCard(p, list, index) {
    // Pinterest 風のカード（v314〜）。v323 で要素を絞った: 写真（投稿者の★バッジ・行きたい保存）・店名・投稿者といいね、
    // そして信頼できるデータがある店（ratingPair の conf が ok）だけ「あなた向け ★x」。
    // ジャンル・都道府県・一致率・全体評価・★5 ×N人は投稿詳細や検索の一覧で見る（カードで視線が散るため）
    const card = document.createElement('div');
    card.className = 'mz-item fpin';
    const av = p.avatar ? `<img src="${esc(p.avatar)}" alt="">` : IC_BOWL;
    const rating = (Number(p.rating) || 0) > 0 ? Math.round(Number(p.rating) * 10) / 10 : 0;
    const pair = ratingPair({ name: p.shopName, lat: p.lat, lon: p.lon });
    // 日付は自分の投稿だけに出す（他人の投稿では出さない方針。投稿詳細と同じ判定）
    const me = (Store.getProfile() || {}).username;
    const isMine = Store.visits().some(v => v.id === p.id) || (!!me && p.username === me);
    card.innerHTML = `
      <div class="fpin-body">
        <div class="mz-card fpin-photo" role="button" tabindex="0" aria-label="${esc(p.shopName || '投稿')}の投稿を開く">
          <img class="fcard-img" alt="" loading="lazy" decoding="async">
          <span class="fpin-ph" aria-hidden="true">${IC_DISH}</span>
          ${rating ? `<span class="mz-badge">★${fmtR(rating)}</span>` : ''}
          <span class="mz-cap">
            <span class="mz-name">${esc(p.shopName || '')}</span>
          </span>
        </div>
        <div class="fpin-meta">
          <button type="button" class="feed-author pd-author fpin-author">
            <span class="fc-avatar">${av}</span>
            <span class="fpin-uname">${esc(p.displayName || (p.username ? '@' + p.username : 'BITEMAP'))}</span>
          </button>
        </div>
        ${pair.conf === 'ok' ? `<div class="fpin-you">
          <span class="fy-l" title="あなたと味覚が近い人の評価ほど重く数えた★（${pair.raters}人の評価）">あなた向け</span>${starIc('full', 13)}<b class="fy-v">${fmtR(pair.personal)}</b>
          <span class="fy-all">${pair.raters}人</span>
        </div>` : ''}
      </div>`;
    const img = card.querySelector('.fcard-img');
    if (homeSquareOn()) { // v378〜 正方形（読み込んだら行数だけ合わせる）
      img.style.aspectRatio = '1 / 1'; img.addEventListener('load', () => mzFit(card));
      // v393: 写真なし・読み込み失敗でも行数を合わせる（mzWatch と同じく大きさの変化も見る）
      img.addEventListener('error', () => mzFit(card));
      if (mzRO && card.firstElementChild) mzRO.observe(card.firstElementChild);
      requestAnimationFrame(() => mzFit(card));
    } else mzWatch(card, img);
    const showImg = (url) => {
      if (!url) return;
      if (img.src !== url) img.src = url;
      card.classList.remove('fpin-nophoto');
    };
    // 写真の解決: クラウドURLが欠けた投稿（写真より先に投稿だけ公開された等）や
    // URLの読み込み失敗時は、自分の記録なら端末内の写真で表示する。
    // カードは小さいので一覧用のサムネイル（長辺640px）で足りる（元の写真を毎回読まない。v316〜）
    const ownLocalPhoto = async () => {
      if (!Store.visits().some(v => v.id === p.id)) return '';
      const ps = await Store.photosOfVisit(p.id).catch(() => []);
      if (!ps.length) return '';
      return (await thumbUrl(ps[0]).catch(() => null)) || (await fullPhotoUrl(ps[0])) || '';
    };
    if (!p.photoUrl) {
      card.classList.add('fpin-nophoto'); // 写真が無い投稿は淡い地に${IC_DISH}の小さめのカード
      ownLocalPhoto().then(showImg);
    } else {
      img.src = String(p.photoUrl);
      img.addEventListener('error', () => ownLocalPhoto().then(u => { if (u) showImg(u); else card.classList.add('fpin-nophoto'); }), { once: true });
      // 自分の記録は端末内の写真のほうが速く確実なので、あれば差し替える
      ownLocalPhoto().then(showImg);
    }

    // 写真タップ → 投稿詳細（中のボタンは各自の動作を優先）
    const openDetail = () => showPostDetail(p, { list, index });
    const photo = card.querySelector('.fpin-photo');
    photo.addEventListener('click', (e) => { if (e.target.closest('button')) return; openDetail(); });
    photo.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(); } });
    card.querySelector('.pd-author').addEventListener('click', () => { if (p.username) showPublicProfile(p.username); }); // v396: ユーザー名の無い人は開かない
    // v384〜 長押し: この人の投稿を見る／行きたい店に保存（外す）／店を地図で見る
    wireLongPress(photo, () => openActionSheet([
      ...(p.username ? [{ label: `${p.displayName || '@' + p.username} の投稿を見る`, onClick: () => showPublicProfile(p.username) }] : []),
      { label: wishStateForPost(p) ? '行きたい店から外す' : '行きたい店に保存', onClick: () => { toggleWishForPost(p, null); App.refreshCurrent(); } },
      ...(p.lat != null && p.lon != null ? [{ label: '店を地図で見る', onClick: () => { focusMap(p.lon, p.lat, 15); App.switchTab('map'); } }] : []),
    ]));
    // いいね数・行きたい保存（取得結果は feedStats に控え、描き直しでは再取得しない）
    const applyStats = (st) => {
      const lb = card.querySelector('.pd-like');
      if (!lb) return; // v339〜 カードにいいねは無い（投稿詳細で見る）
      lb.querySelector('.fa-like-n').textContent = st.likes || '';
      lb.classList.toggle('liked', st.liked);
    };
    const cached = feedStats.get(p.id);
    if (cached) applyStats(cached);
    else if (typeof Cloud !== 'undefined' && Cloud.getLikeInfo) {
      Promise.all([Cloud.getLikeInfo(p.id), Cloud.commentCount(p.id).catch(() => 0)])
        .then(([info, n]) => { const st = { likes: info.count, liked: info.liked, comments: n || 0 }; feedStats.set(p.id, st); applyStats(st); })
        .catch(() => {});
    }
    // v339〜 カードにいいね・しおりは無い（投稿詳細で操作）。残っていれば配線する
    const likeBtn = card.querySelector('.pd-like'); if (likeBtn) likeBtn.addEventListener('click', () => toggleLikeUI(likeBtn));
    const saveBtn = card.querySelector('.pd-save'); if (saveBtn) saveBtn.addEventListener('click', () => toggleWishForPost(p, saveBtn));
    return card;
  }

  function wishStateForPost(p) {
    return !!Store.findWish({ name: p.shopName, lat: p.lat, lon: p.lon });
  }
  function toggleWishForPost(p, btn) {
    const w = Store.findWish({ name: p.shopName, lat: p.lat, lon: p.lon });
    if (w) {
      Store.removeWish(w.id);
      if (btn) btn.classList.remove('on');
      App.toast('行きたい店から外しました');
    } else {
      if (!p.shopName) { App.toast('店名のない投稿は保存できません'); return; }
      Store.addWish({
        name: p.shopName || '', lat: p.lat != null ? p.lat : null, lon: p.lon != null ? p.lon : null,
        genre: p.genre || '', fromUsername: p.username || '', postId: p.id || '',
      });
      if (btn) btn.classList.add('on');
      App.toast('行きたい店に保存しました（地図に紫のピンで表示）');
    }
    refreshWishData();
  }

  // Instagram風のアクションシート（画面下から出るメニュー）。
  // actions = [{ label, onClick, danger }]。外側タップ・キャンセルで閉じる
  function openActionSheet(actions, onCancel) {
    const ov = document.createElement('div');
    ov.className = 'modal action-sheet';
    ov.innerHTML = `<div class="as-box">
        <div class="as-handle"></div>
        <div class="as-group">
          ${actions.map((a, i) =>
            `<button type="button" class="as-item${a.danger ? ' danger' : ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}
        </div>
        <button type="button" class="as-item as-cancel">キャンセル</button>
      </div>`;
    const close = (chosen) => { ov.remove(); if (!chosen && onCancel) onCancel(); };
    ov.addEventListener('click', (e) => { if (e.target === ov) close(false); });
    ov.querySelector('.as-cancel').addEventListener('click', () => close(false));
    ov.querySelectorAll('.as-item[data-i]').forEach(b =>
      b.addEventListener('click', () => { close(true); actions[+b.dataset.i].onClick(); }));
    document.body.appendChild(ov);
  }

  // いいねのトグル（楽観的更新。失敗したら元に戻す）
  async function toggleLikeUI(btn) {
    const id = btn.dataset.post;
    if (typeof Cloud === 'undefined' || !Cloud.getUser()) { App.toast('いいねするにはログインが必要です'); return; }
    if (btn.dataset.busy) return; // v393: 素早い二度押しで toggleLike を二重に走らせない
    btn.dataset.busy = '1';
    const nEl = btn.querySelector('.fa-like-n');
    const wasLiked = btn.classList.contains('liked');
    btn.classList.toggle('liked', !wasLiked);
    if (!wasLiked && motionOK()) { // v434: いいねのはじけ（押して付けたときだけ。描き直しで付いた♥は動かさない）
      btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop');
      btn.addEventListener('animationend', () => btn.classList.remove('pop'), { once: true });
    }
    const setN = (n) => { nEl.textContent = n > 0 ? String(n) : ''; }; // v393: 0 は出さない
    setN(Math.max(0, (parseInt(nEl.textContent) || 0) + (wasLiked ? -1 : 1)));
    const s = feedStats.get(id); // キャッシュも更新して整合を保つ
    if (s) { s.liked = !wasLiked; s.likes = Math.max(0, s.likes + (wasLiked ? -1 : 1)); }
    try { await Cloud.toggleLike(id); }
    catch (err) {
      btn.classList.toggle('liked', wasLiked);
      setN(Math.max(0, (parseInt(nEl.textContent) || 0) + (wasLiked ? 1 : -1)));
      if (s) { s.liked = wasLiked; s.likes = Math.max(0, s.likes + (wasLiked ? 1 : -1)); }
      App.toast('' + (err && err.message || err));
    } finally { delete btn.dataset.busy; }
  }

  // 投稿1件ぶんのセクションを組み立てて返す（写真・評価・お店の情報・いいね・コメント）
  // ホームの一覧と、投稿タップで開く詳細の両方で使う共通の描画関数
  function buildPostSection(p, close, opt) {
    const o = opt || {}; // inShop: 店シートの中（店名・場所は上にあるので出さない。v359〜）
    // 自分の記録かどうか（端末内の訪問に一致）。他人の投稿では日付・編集は出さない
    const isMine = Store.visits().some(v => v.id === p.id);
    const av = p.avatar ? `<img src="${esc(p.avatar)}" alt="">` : IC_BOWL;
    const AX = { casual: '気軽さ', atmosphere: '雰囲気', speed: '提供の早さ' };
    const axes = ['casual', 'atmosphere', 'speed'].filter(k => p[k])
      .map(k => `<div class="pd-axis"><span>${AX[k]}</span><span class="pd-axstar">${starSvg(p[k], 13)}</span></div>`).join('');
    const loc = locHtml(p.station, p.pref, p.city);
    const mv = isMine ? Store.visits().find(v => v.id === p.id) : null;
    const hasPos = p.lat != null && p.lon != null;
    const sect = document.createElement('div');
    sect.className = 'pd-sect';
    // v343〜 お店の記録と同じ並び: 写真 → 操作行（♥・コメント・経路・共有 … 保存／また来た）→ 店名 → 駅 ・ 県 市 → ジャンル ・ 詳細 ›
    // 星の行と大きな「ここへ行く」は廃止（★は写真のバッジ、経路は操作行）
    // v372〜 自分の投稿は投稿者の行を出さず（自分だとわかっている）「…」を操作行の右端に。ひとことは畳まず見せ、
    // 日付はジャンルの行に。「詳細」は住所・お店の評価があるときだけ
    const moreHtml = [
      p.address ? `<div class="pd-sub">${esc(p.address)}</div>` : '',
      axes ? `<div class="pd-axes"><div class="pd-axtitle">お店の評価</div>${axes}</div>` : '',
    ].join('');
    const genTxt = [p.genre || p.shopGenre || '', isMine && p.datetime ? fmtDate(p.datetime) : ''].filter(Boolean).join(' ・ ');
    sect.innerHTML = `
        ${isMine ? '' : `<div class="pd-sect-head">
          <button type="button" class="feed-author pd-author" data-u="${esc(p.username)}">
            <span class="fc-avatar">${av}</span>
            <span class="fc-name">${esc(p.displayName || 'BITEMAP')}${p.username ? `<span class="fc-handle">@${esc(p.username)}</span>` : ''}</span>
          </button>
        </div>`}
        <div class="pd-phwrap">
          <div class="pd-photos"></div>
        </div>
        ${actRowHtml({ postId: p.id, hasPos, right: mv
          ? `<button type="button" class="act-btn pd-revisit" aria-label="記録を追加">${IC_PLUS}</button><button type="button" class="act-btn pd-edit" aria-label="メニュー">${IC_MORE}</button>`
          : `<button type="button" class="act-btn fa-save pd-save${wishStateForPost(p) ? ' on' : ''}" aria-label="行きたい店に保存">${IC_BOOKMARK}</button>` })}
        <div class="pd-body">
          ${o.inShop ? '' : `<div class="pd-shop">${esc(p.shopName || '')}</div>`}
          ${loc && !o.inShop ? `<div class="pd-sub">${loc}</div>` : ''}
          ${p.comment ? `<div class="pd-comment">${esc(p.comment)}</div>` : ''}
          ${genTxt || moreHtml ? `<div class="pd-sub pd-genrow"><span>${esc(genTxt)}</span>
            ${moreHtml ? `<button type="button" class="pd-more row-toggle"><span class="ri">詳細</span><span class="chev">›</span></button>` : ''}</div>` : ''}
          ${moreHtml ? `<div class="pd-morebox hidden">${moreHtml}</div>` : ''}
          ${cmtBoxHtml()}
        </div>`;
    const author = sect.querySelector('.pd-author');
    if (author) author.addEventListener('click', () => { if (!p.username) return; close(); showPublicProfile(p.username); });
    // 「詳細 ›」で住所・お店の評価を開閉
    const moreBtn = sect.querySelector('.pd-more');
    if (moreBtn) moreBtn.addEventListener('click', () => {
      const hidden = sect.querySelector('.pd-morebox').classList.toggle('hidden');
      moreBtn.classList.toggle('open', !hidden);
    });
    // 訪問記録の写真をすべて全幅で並べる（自分の投稿は端末内の全写真、他人の投稿は代表1枚）
    const cap = `${p.shopName || ''}${isMine && p.datetime ? '　' + fmtDate(p.datetime) : ''}`;
    let curIdx = 0, itemsRef = []; // いま見えている写真（「…」の付け替え・削除の対象。v366〜）
    (async () => {
      // 表示する写真の一覧。グループ投稿(photoItems)なら各写真にその訪問の評価を持つ
      const isGroup = Array.isArray(p.photoItems) && p.photoItems.length > 0;
      let items = [];
      if (isGroup) {
        items = p.photoItems.map(it => ({ ph: it.ph, rating: it.rating }));
      } else if (Store.visits().some(v => v.id === p.id)) {
        // 単独の訪問の投稿: 全写真にその訪問の評価を付ける（グループ投稿と同じ見た目に）
        const ps = await Store.photosOfVisit(p.id).catch(() => []);
        items = ps.map(x => ({ ph: x, rating: p.rating || 0 }));
      }
      if (!items.length && p.photoUrl) items = [{ url: p.photoUrl, rating: p.rating || 0 }];
      itemsRef = items;
      const box = sect.querySelector('.pd-photos');
      // 各写真の右上に、その訪問の星の数（★4のように）。ホーム・投稿詳細どの写真にも出す
      const badge = (r) => r ? `<span class="pd-photo-star">★${fmtR(r)}</span>` : '';
      const slide = (it) => {
        const d = document.createElement('div'); d.className = 'pd-slide';
        if (it.ph) d.appendChild(fullImg(it.ph, 'pd-photo'));
        else { const im = document.createElement('img'); im.className = 'pd-photo'; im.alt = ''; im.decoding = 'async'; im.src = it.url; d.appendChild(im); }
        if (it.rating) d.insertAdjacentHTML('beforeend', badge(it.rating));
        return d;
      };
      box.innerHTML = '';
      if (items.length > 1) {
        // 複数枚は左右スワイプで切り替え（Instagram風）。下の点で何枚目かを示す
        box.classList.add('pd-carousel');
        items.forEach(it => box.appendChild(slide(it)));
        const dots = document.createElement('div');
        dots.className = 'pd-dots';
        dots.innerHTML = items.map((_, i) => `<span class="pd-dot${i === 0 ? ' on' : ''}"></span>`).join('');
        box.after(dots);
        box.addEventListener('scroll', () => {
          const i = Math.round(box.scrollLeft / box.clientWidth);
          curIdx = i;
          [...dots.children].forEach((d, j) => d.classList.toggle('on', j === i));
        }, { passive: true });
      } else {
        // 1枚でもバッジを出すためスライド枠で包む
        items.forEach(it => box.appendChild(slide(it)));
      }
      // v385〜 写真のタップは写真だけの全画面（左右送り・拡大）。日付は自分の記録だけ
      // v393: 複数回の記録をまとめた投稿は、写真ごとにその写真の訪問日を出す
      const dateOf = (it) => {
        const ownV = isMine && it.ph && it.ph.visitId ? Store.visits().find(v => v.id === it.ph.visitId) : null;
        const dt = (ownV && ownV.datetime) || p.datetime;
        return isMine && dt ? fmtDate(dt) : '';
      };
      const vItems = items.map(it => ({ ph: it.ph, url: it.url, rating: it.rating, date: dateOf(it) }));
      box.querySelectorAll('.pd-photo').forEach((img, i) => img.addEventListener('click', () => openPhotoViewer(vItems, i, { shop: { name: p.shopName || '', station: p.station || '', pref: p.pref || '', city: p.city || '' }, onChange: () => { close(); App.refreshCurrent(); } })));
      // 写真の読み込み完了＝セクションの高さ確定を伝える（上への継ぎ足しが待つ）
      await Promise.all([...box.querySelectorAll('img.pd-photo')].map(im => im.complete
        ? Promise.resolve()
        : new Promise(res => { im.addEventListener('load', res, { once: true }); im.addEventListener('error', res, { once: true }); })));
    })().then(() => { if (sect.__readyResolve) sect.__readyResolve(); });
    sect.__ready = new Promise(r => { sect.__readyResolve = r; });
    // 自分の投稿は「⋯」からメニューを開き、「編集」を選ぶと記録の編集画面へ
    // （Instagramと同じく、⋯でいきなり編集にせずワンクッション挟む）
    const eb = sect.querySelector('.pd-edit');
    if (eb) eb.addEventListener('click', () => {
      if (!mv) return;
      const acts = [
        { label: '店の詳細を見る', onClick: () => { close(); showShop(mv.shopId); } },
        { label: '編集', onClick: () => { // その場のシートで直す（v367〜）。v393: いま見えている写真の訪問を優先
          const cur = itemsRef[curIdx];
          const vid = cur && cur.ph && cur.ph.visitId && Store.visits().some(v => v.id === cur.ph.visitId) ? cur.ph.visitId : mv.id;
          openVisitEdit(vid, () => { close(); App.refreshCurrent(); refreshOpenShop(); });
        } },
      ];
      // いま見えている写真の付け替え・削除（v366〜。端末内の写真のときだけ）
      const it = itemsRef[curIdx];
      const ph = it && it.ph;
      if (ph && Store.getShop(ph.shopId)) {
        const done = () => { close(); App.refreshCurrent(); refreshOpenShop(); }; // v394: 下に店の詳細が開いていれば描き直す
        if (Store.visitsOf(ph.shopId).length > 1) acts.push({ label: 'この写真を別の記録へ', onClick: () => openPhotoMove(ph, 'visit', done) });
        acts.push({ label: 'この写真を別の店へ', onClick: () => openPhotoMove(ph, 'shop', done) });
        acts.push({ label: 'この写真を削除', danger: true, onClick: () => {
          Store.deferDelete('photo', ph.id); // v375〜 元に戻せる（数秒後に本当に消す）
          done();
          App.toastUndo('写真を削除しました', { undo: () => { Store.undoDelete('photo', ph.id); App.refreshCurrent(); refreshOpenShop(); }, commit: () => Store.deletePhoto(ph.id) });
        } });
      }
      openActionSheet(acts);
    });
    const rv = sect.querySelector('.pd-revisit');
    if (rv) rv.addEventListener('click', () => { if (mv) openRegisterFor(mv.shopId); });
    const sb = sect.querySelector('.pd-save');
    if (sb) sb.addEventListener('click', () => toggleWishForPost(p, sb));
    // いいね・コメント・経路・共有（お店の記録と共通）
    wireSocial(sect, p.id, {
      nav: () => openNav({ name: p.shopName, lat: p.lat, lon: p.lon }),
      shareTitle: p.shopName || '',
      shareText: `${p.shopName || ''}${p.station ? ` / ${p.station}` : ''} - BITEMAP`,
      card: async () => { // いま見えている写真（正方形は次の1枚も）で画像カード（v370〜）
        const it = itemsRef[curIdx], it2 = itemsRef[curIdx + 1] || itemsRef[curIdx - 1];
        const urlOf = async (x) => x ? (x.ph ? await fullPhotoUrl(x.ph) : x.url) : '';
        const urls = [await urlOf(it), await urlOf(it2)].filter(Boolean);
        return { photoUrl: urls[0] || '', photoUrls: urls, shopName: p.shopName || '', rating: it && it.rating ? it.rating : (p.rating || 0), station: p.station, pref: p.pref, city: p.city, date: isMine && p.datetime ? fmtDate(p.datetime) : '' };
      },
    });
    return sect;
  }

  // フィード投稿の詳細表示。ctx = { list, index } を渡すと、タップした投稿から始まり
  // 下にスクロールすると写真の並び順で次の投稿が続けて表示される（Instagram風）
  function showPostDetail(p, ctx) {
    const list = (ctx && ctx.list && ctx.list.length) ? ctx.list : [p];
    let next = (ctx && ctx.index != null) ? ctx.index : 0;
    let prev = next - 1; // タップした投稿より前（一覧で上にある）投稿は上へ継ぎ足す
    const ov = document.createElement('div');
    ov.className = 'modal postdetail-modal';
    ov.innerHTML = `<div class="modal-box pd-full">
        <div class="pd-topbar">
          <button type="button" class="modal-close pd-close" aria-label="閉じる">${IC_X}</button>
          <span class="pd-top-title">${Store.visits().some(v => v.id === p.id) ? '記録' : '投稿'}</span><!-- v378〜 自分のものは「記録」 -->
        </div>
        <div class="pd-scroll"><div class="pd-sentinel-top"></div><div class="pd-sentinel"></div></div>
      </div>`;
    const ros = []; // セクションの高さ変化の監視（閉じるときに解除）
    const close = () => { io.disconnect(); ioTop.disconnect(); ros.forEach(r => r.disconnect()); ov.remove(); };
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    ov.querySelector('.pd-close').addEventListener('click', close);

    const scroll = ov.querySelector('.pd-scroll');
    const sentinel = ov.querySelector('.pd-sentinel');
    const sentinelTop = ov.querySelector('.pd-sentinel-top');
    const anchorCtl = makeScrollAnchor(scroll, () => scroll.querySelectorAll('.pd-sect'));
    const appendNext = () => {
      if (next >= list.length) { io.disconnect(); return; }
      const sec = buildPostSection(list[next], close);
      scroll.insertBefore(sec, sentinel);
      if (ctx && ctx.index != null ? next === ctx.index : next === 0) anchorCtl.set(sec, 0); // タップした投稿を画面最上部に固定
      ros.push(anchorCtl.watch(sec));
      next++;
      // 監視を貼り直して現在の状態を再評価させる（「交差したまま」だと
      // IntersectionObserverは再発火しないため、範囲内にいる限り連続で継ぎ足す）
      io.unobserve(sentinel);
      io.observe(sentinel);
    };
    // 上端が近づいたら前の投稿を上へ継ぎ足す。挿入した高さぶんスクロール位置を
    // ずらして、いま見ている投稿が動かないようにする
    let prepending = false; // 連続発火で同じ投稿を二重に作らないように
    const prependPrev = async () => {
      if (prepending) return;
      if (prev < 0) { ioTop.disconnect(); return; }
      prepending = true;
      const sec = buildPostSection(list[prev], close);
      prev--;
      // 写真が読み込まれて高さが確定してから挿入する。挿入後にセクションが
      // 伸びると、その都度スクロール位置の合わせ直しが走ってガタつくため
      await Promise.race([sec.__ready, new Promise(r => setTimeout(r, 800))]);
      if (!scroll.isConnected) { prepending = false; return; } // すでに閉じられていたら何もしない
      sentinelTop.after(sec);
      anchorCtl.fix(); // 基準の投稿が動かないよう位置を合わせ直す
      ros.push(anchorCtl.watch(sec));
      prepending = false;
      ioTop.unobserve(sentinelTop);
      ioTop.observe(sentinelTop);
    };
    // 末尾の見張り役が近づいたら次の投稿を継ぎ足す（画面2つ分手前から先読み）
    const io = new IntersectionObserver((entries) => {
      if (entries.some(en => en.isIntersecting)) appendNext();
    }, { root: scroll, rootMargin: '1200px 0px' });
    const ioTop = new IntersectionObserver((entries) => {
      if (entries.some(en => en.isIntersecting)) prependPrev();
    }, { root: scroll, rootMargin: '1200px 0px' });

    appendNext(); // タップした投稿
    io.observe(sentinel);
    document.body.appendChild(ov);
    ioTop.observe(sentinelTop); // DOMに載って高さが決まってから上方向の監視を始める
  }

  // ========== 通知（フォローされたお知らせ） ==========
  // ヘッダーのベルに未読件数バッジを反映
  async function refreshNotifBadge() {
    const badge = $('#notif-badge');
    if (!badge) return;
    const me = (typeof Cloud !== 'undefined') ? Cloud.getUser() : null;
    if (!me) { badge.classList.add('hidden'); return; }
    try {
      const n = await Cloud.unreadNotifCount();
      badge.textContent = n > 9 ? '9+' : String(n);
      badge.classList.toggle('hidden', !n);
    } catch { badge.classList.add('hidden'); }
  }

  async function openNotifications() {
    const me = (typeof Cloud !== 'undefined') ? Cloud.getUser() : null;
    if (!me) { App.toast('ログインするとお知らせが届きます'); return; }
    const ov = document.createElement('div');
    ov.className = 'modal notif-modal panel-modal';
    ov.innerHTML = `<div class="modal-box">
        <div class="modal-head">
          <h2 class="vl-title">お知らせ</h2>
          <button type="button" class="modal-close nt-close" aria-label="閉じる">${IC_X}</button>
        </div>
        <div class="modal-scroll"><div class="nt-body"><div class="empty"><p>読み込み中…</p></div></div></div>
      </div>`;
    const body = ov.querySelector('.nt-body');
    const close = () => ov.remove();
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    ov.querySelector('.nt-close').addEventListener('click', close);
    document.body.appendChild(ov);

    let list = [], fetched = false;
    try { list = await Cloud.fetchNotifications(); fetched = true; } catch { list = []; }
    if (!list.length) {
      body.innerHTML = `<div class="empty"><p>まだお知らせはありません</p></div>`;
    } else {
      body.innerHTML = list.map((n, i) => {
        const av = n.fromAvatar ? `<img src="${esc(n.fromAvatar)}" alt="">` : IC_BOWL;
        return `<div class="nt-row ${n.read ? '' : 'unread'}" data-i="${i}" data-u="${esc(n.fromUsername)}">
            <div class="ur-avatar">${av}</div>
            <div class="ur-main">
              <div class="nt-text"><b>${esc(n.fromDisplayName || 'BITEMAP')}</b> さんがあなたをフォローしました</div>
              ${n.fromUsername ? `<div class="ur-username">@${esc(n.fromUsername)}</div>` : ''}
            </div>
            <button type="button" class="btn small nt-follow" data-uid="${esc(n.fromUid)}" data-u="${esc(n.fromUsername)}">…</button>
          </div>`;
      }).join('');
      // 各行: 本文タップで相手のプロフィール、ボタンでフォローバック
      body.querySelectorAll('.nt-row').forEach(row => {
        row.addEventListener('click', (e) => {
          if (e.target.closest('.nt-follow')) return;
          if (!row.dataset.u) return; // v395: ユーザー名の無い人のプロフィールは開けない（空の名前で開いていた）
          close(); showPublicProfile(row.dataset.u);
        });
      });
      // フォローバックボタンの状態を設定
      // v396: フォロー状態はまとめて聞く（1件ずつ待っていたので、多いと「…」が順に埋まっていった）
      const btns = [...body.querySelectorAll('.nt-follow')];
      const states = await Promise.all(btns.map(b => Cloud.isFollowing(b.dataset.uid).catch(() => false)));
      for (const [bi, btn] of btns.entries()) {
        const uid = btn.dataset.uid;
        let following = !!states[bi];
        const paint = () => { btn.textContent = following ? 'フォロー中' : '＋ フォローバック'; btn.classList.toggle('following', following); };
        paint();
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          btn.disabled = true;
          try {
            if (following) await Cloud.unfollow(uid); else await Cloud.follow(uid);
            following = !following; paint();
            onFollowChanged();
          } catch (err) { App.toast('' + (err && err.message || err)); }
          btn.disabled = false;
        });
      }
    }
    // 既読にしてバッジを消す（v423: 読めたときだけ。読めずに既読にすると、見ていないお知らせが消えていた）
    if (fetched && list.length) { try { await Cloud.markNotificationsRead(); } catch { /* noop */ } }
    refreshNotifBadge();
  }

  // 他人の公開プロフィールを閲覧（?u=ハンドル、またはフォロー一覧などから）
  async function showPublicProfile(username) {
    const ov = document.createElement('div');
    ov.className = 'modal pubprofile-modal panel-modal';
    ov.innerHTML = `<div class="modal-box">
        <div class="modal-head">
          <h2 class="pp-title">@${esc(username)}</h2>
          <button type="button" class="modal-close pp-close" aria-label="閉じる">${IC_X}</button>
        </div>
        <div class="modal-scroll"><div class="pp-body"><div class="empty"><p>読み込み中…</p></div></div></div>
      </div>`;
    const body = ov.querySelector('.pp-body');
    const close = () => ov.remove();
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    ov.querySelector('.pp-close').addEventListener('click', close);
    document.body.appendChild(ov);

    let prof = null;
    try { prof = (typeof Cloud !== 'undefined') ? await Cloud.fetchPublicProfile(username) : null; }
    catch (e) { prof = null; }
    if (!prof) {
      body.innerHTML = `<div class="empty"><p>@${esc(username)} のプロフィールが見つかりませんでした</p></div>`;
      return;
    }
    const avatar = prof.avatar ? `<img src="${esc(prof.avatar)}" alt="">` : IC_BOWL;
    const shops = (prof.topShops || []).map(s =>
      `<div class="pp-shop">
        <div class="pp-shop-main">
          <div class="pp-shop-name">${esc(s.name)}</div>
          <div class="pp-shop-sub">${esc(s.genre || '')}${s.city ? '　' + esc(s.city) : ''}</div>
        </div>
        <div class="pp-shop-star">${s.rating ? '★' + fmtR(s.rating) : ''}</div>
      </div>`).join('');
    const me = (typeof Cloud !== 'undefined') ? Cloud.getUser() : null;
    const isMe = me && me.uid === prof.uid;
    body.innerHTML = `
      <div class="pp-head">
        <div class="pp-avatar">${avatar}</div>
        <div class="pp-meta">
          <div class="pp-name">${esc(prof.displayName || 'BITEMAP')}</div>
          <div class="pp-username">@${esc(prof.username)}</div>
          <div class="pp-stats">
            <button type="button" class="pp-stat" data-social="following"><b class="pp-following">–</b> フォロー</button>
            <button type="button" class="pp-stat" data-social="followers"><b class="pp-followers">–</b> フォロワー</button>
            <span class="pp-stat"><b>${Number(prof.shopCount) || 0}</b> 店</span>
          </div>
          <div class="pp-match hidden"></div>
        </div>
      </div>
      ${prof.bio ? `<div class="pp-bio">${esc(prof.bio)}</div>` : ''}
      ${isMe ? '' : '<button type="button" class="btn primary pp-follow" disabled>…</button>'}
      <div class="pp-both hidden"></div>
      <div class="pp-photo-grid photo-grid"><div class="empty"><p>読み込み中…</p></div></div>`;

    // 2人とも行きたい店（相手の公開した行きたいリスト × 自分の行きたいリスト）
    // 店名の表記ゆれ照合＋位置300m以内のどちらかで同じ店とみなす
    if (!isMe && Array.isArray(prof.wishes) && prof.wishes.length) {
      const near = (a, b) => a.lat != null && a.lon != null && b.lat != null && b.lon != null
        && Store.distMeters(a.lat, a.lon, b.lat, b.lon) < 300;
      const myWishes = Store.wishes();
      const both = prof.wishes.filter(tw => tw.name &&
        myWishes.some(mw => shopNamesMatch(tw.name, mw.name) || near(tw, mw)));
      if (both.length) {
        const box = body.querySelector('.pp-both');
        box.classList.remove('hidden');
        box.innerHTML = `<h3 class="pp-h3">${IC_PEOPLE} 2人とも行きたい店</h3>` + both.slice(0, 10).map(w =>
          `<div class="pp-shop"><div class="pp-shop-main">
              <div class="pp-shop-name">${esc(w.name)}</div>
              <div class="pp-shop-sub">${esc(w.genre || '')}</div>
            </div></div>`).join('');
      }
    }

    // 投稿の写真をグリッド表示（タップで全画面の投稿表示）。写真が無ければ「よく行くお店」を出す
    (async () => {
      let posts = [];
      try { posts = (typeof Cloud !== 'undefined') ? await Cloud.fetchUserPosts(prof.uid) : []; }
      catch { posts = []; }

      // 食の一致度: ホームの味覚一致率と同じ式（matchOfPosts。v395〜）。共通の店が無ければ出さない、5店未満は店数だけ
      if (!isMe) {
        const m = matchOfPosts(posts.map(p => ({ ...p, rating: Number(p.rating) || 0 })), myRatedShops());
        const el = body.querySelector('.pp-match');
        if (m.common && el) {
          el.classList.remove('hidden');
          if (m.rate == null || m.conf === 'low') {
            el.classList.add('lo');
            el.innerHTML = `<span class="pp-match-n">共通${m.common}店</span>`;
          } else {
            el.classList.add(m.rate >= 70 ? 'hi' : m.rate >= 40 ? 'mid' : 'lo');
            el.innerHTML = `味覚一致 <b>${m.rate}%</b> <span class="pp-match-n">共通${m.common}店${m.conf === 'mid' ? '・参考' : ''}</span>`;
          }
        }
      }

      const grid = body.querySelector('.pp-photo-grid');
      if (!grid) return;
      const withPhoto = posts.filter(p => p.photoUrl);
      if (withPhoto.length) {
        // v313〜: 自分のプロフィールと同じ Pinterest 風（写真の縦横比のまま詰め、店名と「ジャンル ・ 都道府県」を重ねる）。
        // 他人の投稿なので日付は出さない。文字は mzItem 内で esc()、写真は img.src で入れる
        grid.className = 'pp-photo-grid mz-grid pp-mz';
        grid.innerHTML = '';
        withPhoto.forEach((p, i) => {
          const cell = mzItem(Object.assign(mzLabelFor({ kind: 'net', p }), {
            badge: (Number(p.rating) || 0) > 0 ? '★' + fmtR(Number(p.rating) || 0) : '',
            onClick: () => showPostDetail(p, { list: withPhoto, index: i }),
          }));
          cell.querySelector('img').src = String(p.photoUrl || '');
          grid.appendChild(cell);
        });
      } else {
        grid.className = 'pp-shops'; // 写真が無ければ従来の「よく行くお店」リスト
        grid.innerHTML = (shops ? `<h3 class="pp-h3">よく行く店</h3>${shops}` : '<div class="empty"><p>まだ公開された投稿がありません</p></div>');
      }
    })();

    // フォロー数・フォロワー数を表示
    if (typeof Cloud !== 'undefined') {
      Cloud.followCounts(prof.uid).then(c => {
        const f1 = body.querySelector('.pp-following'), f2 = body.querySelector('.pp-followers');
        if (f1) f1.textContent = c.following; if (f2) f2.textContent = c.followers;
      }).catch(() => {});
    }
    // フォロー数/フォロワー数のタップで一覧
    body.querySelectorAll('.pp-stat[data-social]').forEach(b =>
      b.addEventListener('click', () => openFollowList(prof.uid, b.dataset.social, prof.displayName || prof.username)));

    // フォローボタン（本人以外・ログイン時のみ有効）
    const fbtn = body.querySelector('.pp-follow');
    if (fbtn) {
      if (!me) {
        fbtn.disabled = false; fbtn.textContent = 'フォローするにはログイン';
        fbtn.addEventListener('click', () => App.toast('設定からログインしてください'));
      } else {
        let following = false;
        try { following = await Cloud.isFollowing(prof.uid); } catch { /* noop */ }
        const paint = () => { fbtn.textContent = following ? 'フォロー中' : '＋ フォロー'; fbtn.classList.toggle('following', following); };
        fbtn.disabled = false; paint();
        fbtn.addEventListener('click', async () => {
          fbtn.disabled = true;
          try {
            if (following) await Cloud.unfollow(prof.uid); else await Cloud.follow(prof.uid);
            following = !following; paint();
            onFollowChanged();
            Cloud.followCounts(prof.uid).then(c => {
              const f2 = body.querySelector('.pp-followers'); if (f2) f2.textContent = c.followers;
            }).catch(() => {});
          } catch (e) { App.toast('' + (e && e.message || e)); }
          fbtn.disabled = false;
        });
      }
    }
  }

  // フォロー中／フォロワーのユーザー一覧
  async function openFollowList(uid, type, name) {
    const ov = document.createElement('div');
    ov.className = 'modal followlist-modal';
    ov.innerHTML = `<div class="modal-box">
        <button type="button" class="modal-close fl-close" aria-label="閉じる">${IC_X}</button>
        <h2 class="vl-title">${esc(name || '')} の${type === 'followers' ? 'フォロワー' : 'フォロー'}</h2>
        <div class="fl-body"><div class="empty"><p>読み込み中…</p></div></div>
      </div>`;
    const body = ov.querySelector('.fl-body');
    const close = () => ov.remove();
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    ov.querySelector('.fl-close').addEventListener('click', close);
    document.body.appendChild(ov);
    let list = [];
    try { list = await Cloud.followProfiles(uid, type); } catch { list = []; }
    if (!list.length) { body.innerHTML = `<div class="empty"><p>まだいません</p></div>`; return; }
    body.innerHTML = list.map(p => userRow(p)).join('');
    body.querySelectorAll('.user-row').forEach(r =>
      r.addEventListener('click', () => { close(); showPublicProfile(r.dataset.u); }));
  }

  // ユーザー検索
  function openUserSearch() {
    const ov = document.createElement('div');
    ov.className = 'modal usersearch-modal';
    ov.innerHTML = `<div class="modal-box">
        <button type="button" class="modal-close us-close" aria-label="閉じる">${IC_X}</button>
        <h2 class="vl-title">ユーザーを探す</h2>
        <div class="us-row">
          <span class="sh-at">@</span>
          <input type="text" class="us-input" placeholder="ユーザー名で検索" autocomplete="off">
          <button type="button" class="btn primary small us-go">検索</button>
        </div>
        <div class="us-body"></div>
      </div>`;
    const body = ov.querySelector('.us-body');
    const input = ov.querySelector('.us-input');
    const close = () => ov.remove();
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    ov.querySelector('.us-close').addEventListener('click', close);
    const run = async () => {
      const q = input.value.trim();
      if (!q) return;
      body.innerHTML = '<div class="empty"><p>検索中…</p></div>';
      let res = [];
      try { res = await Cloud.searchUsers(q); } catch (e) { body.innerHTML = `<div class="empty"><p>検索に失敗しました</p></div>`; return; }
      if (!res.length) { body.innerHTML = '<div class="empty"><p>見つかりませんでした</p></div>'; return; }
      body.innerHTML = res.map(p => userRow(p)).join('');
      body.querySelectorAll('.user-row').forEach(r =>
        r.addEventListener('click', () => { close(); showPublicProfile(r.dataset.u); }));
    };
    ov.querySelector('.us-go').addEventListener('click', run);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
    document.body.appendChild(ov);
    input.focus();
  }

  // ユーザー一覧の1行（検索結果・フォロー一覧共通）
  function userRow(p) {
    const av = p.avatar ? `<img src="${esc(p.avatar)}" alt="">` : IC_BOWL;
    return `<div class="user-row" data-u="${esc(p.username)}">
        <div class="ur-avatar">${av}</div>
        <div class="ur-main">
          <div class="ur-name">${esc(p.displayName || 'BITEMAP')}</div>
          <div class="ur-username">@${esc(p.username)}　${Number(p.shopCount) || 0}店</div>
        </div>
      </div>`;
  }

  // v394: 店の詳細がその店のまま開いているか。削除の確定（5秒後）・編集シートの後で描き直すときに使う。
  // 以前は「モーダルが開いている」だけで判定し、その間に別の店・別の画面を開いていても、元の店の詳細を開き直していた
  let modalShopId = null;
  const isShopOpen = (shopId) => modalShopId === shopId && !$('#modal').classList.contains('hidden');
  // 店の詳細の上で投稿詳細などを開いて直したとき、下の店の詳細を描き直す（v394。以前は閉じるまで古いまま）
  function refreshOpenShop() {
    const id = modalShopId;
    if (!id || !isShopOpen(id)) return;
    if (Store.getShop(id)) showShop(id);
    else closeModal();
  }
  function closeModal() {
    modalShopId = null;
    $('#modal').classList.add('hidden');
  }

  // フォロー／解除の後: ホーム・地図・発見の他人の投稿を次に開いたとき取り直す（v394。以前は再起動まで古いまま）
  function onFollowChanged() {
    socialGen++; netFailAt = 0; feedCache = null; networkLoaded = false; networkLoading = null; exploreNetCache = null; exploreItems = null; tasteKey = '';
    try { localStorage.removeItem(FEED_LS); } catch { /* noop */ }
  }
  // 他人の投稿の控え（フィード・地図）をメモリからも消す（ログアウト／別アカウントでのログイン時）
  function clearSocialCaches() {
    socialGen++; netFailAt = 0; feedCache = null; feedStats.clear(); feedPosts.clear();
    networkPosts = []; networkLoaded = false; networkLoading = null; tasteKey = ''; tasteRates = new Map();
    exploreNetCache = null; exploreItems = null; // v396: 発見・写真モードに前のアカウントのフォロー中の写真を残さない
    for (const k of [FEED_LS, NET_LS]) { try { localStorage.removeItem(k); } catch { /* noop */ } }
  }
  return { shake, confetti, isSelecting, searchNorm, fmtDate, closeMapSheets, mzSelEnd, warmThumb, openMergeShops, similarShops, openActionSheet, enterProfileTab, openVisitEdit, openShopEdit, clearSocialCaches, refreshMap, enterMapTab, warmNetwork, initList, renderList, enterListTab, renderStats, initProfile, renderProfile, renderFeed, showShop, showMapShopSheet, showNetShopSheet, closeModal, showPublicProfile, starBtn, mountRatingStars, getMap: () => map, baseMapStyle,
    ratingPair, tasteBadge, // ratingPair / tasteBadge は動作確認用に公開（v323〜）
    ratingWord, // ★の意味（v374〜。register.js が使う）
    openWishAdd, parseWishInput, // 行きたい店の追加（v327〜。共有から開くときに app.js が使う）
    pickOnMap, fixPosByAddress, // 店の位置の修正（v340〜）
    mzOrder, // 見た目が整う並び（v331〜。動作確認用に公開）
    showHelp, // 使い方（v380〜。設定の「使い方を見る」）
    icons: ICONS }; // 線画アイコン（v332〜。register.js / import.js / app.js が使う）
})();

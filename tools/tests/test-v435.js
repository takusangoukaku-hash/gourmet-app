// v435: 記録の画面の「下書き」ボタン。入力の全部（店名・★・ひとこと・選んだ店・写真）を残し、続きを書ける。直すと同じ下書きを上書き。記録すると下書きは消える
// 使い方: リポジトリの直下で `python3 -m http.server 5960` を動かしてから `node tools/tests/test-v435.js`
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const r = {}; const fails = []; const errors = [];
  const ok = (n, c, info) => { r[n] = c ? 'ok' : ['NG', info]; if (!c) fails.push(n); };
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFklEQVR4nGP8z8Dwn4EIwESMolGF1FMIAD2cAhAGwvJHAAAAAElFTkSuQmCC', 'base64');
  const star = async (p, n) => { const bx = await p.evaluate((n) => { const bt = document.querySelectorAll('#f-rating button')[n - 1]; bt.scrollIntoView({ block: 'center' }); const q = bt.getBoundingClientRect(); return { x: q.right - 3, y: q.top + q.height / 2 }; }, n); await p.mouse.click(bx.x, bx.y); await p.waitForTimeout(150); };
  for (const w of [390, 360]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 800 }, serviceWorkers: 'block' });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(String(e))); p.on('dialog', d => d.accept());
    await p.route(/gstatic\.com\/firebasejs|api\.openpoiapi|overpass|photon|nominatim|workers\.dev|fonts\.googleapis|fonts\.gstatic|unpkg|jsdelivr|gsi\.go\.jp/, rt => rt.abort());
    await p.addInitScript(() => { try { localStorage.setItem('bm-welcomed', '1'); localStorage.setItem('gourmet.fontScale', 'm'); } catch {} });
    await p.goto('http://localhost:5960/'); await p.waitForTimeout(700);
    const T = (n) => w + '.' + n;
    const step2 = async () => { await p.evaluate(() => { App.switchTab('register'); document.querySelector('#reg-pick-text').click(); }); await p.waitForTimeout(400); };
    // --- 見た目: 下書きは「記録する」の左、重ならず画面に収まる ---
    await step2();
    const lay = await p.evaluate(() => { const d = document.querySelector('#draft-btn').getBoundingClientRect(), s = document.querySelector('#save-btn').getBoundingClientRect(); return { d: [d.left, d.right, d.height, d.width], s: [s.left, s.right, s.height, s.width], vw: innerWidth, txt: document.querySelector('#draft-btn').textContent }; });
    ok(T('layout'), lay.txt === '下書き' && lay.d[0] >= 8 && lay.d[1] <= lay.s[0] && lay.s[1] <= lay.vw - 8 && lay.d[2] === lay.s[2] && lay.d[3] >= 64 && lay.s[3] > lay.d[3] * 1.5, lay);
    // --- 空では残さない ---
    await p.click('#draft-btn'); await p.waitForTimeout(300);
    ok(T('emptyNotSaved'), await p.evaluate(async () => (await Store.getDrafts()).length === 0 && /写真か店名/.test(document.querySelector('#toast').textContent)));
    // --- 写真なし: 店名・★・ひとことを残す ---
    await p.fill('#f-shop-name', 'したがき食堂'); await star(p, 4);
    await p.evaluate(() => { document.querySelector('#f-comment').value = 'あとで書く'; });
    await p.click('#draft-btn'); await p.waitForTimeout(500);
    const d1 = await p.evaluate(async () => { const ds = await Store.getDrafts(); const d = ds[0] || {}; return { n: ds.length, name: d.name, rating: d.rating, comment: d.comment, id: d.id, step2: document.querySelector('#view-register').classList.contains('step2'), field: document.querySelector('#f-shop-name').value, banner: !document.querySelector('#drafts-btn').classList.contains('hidden'), count: document.querySelector('#drafts-count').textContent, toast: document.querySelector('#toast').textContent, visits: Store.visits().length }; });
    ok(T('savedAll'), d1.n === 1 && d1.name === 'したがき食堂' && d1.rating === 4 && d1.comment === 'あとで書く' && d1.visits === 0, d1);
    ok(T('formResetAndBanner'), !d1.step2 && d1.field === '' && d1.banner && d1.count === '1' && /下書きに保存しました/.test(d1.toast), d1);
    // --- 続きを書く → 直して下書き → 同じ下書きを上書き ---
    await p.click('#drafts-btn'); await p.waitForSelector('.drafts-modal .dr-do'); await p.click('.drafts-modal .dr-do'); await p.waitForTimeout(600);
    const back = await p.evaluate(() => ({ name: document.querySelector('#f-shop-name').value, rv: document.querySelector('#f-rating-val').textContent, comment: document.querySelector('#f-comment').value, step2: document.querySelector('#view-register').classList.contains('step2') }));
    ok(T('restored'), back.name === 'したがき食堂' && /^4\.0/.test(back.rv) && back.comment === 'あとで書く' && back.step2, back);
    await star(p, 5); await p.click('#draft-btn'); await p.waitForTimeout(500);
    const d2 = await p.evaluate(async () => { const ds = await Store.getDrafts(); return { n: ds.length, rating: ds[0] && ds[0].rating, id: ds[0] && ds[0].id }; });
    ok(T('overwritesSameDraft'), d2.n === 1 && d2.rating === 5 && d2.id === d1.id, { d1: d1.id, d2 });
    // --- 続きを書いて記録 → 記録ができ、下書きは消える ---
    await p.click('#drafts-btn'); await p.waitForSelector('.drafts-modal .dr-do'); await p.click('.drafts-modal .dr-do'); await p.waitForTimeout(600);
    await p.click('#save-btn'); await p.waitForTimeout(1200);
    const fin = await p.evaluate(async () => { const v = Store.visits()[0] || {}; const s = Store.getShop(v.shopId) || {}; return { drafts: (await Store.getDrafts()).length, visits: Store.visits().length, rating: v.rating, comment: v.comment, shop: s.name, banner: !document.querySelector('#drafts-btn').classList.contains('hidden') }; });
    ok(T('recordedAndDraftGone'), fin.drafts === 0 && fin.visits === 1 && fin.rating === 5 && fin.comment === 'あとで書く' && fin.shop === 'したがき食堂' && !fin.banner, fin);
    // --- 写真つき・登録済みの店を選んだ下書き → 戻すと同じ店・写真1枚 → 記録は同じ店に付く（店は増えない） ---
    const shopId = await p.evaluate(() => Store.shops()[0].id);
    await p.evaluate((id) => { App.switchTab('register'); Register.preselectShop(id); }, shopId); await p.waitForTimeout(400);
    await p.setInputFiles('#photo-input', { name: 'a.png', mimeType: 'image/png', buffer: PNG }); await p.waitForTimeout(1200);
    await star(p, 3); await p.click('#draft-btn'); await p.waitForTimeout(900);
    const d3 = await p.evaluate(async () => { const d = (await Store.getDrafts())[0] || {}; return { photos: (d.photos || []).length, sel: d.sel && d.sel.existingShopId, isBlob: d.photos && d.photos[0] && d.photos[0].blob instanceof Blob }; });
    ok(T('photoDraft'), d3.photos === 1 && d3.sel === shopId && d3.isBlob, d3);
    await p.click('#drafts-btn'); await p.waitForSelector('.drafts-modal .dr-do'); await p.click('.drafts-modal .dr-do'); await p.waitForTimeout(900);
    const pv = await p.evaluate(() => ({ img: !!document.querySelector('#reg-photo img'), name: document.querySelector('#f-shop-name').value, rv: document.querySelector('#f-rating-val').textContent }));
    await p.click('#save-btn'); await p.waitForTimeout(1500);
    const fin2 = await p.evaluate(async (shopId) => ({ shops: Store.shops().length, visitsOfShop: Store.visitsOf(shopId).length, photos: (await Store.allPhotos()).filter(x => x.shopId === shopId).length, drafts: (await Store.getDrafts()).length }), shopId);
    ok(T('photoDraftRestoredToSameShop'), pv.img && pv.name === 'したがき食堂' && /^3\.0/.test(pv.rv) && fin2.shops === 1 && fin2.visitsOfShop === 2 && fin2.photos === 1 && fin2.drafts === 0, { pv, fin2 });
    // --- 「その他」に古い「あとで記録」は無い ---
    await step2(); await p.fill('#f-shop-name', 'x'); await p.evaluate(() => document.querySelector('#reg-more-row').click()); await p.waitForTimeout(300);
    ok(T('noOldEntry'), await p.evaluate(() => { const it = [...document.querySelectorAll('.action-sheet .as-item[data-i]')].map(x => x.textContent); return it.length === 1 && !it.some(t => /あとで記録/.test(t)); }));
    await ctx.close();
  }
  ok('noPageErrors', errors.length === 0, errors.slice(0, 3));
  console.log(JSON.stringify(r, null, 1)); console.log(fails.length ? 'FAIL ' + fails.join(',') : 'PASS');
  await b.close(); process.exit(fails.length ? 1 : 0);
})();

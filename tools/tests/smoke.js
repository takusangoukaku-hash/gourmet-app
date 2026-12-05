// 画面をひととおり開いてエラーが出ないことだけ確かめる（v435〜。古い回帰テストが消えたあとの最低限の確認）
// 使い方: リポジトリの直下で `python3 -m http.server 5960` を動かしてから `node tools/tests/smoke.js`
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const errors = []; const r = {};
  const ctx = await b.newContext({ viewport: { width: 360, height: 780 }, serviceWorkers: 'block' });
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(String(e)));
  await p.route(/gstatic\.com\/firebasejs|api\.openpoiapi|overpass|photon|nominatim|workers\.dev|fonts\.googleapis|fonts\.gstatic|unpkg|jsdelivr|gsi\.go\.jp|openfreemap/, rt => rt.abort());
  await p.addInitScript(() => { try { localStorage.setItem('bm-welcomed', '1'); localStorage.setItem('gourmet.fontScale', 'm'); localStorage.setItem('gourmet.statMore', '1'); } catch {} });
  await p.goto('http://localhost:5960/'); await p.waitForTimeout(600);
  await p.evaluate(async () => { await App.seedSample(); }); await p.waitForTimeout(800);
  for (const t of ['feed', 'list', 'register', 'profile']) { await p.evaluate((t) => App.switchTab(t), t); await p.waitForTimeout(500); r[t] = await p.evaluate(() => document.body.dataset.tab); }
  r.shops = await p.evaluate(() => Store.shops().length);
  await p.evaluate(() => { App.switchTab('list'); }); await p.waitForTimeout(300);
  await p.evaluate(() => Views.showShop(Store.shops()[0].id)); await p.waitForTimeout(600);
  r.shopOpen = await p.evaluate(() => !document.querySelector('#modal').classList.contains('hidden'));
  await p.evaluate(() => { Views.closeModal(); App.switchTab('profile'); }); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('.psub[data-ptab="stats"]').click()); await p.waitForTimeout(700);
  r.stats = await p.evaluate(() => !!document.querySelector('#stat-cards').children.length);
  await p.evaluate(() => document.querySelector('.pf-mz > *') && (App.switchTab('profile'), 0)); await p.waitForTimeout(300);
  const pass = errors.length === 0 && r.shops > 0 && r.shopOpen && r.stats && r.profile === 'profile';
  console.log(JSON.stringify({ r, errors: errors.slice(0, 3) })); console.log(pass ? 'PASS' : 'FAIL');
  await b.close(); process.exit(pass ? 0 : 1);
})();

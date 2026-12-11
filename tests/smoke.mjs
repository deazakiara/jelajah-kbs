// Uji asap website hasil build (dist/deploy).
//   node tests/smoke.mjs          → mode demo (tanpa Supabase)
//   node tests/smoke.mjs --mock   → mode Supabase dengan mock supabase-js (tanpa server sungguhan)
// Butuh: npm run deploy dulu, dan Chromium Playwright (npx playwright install chromium) atau env CHROMIUM_PATH.
import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';
const MOCK = process.argv.includes('--mock');
const ROOT = path.resolve('dist/deploy');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.css': 'text/css' };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(0);
const URL0 = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon|fonts\.g/.test(m.text())) errors.push(m.text()); });
await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ body: '', contentType: 'text/css' }));
// config.js dipasok tes (cocok juga untuk config.js?v=hash), supaya hasil tes tidak bergantung pada jelajah.config.json lokal.
await page.route(/\/config\.js(\?|$)/, r => r.fulfill({ contentType: 'text/javascript', body: MOCK
  ? 'window.JELAJAH_CONFIG = { supabaseUrl: "https://mock.supabase.co", supabaseAnonKey: "anon-mock", destination: "kbs", showDemoAccounts: true };'
  : 'window.JELAJAH_CONFIG = { destination: "kbs", showDemoAccounts: true };' }));
if (MOCK) {
  await page.route('**/vendor/supabase/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(new URL('./mock-supabase.js', import.meta.url), 'utf8') }));
}
let pass = 0, fail = 0;
const check = (name, ok, extra = '') => { ok ? pass++ : fail++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (extra ? '  ' + extra : '')); };
const calls = () => page.evaluate(() => window.__mockdb ? window.__mockdb.calls : []);
const hasCall = async fn => (await calls()).some(fn);
const visible = sel => page.locator(sel).first().isVisible();
const login = async (email, pass) => { await page.fill('#email', email); await page.fill('#pass', pass); await page.click('#authform [type=submit]'); };
const wait = ms => page.waitForTimeout(ms);
const T = 30000;

console.log(MOCK ? 'MODE SUPABASE (mock)' : 'MODE DEMO');
await page.goto(URL0 + '#qr-gerbang'); await page.waitForSelector('#v-auth:not([hidden])', { timeout: 60000 });
check('QR di URL → diminta masuk', await visible('#v-auth'));
if (MOCK) check('pindaian QR tercatat (qr_scans, source url)', await hasCall(c => c.t === 'qr_scans' && c.payload?.source === 'url' && c.payload?.qr_id === 'qr-gerbang'));
await login('pengunjung@jelajah.id', 'salah12345'); await page.waitForSelector('#formerr .formerr', { timeout: T });
check('kata sandi salah ditolak', /salah/i.test(await page.textContent('#formerr')));
await login('pengunjung@jelajah.id', 'jelajah1916'); await page.waitForSelector('#v-app:not([hidden])', { timeout: T });
check('login pengunjung → web app', await visible('#v-app'));
if (MOCK) {
  check('status dari server diterapkan (toilet plaza tutup)', await page.evaluate(() => __jelajah.st.closedPois.has('wc-plaza')));
  check('pengumuman dari server dimuat', await page.evaluate(() => __jelajah.st.annc.some(a => /server/.test(a.text))));
}
await page.fill('#q', 'komodo'); await wait(400);
const res = await page.textContent('#results');
if (MOCK) check('konten zona dari server (nama baru)', /dari server/.test(res), res.slice(0, 80));
await page.locator('#results button').first().click(); await wait(800);
await page.locator('#side [data-act="fav"]').first().click(); await wait(400);
if (MOCK) check('favorit tersimpan ke server', await hasCall(c => c.t === 'favorites' && c.op === 'upsert'));
await page.click('#btn-kobi'); await page.locator('#sugs button').first().click();
await page.waitForFunction(() => [...document.querySelectorAll('#msgs .msg.bot')].length >= 2 && !document.querySelector('#msgs .thinking'), null, { timeout: T });
const ans = await page.locator('#msgs .msg.bot').last().textContent();
check('Kobi menjawab', ans.length > 20, ans.slice(0, 70).replace(/\s+/g, ' '));
if (MOCK) { check('Kobi lewat edge function', /Kobi server/.test(ans)); const k = (await calls()).find(c => c.fn === 'kobi'); check('konteks data dikirim ke fungsi', k && k.body.context.length > 2000 && k.body.messages.at(-1).role === 'user'); }
// itinerary lewat obrolan Kobi
const lastBot = () => page.locator('#msgs .msg.bot').last().textContent();
const waitBot = n => page.waitForFunction(n => document.querySelectorAll('#msgs .msg.bot').length >= n && !document.querySelector('#msgs .thinking'), n, { timeout: T });
let nb = await page.locator('#msgs .msg.bot').count();
await page.fill('#kq', MOCK ? 'Tolong susun itinerary, aku datang bawa anak dan nenek' : 'tolong susun itinerary dong'); await page.press('#kq', 'Enter'); await waitBot(++nb);
if (MOCK) check('AI membantu memahami kalimat (mode prefs)', await hasCall(c => c.fn === 'kobi' && c.body.mode === 'prefs'));
check('Kobi bertanya dengan pilihan cepat', (await page.locator('#msgs .qr button').count()) >= 3, (await lastBot()).slice(0, 60));
for (let i = 0; i < 4 && !(await page.locator('#msgs .acts button.rt').filter({ hasText: 'itinerary' }).count()); i++) {
  const chips = page.locator('#msgs .qr button'); if (!(await chips.count())) break;
  await chips.first().click(); await waitBot(++nb);
}
const itTxt = await lastBot();
check('Kobi menyusun itinerary', /Rencana/.test(itTxt) && /\n1\. \d\d[.:]\d\d/.test(itTxt), itTxt.split('\n').slice(0, 2).join(' / '));
if (MOCK) check('preferensi dari AI dipakai (3 jam, ada lansia)', /Lansia/.test(itTxt) && /3 jam/.test(itTxt));
await page.locator('#msgs .acts button.rt').filter({ hasText: 'itinerary' }).last().click(); await wait(600);
check('itinerary tampil di panel & peta', await page.evaluate(() => !!__jelajah.st.plan && __jelajah.st.plan.pts.length > 3) && /Itinerary kunjungan/.test(await page.textContent('#side')));
if (!(await page.locator('#kobi').isHidden())) await page.click('#kobi-x');
// itinerary lewat formulir
await page.click('.wtabs [data-tab="plan"]'); await wait(400);
for (const sel of ['[data-pk="group"] [data-k="anak"]', '[data-pk="group"] [data-k="lansia"]', '[data-pk="cats"] [data-k="kucing"]', '[data-pk="acts"] [data-k="show"]', '[data-pk="minutes"] [data-k="180"]']) await page.click(sel);
await page.click('[data-act="runplan"]'); await wait(800);
const side = await page.textContent('#side');
check('formulir → itinerary dengan alasan per zona', /Itinerary kunjungan/.test(side) && (await page.locator('#side .why i').count()) > 3);
check('lansia: Menara Pandang tidak dimasukkan', /Menara Pandang/.test(await page.textContent('#side .excl')) && !(await page.locator('#side .steps-v b', { hasText: 'Menara Pandang' }).count()));
await page.click('[data-act="saveplan"]'); await wait(300);
if (MOCK) check('itinerary tersimpan ke server', await hasCall(c => c.t === 'visit_plans' && c.op === 'insert'));
// itinerary berjalan: Mulai → Selesai di tiap zona → lokasi pindah & rute ke zona berikutnya
await page.click('#side [data-act="tripstart"]'); await wait(700);
check('itinerary berjalan: panel & rute ke zona pertama', /Itinerary berjalan/i.test(await page.textContent('#side')) && await page.evaluate(() => !!(__jelajah.st.trip && __jelajah.st.route && __jelajah.st.route.trip)));
const firstStop = await page.evaluate(() => __jelajah.st.trip.stops[0].id);
await page.click('#side [data-act="tripdone"]'); await wait(700);
check('Selesai → lokasi pindah ke zona itu & rute ke tujuan 2', await page.evaluate(id => __jelajah.st.user?.id === 'z:' + id && __jelajah.st.trip.idx === 1 && !!__jelajah.st.route?.trip, firstStop));
await page.click('#side [data-act="tripskip"]'); await wait(500);
check('Lewati → tujuan berikutnya, lokasi tetap', await page.evaluate(id => __jelajah.st.trip.idx === 2 && __jelajah.st.user.id === 'z:' + id, firstStop));
check('progres itinerary tersimpan di perangkat', await page.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('jelajah.trip.') && JSON.parse(localStorage.getItem(k)).idx === 2)));
page.once('dialog', d => d.accept()); await page.click('#side [data-act="tripend"]'); await wait(500);
check('akhiri itinerary', await page.evaluate(() => !__jelajah.st.trip && !__jelajah.st.route));
await page.locator('#side [data-quick]').first().click(); await wait(500); await page.click('#side [data-act="arrived"]'); await wait(500);
check('rute biasa: "Sudah sampai" memperbarui lokasi', await page.evaluate(() => /^p:/.test(__jelajah.st.user?.id || '')));
// viewer satwa: tampilan besar & zoom
await page.fill('#q', 'jerapah'); await wait(300); await page.locator('#results button').first().click(); await wait(700);
await page.click('.viewer [data-vbig]'); await wait(300);
check('viewer satwa: tampilan besar', (await page.locator('body > .viewer.big').count()) === 1);
await page.click('.viewer.big [data-vz="in"]'); await page.keyboard.press('Escape'); await wait(200);
check('viewer satwa: tutup tampilan besar', (await page.locator('.viewer.big').count()) === 0 && (await page.locator('#side .viewer').count()) === 1);
if (MOCK) {
  await page.evaluate(() => __mockEmit('item_status', 'UPDATE', { destination_id: 'kbs', key: 'z:gajah', closed: false, verified: null, crowd: 3, crowd_at: new Date().toISOString() }));
  await wait(300); check('keramaian realtime tampil ke pengunjung (nilai lama 3 dibaca Ramai)', await page.evaluate(() => __jelajah.st.crowd.gajah?.lvl === 2) && (await page.locator('#pins .zpin.busy .ctag.c2').count()) >= 1);
  // konten zona diubah di server → nama di peta & panel ikut berubah tanpa refresh
  await page.evaluate(() => { const z = __mockdb.tables.zones.find(r => r.id === 'komodo'); z.name = 'Komodo Realtime'; z.short_name = 'Komodo RT'; __mockEmit('zones', 'UPDATE', z); });
  check('konten zona realtime: label pin diperbarui', await page.waitForFunction(() => /Komodo RT/.test(document.querySelector('#pins').textContent), null, { timeout: 15000 }).then(() => true, () => false));
  // koneksi putus lalu tersambung lagi → data disinkronkan ulang
  await page.evaluate(() => { __mockdb.tables.item_status.push({ destination_id: 'kbs', key: 'z:primata', closed: true, verified: null }); __mockStatus('CHANNEL_ERROR'); __mockStatus('SUBSCRIBED'); });
  await wait(900); check('sinkron ulang setelah koneksi putus', await page.evaluate(() => __jelajah.st.closedZones.has('primata')));
  await page.evaluate(() => { __mockdb.tables.item_status = __mockdb.tables.item_status.filter(r => r.key !== 'z:primata'); __mockEmit('item_status', 'UPDATE', { destination_id: 'kbs', key: 'z:primata', closed: false, verified: null }); }); await wait(300);
}
if (MOCK) {
  await page.evaluate(() => __mockEmit('announcements', 'INSERT', { id: 900, destination_id: 'kbs', text: 'Uji realtime: feeding gajah 13.30', level: 'info', auto: false, created_at: new Date().toISOString() }));
  await wait(300); check('pengumuman realtime muncul sebagai banner', /Uji realtime/.test(await page.textContent('#banner')));
  await page.evaluate(() => __mockEmit('item_status', 'UPDATE', { destination_id: 'kbs', key: 'e:jembatan', closed: true, verified: null }));
  await wait(300); check('penutupan jalur realtime diterapkan', await page.evaluate(() => __jelajah.st.closedEdges.has('jembatan')));
  await page.click('#btn-avatar'); await page.click('#acct-menu [data-m="akun"]'); await wait(300);
  await page.click('#side [data-act="rate"][data-id="5"]'); await wait(300);
  check('survei kepuasan terkirim', await hasCall(c => c.t === 'surveys' && c.payload?.rating === 5));
}
await page.click('#btn-avatar'); await page.click('#acct-menu [data-m="out"]'); await page.waitForSelector('#v-landing:not([hidden])', { timeout: T });
check('keluar → landing', await visible('#v-landing'));
await page.locator('[data-auth="masuk"]').first().click(); await page.waitForSelector('#authform');
await login('admin@kbs.id', 'jelajah1916'); await page.waitForSelector('#v-admin:not([hidden])', { timeout: T });
check('login pengelola → konsol', await visible('#v-admin'));
if (MOCK) {
  await page.waitForFunction(() => /210/.test(document.querySelector('#acontent').textContent), null, { timeout: T }).catch(() => { });
  const txt = await page.textContent('#acontent');
  check('dasbor memakai data server (QR & survei)', /210/.test(txt) && /4,5/.test(txt) && !/DATA DEMO/.test(txt));
  check('riwayat dari server dimuat', await page.evaluate(() => __jelajah.st.log.some(l => /server/.test(l.what))));
}
await page.click('.anav [data-page="peta"]'); await wait(600);
await page.locator('[data-row="z:komodo"] input').click(); await wait(600);
check('tutup zona dari konsol', await page.evaluate(() => __jelajah.st.closedZones.has('komodo')));
if (MOCK) {
  check('status tersimpan (item_status upsert)', await hasCall(c => c.t === 'item_status' && c.op === 'upsert' && c.payload?.key === 'z:komodo' && c.payload?.closed === true));
  check('pengumuman otomatis tersimpan', await hasCall(c => c.t === 'announcements' && c.payload?.auto === true));
  check('riwayat perubahan tersimpan', await hasCall(c => c.t === 'change_log' && /Komodo/.test(c.payload?.what)));
}
await page.click('.anav [data-page="keramaian"]'); await wait(300); await page.click('[data-cz="komodo"] [data-cl="2"]'); await wait(400);
check('keramaian diisi dari konsol', await page.evaluate(() => __jelajah.st.crowd.komodo?.lvl === 2) && /Ramai/.test(await page.textContent('[data-cz="komodo"] [aria-pressed="true"]')));
if (MOCK) check('keramaian tersimpan (item_status.crowd)', await hasCall(c => c.t === 'item_status' && c.op === 'upsert' && c.payload?.key === 'z:komodo' && c.payload?.crowd === 2 && !!c.payload?.crowd_at));
await page.click('.anav [data-page="pengumuman"]'); await wait(300); await page.click('#annc-f [type=submit]'); await wait(600);
if (MOCK) check('pengumuman manual tersimpan', await hasCall(c => c.t === 'announcements' && c.payload?.auto === false && /Feeding gajah/.test(c.payload?.text)));
await page.click('.anav [data-page="jadwal"]'); await wait(300);
if (MOCK) check('jadwal dari server tampil di konsol', /Feeding komodo \(server\)/.test(await page.inputValue('#sch-tbl tbody tr input[type=text]')));
await page.click('#sch-save'); await wait(500);
if (MOCK) check('jadwal disimpan lewat RPC', await hasCall(c => c.rpc === 'replace_schedule' && c.args.items.length >= 1));
await page.click('.anav [data-page="lokasi"]'); await wait(300); await page.locator('[data-ver]').first().click(); await wait(500);
if (MOCK) check('verifikasi lokasi tersimpan', await hasCall(c => c.t === 'item_status' && 'verified' in (c.payload || {})));
check('konsol keramaian: tepat 3 tingkat', await (async () => { await page.click('.anav [data-page="keramaian"]'); await wait(300); return (await page.locator('[data-cz="komodo"] [data-cl]:not(.clr)').count()) === 3 && (await page.locator('.kpi.crowdk').count()) === 3 && !/Padat/.test(await page.textContent('#acontent')); })());

if (MOCK) {
  // daftar akun baru → kode verifikasi dari email → masuk
  await page.click('#adm-logout'); await page.waitForSelector('#v-landing:not([hidden])', { timeout: T });
  await page.locator('[data-auth="daftar"]').first().click(); await page.waitForSelector('#authform');
  await page.fill('#name', 'Uji Verifikasi'); await page.fill('#email', 'uji@contoh.id'); await page.fill('#pass', 'rahasia123'); await page.check('#agree');
  await page.click('#authform [type=submit]'); await page.waitForSelector('#otp', { timeout: T });
  check('daftar → layar kode verifikasi', /uji@contoh\.id/.test(await page.textContent('#auth-sub')) && await hasCall(c => c.auth === 'signup'));
  await page.fill('#otp', '000000'); await page.click('#otpform [type=submit]'); await wait(300);
  check('kode salah ditolak', /kedaluwarsa|salah/i.test(await page.textContent('#m-otp')));
  await page.fill('#otp', '123456'); await page.click('#otpform [type=submit]'); await page.waitForSelector('#v-app:not([hidden])', { timeout: T });
  check('kode benar → akun aktif & masuk', await visible('#v-app') && await hasCall(c => c.auth === 'verify' && c.email === 'uji@contoh.id'));
  // akun yang belum verifikasi lalu mencoba masuk → diarahkan ke layar kode + kirim ulang
  await page.evaluate(() => { __mockdb.users.push({ id: 'u-x', email: 'belum@contoh.id', password: 'rahasia123', name: 'Belum', confirmed: false, code: '654321' }); });
  await page.click('#btn-avatar'); await page.click('#acct-menu [data-m="out"]'); await page.waitForSelector('#v-landing:not([hidden])', { timeout: T });
  await page.locator('[data-auth="masuk"]').first().click(); await page.waitForSelector('#authform');
  await login('belum@contoh.id', 'rahasia123'); await page.waitForSelector('#otp', { timeout: T }); await wait(300);
  check('login belum verifikasi → kirim ulang kode', await hasCall(c => c.auth === 'resend' && c.email === 'belum@contoh.id'));
}

// ---------- tampilan HP: peta penuh + panel bawah, dan GPS ----------
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, geolocation: { latitude: -7.29560, longitude: 112.73650 }, permissions: ['geolocation'] });
  const m = await ctx.newPage(); m.on('pageerror', e => errors.push('hp: ' + e.message));
  await m.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ body: '', contentType: 'text/css' }));
  let osmHits = 0; await m.route(/nominatim\.openstreetmap\.org/, r => { osmHits++; r.fulfill({ contentType: 'application/json', body: JSON.stringify([{ geojson: { type: 'Polygon', coordinates: [[[112.73379, -7.29572], [112.73657, -7.29779], [112.7378, -7.29817], [112.7391, -7.29657], [112.73793, -7.29608], [112.73654, -7.29336], [112.73379, -7.29572]]] } }]) }); });
  await m.goto(URL0 + '#masuk'); await m.waitForSelector('#v-auth:not([hidden])', { timeout: 60000 });
  await m.fill('#email', 'pengunjung@jelajah.id'); await m.fill('#pass', 'jelajah1916'); await m.click('#authform [type=submit]'); await m.waitForSelector('#v-app:not([hidden])', { timeout: T }); await m.waitForTimeout(600);
  const box = async sel => m.locator(sel).first().boundingBox();
  const mapB = await box('#slot-app'), bodyB = await box('.wbody');
  check('HP: peta memenuhi layar', Math.abs(mapB.height - bodyB.height) < 2);
  const h0 = (await box('#side')).height; check('HP: panel mulai setengah layar', h0 > bodyB.height * 0.35 && h0 < bodyB.height * 0.6);
  const g = await box('#side .grab'); const gx = g.x + g.width / 2, gy = g.y + g.height / 2;
  await m.mouse.move(gx, gy); await m.mouse.down(); await m.mouse.move(gx, gy + 150, { steps: 6 }); await m.waitForTimeout(350); await m.mouse.move(gx, gy + 320, { steps: 6 }); await m.mouse.up(); await m.waitForTimeout(500);
  const h1 = (await box('#side')).height; check('HP: panel ditarik turun → peta penuh', await m.evaluate(() => __jelajah.SHEET.state === 'peek') && h1 < 140, 'tinggi ' + Math.round(h1));
  check('HP: menu tetap terlihat saat panel turun', await m.locator('#side .mtabs').isVisible());
  // tunggu keadaan panel benar-benar berganti (runner CI lambat), bukan jeda tetap
  const sheetIs = st => m.waitForFunction(x => __jelajah.SHEET.state === x, st, { timeout: 5000 }).then(() => true, () => false);
  await m.click('#side .grab'); await sheetIs('half'); await m.waitForTimeout(450); await m.click('#side .grab'); const full = await sheetIs('full');
  const tall = await m.waitForFunction(h => document.querySelector('#side').getBoundingClientRect().height > h, bodyB.height * 0.9, { timeout: 5000 }).then(() => true, () => false);
  check('HP: ketuk pegangan → panel penuh', full && tall);
  await m.evaluate(() => __jelajah.setSheet('peek')); await m.waitForTimeout(400);
  // GPS
  await m.click('#c-loc'); await m.waitForFunction(() => __jelajah.st.user && __jelajah.st.user.src === 'gps', null, { timeout: T });
  const u1 = await m.evaluate(() => __jelajah.st.user);
  check('GPS: lat/lon diproyeksikan tepat ke peta skala nyata', Math.abs(u1.pos[0] - 2.2) < 0.15 && Math.abs(u1.pos[1] + 4.4) < 0.15 && /^dekat /.test(u1.name), JSON.stringify(u1.pos));
  check('GPS: batas kawasan diambil dari OpenStreetMap', osmHits === 1 && await m.evaluate(() => __jelajah.GPS.src === 'osm'));
  await ctx.setGeolocation({ latitude: -7.29700, longitude: 112.73800 }); await m.waitForFunction(p => { const u = __jelajah.st.user; return u && u.src === 'gps' && (u.pos[0] !== p[0] || u.pos[1] !== p[1]); }, u1.pos, { timeout: T });
  check('GPS: posisi berpindah mengikuti pengguna', true);
  await ctx.setGeolocation({ latitude: -7.2650, longitude: 112.7500 }); await m.waitForFunction(() => __jelajah.GPS.last && __jelajah.GPS.last.out > 1000, null, { timeout: T });
  check('GPS: di luar KBS tidak dipaksa masuk peta', await m.evaluate(() => !__jelajah.st.user || __jelajah.st.user.src !== 'gps'));
  await ctx.close();
}
check('tanpa error JavaScript', !errors.length, errors.slice(0, 3).join(' | '));
console.log(`${pass} lulus, ${fail} gagal`);
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

// Uji TNC7 Management dengan Firebase tiruan: pengajuan izin tercatat (tab Pengajuan Dasbor) + terbuka sendiri setelah diizinkan. Env: E2E (folder node_modules/playwright), CHROME
const { chromium } = require(process.env.E2E + '/node_modules/playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const PUB = process.argv[2] || path.join(__dirname, '..'), PORT = 8271;
const srv = http.createServer((q, r) => { let u = q.url.split('?')[0]; if (u === '/') u = '/index.html'; const f = path.join(PUB, u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', u.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'); r.end(fs.readFileSync(f)); }).listen(PORT);
const res = []; const ok = (n, c, d) => { res.push(!!c); console.log((c ? 'LULUS  ' : 'GAGAL  ') + n + (d ? '  — ' + String(d).slice(0, 300) : '')); };
const fake = (email, adaDoc) => ({
  'firebase-app.js': 'export const initializeApp = () => ({});',
  'firebase-auth.js': `export const initializeAuth = () => ({ currentUser: { uid: 'u1', email: ${JSON.stringify(email)}, displayName: 'Aulia Tes', isAnonymous: false } }); export const getAuth = initializeAuth;
    export const browserLocalPersistence = {}, indexedDBLocalPersistence = {}, browserPopupRedirectResolver = {};
    export const onAuthStateChanged = (a, cb) => { setTimeout(() => cb(a.currentUser), 50); return () => {}; };
    export class GoogleAuthProvider { setCustomParameters() {} } export const signInWithPopup = async () => {}; export const signInWithRedirect = async () => {}; export const signOut = async () => {}; export const signInAnonymously = async () => {};`,
  'firebase-firestore.js': `export const initializeFirestore = () => ({}); export const getFirestore = () => ({}); export const persistentLocalCache = () => ({}); export const persistentMultipleTabManager = () => ({});
    export const serverTimestamp = () => '__WAKTU__';
    export const collection = (db, ...n) => ({ __n: n.join('/') }); export const doc = (db, ...n) => ({ __n: n.join('/') });
    window.__snap = {}; window.__err = {}; window.__ubah = []; window.__set = [];
    export const onSnapshot = (ref, cb, err) => { window.__snap[ref.__n] = cb; window.__err[ref.__n] = err; window.__subs = (window.__subs || 0) + 1; return () => { delete window.__snap[ref.__n]; }; };
    export const getDoc = async (ref) => ({ exists: () => ${adaDoc ? 'true' : 'false'}, data: () => ({}) });
    export const setDoc = async (ref, d) => { window.__set.push([ref.__n, d]); }; export const updateDoc = async (ref, d) => { window.__ubah.push([ref.__n, d]); }; export const deleteDoc = async () => {};`,
});
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
  for (const [email, adaDoc, label] of [['y04599143@gmail.com', true, 'anggota lama'], ['baru@tes.test', false, 'akun baru'], ['nadhivaputriqothrunnada@gmail.com', false, 'email tim']]) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.route('https://www.gstatic.com/firebasejs/**', (r) => { const f = r.request().url().split('/').pop(); r.fulfill({ status: 200, contentType: 'text/javascript', body: fake(email, adaDoc)[f] || 'export {};' }); });
    await ctx.route(/cdn|fonts|cdnjs|jsdelivr|sheetjs/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`http://localhost:${PORT}/`);
    await p.waitForFunction(() => window.__snap && window.__snap['artifacts/tnc7-management/public/data/channels'], null, { timeout: 15000 });
    await p.waitForTimeout(200);
    const L = ' (' + label + ')';
    const set = await p.evaluate(() => window.__set.filter(x => x[0] === 'users/u1')), ubah = await p.evaluate(() => window.__ubah.filter(x => x[0] === 'users/u1'));
    if (label === 'anggota lama') ok('Login mencatat apps.tnc7-management + lastSeen' + L, ubah.length === 1 && ubah[0][1]['apps.tnc7-management'] === '__WAKTU__' && ubah[0][1].lastSeen === '__WAKTU__' && Object.keys(ubah[0][1]).length === 2 && !set.length, JSON.stringify(ubah));
    if (label === 'akun baru') ok('Akun baru didaftarkan pending dengan kolom yang diizinkan rules' + L, set.length === 1 && set[0][1].status === 'pending' && set[0][1].apps['tnc7-management'] === '__WAKTU__' && set[0][1].renders === 0 && set[0][1].name === 'Aulia Tes' && Object.keys(set[0][1]).every(k => ['email', 'name', 'status', 'createdAt', 'lastSeen', 'renders', 'renderSeconds', 'apps'].includes(k)), JSON.stringify(set));
    if (label === 'email tim') { ok('Email tim tidak dicatat sebagai pengajuan' + L, !set.length && !ubah.length); await ctx.close(); continue; }
    // ditolak rules
    await p.evaluate(() => window.__err['artifacts/tnc7-management/public/data/channels']({ code: 'permission-denied' }));
    await p.waitForTimeout(100);
    const teks = await p.textContent('#tnc7-kunci-teks');
    ok('Layar ditolak: pesan pengajuan terkirim' + L, /Pengajuan izin sudah dikirim/.test(teks) && await p.isVisible('#tnc7-kunci'), teks);
    ok('Memantau dokumen akun sendiri' + L, await p.evaluate(() => !!window.__snap['users/u1']));
    // admin mengizinkan aplikasi lain dulu -> tetap terkunci
    await p.evaluate(() => window.__snap['users/u1']({ data: () => ({ status: 'approved', akses: { 'tnc7-loop': true } }) }));
    await p.waitForTimeout(100);
    ok('Izin apl lain tidak membuka Management' + L, await p.isVisible('#tnc7-kunci'));
    await p.evaluate(() => { delete window.__snap['artifacts/tnc7-management/public/data/channels']; window.__snap['users/u1']({ data: () => ({ status: 'approved', akses: { 'tnc7-management': true } }) }); });
    await p.waitForTimeout(150);
    ok('Setelah diizinkan: berhenti memantau akun & langganan channel dimulai lagi' + L, await p.evaluate(() => !window.__snap['users/u1'] && !!window.__snap['artifacts/tnc7-management/public/data/channels']));
    await p.evaluate(() => window.__snap['artifacts/tnc7-management/public/data/channels']({ forEach: (f) => f({ data: () => ({ id: 'c1', name: 'Channel Tes', createdAt: 1 }) }), metadata: { fromCache: false } }));
    await p.waitForTimeout(150);
    ok('Layar kunci hilang tanpa muat ulang' + L, !(await p.isVisible('#tnc7-kunci')));
    ok('Tanpa galat JS' + L, !errs.length, errs.join(' | '));
    await ctx.close();
  }
  await b.close(); srv.close();
  console.log(res.every(Boolean) ? 'SEMUA LULUS' : 'ADA YANG GAGAL'); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });

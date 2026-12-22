import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { connect } from 'node:net';
import { createECDH, randomBytes, scryptSync } from 'node:crypto';
import { alamat, cocok, hash, penjaga, perluDiperbarui, sandiLemah } from '../server/masuk.js';
import { pikir, pikirGemini, tata, pembuka, gemini, jagaGemini } from '../server/ai.js';
import { cekWilayah, pasangDaerah } from '../public/area.js';
import { dariIklanMeta, namaKontak } from '../server/sumber.js';

const baca = f => JSON.parse(readFileSync(new URL('../' + f, import.meta.url), 'utf8')); pasangDaerah(baca('public/daerah.json'), baca('server/desa.json'));
const DIR = mkdtempSync(tmpdir() + '/dipo-'), PORT = 3977, U = `http://localhost:${PORT}`;
let srv, log = '', pusat;
const tidur = ms => new Promise(r => setTimeout(r, ms));
async function req(kue, cara, alamat, isi, tajuk = { 'content-type': 'application/json' }) {
  const r = await fetch(U + alamat, { method: cara, headers: { ...(cara === 'POST' ? tajuk : {}), cookie: kue || '' }, body: cara === 'POST' ? JSON.stringify(isi || {}) : undefined });
  return { kode: r.status, kue: r.headers.get('set-cookie')?.split(';')[0], isi: await r.json().catch(() => null) };
}
const sandi = id => new RegExp('^  ' + id + ' +(\\S+)', 'm').exec(log)[1];
const masuk = async id => (await req('', 'POST', '/api/masuk', { id, sandi: sandi(id) })).kue;
const prospek = async nomor => (await req(pusat, 'GET', '/api/state')).isi.prospek.find(p => p.nomor === nomor);
async function ngobrol(nomor, ...baris) { for (const teks of baris) { await req(pusat, 'POST', '/api/simulasi/masuk', { nomor, nama_wa: 'WA', teks }); await tidur(130); } return prospek(nomor); }

before(async () => {
  srv = spawn('node', ['server/index.js'], { env: { ...process.env, SIMULASI: '1', TUNDA_AI: '30', PORT, DATA_DIR: DIR, GEMINI_API_KEY: '', PUSAT_PASSWORD: '' } });
  srv.stdout.on('data', d => { log += d; }); srv.stderr.on('data', d => { if (!/Experimental|trace-warnings/.test(d)) console.error(String(d)); });
  for (let i = 0; i < 60 && !log.includes('Buka http'); i++) await tidur(100);
  pusat = await masuk('pusat');
});
after(() => { srv.kill(); rmSync(DIR, { recursive: true, force: true }); });

test('prospek Jabodetabek lengkap lalu dioper otomatis', async () => {
  const p = await ngobrol('081200000001', 'Halo DIPO, saya tertarik L300. Kode: META', 'DP 50 juta berapa angsurannya?', 'Bekasi', 'Reza Alvin');
  assert.equal(p.nama, 'Reza Alvin'); assert.equal(p.domisili, 'Bekasi'); assert.equal(p.unit, 'L300'); assert.match(p.catatan, /DP 50 juta/);
  assert.equal(p.sales_id, 'jakarta1'); assert.equal(p.cara, 'otomatis'); assert.equal(p.sumber, 'Meta');
  const ps = (await req(pusat, 'GET', '/api/pesan?jid=' + encodeURIComponent(p.jid))).isi;
  assert.equal(ps.filter(m => m.teks.includes('percakapan ini akan diteruskan')).length, 1);
});
test('Jabodetabek berikutnya ke Jakarta 2', async () => assert.equal((await ngobrol('081200000002', 'mau xpander cross', 'depok', 'nama saya Sinta')).sales_id, 'jakarta2'));
test('kota lain masuk ke sales yang benar', async () => {
  assert.equal((await ngobrol('081200000003', 'triton ready?', 'Krian', 'Budi')).sales_id, 'surabaya');
  assert.equal((await ngobrol('081200000004', 'pajero sport', 'Lubuk Pakam', 'Tigor')).sales_id, 'medan');
  assert.equal((await ngobrol('081200000005', 'destinator', 'saya di Bangkinang', 'Rahmat')).sales_id, 'pekanbaru');
});
test('luar cakupan tetap di pusat, lalu bisa dioper manual dan ditarik', async () => {
  let p = await ngobrol('081200000006', 'destinator', 'Bengkulu', 'Yuni');
  assert.equal(p.status, 'pusat'); assert.equal(p.sales_id, null);
  await req(pusat, 'POST', '/api/prospek/oper', { id: p.id, sales: 'pekanbaru' }); p = await prospek(p.nomor);
  assert.equal(p.sales_id, 'pekanbaru'); assert.equal(p.cara, 'manual');
  await req(pusat, 'POST', '/api/prospek/tarik', { id: p.id }); p = await prospek(p.nomor);
  assert.equal(p.status, 'pusat');
  await req(pusat, 'POST', '/api/prospek/ubah', { id: p.id, domisili: 'Medan' });
  assert.equal((await prospek(p.nomor)).sales_id, null, 'yang sudah diatur manual tidak dioper ulang otomatis');
});
test('pertanyaan tanpa tanda tanya tidak dikira domisili atau nama', async () => {
  const p = await ngobrol('081200000010', 'l300', 'DP 50 juta berapa angsurannya', 'Sidoarjo', 'harga cash berapa ya', 'Joko');
  assert.deepEqual([p.domisili, p.nama, p.sales_id], ['Sidoarjo', 'Joko', 'surabaya']); assert.match(p.catatan, /DP 50 juta.*harga cash/);
});
test('daerah tidak jelas tidak ditebak', async () => assert.equal((await ngobrol('081200000007', 'l300', 'Waru', 'Waru aja', 'Dedi')).status, 'pusat'));
const isiChat = async p => (await req(pusat, 'GET', '/api/pesan?jid=' + encodeURIComponent(p.jid))).isi;
const kotak = async p => (await req(pusat, 'GET', '/api/state')).isi.chat.find(c => c.jid === p.jid);
test('data lengkap membuat chat selesai, lalu terbuka lagi dan dijawab saat prospek chat', async () => {
  const a = await prospek('081200000002'), n = (await isiChat(a)).length;
  assert.ok((await kotak(a)).selesai);
  for (const [r, b] of [['/api/chat/kirim', { teks: 'Halo' }], ['/api/chat/ai', { nyala: false }]]) assert.equal((await req(pusat, 'POST', r, { jid: a.jid, ...b })).kode, 409);
  assert.equal((await isiChat(a)).length, n);
  const b = await ngobrol('081200000002', 'bisa tukar tambah?'), ps = await isiChat(a);
  assert.match(b.catatan, /tukar tambah/); assert.equal(b.sales_id, a.sales_id); assert.equal((await kotak(a)).selesai, null);
  assert.equal(ps.length, n + 2); assert.equal(ps.at(-1).dari, 'ai'); assert.doesNotMatch(ps.at(-1).teks, /akan diteruskan dan secepatnya|berdomisili|Galuh/);
  await ngobrol('081200000002', 'harga berapa?'); assert.match((await isiChat(a)).at(-1).teks, /untuk Xpander Cross:\n\n[^]*\n• MT: Rp348/);
  assert.equal((await req(pusat, 'POST', '/api/chat/kirim', { jid: a.jid, teks: 'Saya bantu ya' })).kode, 200);
});
test('nomor yang punya riwayat chat tetap dijawab, kecuali baru ditangani pusat', async () => {
  const db = new DatabaseSync(DIR + '/dipo.db'), lalu = Date.now() - 40 * 864e5;
  const riwayat = (nomor, waktu, dipegang) => { const jid = nomor.replace(/^0/, '62') + '@s.whatsapp.net'; db.prepare('INSERT INTO chat(jid,nomor,terakhir,ai,dipegang) VALUES(?,?,?,0,?)').run(jid, nomor, waktu, dipegang); for (const [i, d, t] of [[1, 'prospek', 'nama saya Lama, triton'], [2, 'pusat', 'Baik pak']]) db.prepare('INSERT INTO pesan(id,jid,dari,teks,waktu) VALUES(?,?,?,?,?)').run('r' + i, jid, d, t, waktu + i); };
  riwayat('081200000020', lalu, null); riwayat('081200000021', Date.now() - 36e5, null); riwayat('081200000022', Date.now() - 36e5, Date.now() - 36e5); riwayat('081200000023', lalu, lalu); db.close();
  for (const n of ['081200000020', '081200000021', '081200000023']) {
    const p = await ngobrol(n, 'mau tanya mobil'), ps = await isiChat(p);
    assert.equal(ps.length, 4, n); assert.match(ps.at(-1).teks, /^Halo Bapak\/Ibu, selamat .* Galuh[^]*Unit apa/); assert.equal(p.nama, null, 'riwayat lama tidak dipakai sebagai data');
  }
  await ngobrol('081200000022', 'mau tanya mobil'); assert.equal((await isiChat({ jid: '6281200000022@s.whatsapp.net' })).length, 3);
});
test('database lama ditambah kolom tanpa kehilangan data', async () => {
  const d = mkdtempSync(tmpdir() + '/dipo-lama-'), db = new DatabaseSync(d + '/dipo.db'), kini = Date.now();
  db.exec(`CREATE TABLE chat(jid TEXT PRIMARY KEY, nomor TEXT, nama_wa TEXT, terakhir INTEGER, cuplikan TEXT, belum_dibaca INTEGER DEFAULT 0, ai INTEGER DEFAULT 0, balasan_ai INTEGER DEFAULT 0);
    CREATE TABLE pesan(id TEXT, jid TEXT NOT NULL, dari TEXT NOT NULL, teks TEXT, media TEXT, mime TEXT, waktu INTEGER NOT NULL, PRIMARY KEY(jid,id));
    CREATE TABLE prospek(id INTEGER PRIMARY KEY AUTOINCREMENT, jid TEXT UNIQUE, nama TEXT, domisili TEXT, kota_resmi TEXT, unit TEXT, nomor TEXT, catatan TEXT, sapaan TEXT, sumber TEXT, dibuat INTEGER NOT NULL, lengkap INTEGER, ditutup INTEGER, sales_id TEXT, cara TEXT, tahan INTEGER DEFAULT 0, dikirim INTEGER, dibuka INTEGER, wa_dibuka INTEGER, dihubungi INTEGER);
    CREATE TABLE setelan(kunci TEXT PRIMARY KEY, nilai TEXT); INSERT INTO setelan VALUES('wa_sejak','${kini - 1000}');
    INSERT INTO chat(jid,ai) VALUES('a',1),('b',0),('c',0); INSERT INTO prospek(jid,dibuat,ditutup) VALUES('a',1,5);
    INSERT INTO pesan(id,jid,dari,waktu) VALUES('1','b','pusat',${kini}),('2','c','pusat',${kini - 5000});`); db.close();
  for (let i = 0; i < 2; i++) execFileSync('node', ['-e', "await import('./server/db.js')", '--input-type=module'], { env: { ...process.env, DATA_DIR: d }, stdio: 'pipe' });
  const h = new DatabaseSync(d + '/dipo.db'), r = h.prepare('SELECT jid,selesai,dipegang FROM chat ORDER BY jid').all().map(x => [x.jid, x.selesai, x.dipegang]); h.close(); rmSync(d, { recursive: true, force: true });
  assert.deepEqual(r, [['a', 5, null], ['b', null, kini], ['c', null, null]]);
});
test('balasan pusat menghentikan AI', async () => {
  const p = await ngobrol('081200000008', 'halo'); await req(pusat, 'POST', '/api/chat/kirim', { jid: p.jid, teks: 'Saya bantu ya' });
  await ngobrol('081200000008', 'l300'); assert.equal((await prospek('081200000008')).unit, null);
});
test('sales hanya melihat miliknya dan tidak bisa memakai fitur pusat', async () => {
  const s = await masuk('surabaya'), st = (await req(s, 'GET', '/api/state')).isi;
  assert.deepEqual(Object.keys(st).sort(), ['prospek', 'sandi_sendiri']); st.prospek.reverse(); assert.deepEqual(st.prospek.map(p => p.nama), ['Budi', 'Joko']); assert.ok(!('jid' in st.prospek[0])); assert.equal(st.prospek[0].sumber, 'Google');
  const lain = await prospek('081200000001');
  assert.equal((await req(s, 'POST', '/api/inbox/buka', { id: lain.id })).kode, 404);
  for (const r of ['/api/prospek/oper', '/api/chat/kirim', '/api/sales/sandi', '/api/setelan', '/api/wa/sambung']) assert.equal((await req(s, 'POST', r, { id: 1 })).kode, 404);
  assert.equal((await req(s, 'GET', '/api/pesan?jid=x')).kode, 404);
  await req(s, 'POST', '/api/inbox/buka', { id: st.prospek[0].id }); assert.ok((await prospek('081200000003')).dibuka);
});
test('sales menandai prospek sudah di-chat, bisa dibatalkan, dan terlihat pusat', async () => {
  const s = await masuk('surabaya'), id = (await prospek('081200000003')).id, lihat = async () => (await prospek('081200000003'));
  await req(s, 'POST', '/api/inbox/wa', { id }); assert.ok((await lihat()).wa_dibuka); assert.equal((await lihat()).dihubungi, null, 'membuka WhatsApp saja belum menandai');
  await req(s, 'POST', '/api/inbox/hubungi', { id, sudah: true }); assert.ok((await lihat()).dihubungi);
  await req(s, 'POST', '/api/inbox/hubungi', { id, sudah: false }); assert.equal((await lihat()).dihubungi, null);
  const lain = (await prospek('081200000001')).id; assert.equal((await req(s, 'POST', '/api/inbox/hubungi', { id: lain, sudah: true })).kode, 404);
  await req(s, 'POST', '/api/inbox/hubungi', { id, sudah: true }); await req(pusat, 'POST', '/api/prospek/oper', { id, sales: 'medan' }); assert.equal((await lihat()).dihubungi, null, 'tanda diulang saat pindah sales');
});
test('keamanan masuk', async () => {
  assert.equal((await req('', 'GET', '/api/state')).kode, 401);
  assert.equal((await req(pusat, 'POST', '/api/setelan', {}, { 'content-type': 'text/plain' })).kode, 415);
  for (const f of ['/../server/db.js', '/%2e%2e/.env', '/daerah.json']) assert.equal((await fetch(U + f)).status, 404);
  const lama = await masuk('medan'); await req(pusat, 'POST', '/api/sales/sandi', { id: 'medan' });
  assert.equal((await req(lama, 'GET', '/api/state')).kode, 401);
  let r; for (let i = 0; i < 9; i++) r = await req('', 'POST', '/api/masuk', { id: 'pekanbaru', sandi: 'salah' }); assert.equal(r.kode, 429);
});
test('jawaban Gemini dibaca dan data lama tidak hilang', async () => {
  let badan;
  const ambil = async (_, o) => { badan = JSON.parse(o.body); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ nama: '', domisili: 'Waru', kota_resmi: 'Kab. Sidoarjo', unit: 'L300', nomor: 'abc', catatan: 'DP 50 juta', sapaan: 'Bapak', ke_admin: false, balasan: 'Baik' }) }] } }] })); };
  const o = await pikirGemini({ prospek: { nama: 'Adi', nomor: '0812' }, pesan: [{ dari: 'prospek', teks: 'waru' }], unit: ['L300'], info: '-' }, { kunci: 'x', ambil });
  assert.equal(o.nama, 'Adi'); assert.equal(o.nomor, '0812'); assert.equal(o.kota_resmi, 'Kab. Sidoarjo'); assert.equal(badan.generationConfig.responseMimeType, 'application/json'); assert.ok(badan.generationConfig.responseJsonSchema.properties.domisili);
});
test('pembuka mengikuti jam WIB', () => {
  for (const [utc, waktu] of [['21:00', 'pagi'], ['03:59', 'pagi'], ['04:00', 'siang'], ['08:00', 'sore'], ['11:00', 'malam'], ['20:59', 'malam']])
    assert.equal(pembuka(new Date(`2026-12-22T${utc}:00Z`)), `Halo Bapak/Ibu, selamat ${waktu}, dengan saya Galuh dari Dealer Mitsubishi DIPO.`);
});
test('harga dijawab, diskon dikonfirmasi, dan data tetap diminta', async () => {
  const balasan = async p => (await req(pusat, 'GET', '/api/pesan?jid=' + encodeURIComponent(p.jid))).isi.filter(m => m.dari === 'ai').map(m => m.teks);
  const b = await balasan(await ngobrol('081200000011', 'harga berapa?', 'l300', 'ada diskon?', 'Bekasi', 'Andi'));
  assert.match(b[0], /^Halo Bapak\/Ibu, selamat (pagi|siang|sore|malam), dengan saya Galuh dari Dealer Mitsubishi DIPO\./); assert.match(b[0], /Unit apa/);
  assert.match(b[1], /OTR Jabodetabek untuk L300:\n\n• Pick Up Flat Deck: Rp245\.500\.000\n• Cab Chassis: Rp243\.000\.000\n\nHarga bisa berubah[^]*\n\n[^\n]*berdomisili/); assert.doesNotMatch(b[1], /Triton/);
  assert.match(b[2], /diskon, stok, dan angsuran, kami perlu konfirmasi dulu ke tim sales kami[^]*berdomisili/);
  assert.equal(b.filter(t => t.includes('dengan saya Galuh')).length, 1); assert.equal(b.filter(t => t.includes('Rp243')).length, 1);
  const c = await balasan(await ngobrol('081200000012', 'harga fuso canter?', 'Depok', 'Tono, harga berapa?'));
  assert.match(c[0], /Untuk harga Fuso Canter, kami perlu konfirmasi/);
});
test('lampiran iklan Meta dikenali, pesan biasa tidak', () => {
  const iklan = a => ({ extendedTextMessage: { text: 'Halo', contextInfo: a } });
  for (const a of [{ externalAdReply: { sourceUrl: 'https://fb.me/abc' } }, { externalAdReply: { sourceUrl: 'https://www.instagram.com/p/abc' } }, { externalAdReply: { sourceType: 'ad' } }, { externalAdReply: { ctwaClid: 'x' } }, { entryPointConversionSource: 'ctwa_ad' }, { conversionSource: 'FB_Ads' }]) assert.equal(dariIklanMeta(iklan(a)), true, JSON.stringify(a));
  for (const x of [null, { conversation: 'https://fb.me/abc' }, iklan(undefined), iklan({}), iklan({ externalAdReply: { sourceUrl: 'https://contoh-fb.me/abc' } }), { extendedTextMessage: { text: 'https://www.instagram.com/p/abc', matchedText: 'https://www.instagram.com/p/abc' } }]) assert.equal(dariIklanMeta(x), false, JSON.stringify(x));
});
test('sumber prospek ditandai Meta atau Google', async () => {
  const kirim = async (nomor, teks, meta) => { await req(pusat, 'POST', '/api/simulasi/masuk', { nomor, nama_wa: 'WA', teks, meta }); await tidur(130); return (await prospek(nomor)).sumber; };
  assert.equal(await kirim('081200000031', 'Halo, saya tadi lihat iklan L300', true), 'Meta'); assert.equal(await kirim('081200000031', 'Bekasi'), 'Meta');
  assert.equal(await kirim('081200000032', 'mau tanya l300'), 'Google'); assert.equal(await kirim('081200000032', 'Halo', true), 'Meta', 'iklan yang datang belakangan tetap ditandai');
  assert.equal(await kirim('081200000033', 'Halo. Kode: GOOGLE'), 'Google');
});
test('nama WhatsApp dipakai sebelum prospek menyebut namanya', async () => {
  assert.deepEqual(namaKontak({ notify: 'Adhit', name: 'Adhit Kantor' }), { nama: 'Adhit', profil: true });
  assert.deepEqual(namaKontak({ name: '+62 822-0000-0000', verifiedName: 'Toko Contoh' }), { nama: 'Toko Contoh', profil: false });
  for (const c of [null, {}, { name: '+62 822-0000-0000' }, { notify: ' ' }]) assert.equal(namaKontak(c), null);
  await req(pusat, 'POST', '/api/simulasi/masuk', { nomor: '081200000041', nama_wa: 'Adhit', teks: 'mau tanya l300' }); await tidur(130);
  const p = await prospek('081200000041'); assert.equal(p.nama_wa, 'Adhit'); assert.equal(p.nama, null, 'AI tetap menanyakan nama');
});
test('berkas untuk memasang aplikasi tersedia', async () => {
  const m = await fetch(U + '/manifest.webmanifest'), isi = await m.json(), html = await (await fetch(U)).text(); assert.equal(isi.display, 'standalone');
  for (const f of ['manifest.webmanifest', 'ikon-180.png', 'mitsubishi.png', 'dipo.png']) assert.equal((await fetch(U + '/' + f)).status, 200, f);
  for (const i of isi.icons) { const b = Buffer.from(await (await fetch(U + '/' + i.src)).arrayBuffer()); assert.equal(b.readUInt32BE(16) + 'x' + b.readUInt32BE(20), i.sizes, i.src); }
  assert.match(html, /rel="manifest"/); assert.match(html, /apple-touch-icon/);
});
const HP = { endpoint: 'https://fcm.googleapis.com/fcm/send/contoh', keys: { p256dh: createECDH('prime256v1').generateKeys('base64url'), auth: Buffer.alloc(16, 7).toString('base64url') } };
const dikabari = akun => log.split('\n').filter(b => b.startsWith(`[Notif] ${akun} `)).map(b => JSON.parse(b.slice(9 + akun.length)));
test('pusat dikabari setiap chat masuk, sales dikabari setiap prospek baru', async () => {
  const s0 = dikabari('medan').length, k = (await req(pusat, 'GET', '/api/state')).isi.setelan; assert.ok(!JSON.stringify(k).includes('privateKey'));
  const p = await ngobrol('081200000051', 'triton', 'Binjai'), pesan = () => dikabari('pusat').filter(n => n.tag === 'chat-' + p.jid);
  assert.deepEqual(pesan().map(n => n.isi), ['triton', 'Binjai']); assert.equal(dikabari('medan').length, s0);
  await ngobrol('081200000051', 'Contoh Satu'); assert.equal(pesan().length, 3);
  assert.deepEqual(dikabari('medan').slice(s0).map(n => [n.judul, n.isi, n.buka]), [['Prospek baru: Contoh Satu', 'Triton, Binjai', '#prospek=' + p.id]]);
  const b0 = dikabari('surabaya').length; for (let i = 0; i < 2; i++) await req(pusat, 'POST', '/api/prospek/oper', { id: p.id, sales: 'surabaya' });
  assert.equal(dikabari('surabaya').length, b0 + 1);
});
test('perangkat didaftarkan per akun dan dihapus saat keluar atau kata sandi diganti', async () => {
  const db = new DatabaseSync(DIR + '/dipo.db'), milik = () => db.prepare('SELECT akun_id a FROM perangkat').all().map(x => x.a);
  assert.equal((await req('', 'GET', '/api/notif')).kode, 401); assert.equal((await req('', 'POST', '/api/notif', HP)).kode, 401);
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://fcm.googleapis.com.jahat.id/x', 'https://127.0.0.1/x', '']) assert.equal((await req(pusat, 'POST', '/api/notif', { ...HP, endpoint })).kode, 400, endpoint);
  const s = await masuk('surabaya'); assert.equal((await req(s, 'POST', '/api/notif', HP)).kode, 200); assert.deepEqual(milik(), ['surabaya']);
  await req(pusat, 'POST', '/api/notif/hapus', HP); assert.deepEqual(milik(), ['surabaya'], 'akun lain tidak bisa menghapus');
  await req(s, 'POST', '/api/notif/hapus', HP); assert.deepEqual(milik(), []);
  await req(s, 'POST', '/api/notif', HP); await req(pusat, 'POST', '/api/sales/sandi', { id: 'surabaya' }); assert.deepEqual(milik(), []); db.close();
});
test('notifikasi dikirim ke semua perangkat, dicoba lagi, dan perangkat mati dihapus', async () => {
  const d = mkdtempSync(tmpdir() + '/dipo-notif-'), kode = `
    const N = await import('./server/notif.js'), D = await import('./server/db.js'), w = await import('web-push'); D.siapkanAkun();
    const hp = ${JSON.stringify(HP)}; for (const x of ['a', 'b', 'c']) N.daftar('medan', N.sahkan({ ...hp, endpoint: 'https://web.push.apple.com/' + x }));
    const n = {}, kirim = async (l, badan, o) => { const x = l.endpoint.at(-1); n[x] = (n[x] || 0) + 1; const r = w.generateRequestDetails(l, badan, o); if (r.headers.TTL !== 86400 || !r.body.length) throw new Error('rusak'); if (x === 'b') throw Object.assign(new Error('x'), { statusCode: 410 }); if (x === 'c' && n.c < 3) throw Object.assign(new Error('x'), { statusCode: 503 }); };
    await N.kabari('medan', { judul: 'J'.repeat(500), isi: '😀'.repeat(3000), tag: 't', buka: '' }, { kirim, jeda: 1 });
    console.log(JSON.stringify([n, D.semua('SELECT endpoint e FROM perangkat ORDER BY 1').map(x => x.e.at(-1))]));`;
  const h = execFileSync('node', ['--input-type=module', '-e', kode], { env: { ...process.env, DATA_DIR: d }, stdio: ['ignore', 'pipe', 'pipe'] }).toString(); rmSync(d, { recursive: true, force: true });
  assert.deepEqual(JSON.parse(h.trim().split('\n').at(-1)), [{ a: 1, b: 1, c: 3 }, ['a', 'c']]);
});
test('domisili dikenali dari desa sampai provinsi', () => {
  const sales = t => cekWilayah(t).sales.join(), tanya = t => !!cekWilayah(t).belumPasti;
  for (const [t, s] of Object.entries({ 'Tarai Bangun': 'pekanbaru', 'Kampar Riau': 'pekanbaru', 'Kec. Tampan': 'pekanbaru', 'provinsi Riau': 'pekanbaru', Sumut: 'medan', 'Tanjung Morawa': 'medan', jatim: 'surabaya', 'desa Kedungrejo, Waru': 'surabaya', 'DKI Jakarta': 'jakarta1,jakarta2', 'Bogor Jawa Barat': 'jakarta1,jakarta2', 'Dumai, Riau': '', 'Kepulauan Riau': '', Banten: '', Sukamaju: '', Bali: '', Solo: '' })) assert.equal(sales(t), s, t);
  for (const t of ['Riau', 'jatim', 'Banten', 'Waru', 'Sukamaju', 'entah']) assert.ok(tanya(t), t);
  for (const t of ['Kampar', 'Dumai', 'Bali', 'DKI Jakarta', 'Bandung', 'Aceh']) assert.ok(!tanya(t), t);
  assert.equal(cekWilayah('Waru', 'Kab. Sidoarjo').sales[0], 'surabaya'); assert.ok(cekWilayah('Waru', 'Kota Medan').belumPasti, 'kota di luar kemungkinan tidak dipercaya');
});
test('kota ditanyakan satu kali kalau domisili belum jelas', async () => {
  const tanya = async p => (await isiChat(p)).filter(m => m.dari === 'ai' && /-nya di kota atau kabupaten mana ya/.test(m.teks)).length;
  let p = await ngobrol('081200000061', 'pajero sport', 'Riau'); assert.equal(p.domisili, null); assert.equal(await tanya(p), 1);
  p = await ngobrol('081200000061', 'kampar'); assert.equal(p.domisili, 'Kampar'); p = await ngobrol('081200000061', 'Contoh A'); assert.equal(p.sales_id, 'pekanbaru');
  p = await ngobrol('081200000062', 'pajero sport', 'Riau', 'riau aja', 'Contoh B'); assert.deepEqual([p.domisili, p.sales_id, await tanya(p)], ['Riau', 'pekanbaru', 1]);
  p = await ngobrol('081200000063', 'l300', 'Sukamaju', 'deli serdang', 'Contoh C'); assert.equal(p.sales_id, 'medan');
  p = await ngobrol('081200000064', 'l300', 'Tarai Bangun', 'Contoh D'); assert.deepEqual([p.sales_id, await tanya(p)], ['pekanbaru', 0]);
});
test('Gemini: format cadangan dicoba, kota ditanyakan, dan kegagalan tercatat', async () => {
  const jawab = o => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ nama: '', domisili: 'Riau', kota_resmi: '', unit: 'L300', nomor: '', catatan: '', sapaan: 'Bapak', ke_admin: false, jawaban: '', balasan: 'Siapa namanya?', ...o }) }] } }] }));
  const ctx = { prospek: { nomor: '0812' }, pesan: [{ dari: 'prospek', teks: 'riau' }], unit: ['L300'], info: '-' }, kirim = [];
  const o = await pikirGemini(ctx, { kunci: 'x', ambil: async (_, r) => { kirim.push(JSON.parse(r.body).generationConfig); return kirim.length === 1 ? new Response('{"error":{"message":"Unknown name"}}', { status: 400 }) : jawab(); } });
  assert.ok(kirim[0].responseJsonSchema); assert.equal(kirim[1].responseFormat.text.mimeType, 'APPLICATION_JSON'); assert.equal(o.domisili, null); assert.match(o.balasan, /Riau-nya di kota atau kabupaten mana ya/);
  const lagi = await pikirGemini({ ...ctx, pesan: [...ctx.pesan, { dari: 'ai', teks: o.balasan }, { dari: 'prospek', teks: 'riau aja' }] }, { kunci: 'x', ambil: async () => jawab() }); assert.equal(lagi.domisili, 'Riau'); assert.equal(lagi.balasan, 'Siapa namanya?');
  gemini.ada = true; let n = 0;
  const salah = console.error; console.error = () => {};
  try { const c = await pikir(ctx, { kunci: 'x', jeda: 1, ambil: async () => { n++; return new Response('quota', { status: 429 }); } }); assert.equal(n, 2); assert.ok(c.balasan); assert.equal(gemini.oke, false); assert.match(gemini.salah, /Kuota/);
    await pikir(ctx, { kunci: 'x', ambil: async () => new Response('API key not valid', { status: 400 }) }); assert.match(gemini.salah, /Kunci API ditolak/); await pikir(ctx, { kunci: 'x', ambil: async () => jawab() }); assert.equal(gemini.oke, true); } finally { console.error = salah; gemini.ada = false; }
  // Dicek sendiri: gagal dulu, dicoba lagi, lalu berhenti setelah berjalan.
  gemini.ada = true; gemini.oke = null; let k = 0, kabar = 0; console.error = () => {}; const catat = console.log; console.log = () => {};
  const t = jagaGemini(() => { kabar++; }, { kunci: 'x', jeda: 20, ambil: async () => { k++; return k === 1 ? new Response('kunci', { status: 403 }) : jawab(); } });
  try { for (let i = 0; i < 100 && gemini.oke !== true; i++) await tidur(10); assert.equal(gemini.oke, true); assert.equal(kabar, 2); await tidur(80); assert.equal(k, 2, 'tidak memakai kuota lagi setelah berjalan'); } finally { clearInterval(t); console.error = salah; console.log = catat; gemini.ada = false; }
  assert.equal(jagaGemini(() => {}), undefined, 'tanpa kunci tidak ada yang dicek');
});
test('chat dihapus pusat, lalu nomor yang sama mulai dari awal', async () => {
  const p = await ngobrol('081200000071', 'l300', 'Medan', 'Contoh Hapus'), lain = await prospek('081200000064'), n = (await isiChat(lain)).length; assert.equal(p.sales_id, 'medan');
  assert.equal((await req(await masuk('jakarta1'), 'POST', '/api/chat/hapus', { jid: p.jid })).kode, 404); assert.equal((await req('', 'POST', '/api/chat/hapus', { jid: p.jid })).kode, 401); assert.ok(await prospek('081200000071'));
  const db = new DatabaseSync(DIR + '/dipo.db'), f = DIR + '/media/contoh-hapus'; writeFileSync(f, 'x'); db.prepare("INSERT INTO pesan(id,jid,dari,media,mime,waktu) VALUES('m1',?,'prospek','contoh-hapus','image/png',1)").run(p.jid); db.close();
  assert.equal((await req(pusat, 'POST', '/api/chat/hapus', { jid: p.jid })).kode, 200);
  assert.equal(await prospek('081200000071'), undefined); assert.equal(await kotak(p), undefined); assert.equal((await isiChat(p)).length, 0); assert.ok(!existsSync(f)); assert.equal((await isiChat(lain)).length, n);
  assert.equal((await req(pusat, 'POST', '/api/chat/hapus', { jid: p.jid })).kode, 404);
  const b = await ngobrol('081200000071', 'halo'), ps = await isiChat(b); assert.notEqual(b.id, p.id); assert.deepEqual([b.nama, b.domisili, b.unit, b.sales_id], [null, null, null, null]); assert.match(ps.at(-1).teks, /Galuh[^]*Unit apa/);
  assert.equal((await ngobrol('081200000071', 'triton', 'Sidoarjo', 'Contoh Baru')).sales_id, 'surabaya');
});
const login = async (id, sandi, { kue = '', tajuk = {}, u = U } = {}) => { const r = await fetch(u + '/api/masuk', { method: 'POST', headers: { 'content-type': 'application/json', cookie: kue, ...tajuk }, body: JSON.stringify({ id, sandi }) }); return { kode: r.status, kue: r.headers.getSetCookie(), isi: await r.json() }; };
test('tebakan kata sandi dibatasi, tetapi pemilik akun tidak bisa dikunci orang lain', async () => {
  const id = 'jakarta1', sah = await login(id, sandi(id)); assert.equal(sah.kode, 200);
  const kenal = sah.kue.find(k => k.startsWith('kenal=')).split(';')[0];
  const serang = await Promise.all(Array.from({ length: 14 }, (_, i) => login(id, 'tebak' + i))), kode = serang.map(r => r.kode);
  assert.equal(kode.filter(k => k === 401).length, 8, 'percobaan bersamaan ikut dibatasi'); assert.ok(kode.every(k => k === 401 || k === 429));
  assert.equal((await login(id, sandi(id))).kode, 429, 'perangkat asing diblokir walaupun kata sandinya benar');
  assert.equal((await login(id, sandi(id), { kue: kenal })).kode, 200, 'perangkat yang dikenal tetap bisa masuk');
  assert.equal((await login(id, 'salah', { kue: kenal })).kode, 401, 'tanda perangkat saja tidak cukup');
  assert.equal((await login(id, sandi(id), { kue: 'kenal=' + 'a'.repeat(32) + '.' + 'b'.repeat(64) })).kode, 429, 'tanda palsu ditolak');
  assert.equal((await login('pekanbaru', 'x', { kue: kenal })).kode, 429, 'tanda milik akun lain tidak berlaku');
  const db = new DatabaseSync(DIR + '/dipo.db'); assert.ok(db.prepare("SELECT n FROM gagal WHERE kunci='a:jakarta1'").get().n >= 8, 'tersimpan di database'); db.close();
  assert.deepEqual((await login('tidakada', 'x')).isi, (await login('medan', 'x')).isi, 'pesan sama untuk akun yang tidak ada');
  const db2 = new DatabaseSync(DIR + '/dipo.db'); db2.exec('DELETE FROM gagal'); db2.close();
});
test('batas per alamat tidak terhapus oleh satu login yang sah', () => {
  const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE gagal(kunci TEXT PRIMARY KEY, n INTEGER NOT NULL, t INTEGER NOT NULL)'); const j = penjaga(db);
  for (let i = 0; i < 20; i++) assert.ok(j.coba(['a:x' + i, 'i:1'])); assert.ok(j.coba(['a:sah', 'i:1'])); j.berhasil(['a:sah', 'i:1']);
  assert.equal(db.prepare("SELECT n FROM gagal WHERE kunci='i:1'").get().n, 20); for (let i = 0; i < 10; i++) j.coba(['a:y' + i, 'i:1']); assert.equal(j.coba(['a:z', 'i:1']), false);
  db.exec('UPDATE gagal SET t=1'); assert.ok(j.coba(['a:z', 'i:1']), 'terbuka lagi setelah 15 menit');
  const r = (x, a = '10.0.0.1') => ({ headers: { 'x-real-ip': x }, socket: { remoteAddress: a } }); assert.equal(alamat(r('1.2.3.4'), true), '1.2.3.4'); assert.equal(alamat(r('1.2.3.4'), false), '10.0.0.1'); assert.equal(alamat(r('ngawur'), true), '10.0.0.1');
});
test('kata sandi lama tetap berlaku lalu diperkuat, dan yang lemah ditolak', async () => {
  const g = randomBytes(16), db = new DatabaseSync(DIR + '/dipo.db'), lihat = () => db.prepare("SELECT sandi FROM akun WHERE id='jakarta2'").get().sandi;
  db.prepare("UPDATE akun SET sandi=? WHERE id='jakarta2'").run(g.toString('hex') + ':' + scryptSync('contoh-lama', g, 32).toString('hex')); assert.ok(perluDiperbarui(lihat()));
  assert.equal((await login('jakarta2', 'contoh-lamaa')).kode, 401); assert.ok(perluDiperbarui(lihat())); assert.equal((await login('jakarta2', 'contoh-lama')).kode, 200); assert.ok(!perluDiperbarui(lihat())); assert.equal((await login('jakarta2', 'contoh-lama')).kode, 200); db.close();
  const h = hash('a'); assert.ok(await cocok('a', h)); assert.ok(!await cocok('b', h)); assert.ok(!await cocok('a', undefined));
  for (const s of ['pendek', 'aaaaaaaaaaaaaa', 'mitsubishi123', 'pusatdipo12345', 'x'.repeat(300)]) assert.ok(sandiLemah(s, 'pusat'), s); assert.equal(sandiLemah('kopi-jendela-sepeda-7', 'pusat'), null);
  assert.equal((await req(pusat, 'GET', '/api/state')).isi.sandi_awal, true); assert.equal((await req(pusat, 'POST', '/api/sandi', { lama: sandi('pusat'), baru: 'mitsubishi123' })).kode, 400);
  const lama = pusat, r = await req(pusat, 'POST', '/api/sandi', { lama: sandi('pusat'), baru: 'kopi-jendela-sepeda-7' }); assert.equal(r.kode, 200); pusat = r.kue;
  assert.equal((await req(lama, 'GET', '/api/state')).kode, 401, 'perangkat lain keluar'); const st = (await req(pusat, 'GET', '/api/state')).isi; assert.equal(st.sandi_awal, false); assert.ok(!JSON.stringify(st).includes('v2:'));
});
test('permintaan dari situs lain ditolak, dan tajuk keamanan terpasang di mode HTTPS', async () => {
  const json = { 'content-type': 'application/json' }; assert.equal((await req(pusat, 'POST', '/api/setelan', {}, { ...json, 'sec-fetch-site': 'cross-site' })).kode, 403); assert.equal((await req(pusat, 'POST', '/api/setelan', {}, { ...json, 'sec-fetch-site': 'same-origin' })).kode, 200);
  const kode = await new Promise((ok, gagal) => { const c = connect(PORT, 'localhost', () => c.write('GET // HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n')); c.on('data', d => ok(String(d).split(' ')[1])); c.on('error', gagal); }); assert.equal(kode, '400');
  const d = mkdtempSync(tmpdir() + '/dipo-https-'), p = spawn('node', ['server/index.js'], { env: { ...process.env, SIMULASI: '1', HTTPS: '1', PORT: 3978, DATA_DIR: d, GEMINI_API_KEY: '', PUSAT_PASSWORD: 'contoh-uji-saja' } }); let l = ''; p.stdout.on('data', x => { l += x; });
  try { for (let i = 0; i < 80 && !l.includes('Buka http'); i++) await tidur(100);
    const u = 'http://localhost:3978', h = (await fetch(u)).headers; assert.match(h.get('strict-transport-security'), /max-age/); assert.match(h.get('x-robots-tag'), /noindex/); assert.doesNotMatch(await (await fetch(u + '/app.js')).text(), /pusat atau jakarta1/);
    const r = await login('pusat', 'contoh-uji-saja', { u }); assert.equal(r.kode, 200); for (const k of r.kue) assert.match(k, /^__Host-(sesi|kenal)=.*Path=\/; HttpOnly; SameSite=Strict; .*Secure/);
    assert.equal((await fetch(u + '/api/state', { headers: { cookie: r.kue[0].split(';')[0] } })).status, 200); assert.equal((await fetch(u + '/api/state', { headers: { cookie: r.kue[0].split(';')[0].replace('__Host-', '') } })).status, 401);
  } finally { p.kill(); await new Promise(x => p.on('exit', x)); rmSync(d, { recursive: true, force: true }); }
});
test('sales membuat kata sandi sendiri tanpa bantuan pusat', async () => {
  const awal = (await req(pusat, 'POST', '/api/sales/sandi', { id: 'surabaya' })).isi.sandi, r1 = await login('surabaya', awal), s = r1.kue.find(k => k.startsWith('sesi=')).split(';')[0];
  const milik = async id => (await req(pusat, 'GET', '/api/state')).isi.sales.find(x => x.id === id).sendiri, medan = await milik('medan');
  assert.equal((await req(s, 'GET', '/api/state')).isi.sandi_sendiri, false); assert.equal(await milik('surabaya'), 0);
  assert.equal((await req(s, 'POST', '/api/sandi', { lama: 'salah', baru: 'payung-kereta-melati-4' })).kode, 403); assert.equal((await req(s, 'POST', '/api/sandi', { lama: awal, baru: 'surabaya12345' })).kode, 400);
  const g = await req(s, 'POST', '/api/sandi', { lama: awal, baru: 'payung-kereta-melati-4', id: 'medan' }); assert.equal(g.kode, 200);
  assert.equal(await milik('surabaya'), 1); assert.equal(await milik('medan'), medan, 'akun lain tidak tersentuh');
  assert.equal((await req(s, 'GET', '/api/state')).kode, 401, 'sesi lama keluar'); assert.equal((await login('surabaya', awal)).kode, 401); assert.equal((await login('surabaya', 'payung-kereta-melati-4')).kode, 200);
  await req(pusat, 'POST', '/api/sales/sandi', { id: 'surabaya' }); assert.equal(await milik('surabaya'), 0, 'dibuatkan pusat lagi berarti diminta membuat lagi');
});
test('pusat bisa mengetik kata sandi pilihan sales', async () => {
  const set = b => req(pusat, 'POST', '/api/sales/sandi', b), milik = async id => (await req(pusat, 'GET', '/api/state')).isi.sales.find(x => x.id === id).sendiri;
  await set({ id: 'jakarta2' }); const s = await login('jakarta2', (await set({ id: 'jakarta2', baru: '' })).isi.sandi); assert.equal(s.kode, 200); assert.equal(await milik('jakarta2'), 0);
  for (const baru of ['pendek', 'jakarta212345']) assert.equal((await set({ id: 'jakarta2', baru })).kode, 400); assert.equal((await req(s.kue.find(k => k.startsWith('sesi=')).split(';')[0], 'GET', '/api/state')).kode, 200, 'yang ditolak tidak mengubah apa pun');
  assert.equal((await set({ id: 'jakarta2', baru: 'Sepatu Biru 2 Pasang' })).kode, 200); assert.equal(await milik('jakarta2'), 1); assert.equal((await login('jakarta2', 'Sepatu Biru 2 Pasang')).kode, 200);
  assert.equal((await set({ id: 'pusat', baru: 'Sepatu Biru 2 Pasang' })).kode, 404, 'tidak bisa dipakai untuk akun pusat');
});
test('jawaban harga dari Gemini ditulis rapi satu tipe per baris', async () => {
  const harga = 'Pajero Sport - Dakar 4x2 AT: Rp694.000.000\nPajero Sport - GLX 4x4 MT: Rp620.500.000\nPajero Sport - Exceed 4x2 MT: Rp591.000.000\nL300 - Cab Chassis: Rp243.000.000', o = { harga, unit: 'Pajero Sport' };
  const rapi = 'Berikut harga OTR Jabodetabek untuk Pajero Sport:\n\n• Dakar 4x2 AT: Rp694.000.000\n• GLX 4x4 MT: Rp620.500.000\n• Exceed 4x2 MT: Rp591.000.000\n\nHarga bisa berubah, dan warna tertentu bisa lebih tinggi.', tanya = 'Boleh tahu saat ini Bapak/Ibu berdomisili di mana?';
  assert.equal(tata(`{HARGA Pajero Sport} ${tanya}`, o), rapi + '\n\n' + tanya); assert.equal(tata('{harga}', o), rapi);
  assert.equal(tata('Untuk Pajero Sport - Dakar 4x2 AT harganya Rp694.000.000, Pajero Sport - GLX 4x4 MT harganya Rp620.500.000, dan Pajero Sport - Exceed 4x2 MT harganya Rp591.000.000. Harga tersebut adalah OTR Jabodetabek dan bisa berubah. ' + tanya, o), rapi + '\n\n' + tanya, 'paragraf panjang disusun ulang');
  assert.doesNotMatch(tata('Dakar Rp694.000.000 dan GLX Rp620.500.000. ' + tanya, o), /Exceed/, 'hanya tipe yang disebut');
  const satu = 'Harga Dakar 4x2 AT Rp694.000.000, OTR Jabodetabek dan bisa berubah.'; assert.equal(tata(satu + ' ' + tanya, o), satu + '\n\n' + tanya);
  assert.match(tata('{HARGA Fuso Canter} ' + tanya, o), /^Untuk harga Fuso Canter, kami perlu konfirmasi[^{]*\n\nBoleh tahu/);
  assert.equal(tata('Baik ka. Unit apa yang dicari?', o), 'Baik Bapak/Ibu. Unit apa yang dicari?'); assert.equal(tata(undefined, o), '');
  const g = await pikirGemini({ prospek: { nomor: '0812' }, pesan: [{ dari: 'prospek', teks: 'harga pajero sport' }], unit: ['Pajero Sport'], info: '-', harga }, { kunci: 'x', ambil: async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ unit: 'Pajero Sport', jawaban: '{HARGA Pajero Sport}', balasan: '{HARGA Pajero Sport} ' + tanya }) }] } }] })) });
  assert.equal(g.jawaban, rapi); assert.equal(g.balasan, rapi + '\n\n' + tanya);
});
test('kata null dari Gemini tidak jadi data, dan sapaannya Bapak/Ibu', async () => {
  const jawab = o => async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ nama: 'null', domisili: 'null', kota_resmi: 'null', unit: 'Xpander Cross', nomor: 'null', catatan: 'menanyakan promo', sapaan: 'null', ke_admin: false, jawaban: 'Kami perlu konfirmasi dulu ke tim sales kami.', balasan: 'Kami perlu konfirmasi dulu ke tim sales kami. Boleh tahu Anda berdomisili di mana?', ...o }) }] } }] }));
  const ctx = { prospek: { nomor: '0812', nama: null }, pesan: [{ dari: 'prospek', teks: 'xpander cross ada promo ga?' }], unit: ['Xpander Cross'], info: '-' };
  const a = await pikirGemini(ctx, { kunci: 'x', ambil: jawab() }); for (const k of ['nama', 'domisili', 'kota_resmi']) assert.equal(a[k], null, k); assert.equal(a.nomor, '0812'); assert.equal(a.sapaan, 'Bapak/Ibu');
  assert.equal(a.balasan, 'Kami perlu konfirmasi dulu ke tim sales kami. Boleh tahu Bapak/Ibu berdomisili di mana?');
  for (const kosong of [null, 'Belum ada', '-', ' NULL ', 'tidak diketahui']) assert.equal((await pikirGemini(ctx, { kunci: 'x', ambil: jawab({ nama: kosong }) })).nama, null);
  assert.equal((await pikirGemini(ctx, { kunci: 'x', ambil: jawab({ nama: 'Nulia' }) })).nama, 'Nulia');
  assert.equal(tata('Baik kak Bapak null, boleh tahu nama Kakak?', {}), 'Baik Bapak/Ibu, boleh tahu nama Bapak/Ibu?'); assert.equal(tata('Unit apa yang Anda minati?', { sapaan: 'Ibu' }), 'Unit apa yang Ibu minati?'); assert.equal(tata('Halo Andi dari Kampar', {}), 'Halo Andi dari Kampar');
  const riau = await pikirGemini({ ...ctx, pesan: [{ dari: 'ai', teks: 'Baik ka, null-nya di kota atau kabupaten mana ya?' }, { dari: 'prospek', teks: 'riau' }] }, { kunci: 'x', ambil: jawab({ domisili: 'Riau' }) }); assert.match(riau.balasan, /Baik Bapak\/Ibu, Riau-nya di kota atau kabupaten mana ya\?/);
});

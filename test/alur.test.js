import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { pikirGemini, pembuka } from '../server/ai.js';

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
test('daerah tidak jelas tidak ditebak', async () => assert.equal((await ngobrol('081200000007', 'l300', 'Waru', 'Dedi')).status, 'pusat'));
test('pertanyaan setelah chat ditutup masuk ke catatan sales tanpa balasan AI baru', async () => {
  const a = await prospek('081200000002'), n = (await req(pusat, 'GET', '/api/pesan?jid=' + encodeURIComponent(a.jid))).isi.length;
  const b = await ngobrol('081200000002', 'bisa tukar tambah?');
  assert.match(b.catatan, /tukar tambah/); assert.equal((await req(pusat, 'GET', '/api/pesan?jid=' + encodeURIComponent(a.jid))).isi.length, n + 1);
});
test('balasan pusat menghentikan AI', async () => {
  const p = await ngobrol('081200000008', 'halo'); await req(pusat, 'POST', '/api/chat/kirim', { jid: p.jid, teks: 'Saya bantu ya' });
  await ngobrol('081200000008', 'l300'); assert.equal((await prospek('081200000008')).unit, null);
});
test('sales hanya melihat miliknya dan tidak bisa memakai fitur pusat', async () => {
  const s = await masuk('surabaya'), st = (await req(s, 'GET', '/api/state')).isi;
  assert.deepEqual(Object.keys(st), ['prospek']); st.prospek.reverse(); assert.deepEqual(st.prospek.map(p => p.nama), ['Budi', 'Joko']); assert.ok(!('jid' in st.prospek[0]));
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
  assert.equal(o.nama, 'Adi'); assert.equal(o.nomor, '0812'); assert.equal(o.kota_resmi, 'Kab. Sidoarjo'); assert.ok(badan.generationConfig.responseFormat.text.schema);
});
test('pembuka mengikuti jam WIB', () => {
  for (const [utc, waktu] of [['21:00', 'pagi'], ['03:59', 'pagi'], ['04:00', 'siang'], ['08:00', 'sore'], ['11:00', 'malam'], ['20:59', 'malam']])
    assert.equal(pembuka(new Date(`2026-12-22T${utc}:00Z`)), `Halo ka selamat ${waktu}, dengan saya Galuh dari Dealer Mitsubishi DIPO.`);
});
test('harga dijawab, diskon dikonfirmasi, dan data tetap diminta', async () => {
  const balasan = async p => (await req(pusat, 'GET', '/api/pesan?jid=' + encodeURIComponent(p.jid))).isi.filter(m => m.dari === 'ai').map(m => m.teks);
  const b = await balasan(await ngobrol('081200000011', 'harga berapa?', 'l300', 'ada diskon?', 'Bekasi', 'Andi'));
  assert.match(b[0], /^Halo ka selamat (pagi|siang|sore|malam), dengan saya Galuh dari Dealer Mitsubishi DIPO\./); assert.match(b[0], /Unit apa/);
  assert.match(b[1], /OTR Jabodetabek[^]*L300 - Cab Chassis: Rp243\.000\.000[^]*berdomisili/); assert.doesNotMatch(b[1], /Triton/);
  assert.match(b[2], /diskon, stok, dan angsuran, kami perlu konfirmasi dulu ke tim sales kami[^]*berdomisili/);
  assert.equal(b.filter(t => t.includes('dengan saya Galuh')).length, 1); assert.equal(b.filter(t => t.includes('Rp243')).length, 1);
  const c = await balasan(await ngobrol('081200000012', 'harga fuso canter?', 'Depok', 'Tono, harga berapa?'));
  assert.match(c[0], /Untuk harga Fuso Canter, kami perlu konfirmasi/);
});

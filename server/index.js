import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import * as D from './db.js';
import { pikir, pembuka, gemini, jagaGemini } from './ai.js';
import * as N from './notif.js';
import * as M from './masuk.js';
import { wa, mulaiSambung, putuskan, kirim, idBaru, tandaiDibaca, pernahSambung } from './wa.js';

const SIMULASI = process.env.SIMULASI === '1', HTTPS = process.env.HTTPS === '1', PORT = Number(process.env.PORT || 3000);
const TUNDA = Number(process.env.TUNDA_AI ?? (SIMULASI ? 900 : 6000)), MAKS_AI = 15, SEHARI = 864e5;

// ---------- pembaruan langsung ke browser ----------
const pendengar = new Set();
const siar = () => { for (const p of pendengar) p.write('data: baru\n\n'); };
setInterval(() => { for (const p of pendengar) p.write(': hidup\n\n'); }, 25000).unref();

// ---------- notifikasi ----------
const kabari = (akun, isi) => { if (SIMULASI) console.log('[Notif]', akun, JSON.stringify(isi)); N.kabari(akun, isi).catch(e => console.error('[Notif]', e.message)); };
function kabariSales(id) {
  const p = D.satu('SELECT * FROM prospek WHERE id=?', id);
  if (p?.sales_id) kabari(p.sales_id, { judul: 'Prospek baru: ' + (p.nama || p.nomor || 'Tanpa nama'), isi: [p.unit, p.domisili].filter(Boolean).join(', '), tag: 'prospek-' + p.id, buka: '#prospek=' + p.id });
}
function kabariPusat(m) {
  const c = D.satu('SELECT c.nomor, c.nama_wa, p.nama FROM chat c LEFT JOIN prospek p ON p.jid=c.jid WHERE c.jid=?', m.jid);
  kabari('pusat', { judul: (/[\p{L}\p{N}]/u.test(c.nama_wa || '') && c.nama_wa) || c.nama || c.nomor || 'Chat baru', isi: m.teks || 'Mengirim media', tag: 'chat-' + m.jid, buka: '#chat=' + encodeURIComponent(m.jid) });
}

// ---------- alur AI ----------
const antre = new Map(), berjalan = new Set(), dariKita = new Set();
async function kirimPesan(jid, teks, dari, mengetik) {
  // ID dicatat sebelum dikirim, supaya salinan pesan dari WhatsApp tidak dikira balasan dari HP.
  const id = SIMULASI ? randomUUID() : idBaru();
  dariKita.add(id); setTimeout(() => dariKita.delete(id), 600000).unref();
  if (!SIMULASI) await kirim(jid, teks, id, { mengetik });
  D.simpanPesan({ id, jid, dari, teks });
}
function jadwalkan(jid) { clearTimeout(antre.get(jid)); antre.set(jid, setTimeout(() => { antre.delete(jid); proses(jid).catch(e => console.error('[AI]', e.message)); }, TUNDA)); }
async function proses(jid) {
  if (berjalan.has(jid)) return jadwalkan(jid);
  berjalan.add(jid);
  try {
    const c = D.satu('SELECT * FROM chat WHERE jid=?', jid), s = D.setelan();
    if (!c?.ai || s.ai_nyala !== '1') return;
    let p = D.pastikanProspek(jid);
    const pesan = D.semua('SELECT dari,teks,waktu FROM pesan WHERE jid=? AND waktu>=? ORDER BY waktu DESC, rowid DESC LIMIT 30', jid, c.sejak || 0).reverse();
    const awal = pesan.at(-1)?.waktu;
    const h = await pikir({ prospek: p, pesan, unit: s.unit.split(',').map(x => x.trim()).filter(Boolean), info: s.info, harga: s.harga });
    const buka = pesan.some(m => m.dari !== 'prospek') ? '' : pembuka() + '\n\n';
    if (!D.satu('SELECT ai FROM chat WHERE jid=?', jid)?.ai) return; // pusat mengambil alih saat AI berpikir
    const sudahDitutup = !!p.ditutup;
    // Setelah data lengkap, yang diperbarui hanya catatan, supaya sales melihat pertanyaan terakhir.
    p = D.ubahProspek(p.id, sudahDitutup ? { catatan: h.catatan } : { nama: h.nama, domisili: h.domisili, kota_resmi: h.kota_resmi, unit: h.unit, nomor: h.nomor, catatan: h.catatan, sapaan: h.sapaan });
    if (D.operOtomatis(p.id)) kabariSales(p.id);
    siar();
    const adaBaru = D.satu("SELECT 1 x FROM pesan WHERE jid=? AND dari='prospek' AND waktu>? LIMIT 1", jid, awal ?? 0);
    if (adaBaru && (sudahDitutup || !p.lengkap)) return jadwalkan(jid);
    if (h.ke_admin) { if (h.balasan) await kirimPesan(jid, buka + h.balasan, 'ai', true); D.pegang(jid); }
    else if (p.lengkap && !sudahDitutup) {
      D.jalan('UPDATE prospek SET ditutup=? WHERE id=?', Date.now(), p.id);
      await kirimPesan(jid, buka + (h.jawaban ? h.jawaban + '\n\n' : '') + s.penutup.replaceAll('{sapaan}', p.sapaan || 'Bapak/Ibu').replaceAll('{nama}', p.nama).replaceAll('{unit}', p.unit).replaceAll('{domisili}', p.domisili), 'ai', true);
      D.selesaikan(jid, awal ?? 0);
    } else if (h.balasan && c.balasan_ai < MAKS_AI) { await kirimPesan(jid, buka + h.balasan, 'ai', true); D.jalan('UPDATE chat SET balasan_ai=balasan_ai+1 WHERE jid=?', jid); }
    siar();
  } finally { berjalan.delete(jid); }
}
// Prospek baru tanpa lampiran iklan Meta dihitung dari Google. Tanda Meta tidak pernah ditimpa.
function tandaiSumber(m) {
  const baru = !D.satu('SELECT 1 x FROM prospek WHERE jid=?', m.jid), p = D.pastikanProspek(m.jid), kode = /kode:\s*(meta|google)/i.exec(m.teks || '')?.[1].toLowerCase();
  const sumber = m.meta || kode === 'meta' ? 'Meta' : kode === 'google' || baru ? 'Google' : null;
  if (sumber && p.sumber !== 'Meta') D.ubahProspek(p.id, { sumber });
}
function pesanMasuk(m) {
  // Pesan sebelum nomor disambungkan, atau lebih tua dari 24 jam, hanya disimpan sebagai riwayat.
  m.lama ||= m.waktu < Number(D.nilai('wa_sejak') || 0) - 1000 || m.waktu < Date.now() - 864e5;
  if (m.sendiri && dariKita.has(m.id)) return;
  D.pastikanChat(m.jid, { nomor: m.nomor, nama_wa: m.nama_wa });
  const c = D.satu('SELECT * FROM chat WHERE jid=?', m.jid);
  if (!D.simpanPesan({ ...m, dari: m.sendiri ? 'pusat' : 'prospek' })) return;
  if (m.lama) return;
  if (m.sendiri) D.pegang(m.jid); // dibalas dari HP
  else {
    // Chat yang selesai terbuka lagi. AI menjawab semua chat, termasuk yang punya riwayat, kecuali pusat menanganinya dalam 24 jam terakhir.
    D.jalan('UPDATE chat SET selesai=NULL WHERE jid=?', m.jid);
    if (c.ai || !(c.dipegang > Date.now() - SEHARI)) {
      if (!c.ai || !(c.terakhir > Date.now() - SEHARI)) D.jalan('UPDATE chat SET ai=1, balasan_ai=0, dipegang=NULL, sejak=? WHERE jid=?', m.waktu, m.jid);
      tandaiSumber(m);
      jadwalkan(m.jid);
    } else if (m.meta) tandaiSumber(m);
    kabariPusat(m);
  }
  siar();
}
const kait = { pesan: pesanMasuk, nama: D.namaiChat, status: () => {
  if (wa.status === 'tersambung') {
    D.aturNilai('wa_aktif', '1'); if (!D.nilai('wa_sejak')) D.aturNilai('wa_sejak', String(Date.now()));
    // Lanjutkan chat yang belum sempat dijawab saat server mati.
    for (const c of D.semua("SELECT c.jid FROM chat c WHERE c.ai=1 AND c.selesai IS NULL AND c.terakhir>? AND (SELECT dari FROM pesan WHERE jid=c.jid ORDER BY waktu DESC, rowid DESC LIMIT 1)='prospek'", Date.now() - 864e5)) jadwalkan(c.jid);
  }
  siar();
} };

// ---------- API ----------
class Tolak extends Error { constructor(kode, pesan) { super(pesan); this.kode = kode; } }
const wajib = (x, pesan, kode = 400) => { if (!x) throw new Tolak(kode, pesan); return x; };
const prospek = id => wajib(D.satu('SELECT * FROM prospek WHERE id=?', Number(id) || 0), 'Prospek tidak ditemukan', 404);
const sales = id => wajib(D.satu("SELECT id,nama FROM akun WHERE id=? AND peran='sales'", String(id)), 'Sales tidak ditemukan', 404);
const chat = jid => wajib(D.satu('SELECT * FROM chat WHERE jid=?', String(jid)), 'Chat tidak ditemukan', 404);
const SELESAI = 'Chat ini sudah selesai. Chat terbuka lagi kalau prospek mengirim pesan baru';
const kartuSales = p => ({ id: p.id, nama: p.nama, domisili: p.domisili, unit: p.unit, nomor: p.nomor, catatan: p.catatan, sapaan: p.sapaan, sumber: p.sumber, dikirim: p.dikirim, dibuka: p.dibuka, wa_dibuka: p.wa_dibuka, dihubungi: p.dihubungi });

const PUSAT = {
  'GET /api/state': () => ({
    prospek: D.daftarProspek(),
    chat: D.semua('SELECT * FROM chat WHERE terakhir IS NOT NULL ORDER BY terakhir DESC LIMIT 300'),
    sandi_awal: !D.satu("SELECT diganti FROM akun WHERE id='pusat'").diganti, sales: D.semua("SELECT id,nama,wilayah,sendiri FROM akun WHERE peran='sales' ORDER BY rowid"),
    wa: SIMULASI ? { status: 'simulasi' } : wa, setelan: (({ wa_aktif, wa_sejak, ...s }) => s)(D.setelan()), gemini, simulasi: SIMULASI
  }),
  'GET /api/pesan': (_, q) => D.semua('SELECT id,dari,teks,media,mime,waktu FROM (SELECT rowid r,* FROM pesan WHERE jid=? ORDER BY waktu DESC, rowid DESC LIMIT 200) ORDER BY waktu, r', String(q.get('jid'))),
  'POST /api/chat/kirim': async b => { const c = chat(b.jid), t = String(b.teks || '').trim(); wajib(t && t.length <= 4000, 'Pesan kosong atau terlalu panjang'); wajib(!c.selesai, SELESAI, 409); D.pegang(c.jid); await kirimPesan(c.jid, t, 'pusat').catch(e => { throw new Tolak(409, e.message); }); },
  'POST /api/chat/ai': b => { const c = chat(b.jid); wajib(!c.selesai, SELESAI, 409); if (!b.nyala) D.pegang(c.jid); else { D.jalan('UPDATE chat SET ai=1, balasan_ai=0, dipegang=NULL WHERE jid=?', c.jid); D.pastikanProspek(c.jid); if (D.satu('SELECT dari FROM pesan WHERE jid=? ORDER BY waktu DESC, rowid DESC LIMIT 1', c.jid)?.dari === 'prospek') jadwalkan(c.jid); } },
  'POST /api/chat/baca': b => { const c = chat(b.jid); if (c.belum_dibaca) { tandaiDibaca(c.jid, D.semua("SELECT id FROM pesan WHERE jid=? AND dari='prospek' ORDER BY waktu DESC LIMIT ?", c.jid, c.belum_dibaca).map(x => x.id)); D.jalan('UPDATE chat SET belum_dibaca=0 WHERE jid=?', c.jid); } },
  'POST /api/chat/hapus': b => { const c = chat(b.jid); wajib(!berjalan.has(c.jid), 'AI sedang membalas chat ini. Coba lagi sebentar.', 409); clearTimeout(antre.get(c.jid)); antre.delete(c.jid); D.hapusChat(c.jid); },
  'POST /api/prospek/buat': b => { const c = chat(b.jid); return { id: D.pastikanProspek(c.jid).id }; },
  'POST /api/prospek/ubah': b => { const p = prospek(b.id), d = {}; for (const k of ['nama', 'domisili', 'unit', 'nomor', 'catatan']) if (typeof b[k] === 'string') d[k] = b[k]; if (d.domisili !== undefined && d.domisili.trim() !== (p.domisili || '')) d.kota_resmi = ''; D.ubahProspek(p.id, d); const s = D.operOtomatis(p.id); if (s) kabariSales(p.id); return { sales: s && sales(s).nama }; },
  'POST /api/prospek/oper': b => { const p = prospek(b.id), s = sales(b.sales); D.jalan('UPDATE prospek SET tahan=1 WHERE id=?', p.id); D.oper(p.id, s.id, 'manual'); if (p.sales_id !== s.id) kabariSales(p.id); return { sales: s.nama }; },
  'POST /api/prospek/tarik': b => { const p = prospek(b.id); D.jalan('UPDATE prospek SET sales_id=NULL, cara=NULL, dikirim=NULL, dibuka=NULL, wa_dibuka=NULL, dihubungi=NULL, tahan=1, lengkap=COALESCE(lengkap,?) WHERE id=?', Date.now(), p.id); },
  // Kata sandi pilihan sales diketik pusat. Kalau kosong, dibuatkan acak dan sales diminta menggantinya.
  'POST /api/sales/sandi': b => { const s = sales(b.id), pilihan = String(b.baru || ''), lemah = pilihan && M.sandiLemah(pilihan, s.id); wajib(!lemah, lemah); const sandi = pilihan || M.sandiAcak(); D.gantiSandi(s.id, sandi, !!pilihan); return { sandi }; },
  'POST /api/sales/nama': b => { const s = sales(b.id), n = String(b.nama || '').trim(); wajib(n && n.length <= 60, 'Nama belum diisi'); D.jalan('UPDATE akun SET nama=? WHERE id=?', n, s.id); },
  'POST /api/setelan': b => D.simpanSetelan(b),
  'POST /api/wa/sambung': () => { wajib(!SIMULASI, 'Mode simulasi tidak menyambung ke WhatsApp', 409); mulaiSambung(kait); },
  'POST /api/wa/putus': async () => { await putuskan(); D.aturNilai('wa_aktif', '0'); D.aturNilai('wa_sejak', ''); }
};
if (SIMULASI) PUSAT['POST /api/simulasi/masuk'] = b => pesanMasuk({ id: randomUUID(), jid: String(b.nomor).replace(/^0/, '62') + '@s.whatsapp.net', nomor: String(b.nomor), nama_wa: b.nama_wa, teks: String(b.teks), meta: !!b.meta, waktu: Date.now() });

const punyaku = (a, id) => wajib(D.satu('SELECT * FROM prospek WHERE id=? AND sales_id=?', Number(id) || 0, a.id), 'Prospek tidak ditemukan', 404);
const SALES = {
  'GET /api/state': (_, __, a) => ({ sandi_sendiri: !!D.satu('SELECT sendiri FROM akun WHERE id=?', a.id).sendiri, prospek: D.semua('SELECT * FROM prospek WHERE sales_id=? ORDER BY dikirim DESC LIMIT 1000', a.id).map(kartuSales) }),
  'POST /api/inbox/buka': (b, _, a) => { const p = punyaku(a, b.id); D.jalan('UPDATE prospek SET dibuka=COALESCE(dibuka,?) WHERE id=?', Date.now(), p.id); },
  'POST /api/inbox/wa': (b, _, a) => { const p = punyaku(a, b.id); D.jalan('UPDATE prospek SET wa_dibuka=COALESCE(wa_dibuka,?) WHERE id=?', Date.now(), p.id); },
  'POST /api/inbox/hubungi': (b, _, a) => { const p = punyaku(a, b.id); D.jalan('UPDATE prospek SET dihubungi=? WHERE id=?', b.sudah ? p.dihubungi || Date.now() : null, p.id); }
};

const jaga = M.penjaga(D.db), perangkat = M.pengenal(D.DATA + '/kunci-masuk');
const PENUH = 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.';

async function isiBadan(req) { let s = ''; for await (const c of req) { s += c; if (s.length > 100000) throw new Tolak(413, 'Data terlalu besar'); } try { return s ? JSON.parse(s) : {}; } catch { throw new Tolak(400, 'Data tidak terbaca'); } }
const TIPE = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', png: 'image/png', webmanifest: 'application/manifest+json' };
const BERKAS = new Set(['index.html', 'style.css', 'app.js', 'mitsubishi.png', 'dipo.png', 'ikon.png', 'ikon-180.png', 'ikon-192.png', 'ikon-512.png', 'ikon-penuh.png', 'ikon-lencana.png', 'sw.js', 'manifest.webmanifest']);
// Awalan __Host- membuat browser menolak kue ini dari subdomain lain atau tanpa HTTPS.
const KUE = HTTPS ? '__Host-' : '';
const ambilKue = (req, nama) => (req.headers.cookie || '').split(/;\s*/).find(x => x.startsWith(KUE + nama + '='))?.slice((KUE + nama).length + 1);
const kue = (nama, isi, umur) => `${KUE}${nama}=${isi}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${umur}${HTTPS ? '; Secure' : ''}`;

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin'); res.setHeader('Cross-Origin-Resource-Policy', 'same-origin'); res.setHeader('X-Robots-Tag', 'noindex, nofollow'); res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (HTTPS) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  const json = (kode, o) => { res.writeHead(kode, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o ?? { ok: true })); };
  try {
    let url; try { url = new URL(req.url, 'http://x'); } catch { throw new Tolak(400, 'Alamat tidak terbaca'); }
    const token = /^[a-f0-9]{64}$/.exec(ambilKue(req, 'sesi') || '')?.[0];
    if (!url.pathname.startsWith('/api/')) {
      const f = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      wajib(req.method === 'GET' && BERKAS.has(f), 'Tidak ditemukan', 404);
      res.writeHead(200, { 'content-type': TIPE[f.split('.').pop()], 'cache-control': 'no-cache' });
      return res.end(await readFile(new URL('../public/' + f, import.meta.url)));
    }
    if (req.method === 'POST') wajib(/^application\/json/.test(req.headers['content-type'] || ''), 'Format tidak didukung', 415);
    wajib(['same-origin', 'none', undefined].includes(req.headers['sec-fetch-site']), 'Permintaan dari situs lain ditolak', 403);
    const rute = req.method + ' ' + url.pathname, akun = D.bacaSesi(token);
    if (rute === 'POST /api/masuk') {
      const b = await isiBadan(req), id = String(b.id || '').trim().toLowerCase().slice(0, 60), sandi = String(b.sandi || '').slice(0, 200);
      const a = D.satu('SELECT * FROM akun WHERE id=?', id), kenal = perangkat.kenal(ambilKue(req, 'kenal'), a), kunci = kenal ? ['k:' + kenal] : ['a:' + id, 'i:' + M.alamat(req, HTTPS)];
      wajib(jaga.coba(kunci), PENUH, 429);
      if (!await M.cocok(sandi, a?.sandi)) throw new Tolak(401, 'Nama akun atau kata sandi salah');
      jaga.berhasil(kunci); if (M.perluDiperbarui(a.sandi)) D.jalan('UPDATE akun SET sandi=? WHERE id=? AND sandi=?', M.hash(sandi), a.id, a.sandi);
      res.setHeader('Set-Cookie', [kue('sesi', D.buatSesi(a.id), 14 * 86400), kue('kenal', perangkat.buat(a), 180 * 86400)]);
      if (!kenal) kabari('pusat', { judul: 'Masuk dari perangkat baru', isi: `Akun ${a.nama} baru saja masuk. Kalau bukan orangnya, segera ganti kata sandinya.`, tag: 'masuk-' + a.id, buka: '' });
      return json(200, { id: a.id, peran: a.peran, nama: a.nama, wilayah: a.wilayah });
    }
    wajib(akun, 'Silakan masuk dulu', 401);
    if (rute === 'GET /api/saya') return json(200, akun);
    if (rute === 'POST /api/keluar') { D.hapusSesi(token); res.setHeader('Set-Cookie', kue('sesi', '', 0)); return json(200); }
    if (rute === 'POST /api/sandi') {
      const b = await isiBadan(req), baru = String(b.baru || ''), kunci = ['s:' + akun.id]; wajib(jaga.coba(kunci), PENUH, 429);
      wajib(await M.cocok(String(b.lama || '').slice(0, 200), D.satu('SELECT sandi FROM akun WHERE id=?', akun.id).sandi), 'Kata sandi lama salah', 403); jaga.berhasil(kunci);
      const lemah = M.sandiLemah(baru, akun.id); wajib(!lemah, lemah); wajib(baru !== b.lama, 'Kata sandi baru harus berbeda dari yang lama'); D.gantiSandi(akun.id, baru, true);
      res.setHeader('Set-Cookie', [kue('sesi', D.buatSesi(akun.id), 14 * 86400), kue('kenal', perangkat.buat(D.satu('SELECT id,diganti FROM akun WHERE id=?', akun.id)), 180 * 86400)]); return json(200);
    }
    if (rute === 'GET /api/notif') return json(200, { kunci: N.kunciPublik });
    if (rute === 'POST /api/notif') {
      const b = await isiBadan(req), l = wajib(N.sahkan(b), 'Perangkat ini tidak bisa menerima notifikasi');
      N.daftar(akun.id, l);
      if (b.baru) kabari(akun.id, { judul: 'Notifikasi sudah nyala', isi: akun.peran === 'pusat' ? 'Setiap chat masuk akan muncul di sini.' : 'Setiap prospek baru akan muncul di sini.', tag: 'coba', buka: '' });
      return json(200);
    }
    if (rute === 'POST /api/notif/hapus') { N.hapus(akun.id, (await isiBadan(req)).endpoint); return json(200); }
    if (rute === 'GET /api/langsung') { res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); res.write(': mulai\n\n'); pendengar.add(res); req.on('close', () => pendengar.delete(res)); return; }
    if (rute.startsWith('GET /api/media/')) {
      wajib(akun.peran === 'pusat', 'Tidak ditemukan', 404);
      const p = wajib(D.satu('SELECT media,mime FROM pesan WHERE media=?', url.pathname.slice(11)), 'Tidak ditemukan', 404);
      const aman = /^(image\/(jpeg|png|webp|gif)|audio\/(ogg|mpeg|mp4)|video\/mp4)$/.test(p.mime);
      res.writeHead(200, { 'content-type': aman ? p.mime : 'application/octet-stream', 'content-disposition': aman ? 'inline' : 'attachment', 'cache-control': 'private, max-age=86400' });
      return res.end(await readFile(`${D.DATA}/media/${p.media}`));
    }
    const aksi = wajib((akun.peran === 'pusat' ? PUSAT : SALES)[rute], 'Tidak ditemukan', 404);
    const hasil = await aksi(req.method === 'POST' ? await isiBadan(req) : null, url.searchParams, akun);
    json(200, hasil ?? null); if (req.method === 'POST') siar();
  } catch (e) {
    if (e instanceof M.Sibuk) e = new Tolak(503, 'Server sedang sibuk. Coba lagi sebentar.');
    if (!(e instanceof Tolak)) console.error(e);
    if (!res.headersSent) json(e.kode || 500, { salah: e instanceof Tolak ? e.message : 'Terjadi kesalahan di server' }); else res.end();
  }
});

server.headersTimeout = 15000; server.requestTimeout = 30000;
process.on('unhandledRejection', e => console.error('[Server]', e?.message || e));
const baru = D.siapkanAkun();
if (baru) { console.log('\nAkun baru dibuat. Simpan kata sandi ini, karena hanya ditampilkan sekali:\n'); for (const a of baru) console.log('  ' + a.id.padEnd(12) + a.sandi); console.log(); }
server.listen(PORT, () => {
  console.log(`Buka http://localhost:${PORT}` + (SIMULASI ? ' (mode simulasi, tidak menyambung ke WhatsApp)' : ''));
  if (!process.env.GEMINI_API_KEY) console.log('GEMINI_API_KEY kosong. AI memakai pertanyaan baku.');
  jagaGemini(siar);
  if (!SIMULASI && pernahSambung()) mulaiSambung(kait);
});

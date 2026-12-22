import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { randomBytes, createHash } from 'node:crypto';
import { hash, sandiAcak } from './masuk.js';
import { SALES_AWAL, cekWilayah, pasangDaerah, pilihSales } from '../public/area.js';

pasangDaerah(JSON.parse(readFileSync(new URL('../public/daerah.json', import.meta.url), 'utf8')), JSON.parse(readFileSync(new URL('./desa.json', import.meta.url), 'utf8')));

export const DATA = process.env.DATA_DIR || 'data';
mkdirSync(DATA + '/media', { recursive: true });
export const db = new DatabaseSync(DATA + '/dipo.db');
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS akun(id TEXT PRIMARY KEY, peran TEXT NOT NULL, nama TEXT NOT NULL, wilayah TEXT, sandi TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sesi(token TEXT PRIMARY KEY, akun_id TEXT NOT NULL REFERENCES akun(id), habis INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS chat(jid TEXT PRIMARY KEY, nomor TEXT, nama_wa TEXT, terakhir INTEGER, cuplikan TEXT, belum_dibaca INTEGER DEFAULT 0, ai INTEGER DEFAULT 0, balasan_ai INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS pesan(id TEXT, jid TEXT NOT NULL, dari TEXT NOT NULL, teks TEXT, media TEXT, mime TEXT, waktu INTEGER NOT NULL, PRIMARY KEY(jid,id));
CREATE INDEX IF NOT EXISTS pesan_waktu ON pesan(jid, waktu);
CREATE TABLE IF NOT EXISTS prospek(id INTEGER PRIMARY KEY AUTOINCREMENT, jid TEXT UNIQUE, nama TEXT, domisili TEXT, kota_resmi TEXT, unit TEXT, nomor TEXT, catatan TEXT, sapaan TEXT, sumber TEXT,
  dibuat INTEGER NOT NULL, lengkap INTEGER, ditutup INTEGER, sales_id TEXT REFERENCES akun(id), cara TEXT, tahan INTEGER DEFAULT 0, dikirim INTEGER, dibuka INTEGER, wa_dibuka INTEGER, dihubungi INTEGER);
CREATE TABLE IF NOT EXISTS gagal(kunci TEXT PRIMARY KEY, n INTEGER NOT NULL, t INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS setelan(kunci TEXT PRIMARY KEY, nilai TEXT);
CREATE TABLE IF NOT EXISTS perangkat(endpoint TEXT PRIMARY KEY, akun_id TEXT NOT NULL REFERENCES akun(id), p256dh TEXT NOT NULL, auth TEXT NOT NULL);
`);
// Kolom tambahan untuk database yang sudah berjalan.
// selesai: chat ditutup setelah data lengkap. sejak: awal percakapan yang sedang ditangani AI. dipegang: terakhir kali pusat menangani sendiri.
if (!db.prepare('PRAGMA table_info(chat)').all().some(k => k.name === 'selesai')) db.exec(`
BEGIN;
ALTER TABLE chat ADD COLUMN selesai INTEGER; ALTER TABLE chat ADD COLUMN sejak INTEGER; ALTER TABLE chat ADD COLUMN dipegang INTEGER;
UPDATE chat SET selesai=(SELECT ditutup FROM prospek p WHERE p.jid=chat.jid);
UPDATE chat SET dipegang=(SELECT MAX(waktu) FROM pesan m WHERE m.jid=chat.jid AND m.dari='pusat' AND m.waktu>=CAST(COALESCE((SELECT nilai FROM setelan WHERE kunci='wa_sejak'),'0') AS INTEGER)) WHERE ai=0;
COMMIT;`);

// diganti: terakhir kali kata sandi diganti. Kosong berarti masih kata sandi awal.
if (!db.prepare('PRAGMA table_info(akun)').all().some(k => k.name === 'diganti')) db.exec('ALTER TABLE akun ADD COLUMN diganti INTEGER');
// sendiri: 1 kalau kata sandinya dibuat pemilik akun, bukan sandi awal atau buatan pusat.
if (!db.prepare('PRAGMA table_info(akun)').all().some(k => k.name === 'sendiri')) db.exec('ALTER TABLE akun ADD COLUMN sendiri INTEGER NOT NULL DEFAULT 0');

// Versi lama pernah menyimpan kata "null" dari Gemini sebagai data.
for (const k of ['nama', 'domisili', 'kota_resmi', 'unit', 'nomor', 'catatan']) db.exec(`UPDATE prospek SET ${k}=NULL WHERE lower(trim(${k}))='null'`);

export const semua = (sql, ...p) => db.prepare(sql).all(...p);
export const satu = (sql, ...p) => db.prepare(sql).get(...p);
export const jalan = (sql, ...p) => db.prepare(sql).run(...p);

// ---------- akun ----------
export const gantiSandi = (id, sandi, sendiri) => { jalan('UPDATE akun SET sandi=?, diganti=?, sendiri=? WHERE id=?', hash(sandi), Date.now(), sendiri ? 1 : 0, id); jalan('DELETE FROM sesi WHERE akun_id=?', id); jalan('DELETE FROM perangkat WHERE akun_id=?', id); };
const sidik = t => createHash('sha256').update(t).digest('hex');
export function buatSesi(id) { const t = randomBytes(32).toString('hex'); jalan('DELETE FROM sesi WHERE habis<?', Date.now()); jalan('INSERT INTO sesi VALUES(?,?,?)', sidik(t), id, Date.now() + 14 * 864e5); return t; }
export const bacaSesi = t => t ? satu('SELECT a.id,a.peran,a.nama,a.wilayah FROM sesi s JOIN akun a ON a.id=s.akun_id WHERE s.token=? AND s.habis>?', sidik(t), Date.now()) : undefined;
export const hapusSesi = t => t && jalan('DELETE FROM sesi WHERE token=?', sidik(t));

export function siapkanAkun() {
  if (satu('SELECT 1 x FROM akun')) return null;
  const baru = [{ id: 'pusat', sandi: process.env.PUSAT_PASSWORD || sandiAcak() }];
  jalan('INSERT INTO akun(id,peran,nama,wilayah,sandi) VALUES(?,?,?,?,?)', 'pusat', 'pusat', 'Pusat', null, hash(baru[0].sandi));
  for (const s of SALES_AWAL) { const sandi = sandiAcak(); jalan('INSERT INTO akun(id,peran,nama,wilayah,sandi) VALUES(?,?,?,?,?)', s.id, 'sales', s.nama, s.wilayah, hash(sandi)); baru.push({ id: s.id, sandi }); }
  return baru;
}

// ---------- setelan ----------
// Harga OTR Jabodetabek dari www.mitsubishi-motors.co.id, diambil 22 Desember 2026. Bisa diubah di menu Pengaturan.
const HARGA = `Xforce HEV - HEV: Rp460.000.000
Xforce HEV - Premium Package: Rp470.000.000
Xforce - Ultimate Premium Package: Rp424.000.000
Xforce - Ultimate: Rp399.000.000
Xforce - Exceed: Rp388.000.000
Destinator - Ultimate Premium: Rp517.000.000
Destinator - Ultimate: Rp487.000.000
Destinator - Exceed: Rp427.000.000
Destinator - GLS: Rp402.000.000
Xpander Cross - Premium CVT: Rp374.000.000
Xpander Cross - MT: Rp348.000.000
Xpander - Ultimate CVT: Rp348.000.000
Xpander - Ultimate MT: Rp332.000.000
Xpander - Exceed Tourer CVT: Rp302.500.000
Xpander - Exceed Tourer MT: Rp293.000.000
Xpander - GLS CVT: Rp283.500.000
Xpander - GLS MT: Rp274.500.000
Pajero Sport - Dakar Ultimate 4x4 AT: Rp797.000.000
Pajero Sport - Dakar 4x2 AT: Rp694.000.000
Pajero Sport - GLX 4x4 MT: Rp620.500.000
Pajero Sport - Exceed 4x2 AT: Rp606.000.000
Pajero Sport - Exceed 4x2 MT: Rp591.000.000
Triton - Ultimate AT Double Cab 4WD: Rp571.500.000
Triton - Exceed MT Double Cab 4WD: Rp537.000.000
Triton - GLS MT Double Cab 4WD: Rp492.500.000
Triton - HDX MT Double Cab 4WD: Rp473.500.000
Triton - HDX MT Single Cab 4WD: Rp418.500.000
Triton - GLX MT Single Cab 2WD: Rp340.000.000
L300 - Pick Up Flat Deck: Rp245.500.000
L300 - Cab Chassis: Rp243.000.000
L100 EV - Two-Seaters Blind Van: Rp323.300.000`;
const BAWAAN = {
  ai_nyala: '1',
  unit: 'Xforce HEV, Destinator, Xpander Cross, Pajero Sport, Triton, L300, Fuso Canter',
  info: 'Diskon, stok, dan angsuran perlu dikonfirmasi dulu ke tim sales.',
  harga: HARGA,
  penutup: 'Baik {sapaan} {nama}, percakapan ini akan diteruskan dan secepatnya akan dihubungi oleh tim sales Dealer Mitsubishi DIPO dari nomor WhatsApp yang berbeda. Mohon ditunggu ya, terima kasih.'
};
export const setelan = () => ({ ...BAWAAN, ...Object.fromEntries(semua('SELECT * FROM setelan').map(r => [r.kunci, r.nilai])) });
export const nilai = k => satu('SELECT nilai FROM setelan WHERE kunci=?', k)?.nilai;
export const aturNilai = (k, v) => jalan('INSERT INTO setelan VALUES(?,?) ON CONFLICT(kunci) DO UPDATE SET nilai=excluded.nilai', k, v);
export function simpanSetelan(o) { for (const k of Object.keys(BAWAAN)) if (typeof o[k] === 'string') jalan('INSERT INTO setelan VALUES(?,?) ON CONFLICT(kunci) DO UPDATE SET nilai=excluded.nilai', k, o[k].slice(0, 4000)); }

// ---------- chat dan pesan ----------
export function pastikanChat(jid, { nomor, nama_wa, ai = 0 } = {}) {
  jalan('INSERT OR IGNORE INTO chat(jid,ai) VALUES(?,?)', jid, ai);
  if (nomor) { jalan('UPDATE chat SET nomor=? WHERE jid=? AND nomor IS NULL', nomor, jid); jalan('UPDATE prospek SET nomor=? WHERE jid=? AND nomor IS NULL', nomor, jid); }
  if (nama_wa) jalan('UPDATE chat SET nama_wa=? WHERE jid=?', nama_wa, jid);
}
export function simpanPesan({ id, jid, dari, teks, media = null, mime = null, waktu = Date.now(), lama = false }) {
  const r = jalan('INSERT OR IGNORE INTO pesan VALUES(?,?,?,?,?,?,?)', id, jid, dari, teks ?? null, media, mime, waktu);
  if (!r.changes) return false;
  jalan('UPDATE chat SET terakhir=?, cuplikan=? WHERE jid=? AND COALESCE(terakhir,0)<=?', waktu, (dari === 'prospek' ? '' : 'Anda: ') + (teks || '[Media]').slice(0, 120), jid, waktu);
  if (dari === 'prospek' && !lama) jalan('UPDATE chat SET belum_dibaca=belum_dibaca+1 WHERE jid=?', jid);
  return true;
}

export const namaiChat = (jid, nama, timpa) => jalan(`UPDATE chat SET nama_wa=? WHERE jid=?${timpa ? '' : ' AND nama_wa IS NULL'}`, nama.slice(0, 120), jid);
export const pegang = jid => jalan('UPDATE chat SET ai=0, dipegang=? WHERE jid=?', Date.now(), jid);
// Tidak ditutup kalau prospek mengirim pesan baru saat AI sedang mengirim penutup.
export const selesaikan = (jid, sampai) => jalan("UPDATE chat SET selesai=? WHERE jid=? AND NOT EXISTS(SELECT 1 FROM pesan WHERE jid=chat.jid AND dari='prospek' AND waktu>?)", Date.now(), jid, sampai);

// Menghapus chat beserta pesan, media, dan data prospeknya. Kalau nomor itu chat lagi, dianggap prospek baru.
export function hapusChat(jid) {
  const media = semua('SELECT media FROM pesan WHERE jid=? AND media IS NOT NULL', jid);
  db.exec('BEGIN');
  try { for (const t of ['pesan', 'prospek', 'chat']) jalan(`DELETE FROM ${t} WHERE jid=?`, jid); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
  for (const m of media) if (!satu('SELECT 1 x FROM pesan WHERE media=?', m.media)) rmSync(`${DATA}/media/${m.media}`, { force: true });
}

// ---------- prospek ----------
export function pastikanProspek(jid) {
  const c = satu('SELECT nomor FROM chat WHERE jid=?', jid);
  jalan('INSERT OR IGNORE INTO prospek(jid,nomor,dibuat) VALUES(?,?,?)', jid, c?.nomor ?? null, Date.now());
  return satu('SELECT * FROM prospek WHERE jid=?', jid);
}
export function ubahProspek(id, data) {
  for (const k of ['nama', 'domisili', 'kota_resmi', 'unit', 'nomor', 'catatan', 'sapaan', 'sumber'])
    if (typeof data[k] === 'string') jalan(`UPDATE prospek SET ${k}=? WHERE id=?`, data[k].trim().slice(0, k === 'catatan' ? 1000 : 120) || null, id);
  jalan(`UPDATE prospek SET lengkap=CASE WHEN nama IS NOT NULL AND domisili IS NOT NULL AND unit IS NOT NULL AND nomor IS NOT NULL THEN COALESCE(lengkap,?) ELSE NULL END WHERE id=?`, Date.now(), id);
  return satu('SELECT * FROM prospek WHERE id=?', id);
}
const wilayahnya = p => cekWilayah(p.domisili, p.kota_resmi);
export const statusProspek = p => p.sales_id ? 'dioper' : p.lengkap ? 'pusat' : 'proses';
export const jumlahKiriman = () => Object.fromEntries(semua('SELECT sales_id s, COUNT(*) n FROM prospek WHERE sales_id IS NOT NULL GROUP BY 1').map(r => [r.s, r.n]));
export function oper(id, sales, cara) {
  return jalan('UPDATE prospek SET sales_id=?, cara=?, dikirim=?, dibuka=NULL, wa_dibuka=NULL, dihubungi=NULL WHERE id=?', sales, cara, Date.now(), id).changes;
}
// Dipanggil setiap data prospek berubah. Prospek yang pernah diatur manual tidak disentuh lagi.
export function operOtomatis(id) {
  const p = satu('SELECT * FROM prospek WHERE id=?', id);
  if (!p?.lengkap || p.sales_id || p.tahan) return null;
  const w = wilayahnya(p);
  if (!w.tercakup) return null;
  const s = pilihSales(w.sales, jumlahKiriman());
  oper(id, s, 'otomatis');
  return s;
}
export const daftarProspek = () => semua('SELECT p.*, (SELECT nama_wa FROM chat c WHERE c.jid=p.jid) nama_wa FROM prospek p ORDER BY COALESCE(dikirim,lengkap,dibuat) DESC LIMIT 1000')
  .map(p => ({ ...p, status: statusProspek(p), wilayah: p.domisili ? wilayahnya(p) : null }));

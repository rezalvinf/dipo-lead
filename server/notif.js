// Notifikasi ke HP dan komputer lewat Web Push. Satu akun boleh punya banyak perangkat.
import * as webpush from 'web-push';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { DATA, semua, jalan } from './db.js';

const BERKAS = DATA + '/notif.json', KONTAK = 'https://github.com/rezalvinf/dipo-lead';
if (!existsSync(BERKAS)) writeFileSync(BERKAS, JSON.stringify(webpush.generateVAPIDKeys()), { mode: 0o600 });
const kunci = JSON.parse(readFileSync(BERKAS, 'utf8'));
export const kunciPublik = kunci.publicKey;

// Alamat perangkat dikirim oleh browser, jadi hanya layanan resmi yang diterima.
const RESMI = /(^|\.)(googleapis\.com|google\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
export function sahkan(b) {
  let u; try { u = new URL(String(b?.endpoint)); } catch { return null; }
  const { p256dh, auth } = b.keys || {};
  return u.protocol === 'https:' && !u.port && RESMI.test(u.hostname) && u.href.length < 2000 && /^[\w-]{80,100}={0,2}$/.test(p256dh) && /^[\w-]{20,30}={0,2}$/.test(auth) ? { endpoint: u.href, p256dh, auth } : null;
}
export const daftar = (akun, l) => jalan('INSERT INTO perangkat(endpoint,akun_id,p256dh,auth) VALUES(?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET akun_id=excluded.akun_id, p256dh=excluded.p256dh, auth=excluded.auth', l.endpoint, akun, l.p256dh, l.auth);
export const hapus = (akun, endpoint) => jalan('DELETE FROM perangkat WHERE endpoint=? AND akun_id=?', String(endpoint), akun);

const potong = (s, n) => { const h = [...String(s || '')]; return h.length > n ? h.slice(0, n - 1).join('') + '…' : h.join(''); };
export async function kabari(akun, { judul, isi, tag, buka }, { kirim = webpush.sendNotification, jeda = 4000 } = {}) {
  const badan = JSON.stringify({ judul: potong(judul, 80), isi: potong(isi, 180), tag, buka });
  const opsi = { TTL: 86400, urgency: 'high', timeout: 10000, vapidDetails: { subject: KONTAK, publicKey: kunci.publicKey, privateKey: kunci.privateKey } };
  await Promise.all(semua('SELECT * FROM perangkat WHERE akun_id=?', akun).map(async p => {
    for (let coba = 1; ; coba++) try { return await kirim({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, badan, opsi); } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) return hapus(akun, p.endpoint); // aplikasi dihapus atau izin dicabut
      if (coba >= 3 || (e.statusCode && e.statusCode < 500 && e.statusCode !== 429)) return console.error('[Notif] gagal:', e.statusCode || e.message);
      await new Promise(r => setTimeout(r, jeda * coba));
    }
  }));
}

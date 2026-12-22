// Pengaman halaman masuk: kata sandi, batas percobaan, dan perangkat yang dikenal.
import { createHmac, randomBytes, randomInt, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { promisify } from 'node:util';

// ---------- kata sandi ----------
// Bentuk simpanan: "v2:garam:hasil". Bentuk lama "garam:hasil" masih diterima, lalu diperbarui saat berhasil masuk.
const KUAT = { N: 32768, r: 8, p: 3, maxmem: 96 * 1024 * 1024 }, acakAsync = promisify(scrypt);
export const hash = sandi => { const g = randomBytes(16); return `v2:${g.toString('hex')}:${scryptSync(sandi, g, 32, KUAT).toString('hex')}`; };
export const perluDiperbarui = simpan => !simpan.startsWith('v2:');
export const sandiAcak = (n = 14) => Array.from({ length: n }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('');
const PALSU = hash(randomBytes(16).toString('hex'));

// Paling banyak 2 pemeriksaan bersamaan, supaya banjir percobaan tidak membuat server berhenti menjawab.
let jalan = 0; const tunggu = [];
export class Sibuk extends Error {}
export async function cocok(sandi, simpan) {
  if (jalan >= 2) { if (tunggu.length >= 20) throw new Sibuk(); await new Promise(r => tunggu.push(r)); } else jalan++;
  try {
    // Akun yang tidak ada tetap dihitung, supaya lama jawabannya tidak membocorkan nama akun.
    const b = (simpan || PALSU).split(':'), v2 = b[0] === 'v2', [g, h] = v2 ? b.slice(1) : b;
    const hasil = await acakAsync(String(sandi), Buffer.from(g, 'hex'), 32, v2 ? KUAT : {});
    return timingSafeEqual(Buffer.from(h, 'hex'), hasil) && !!simpan;
  } finally { const n = tunggu.shift(); if (n) n(); else jalan--; }
}
// Mengembalikan alasan penolakan, atau null kalau cukup kuat.
export function sandiLemah(s, id) {
  if (s.length < 12) return 'Kata sandi baru minimal 12 karakter';
  if (s.length > 200) return 'Kata sandi baru terlalu panjang';
  const inti = s.toLowerCase().replace(/mitsubishi|dipo|galuh|pusat|admin|password|sandi|qwerty(uiop)?|asdfgh(jkl)?|indonesia|jakarta|(0?123456789|12345678|1234567|123456|12345|1234|123)0?/g, '').replaceAll(id, '');
  return new Set(s).size < 6 || inti.length < 6 ? 'Kata sandi baru terlalu mudah ditebak. Pakai beberapa kata acak yang tidak berhubungan dengan dealer.' : null;
}

// ---------- batas percobaan ----------
// Disimpan di database, jadi tidak hilang saat server menyala ulang.
const JENDELA = 15 * 60000, BATAS = { a: 8, k: 8, s: 8, i: 30 };
export function penjaga(db) {
  const satu = db.prepare('SELECT n,t FROM gagal WHERE kunci=?'), buang = db.prepare('DELETE FROM gagal WHERE t<?'), hapus = db.prepare('DELETE FROM gagal WHERE kunci=?');
  const tambah = db.prepare('INSERT INTO gagal VALUES(?,1,?) ON CONFLICT(kunci) DO UPDATE SET n=n+1'), kurang = db.prepare('UPDATE gagal SET n=n-1 WHERE kunci=? AND n>0');
  return {
    // Dicatat sebelum kata sandi diperiksa, supaya banyak percobaan bersamaan tidak lolos dari batas.
    coba(kunci) {
      const kini = Date.now(); buang.run(kini - JENDELA);
      if (kunci.some(k => (satu.get(k)?.n || 0) >= BATAS[k[0]])) return false;
      for (const k of kunci) tambah.run(k, kini);
      return true;
    },
    // Hitungan akun dihapus. Hitungan alamat hanya dikurangi, supaya satu akun yang sah tidak bisa mengulang jatah menebak akun lain.
    berhasil(kunci) { for (const k of kunci) (k[0] === 'i' ? kurang : hapus).run(k); }
  };
}
// Di Railway alamat asli ada di X-Real-IP. IPv6 dihitung per jaringan karena satu orang bisa punya banyak alamat.
export function alamat(req, dariProxy) {
  const x = String(req.headers['x-real-ip'] || ''), ip = dariProxy && isIP(x) ? x : req.socket.remoteAddress || '';
  return ip.includes(':') && !ip.includes('.') ? ip.split(':').slice(0, 4).join(':') : ip;
}

// ---------- perangkat yang dikenal ----------
// Perangkat yang pernah berhasil masuk punya jatah percobaan sendiri, jadi orang lain tidak bisa mengunci akun dengan sengaja salah.
// Tandanya tidak berlaku lagi setelah kata sandi akun diganti, dan tidak bisa dipakai untuk masuk tanpa kata sandi.
export function pengenal(berkas) {
  if (!existsSync(berkas)) writeFileSync(berkas, randomBytes(32).toString('hex'), { mode: 0o600 });
  const kunci = readFileSync(berkas, 'utf8'), tanda = (acak, a) => createHmac('sha256', kunci).update(`${acak}|${a.id}|${a.diganti || 0}`).digest('hex');
  return {
    buat: a => { const acak = randomBytes(16).toString('hex'); return acak + '.' + tanda(acak, a); },
    kenal: (nilai, a) => { const [, acak, t] = /^([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(nilai || '') || []; return a && acak && timingSafeEqual(Buffer.from(t), Buffer.from(tanda(acak, a))) ? acak : null; }
  };
}

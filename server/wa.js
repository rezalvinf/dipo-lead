import makeWASocket, { useSqliteAuthState, makeCacheableSignalKeyStore, DisconnectReason, Browsers, downloadMediaMessage, normalizeMessageContent, jidNormalizedUser, generateMessageIDV2 } from 'baileys';
import QRCode from 'qrcode';
import { writeFileSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { DATA, satu } from './db.js';
import { dariIklanMeta, namaKontak } from './sumber.js';

const BERKAS = DATA + '/wa.sqlite';
const diam = { level: 'silent', child: () => diam, trace() {}, debug() {}, info() {}, warn() {}, error() {}, fatal() {} };
export const wa = { status: 'putus', qr: null, nomor: null, sebab: null };
let sock = null, auth = null, ulang = 0, timer = null, berhenti = false, kait = {};

export const nomorDari = jid => { const n = /^(\d+)(?::\d+)?@s\.whatsapp\.net$/.exec(jid || '')?.[1]; return n ? n.replace(/^62/, '0') : null; };
const pribadi = jid => /@(s\.whatsapp\.net|lid)$/.test(jid || '');

// Satu kontak bisa muncul dengan dua alamat (nomor dan LID). Pakai nomor kalau tersedia.
async function kenali(key) {
  const jid = jidNormalizedUser(key.remoteJid);
  if (jid.endsWith('@s.whatsapp.net')) return { jid, nomor: nomorDari(jid) };
  let pn = key.remoteJidAlt;
  if (!pn) try { pn = await sock.signalRepository.lidMapping.getPNForLID(jid); } catch {}
  if (pn && pn.endsWith('@s.whatsapp.net')) { pn = jidNormalizedUser(pn); if (!satu('SELECT 1 x FROM chat WHERE jid=?', jid)) return { jid: pn, nomor: nomorDari(pn) }; }
  return { jid, nomor: nomorDari(pn) };
}

const NAMA_MEDIA = { imageMessage: 'Foto', videoMessage: 'Video', audioMessage: 'Pesan suara', documentMessage: 'Dokumen', stickerMessage: 'Stiker', locationMessage: 'Lokasi', contactMessage: 'Kontak' };
async function urai(m, unduh) {
  const isi = normalizeMessageContent(m.message);
  if (!isi) return null;
  const teks = isi.conversation || isi.extendedTextMessage?.text || isi.buttonsResponseMessage?.selectedDisplayText || isi.listResponseMessage?.title;
  if (teks) return { teks };
  const j = Object.keys(NAMA_MEDIA).find(k => isi[k]);
  if (!j) return null;
  const b = isi[j], h = { teks: `[${NAMA_MEDIA[j]}]` + (b.caption ? ' ' + b.caption : b.fileName ? ' ' + b.fileName : '') };
  if (unduh && b.mediaKey && Number(b.fileLength || 0) < 20e6) try {
    const id = randomUUID();
    writeFileSync(`${DATA}/media/${id}`, await downloadMediaMessage(m, 'buffer', {}));
    Object.assign(h, { media: id, mime: String(b.mimetype || '').split(';')[0] });
  } catch (e) { console.error('[WA] media gagal diunduh:', e.message); }
  return h;
}
async function terima(m, lama) {
  if (!m.key?.id || !pribadi(m.key.remoteJid)) return;
  const isi = await urai(m, !lama);
  if (!isi) return;
  const { jid, nomor } = await kenali(m.key);
  kait.pesan?.({ id: m.key.id, jid, nomor, nama_wa: m.key.fromMe ? null : m.pushName, sendiri: !!m.key.fromMe, waktu: Number(m.messageTimestamp || 0) * 1000 || Date.now(), lama, meta: dariIklanMeta(normalizeMessageContent(m.message)), ...isi });
}

// Nama kontak bisa datang sebelum atau sesudah chatnya, jadi disimpan dulu di memori.
const nama = new Map();
async function catatNama(daftar, semua) {
  const berubah = new Set();
  for (const c of daftar || []) {
    const n = namaKontak(c);
    if (!n || !pribadi(c.id)) continue;
    const { jid } = await kenali({ remoteJid: c.id, remoteJidAlt: c.phoneNumber });
    for (const j of new Set([jid, c.id, c.lid, c.phoneNumber].filter(Boolean).map(jidNormalizedUser))) if (n.profil || !nama.get(j)?.profil) { nama.set(j, n); berubah.add(j); }
  }
  for (const [j, n] of nama) if (semua || berubah.has(j)) kait.nama?.(j, n.nama, n.profil);
}

export async function sambung(k) {
  if (k) kait = k;
  berhenti = false; clearTimeout(timer);
  if (sock) return;
  wa.status = 'menyambung'; wa.sebab = null; kait.status?.();
  auth ??= await useSqliteAuthState({ dbPath: BERKAS, driver: 'node:sqlite' });
  const penuh = process.env.RIWAYAT_PENUH === '1';
  const s = sock = makeWASocket({
    auth: { creds: auth.state.creds, keys: makeCacheableSignalKeyStore(auth.state.keys, diam) },
    logger: diam, markOnlineOnConnect: false, syncFullHistory: penuh, browser: penuh ? Browsers.macOS('Desktop') : Browsers.ubuntu('Chrome'),
    getMessage: async key => { const p = satu('SELECT teks FROM pesan WHERE id=? LIMIT 1', key.id); return p?.teks ? { conversation: p.teks } : undefined; }
  });
  s.ev.on('creds.update', auth.saveCreds);
  s.ev.on('messaging-history.set', async ({ messages, contacts }) => { for (const m of messages) await terima(m, true).catch(e => console.error('[WA]', e.message)); await catatNama(contacts, true).catch(e => console.error('[WA] nama:', e.message)); kait.status?.(); });
  for (const x of ['contacts.upsert', 'contacts.update']) s.ev.on(x, c => catatNama(c).catch(e => console.error('[WA] nama:', e.message)));
  s.ev.on('messages.upsert', async ({ messages }) => { for (const m of messages) await terima(m, false).catch(e => console.error('[WA]', e.message)); });
  s.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (s !== sock) return;
    if (qr) { wa.qr = await QRCode.toDataURL(qr, { margin: 1, width: 320 }); wa.status = 'scan'; kait.status?.(); }
    if (connection === 'open') { ulang = 0; Object.assign(wa, { status: 'tersambung', qr: null, sebab: null, nomor: nomorDari(jidNormalizedUser(s.user?.id)) }); kait.status?.(); }
    if (connection === 'close') {
      const kode = lastDisconnect?.error?.output?.statusCode;
      sock = null; wa.qr = null; wa.status = 'putus';
      if (berhenti) return kait.status?.();
      if (kode === DisconnectReason.loggedOut) { wa.sebab = 'Perangkat dikeluarkan dari WhatsApp. Scan ulang untuk menyambungkan.'; bersihkan(); }
      else if (kode === 403) wa.sebab = 'WhatsApp menolak nomor ini. Periksa aplikasi WhatsApp di HP, kemungkinan nomornya diblokir.';
      else if (kode === 440) wa.sebab = 'Sambungan ini dipakai di tempat lain. Pastikan hanya satu server yang berjalan.';
      else if (kode === 411) wa.sebab = 'Sambungan perlu diulang. Putuskan, lalu scan lagi.';
      else {
        ulang++;
        if (ulang > 5 && !auth?.state.creds.registered && !auth?.state.creds.me) wa.sebab = 'QR tidak dipindai. Tekan Sambungkan untuk membuat QR baru.';
        else { wa.status = 'menyambung'; timer = setTimeout(() => sambung().catch(gagal), kode === 515 ? 200 : Math.min(60000, 2000 * 2 ** ulang)); }
      }
      kait.status?.();
    }
  });
}
const gagal = e => { sock = null; wa.status = 'putus'; wa.sebab = 'Gagal menyambung: ' + e.message; kait.status?.(); };
function bersihkan() { try { auth?.close(); } catch {} auth = null; for (const x of ['', '-wal', '-shm']) rmSync(BERKAS + x, { force: true }); }
export const mulaiSambung = k => { ulang = 0; return sambung(k).catch(gagal); };
export const pernahSambung = () => { try { return !!satu("SELECT 1 x FROM setelan WHERE kunci='wa_aktif' AND nilai='1'"); } catch { return false; } };

export async function putuskan() {
  berhenti = true; clearTimeout(timer);
  const s = sock; sock = null;
  try { await s?.logout(); } catch {}
  try { s?.end?.(undefined); } catch {}
  bersihkan();
  Object.assign(wa, { status: 'putus', qr: null, nomor: null, sebab: null }); kait.status?.();
}
export const idBaru = () => generateMessageIDV2(sock?.user?.id);
export async function kirim(jid, teks, id, { mengetik = false } = {}) {
  if (wa.status !== 'tersambung' || !sock) throw new Error('WhatsApp belum tersambung');
  if (mengetik) {
    await sock.sendPresenceUpdate('composing', jid).catch(() => {});
    await new Promise(r => setTimeout(r, Math.min(7000, 1500 + teks.length * 25)));
    await sock.sendPresenceUpdate('paused', jid).catch(() => {});
  }
  if (!sock) throw new Error('WhatsApp terputus saat mengirim');
  await sock.sendMessage(jid, { text: teks }, { messageId: id });
}
export const tandaiDibaca = (jid, ids) => sock && wa.status === 'tersambung' ? sock.readMessages(ids.map(id => ({ remoteJid: jid, id, fromMe: false }))).catch(() => {}) : null;

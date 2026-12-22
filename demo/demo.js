// Versi demo: semua data ada di halaman ini, tidak tersambung ke WhatsApp.
import { SALES_AWAL, cekWilayah, pasangDaerah, pilihSales, sebutKota } from './area.js';
pasangDaerah(await (await fetch('daerah.json')).json());
const M = 60000, kini = Date.now(), pendengar = new Set(), siar = () => pendengar.forEach(f => f());
let noP = 0, akun = 'pusat';
const db = {
  chat: [], pesan: {}, prospek: [], sales: SALES_AWAL.map(s => ({ ...s })),
  setelan: { ai_nyala: '1', unit: 'Xforce HEV, Destinator, Xpander Cross, Pajero Sport, Triton, L300, Fuso Canter', info: 'Harga, promo, dan simulasi kredit dijelaskan oleh tim sales.', penutup: 'Baik {sapaan} {nama}, percakapan ini akan diteruskan dan secepatnya akan dihubungi oleh tim sales Dealer Mitsubishi DIPO dari nomor WhatsApp yang berbeda. Mohon ditunggu ya, terima kasih.' }
};
const chat = j => db.chat.find(c => c.jid === j), prospek = id => db.prospek.find(p => p.id === +id);
const jumlah = () => db.prospek.reduce((o, p) => (p.sales_id && (o[p.sales_id] = (o[p.sales_id] || 0) + 1), o), {});
function tulis(jid, dari, teks, waktu = Date.now()) { const c = chat(jid); (db.pesan[jid] ||= []).push({ id: Math.random() + '', dari, teks, waktu }); c.terakhir = waktu; c.cuplikan = (dari === 'prospek' ? '' : 'Anda: ') + teks; if (dari === 'prospek') c.belum_dibaca++; }
function otomatis(p, waktu = Date.now()) {
  if (!(p.nama && p.domisili && p.unit && p.nomor)) return null;
  p.lengkap ||= waktu; if (p.sales_id || p.tahan) return null;
  const w = cekWilayah(p.domisili); if (!w.tercakup) return null;
  Object.assign(p, { sales_id: pilihSales(w.sales, jumlah()), cara: 'otomatis', dikirim: waktu }); return p.sales_id;
}
function mulaiChat(nomor, nama_wa, sumber, waktu = Date.now()) {
  const jid = nomor; db.chat.push({ jid, nomor, nama_wa, belum_dibaca: 0, ai: 1, terakhir: waktu, cuplikan: '' });
  const p = { id: ++noP, jid, nomor, nama: null, domisili: null, unit: null, catatan: null, sumber, sapaan: 'Bapak/Ibu', dibuat: waktu, lengkap: null, sales_id: null, cara: null, tahan: 0, dikirim: null, dibuka: null, wa_dibuka: null, dihubungi: null };
  db.prospek.push(p); return p;
}
const TANYA_UNIT = 'Halo, terima kasih sudah menghubungi Dealer Mitsubishi DIPO. Unit apa yang sedang Bapak/Ibu cari?', TANYA_DOM = 'Baik, terima kasih. Bapak/Ibu berdomisili di kota atau kabupaten mana?', TANYA_NAMA = 'Boleh dibantu dengan nama Bapak/Ibu?';
const penutup = p => db.setelan.penutup.replaceAll('{sapaan}', p.sapaan).replaceAll('{nama}', p.nama).replaceAll('{unit}', p.unit).replaceAll('{domisili}', p.domisili);
// [nomor, nama WA, sumber, sapaan, unit, domisili, nama, catatan, menit lalu, sampai tahap]
const CONTOH = [
  ['081200001001', 'Reza', 'Meta', 'Bapak', 'L300', 'Bekasi', 'Reza Alvin', 'DP 50 juta berapa angsurannya', 46, 3],
  ['081200001002', 'sinta', 'Google', 'Ibu', 'Xpander Cross', 'Depok', 'Sinta Maharani', 'Mau test drive akhir pekan ini', 128, 3],
  ['081200001003', 'Pak Bud', 'Google', 'Bapak', 'Triton', 'Krian', 'Budi Santoso', 'Unit ready warna putih?', 95, 3],
  ['081200001004', 'Tigor S', 'Meta', 'Bapak', 'Pajero Sport', 'Lubuk Pakam', 'Tigor Siregar', 'Tukar tambah Innova 2018 bisa?', 210, 3],
  ['081200001005', 'Yuni', 'Google', 'Ibu', 'Destinator', 'Bengkulu', 'Yuni Kartika', 'Pengiriman ke Bengkulu berapa lama?', 32, 3],
  ['081200001006', 'dedi_mlg', 'Meta', 'Bapak', 'L300', 'Malang', 'Dedi Pratama', 'Untuk usaha sayur, cari yang bak datar', 18, 3],
  ['081200001007', 'Rahmat', 'Meta', 'Bapak', 'Destinator', 'Bangkinang', 'Rahmat Hidayat', null, 300, 3],
  ['081200001008', 'Mama Aqila', 'Meta', 'Ibu', 'Xforce HEV', null, null, 'Harga OTR berapa?', 4, 1]
];
for (const [nomor, wa, sumber, sapaan, unit, dom, nama, cat, lalu, tahap] of [...CONTOH].sort((a, b) => b[8] - a[8])) {
  let t = kini - lalu * M; const p = mulaiChat(nomor, wa, sumber, t), maju = () => (t += 20000 + Math.random() * 25000);
  p.sapaan = sapaan; tulis(nomor, 'prospek', `Halo DIPO, saya tertarik ${unit}. Kode: ${sumber.toUpperCase()}`, t); p.unit = unit;
  if (cat) { tulis(nomor, 'prospek', cat, maju()); p.catatan = cat; }
  tulis(nomor, 'ai', (cat ? 'Untuk itu nanti dibantu tim sales kami ya. ' : '') + TANYA_DOM, maju());
  if (tahap > 1) { tulis(nomor, 'prospek', dom, maju()); tulis(nomor, 'ai', TANYA_NAMA, maju()); tulis(nomor, 'prospek', nama, maju()); Object.assign(p, { domisili: dom, nama }); otomatis(p, maju()); p.ditutup = t; tulis(nomor, 'ai', penutup(p), t); }
  if (lalu > 60) chat(nomor).belum_dibaca = 0;
}
for (const [n, h] of [['081200001004', 1], ['081200001007', 1], ['081200001003', 0]]) { const p = db.prospek.find(x => x.nomor === n); p.dibuka = p.dikirim + 6 * M; if (h) { p.wa_dibuka = p.dikirim + 7 * M; p.dihubungi = p.dikirim + 8 * M; } }

const salin = o => structuredClone(o);
window.LANGSUNG = f => { pendengar.add(f); return () => pendengar.delete(f); };
window.API = async (cara, alamat, b = {}) => {
  const u = new URL(alamat, 'http://x'), rute = u.pathname.replace('/api/', '');
  if (rute === 'state' && akun !== 'pusat') return salin({ prospek: db.prospek.filter(p => p.sales_id === akun).sort((a, c) => c.dikirim - a.dikirim) });
  if (rute === 'state') return salin({ prospek: [...db.prospek].sort((a, c) => (c.dikirim || c.lengkap || c.dibuat) - (a.dikirim || a.lengkap || a.dibuat)).map(p => ({ ...p, status: p.sales_id ? 'dioper' : p.lengkap ? 'pusat' : 'proses', wilayah: p.domisili ? cekWilayah(p.domisili) : null })), chat: [...db.chat].sort((a, c) => c.terakhir - a.terakhir), sales: db.sales, wa: { status: 'simulasi' }, setelan: db.setelan, gemini: { ada: true, oke: true, waktu: Date.now() }, simulasi: true });
  if (rute === 'pesan') return salin(db.pesan[u.searchParams.get('jid')] || []);
  const p = b.id && prospek(b.id), c = b.jid && chat(b.jid); let h = { ok: true };
  if (rute === 'chat/kirim') { c.ai = 0; tulis(b.jid, 'pusat', b.teks); }
  else if (rute === 'chat/ai') c.ai = b.nyala ? 1 : 0;
  else if (rute === 'chat/baca') c.belum_dibaca = 0;
  else if (rute === 'chat/hapus') { db.chat.splice(db.chat.indexOf(c), 1); db.prospek = db.prospek.filter(x => x.jid !== b.jid); delete db.pesan[b.jid]; }
  else if (rute === 'prospek/ubah') { for (const k of ['nama', 'domisili', 'unit', 'nomor', 'catatan']) if (k in b) p[k] = b[k].trim() || null; const s = otomatis(p); h = { sales: s && db.sales.find(x => x.id === s).nama }; }
  else if (rute === 'prospek/oper') Object.assign(p, { sales_id: b.sales, cara: 'manual', tahan: 1, dikirim: Date.now(), dibuka: null, wa_dibuka: null, dihubungi: null });
  else if (rute === 'prospek/tarik') Object.assign(p, { sales_id: null, cara: null, tahan: 1, dikirim: null, dibuka: null, wa_dibuka: null, dihubungi: null, lengkap: p.lengkap || Date.now() });
  else if (rute === 'inbox/buka') p.dibuka ||= Date.now();
  else if (rute === 'inbox/wa') p.wa_dibuka ||= Date.now();
  else if (rute === 'inbox/hubungi') p.dihubungi = b.sudah ? p.dihubungi || Date.now() : null;
  else if (rute === 'sales/nama') db.sales.find(s => s.id === b.id).nama = b.nama;
  else if (rute === 'sales/sandi') h = { sandi: b?.baru || 'contoh-demo' };
  else if (rute === 'setelan') Object.assign(db.setelan, b);
  siar(); return h;
};

// Bilah demo: ganti akun dan kirim contoh chat baru.
const BARU = [['Andra', 'Triton', 'Cikarang', 'Andra Wijaya', 'Bisa cicil 5 tahun?'], ['Lia', 'Xpander Cross', 'Sidoarjo', 'Lia Permata', 'Ada promo akhir tahun?'], ['Jefri', 'L300', 'Binjai', 'Jefri Nasution', 'DP paling ringan berapa?'], ['Putri', 'Destinator', 'Bandung', 'Putri Lestari', 'Bisa beli dari Bandung?'], ['Wahyu', 'Pajero Sport', 'Perawang', 'Wahyu Saputra', 'Harga cash berapa?']];
let ke = 0;
export async function chatBaru() {
  const [wa, unit, dom, nama, cat] = BARU[ke % BARU.length], nomor = '08120000' + (2001 + ke++), p = mulaiChat(nomor, wa, ke % 2 ? 'Meta' : 'Google'), jeda = ms => new Promise(r => setTimeout(r, ms)), masih = () => chat(nomor).ai;
  tulis(nomor, 'prospek', `Halo DIPO, saya tertarik ${unit}. ${cat}`); siar(); await jeda(1300); if (!masih()) return;
  Object.assign(p, { unit, catatan: cat }); tulis(nomor, 'ai', 'Untuk itu nanti dibantu tim sales kami ya. ' + TANYA_DOM); siar(); await jeda(1500);
  tulis(nomor, 'prospek', dom); siar(); await jeda(1100); if (!masih()) return;
  p.domisili = sebutKota(dom) || dom; tulis(nomor, 'ai', TANYA_NAMA); siar(); await jeda(1500);
  tulis(nomor, 'prospek', nama); siar(); await jeda(1100); if (!masih()) return;
  p.nama = nama; otomatis(p); tulis(nomor, 'ai', penutup(p)); siar();
}
export function gantiAkun(id) { akun = id; const s = db.sales.find(x => x.id === id); return s ? { id, peran: 'sales', nama: s.nama, wilayah: s.wilayah } : { id: 'pusat', peran: 'pusat', nama: 'Pusat' }; }
export const daftarAkun = () => [{ id: 'pusat', nama: 'Pusat' }, ...db.sales];

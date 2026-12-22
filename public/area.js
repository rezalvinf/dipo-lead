// Aturan wilayah sales. Data kota, kabupaten, dan kecamatan ada di daerah.json,
// lengkap dengan jarak garis lurus ibu kotanya ke kota sales terdekat.
export const RADIUS_KM = 80;
export const SALES_AWAL = [
  { id: 'jakarta1', nama: 'Sales Jakarta 1', wilayah: 'Jabodetabek' },
  { id: 'jakarta2', nama: 'Sales Jakarta 2', wilayah: 'Jabodetabek' },
  { id: 'surabaya', nama: 'Sales Surabaya', wilayah: 'Surabaya, radius 80 km' },
  { id: 'medan', nama: 'Sales Medan', wilayah: 'Medan, radius 80 km' },
  { id: 'pekanbaru', nama: 'Sales Pekanbaru', wilayah: 'Pekanbaru, radius 80 km' }
];
const ZONA = { jabodetabek: ['jakarta1', 'jakarta2'], surabaya: ['surabaya'], medan: ['medan'], pekanbaru: ['pekanbaru'] };
const KOTA = { surabaya: 'Surabaya', medan: 'Medan', pekanbaru: 'Pekanbaru' };

// Sebutan sehari-hari yang tidak ada di data resmi.
const ALIAS = {
  'jaksel': 'jakarta selatan', 'jakbar': 'jakarta barat', 'jaktim': 'jakarta timur', 'jakut': 'jakarta utara', 'jakpus': 'jakarta pusat',
  'jakarta': 'jakarta pusat', 'jkt': 'jakarta pusat', 'dki': 'jakarta pusat', 'jabodetabek': 'jakarta pusat',
  'tangsel': 'tangerang selatan', 'bsd': 'tangerang selatan', 'bintaro': 'tangerang selatan', 'gading serpong': 'tangerang', 'alam sutera': 'tangerang selatan', 'karawaci': 'tangerang',
  'cibubur': 'jakarta timur', 'cikarang': 'bekasi', 'jababeka': 'bekasi', 'cileungsi': 'bogor', 'sentul': 'bogor',
  'sby': 'surabaya', 'siantar': 'pematangsiantar', 'pematang siantar': 'pematangsiantar', 'berastagi': 'karo', 'pku': 'pekanbaru', 'tebing': 'tebing tinggi', 'perawang': 'siak', 'marelan': 'medan', 'sergai': 'serdang bedagai'
};
const BUKAN_NAMA = new Set(['kota', 'kab', 'kabupaten', 'kec', 'kecamatan', 'barat', 'timur', 'utara', 'selatan', 'tengah', 'pusat', 'baru', 'raya', 'lama', 'dekat', 'di', 'saya', 'jawa', 'sumatera', 'daerah', 'provinsi', 'mau', 'dan', 'atau']);

let kab = [], namaKab = new Map(), namaKec = new Map();
export function pasangDaerah(d) {
  kab = d.kab.map(([nama, zona, km, ibukota]) => ({ nama, zona, km, ibukota }));
  namaKab = new Map(); namaKec = new Map(Object.entries(d.kec));
  kab.forEach((k, i) => { const n = k.nama.replace(/^(Kota|Kab\.) /, '').toLowerCase(); namaKab.set(n, [...(namaKab.get(n) || []), i]); });
}
const pecah = t => String(t || '').toLowerCase().replace(/kab\./g, 'kabupaten ').replace(/[^a-z' ]+/g, ' , ').split(/\s+/).filter(Boolean);

function cocokkan(teks, denganKecamatan) {
  const k = pecah(teks), temu = [];
  for (let n = 4; n >= 1; n--) for (let i = 0; i + n <= k.length; i++) {
    const f = k.slice(i, i + n).join(' ');
    if (n === 1 && BUKAN_NAMA.has(f)) continue;
    const a = namaKab.get(f) || namaKab.get(ALIAS[f]) || (n > 1 && namaKab.get(k.slice(i, i + n).join('')));
    const c = a ? null : denganKecamatan && namaKec.get(f);
    if ((a || c) && !temu.some(t => i < t.i + t.n && t.i < i + n)) temu.push({ i, n, f, jenis: a ? 'kab' : 'kec', idx: a || c, tipe: k[i - 1] === 'kota' || k[i + n] === 'kota' ? 'Kota' : /^kab/.test(k[i - 1] || '') ? 'Kab.' : '' });
  }
  return temu;
}
// Nama kota atau kabupaten yang disebut dalam kalimat bebas.
export function sebutKota(teks) {
  const t = cocokkan(teks, false).sort((a, b) => a.i - b.i)[0];
  return t ? t.f.replace(/(^|\s)\S/g, x => x.toUpperCase()) : null;
}

const zonaDari = k => k.zona === 'jabodetabek' || k.km <= RADIUS_KM ? k.zona : null;
const jarak = k => k.zona === 'jabodetabek' ? 'Jabodetabek' : `${k.km > RADIUS_KM && k.km < RADIUS_KM + 5 ? String(k.km).replace('.', ',') : Math.round(k.km)} km dari ${KOTA[k.zona]}`;

// Menentukan apakah satu domisili masuk wilayah salah satu sales.
export function cekWilayah(domisili, kotaResmi = '') {
  const cek = teks => {
    const temu = cocokkan(teks, true); let calon;
    const k = temu.filter(t => t.jenis === 'kab'), c = temu.filter(t => t.jenis === 'kec');
    if (k.length) calon = k.flatMap(t => { const p = t.tipe ? t.idx.filter(i => kab[i].nama.startsWith(t.tipe)) : []; return p.length ? p : t.idx; });
    else if (c.length) { const s = c.map(t => t.idx).reduce((a, b) => { const x = a.filter(i => b.includes(i)); return x.length ? x : [...a, ...b]; }); calon = s; }
    if (!calon) return null;
    return { daftar: [...new Set(calon)].map(i => kab[i]), zona: [...new Set([...new Set(calon)].map(i => zonaDari(kab[i])))] };
  };
  let h = cek(domisili);
  if ((!h || h.zona.length > 1) && kotaResmi) h = cek(kotaResmi) || h;
  if (!h) return { tercakup: false, sales: [], daerah: null, ket: 'Daerah belum dikenali' };
  const nama = h.daftar.length === 1 ? h.daftar[0].nama : null;
  if (h.zona.length > 1) return { tercakup: false, sales: [], daerah: null, ket: 'Nama daerah ini ada di beberapa tempat: ' + h.daftar.slice(0, 3).map(x => x.nama).join(', ') };
  const z = h.zona[0], d = [...h.daftar].sort((a, b) => a.km - b.km)[0];
  if (z) return { tercakup: true, sales: ZONA[z], daerah: nama, ket: jarak(d) };
  return { tercakup: false, sales: [], daerah: nama, ket: d.km <= 400 ? `Di luar cakupan, ${jarak(d)}` : 'Di luar cakupan' };
}
// Untuk wilayah dengan dua sales, pilih yang kirimannya paling sedikit supaya terbagi rata.
export const pilihSales = (sales, jumlah = {}) => [...sales].sort((a, b) => (jumlah[a] || 0) - (jumlah[b] || 0))[0] || null;

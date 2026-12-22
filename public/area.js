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
  'sby': 'surabaya', 'solo': 'surakarta', 'siantar': 'pematangsiantar', 'pematang siantar': 'pematangsiantar', 'berastagi': 'karo', 'pku': 'pekanbaru', 'tebing': 'tebing tinggi', 'perawang': 'siak', 'marelan': 'medan', 'sergai': 'serdang bedagai'
};
// Provinsi: [nama, urutan kota/kabupaten pertama dan terakhir di daerah.json, sebutan lain].
const PROVINSI = [['Aceh', 0, 22, 'nad', 'nanggroe aceh darussalam'], ['Sumatera Utara', 23, 55, 'sumut', 'sumatra utara', 'north sumatra'], ['Sumatera Barat', 56, 74, 'sumbar', 'sumatra barat'], ['Riau', 75, 86], ['Jambi', 87, 97], ['Sumatera Selatan', 98, 114, 'sumsel', 'sumatra selatan'], ['Bengkulu', 115, 124], ['Lampung', 125, 139], ['Bangka Belitung', 140, 146, 'babel'], ['Kepulauan Riau', 147, 153, 'kepri', 'kep riau'],
  ['DKI Jakarta', 154, 159, 'daerah khusus jakarta', 'daerah khusus ibukota jakarta'], ['Jawa Barat', 160, 186, 'jabar'], ['Jawa Tengah', 187, 221, 'jateng'], ['DI Yogyakarta', 222, 226, 'diy', 'jogja', 'jogjakarta', 'daerah istimewa yogyakarta'], ['Jawa Timur', 227, 264, 'jatim', 'east java'], ['Banten', 265, 272], ['Bali', 273, 281], ['Nusa Tenggara Barat', 282, 291, 'ntb'], ['Nusa Tenggara Timur', 292, 313, 'ntt'],
  ['Kalimantan Barat', 314, 327, 'kalbar'], ['Kalimantan Tengah', 328, 341, 'kalteng'], ['Kalimantan Selatan', 342, 354, 'kalsel'], ['Kalimantan Timur', 355, 364, 'kaltim'], ['Kalimantan Utara', 365, 369, 'kaltara'], ['Sulawesi Utara', 370, 384, 'sulut'], ['Sulawesi Tengah', 385, 397, 'sulteng'], ['Sulawesi Selatan', 398, 421, 'sulsel'], ['Sulawesi Tenggara', 422, 438, 'sultra'], ['Gorontalo', 439, 444], ['Sulawesi Barat', 445, 450, 'sulbar'],
  ['Maluku', 451, 461], ['Maluku Utara', 462, 471, 'malut'], ['Papua', 472, 480], ['Papua Barat', 481, 487], ['Papua Selatan', 488, 491], ['Papua Tengah', 492, 499], ['Papua Pegunungan', 500, 507], ['Papua Barat Daya', 508, 513]];
// Provinsi yang ibu kotanya dipegang sales, dipakai kalau kota atau kabupatennya tidak pernah disebut.
const ZONA_PROVINSI = { 'Riau': 'pekanbaru', 'Sumatera Utara': 'medan', 'Jawa Timur': 'surabaya', 'DKI Jakarta': 'jabodetabek' };
const sebutan = new Map(PROVINSI.flatMap(([nama, a, b, ...lain]) => [nama, ...lain].map(x => [x.toLowerCase(), { nama, a, b }])));
const BUKAN_NAMA = new Set(['kota', 'kab', 'kabupaten', 'kec', 'kecamatan', 'barat', 'timur', 'utara', 'selatan', 'tengah', 'pusat', 'baru', 'raya', 'lama', 'dekat', 'di', 'saya', 'jawa', 'sumatera', 'daerah', 'provinsi', 'mau', 'dan', 'atau', 'desa', 'kelurahan', 'kel', 'dusun', 'kampung', 'nagari', 'perumahan', 'jalan', 'pasar', 'rumah', 'tinggal', 'domisili', 'orang', 'asli', 'pulau']);

let kab = [], namaKab = new Map(), namaKec = new Map(), namaDesa = new Map();
// Daftar desa tidak wajib. Isinya hanya nama desa yang minimal satu lokasinya masuk wilayah sales.
export function pasangDaerah(d, desa = {}) {
  namaDesa = new Map(Object.entries(desa));
  kab = d.kab.map(([nama, zona, km, ibukota]) => ({ nama, zona, km, ibukota }));
  namaKab = new Map(); namaKec = new Map(Object.entries(d.kec));
  kab.forEach((k, i) => { const n = k.nama.replace(/^(Kota|Kab\.) /, '').toLowerCase(); namaKab.set(n, [...(namaKab.get(n) || []), i]); });
}
const pecah = t => String(t || '').toLowerCase().replace(/kab\./g, 'kabupaten ').replace(/[^a-z' ]+/g, ' , ').split(/\s+/).filter(Boolean);

// Provinsi yang disebut, dan sisa teksnya. Nama terpanjang dicari lebih dulu supaya "Kepulauan Riau" tidak dibaca "Riau".
function pisahProvinsi(teks) {
  const k = pecah(teks);
  for (let n = 4; n >= 1; n--) for (let i = 0; i + n <= k.length; i++) {
    const p = sebutan.get(k.slice(i, i + n).join(' '));
    if (p) return { prov: p, sisa: [...k.slice(0, i), ',', ...k.slice(i + n)].join(' ') };
  }
  return { prov: null, sisa: teks };
}
function cocokkan(teks, denganKecamatan) {
  const k = pecah(teks), temu = [];
  for (let n = 4; n >= 1; n--) for (let i = 0; i + n <= k.length; i++) {
    const f = k.slice(i, i + n).join(' ');
    if (n === 1 && BUKAN_NAMA.has(f)) continue;
    const a = namaKab.get(f) || namaKab.get(ALIAS[f]) || (n > 1 && namaKab.get(k.slice(i, i + n).join('')));
    const c = a ? null : denganKecamatan && namaKec.get(f);
    const s = !a && denganKecamatan && namaDesa.get(f); // desa.json tidak memuat nama yang kecamatannya sudah masuk cakupan
    if ((a || c || s) && !temu.some(t => i < t.i + t.n && t.i < i + n)) temu.push({ i, n, f, jenis: a ? 'kab' : c ? 'kec' : 'desa', idx: a || [...new Set([...(c || []), ...(s || [])])], tipe: k[i - 1] === 'kota' || k[i + n] === 'kota' ? 'Kota' : /^kab/.test(k[i - 1] || '') ? 'Kab.' : '' });
  }
  return temu;
}
// Nama kota, kabupaten, atau provinsi yang disebut dalam kalimat bebas.
export function sebutKota(teks) {
  const t = cocokkan(teks, false).sort((a, b) => a.i - b.i)[0];
  return t ? t.f.replace(/(^|\s)\S/g, x => x.toUpperCase()) : pisahProvinsi(teks).prov?.nama || null;
}

const zonaDari = k => k.zona === 'jabodetabek' || k.km <= RADIUS_KM ? k.zona : null;
const jarak = k => k.zona === 'jabodetabek' ? 'Jabodetabek' : `${k.km > RADIUS_KM && k.km < RADIUS_KM + 5 ? String(k.km).replace('.', ',') : Math.round(k.km)} km dari ${KOTA[k.zona]}`;

// Menentukan apakah satu domisili masuk wilayah salah satu sales.
export function cekWilayah(domisili, kotaResmi = '') {
  const cek = teks => {
    const { prov, sisa } = pisahProvinsi(teks), diProv = l => l.filter(i => !prov || (i >= prov.a && i <= prov.b));
    // Tanpa provinsi dulu; nama seperti Jambi atau Bengkulu juga nama kota.
    let temu = cocokkan(prov ? sisa : teks, true), calon;
    if (!temu.length && prov && !ZONA_PROVINSI[prov.nama]) temu = cocokkan(teks, false);
    // Provinsi yang disebut memilih di antara nama yang sama. Nama yang tidak ada di provinsi itu diabaikan, kecuali nama kota.
    temu = temu.map(t => { const x = diProv(t.idx); return x.length || t.jenis === 'kab' ? { ...t, idx: x.length ? x : t.idx } : null; }).filter(Boolean);
    if (!temu.length && prov) return { prov };
    const k = temu.filter(t => t.jenis === 'kab'), c = temu.filter(t => t.jenis === 'kec'), ds = temu.filter(t => t.jenis === 'desa');
    const irisan = l => l.map(t => t.idx).reduce((a, b) => { const x = a.filter(i => b.includes(i)); return x.length ? x : [...a, ...b]; });
    if (k.length) calon = k.flatMap(t => { const p = t.tipe ? t.idx.filter(i => kab[i].nama.startsWith(t.tipe)) : []; return p.length ? p : t.idx; });
    else if (c.length) { calon = irisan(c); const x = ds.length ? calon.filter(i => irisan(ds).includes(i)) : []; if (x.length) calon = x; }
    else if (ds.length) calon = irisan(ds);
    if (!calon) return null;
    return { provDisebut: prov, daftar: [...new Set(calon)].map(i => kab[i]), zona: [...new Set([...new Set(calon)].map(i => zonaDari(kab[i])))] };
  };
  let h = cek(domisili);
  if ((!h || h.prov || h.zona.length > 1) && kotaResmi) { const r = cek(kotaResmi); if (r?.daftar && (!h?.daftar || r.daftar.every(x => h.daftar.includes(x)))) h = r; else h ||= r; }
  // belumPasti: AI perlu menanyakan kotanya. Provinsi yang seluruhnya di luar cakupan tidak perlu ditanya lagi.
  const prov = h?.prov || (h?.zona.length > 1 && h.provDisebut), z0 = prov && ZONA_PROVINSI[prov.nama];
  if (h?.prov || z0) {
    if (prov.nama === 'DKI Jakarta') return { tercakup: true, sales: ZONA[z0], daerah: null, ket: 'Jabodetabek' };
    if (!kab.slice(prov.a, prov.b + 1).some(zonaDari)) return { tercakup: false, sales: [], daerah: null, ket: `Di luar cakupan, Provinsi ${prov.nama}` };
    return { tercakup: !!z0, sales: z0 ? ZONA[z0] : [], daerah: null, belumPasti: true, ket: `Provinsi ${prov.nama}, kota belum jelas` };
  }
  if (!h) return { tercakup: false, sales: [], daerah: null, belumPasti: true, ket: 'Daerah belum dikenali' };
  const nama = h.daftar.length === 1 ? h.daftar[0].nama : null;
  if (h.zona.length > 1) return { tercakup: false, sales: [], daerah: null, belumPasti: true, ket: 'Nama daerah ini ada di beberapa tempat: ' + h.daftar.slice(0, 3).map(x => x.nama).join(', ') };
  const z = h.zona[0], d = [...h.daftar].sort((a, b) => a.km - b.km)[0];
  if (z) return { tercakup: true, sales: ZONA[z], daerah: nama, ket: jarak(d) };
  return { tercakup: false, sales: [], daerah: nama, ket: d.km <= 400 ? `Di luar cakupan, ${jarak(d)}` : 'Di luar cakupan' };
}
// Untuk wilayah dengan dua sales, pilih yang kirimannya paling sedikit supaya terbagi rata.
export const pilihSales = (sales, jumlah = {}) => [...sales].sort((a, b) => (jumlah[a] || 0) - (jumlah[b] || 0))[0] || null;

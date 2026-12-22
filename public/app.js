// Tampilan. Semua data diambil lewat api(); versi demo mengganti window.API.
const $ = (s, el = document) => el.querySelector(s);
const e = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
let saya = null, st = null, hal = 'prospek', saring = 'semua', cari = '', jid = null, pesan = [], terpilih = null, putusLangsung = null;

async function api(cara, alamat, isi) {
  if (window.API) return window.API(cara, alamat, isi);
  const r = await fetch(alamat, { method: cara, headers: cara === 'POST' ? { 'content-type': 'application/json' } : {}, body: cara === 'POST' ? JSON.stringify(isi || {}) : undefined });
  const j = await r.json().catch(() => ({ salah: 'Server tidak menjawab' }));
  if (r.status === 401 && saya) { saya = null; putusLangsung?.(); layarMasuk(); }
  if (!r.ok) throw new Error(j.salah || 'Gagal');
  return j;
}
const kirim = (a, b) => api('POST', a, b);
let tKabar;
function kabar(teks, tombol, aksi) {
  const k = $('#kabar'); k.innerHTML = `<span>${e(teks)}</span>` + (tombol ? `<button>${e(tombol)}</button>` : '');
  if (tombol) $('button', k).onclick = () => { k.innerHTML = ''; aksi(); };
  clearTimeout(tKabar); tKabar = setTimeout(() => { k.innerHTML = ''; }, tombol ? 8000 : 4000);
}
const coba = f => async (...a) => { try { await f(...a); } catch (x) { kabar(x.message); } };

const hariIni = t => new Date(t).toDateString() === new Date().toDateString();
const jam = t => new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
const waktu = t => !t ? '' : hariIni(t) ? jam(t) : new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) + ' ' + jam(t);
const nomor = n => { const d = String(n || '').replace(/\D/g, ''); return d ? d.replace(/(\d{4})(?=\d)/g, '$1-') : ''; };
const wame = n => String(n || '').replace(/\D/g, '').replace(/^0/, '62');
const isi = (v, k = 'Belum ada') => v ? e(v) : `<span class="belum">${k}</span>`;
// Nama dari prospek diutamakan, lalu nama WhatsApp. Nama yang hanya tanda baca tidak dipakai.
const namaWa = c => /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(c?.nama_wa || '') ? c.nama_wa : '';
const namaSales = id => st.sales.find(s => s.id === id)?.nama || id;

const MEREK = '<div class="merek"><img class="mmc" src="mitsubishi.png" width="121" height="130" alt="Mitsubishi Motors"><img class="dipo" src="dipo.png" width="480" height="110" alt="DIPO"></div>';
const ikon = d => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IKON = {
  prospek: ikon('<path d="M4 6h16M4 12h16M4 18h10"/>'),
  chat: ikon('<path d="M20 15a2 2 0 0 1-2 2H9l-5 4V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z"/>'),
  agen: ikon('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  akun: ikon('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>'),
  atur: ikon('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>'),
  kunci: ikon('<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>'),
  keluar: ikon('<path d="M14 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8M10 12h11M17 8l4 4-4 4"/>')
};

// ---------- aplikasi di HP dan komputer ----------
// Tombol kembali di HP menutup lapisan paling atas (chat, data prospek), bukan keluar dari aplikasi.
const lapisan = [], hp = () => matchMedia('(max-width:720px)').matches;
const bukaLapisan = tutup => { history.pushState({ lapisan: lapisan.push(tutup) }, ''); };
const mundur = tutup => lapisan.length ? history.back() : tutup();
addEventListener('popstate', () => lapisan.pop()?.());
// iPhone tidak mengecilkan halaman saat keyboard muncul, jadi tinggi chat disesuaikan di sini.
window.visualViewport?.addEventListener('resize', () => {
  const v = visualViewport, papanKetik = v.scale === 1 && innerHeight - v.height > 120, g = $('#gelembung');
  if (papanKetik) document.documentElement.style.setProperty('--layar', v.height + 'px'); else document.documentElement.style.removeProperty('--layar');
  if (g && document.activeElement?.id === 't-pesan') { scrollTo(0, 0); g.scrollTop = 1e9; }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && saya) { sambungLangsung(); segarkan(); } });

const terpasang = () => matchMedia('(display-mode:standalone)').matches || navigator.standalone === true;
let tawaran = null;
addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); tawaran = ev; });
addEventListener('appinstalled', () => { tawaran = null; document.querySelectorAll('.pasang').forEach(b => b.remove()); kabar('Aplikasi sudah terpasang'); });
const tombolPasang = () => terpasang() || window.DEMO ? '' : '<button type="button" class="pasang">Pasang aplikasi</button>';
const iPhone = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function siapkanPasang() { const b = $('.pasang'); if (b) b.onclick = caraPasang; }
async function caraPasang() {
    if (tawaran) { const t = tawaran; tawaran = null; return t.prompt(); }
    const ios = iPhone(), android = /android/i.test(navigator.userAgent);
    const langkah = ios ? ['Buka alamat ini di Safari.', 'Tekan tombol Bagikan (kotak dengan panah ke atas).', 'Pilih Tambahkan ke Layar Utama, lalu tekan Tambah.']
      : android ? ['Buka alamat ini di Chrome.', 'Tekan tombol titik tiga di kanan atas.', 'Pilih Instal aplikasi atau Tambahkan ke layar utama.']
      : ['Buka alamat ini di Chrome atau Edge.', 'Tekan ikon pasang di ujung kanan kolom alamat, atau buka menu titik tiga.', 'Pilih Instal Prospek DIPO.'];
    dialog(`<form method="dialog"><h2>Pasang aplikasi</h2><ol>${langkah.map(x => `<li>${x}</li>`).join('')}</ol><p class="ket">Setelah terpasang, buka dari ikonnya lalu masuk sekali lagi.</p><div class="tombol"><button class="utama">Mengerti</button></div></form>`);
}

// ---------- notifikasi ----------
const bisaNotif = !window.DEMO && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
let notifNyala = false;
if (bisaNotif) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', ev => { if (ev.data?.buka !== undefined) bukaTautan(ev.data.buka); });
}
const kunciBiner = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
// Mendaftarkan perangkat ini ke akun yang sedang masuk. Aman dipanggil berulang.
async function daftarNotif(baru) {
  const kunci = kunciBiner((await api('GET', '/api/notif')).kunci), pm = (await navigator.serviceWorker.ready).pushManager;
  let l = await pm.getSubscription();
  const lama = l?.options.applicationServerKey;
  if (l && lama && String(new Uint8Array(lama)) !== String(kunci)) { await l.unsubscribe(); l = null; }
  l ||= await pm.subscribe({ userVisibleOnly: true, applicationServerKey: kunci });
  await kirim('/api/notif', { ...l.toJSON(), baru: !!baru });
  notifNyala = true; isiNotif();
}
const cekNotif = () => { if (bisaNotif && Notification.permission === 'granted') daftarNotif().catch(() => { notifNyala = false; isiNotif(); }); };
async function matikanNotif() { if (!bisaNotif) return; const l = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); if (l) await kirim('/api/notif/hapus', { endpoint: l.endpoint }); notifNyala = false; }
function isiNotif() {
  const kabarApa = saya?.peran === 'sales' ? 'prospek baru' : 'chat masuk';
  document.querySelectorAll('.notif:not(.sandi)').forEach(el => {
    const [teks, tombol, aksi] = window.DEMO ? [] : !bisaNotif ? terpasang() || !iPhone() ? ['Browser ini tidak mendukung notifikasi. Pakai Chrome di Android, atau pasang aplikasinya di iPhone.'] : ['Pasang aplikasinya dulu supaya iPhone ini bisa menerima notifikasi ' + kabarApa + '.', 'Cara pasang', caraPasang]
      : Notification.permission === 'denied' ? ['Notifikasi diblokir. Izinkan notifikasi Prospek DIPO di pengaturan HP atau browser, lalu buka lagi aplikasinya.']
      : notifNyala ? el.dataset.selalu ? ['Notifikasi nyala di perangkat ini.', 'Kirim percobaan', () => daftarNotif(true)] : []
      : ['Nyalakan notifikasi supaya perangkat ini memberi tahu setiap ada ' + kabarApa + '.', 'Nyalakan', async () => { if (await Notification.requestPermission() === 'granted') await daftarNotif(true); else isiNotif(); }];
    el.hidden = !teks; el.innerHTML = teks ? `<p>${teks}</p>${tombol ? `<button type="button">${tombol}</button>` : ''}` : '';
    if (tombol) $('button', el).onclick = coba(aksi);
  });
}
// Tautan dari notifikasi: #chat=... untuk pusat, #prospek=... untuk sales.
function bukaTautan(t) {
  const [, jenis, nilai] = /^#(chat|prospek)=(.+)$/.exec(t || '') || [];
  if (!jenis || !saya) return;
  if (jenis === 'chat' && saya.peran === 'pusat') { jid = decodeURIComponent(nilai); hal = 'chat'; halaman(); }
  if (jenis === 'prospek' && saya.peran === 'sales') coba(async () => { st = await api('GET', '/api/state'); isiInbox(); $(`#surat [data-p="${+nilai}"]`)?.click(); })();
}

// ---------- masuk ----------
function layarMasuk() {
  app.innerHTML = `<div class="masuk"><header>${MEREK}<div><h1>Prospek DIPO</h1><p>Prospek dari iklan, dijawab AI, lalu dioper ke sales sesuai domisilinya.</p></div></header>
  <form id="f-masuk"><h2>Masuk</h2><label>Nama akun<input id="m-id" autocomplete="username" autocapitalize="none" required autocorrect="off" spellcheck="false" maxlength="60"></label><label>Kata sandi<input id="m-sandi" type="password" autocomplete="current-password" required></label><p class="salah" id="m-salah" role="alert"></p><button class="utama">Masuk</button>${tombolPasang()}</form></div>`;
  siapkanPasang();
  $('#f-masuk').onsubmit = async ev => { ev.preventDefault(); const b = $('#f-masuk button'); b.disabled = true; try { const lama = $('#m-sandi').value; saya = await kirim('/api/masuk', { id: $('#m-id').value, sandi: lama }); await mulai(); if (st.sandi_sendiri === false) dialogSandi(lama); } catch (x) { $('#m-salah').textContent = x.message; b.disabled = false; } };
}
export async function mulai(akun) {
  if (akun) saya = akun;
  st = await api('GET', '/api/state'); jid = null; terpilih = null; pesan = []; saring = 'semua'; cari = ''; hal = 'prospek';
  putusLangsung?.(); saluran = null; sambungLangsung();
  kerangka(); cekNotif();
  if (location.hash) { const t = location.hash; history.replaceState(null, '', location.pathname); bukaTautan(t); }
}
let saluran = null;
function sambungLangsung() {
  if (window.LANGSUNG) { if (!saluran) saluran = putusLangsung = window.LANGSUNG(segarkan); return; }
  if (saluran && saluran.readyState !== 2) return;
  const s = saluran = new EventSource('/api/langsung'); s.onmessage = segarkan; putusLangsung = () => s.close();
}
let tSegar;
function segarkan() { clearTimeout(tSegar); tSegar = setTimeout(coba(async () => { if (!saya) return; st = await api('GET', '/api/state'); if (saya.peran === 'pusat' && hal === 'chat' && jid) await ambilPesan(); bagian(); }), 80); }

// ---------- kerangka ----------
const HAL = { prospek: 'Prospek', agen: 'Per agent', chat: 'Chat', akun: 'Akun sales', atur: 'Pengaturan' };
function kerangka() {
  const pusat = saya.peran === 'pusat';
  app.innerHTML = `<div class="rangka ${pusat ? 'pusat' : 'sales'}"><header class="atas">${MEREK}${pusat ? `<nav aria-label="Menu">${Object.entries(HAL).map(([k, v]) => `<button data-hal="${k}">${IKON[k]}<b>${v}</b><span></span></button>`).join('')}</nav>` : ''}<div class="akhir"><span id="siapa"></span>${pusat || window.DEMO ? '' : `<button id="sandiku" aria-label="Ganti kata sandi">${IKON.kunci}<b>Ganti kata sandi</b></button>`}<button id="keluar" aria-label="Keluar">${IKON.keluar}<b>Keluar</b></button></div></header><div id="isi-hal"></div></div>`;
  app.querySelectorAll('[data-hal]').forEach(b => b.onclick = () => { hal = b.dataset.hal; halaman(); });
  $('#keluar').onclick = coba(async () => { putusLangsung?.(); await matikanNotif().catch(() => {}); await kirim('/api/keluar'); saya = null; layarMasuk(); });
  if ($('#sandiku')) $('#sandiku').onclick = () => dialogSandi();
  if (window.DEMO) $('#keluar').remove();
  halaman();
}
function halaman() { ({ prospek: hProspek, agen: hAgen, chat: hChat, akun: hAkun, atur: hAtur })[saya.peran === 'pusat' ? hal : 'x']?.() ?? (saya.peran === 'sales' && hInbox()); bagian(); }
function bagian() {
  $('#siapa').innerHTML = saya.peran === 'pusat' ? `<i class="titik ${/tersambung|simulasi/.test(st.wa.status) ? 'on' : ''}"></i>${{ tersambung: 'WhatsApp tersambung', simulasi: 'Mode simulasi', scan: 'Menunggu scan QR', menyambung: 'Menyambung', putus: 'WhatsApp belum tersambung' }[st.wa.status]}` : e(saya.nama);
  if (saya.peran === 'sales') return isiInbox();
  const n = { prospek: st.prospek.filter(p => p.status === 'pusat').length, chat: st.chat.filter(c => c.belum_dibaca).length };
  app.querySelectorAll('[data-hal]').forEach(b => { b.toggleAttribute('aria-current', false); if (b.dataset.hal === hal) b.setAttribute('aria-current', 'page'); const j = n[b.dataset.hal], s = $('span', b); s.className = j ? 'jumlah' : ''; s.textContent = j || ''; });
  ({ prospek: isiProspek, agen: isiAgen, chat: isiChat, akun: isiAkun, atur: isiAtur })[hal](); isiNotif();
}

const sumber = p => p?.sumber ? `<span class="sumber${p.sumber === 'Meta' ? ' meta' : ''}">${e(p.sumber)}</span>` : '';

// ---------- pusat: prospek ----------
const SARING = { semua: ['Semua', () => true], pusat: ['Ditangani pusat', p => p.status === 'pusat'], dioper: ['Sudah dioper', p => p.status === 'dioper'], belum: ['Belum di-chat sales', p => didiamkan(p)], proses: ['Masih ditanya AI', p => p.status === 'proses'] };
function hProspek() {
  $('#isi-hal').innerHTML = `<main><div class="notif" hidden></div><div class="kepala"><div><h1>Prospek</h1><p class="redup" id="ringkas"></p></div><input id="cari" type="search" placeholder="Cari nama, domisili, unit" aria-label="Cari prospek"></div><div class="tab" id="tab"></div>
  <div class="papan"><div class="baris judul"><span>Nama</span><span>Domisili</span><span>Unit</span><span>Catatan</span><span>Dipegang oleh</span></div><div id="daftar"></div></div></main>`;
  $('#cari').value = cari; $('#cari').oninput = ev => { cari = ev.target.value; isiProspek(); };
}
const pilihan = p => `<select data-oper="${p.id}" id="oper-${p.id}" aria-label="Dipegang oleh"><option value=""${p.sales_id ? '' : ' selected'}>${p.status === 'proses' ? 'AI masih bertanya' : 'Pusat'}</option>${st.sales.map(s => `<option value="${s.id}"${p.sales_id === s.id ? ' selected' : ''}>${e(s.nama)}</option>`).join('')}</select>`;
const lama = t => { const m = Math.max(0, Math.floor((Date.now() - t) / 60000)); return m < 1 ? 'baru saja' : m < 60 ? m + ' menit' : m < 1440 ? Math.floor(m / 60) + ' jam' : Math.floor(m / 1440) + ' hari'; };
const didiamkan = p => p.sales_id && !p.dihubungi;
const jejak = p => !p.sales_id ? p.status === 'pusat' ? 'Pilih sales untuk mengoper manual' : '' : (p.dihubungi ? `<b class="cap oke">Sudah di-chat ${waktu(p.dihubungi)}</b>` : `<b class="cap luar">Belum di-chat, ${lama(p.dikirim)}</b>`) + `Dioper ${p.cara} ${waktu(p.dikirim)}. ${p.dihubungi ? '' : p.wa_dibuka ? `WhatsApp dibuka ${waktu(p.wa_dibuka)}` : p.dibuka ? `Prospek dibuka ${waktu(p.dibuka)}` : 'Prospek belum dibuka'}`;
const barisProspek = p => `<div class="baris"><div><div class="nama"><b>${isi(p.nama || namaWa(p), 'Nama belum ada')}</b>${sumber(p)}</div><span class="ket">${nomor(p.nomor) || 'Nomor belum terlihat'}${!p.nama && namaWa(p) ? ', nama WhatsApp' : ''}</span><div class="aksi-baris"><button data-chat="${e(p.jid)}">Lihat chat</button><button data-ubah="${p.id}">Ubah data</button></div></div>
  <div><b>${isi(p.domisili, 'Domisili belum ada')}</b>${p.wilayah ? `<span class="ket ${p.wilayah.tercakup ? '' : 'luar'}">${e([p.wilayah.daerah !== p.domisili && p.wilayah.daerah, p.wilayah.ket].filter(Boolean).join(', ').replace(', Di luar', ', di luar'))}</span>` : ''}</div><div><b>${isi(p.unit, 'Unit belum ada')}</b></div><div class="catatan">${isi(p.catatan, 'Tidak ada catatan')}</div><div class="pegang ${p.status}">${pilihan(p)}<div class="ket">${jejak(p)}</div></div></div>`;
function isiProspek() {
  if (document.activeElement?.dataset?.oper) return; // jangan ganggu pilihan yang sedang dibuka
  const nMeta = st.prospek.filter(p => p.sumber === 'Meta').length, nGoogle = st.prospek.filter(p => p.sumber === 'Google').length;
  $('#ringkas').textContent = st.prospek.length ? `${nMeta} dari Meta, ${nGoogle} dari Google` : '';
  $('#tab').innerHTML = Object.entries(SARING).map(([k, [n, f]]) => `<button data-s="${k}" aria-pressed="${saring === k}">${n}<span>${st.prospek.filter(f).length}</span></button>`).join('');
  $('#tab').querySelectorAll('button').forEach(b => b.onclick = () => { saring = b.dataset.s; isiProspek(); });
  const q = cari.trim().toLowerCase(), d = st.prospek.filter(SARING[saring][1]).filter(p => !q || [p.nama, p.nama_wa, p.domisili, p.unit, p.nomor, p.catatan].join(' ').toLowerCase().includes(q));
  $('#daftar').innerHTML = d.map(barisProspek).join('') || `<div class="kosong"><b>${q ? 'Tidak ada yang cocok' : 'Belum ada prospek di sini'}</b>${q ? 'Coba kata lain.' : 'Prospek muncul otomatis begitu ada chat masuk dari iklan.'}</div>`;
  pasang($('#daftar'));
}
function pasang(el) {
  el.querySelectorAll('[data-oper]').forEach(s => s.onchange = coba(async () => { const id = +s.dataset.oper, lama = st.prospek.find(p => p.id === id).sales_id; s.blur(); await oper(id, s.value); kabar(s.value ? 'Dioper ke ' + namaSales(s.value) : 'Kembali dipegang pusat', 'Urungkan', coba(() => oper(id, lama || ''))); }));
  el.querySelectorAll('[data-chat]').forEach(b => b.onclick = () => { hal = 'chat'; halaman(); bukaChat(b.dataset.chat); });
  el.querySelectorAll('[data-ubah]').forEach(b => b.onclick = () => dialogUbah(+b.dataset.ubah));
}
async function oper(id, sales) { await (sales ? kirim('/api/prospek/oper', { id, sales }) : kirim('/api/prospek/tarik', { id })); st = await api('GET', '/api/state'); bagian(); }
function dialog(html) { const d = document.createElement('dialog'); d.innerHTML = html; document.body.append(d); d.onclose = () => d.remove(); d.querySelectorAll('[data-tutup]').forEach(b => b.onclick = () => d.close()); d.showModal(); return d; }
// lama: kata sandi yang baru saja dipakai masuk, supaya sales tidak perlu mengetiknya dua kali.
function dialogSandi(lama) {
  const d = dialog(`<form><h2>${lama ? 'Buat kata sandi sendiri' : 'Ganti kata sandi'}</h2>${lama ? '<p>Kata sandi sekarang dibuatkan pusat. Ganti dengan yang cuma kamu tahu.</p>' : '<label>Kata sandi lama<input type="password" name="lama" id="k-lama" autocomplete="current-password" required></label>'}<label>Kata sandi baru, minimal 12 karakter<input type="password" name="baru" id="k-baru" autocomplete="new-password" minlength="12" maxlength="200" required></label><label class="centang"><input type="checkbox" id="k-lihat">Tampilkan kata sandi</label><p class="salah" role="alert"></p><div class="tombol"><button type="button" data-tutup>${lama ? 'Nanti' : 'Batal'}</button><button class="utama">Simpan</button></div></form>`);
  $('#k-lihat', d).onchange = ev => d.querySelectorAll('[name]').forEach(x => { x.type = ev.target.checked ? 'text' : 'password'; });
  $('form', d).onsubmit = coba(async ev => {
    ev.preventDefault(); const b = $('.utama', d); b.disabled = true;
    try { await kirim('/api/sandi', { lama, ...Object.fromEntries(new FormData(ev.target)) }); } catch (x) { if (!saya) { d.close(); throw x; } $('.salah', d).textContent = x.message; b.disabled = false; return; }
    d.close(); kabar('Kata sandi diganti'); cekNotif(); st = await api('GET', '/api/state'); saya.peran === 'pusat' ? halaman() : isiInbox();
  });
}
function dialogUbah(id) {
  const p = st.prospek.find(x => x.id === id), k = { nama: 'Nama', domisili: 'Domisili', unit: 'Unit', nomor: 'Nomor WhatsApp' };
  const d = dialog(`<form><h2>Ubah data prospek</h2>${Object.entries(k).map(([x, n]) => `<label>${n}<input name="${x}" id="u-${x}" value="${e(p[x])}"${x === 'nomor' ? ' inputmode="tel"' : ''}></label>`).join('')}<label>Catatan<textarea name="catatan" id="u-catatan" rows="3">${e(p.catatan)}</textarea></label><div class="tombol"><button type="button" data-tutup>Batal</button><button class="utama">Simpan</button></div></form>`);
  $('form', d).onsubmit = coba(async ev => { ev.preventDefault(); const r = await kirim('/api/prospek/ubah', { id, ...Object.fromEntries(new FormData(ev.target)) }); d.close(); kabar(r?.sales ? 'Data lengkap, dioper ke ' + r.sales : 'Data disimpan'); st = await api('GET', '/api/state'); bagian(); });
}

// ---------- pusat: prospek per agent ----------
// Pusat memegang semua yang belum dioper, termasuk yang masih ditanya AI.
const saringAgen = { agen: 'semua', sumber: '', status: '', waktu: '', cari: '' };
const STATUS = { belum: ['Belum di-chat sales', didiamkan], sudah: ['Sudah di-chat sales', p => p.sales_id && p.dihubungi], pusat: ['Ditangani pusat', p => p.status === 'pusat'], proses: ['Masih ditanya AI', p => p.status === 'proses'] };
const RENTANG = { 1: 'Hari ini', 7: '7 hari terakhir', 30: '30 hari terakhir' };
const didapat = p => p.dikirim || p.dibuat;
const awalHari = n => { const t = new Date(); t.setHours(0, 0, 0, 0); return t.setDate(t.getDate() - n + 1); };
function hAgen() {
  const pilih = (k, nama, o) => `<label>${nama}<select id="a-${k}" data-saring="${k}"><option value="">Semua</option>${o.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>`;
  $('#isi-hal').innerHTML = `<main><div class="notif" hidden></div><div class="kepala"><div><h1>Prospek per agent</h1><p class="redup" id="a-ringkas"></p></div></div><div class="agen" id="agen"></div>
  <div class="saring">${pilih('sumber', 'Sumber', [['Meta', 'Meta'], ['Google', 'Google']])}${pilih('status', 'Status', Object.entries(STATUS).map(([k, [n]]) => [k, n]))}${pilih('waktu', 'Didapat', Object.entries(RENTANG))}<label>Cari<input id="a-cari" data-saring="cari" type="search" placeholder="Nama, domisili, unit"></label></div>
  <div class="papan"><div class="baris judul"><span>Nama</span><span>Domisili</span><span>Unit</span><span>Catatan</span><span>Dipegang oleh</span></div><div id="daftar"></div></div></main>`;
  document.querySelectorAll('[data-saring]').forEach(x => { x.value = saringAgen[x.dataset.saring]; x.oninput = () => { saringAgen[x.dataset.saring] = x.value; isiAgen(); }; });
}
function isiAgen() {
  if (document.activeElement?.dataset?.oper) return;
  const f = saringAgen, q = f.cari.trim().toLowerCase(), sejak = f.waktu && awalHari(+f.waktu);
  const lolos = st.prospek.filter(p => (!f.sumber || p.sumber === f.sumber) && (!f.status || STATUS[f.status][1](p)) && (!sejak || didapat(p) >= sejak) && (!q || [p.nama, p.nama_wa, p.domisili, p.unit, p.nomor, p.catatan].join(' ').toLowerCase().includes(q)));
  const milik = id => id === 'semua' ? lolos : lolos.filter(p => (p.sales_id || 'pusat') === id), daftarAgen = [['semua', 'Semua agent'], ['pusat', 'Pusat'], ...st.sales.map(s => [s.id, s.nama])];
  const fokus = document.activeElement?.dataset?.agen;
  $('#agen').innerHTML = daftarAgen.map(([id, n]) => { const d = milik(id), b = d.filter(didiamkan).length, t = d.filter(p => p.status === 'proses').length; return `<button data-agen="${id}" aria-pressed="${f.agen === id}"><span>${e(n)}</span><b>${d.length}</b>${id === 'pusat' ? `<small>${t ? t + ' masih ditanya AI' : 'Belum dioper'}</small>` : b ? `<small class="luar">${b} belum di-chat</small>` : `<small>${id !== 'semua' && d.length ? 'Semua sudah di-chat' : 'Prospek'}</small>`}</button>`; }).join('');
  $('#agen').querySelectorAll('button').forEach(b => b.onclick = () => { f.agen = b.dataset.agen; isiAgen(); });
  if (fokus) $(`[data-agen="${fokus}"]`)?.focus();
  const d = milik(f.agen), hitung = s => d.filter(p => p.sumber === s).length;
  $('#a-ringkas').textContent = `${daftarAgen.find(([id]) => id === f.agen)?.[1]}: ${d.length} prospek, ${hitung('Meta')} dari Meta, ${hitung('Google')} dari Google`;
  $('#daftar').innerHTML = [...d].sort((a, b) => didapat(b) - didapat(a)).map(barisProspek).join('') || `<div class="kosong"><b>Tidak ada prospek</b>${f.sumber || f.status || f.waktu || q ? 'Coba ubah saringannya.' : 'Prospek yang didapat akan muncul di sini.'}</div>`;
  pasang($('#daftar'));
}

// ---------- pusat: chat ----------
const inisial = n => String(n || '').trim().split(/\s+/).slice(0, 2).map(k => [...k][0] || '').join('').toUpperCase();
const ORANG = ikon('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>');
const KIRIM = ikon('<path d="M4.5 4.8 20.5 12 4.5 19.2 7 12zM7 12h6"/>'), KEMBALI = ikon('<path d="M15 5l-7 7 7 7"/>');
// Warna lingkaran tetap sama untuk orang yang sama.
const bulat = (n, kunci) => `<i class="bulat w${[...String(kunci)].reduce((a, k) => a + k.charCodeAt(0), 0) % 6}" aria-hidden="true">${n ? e(inisial(n)) : ORANG}</i>`;
const tanggal = t => { const d = new Date(t), k = new Date(); k.setDate(k.getDate() - 1); return hariIni(t) ? 'Hari ini' : d.toDateString() === k.toDateString() ? 'Kemarin' : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }); };
// Pesan berurutan dari pengirim yang sama digabung jadi satu kelompok, dengan pemisah setiap ganti hari.
function isiPesan() {
  const hari = m => new Date(m.waktu).toDateString(), nyambung = (a, b) => a && b && a.dari === b.dari && hari(a) === hari(b) && b.waktu - a.waktu < 6e5;
  return pesan.map((m, i) => {
    const awal = !nyambung(pesan[i - 1], m), akhir = !nyambung(m, pesan[i + 1]), gambar = m.media && /^image\//.test(m.mime);
    return (!i || hari(pesan[i - 1]) !== hari(m) ? `<div class="hari"><span>${tanggal(m.waktu)}</span></div>` : '') +
      (awal && m.dari !== 'prospek' ? `<div class="dari">${m.dari === 'ai' ? 'Dijawab AI' : 'Dibalas pusat'}</div>` : '') +
      `<article class="${m.dari === 'prospek' ? '' : 'kita '}p-${m.dari}${awal ? ' p-awal' : ''}${akhir ? ' p-akhir' : ''}">${gambar ? `<img src="/api/media/${e(m.media)}" alt="Foto dari chat">` : m.media ? `<a class="berkas" href="/api/media/${e(m.media)}" target="_blank" rel="noopener">Buka berkas</a>` : ''}${e(m.teks)}<small>${jam(m.waktu)}</small></article>`;
  }).join('');
}
// Foto yang baru selesai dimuat menambah tinggi chat, jadi posisinya diturunkan lagi.
const keBawah = () => { const g = $('#gelembung'), turun = () => { g.scrollTop = 1e9; }; turun(); g.querySelectorAll('img').forEach(x => x.complete || x.addEventListener('load', turun)); };
function hChat() {
  $('#isi-hal').innerHTML = `<div class="chat"><div class="kontak"><h1>Chat</h1><div id="kontak"></div></div><div class="utas"><header id="u-kepala"></header><div class="gelembung" id="gelembung"></div><form class="tulis" id="tulis"><textarea id="t-pesan" rows="1" placeholder="Tulis balasan" aria-label="Tulis balasan"></textarea><button class="utama" aria-label="Kirim" title="Kirim">${KIRIM}</button></form><p class="tulis ket" id="t-selesai" hidden>Chat sudah selesai. Terbuka lagi kalau prospek mengirim pesan baru.</p></div><aside class="data" id="data"></aside></div>`;
  $('#tulis').onsubmit = coba(async ev => { ev.preventDefault(); const t = $('#t-pesan'), teks = t.value.trim(); if (!teks || !jid) return; t.value = ''; try { await kirim('/api/chat/kirim', { jid, teks }); } catch (x) { t.value = teks; throw x; } await ambilPesan(); st = await api('GET', '/api/state'); bagian(); });
  $('#t-pesan').onkeydown = ev => { if (ev.key === 'Enter' && !ev.shiftKey && matchMedia('(min-width:721px)').matches) { ev.preventDefault(); $('#tulis').requestSubmit(); } };
  if (!jid && st.chat[0] && matchMedia('(min-width:721px)').matches) bukaChat(st.chat[0].jid);
  else if (jid) bukaChat(jid);
}
const ambilPesan = async () => { const j = jid, p = await api('GET', '/api/pesan?jid=' + encodeURIComponent(j)); if (j === jid) pesan = p; };
const tutupChat = () => { $('.chat')?.classList.remove('buka'); jid = null; if ($('.chat')) isiChat(); };
const tutupData = () => $('.chat')?.classList.remove('lihat-data');
const bukaChat = coba(async j => { jid = j; if (hp() && !lapisan.length) bukaLapisan(tutupChat); $('.chat').classList.add('buka'); await ambilPesan(); if (st.chat.find(c => c.jid === j)?.belum_dibaca) { await kirim('/api/chat/baca', { jid }); st = await api('GET', '/api/state'); } bagian(); keBawah(); });
function isiChat() {
  $('#kontak').innerHTML = st.chat.map(c => { const p = st.prospek.find(x => x.jid === c.jid); const n = p?.nama || namaWa(c); return `<button data-j="${e(c.jid)}" class="${c.belum_dibaca ? 'baru' : ''}" aria-current="${c.jid === jid}">${bulat(n, c.jid)}<b>${e(n || nomor(c.nomor) || 'Tanpa nama')}</b><span class="ket jam">${waktu(c.terakhir)}</span><span class="ket cuplik">${e(c.cuplikan)}</span>${c.belum_dibaca ? `<span class="jumlah">${c.belum_dibaca}</span>` : '<span></span>'}<span class="cap-chat">${sumber(p)}${c.selesai ? 'Selesai' : ''}</span></button>`; }).join('') || '<div class="kosong"><b>Belum ada chat</b>Sambungkan nomor di Pengaturan.</div>';
  $('#kontak').querySelectorAll('button').forEach(b => b.onclick = () => bukaChat(b.dataset.j));
  const c = st.chat.find(x => x.jid === jid), p = st.prospek.find(x => x.jid === jid);
  $('#tulis').hidden = !c || !!c.selesai; $('#t-selesai').hidden = !c?.selesai;
  if (!c) { $('#u-kepala').innerHTML = ''; $('#gelembung').innerHTML = '<div class="kosong"><b>Pilih chat</b></div>'; $('#data').innerHTML = ''; return; }
  $('#u-kepala').innerHTML = `<button class="teks kembali" aria-label="Kembali ke daftar chat">${KEMBALI}</button>${bulat(p?.nama || namaWa(c), c.jid)}<div><h2>${e(p?.nama || namaWa(c) || nomor(c.nomor) || 'Tanpa nama')}</h2><span class="ket">${nomor(c.nomor)}</span></div><button class="buka-data">Data</button><button id="ai-chat"${c.selesai ? ' hidden' : ''}>${c.ai ? 'Ambil alih dari AI' : 'Serahkan ke AI'}</button>`;
  $('.kembali').onclick = () => mundur(tutupChat);
  $('.buka-data').onclick = () => { $('.chat').classList.add('lihat-data'); bukaLapisan(tutupData); };
  $('#ai-chat').onclick = coba(async () => { await kirim('/api/chat/ai', { jid, nyala: !c.ai }); kabar(c.ai ? 'AI berhenti di chat ini sampai 24 jam setelah balasan terakhir pusat' : 'AI kembali membalas chat ini'); segarkan(); });
  const g = $('#gelembung'), bawah = g.scrollHeight - g.scrollTop - g.clientHeight < 80;
  g.innerHTML = isiPesan();
  if (bawah) keBawah();
  if ($('#data').contains(document.activeElement) && document.activeElement.dataset.oper) return;
  $('#data').innerHTML = `<div class="sakelar"><h2>Data prospek</h2><button class="teks tutup-data">Tutup</button></div>` + (p ? `<dl class="isian"><dt>Nama</dt><dd>${isi(p.nama)}</dd><dt>Domisili</dt><dd>${isi(p.domisili)}${p.wilayah ? `<div class="ket ${p.wilayah.tercakup ? '' : 'luar'}">${e(p.wilayah.ket)}</div>` : ''}</dd><dt>Unit yang diinginkan</dt><dd>${isi(p.unit)}</dd><dt>Nomor WhatsApp</dt><dd>${isi(nomor(p.nomor))}</dd><dt>Sumber</dt><dd>${sumber(p) || isi('', 'Belum diketahui')}</dd><dt>Catatan</dt><dd class="catat">${isi(p.catatan, 'Tidak ada catatan')}</dd></dl><div class="pegang ${p.status}"><label>Dipegang oleh${pilihan(p)}</label><div class="ket">${jejak(p)}</div></div><button data-ubah="${p.id}">Ubah data</button>` : `<p class="redup">Chat ini belum dicatat sebagai prospek.</p><button id="catat">Catat sebagai prospek</button>`);
  $('#data').insertAdjacentHTML('beforeend', '<button class="teks" id="hapus-chat">Hapus chat</button>'); $('#hapus-chat').onclick = () => dialogHapus(c, p);
  pasang($('#data')); $('.tutup-data').onclick = () => mundur(tutupData);
  if ($('#catat')) $('#catat').onclick = coba(async () => { const r = await kirim('/api/prospek/buat', { jid }); st = await api('GET', '/api/state'); bagian(); dialogUbah(r.id); });
}

function dialogHapus(c, p) {
  const d = dialog(`<form><h2>Hapus chat ${e(p?.nama || namaWa(c) || nomor(c.nomor))}?</h2><p>Semua pesan dan data prospek nomor ${nomor(c.nomor)} dihapus dari website ini${p?.sales_id ? ', termasuk dari inbox ' + e(namaSales(p.sales_id)) : ''}. Tidak bisa dikembalikan.</p><p class="ket">Chat di WhatsApp tidak ikut terhapus. Kalau nomor ini chat lagi, AI menanyakan datanya dari awal.</p><div class="tombol"><button type="button" data-tutup>Batal</button><button class="utama">Hapus chat</button></div></form>`);
  $('form', d).onsubmit = coba(async ev => {
    ev.preventDefault(); await kirim('/api/chat/hapus', { jid: c.jid }); d.close();
    const n = lapisan.length; lapisan.length = 0; if (n) history.go(-n);
    jid = null; pesan = []; $('.chat')?.classList.remove('buka', 'lihat-data'); st = await api('GET', '/api/state'); bagian(); kabar('Chat dihapus');
  });
}

// ---------- pusat: akun ----------
function hAkun() { $('#isi-hal').innerHTML = `<main><div class="kepala"><div><h1>Akun sales</h1><p class="redup">Setiap sales masuk dengan akunnya sendiri dan hanya melihat prospek yang dikirim kepadanya. Sales bisa mengganti kata sandinya sendiri lewat tombol Ganti kata sandi di bagian atas halamannya.</p></div></div><div class="papan" id="akun"></div></main>`; }
function isiAkun() {
  $('#akun').innerHTML = st.sales.map(s => { const d = st.prospek.filter(p => p.sales_id === s.id), b = d.filter(didiamkan).length; return `<div class="akun"><div><h2>${e(s.nama)}</h2><span class="ket">Nama akun: ${e(s.id)}</span>${s.sendiri === 0 ? '<div class="ket luar">Belum membuat kata sandi sendiri</div>' : ''}</div><span class="wil">${e(s.wilayah)}</span><span class="wil">${d.length} prospek${b ? `<br><b class="cap luar">${b} belum di-chat</b>` : d.length ? '<br><b class="cap oke">Semua sudah di-chat</b>' : ''}</span><div class="tombol"><button data-nama="${s.id}">Ganti nama</button><button data-sandi="${s.id}">Ganti kata sandi</button></div></div>`; }).join('');
  $('#akun').querySelectorAll('[data-sandi]').forEach(b => b.onclick = () => {
    const s = b.dataset.sandi, d = dialog(`<form><h2>Ganti kata sandi ${e(namaSales(s))}</h2><label>Kata sandi baru, minimal 12 karakter<input name="baru" id="s-baru" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" minlength="12" maxlength="200"></label><p class="ket">Isi sesuai kemauan sales, atau kosongkan supaya dibuatkan acak. Kata sandi lama langsung tidak berlaku, dan sales ini harus masuk ulang.</p><p class="salah" role="alert"></p><div class="tombol"><button type="button" data-tutup>Batal</button><button class="utama">Simpan</button></div></form>`);
    $('form', d).onsubmit = coba(async ev => {
      ev.preventDefault(); const t = $('.utama', d); t.disabled = true; let r;
      try { r = await kirim('/api/sales/sandi', { id: s, baru: $('#s-baru', d).value }); } catch (x) { if (!saya) { d.close(); throw x; } $('.salah', d).textContent = x.message; t.disabled = false; return; }
      d.close(); dialog(`<form method="dialog"><h2>Kata sandi ${e(namaSales(s))}</h2><p>Kirim ke sales yang bersangkutan. Kata sandi ini hanya ditampilkan sekali.</p><code>${e(r.sandi)}</code><div class="tombol"><button class="utama">Selesai</button></div></form>`);
    });
  });
  $('#akun').querySelectorAll('[data-nama]').forEach(b => b.onclick = () => { const s = b.dataset.nama, d = dialog(`<form><h2>Ganti nama</h2><label>Nama<input name="nama" id="g-nama" required maxlength="60" value="${e(namaSales(s))}"></label><div class="tombol"><button type="button" data-tutup>Batal</button><button class="utama">Simpan</button></div></form>`); $('form', d).onsubmit = coba(async ev => { ev.preventDefault(); await kirim('/api/sales/nama', { id: s, nama: ev.target.nama.value }); d.close(); segarkan(); }); });
}

// ---------- pusat: pengaturan ----------
function hAtur() {
  const s = st.setelan;
  $('#isi-hal').innerHTML = `<main><div class="kepala"><h1>Pengaturan</h1></div><div class="kolom"><div class="tumpuk"><section class="kotak"><h2>Nomor WhatsApp</h2><div id="wa"></div></section><section class="kotak"><h2>Kata sandi pusat</h2>${st.sandi_awal ? '<p class="ket luar">Masih memakai kata sandi awal. Segera ganti.</p>' : ''}<button id="ganti">Ganti kata sandi</button></section><section class="kotak"><h2>Notifikasi</h2><div class="notif polos" data-selalu="1" hidden></div></section>${tombolPasang() && `<section class="kotak"><h2>Aplikasi</h2><p>Pasang Prospek DIPO di HP atau komputer supaya bisa dibuka dari ikonnya sendiri.</p>${tombolPasang()}</section>`}</div><section class="kotak"><h2>AI Agent</h2><form id="f-ai"><label class="sakelar" for="s-ai">AI membalas prospek baru<select id="s-ai" name="ai_nyala"><option value="1">Nyala</option><option value="0">Mati</option></select></label><div id="gemini"></div><label>Unit yang dijual<textarea id="s-unit" name="unit" rows="2"></textarea></label><label>Info yang boleh disampaikan AI<textarea id="s-info" name="info" rows="4"></textarea></label><label>Harga OTR Jabodetabek<span class="ket">Satu tipe per baris. Contoh: L300 - Cab Chassis: Rp243.000.000</span><textarea id="s-harga" name="harga" rows="8"></textarea></label><label>Pesan penutup setelah data lengkap<span class="ket">{sapaan}, {nama}, {unit}, dan {domisili} diisi otomatis.</span><textarea id="s-penutup" name="penutup" rows="5"></textarea></label><button class="utama">Simpan</button></form></section></div></main>`;
  siapkanPasang();
  for (const k of ['ai_nyala', 'unit', 'info', 'harga', 'penutup']) $(`[name=${k}]`).value = s[k] ?? '';
  $('#f-ai').onsubmit = coba(async ev => { ev.preventDefault(); await kirim('/api/setelan', Object.fromEntries(new FormData(ev.target))); kabar('Pengaturan disimpan'); });
  $('#ganti').onclick = () => dialogSandi();
}
function isiGemini() {
  const g = st.gemini || {}, el = $('#gemini'); if (!el) return;
  el.innerHTML = !g.ada ? '<p class="ket luar">API key Gemini belum diisi di server, jadi AI memakai pertanyaan baku.</p>'
    : `<p class="ket ${g.oke === false ? 'luar' : ''}">${g.oke ? `Gemini berjalan. Terakhir dipakai ${waktu(g.waktu)}.` : g.oke === false ? `Gemini gagal ${waktu(g.waktu)}, jadi AI memakai pertanyaan baku. ${e(g.salah)}` : 'Gemini belum dipakai sejak server menyala.'}</p><button type="button" id="g-tes">Tes Gemini</button>`;
  if ($('#g-tes')) $('#g-tes').onclick = coba(async () => { const b = $('#g-tes'); b.disabled = true; b.textContent = 'Mengetes Gemini'; try { st.gemini = await kirim('/api/gemini/tes'); } finally { isiGemini(); } kabar(st.gemini.oke ? 'Gemini berjalan' : 'Gemini belum berjalan'); });
}
function isiAtur() {
  if (!$('#g-tes')?.disabled) isiGemini();
  const w = st.wa, el = $('#wa'); el.className = '';
  el.innerHTML = w.status === 'simulasi' ? '<p>Mode simulasi. Chat yang tampil adalah contoh dan tidak ada pesan yang terkirim ke WhatsApp.</p>'
    : w.status === 'tersambung' ? `<p>Tersambung ke <b>${nomor(w.nomor)}</b>.</p><button id="w-putus">Putuskan nomor ini</button>`
    : w.status === 'scan' && w.qr ? `<img class="qr" src="${e(w.qr)}" alt="Kode QR untuk menyambungkan WhatsApp"><ol><li>Buka WhatsApp Business di HP.</li><li>Masuk ke Perangkat tertaut.</li><li>Pilih Tautkan perangkat, lalu scan kode ini.</li></ol>`
    : w.status === 'menyambung' ? '<p>Sedang menyambung ke WhatsApp.</p>'
    : `<p>${e(w.sebab || 'Belum ada nomor yang tersambung.')}</p><button class="utama" id="w-sambung">Sambungkan nomor</button>`;
  if ($('#w-sambung')) $('#w-sambung').onclick = coba(async () => { await kirim('/api/wa/sambung'); segarkan(); });
  if ($('#w-putus')) $('#w-putus').onclick = () => { const d = dialog(`<form><h2>Putuskan nomor ini?</h2><p>Chat baru tidak akan masuk dan AI berhenti membalas sampai nomor disambungkan lagi. Data prospek tetap tersimpan.</p><div class="tombol"><button type="button" data-tutup>Batal</button><button class="utama">Putuskan</button></div></form>`); $('form', d).onsubmit = coba(async ev => { ev.preventDefault(); await kirim('/api/wa/putus'); d.close(); segarkan(); }); };
}

// ---------- sales: inbox ----------
function hInbox() { $('#isi-hal').innerHTML = '<div class="inbox"><div class="surat" id="surat"></div><div class="isi" id="isi"></div></div>'; }
const tutupProspek = () => { terpilih = null; if ($('.inbox')) isiInbox(); };
function isiInbox() {
  const d = st.prospek, p = d.find(x => x.id === terpilih), baru = d.filter(x => !x.dibuka).length;
  $('.inbox').classList.toggle('buka', !!p);
  $('#surat').innerHTML = `<h1>Inbox${baru ? ` <span class="kecil redup">${baru} baru</span>` : ''}</h1>${st.sandi_sendiri === false ? '<div class="notif sandi"><p>Kata sandi kamu masih buatan pusat.</p><button type="button" id="buat-sandi">Buat sendiri</button></div>' : ''}<div class="notif" hidden></div>` + (d.map(x => `<button data-p="${x.id}" class="${x.dibuka ? '' : 'baru'}" aria-current="${x.id === terpilih}"><i></i><b>${e(x.nama || 'Tanpa nama')}</b><small class="ket">${waktu(x.dikirim)}</small><span>${e([x.unit, x.domisili].filter(Boolean).join(', '))}</span><span class="cap ${x.dihubungi ? 'oke' : 'luar'}">${x.dihubungi ? 'Sudah di-chat' : 'Belum di-chat'}</span></button>`).join('') || '<div class="kosong"><b>Inbox masih kosong</b>Prospek dari pusat akan muncul di sini.</div>');
  $('#surat').querySelectorAll('[data-p]').forEach(b => b.onclick = coba(async () => { terpilih = +b.dataset.p; if (hp() && !lapisan.length) bukaLapisan(tutupProspek); const x = d.find(y => y.id === terpilih); isiInbox(); scrollTo(0, 0); if (!x.dibuka) { await kirim('/api/inbox/buka', { id: x.id }); segarkan(); } }));
  const salam = p && `Halo ${p.sapaan && p.sapaan !== 'Bapak/Ibu' ? p.sapaan : 'Bapak/Ibu'} ${p.nama || ''}, saya dari Dealer Mitsubishi DIPO. Saya melanjutkan chat tadi soal ${p.unit || 'unit Mitsubishi'}.`;
  $('#isi').innerHTML = p ? `<div class="kartu"><button class="teks kembali">Kembali ke inbox</button><div><h2>${e(p.nama || 'Tanpa nama')}</h2><p class="redup">Dikirim pusat ${waktu(p.dikirim)}</p></div><dl>${[['Domisili', p.domisili], ['Unit', p.unit], ['Nomor WA', nomor(p.nomor)], ['Sumber', p.sumber], ['Catatan', p.catatan]].map(([k, v]) => `<div><dt>${k}</dt><dd>${k === 'Sumber' && v ? sumber(p) : isi(v, { Catatan: 'Tidak ada catatan', Sumber: 'Belum diketahui' }[k])}</dd></div>`).join('')}</dl><div class="aksi">${p.nomor ? `<a class="wa" id="hubungi" target="_blank" rel="noopener" href="https://wa.me/${wame(p.nomor)}?text=${encodeURIComponent(salam)}">Chat di WhatsApp</a>` : ''}<button id="tandai" aria-pressed="${!!p.dihubungi}">${p.dihubungi ? 'Sudah di-chat' : 'Tandai sudah di-chat'}</button></div><p class="ket">${p.dihubungi ? `Ditandai ${waktu(p.dihubungi)}. Tekan lagi kalau ternyata belum.` : 'Tekan setelah pesan ke prospek terkirim. Pusat melihat tanda ini.'}</p></div>` : d.length ? '<div class="kosong"><b>Pilih prospek</b>Datanya akan tampil di sini.</div>' : '';
  isiNotif(); if ($('#buat-sandi')) $('#buat-sandi').onclick = () => dialogSandi();
  if (p) $('.kembali').onclick = () => mundur(tutupProspek);
  if ($('#hubungi')) $('#hubungi').onclick = () => { kirim('/api/inbox/wa', { id: p.id }).catch(() => {}); };
  if ($('#tandai')) $('#tandai').onclick = coba(async () => { await kirim('/api/inbox/hubungi', { id: p.id, sudah: !p.dihubungi }); st = await api('GET', '/api/state'); isiInbox(); $('#tandai')?.focus(); });
}

setInterval(() => { if (saya?.peran === 'pusat' && /^(prospek|agen)$/.test(hal) && !$('dialog')) bagian(); }, 60000);
if (!window.DEMO) api('GET', '/api/saya').then(a => mulai(a), layarMasuk);

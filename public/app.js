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
  akun: ikon('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>'),
  atur: ikon('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>'),
  keluar: ikon('<path d="M14 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8M10 12h11M17 8l4 4-4 4"/>')
};

// ---------- masuk ----------
function layarMasuk() {
  app.innerHTML = `<div class="masuk"><header>${MEREK}<div><h1>Prospek DIPO</h1><p>Prospek dari iklan, dijawab AI, lalu dioper ke sales sesuai domisilinya.</p></div></header>
  <form id="f-masuk"><h2>Masuk</h2><label>Nama akun<input id="m-id" autocomplete="username" autocapitalize="none" required placeholder="pusat atau jakarta1"></label><label>Kata sandi<input id="m-sandi" type="password" autocomplete="current-password" required></label><p class="salah" id="m-salah" role="alert"></p><button class="utama">Masuk</button></form></div>`;
  $('#f-masuk').onsubmit = async ev => { ev.preventDefault(); const b = $('#f-masuk button'); b.disabled = true; try { saya = await kirim('/api/masuk', { id: $('#m-id').value, sandi: $('#m-sandi').value }); await mulai(); } catch (x) { $('#m-salah').textContent = x.message; b.disabled = false; } };
}
export async function mulai(akun) {
  if (akun) saya = akun;
  st = await api('GET', '/api/state'); jid = null; terpilih = null; pesan = []; saring = 'semua'; cari = ''; hal = 'prospek';
  putusLangsung?.();
  if (window.LANGSUNG) putusLangsung = window.LANGSUNG(segarkan);
  else { const s = new EventSource('/api/langsung'); s.onmessage = segarkan; putusLangsung = () => s.close(); }
  kerangka();
}
let tSegar;
function segarkan() { clearTimeout(tSegar); tSegar = setTimeout(coba(async () => { if (!saya) return; st = await api('GET', '/api/state'); if (saya.peran === 'pusat' && hal === 'chat' && jid) await ambilPesan(); bagian(); }), 80); }

// ---------- kerangka ----------
const HAL = { prospek: 'Prospek', chat: 'Chat', akun: 'Akun sales', atur: 'Pengaturan' };
function kerangka() {
  const pusat = saya.peran === 'pusat';
  app.innerHTML = `<div class="rangka ${pusat ? 'pusat' : 'sales'}"><header class="atas">${MEREK}${pusat ? `<nav aria-label="Menu">${Object.entries(HAL).map(([k, v]) => `<button data-hal="${k}">${IKON[k]}<b>${v}</b><span></span></button>`).join('')}</nav>` : ''}<div class="akhir"><span id="siapa"></span><button id="keluar" aria-label="Keluar">${IKON.keluar}<b>Keluar</b></button></div></header><div id="isi-hal"></div></div>`;
  app.querySelectorAll('[data-hal]').forEach(b => b.onclick = () => { hal = b.dataset.hal; halaman(); });
  $('#keluar').onclick = coba(async () => { putusLangsung?.(); await kirim('/api/keluar'); saya = null; layarMasuk(); });
  if (window.DEMO) $('#keluar').remove();
  halaman();
}
function halaman() { ({ prospek: hProspek, chat: hChat, akun: hAkun, atur: hAtur })[saya.peran === 'pusat' ? hal : 'x']?.() ?? (saya.peran === 'sales' && hInbox()); bagian(); }
function bagian() {
  $('#siapa').innerHTML = saya.peran === 'pusat' ? `<i class="titik ${/tersambung|simulasi/.test(st.wa.status) ? 'on' : ''}"></i>${{ tersambung: 'WhatsApp tersambung', simulasi: 'Mode simulasi', scan: 'Menunggu scan QR', menyambung: 'Menyambung', putus: 'WhatsApp belum tersambung' }[st.wa.status]}` : e(saya.nama);
  if (saya.peran === 'sales') return isiInbox();
  const n = { prospek: st.prospek.filter(p => p.status === 'pusat').length, chat: st.chat.filter(c => c.belum_dibaca).length };
  app.querySelectorAll('[data-hal]').forEach(b => { b.toggleAttribute('aria-current', false); if (b.dataset.hal === hal) b.setAttribute('aria-current', 'page'); const j = n[b.dataset.hal], s = $('span', b); s.className = j ? 'jumlah' : ''; s.textContent = j || ''; });
  ({ prospek: isiProspek, chat: isiChat, akun: isiAkun, atur: isiAtur })[hal]();
}

const sumber = p => p?.sumber ? `<span class="sumber${p.sumber === 'Meta' ? ' meta' : ''}">${e(p.sumber)}</span>` : '';

// ---------- pusat: prospek ----------
const SARING = { semua: ['Semua', () => true], pusat: ['Ditangani pusat', p => p.status === 'pusat'], dioper: ['Sudah dioper', p => p.status === 'dioper'], belum: ['Belum di-chat sales', p => didiamkan(p)], proses: ['Masih ditanya AI', p => p.status === 'proses'] };
function hProspek() {
  $('#isi-hal').innerHTML = `<main><div class="kepala"><div><h1>Prospek</h1><p class="redup" id="ringkas"></p></div><input id="cari" type="search" placeholder="Cari nama, domisili, unit" aria-label="Cari prospek"></div><div class="tab" id="tab"></div>
  <div class="papan"><div class="baris judul"><span>Nama</span><span>Domisili</span><span>Unit</span><span>Catatan</span><span>Dipegang oleh</span></div><div id="daftar"></div></div></main>`;
  $('#cari').value = cari; $('#cari').oninput = ev => { cari = ev.target.value; isiProspek(); };
}
const pilihan = p => `<select data-oper="${p.id}" id="oper-${p.id}" aria-label="Dipegang oleh"><option value=""${p.sales_id ? '' : ' selected'}>${p.status === 'proses' ? 'AI masih bertanya' : 'Pusat'}</option>${st.sales.map(s => `<option value="${s.id}"${p.sales_id === s.id ? ' selected' : ''}>${e(s.nama)}</option>`).join('')}</select>`;
const lama = t => { const m = Math.max(0, Math.floor((Date.now() - t) / 60000)); return m < 1 ? 'baru saja' : m < 60 ? m + ' menit' : m < 1440 ? Math.floor(m / 60) + ' jam' : Math.floor(m / 1440) + ' hari'; };
const didiamkan = p => p.sales_id && !p.dihubungi;
const jejak = p => !p.sales_id ? p.status === 'pusat' ? 'Pilih sales untuk mengoper manual' : '' : (p.dihubungi ? `<b class="cap oke">Sudah di-chat ${waktu(p.dihubungi)}</b>` : `<b class="cap luar">Belum di-chat, ${lama(p.dikirim)}</b>`) + `Dioper ${p.cara} ${waktu(p.dikirim)}. ${p.dihubungi ? '' : p.wa_dibuka ? `WhatsApp dibuka ${waktu(p.wa_dibuka)}` : p.dibuka ? `Prospek dibuka ${waktu(p.dibuka)}` : 'Prospek belum dibuka'}`;
function isiProspek() {
  if (document.activeElement?.dataset?.oper) return; // jangan ganggu pilihan yang sedang dibuka
  const nMeta = st.prospek.filter(p => p.sumber === 'Meta').length, nGoogle = st.prospek.filter(p => p.sumber === 'Google').length;
  $('#ringkas').textContent = st.prospek.length ? `${nMeta} dari Meta, ${nGoogle} dari Google` : '';
  $('#tab').innerHTML = Object.entries(SARING).map(([k, [n, f]]) => `<button data-s="${k}" aria-pressed="${saring === k}">${n}<span>${st.prospek.filter(f).length}</span></button>`).join('');
  $('#tab').querySelectorAll('button').forEach(b => b.onclick = () => { saring = b.dataset.s; isiProspek(); });
  const q = cari.trim().toLowerCase(), d = st.prospek.filter(SARING[saring][1]).filter(p => !q || [p.nama, p.nama_wa, p.domisili, p.unit, p.nomor, p.catatan].join(' ').toLowerCase().includes(q));
  $('#daftar').innerHTML = d.map(p => `<div class="baris"><div><div class="nama"><b>${isi(p.nama || namaWa(p), 'Nama belum ada')}</b>${sumber(p)}</div><span class="ket">${nomor(p.nomor) || 'Nomor belum terlihat'}${!p.nama && namaWa(p) ? ', nama WhatsApp' : ''}</span><div class="aksi-baris"><button data-chat="${e(p.jid)}">Lihat chat</button><button data-ubah="${p.id}">Ubah data</button></div></div>
  <div><b>${isi(p.domisili, 'Domisili belum ada')}</b>${p.wilayah ? `<span class="ket ${p.wilayah.tercakup ? '' : 'luar'}">${e([p.wilayah.daerah !== p.domisili && p.wilayah.daerah, p.wilayah.ket].filter(Boolean).join(', ').replace(', Di luar', ', di luar'))}</span>` : ''}</div><div><b>${isi(p.unit, 'Unit belum ada')}</b></div><div class="catatan">${isi(p.catatan, 'Tidak ada catatan')}</div><div class="pegang ${p.status}">${pilihan(p)}<div class="ket">${jejak(p)}</div></div></div>`).join('') || `<div class="kosong"><b>${q ? 'Tidak ada yang cocok' : 'Belum ada prospek di sini'}</b>${q ? 'Coba kata lain.' : 'Prospek muncul otomatis begitu ada chat masuk dari iklan.'}</div>`;
  pasang($('#daftar'));
}
function pasang(el) {
  el.querySelectorAll('[data-oper]').forEach(s => s.onchange = coba(async () => { const id = +s.dataset.oper, lama = st.prospek.find(p => p.id === id).sales_id; s.blur(); await oper(id, s.value); kabar(s.value ? 'Dioper ke ' + namaSales(s.value) : 'Kembali dipegang pusat', 'Urungkan', coba(() => oper(id, lama || ''))); }));
  el.querySelectorAll('[data-chat]').forEach(b => b.onclick = () => { hal = 'chat'; halaman(); bukaChat(b.dataset.chat); });
  el.querySelectorAll('[data-ubah]').forEach(b => b.onclick = () => dialogUbah(+b.dataset.ubah));
}
async function oper(id, sales) { await (sales ? kirim('/api/prospek/oper', { id, sales }) : kirim('/api/prospek/tarik', { id })); st = await api('GET', '/api/state'); bagian(); }
function dialog(html) { const d = document.createElement('dialog'); d.innerHTML = html; document.body.append(d); d.onclose = () => d.remove(); d.querySelectorAll('[data-tutup]').forEach(b => b.onclick = () => d.close()); d.showModal(); return d; }
function dialogUbah(id) {
  const p = st.prospek.find(x => x.id === id), k = { nama: 'Nama', domisili: 'Domisili', unit: 'Unit', nomor: 'Nomor WhatsApp' };
  const d = dialog(`<form><h2>Ubah data prospek</h2>${Object.entries(k).map(([x, n]) => `<label>${n}<input name="${x}" id="u-${x}" value="${e(p[x])}"${x === 'nomor' ? ' inputmode="tel"' : ''}></label>`).join('')}<label>Catatan<textarea name="catatan" id="u-catatan" rows="3">${e(p.catatan)}</textarea></label><div class="tombol"><button type="button" data-tutup>Batal</button><button class="utama">Simpan</button></div></form>`);
  $('form', d).onsubmit = coba(async ev => { ev.preventDefault(); const r = await kirim('/api/prospek/ubah', { id, ...Object.fromEntries(new FormData(ev.target)) }); d.close(); kabar(r?.sales ? 'Data lengkap, dioper ke ' + r.sales : 'Data disimpan'); st = await api('GET', '/api/state'); bagian(); });
}

// ---------- pusat: chat ----------
const inisial = n => String(n || '').trim().split(/\s+/).slice(0, 2).map(k => [...k][0] || '').join('').toUpperCase();
const ORANG = ikon('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>');
function hChat() {
  $('#isi-hal').innerHTML = `<div class="chat"><div class="kontak" id="kontak"></div><div class="utas"><header id="u-kepala"></header><div class="gelembung" id="gelembung"></div><form class="tulis" id="tulis"><textarea id="t-pesan" rows="1" placeholder="Tulis balasan" aria-label="Tulis balasan"></textarea><button class="utama">Kirim</button></form><p class="tulis ket" id="t-selesai" hidden>Chat sudah selesai. Terbuka lagi kalau prospek mengirim pesan baru.</p></div><aside class="data" id="data"></aside></div>`;
  $('#tulis').onsubmit = coba(async ev => { ev.preventDefault(); const t = $('#t-pesan'), teks = t.value.trim(); if (!teks || !jid) return; t.value = ''; try { await kirim('/api/chat/kirim', { jid, teks }); } catch (x) { t.value = teks; throw x; } await ambilPesan(); st = await api('GET', '/api/state'); bagian(); });
  $('#t-pesan').onkeydown = ev => { if (ev.key === 'Enter' && !ev.shiftKey && matchMedia('(min-width:721px)').matches) { ev.preventDefault(); $('#tulis').requestSubmit(); } };
  if (!jid && st.chat[0] && matchMedia('(min-width:721px)').matches) bukaChat(st.chat[0].jid);
  else if (jid) bukaChat(jid);
}
const ambilPesan = async () => { const j = jid, p = await api('GET', '/api/pesan?jid=' + encodeURIComponent(j)); if (j === jid) pesan = p; };
const bukaChat = coba(async j => { jid = j; $('.chat').classList.add('buka'); await ambilPesan(); if (st.chat.find(c => c.jid === j)?.belum_dibaca) { await kirim('/api/chat/baca', { jid }); st = await api('GET', '/api/state'); } bagian(); $('#gelembung').scrollTop = 1e9; });
function isiChat() {
  $('#kontak').innerHTML = st.chat.map(c => { const p = st.prospek.find(x => x.jid === c.jid); const n = p?.nama || namaWa(c); return `<button data-j="${e(c.jid)}" class="${c.belum_dibaca ? 'baru' : ''}" aria-current="${c.jid === jid}"><i class="bulat" aria-hidden="true">${n ? e(inisial(n)) : ORANG}</i><b>${e(n || nomor(c.nomor) || 'Tanpa nama')}</b><span class="ket jam">${waktu(c.terakhir)}</span><span class="ket cuplik">${e(c.cuplikan)}</span>${c.belum_dibaca ? `<span class="jumlah">${c.belum_dibaca}</span>` : '<span></span>'}<span class="cap-chat">${sumber(p)}${c.selesai ? 'Selesai' : ''}</span></button>`; }).join('') || '<div class="kosong"><b>Belum ada chat</b>Sambungkan nomor di Pengaturan.</div>';
  $('#kontak').querySelectorAll('button').forEach(b => b.onclick = () => bukaChat(b.dataset.j));
  const c = st.chat.find(x => x.jid === jid), p = st.prospek.find(x => x.jid === jid);
  $('#tulis').hidden = !c || !!c.selesai; $('#t-selesai').hidden = !c?.selesai;
  if (!c) { $('#u-kepala').innerHTML = ''; $('#gelembung').innerHTML = '<div class="kosong"><b>Pilih chat</b></div>'; $('#data').innerHTML = ''; return; }
  $('#u-kepala').innerHTML = `<button class="teks kembali">Kembali</button><div><h2>${e(p?.nama || namaWa(c) || nomor(c.nomor) || 'Tanpa nama')}</h2><span class="ket">${nomor(c.nomor)}</span></div><button class="buka-data">Data</button><button id="ai-chat"${c.selesai ? ' hidden' : ''}>${c.ai ? 'Ambil alih dari AI' : 'Serahkan ke AI'}</button>`;
  $('.kembali').onclick = () => { $('.chat').classList.remove('buka'); jid = null; isiChat(); };
  $('.buka-data').onclick = () => $('.chat').classList.add('lihat-data');
  $('#ai-chat').onclick = coba(async () => { await kirim('/api/chat/ai', { jid, nyala: !c.ai }); kabar(c.ai ? 'AI berhenti di chat ini sampai 24 jam setelah balasan terakhir pusat' : 'AI kembali membalas chat ini'); segarkan(); });
  const g = $('#gelembung'), bawah = g.scrollHeight - g.scrollTop - g.clientHeight < 80;
  g.innerHTML = pesan.map(m => `<article class="${m.dari === 'prospek' ? '' : 'kita'}">${m.media ? /^image\//.test(m.mime) ? `<img src="/api/media/${e(m.media)}" alt="Foto dari chat">` : `<a href="/api/media/${e(m.media)}" target="_blank" rel="noopener">Buka berkas</a> ` : ''}${e(m.teks)}<small>${m.dari === 'ai' ? 'AI, ' : m.dari === 'pusat' ? 'Pusat, ' : ''}${waktu(m.waktu)}</small></article>`).join('');
  if (bawah) g.scrollTop = 1e9;
  if ($('#data').contains(document.activeElement) && document.activeElement.dataset.oper) return;
  $('#data').innerHTML = `<div class="sakelar"><h2>Data prospek</h2><button class="teks tutup-data">Tutup</button></div>` + (p ? `<dl class="isian"><dt>Nama</dt><dd>${isi(p.nama)}</dd><dt>Domisili</dt><dd>${isi(p.domisili)}${p.wilayah ? `<div class="ket ${p.wilayah.tercakup ? '' : 'luar'}">${e(p.wilayah.ket)}</div>` : ''}</dd><dt>Unit yang diinginkan</dt><dd>${isi(p.unit)}</dd><dt>Nomor WhatsApp</dt><dd>${isi(nomor(p.nomor))}</dd><dt>Sumber</dt><dd>${sumber(p) || isi('', 'Belum diketahui')}</dd><dt>Catatan</dt><dd>${isi(p.catatan, 'Tidak ada catatan')}</dd></dl><div class="pegang ${p.status}"><label>Dipegang oleh${pilihan(p)}</label><div class="ket">${jejak(p)}</div></div><button data-ubah="${p.id}">Ubah data</button>` : `<p class="redup">Chat ini belum dicatat sebagai prospek.</p><button id="catat">Catat sebagai prospek</button>`);
  pasang($('#data')); $('.tutup-data').onclick = () => $('.chat').classList.remove('lihat-data');
  if ($('#catat')) $('#catat').onclick = coba(async () => { const r = await kirim('/api/prospek/buat', { jid }); st = await api('GET', '/api/state'); bagian(); dialogUbah(r.id); });
}

// ---------- pusat: akun ----------
function hAkun() { $('#isi-hal').innerHTML = `<main><div class="kepala"><div><h1>Akun sales</h1><p class="redup">Setiap sales masuk dengan akunnya sendiri dan hanya melihat prospek yang dikirim kepadanya.</p></div></div><div class="papan" id="akun"></div></main>`; }
function isiAkun() {
  $('#akun').innerHTML = st.sales.map(s => { const d = st.prospek.filter(p => p.sales_id === s.id), b = d.filter(didiamkan).length; return `<div class="akun"><div><h2>${e(s.nama)}</h2><span class="ket">Nama akun: ${e(s.id)}</span></div><span class="wil">${e(s.wilayah)}</span><span class="wil">${d.length} prospek${b ? `<br><b class="cap luar">${b} belum di-chat</b>` : d.length ? '<br><b class="cap oke">Semua sudah di-chat</b>' : ''}</span><div class="tombol"><button data-nama="${s.id}">Ganti nama</button><button data-sandi="${s.id}">Buat kata sandi baru</button></div></div>`; }).join('');
  $('#akun').querySelectorAll('[data-sandi]').forEach(b => b.onclick = () => { const s = b.dataset.sandi, d = dialog(`<form><h2>Buat kata sandi baru untuk ${e(namaSales(s))}?</h2><p>Kata sandi lama langsung tidak berlaku, dan sales ini harus masuk ulang.</p><div class="tombol"><button type="button" data-tutup>Batal</button><button class="utama">Buat kata sandi</button></div></form>`); $('form', d).onsubmit = coba(async ev => { ev.preventDefault(); const r = await kirim('/api/sales/sandi', { id: s }); d.close(); dialog(`<form method="dialog"><h2>Kata sandi ${e(namaSales(s))}</h2><p>Kirim ke sales yang bersangkutan. Kata sandi ini hanya ditampilkan sekali.</p><code>${e(r.sandi)}</code><div class="tombol"><button class="utama">Selesai</button></div></form>`); }); });
  $('#akun').querySelectorAll('[data-nama]').forEach(b => b.onclick = () => { const s = b.dataset.nama, d = dialog(`<form><h2>Ganti nama</h2><label>Nama<input name="nama" id="g-nama" required maxlength="60" value="${e(namaSales(s))}"></label><div class="tombol"><button type="button" data-tutup>Batal</button><button class="utama">Simpan</button></div></form>`); $('form', d).onsubmit = coba(async ev => { ev.preventDefault(); await kirim('/api/sales/nama', { id: s, nama: ev.target.nama.value }); d.close(); segarkan(); }); });
}

// ---------- pusat: pengaturan ----------
function hAtur() {
  const s = st.setelan;
  $('#isi-hal').innerHTML = `<main><div class="kepala"><h1>Pengaturan</h1></div><div class="kolom"><div class="tumpuk"><section class="kotak"><h2>Nomor WhatsApp</h2><div id="wa"></div></section><section class="kotak"><h2>Kata sandi pusat</h2><button id="ganti">Ganti kata sandi</button></section></div><section class="kotak"><h2>AI Agent</h2><form id="f-ai"><label class="sakelar" for="s-ai">AI membalas prospek baru<select id="s-ai" name="ai_nyala"><option value="1">Nyala</option><option value="0">Mati</option></select></label><p class="ket">${st.gemini ? 'Memakai Gemini.' : 'API key Gemini belum diisi di server, jadi AI memakai pertanyaan baku.'}</p><label>Unit yang dijual<textarea id="s-unit" name="unit" rows="2"></textarea></label><label>Info yang boleh disampaikan AI<textarea id="s-info" name="info" rows="4"></textarea></label><label>Harga OTR Jabodetabek<span class="ket">Satu tipe per baris. Contoh: L300 - Cab Chassis: Rp243.000.000</span><textarea id="s-harga" name="harga" rows="8"></textarea></label><label>Pesan penutup setelah data lengkap<span class="ket">{sapaan}, {nama}, {unit}, dan {domisili} diisi otomatis.</span><textarea id="s-penutup" name="penutup" rows="5"></textarea></label><button class="utama">Simpan</button></form></section></div></main>`;
  for (const k of ['ai_nyala', 'unit', 'info', 'harga', 'penutup']) $(`[name=${k}]`).value = s[k] ?? '';
  $('#f-ai').onsubmit = coba(async ev => { ev.preventDefault(); await kirim('/api/setelan', Object.fromEntries(new FormData(ev.target))); kabar('Pengaturan disimpan'); });
  $('#ganti').onclick = () => { const d = dialog(`<form><h2>Ganti kata sandi pusat</h2><label>Kata sandi lama<input type="password" name="lama" id="k-lama" autocomplete="current-password" required></label><label>Kata sandi baru, minimal 8 karakter<input type="password" name="baru" id="k-baru" autocomplete="new-password" minlength="8" required></label><div class="tombol"><button type="button" data-tutup>Batal</button><button class="utama">Ganti</button></div></form>`); $('form', d).onsubmit = coba(async ev => { ev.preventDefault(); await kirim('/api/sandi', Object.fromEntries(new FormData(ev.target))); d.close(); kabar('Kata sandi diganti'); }); };
}
function isiAtur() {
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
function isiInbox() {
  const d = st.prospek, p = d.find(x => x.id === terpilih), baru = d.filter(x => !x.dibuka).length;
  $('.inbox').classList.toggle('buka', !!p);
  $('#surat').innerHTML = `<h1>Inbox${baru ? ` <span class="kecil redup">${baru} baru</span>` : ''}</h1>` + (d.map(x => `<button data-p="${x.id}" class="${x.dibuka ? '' : 'baru'}" aria-current="${x.id === terpilih}"><i></i><b>${e(x.nama || 'Tanpa nama')}</b><small class="ket">${waktu(x.dikirim)}</small><span>${e([x.unit, x.domisili].filter(Boolean).join(', '))}</span><span class="cap ${x.dihubungi ? 'oke' : 'luar'}">${x.dihubungi ? 'Sudah di-chat' : 'Belum di-chat'}</span></button>`).join('') || '<div class="kosong"><b>Inbox masih kosong</b>Prospek dari pusat akan muncul di sini.</div>');
  $('#surat').querySelectorAll('[data-p]').forEach(b => b.onclick = coba(async () => { terpilih = +b.dataset.p; const x = d.find(y => y.id === terpilih); isiInbox(); scrollTo(0, 0); if (!x.dibuka) { await kirim('/api/inbox/buka', { id: x.id }); segarkan(); } }));
  const salam = p && `Halo ${p.sapaan && p.sapaan !== 'Bapak/Ibu' ? p.sapaan : 'Bapak/Ibu'} ${p.nama || ''}, saya dari Dealer Mitsubishi DIPO. Saya melanjutkan chat tadi soal ${p.unit || 'unit Mitsubishi'}.`;
  $('#isi').innerHTML = p ? `<div class="kartu"><button class="teks kembali">Kembali ke inbox</button><div><h2>${e(p.nama || 'Tanpa nama')}</h2><p class="redup">Dikirim pusat ${waktu(p.dikirim)}</p></div><dl>${[['Domisili', p.domisili], ['Unit', p.unit], ['Nomor WA', nomor(p.nomor)], ['Catatan', p.catatan]].map(([k, v]) => `<div><dt>${k}</dt><dd>${isi(v, k === 'Catatan' ? 'Tidak ada catatan' : 'Belum ada')}</dd></div>`).join('')}</dl><div class="aksi">${p.nomor ? `<a class="wa" id="hubungi" target="_blank" rel="noopener" href="https://wa.me/${wame(p.nomor)}?text=${encodeURIComponent(salam)}">Chat di WhatsApp</a>` : ''}<button id="tandai" aria-pressed="${!!p.dihubungi}">${p.dihubungi ? 'Sudah di-chat' : 'Tandai sudah di-chat'}</button></div><p class="ket">${p.dihubungi ? `Ditandai ${waktu(p.dihubungi)}. Tekan lagi kalau ternyata belum.` : 'Tekan setelah pesan ke prospek terkirim. Pusat melihat tanda ini.'}</p></div>` : d.length ? '<div class="kosong"><b>Pilih prospek</b>Datanya akan tampil di sini.</div>' : '';
  if (p) $('.kembali').onclick = () => { terpilih = null; isiInbox(); };
  if ($('#hubungi')) $('#hubungi').onclick = () => { kirim('/api/inbox/wa', { id: p.id }).catch(() => {}); };
  if ($('#tandai')) $('#tandai').onclick = coba(async () => { await kirim('/api/inbox/hubungi', { id: p.id, sudah: !p.dihubungi }); st = await api('GET', '/api/state'); isiInbox(); $('#tandai')?.focus(); });
}

setInterval(() => { if (saya?.peran === 'pusat' && hal === 'prospek' && !$('dialog')) isiProspek(); }, 60000);
if (!window.DEMO) api('GET', '/api/saya').then(a => mulai(a), layarMasuk);

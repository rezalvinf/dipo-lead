# Prospek DIPO

Website untuk menerima prospek iklan lewat satu nomor WhatsApp Business. AI menanyakan unit, domisili, dan nama. Setelah lengkap, prospek dioper otomatis ke sales sesuai domisilinya.

## Yang dibutuhkan

- VPS Ubuntu yang menyala terus. Vercel dan hosting sejenis tidak bisa dipakai, karena sambungan WhatsApp harus hidup terus.
- Node.js 22.16 atau lebih baru.
- Nomor WhatsApp Business khusus. Jangan memakai nomor utama.
- API key Gemini dari Google AI Studio. Tanpa kunci ini AI tetap bertanya, tetapi memakai kalimat baku.

## Coba di komputer sendiri

```
npm install
npm run coba
```

Buka http://localhost:3000. Mode ini tidak menyambung ke WhatsApp.

## Pasang di VPS

1. Salin folder ini ke `/opt/dipo-lead`, lalu jalankan `npm install --omit=dev`.
2. Salin `.env.example` menjadi `.env`, isi `PUSAT_PASSWORD` dan `GEMINI_API_KEY`.
3. Jalankan `npm start` sekali. Kata sandi awal 5 akun sales tampil di terminal **satu kali saja**, jadi simpan. Kalau terlewat, ganti kata sandinya dari menu Akun sales. Sales yang memakai kata sandi acak diminta membuat kata sandinya sendiri saat masuk.
4. Hentikan dengan Ctrl+C, lalu pasang sebagai layanan supaya hidup terus. Buat `/etc/systemd/system/dipo-lead.service`:

```
[Unit]
Description=Prospek DIPO
After=network-online.target

[Service]
WorkingDirectory=/opt/dipo-lead
ExecStart=/usr/bin/npm start
Restart=always
User=dipo

[Install]
WantedBy=multi-user.target
```

```
sudo useradd -r -s /usr/sbin/nologin dipo
sudo chown -R dipo /opt/dipo-lead
sudo systemctl enable --now dipo-lead
```

5. Arahkan domain ke VPS dan pasang https memakai Caddy. Isi `/etc/caddy/Caddyfile`:

```
prospek.domainanda.com {
  reverse_proxy localhost:3000
}
```

6. Setelah https aktif, ubah `HTTPS=1` di `.env`, lalu jalankan `sudo systemctl restart dipo-lead`.
7. Tutup port 3000 dari luar: `sudo ufw allow OpenSSH && sudo ufw allow 80,443/tcp && sudo ufw enable`.
8. Masuk sebagai `pusat`, buka Pengaturan, tekan Sambungkan nomor, lalu scan QR dari WhatsApp Business.

## Aturan pengoperan

- Jabodetabek dibagi ke Jakarta 1 dan Jakarta 2, ke yang jumlah kirimannya lebih sedikit.
- Surabaya, Medan, dan Pekanbaru mencakup kota atau kabupaten yang ibu kotanya paling jauh 80 km garis lurus. Batas ini ada di `RADIUS_KM`, file `public/area.js`.
- Daerah di luar cakupan, tidak dikenali, atau namanya ada di beberapa tempat tetap dipegang pusat.
- Pusat bisa mengoper, memindahkan, atau menarik prospek kapan saja. Prospek yang pernah diatur manual tidak dioper otomatis lagi.

## Memantau sales

Sales menekan "Tandai sudah di-chat" setelah menghubungi prospek. Pusat melihat tandanya di menu Prospek, lengkap dengan lama prospek dibiarkan, dan rekapnya di menu Akun sales. Tanda ini diisi sales sendiri, jadi bukan bukti bahwa pesan benar-benar terkirim.

## Aturan AI

- AI menjawab semua chat pribadi yang masuk setelah nomor disambungkan, termasuk dari nomor yang sudah punya riwayat chat. Grup tidak dijawab.
- AI berhenti di satu chat begitu pusat membalas, dari website maupun dari HP. AI aktif lagi kalau prospek chat setelah 24 jam tanpa balasan pusat.
- Setelah data lengkap, AI mengirim penutup dan chat ditandai selesai. Chat yang selesai tidak bisa dibalas dari website sampai prospek mengirim pesan baru.
- Kalau prospek chat lagi, AI menjawab tanpa meminta data ulang, dan pertanyaannya masuk ke catatan sales.

## Catatan

- Baileys adalah sambungan tidak resmi. WhatsApp bisa memblokir nomor yang memakainya. Jangan dipakai untuk pesan massal.
- Jalankan satu server saja untuk satu nomor.
- Semua data ada di folder `data/`. Cadangkan rutin dan jangan dibagikan, karena berisi chat, nomor prospek, dan kunci sambungan WhatsApp.
- Isi chat prospek dikirim ke Gemini untuk diproses.
- Uji otomatis: `npm test`.

Data wilayah: https://github.com/cahyadsn/wilayah (lisensi MIT).

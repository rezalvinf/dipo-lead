# Prospek DIPO

Repo ini PUBLIC. Jangan pernah commit `.env`, `data/`, API key, kata sandi, atau nomor dan chat asli.
Pemilik bukan programmer: jawab singkat dengan bahasa Indonesia sederhana.

## Aturan produk (jangan diubah tanpa diminta)
- Prospek iklan Meta CTWA dan Google Ads masuk ke satu nomor WA Business lewat Baileys. AI menanyakan unit, domisili, dan nama, satu per pesan. Nomor WA diambil otomatis. Pertanyaan prospek masuk ke catatan.
- Sumber prospek: "Meta" kalau pesannya membawa lampiran iklan Facebook atau Instagram, selain itu "Google".
- Balasan pertama AI diawali "Halo Bapak/Ibu, selamat pagi/siang/sore/malam, dengan saya Galuh dari Dealer Mitsubishi DIPO." sesuai jam WIB. Prospek selalu disapa Bapak/Ibu, bukan kak atau Anda.
- Pertanyaan harga dijawab dengan harga OTR Jabodetabek dari Pengaturan (sumber awal: situs resmi Mitsubishi). Diskon, stok, dan angsuran dijawab "kami perlu konfirmasi dulu ke tim sales kami". Setelah menjawab, AI tetap meminta data yang kurang.
- AI tidak menjanjikan diskon, stok, atau angsuran. Setelah data lengkap, AI mengirim penutup satu kali dan chat ditandai selesai: pusat tidak bisa membalas dari website sampai prospek chat lagi. Kalau prospek chat lagi, chat terbuka dan AI menjawab tanpa meminta data ulang.
- AI menjawab semua chat pribadi, termasuk nomor yang punya riwayat chat. AI diam sampai 24 jam setelah balasan terakhir pusat.
- Oper otomatis: Jabodetabek dibagi rata ke Jakarta 1 dan 2; Surabaya, Medan, Pekanbaru maksimal 80 km. Di luar itu, tidak dikenali, atau nama daerah ganda tetap di pusat.
- Domisili boleh desa sampai provinsi. Kalau kotanya belum jelas, AI menanyakannya satu kali. Kalau tetap cuma provinsi: Riau ke Pekanbaru, Sumatera Utara ke Medan, Jawa Timur ke Surabaya, DKI ke Jakarta.
- Pusat bisa menghapus chat beserta data prospeknya. Kalau nomor itu chat lagi, AI mulai dari awal.
- Pusat melihat semua prospek dan chat, membalas dari website, serta bisa mengoper manual atau menarik prospek. Yang pernah diatur manual tidak dioper otomatis lagi.
- Sales bisa mengganti kata sandinya sendiri. Pusat juga bisa mengetikkannya, atau mengosongkannya supaya dibuatkan acak.
- 5 akun sales hanya melihat prospek miliknya, dengan tombol "Chat di WhatsApp" dan "Tandai sudah di-chat". Pusat melihat mana yang belum di-chat dan sudah berapa lama.
- Notifikasi HP: pusat dikabari setiap chat masuk, sales dikabari setiap prospek baru di inbox-nya. Berlaku di semua perangkat yang menyalakannya.
- Tab Per agent: pusat melihat prospek tiap sales dan pusat, dengan saringan sumber, status, dan waktu.
- Tidak ada blast.

## Struktur
- `server/`: `index.js` (web dan API), `db.js` (SQLite), `ai.js` (Gemini), `wa.js` (Baileys), `sumber.js` (tanda iklan Meta), `notif.js` (notifikasi HP), `masuk.js` (pengaman login), `desa.json` (besar, jangan dibuka)
- `public/`: tampilan website, `area.js` (aturan wilayah), `daerah.json` (besar, jangan dibuka), `manifest.webmanifest` dan `ikon-*.png` (bisa dipasang sebagai aplikasi)
- `demo/`: versi demo; `test/`: uji otomatis
- `data/`: database, media, dan kunci WhatsApp; tidak masuk git

## Perintah
- `npm ci`: pasang paket (Node 22.16 ke atas)
- `npm test`: uji otomatis, wajib lulus sebelum commit
- `npm run coba`: mode simulasi tanpa WhatsApp, buka http://localhost:3000
- `npm start`: mode produksi

## Produksi (Railway)
- Variabel: `PUSAT_PASSWORD`, `GEMINI_API_KEY`, `HTTPS=1`, `DATA_DIR` (arahkan ke volume, misalnya `/data`). `PORT` diisi Railway.
- Wajib memakai volume; tanpa itu data dan sambungan WhatsApp hilang setiap deploy.
- Jalankan satu server (1 replica) saja untuk satu nomor.
- Kata sandi awal 5 akun sales tampil satu kali di log pertama.

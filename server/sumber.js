// Pesan dari iklan Facebook atau Instagram membawa lampiran iklan di contextInfo. Isi diambil setelah normalizeMessageContent.
export function dariIklanMeta(isi) {
  for (const x of Object.values(isi || {})) {
    const c = x?.contextInfo, a = c?.externalAdReply;
    if (a && (a.ctwaClid || a.sourceType === 'ad' || /^https?:\/\/([a-z0-9-]+\.)*(fb\.me|facebook\.com|instagram\.com)(\/|$)/i.test(a.sourceUrl || ''))) return true;
    if (/ctwa/i.test(c?.entryPointConversionSource || '') || /^fb_ads$/i.test(c?.conversionSource || '')) return true;
  }
  return false;
}

// Nama yang dipasang orangnya di WhatsApp diutamakan. Nama lain hanya cadangan, dan tidak dipakai kalau isinya cuma nomor.
export function namaKontak(c) {
  const profil = String(c?.notify || '').trim();
  if (profil) return { nama: profil, profil: true };
  const lain = [c?.name, c?.verifiedName, c?.username].map(x => String(x || '').trim()).find(x => /\p{L}/u.test(x));
  return lain ? { nama: lain, profil: false } : null;
}

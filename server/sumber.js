// Pesan dari iklan Facebook atau Instagram membawa lampiran iklan di contextInfo. Isi diambil setelah normalizeMessageContent.
export function dariIklanMeta(isi) {
  for (const x of Object.values(isi || {})) {
    const c = x?.contextInfo, a = c?.externalAdReply;
    if (a && (a.ctwaClid || a.sourceType === 'ad' || /^https?:\/\/([a-z0-9-]+\.)*(fb\.me|facebook\.com|instagram\.com)(\/|$)/i.test(a.sourceUrl || ''))) return true;
    if (/ctwa/i.test(c?.entryPointConversionSource || '') || /^fb_ads$/i.test(c?.conversionSource || '')) return true;
  }
  return false;
}

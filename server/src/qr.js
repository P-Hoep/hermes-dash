import QRCode from 'qrcode';

export function qrLink(data) {
  const link = String(data.url || data.link || '').trim();
  let parsed;
  try { parsed = new URL(link); } catch { /* validation below */ }
  if (!parsed || !/^https?:\/\/\S+$/i.test(link) || parsed.username || parsed.password) {
    throw new Error('QR code needs a complete HTTP or HTTPS link without embedded credentials, e.g. {"url":"https://example.org/"}');
  }
  if (Buffer.byteLength(link) > 2000) throw new Error('QR link is too long. Use a shorter link (2000 bytes maximum).');
  return link;
}

export async function qrData(data) {
  const url = qrLink(data);
  const svg = await QRCode.toString(url, { type: 'svg', margin: 4, errorCorrectionLevel: 'M' });
  return { url, qrImage: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64') };
}

/** Encode a complete HTTP(S) website address without sending it to a QR service. */
export async function urlToQrDataUrl(value) {
  const url = new URL(value)
  if (!['http:', 'https:'].includes(url.protocol)) throw new TypeError('A website URL must use HTTP or HTTPS.')
  const { default: QRCode } = await import('qrcode')
  return QRCode.toDataURL(url.href, { width: 256, margin: 4, errorCorrectionLevel: 'M' })
}

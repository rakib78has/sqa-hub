import QRCode from 'qrcode';

export async function generateQrSvg(url: string): Promise<string> {
  const clean = url.trim();
  if (!clean) {
    throw new Error('URL is required to generate QR code.');
  }
  return QRCode.toString(clean, {
    type: 'svg',
    margin: 1,
    width: 180,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff'
    }
  });
}

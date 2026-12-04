export type DummyFileKind =
  | 'png-1kb'
  | 'pdf-1kb'
  | 'csv-1kb'
  | 'txt-1mb'
  | 'bin-5mb'
  | 'fake-jpg-exe';

export interface DummyFileSpec {
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
}

// Valid 1x1 transparent PNG bytes
const VALID_1X1_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00,
  0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
  0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82
]);

function encodeText(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function padBytes(prefix: Uint8Array, targetSize: number, fillByte = 0x20): Uint8Array {
  if (prefix.length >= targetSize) return prefix;
  const out = new Uint8Array(targetSize);
  out.set(prefix, 0);
  out.fill(fillByte, prefix.length);
  return out;
}

export function buildDummyFileSpec(kind: DummyFileKind): DummyFileSpec {
  switch (kind) {
    case 'png-1kb':
      return {
        filename: 'sqa-dummy-1kb.png',
        mimeType: 'image/png',
        bytes: padBytes(VALID_1X1_PNG, 1024, 0x00)
      };

    case 'pdf-1kb': {
      const pdfHeader =
        '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n' +
        '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n' +
        '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >> endobj\n' +
        '%%EOF\n';
      return {
        filename: 'sqa-dummy-1kb.pdf',
        mimeType: 'application/pdf',
        bytes: padBytes(encodeText(pdfHeader), 1024)
      };
    }

    case 'csv-1kb': {
      const rows = [
        'id,name,email,phone',
        '1,Tanvir Ahmed,tanvir@example.com,01711223344',
        '2,Nusrat Jahan,nusrat@example.com,01811223344',
        '3,Boundary Test,' + 'a'.repeat(50) + '@example.com,01911223344'
      ].join('\n');
      return {
        filename: 'sqa-dummy-users.csv',
        mimeType: 'text/csv',
        bytes: padBytes(encodeText(rows + '\n'), 1024)
      };
    }

    case 'txt-1mb':
      return {
        filename: 'sqa-boundary-1mb.txt',
        mimeType: 'text/plain',
        bytes: padBytes(encodeText('SQA Hub 1MB boundary payload\n'), 1024 * 1024, 0x41)
      };

    case 'bin-5mb':
      return {
        filename: 'sqa-large-5mb.bin',
        mimeType: 'application/octet-stream',
        bytes: padBytes(encodeText('SQA Hub 5MB upload limit test\n'), 5 * 1024 * 1024, 0x42)
      };

    case 'fake-jpg-exe':
      return {
        filename: 'malformed-disguised.jpg',
        mimeType: 'image/jpeg',
        bytes: encodeText('MZ_NOT_A_REAL_JPEG_HEADER_SQA_TEST_PAYLOAD')
      };
  }
}

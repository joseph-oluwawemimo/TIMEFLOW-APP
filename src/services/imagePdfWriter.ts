export interface PdfJpegPage { bytes: Uint8Array; width: number; height: number }

// Browser-native PDF export: embed the same high-resolution programme pages
// shown in the preview, preserving all fonts, logo details and names.
export function createImagePdf(pages: PdfJpegPage[]): Uint8Array {
  if (!pages.length) throw new Error('No programme pages were generated.');
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = []; const offsets: number[] = [0]; let length = 0;
  const add = (chunk: string | Uint8Array) => {
    const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
    chunks.push(bytes); length += bytes.length;
  };
  const object = (id: number, body: string | Uint8Array[]) => {
    offsets[id] = length; add(`${id} 0 obj\n`);
    if (typeof body === 'string') add(body); else body.forEach(add);
    add('\nendobj\n');
  };
  add('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  pages.forEach((page, index) => {
    if (!page.bytes.length || page.width <= 0 || page.height <= 0) throw new Error(`Programme page ${index + 1} is empty.`);
    const pageId = 3 + index * 3, imageId = pageId + 1, contentId = pageId + 2;
    object(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    object(imageId, [encoder.encode(`<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`), page.bytes, encoder.encode('\nendstream')]);
    const commands = 'q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n';
    object(contentId, `<< /Length ${encoder.encode(commands).length} >>\nstream\n${commands}endstream`);
  });
  const xref = length, count = 3 + pages.length * 3;
  add(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++) add(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  add(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const result = new Uint8Array(length); let cursor = 0;
  chunks.forEach(chunk => { result.set(chunk, cursor); cursor += chunk.length; });
  return result;
}

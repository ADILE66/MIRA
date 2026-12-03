import zlib from 'zlib';

/**
 * Pure zero-dependency DOCX text extractor (reads word/document.xml from ZIP Central Directory)
 */
export function extractTextFromDocxBuffer(buf: Buffer): string {
  try {
    let eocdOffset = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
      if (buf.readUInt32LE(i) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) return '';

    const cdOffset = buf.readUInt32LE(eocdOffset + 16);
    const totalEntries = buf.readUInt16LE(eocdOffset + 10);
    let ptr = cdOffset;

    for (let idx = 0; idx < totalEntries && ptr < eocdOffset; idx++) {
      if (buf.readUInt32LE(ptr) !== 0x02014b50) break;
      const compressionMethod = buf.readUInt16LE(ptr + 10);
      const compressedSize = buf.readUInt32LE(ptr + 20);
      const fileNameLen = buf.readUInt16LE(ptr + 28);
      const extraLen = buf.readUInt16LE(ptr + 30);
      const commentLen = buf.readUInt16LE(ptr + 32);
      const localHeaderOffset = buf.readUInt32LE(ptr + 42);
      const fileName = buf.subarray(ptr + 46, ptr + 46 + fileNameLen).toString('utf8');

      if (fileName === 'word/document.xml') {
        const lfhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
        const lfhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
        const compressedData = buf.subarray(dataStart, dataStart + compressedSize);
        const xmlBuf =
          compressionMethod === 8 ? zlib.inflateRawSync(compressedData) : compressedData;
        const xml = xmlBuf.toString('utf8');
        return xml
          .replace(/<\/w:p>/g, '\n')
          .replace(/<w:tab\/>/g, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/[ \t]+/g, ' ')
          .replace(/\n\s+/g, '\n')
          .trim();
      }
      ptr += 46 + fileNameLen + extraLen + commentLen;
    }
  } catch (e) {
    console.warn('[DOCX PARSER] Impossible de lire le XML:', e);
  }
  return '';
}

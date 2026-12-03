import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import zlib from 'zlib';
import { FAST_MODEL } from '@/lib/gemini-engine';

function getAiClient(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

/**
 * Pure zero-dependency DOCX text extractor (reads word/document.xml from ZIP Central Directory)
 */
function extractTextFromDocxBuffer(buf: Buffer): string {
  try {
    // Locate End of Central Directory (PK\x05\x06)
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

function extractFieldsWithRegex(text: string, fileName: string) {
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(\+?\d{1,3}[\s.-]?)?(\(?\d{2,3}\)?[\s.-]?){3,5}\d{2}/);
  const linkedinMatch = text.match(/https?:\/\/(www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+/i);

  const firstLine = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length >= 3 && l.length <= 60 && !l.includes('@'));

  const cleanFileName = fileName
    .replace(/\.(pdf|docx?|txt|md|png|jpe?g|webp)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/^cv\s+/i, '')
    .trim();

  return {
    candidateRealName: firstLine || cleanFileName || 'Candidat Importé',
    email: emailMatch ? emailMatch[0] : 'candidat.importe@domaine.ma',
    phone: phoneMatch ? phoneMatch[0].trim() : '',
    linkedinUrl: linkedinMatch ? linkedinMatch[0] : '',
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { base64Data, mimeType = 'application/pdf', fileName = 'cv.pdf' } = body;

    if (!base64Data) {
      return NextResponse.json({ error: 'Aucun fichier CV fourni.' }, { status: 400 });
    }

    const ai = getAiClient();
    const lowerName = fileName.toLowerCase();
    const isTextFile =
      mimeType.startsWith('text/') || lowerName.endsWith('.txt') || lowerName.endsWith('.md');
    const isDocx =
      mimeType.includes('wordprocessingml') || lowerName.endsWith('.docx');
    const isGeminiInlineSupported =
      mimeType === 'application/pdf' ||
      mimeType.startsWith('image/') ||
      lowerName.endsWith('.pdf');

    let plainTextContent = '';
    if (isTextFile) {
      plainTextContent = Buffer.from(base64Data, 'base64').toString('utf-8').trim();
    } else if (isDocx) {
      plainTextContent = extractTextFromDocxBuffer(Buffer.from(base64Data, 'base64'));
    }

    const extractionPrompt = `Analyse ce CV et extrais les informations structurées en JSON strict :
1. "candidateRealName" : Nom et prénom complets du candidat (ou déduis-le du nom de fichier "${fileName}" s'il est absent).
2. "email" : Adresse email (ou "" si absente).
3. "phone" : Numéro de téléphone (ou "" si absent).
4. "linkedinUrl" : URL complète du profil LinkedIn si présente (ou "" si absente).
5. "rawCvText" : Retranscription complète, fidèle et lisible de tout le contenu du CV (formations, diplômes, années d'expérience, entreprises, postes, compétences, langues, permis, ville/âge éventuels). Ne résume pas trop : conserve toutes les preuves et dates pour permettre la citation exacte et l'anonymisation ultérieure.`;

    if (ai && (isGeminiInlineSupported || plainTextContent.length > 10)) {
      const modelToUse = process.env.GEMINI_FAST_MODEL || FAST_MODEL || 'gemini-2.5-flash';
      const contents = isGeminiInlineSupported
        ? {
            parts: [
              {
                inlineData: {
                  mimeType: mimeType === 'application/octet-stream' || lowerName.endsWith('.pdf')
                    ? 'application/pdf'
                    : mimeType,
                  data: base64Data,
                },
              },
              { text: extractionPrompt },
            ],
          }
        : `${extractionPrompt}\n\nCONTENU DU CV (${fileName}) :\n${plainTextContent}`;

      try {
        const response = await ai.models.generateContent({
          model: modelToUse,
          contents,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                candidateRealName: { type: Type.STRING },
                email: { type: Type.STRING },
                phone: { type: Type.STRING },
                linkedinUrl: { type: Type.STRING },
                rawCvText: { type: Type.STRING },
              },
              required: ['candidateRealName', 'rawCvText'],
            },
          },
        });

        const parsed = JSON.parse(response.text || '{}');
        const fallbackMeta = extractFieldsWithRegex(parsed.rawCvText || plainTextContent, fileName);

        return NextResponse.json({
          success: true,
          parsed: {
            candidateRealName: parsed.candidateRealName || fallbackMeta.candidateRealName,
            email: parsed.email || fallbackMeta.email,
            phone: parsed.phone || fallbackMeta.phone,
            linkedinUrl: parsed.linkedinUrl || fallbackMeta.linkedinUrl,
            rawCvText: parsed.rawCvText || plainTextContent,
          },
        });
      } catch (aiErr) {
        console.warn('[CV PARSE FALLBACK] Repli sur extraction locale:', aiErr);
      }
    }

    // Fallback when Gemini is unavailable or text was already extracted
    if (plainTextContent.length > 0) {
      const meta = extractFieldsWithRegex(plainTextContent, fileName);
      return NextResponse.json({
        success: true,
        parsed: {
          ...meta,
          rawCvText: plainTextContent,
        },
      });
    }

    return NextResponse.json(
      {
        error:
          "Impossible d'extraire automatiquement ce fichier CV. Formats supportés : PDF, DOCX, TXT, MD ou image (PNG/JPG).",
      },
      { status: 422 }
    );
  } catch (error: unknown) {
    console.error('Error parsing CV file:', error);
    const msg = error instanceof Error ? error.message : "Erreur lors de l'analyse du fichier CV.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

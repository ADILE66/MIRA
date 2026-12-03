import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import { FAST_MODEL } from '@/lib/gemini-engine';
import { extractTextFromDocxBuffer } from '@/lib/file-parser';

function getAiClient(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractJobFallbackMeta(text: string, fileName: string) {
  const firstLine = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length >= 4 && l.length <= 80);

  const cleanFileName = fileName
    .replace(/\.(pdf|docx?|txt|md|png|jpe?g|webp)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/^(fiche[_\s]?de[_\s]?poste|fdp|job)\s+/i, '')
    .trim();

  const lower = text.toLowerCase();
  const contractType: 'CDI (Loi 65-99)' | 'CDD' | 'ANAPEC / Stage' = lower.includes('cdd')
    ? 'CDD'
    : lower.includes('stage') || lower.includes('anapec')
    ? 'ANAPEC / Stage'
    : 'CDI (Loi 65-99)';

  const locationMatch = text.match(/\b(Casablanca|Rabat|Tanger|Marrakech|Fès|Agadir|Kenitra|Tanger Med)\b/i);

  return {
    title: firstLine || cleanFileName || 'Poste Importé',
    department: 'Direction Métier',
    location: locationMatch ? `${locationMatch[0]} / Hybride` : 'Casablanca / Hybride',
    contractType,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { base64Data, mimeType = 'application/pdf', fileName = 'fiche-de-poste.pdf' } = body;

    if (!base64Data) {
      return NextResponse.json({ error: 'Aucun fichier fiche de poste fourni.' }, { status: 400 });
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

    const extractionPrompt = `Analyse cette fiche de poste et extrais les champs structurés en JSON strict :
1. "title" : Intitulé exact du poste (ou déduis-le du nom de fichier "${fileName}" s'il est absent).
2. "department" : Direction ou département concerné (ex: "Direction Commerciale", "DSI & Architecture", "Finance & Contrôle").
3. "location" : Lieu de travail / ville (ex: "Casablanca (CFC) / Hybride", "Tanger Med").
4. "contractType" : Choisis EXACTEMENT une valeur parmi : "CDI (Loi 65-99)", "CDD", "ANAPEC / Stage".
5. "rawDescription" : Retranscription complète, fidèle et structurée de toute la fiche de poste (missions, diplômes exigés, années d'expérience, langues, permis, conditions). Conserve même les éventuelles mentions sensibles d'origine afin que notre scanner anti-discrimination Loi 65-99 puisse les détecter et les auditer.`;

    if (ai && (isGeminiInlineSupported || plainTextContent.length > 10)) {
      const modelToUse = process.env.GEMINI_FAST_MODEL || FAST_MODEL || 'gemini-2.5-flash';
      const contents = isGeminiInlineSupported
        ? {
            parts: [
              {
                inlineData: {
                  mimeType:
                    mimeType === 'application/octet-stream' || lowerName.endsWith('.pdf')
                      ? 'application/pdf'
                      : mimeType,
                  data: base64Data,
                },
              },
              { text: extractionPrompt },
            ],
          }
        : `${extractionPrompt}\n\nCONTENU DE LA FICHE (${fileName}) :\n${plainTextContent}`;

      try {
        const response = await ai.models.generateContent({
          model: modelToUse,
          contents,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                department: { type: Type.STRING },
                location: { type: Type.STRING },
                contractType: { type: Type.STRING },
                rawDescription: { type: Type.STRING },
              },
              required: ['title', 'rawDescription'],
            },
          },
        });

        const parsed = JSON.parse(response.text || '{}');
        const fallbackMeta = extractJobFallbackMeta(parsed.rawDescription || plainTextContent, fileName);
        const validContract = ['CDI (Loi 65-99)', 'CDD', 'ANAPEC / Stage'].includes(parsed.contractType)
          ? parsed.contractType
          : fallbackMeta.contractType;

        return NextResponse.json({
          success: true,
          parsed: {
            title: parsed.title || fallbackMeta.title,
            department: parsed.department || fallbackMeta.department,
            location: parsed.location || fallbackMeta.location,
            contractType: validContract,
            rawDescription: parsed.rawDescription || plainTextContent,
          },
        });
      } catch (aiErr) {
        console.warn('[JOB PARSE FALLBACK] Repli sur extraction locale:', aiErr);
      }
    }

    if (plainTextContent.length > 0) {
      const meta = extractJobFallbackMeta(plainTextContent, fileName);
      return NextResponse.json({
        success: true,
        parsed: {
          ...meta,
          rawDescription: plainTextContent,
        },
      });
    }

    return NextResponse.json(
      {
        error:
          "Impossible d'extraire cette fiche de poste. Formats supportés : PDF, DOCX, TXT, MD ou image (PNG/JPG).",
      },
      { status: 422 }
    );
  } catch (error: unknown) {
    console.error('Error parsing job posting file:', error);
    const msg = error instanceof Error ? error.message : "Erreur lors de l'analyse de la fiche de poste.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

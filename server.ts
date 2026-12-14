import dotenv from 'dotenv';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { fetchAndExtractUrl } from './src/server/extractor.ts';
import {
  buildChromeExtensionFiles,
  buildChromeExtensionZipBuffer,
} from './src/server/extensionBuilder.ts';

interface CompareSourceInput {
  id: string;
  label: string;
  url?: string;
  domain?: string;
  content: string;
  structuredData?: string;
}

dotenv.config({ path: ['.env.local', '.env'] });

const PORT = Number.parseInt(process.env.PORT || '3000', 10);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable live comparisons.'
    );
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getAppOrigin(req: express.Request): string {
  const queryOrigin = typeof req.query?.apiOrigin === 'string' ? req.query.apiOrigin.trim() : '';
  if (queryOrigin && (queryOrigin.startsWith('http://') || queryOrigin.startsWith('https://'))) {
    return queryOrigin.replace(/\/+$/, '');
  }
  const forwardedHost = (req.headers['x-forwarded-host'] as string) || req.get('host');
  if (forwardedHost) {
    const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
    return `${proto}://${forwardedHost}`.replace(/\/+$/, '');
  }
  if (process.env.APP_URL && process.env.APP_URL.startsWith('http')) {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  return `http://localhost:${PORT}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '2mb' }));

  // Allow Chrome Extension side panels to reach the comparison API safely
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (origin.startsWith('chrome-extension://') || origin === getAppOrigin(req))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/extract-url', async (req, res) => {
    try {
      const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!url) {
        res.status(400).json({ error: 'Please provide a webpage URL to extract.' });
        return;
      }

      const extracted = await fetchAndExtractUrl(url);
      res.json(extracted);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to fetch and extract that URL.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/compare', async (req, res) => {
    try {
      const rawItems = Array.isArray(req.body?.items) ? (req.body.items as CompareSourceInput[]) : [];
      if (rawItems.length < 2 || rawItems.length > 4) {
        res.status(400).json({ error: 'Pin between 2 and 4 sources to run a comparison.' });
        return;
      }

      const items = rawItems.map((item, idx) => {
        const content = typeof item.content === 'string' ? item.content.trim().slice(0, 36_000) : '';
        if (!content || content.length < 20) {
          throw new Error(`Source "${item.label || idx + 1}" does not contain enough text to compare.`);
        }
        return {
          id: String(item.id || `src_${idx + 1}`).slice(0, 64),
          label: String(item.label || `Source ${idx + 1}`).slice(0, 120),
          domain: String(item.domain || 'pasted-text').slice(0, 120),
          url: String(item.url || '').slice(0, 500),
          content,
          structuredData:
            typeof item.structuredData === 'string' ? item.structuredData.slice(0, 6_000) : '',
        };
      });

      const ai = getGeminiClient();

      const promptPayload = items
        .map(
          (src) => `=== SOURCE ID: ${src.id} ===
Label: ${src.label}
Domain: ${src.domain}
URL: ${src.url || 'N/A'}
${src.structuredData ? `Structured JSON-LD:\n${src.structuredData}\n` : ''}Content:
${src.content}`
        )
        .join('\n\n');

      const systemInstruction = `You are CleanCompare, a precision comparison analyst built to eliminate marketing fluff and expose real differences across high-stakes pages (SaaS pricing, apartments/rentals, travel policies, cloud tools, or hardware specs).

Rules you MUST strictly follow:
1. Extract 8 to 14 concrete, decision-critical attributes that matter to someone choosing between these sources. Each source text may contain several pages of the same site, marked \"=== Page: URL ===\"; search ALL of them before deciding something is missing.
2. PREFER attributes that can be filled in for EVERY source. Choose attributes by what the pages actually contain, not by a generic checklist. Only include an attribute that one source lacks if it is genuinely decision-critical, and then at most 2 such rows in total.
3. When a source is a listing or search-results page (many hotels, rentals, products, plans), summarize it from the listings it shows: number of listings shown, lowest / highest / typical price (with currency and per-night or per-month basis), typical rating and review counts, distance or location, and which perks or terms (breakfast, free cancellation, Wi-Fi, deposits, taxes and fees) appear on listings. Quote the specific listing text as evidence. Do not answer \"Not specified\" when a price, rating or term appears anywhere in the text; use the closest evidence and say in the note what it applies to (for example \"first 10 listings shown\").
4. Normalize units and billing cadences across sources so rows are apples-to-apples (e.g., convert \"$144/yr\" to \"$12/mo\" and put \"Billed annually ($144/yr)\" in the note; align cancellation windows, per-seat fees, deposit terms, limits, and currencies).
5. Mark hasDifference=true ONLY when values genuinely differ across the sources; mark hasDifference=false when all sources offer essentially the same thing.
6. Every single cell MUST include a verbatim sourceQuote copied directly from that source's provided text (under 200 chars) proving the claim. Only if the source text truly never mentions the attribute, set normalizedValue to \"Not specified\", status to \"missing\", and sourceQuote to \"No explicit mention found in captured page text.\" Never fabricate specs or prices. EXCEPTION: if the page text lacks an attribute but the WEB RESEARCH NOTES provide it, use that value, start the sourceQuote with "Web research: " followed by a short snippet from the notes, and add note "From web research, not on the page". Page evidence always wins over research when they conflict.
7. Identify 2 to 5 concrete hiddenCatches (auto-renewal clauses, paywalls, non-refundable fees, taxes added at checkout, hidden add-ons, minimums) with exact sourceQuote evidence.
8. Use the research notes to understand what each page is really about and its likely message, and let that decide which attributes matter most.\n9. Ensure every row.cells array contains one entry for EVERY sourceId provided (${items.map((i) => i.id).join(', ')}).`;

      const compareSchema = {
        type: Type.OBJECT,
        properties: {
              comparisonTitle: { type: Type.STRING },
              category: { type: Type.STRING },
              verdictSummary: { type: Type.STRING },
              rows: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    attribute: { type: Type.STRING },
                    group: {
                      type: Type.STRING,
                      enum: [
                        'Pricing & Fees',
                        'Core Limits & Specs',
                        'Terms & Lock-In',
                        'Support & Extras',
                      ],
                    },
                    hasDifference: { type: Type.BOOLEAN },
                    importance: {
                      type: Type.STRING,
                      enum: ['high', 'medium', 'low'],
                    },
                    cells: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          sourceId: { type: Type.STRING },
                          normalizedValue: { type: Type.STRING },
                          rawValue: { type: Type.STRING },
                          status: {
                            type: Type.STRING,
                            enum: ['favorable', 'neutral', 'caveat', 'missing'],
                          },
                          sourceQuote: { type: Type.STRING },
                          note: { type: Type.STRING },
                        },
                        required: [
                          'sourceId',
                          'normalizedValue',
                          'rawValue',
                          'status',
                          'sourceQuote',
                        ],
                      },
                    },
                  },
                  required: ['attribute', 'group', 'hasDifference', 'importance', 'cells'],
                },
              },
              hiddenCatches: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sourceId: { type: Type.STRING },
                    severity: {
                      type: Type.STRING,
                      enum: ['critical', 'warning'],
                    },
                    title: { type: Type.STRING },
                    detail: { type: Type.STRING },
                    sourceQuote: { type: Type.STRING },
                  },
                  required: ['sourceId', 'severity', 'title', 'detail', 'sourceQuote'],
                },
              },
              bestFor: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sourceId: { type: Type.STRING },
                    persona: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                  required: ['sourceId', 'persona', 'reason'],
                },
              },
            },
            required: ['comparisonTitle', 'category', 'verdictSummary', 'rows', 'hiddenCatches', 'bestFor'],
      };

      // Understand what each page is about, then gather outside information on that topic.
      // Optional: if Search grounding is unavailable or rate limited, the comparison still runs on the pages alone.
      let researchNotes = '';
      try {
        const overview = items
          .map(
            (src) =>
              `SOURCE ${src.id}\nTitle: ${src.label}\nSite: ${src.domain}\nURL: ${src.url || 'N/A'}\nPage excerpt: ${src.content.slice(0, 1500)}`
          )
          .join('\n\n');
        const researchPrompt = `A visitor pinned these pages and wants to compare them before making a decision.\n\n${overview}\n\nFor EACH source: (1) in one line, say what it really is and what the visitor is probably trying to decide (the underlying topic, product, place or service, and the page's message, not just its wording); (2) use Google Search to find independent, current facts a careful buyer would want that a single page may not show, such as official pricing and policies, fees added later, typical ratings and reviews, common complaints, and how it differs from its direct competitors. Write short plain-text notes under each SOURCE id. Keep it factual, say "unverified" when you cannot confirm something, and never invent numbers.`;
        const researchModels = ['gemini-3.5-flash-lite', 'gemini-3.5-flash'];
        for (const model of researchModels) {
          try {
            const r = await ai.models.generateContent({
              model,
              contents: researchPrompt,
              config: { tools: [{ googleSearch: {} }] },
            });
            const text = (r.text || '').trim();
            if (text) {
              const chunks = (r as any).candidates?.[0]?.groundingMetadata?.groundingChunks || [];
              const links = chunks
                .map((c: any) => c.web?.uri)
                .filter(Boolean)
                .slice(0, 8)
                .join('\n');
              researchNotes = text.slice(0, 6000) + (links ? `\n\nWeb sources used:\n${links}` : '');
              break;
            }
          } catch (err) {
            console.warn(`Research step failed on ${model}:`, (err as Error).message);
          }
        }
      } catch (err) {
        console.warn('Research step skipped:', (err as Error).message);
      }

      const contents = `Compare the following ${items.length} captured pages and produce a normalized, source-verified comparison matrix:\n\n${promptPayload}${researchNotes ? `\n\n=== WEB RESEARCH NOTES (gathered outside the pages; use to fill gaps and add context) ===\n${researchNotes}` : ''}`;

      const isRetryableModelError = (err: unknown): boolean => {
        const errObj = err as { status?: number; statusCode?: number; message?: string };
        const code = errObj?.statusCode || errObj?.status;
        const msg = (errObj?.message || '').toLowerCase();
        return (
          code === 503 ||
          code === 429 ||
          code === 404 ||
          msg.includes('"code":503') ||
          msg.includes('unavailable') ||
          msg.includes('high demand') ||
          msg.includes('not_found')
        );
      };

      const attemptGenerate = async (model: string, useLowThinking: boolean) =>
        ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            responseMimeType: 'application/json',
            responseSchema: compareSchema,
          },
        });

      let response;
      const attempts: Array<{ model: string; useLowThinking: boolean; delayMs: number }> = [
        { model: 'gemini-3.5-flash-lite', useLowThinking: false, delayMs: 0 },
        { model: 'gemini-3.5-flash-lite', useLowThinking: false, delayMs: 3000 },
        { model: 'gemini-4-hydrogen', useLowThinking: true, delayMs: 6000 },
      ];

      let lastErr: unknown;
      for (const attempt of attempts) {
        if (attempt.delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
        }
        try {
          response = await attemptGenerate(attempt.model, attempt.useLowThinking);
          break;
        } catch (err) {
          lastErr = err;
          if (!isRetryableModelError(err)) {
            throw err;
          }
        }
      }

      if (!response) {
        throw lastErr || new Error('Gemini service is temporarily busy. Please try again in a moment.');
      }

      const rawJson = (response.text || '').trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawJson);

      let normalizedRows = (Array.isArray(parsed.rows) ? parsed.rows : []).map(
        (row: Record<string, unknown>, rIdx: number) => ({
          id: `row_${rIdx + 1}_${crypto.randomUUID().slice(0, 6)}`,
          attribute: String(row.attribute || 'Attribute'),
          group: String(row.group || 'Core Limits & Specs'),
          hasDifference: Boolean(row.hasDifference),
          importance: row.importance === 'high' || row.importance === 'low' ? row.importance : 'medium',
          cells: items.map((src) => {
            const cellsArr = Array.isArray(row.cells)
              ? (row.cells as Array<Record<string, unknown>>)
              : [];
            const match = cellsArr.find((c) => String(c.sourceId) === src.id);
            if (!match) {
              return {
                sourceId: src.id,
                normalizedValue: 'Not specified',
                rawValue: 'Not specified',
                status: 'missing',
                sourceQuote: 'No explicit mention found in captured page text.',
              };
            }
            return {
              sourceId: src.id,
              normalizedValue: String(match.normalizedValue || 'Not specified'),
              rawValue: String(match.rawValue || match.normalizedValue || 'Not specified'),
              status:
                match.status === 'favorable' ||
                match.status === 'caveat' ||
                match.status === 'missing'
                  ? match.status
                  : 'neutral',
              sourceQuote: String(match.sourceQuote || 'No quote provided.'),
              note: match.note ? String(match.note) : undefined,
            };
          }),
        })
      );

      // Prefer rows that have real data for every source; keep gap rows only to reach a useful size.
      {
        const missingCount = (row: { cells: Array<{ status: string }> }) =>
          row.cells.filter((c) => c.status === 'missing').length;
        const full = normalizedRows.filter((r: any) => missingCount(r) === 0);
        if (full.length >= 6) {
          normalizedRows = full;
        } else {
          normalizedRows = [...normalizedRows]
            .sort((a: any, b: any) => missingCount(a) - missingCount(b))
            .slice(0, Math.max(full.length, 8));
        }
      }

      const normalizedCatches = (Array.isArray(parsed.hiddenCatches) ? parsed.hiddenCatches : []).map(
        (c: Record<string, unknown>, idx: number) => ({
          id: `catch_${idx + 1}_${crypto.randomUUID().slice(0, 6)}`,
          sourceId: String(c.sourceId || items[0].id),
          severity: c.severity === 'critical' ? 'critical' : 'warning',
          title: String(c.title || 'Fine-print caveat'),
          detail: String(c.detail || ''),
          sourceQuote: String(c.sourceQuote || ''),
        })
      );

      const result = {
        id: `cmp_${crypto.randomUUID().slice(0, 8)}`,
        createdAt: new Date().toISOString(),
        comparisonTitle: String(parsed.comparisonTitle || 'Source-Verified Comparison'),
        category: String(parsed.category || 'General'),
        verdictSummary: String(parsed.verdictSummary || ''),
        sources: items.map((s) => ({
          id: s.id,
          label: s.label,
          domain: s.domain,
          url: s.url,
        })),
        rows: normalizedRows,
        hiddenCatches: normalizedCatches,
        bestFor: Array.isArray(parsed.bestFor) ? parsed.bestFor : [],
      };

      res.json(result);
    } catch (error) {
      console.error('Compare failed:', error);
      const errObj = error as Error & { statusCode?: number; status?: number };
      let status = errObj.statusCode || errObj.status || 500;
      let message = errObj.message || 'Failed to generate comparison.';
      if (
        status === 503 ||
        message.includes('"code":503') ||
        message.includes('UNAVAILABLE') ||
        message.includes('high demand')
      ) {
        status = 503;
        message =
          'Gemini is experiencing a temporary high-demand spike right now. Wait a few seconds and click Compare Sources again.';
      } else if (status === 403 || status === 400) {
        if (message.includes('API_KEY') || message.includes('PERMISSION_DENIED')) {
          message = 'Gemini API key check failed. Please verify GEMINI_API_KEY in Settings > Secrets.';
        }
      } else if (status === 429) {
        message = 'Gemini rate limit reached. Wait a few seconds and retry your comparison.';
      }
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  app.get('/api/extension-files', (req, res) => {
    const files = buildChromeExtensionFiles(getAppOrigin(req));
    res.json({ apiOrigin: getAppOrigin(req), files });
  });

  app.get('/api/extension.zip', async (req, res) => {
    try {
      const zipBuffer = await buildChromeExtensionZipBuffer(getAppOrigin(req));
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="cleancompare-extension.zip"');
      res.send(zipBuffer);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to build extension package.';
      res.status(500).json({ error: message });
    }
  });

  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CleanCompare server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();


import dotenv from 'dotenv';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { Type } from '@google/genai';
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

function httpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

function getApiKey(): string {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw httpError('OPENROUTER_API_KEY is not configured. Add it to .env.local or your secrets.', 503);
  }
  return apiKey;
}

// The schema below uses Gemini's "OBJECT"/"STRING" names; JSON Schema needs lowercase.
function toJsonSchema(node: any): any {
  if (Array.isArray(node)) return node.map(toJsonSchema);
  if (!node || typeof node !== 'object') return node;
  return Object.fromEntries(
    Object.entries(node).map(([k, v]) => [
      k,
      k === 'type' && typeof v === 'string' ? v.toLowerCase() : toJsonSchema(v),
    ])
  );
}

async function generateComparison(system: string, user: string, schema: unknown): Promise<any> {
  const apiKey = getApiKey();
  const jsonSchema = toJsonSchema(schema);
  let lastErr: unknown;

  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, attempt * 3000));
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(120_000),
        body: JSON.stringify({
          model: process.env.OPENROUTER_MODEL || 'openrouter/free',
          messages: [
            {
              role: 'system',
              content: `${system}\n\nReply with only JSON matching this schema:\n${JSON.stringify(jsonSchema)}`,
            },
            { role: 'user', content: user },
          ],
          response_format: {
            type: 'json_schema',
            json_schema: { name: 'comparison', strict: false, schema: jsonSchema },
          },
          provider: { require_parameters: true },
          max_tokens: 12000,
        }),
      });
      const data: any = await r.json();
      if (!r.ok || data.error) {
        throw httpError(data.error?.message || 'OpenRouter request failed.', r.ok ? 502 : r.status);
      }
      const text: string = data.choices?.[0]?.message?.content || '';
      const parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
      if (!Array.isArray(parsed.rows) || parsed.rows.length === 0) {
        throw httpError('The model returned an incomplete comparison. Please retry.', 502);
      }
      return parsed;
    } catch (err) {
      lastErr = err;
      const code = (err as { statusCode?: number }).statusCode;
      if (code === 401 || code === 402 || code === 403) break;
    }
  }
  throw lastErr;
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
            typeof item.structuredData === 'string' ? item.structuredData.slice(0, 3_000) : '',
        };
      });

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
1. Extract 8 to 14 concrete, decision-critical attributes that matter to someone choosing between these sources.
2. Normalize units and billing cadences across sources so rows are apples-to-apples (e.g., convert "$144/yr" to "$12/mo" and put "Billed annually ($144/yr)" in the note; align cancellation windows, per-seat fees, SSO gating, deposit terms, limits).
3. Mark hasDifference=true ONLY when values genuinely differ across the sources; mark hasDifference=false when all sources offer essentially the same thing.
4. Every single cell MUST include a verbatim sourceQuote copied directly from that source's provided text (under 200 chars) proving the claim. If the page does NOT mention that attribute at all, set normalizedValue to "Not specified", status to "missing", and sourceQuote to "No explicit mention found in captured page text." Never fabricate specs or prices.
5. Identify 2 to 5 concrete hiddenCatches (auto-renewal clauses, enterprise paywalls like SSO tax, non-refundable fees, hidden add-ons, seat minimums) with exact sourceQuote evidence.
6. Ensure every row.cells array contains one entry for EVERY sourceId provided (${items.map((i) => i.id).join(', ')}).`;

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

      const contents = `Compare the following ${items.length} captured pages and produce a normalized, source-verified comparison matrix:\n\n${promptPayload}`;

      const parsed = await generateComparison(systemInstruction, contents, compareSchema);

      const normalizedRows = (Array.isArray(parsed.rows) ? parsed.rows : []).map(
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
      const errObj = error as Error & { statusCode?: number };
      const status = errObj.statusCode || 500;
      let message = errObj.message || 'Failed to generate comparison.';
      if (status === 401) message = 'OpenRouter key check failed. Please verify OPENROUTER_API_KEY.';
      if (status === 429) message = 'Free model rate limit reached. Wait a minute and retry.';
      res.status(status).json({ error: message });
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

import dns from 'node:dns/promises';
import net from 'node:net';
import * as cheerio from 'cheerio';

export interface ExtractedPageData {
  url: string;
  domain: string;
  title: string;
  content: string;
  structuredData: string;
  tableCount: number;
  byteCount: number;
}

const MAX_HTML_BYTES = 1_500_000;
const MAX_CONTENT_CHARS = 14_000;
const MAX_JSONLD_CHARS = 3_000;
const FETCH_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 127) return true; // Loopback 127.0.0.0/8
  if (a === 169 && b === 254) return true; // Link-local / metadata 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a === 198 && b === 51 && parts[2] === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && parts[2] === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  if (net.isIPv4(normalized)) {
    return isPrivateOrReservedIpv4(normalized);
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice('::ffff:'.length);
      if (net.isIPv4(mapped)) {
        return isPrivateOrReservedIpv4(mapped);
      }
    }
    // fc00::/7 (unique local) and fe80::/10 (link-local) and ff00::/8 (multicast)
    if (
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe8') ||
      normalized.startsWith('fe9') ||
      normalized.startsWith('fea') ||
      normalized.startsWith('feb') ||
      normalized.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Please enter a valid http:// or https:// URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded credentials are not allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa')
  ) {
    throw new Error('Local or internal network addresses cannot be fetched.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Private or reserved IP addresses cannot be fetched.');
    }
    return parsed;
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await dns.lookup(host, { all: true });
  } catch {
    throw new Error(`Could not resolve domain "${host}". Check the URL or paste the page text instead.`);
  }

  if (!records || records.length === 0) {
    throw new Error(`No public DNS records found for "${host}".`);
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('Target domain resolves to a restricted network address.');
    }
  }

  return parsed;
}

async function readResponseWithLimit(response: Response, maxBytes: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) {
    const text = await response.text();
    return text.slice(0, maxBytes);
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      const remaining = maxBytes - totalBytes;
      if (value.byteLength > remaining) {
        chunks.push(value.subarray(0, remaining));
        totalBytes += remaining;
        await reader.cancel().catch(() => undefined);
        break;
      }
      chunks.push(value);
      totalBytes += value.byteLength;
    }
  }

  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

export function cleanHtmlToSemanticPayload(html: string, urlStr: string): ExtractedPageData {
  const parsedUrl = new URL(urlStr);
  const $ = cheerio.load(html);

  const rawTitle = $('title').first().text().replace(/\s+/g, ' ').trim();
  const metaDesc = $('meta[name="description"]').attr('content')?.replace(/\s+/g, ' ').trim() || '';

  const jsonLdItems: string[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).text().trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      jsonLdItems.push(JSON.stringify(parsed));
    } catch {
      // Skip malformed JSON-LD blocks
    }
  });
  const structuredData = jsonLdItems.join('\n').slice(0, MAX_JSONLD_CHARS);

  // Strip non-content elements aggressively to keep payload lean
  $(
    'script, style, noscript, svg, iframe, nav, footer, aside, [role="navigation"], [role="banner"], [aria-hidden="true"], .cookie-banner, #cookie-banner'
  ).remove();

  // Convert structured HTML tables into compact pipe-delimited rows
  const tableBlocks: string[] = [];
  $('table').each((idx, tableEl) => {
    const rows: string[] = [];
    $(tableEl)
      .find('tr')
      .each((_, tr) => {
        const cells: string[] = [];
        $(tr)
          .find('th, td')
          .each((_, cell) => {
            const txt = $(cell).text().replace(/\s+/g, ' ').trim();
            if (txt) cells.push(txt);
          });
        if (cells.length > 0) {
          rows.push(cells.join(' | '));
        }
      });
    if (rows.length > 0) {
      tableBlocks.push(`[Table ${idx + 1}]\n${rows.join('\n')}`);
    }
  });

  // Remove tables after extraction so we don't duplicate them in prose
  $('table').remove();

  const textLines: string[] = [];
  const seen = new Set<string>();

  if (metaDesc) {
    textLines.push(`Summary: ${metaDesc}`);
    seen.add(metaDesc);
  }

  $('h1, h2, h3, h4, p, li, dt, dd').each((_, el) => {
    const line = $(el).text().replace(/\s+/g, ' ').trim();
    if (line.length < 3 || line.length > 800) return;
    if (seen.has(line)) return;
    seen.add(line);
    textLines.push(line);
  });

  const combined = [...tableBlocks, ...textLines].join('\n').slice(0, MAX_CONTENT_CHARS);

  const fallbackBody =
    combined.length < 120
      ? $('body').text().replace(/\s+/g, ' ').trim().slice(0, MAX_CONTENT_CHARS)
      : combined;

  return {
    url: parsedUrl.toString(),
    domain: parsedUrl.hostname.replace(/^www\./, ''),
    title: rawTitle || parsedUrl.hostname.replace(/^www\./, ''),
    content: fallbackBody,
    structuredData,
    tableCount: tableBlocks.length,
    byteCount: Buffer.byteLength(fallbackBody, 'utf8'),
  };
}

export async function fetchAndExtractUrl(rawUrl: string): Promise<ExtractedPageData> {
  let currentUrl = (await assertSafePublicUrl(rawUrl)).toString();

  for (let attempt = 0; attempt <= MAX_REDIRECTS; attempt++) {
    const response = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; CleanCompareBot/1.0; +https://cleancompare.local)',
        Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.1',
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error('Target URL returned an incomplete redirect.');
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = (await assertSafePublicUrl(nextUrl)).toString();
      continue;
    }

    if (!response.ok) {
      throw new Error(
        `Site returned HTTP ${response.status}. Some sites block automated fetches — use "Paste Page Text" or the Chrome Extension directly on that tab.`
      );
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (
      contentType &&
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml+xml') &&
      !contentType.includes('text/plain')
    ) {
      throw new Error(`Unsupported content type "${contentType}". Expected an HTML webpage.`);
    }

    const bodyText = await readResponseWithLimit(response, MAX_HTML_BYTES);
    if (contentType.includes('text/plain')) {
      const parsed = new URL(currentUrl);
      const trimmed = bodyText.trim().slice(0, MAX_CONTENT_CHARS);
      return {
        url: currentUrl,
        domain: parsed.hostname.replace(/^www\./, ''),
        title: parsed.hostname.replace(/^www\./, ''),
        content: trimmed,
        structuredData: '',
        tableCount: 0,
        byteCount: Buffer.byteLength(trimmed, 'utf8'),
      };
    }

    return cleanHtmlToSemanticPayload(bodyText, currentUrl);
  }

  throw new Error('Too many redirects while fetching that URL.');
}

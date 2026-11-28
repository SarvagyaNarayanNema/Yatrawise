import { Router } from 'express';

const ALLOWED_IMAGE_HOSTS = new Set(['upload.wikimedia.org', 'thumb.wikimedia.org']);
const ALLOWED_MIME_PREFIXES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB cap
const MAX_CACHE_ENTRIES = 240;
const MAX_CONCURRENT_FETCHES = 4;
const USER_AGENT = 'YatraWise/1.0 (https://yatrawise.app; contact@yatrawise.app)';

const NON_PHOTO_PATTERNS = [
  /\.svg/i,
  /flag_of/i,
  /map/i,
  /location/i,
  /locator/i,
  /emblem/i,
  /coat_of_arms/i,
  /seal_of/i,
  /logo/i,
  /symbol/i,
  /icon/i,
  /diagram/i,
  /chart/i,
  /\.tif/i,
  /\.pdf/i,
];

export type MediaUrlValidation =
  | { ok: true; url: URL }
  | { ok: false; reason: string };

/**
 * Strict SSRF-safe allowlist validator for server-side Wikimedia image proxying.
 * Permits only HTTPS requests to upload.wikimedia.org or thumb.wikimedia.org,
 * with no credentials, custom ports, path traversal, or SVG payloads.
 */
export function validateWikimediaImageUrl(rawUrl: string): MediaUrlValidation {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.length > 2048) {
    return { ok: false, reason: 'Invalid or missing image URL.' };
  }

  const trimmed = rawUrl.trim();
  if (trimmed.includes('..') || /%2e%2e/i.test(trimmed) || trimmed.includes('\\')) {
    return { ok: false, reason: 'Path traversal sequences are not allowed.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'Malformed URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Only HTTPS image URLs are allowed.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Embedded credentials are not allowed.' };
  }

  if (parsed.port) {
    return { ok: false, reason: 'Custom ports are not allowed.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_IMAGE_HOSTS.has(host)) {
    return { ok: false, reason: 'Host is not in the Wikimedia image allowlist.' };
  }

  const decodedPath = (() => {
    try {
      return decodeURIComponent(parsed.pathname);
    } catch {
      return parsed.pathname;
    }
  })();

  if (decodedPath.includes('..') || !decodedPath.startsWith('/wikipedia/')) {
    return { ok: false, reason: 'Invalid Wikimedia media path.' };
  }

  if (/\.svg(\.|$)/i.test(decodedPath) && !/\.(jpg|jpeg|png|webp)$/i.test(decodedPath)) {
    return { ok: false, reason: 'SVG payloads are not permitted.' };
  }

  return { ok: true, url: parsed };
}

interface CachedImageEntry {
  buffer: Buffer;
  contentType: string;
  cachedAt: number;
}

class BoundedImageCache {
  private map = new Map<string, CachedImageEntry>();

  get(key: string): CachedImageEntry | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    // Refresh LRU order
    this.map.delete(key);
    this.map.set(key, entry);
    return entry;
  }

  set(key: string, entry: CachedImageEntry): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey) this.map.delete(oldestKey);
    }
    this.map.set(key, entry);
  }
}

class ConcurrencyQueue {
  private active = 0;
  private queue: (() => void)[] = [];
  private readonly maxConcurrent: number;

  constructor(maxConcurrent: number) {
    this.maxConcurrent = maxConcurrent;
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.active += 1;
    try {
      return await task();
    } finally {
      this.active -= 1;
      const next = this.queue.shift();
      if (next) next();
    }
  }
}

const imageCache = new BoundedImageCache();
const inFlightRequests = new Map<string, Promise<CachedImageEntry>>();
const fetchQueue = new ConcurrencyQueue(MAX_CONCURRENT_FETCHES);
const resolveCache = new Map<string, { url: string | null; title?: string; sourceUrl?: string }>();

async function fetchWikimediaImageWithRetry(targetUrl: URL): Promise<CachedImageEntry> {
  let currentUrl = targetUrl;

  for (let attempt = 0; attempt < 2; attempt++) {
    let hops = 0;
    while (hops < 3) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch(currentUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': USER_AGENT,
            Accept: 'image/webp,image/jpeg,image/png,*/*;q=0.8',
          },
        });

        // Validate redirect target against the same strict Wikimedia allowlist
        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location');
          if (!location) {
            throw new Error('Upstream redirect missing location header.');
          }
          const resolvedRedirect = new URL(location, currentUrl).toString();
          const check = validateWikimediaImageUrl(resolvedRedirect);
          if (!check.ok) {
            throw new Error(`Blocked upstream redirect: ${check.reason}`);
          }
          currentUrl = check.url;
          hops += 1;
          continue;
        }

        if (response.status === 429 && attempt === 0) {
          await new Promise((r) => setTimeout(r, 450));
          break; // Retry outer attempt
        }

        if (!response.ok) {
          throw new Error(`Wikimedia responded with HTTP ${response.status}`);
        }

        const rawContentType = (response.headers.get('content-type') || '').toLowerCase();
        const contentType = rawContentType.split(';')[0].trim();
        if (!ALLOWED_MIME_PREFIXES.includes(contentType)) {
          throw new Error(`Unsupported media type: ${contentType || 'unknown'}`);
        }

        const contentLength = Number(response.headers.get('content-length') || '0');
        if (contentLength > MAX_IMAGE_BYTES) {
          throw new Error('Image exceeds maximum permitted size.');
        }

        const arrayBuf = await response.arrayBuffer();
        if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > MAX_IMAGE_BYTES) {
          throw new Error('Image payload empty or oversized.');
        }

        return {
          buffer: Buffer.from(arrayBuf),
          contentType,
          cachedAt: Date.now(),
        };
      } finally {
        clearTimeout(timeout);
      }
    }
  }

  throw new Error('Failed to retrieve Wikimedia image after retry.');
}

async function resolveRealPlacePhotoFromWikipedia(
  placeName: string,
  stateName: string
): Promise<{ url: string | null; title?: string; sourceUrl?: string }> {
  const cacheKey = `${placeName.toLowerCase()}|${stateName.toLowerCase()}`;
  const cached = resolveCache.get(cacheKey);
  if (cached) return cached;

  const queries = [
    `${placeName} ${stateName} India`,
    `${placeName} India`,
    placeName,
  ];

  for (const q of queries) {
    try {
      const searchParams = new URLSearchParams({
        action: 'query',
        generator: 'search',
        gsrsearch: q,
        gsrlimit: '4',
        prop: 'pageimages|info',
        piprop: 'thumbnail',
        pithumbsize: '960',
        inprop: 'url',
        format: 'json',
        redirects: '1',
      });
      const res = await fetch(`https://en.wikipedia.org/w/api.php?${searchParams.toString()}`, {
        headers: { 'User-Agent': USER_AGENT },
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        query?: {
          pages?: Record<
            string,
            {
              index?: number;
              title?: string;
              fullurl?: string;
              thumbnail?: { source?: string; width?: number; height?: number };
            }
          >;
        };
      };
      const pages = Object.values(json.query?.pages || {}).sort(
        (a, b) => (a.index ?? 99) - (b.index ?? 99)
      );
      for (const page of pages) {
        const thumb = page.thumbnail;
        if (!thumb?.source) continue;
        const cleanUrl = thumb.source.split('?')[0];
        if (NON_PHOTO_PATTERNS.some((re) => re.test(cleanUrl))) continue;
        if (!validateWikimediaImageUrl(cleanUrl).ok) continue;
        if (thumb.width && thumb.height && (thumb.width < 320 || thumb.height > thumb.width * 1.4)) {
          continue;
        }
        const found = {
          url: cleanUrl,
          title: page.title,
          sourceUrl: page.fullurl,
        };
        if (resolveCache.size >= 200) resolveCache.clear();
        resolveCache.set(cacheKey, found);
        return found;
      }
    } catch {
      // Try next fallback query
    }
  }

  const empty = { url: null };
  resolveCache.set(cacheKey, empty);
  return empty;
}

export function createMediaProxyRouter(): Router {
  const router = Router();

  router.get('/image', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const validation = validateWikimediaImageUrl(rawUrl);
    if (!validation.ok) {
      return res.status(400).json({ error: 'INVALID_MEDIA_URL', message: validation.reason });
    }

    const cacheKey = validation.url.toString();
    const cached = imageCache.get(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'");
      return res.send(cached.buffer);
    }

    try {
      let pending = inFlightRequests.get(cacheKey);
      if (!pending) {
        pending = fetchQueue
          .run(() => fetchWikimediaImageWithRetry(validation.url))
          .then((entry) => {
            imageCache.set(cacheKey, entry);
            return entry;
          })
          .finally(() => {
            inFlightRequests.delete(cacheKey);
          });
        inFlightRequests.set(cacheKey, pending);
      }

      const entry = await pending;
      res.setHeader('Content-Type', entry.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'");
      return res.send(entry.buffer);
    } catch (err) {
      return res.status(502).json({
        error: 'MEDIA_FETCH_FAILED',
        message: err instanceof Error ? err.message : 'Unable to retrieve image.',
      });
    }
  });

  router.get('/resolve', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q : '';
    const rawState = typeof req.query.state === 'string' ? req.query.state : '';
    const cleanQ = rawQ.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 100);
    const cleanState = rawState.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 80);

    if (cleanQ.length < 2) {
      return res.status(400).json({ error: 'INVALID_QUERY', message: 'Place name query is required.' });
    }

    const result = await resolveRealPlacePhotoFromWikipedia(cleanQ, cleanState);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.json(result);
  });

  return router;
}

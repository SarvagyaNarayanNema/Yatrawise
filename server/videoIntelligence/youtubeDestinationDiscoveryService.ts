import type { Destination } from '../../src/types/travel.ts';
import type { YouTubeVideoCandidate } from '../../src/types/videoIntelligence.ts';
import type { VideoIntelligenceStore } from './videoIntelligenceStore.ts';

const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';
export const YOUTUBE_SEARCH_QUOTA_COST = 100;
export const YOUTUBE_VIDEOS_LIST_QUOTA_COST = 1;

const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

const NEGATIVE_NOISE_PATTERNS =
  /\b(official\s*trailer|full\s*movie|lyrical|remix|dj\s*song|bgm|status\s*video|ringtone|whatsapp\s*status|gaming|bgmi|free\s*fire|minecraft|crypto|stock\s*market|unboxing|prank|comedy\s*skit)\b/i;

const TRAVEL_SIGNAL_PATTERNS =
  /\b(travel|trip|vlog|tour|guide|itinerary|budget|food|street\s*food|hotel|stay|homestay|resort|road|highway|weather|rain|snow|trek|adventure|places\s*to\s*visit|things\s*to\s*do|yatravlog|yatra|safar|ghoomne|यात्रा|घूमने|मौसम|सड़क|होटल|खाना|ट्रिप)\b/i;

export function isYouTubeApiConfigured(): boolean {
  const key = process.env.YOUTUBE_API_KEY?.trim();
  return Boolean(key && key.length >= 20 && key !== 'MY_YOUTUBE_API_KEY');
}

export function isValidYouTubeVideoId(videoId: string): boolean {
  return typeof videoId === 'string' && YOUTUBE_VIDEO_ID_RE.test(videoId.trim());
}

/**
 * Parses YouTube ISO 8601 duration strings like "PT12M34S", "PT1H02M05S", "PT48S".
 */
export function parseIsoDurationToSeconds(iso: string | undefined): number {
  if (!iso || typeof iso !== 'string') return 0;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return 0;
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  return h * 3600 + m * 60 + s;
}

export function formatDurationSeconds(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Generates multi-angle English + Hindi search queries for ANY of the 108 Indian destinations
 * incorporating destination name, state/UT, catalogued attractions, food, stays, road/weather & adventure.
 */
export function buildDestinationYouTubeQueries(destination: Destination): string[] {
  const name = destination.name;
  const state = destination.state;
  const topAttractions = destination.places
    .slice(0, 2)
    .map((p) => p.name)
    .filter(Boolean);

  const queries: string[] = [
    `${name} ${state} travel vlog guide budget places to visit`,
    `${name} ${state} यात्रा घूमने की जगह food hotel stay vlog`,
    `${name} road condition weather current update travel reality`,
  ];

  if (topAttractions.length > 0) {
    queries.push(`${name} ${topAttractions[0]} travel experience tips`);
  } else {
    queries.push(`${name} ${state} local food accommodation adventure guide`);
  }

  return queries;
}

/**
 * Evaluates whether a discovered YouTube video is genuinely relevant to the target Indian destination.
 */
export function evaluateCandidateRelevance(params: {
  destination: Destination;
  title: string;
  description: string;
  durationSeconds: number;
  embeddable: boolean;
  privacyStatus?: string;
}): { eligible: boolean; score: number; reason: string } {
  const { destination, title, description, durationSeconds, embeddable, privacyStatus } = params;
  const combined = `${title} ${description}`.toLowerCase();

  if (privacyStatus && privacyStatus !== 'public') {
    return { eligible: false, score: 0, reason: `Video privacy status is "${privacyStatus}" (must be public).` };
  }
  if (!embeddable) {
    return { eligible: false, score: 0, reason: 'Video owner disabled official YouTube embedding.' };
  }
  if (durationSeconds > 0 && durationSeconds < 45) {
    return { eligible: false, score: 10, reason: 'Video is under 45 seconds (too brief for verifiable travel claims).' };
  }
  if (durationSeconds > 3600) {
    return { eligible: false, score: 15, reason: 'Video exceeds 60 minutes (skipped to preserve Gemini video budget).' };
  }
  if (NEGATIVE_NOISE_PATTERNS.test(title)) {
    return { eligible: false, score: 5, reason: 'Title matches non-travel entertainment/noise filter.' };
  }

  let score = 0;
  const reasons: string[] = [];

  const destNameLower = destination.name.toLowerCase();
  const stateLower = destination.state.toLowerCase();
  const aliasMatch = destination.searchAliases.some(
    (alias) => alias.length >= 3 && combined.includes(alias.toLowerCase())
  );
  const attractionMatch = destination.places.some(
    (p) => p.name.length >= 4 && combined.includes(p.name.toLowerCase())
  );

  if (title.toLowerCase().includes(destNameLower)) {
    score += 45;
    reasons.push(`Title directly references ${destination.name}`);
  } else if (combined.includes(destNameLower) || aliasMatch) {
    score += 30;
    reasons.push(`Metadata references ${destination.name} or alias`);
  }

  if (combined.includes(stateLower)) {
    score += 15;
    reasons.push(`References ${destination.state}`);
  }

  if (attractionMatch) {
    score += 20;
    reasons.push('References a catalogued local attraction');
  }

  if (TRAVEL_SIGNAL_PATTERNS.test(combined)) {
    score += 20;
    reasons.push('Contains genuine travel/food/stay/route signals');
  }

  const eligible = score >= 45;
  return {
    eligible,
    score: Math.min(100, score),
    reason: eligible
      ? reasons.join(' · ')
      : `Low destination travel relevance (${score}/100) for ${destination.name}.`,
  };
}

interface YouTubeSearchApiItem {
  id?: { videoId?: string };
  snippet?: {
    publishedAt?: string;
    channelId?: string;
    title?: string;
    description?: string;
    channelTitle?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
}

interface YouTubeVideoDetailApiItem {
  id?: string;
  snippet?: {
    publishedAt?: string;
    channelId?: string;
    title?: string;
    description?: string;
    channelTitle?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
  contentDetails?: { duration?: string };
  statistics?: { viewCount?: string; likeCount?: string };
  status?: { embeddable?: boolean; privacyStatus?: string };
}

export interface DiscoveryResult {
  configured: boolean;
  quotaBlocked: boolean;
  queryUsed: string;
  discoveredCount: number;
  newCandidates: YouTubeVideoCandidate[];
  duplicatesSkipped: number;
  rejectedCount: number;
  quotaUnitsSpent: number;
  errorMessage?: string;
}

/**
 * Fetches rich metadata for a specific YouTube video ID using official YouTube Data API v3 `videos.list`
 * (or returns a minimal public stub if YOUTUBE_API_KEY is not yet configured).
 */
export async function fetchSingleVideoMetadata(params: {
  destination: Destination;
  youtubeVideoId: string;
  store: VideoIntelligenceStore;
}): Promise<{ candidate: YouTubeVideoCandidate | null; quotaSpent: number; error?: string }> {
  const { destination, youtubeVideoId, store } = params;
  if (!isValidYouTubeVideoId(youtubeVideoId)) {
    return { candidate: null, quotaSpent: 0, error: 'Invalid YouTube video ID format.' };
  }

  const nowIso = new Date().toISOString();
  const canonicalUrl = `https://www.youtube.com/watch?v=${youtubeVideoId}`;

  if (isYouTubeApiConfigured() && store.canSpendYouTubeQuota(YOUTUBE_VIDEOS_LIST_QUOTA_COST)) {
    const apiKey = process.env.YOUTUBE_API_KEY!.trim();
    const url = new URL(`${YOUTUBE_API_BASE}/videos`);
    url.searchParams.set('part', 'snippet,contentDetails,statistics,status');
    url.searchParams.set('id', youtubeVideoId);
    url.searchParams.set('key', apiKey);

    try {
      const resp = await fetch(url.toString());
      store.recordYouTubeQuota(YOUTUBE_VIDEOS_LIST_QUOTA_COST, 'videos');
      if (!resp.ok) {
        return {
          candidate: null,
          quotaSpent: YOUTUBE_VIDEOS_LIST_QUOTA_COST,
          error: `YouTube videos.list returned HTTP ${resp.status}`,
        };
      }
      const data = (await resp.json()) as { items?: YouTubeVideoDetailApiItem[] };
      const item = data.items?.[0];
      if (!item || !item.snippet) {
        return {
          candidate: null,
          quotaSpent: YOUTUBE_VIDEOS_LIST_QUOTA_COST,
          error: 'YouTube video not found or unavailable.',
        };
      }

      const durationSeconds = parseIsoDurationToSeconds(item.contentDetails?.duration);
      const embeddable = item.status?.embeddable !== false;
      const thumb =
        item.snippet.thumbnails?.high?.url ||
        item.snippet.thumbnails?.medium?.url ||
        item.snippet.thumbnails?.default?.url ||
        `https://i.ytimg.com/vi/${youtubeVideoId}/hqdefault.jpg`;

      const relevance = evaluateCandidateRelevance({
        destination,
        title: item.snippet.title || '',
        description: item.snippet.description || '',
        durationSeconds,
        embeddable,
        privacyStatus: item.status?.privacyStatus,
      });

      const candidate: YouTubeVideoCandidate = {
        candidateId: `${destination.id}__${youtubeVideoId}`,
        destinationId: destination.id,
        destinationName: destination.name,
        youtubeVideoId,
        youtubeUrl: canonicalUrl,
        title: (item.snippet.title || 'YouTube Travel Video').slice(0, 200),
        description: (item.snippet.description || '').slice(0, 800),
        channelId: item.snippet.channelId || '',
        channelTitle: (item.snippet.channelTitle || 'YouTube Creator').slice(0, 120),
        thumbnailUrl: thumb,
        youtubePublicationDate: item.snippet.publishedAt || nowIso,
        durationSeconds,
        durationLabel: formatDurationSeconds(durationSeconds),
        viewCount: Number(item.statistics?.viewCount || 0),
        likeCount: Number(item.statistics?.likeCount || 0),
        embeddable,
        queryUsed: 'direct_video_lookup',
        relevanceScore: Math.max(relevance.score, 60),
        relevanceReason: relevance.reason,
        candidateStatus: embeddable ? 'queued_for_analysis' : 'rejected_irrelevant',
        rejectionReason: embeddable ? undefined : 'Video cannot be embedded via official YouTube player.',
        retryCount: 0,
        discoveredAtIso: nowIso,
        metadataFetchedAtIso: nowIso,
      };
      return { candidate, quotaSpent: YOUTUBE_VIDEOS_LIST_QUOTA_COST };
    } catch (err) {
      return {
        candidate: null,
        quotaSpent: YOUTUBE_VIDEOS_LIST_QUOTA_COST,
        error: err instanceof Error ? err.message : 'Failed to fetch YouTube video metadata.',
      };
    }
  }

  // Fallback public oEmbed lookup (only when explicitly inspecting a single public video ID while YOUTUBE_API_KEY is pending)
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
    const resp = await fetch(oembedUrl);
    if (!resp.ok) {
      return {
        candidate: null,
        quotaSpent: 0,
        error: `Could not verify public YouTube video metadata (HTTP ${resp.status}).`,
      };
    }
    const oembed = (await resp.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };

    const candidate: YouTubeVideoCandidate = {
      candidateId: `${destination.id}__${youtubeVideoId}`,
      destinationId: destination.id,
      destinationName: destination.name,
      youtubeVideoId,
      youtubeUrl: canonicalUrl,
      title: (oembed.title || `Travel Video (${youtubeVideoId})`).slice(0, 200),
      description: '',
      channelId: '',
      channelTitle: (oembed.author_name || 'YouTube Creator').slice(0, 120),
      thumbnailUrl: oembed.thumbnail_url || `https://i.ytimg.com/vi/${youtubeVideoId}/hqdefault.jpg`,
      youtubePublicationDate: 'Unknown (YOUTUBE_API_KEY required for exact publish timestamp)',
      durationSeconds: 0,
      durationLabel: 'Public video',
      viewCount: 0,
      likeCount: 0,
      embeddable: true,
      queryUsed: 'direct_public_oembed_lookup',
      relevanceScore: 70,
      relevanceReason: 'Directly submitted public YouTube URL for Gemini video analysis',
      candidateStatus: 'queued_for_analysis',
      retryCount: 0,
      discoveredAtIso: nowIso,
      metadataFetchedAtIso: nowIso,
    };
    return { candidate, quotaSpent: 0 };
  } catch (err) {
    return {
      candidate: null,
      quotaSpent: 0,
      error: err instanceof Error ? err.message : 'Unable to reach YouTube metadata endpoint.',
    };
  }
}

/**
 * Discovers newly published, relevant, embeddable YouTube travel videos for a destination
 * via official YouTube Data API v3 `search.list` + `videos.list`.
 */
export async function discoverYouTubeVideosForDestination(params: {
  destination: Destination;
  store: VideoIntelligenceStore;
  maxResults?: number;
  queryVariantIndex?: number;
  publishedWithinDays?: number;
}): Promise<DiscoveryResult> {
  const {
    destination,
    store,
    maxResults = 6,
    queryVariantIndex = 0,
    publishedWithinDays = 540,
  } = params;

  const queries = buildDestinationYouTubeQueries(destination);
  const queryUsed = queries[queryVariantIndex % queries.length];

  if (!isYouTubeApiConfigured()) {
    return {
      configured: false,
      quotaBlocked: false,
      queryUsed,
      discoveredCount: 0,
      newCandidates: [],
      duplicatesSkipped: 0,
      rejectedCount: 0,
      quotaUnitsSpent: 0,
      errorMessage:
        'YOUTUBE_API_KEY is not configured in server environment secrets. Add YOUTUBE_API_KEY in Settings > Secrets to enable live YouTube Data API v3 discovery.',
    };
  }

  const requiredUnits = YOUTUBE_SEARCH_QUOTA_COST + YOUTUBE_VIDEOS_LIST_QUOTA_COST;
  if (!store.canSpendYouTubeQuota(requiredUnits)) {
    return {
      configured: true,
      quotaBlocked: true,
      queryUsed,
      discoveredCount: 0,
      newCandidates: [],
      duplicatesSkipped: 0,
      rejectedCount: 0,
      quotaUnitsSpent: 0,
      errorMessage: 'Daily YouTube Data API v3 safety quota cap reached. Resumes on UTC day rollover.',
    };
  }

  const apiKey = process.env.YOUTUBE_API_KEY!.trim();
  const publishedAfter = new Date(
    Date.now() - publishedWithinDays * 24 * 3600 * 1000
  ).toISOString();

  const searchUrl = new URL(`${YOUTUBE_API_BASE}/search`);
  searchUrl.searchParams.set('part', 'snippet');
  searchUrl.searchParams.set('type', 'video');
  searchUrl.searchParams.set('videoEmbeddable', 'true');
  searchUrl.searchParams.set('safeSearch', 'moderate');
  searchUrl.searchParams.set('regionCode', 'IN');
  searchUrl.searchParams.set('order', 'relevance');
  searchUrl.searchParams.set('publishedAfter', publishedAfter);
  searchUrl.searchParams.set('maxResults', String(Math.min(Math.max(maxResults, 1), 10)));
  searchUrl.searchParams.set('q', queryUsed);
  searchUrl.searchParams.set('key', apiKey);

  let quotaUnitsSpent = 0;

  try {
    const searchResp = await fetch(searchUrl.toString());
    store.recordYouTubeQuota(YOUTUBE_SEARCH_QUOTA_COST, 'search');
    quotaUnitsSpent += YOUTUBE_SEARCH_QUOTA_COST;

    if (!searchResp.ok) {
      let apiReason = `YouTube search.list failed with HTTP ${searchResp.status}`;
      try {
        const errBody = (await searchResp.json()) as { error?: { message?: string } };
        if (errBody.error?.message) {
          // Strip any accidental key echoing
          apiReason = errBody.error.message.replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED]');
        }
      } catch {
        // Keep HTTP status reason
      }
      return {
        configured: true,
        quotaBlocked: searchResp.status === 403 && /quota/i.test(apiReason),
        queryUsed,
        discoveredCount: 0,
        newCandidates: [],
        duplicatesSkipped: 0,
        rejectedCount: 0,
        quotaUnitsSpent,
        errorMessage: apiReason,
      };
    }

    const searchData = (await searchResp.json()) as { items?: YouTubeSearchApiItem[] };
    const searchItems = Array.isArray(searchData.items) ? searchData.items : [];

    // Deduplicate returned IDs and skip already-tracked videos for this destination
    const candidateIds: string[] = [];
    let duplicatesSkipped = 0;
    const seenInBatch = new Set<string>();

    for (const item of searchItems) {
      const vid = item.id?.videoId;
      if (!vid || !isValidYouTubeVideoId(vid)) continue;
      if (seenInBatch.has(vid) || store.hasVideoForDestination(destination.id, vid)) {
        duplicatesSkipped += 1;
        continue;
      }
      seenInBatch.add(vid);
      candidateIds.push(vid);
    }

    if (candidateIds.length === 0) {
      return {
        configured: true,
        quotaBlocked: false,
        queryUsed,
        discoveredCount: searchItems.length,
        newCandidates: [],
        duplicatesSkipped,
        rejectedCount: 0,
        quotaUnitsSpent,
      };
    }

    // Fetch exact duration, embeddability, view/like popularity signals via official videos.list
    const videosUrl = new URL(`${YOUTUBE_API_BASE}/videos`);
    videosUrl.searchParams.set('part', 'snippet,contentDetails,statistics,status');
    videosUrl.searchParams.set('id', candidateIds.join(','));
    videosUrl.searchParams.set('key', apiKey);

    const videosResp = await fetch(videosUrl.toString());
    store.recordYouTubeQuota(YOUTUBE_VIDEOS_LIST_QUOTA_COST, 'videos');
    quotaUnitsSpent += YOUTUBE_VIDEOS_LIST_QUOTA_COST;

    if (!videosResp.ok) {
      return {
        configured: true,
        quotaBlocked: false,
        queryUsed,
        discoveredCount: searchItems.length,
        newCandidates: [],
        duplicatesSkipped,
        rejectedCount: 0,
        quotaUnitsSpent,
        errorMessage: `YouTube videos.list returned HTTP ${videosResp.status}`,
      };
    }

    const videosData = (await videosResp.json()) as { items?: YouTubeVideoDetailApiItem[] };
    const detailItems = Array.isArray(videosData.items) ? videosData.items : [];
    const nowIso = new Date().toISOString();

    const newCandidates: YouTubeVideoCandidate[] = [];
    let rejectedCount = 0;

    for (const detail of detailItems) {
      const vid = detail.id;
      if (!vid || !isValidYouTubeVideoId(vid) || !detail.snippet) continue;

      const durationSeconds = parseIsoDurationToSeconds(detail.contentDetails?.duration);
      const embeddable = detail.status?.embeddable !== false;
      const thumb =
        detail.snippet.thumbnails?.high?.url ||
        detail.snippet.thumbnails?.medium?.url ||
        detail.snippet.thumbnails?.default?.url ||
        `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;

      const relevance = evaluateCandidateRelevance({
        destination,
        title: detail.snippet.title || '',
        description: detail.snippet.description || '',
        durationSeconds,
        embeddable,
        privacyStatus: detail.status?.privacyStatus,
      });

      const candidate: YouTubeVideoCandidate = {
        candidateId: `${destination.id}__${vid}`,
        destinationId: destination.id,
        destinationName: destination.name,
        youtubeVideoId: vid,
        youtubeUrl: `https://www.youtube.com/watch?v=${vid}`,
        title: (detail.snippet.title || 'Untitled Video').slice(0, 200),
        description: (detail.snippet.description || '').slice(0, 800),
        channelId: detail.snippet.channelId || '',
        channelTitle: (detail.snippet.channelTitle || 'YouTube Creator').slice(0, 120),
        thumbnailUrl: thumb,
        youtubePublicationDate: detail.snippet.publishedAt || nowIso,
        durationSeconds,
        durationLabel: formatDurationSeconds(durationSeconds),
        viewCount: Number(detail.statistics?.viewCount || 0),
        likeCount: Number(detail.statistics?.likeCount || 0),
        embeddable,
        queryUsed,
        relevanceScore: relevance.score,
        relevanceReason: relevance.reason,
        candidateStatus: relevance.eligible ? 'queued_for_analysis' : 'rejected_irrelevant',
        rejectionReason: relevance.eligible ? undefined : relevance.reason,
        retryCount: 0,
        discoveredAtIso: nowIso,
        metadataFetchedAtIso: nowIso,
      };

      store.upsertCandidate(candidate);
      if (relevance.eligible) {
        newCandidates.push(candidate);
      } else {
        rejectedCount += 1;
      }
    }

    // Rank eligible candidates by relevance + recency + popularity signal
    newCandidates.sort((a, b) => {
      const scoreA = a.relevanceScore + Math.min(20, Math.log10(Math.max(10, a.viewCount)) * 4);
      const scoreB = b.relevanceScore + Math.min(20, Math.log10(Math.max(10, b.viewCount)) * 4);
      return scoreB - scoreA;
    });

    return {
      configured: true,
      quotaBlocked: false,
      queryUsed,
      discoveredCount: searchItems.length,
      newCandidates,
      duplicatesSkipped,
      rejectedCount,
      quotaUnitsSpent,
    };
  } catch (err) {
    return {
      configured: true,
      quotaBlocked: false,
      queryUsed,
      discoveredCount: 0,
      newCandidates: [],
      duplicatesSkipped: 0,
      rejectedCount: 0,
      quotaUnitsSpent,
      errorMessage:
        err instanceof Error
          ? err.message.replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED]')
          : 'Unexpected YouTube API discovery failure.',
    };
  }
}

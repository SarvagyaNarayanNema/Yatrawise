import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import {
  buildDestinationVideoIntelligencePayload,
  corroborateSafetyClaim,
} from './server/videoIntelligence/destinationInsightPublishingService.ts';
import { isGeminiApiConfigured } from './server/videoIntelligence/geminiVideoAnalysisService.ts';
import {
  ScheduledVideoRefreshService,
  getCatalogDestinationById,
} from './server/videoIntelligence/scheduledVideoRefreshService.ts';
import { getVideoIntelligenceStore } from './server/videoIntelligence/videoIntelligenceStore.ts';
import {
  isValidYouTubeVideoId,
  isYouTubeApiConfigured,
} from './server/videoIntelligence/youtubeDestinationDiscoveryService.ts';
import { createMediaProxyRouter } from './server/mediaProxy.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function extractYouTubeVideoId(input: string): string | null {
  const trimmed = String(input || '').trim();
  if (isValidYouTubeVideoId(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      return isValidYouTubeVideoId(id) ? id : null;
    }
    if (
      host === 'www.youtube.com' ||
      host === 'youtube.com' ||
      host === 'm.youtube.com'
    ) {
      const v = parsed.searchParams.get('v');
      if (v && isValidYouTubeVideoId(v)) return v;
      const shortsOrEmbed = parsed.pathname.match(/^\/(?:shorts|embed)\/([a-zA-Z0-9_-]{11})/);
      if (shortsOrEmbed && isValidYouTubeVideoId(shortsOrEmbed[1])) return shortsOrEmbed[1];
    }
  } catch {
    return null;
  }
  return null;
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const videoStore = getVideoIntelligenceStore();
  const videoScheduler = new ScheduledVideoRefreshService(videoStore);
  videoScheduler.start();

  // Lightweight cooldown guard for manual refresh endpoints to protect API quota
  let lastManualTriggerMs = 0;

  app.get('/api/health', (_req, res) => {
    const geminiConfigured = isGeminiApiConfigured();
    const youtubeConfigured = isYouTubeApiConfigured();
    const mapsConfigured = Boolean(
      (process.env.VITE_GOOGLE_MAPS_API_KEY && process.env.VITE_GOOGLE_MAPS_API_KEY.trim() !== '' && process.env.VITE_GOOGLE_MAPS_API_KEY !== 'MY_GOOGLE_MAPS_API_KEY') ||
      (process.env.GOOGLE_MAPS_API_KEY && process.env.GOOGLE_MAPS_API_KEY.trim() !== '')
    );

    res.json({
      brand: 'Yatra Wise',
      status: 'ok',
      integrations: {
        gemini: geminiConfigured,
        youtube: youtubeConfigured,
        googleMaps: mapsConfigured,
        firebase: true,
      },
      checkedAt: new Date().toISOString(),
    });
  });

  app.get('/api/client-config', (_req, res) => {
    const rawKey = (
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();
    const googleMapsApiKey =
      rawKey && rawKey !== 'MY_GOOGLE_MAPS_API_KEY' && rawKey.length > 10 ? rawKey : null;
    res.setHeader('Cache-Control', 'no-store');
    res.json({ googleMapsApiKey });
  });

  // Verified real-world Wikimedia Commons image proxy & resolver
  app.use('/api/media', createMediaProxyRouter());

  // =========================================================================
  // YOUTUBE DATA API v3 + GEMINI VIDEO INTELLIGENCE ROUTES
  // =========================================================================

  app.get('/api/video-intel/status', (_req, res) => {
    return res.json(videoScheduler.getMonitoringSnapshot());
  });

  app.get('/api/video-intel/destinations/:destinationId', (req, res) => {
    const destId = String(req.params.destinationId || '').trim();
    const destination = getCatalogDestinationById(destId);
    if (!destination) {
      return res.status(404).json({
        error: 'DESTINATION_NOT_FOUND',
        message: 'Destination ID was not found in the 108-destination India catalogue.',
      });
    }
    const recordView = req.query.trackView === '1';
    const payload = buildDestinationVideoIntelligencePayload({
      destination,
      store: videoStore,
      recordPageView: recordView,
    });
    return res.json(payload);
  });

  app.post('/api/video-intel/refresh', async (req, res) => {
    const nowMs = Date.now();
    if (nowMs - lastManualTriggerMs < 3000) {
      return res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Please wait a few seconds before starting another manual refresh.',
      });
    }
    lastManualTriggerMs = nowMs;

    const { destinationId, maxAnalyses = 2 } = req.body ?? {};
    const safeMaxAnalyses = Math.min(Math.max(Number(maxAnalyses) || 2, 1), 3);

    if (destinationId && typeof destinationId === 'string') {
      const destination = getCatalogDestinationById(destinationId.trim());
      if (!destination) {
        return res.status(400).json({
          error: 'INVALID_DESTINATION',
          message: 'Valid destinationId from the 108-destination catalogue is required.',
        });
      }
      const job = await videoScheduler.runPipelineForDestinations({
        destinations: [destination],
        triggerType: 'manual',
        maxVideosPerDestination: 5,
        maxAnalysesPerDestination: safeMaxAnalyses,
      });
      return res.json({
        job,
        snapshot: videoScheduler.getMonitoringSnapshot(),
      });
    }

    const job = await videoScheduler.runScheduledTick();
    return res.json({
      job,
      snapshot: videoScheduler.getMonitoringSnapshot(),
    });
  });

  app.post('/api/video-intel/analyze-url', async (req, res) => {
    const { destinationId, videoUrlOrId } = req.body ?? {};
    const destId = typeof destinationId === 'string' ? destinationId.trim() : '';
    const destination = getCatalogDestinationById(destId);
    if (!destination) {
      return res.status(400).json({
        error: 'INVALID_DESTINATION',
        message: 'Valid destinationId is required.',
      });
    }

    const videoId = extractYouTubeVideoId(String(videoUrlOrId || ''));
    if (!videoId) {
      return res.status(400).json({
        error: 'INVALID_YOUTUBE_ID',
        message: 'Provide a valid public YouTube URL or 11-character YouTube video ID.',
      });
    }

    const result = await videoScheduler.analyzeAndPublishSingleVideo({
      destinationId: destination.id,
      youtubeVideoId: videoId,
    });

    return res.status(result.ok ? 200 : 502).json({
      ok: result.ok,
      job: result.job,
      insight: result.insight,
      errorMessage: result.errorMessage,
      snapshot: videoScheduler.getMonitoringSnapshot(),
    });
  });

  app.post('/api/video-intel/scheduler/tick', async (_req, res) => {
    const job = await videoScheduler.runScheduledTick();
    return res.json({
      job,
      snapshot: videoScheduler.getMonitoringSnapshot(),
    });
  });

  app.post('/api/video-intel/scheduler/config', (req, res) => {
    const { enabled, intervalMinutes, youtubeDailyLimit, geminiDailyLimit } = req.body ?? {};
    videoScheduler.updateConfig({
      enabled: typeof enabled === 'boolean' ? enabled : undefined,
      intervalMinutes: typeof intervalMinutes === 'number' ? intervalMinutes : undefined,
      youtubeDailyLimit: typeof youtubeDailyLimit === 'number' ? youtubeDailyLimit : undefined,
      geminiDailyLimit: typeof geminiDailyLimit === 'number' ? geminiDailyLimit : undefined,
    });
    return res.json({
      ok: true,
      snapshot: videoScheduler.getMonitoringSnapshot(),
    });
  });

  app.post('/api/video-intel/insights/:insightId/corroborate', (req, res) => {
    const insightId = String(req.params.insightId || '').trim();
    const { claimId, authoritativeSourceName, authoritativeSourceUrl } = req.body ?? {};
    if (
      !insightId ||
      typeof claimId !== 'string' ||
      typeof authoritativeSourceName !== 'string' ||
      typeof authoritativeSourceUrl !== 'string'
    ) {
      return res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'claimId, authoritativeSourceName, and https:// authoritativeSourceUrl are required.',
      });
    }
    const result = corroborateSafetyClaim({
      insightId,
      claimId,
      authoritativeSourceName,
      authoritativeSourceUrl,
      store: videoStore,
    });
    if (!result.ok) {
      return res.status(400).json({ error: 'CORROBORATION_FAILED', message: result.error });
    }
    return res.json({
      ok: true,
      insight: result.insight,
      snapshot: videoScheduler.getMonitoringSnapshot(),
    });
  });

  // Server-side Gemini contextual travel intelligence (explanations, etiquette, Plan B narrative — never budget math)
  app.post('/api/ai/trip-brief', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_UNAVAILABLE',
        message: 'Live AI editorial briefs require a configured GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    const {
      destinationName,
      originCity,
      days,
      travellers,
      budgetTotal,
      estimatedTotal,
      travelStyle,
      interests,
      seasonNote,
    } = req.body ?? {};

    if (!destinationName || typeof destinationName !== 'string' || destinationName.length > 100) {
      return res.status(400).json({ error: 'INVALID_INPUT', message: 'Valid destinationName is required.' });
    }

    const safeDays = Math.min(Math.max(Number(days) || 3, 1), 14);
    const safeTravellers = Math.min(Math.max(Number(travellers) || 2, 1), 20);
    const safeInterests = Array.isArray(interests) ? interests.slice(0, 6).join(', ') : 'Heritage, Local Food';

    const prompt = [
      `You are a senior Indian travel editor for Yatra Wise.`,
      `Provide a concise, grounded, non-generic travel brief for a ${safeDays}-day trip to ${destinationName} from ${String(originCity || 'Delhi')} for ${safeTravellers} traveller(s).`,
      `Travel style: ${String(travelStyle || 'comfort')}. Interests: ${safeInterests}.`,
      `Deterministic budget engine figures (DO NOT alter or recalculate these numbers): Budget INR ${Number(budgetTotal) || 0}, Estimated INR ${Number(estimatedTotal) || 0}.`,
      `Historical season context: ${String(seasonNote || 'Standard season')}.`,
      `Rules: Never invent live closures, live weather, or fake restaurant names. Keep each item crisp, practical, and honest.`,
    ].join('\n');

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are Yatra Wise editorial intelligence. Return concise, practical travel guidance in structured JSON without fabricating live prices, closures, or reviews.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              editorialHeadline: { type: Type.STRING, description: 'One concise editorial line (max 14 words).' },
              whyItFits: { type: Type.STRING, description: '2 sentences explaining how this plan fits the traveller style and pace.' },
              budgetWisdom: { type: Type.STRING, description: '2 practical ways to spend smarter at this destination without cutting core experiences.' },
              localEtiquette: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 concise cultural and local etiquette pointers.',
              },
              planBAdvice: { type: Type.STRING, description: '1 practical contingency tip for heat, rain, or peak crowd hours.' },
            },
            required: ['editorialHeadline', 'whyItFits', 'budgetWisdom', 'localEtiquette', 'planBAdvice'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText);
      return res.json({
        source: 'gemini-4-hydrogen',
        generatedAt: new Date().toISOString(),
        brief: parsed,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini request failed.';
      return res.status(502).json({
        error: 'GEMINI_REQUEST_FAILED',
        message,
      });
    }
  });

  // Server-side Google Places API (New) proxy for Emergency & Nearby Discovery (avoids CORS CF1)
  app.post('/api/places/nearby', async (req, res) => {
    const apiKey = (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
    if (!apiKey || apiKey === 'MY_GOOGLE_MAPS_API_KEY') {
      return res.status(200).json({
        liveAvailable: false,
        reason: 'Google Maps Places server key not configured.',
        places: [],
      });
    }

    const { lat, lng, includedTypes, radiusMeters = 5000, maxResultCount = 6 } = req.body ?? {};
    const numLat = Number(lat);
    const numLng = Number(lng);
    if (!Number.isFinite(numLat) || !Number.isFinite(numLng) || !Array.isArray(includedTypes) || includedTypes.length === 0) {
      return res.status(400).json({ error: 'INVALID_PARAMS', message: 'Valid lat, lng, and includedTypes are required.' });
    }

    try {
      const response = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.location,places.nationalPhoneNumber,places.internationalPhoneNumber,places.regularOpeningHours.openNow,places.rating,places.userRatingCount,places.googleMapsUri,places.primaryTypeDisplayName',
        },
        body: JSON.stringify({
          includedTypes: includedTypes.slice(0, 3),
          maxResultCount: Math.min(Math.max(Number(maxResultCount) || 6, 1), 10),
          languageCode: 'en',
          regionCode: 'IN',
          locationRestriction: {
            circle: {
              center: { latitude: numLat, longitude: numLng },
              radius: Math.min(Math.max(Number(radiusMeters) || 5000, 500), 25000),
            },
          },
        }),
      });

      if (response.status === 429) {
        return res.status(429).json({
          liveAvailable: false,
          quotaExceeded: true,
          error: 'RESOURCE_EXHAUSTED',
          places: [],
        });
      }

      if (!response.ok) {
        return res.status(200).json({
          liveAvailable: false,
          reason: `Places API returned ${response.status}`,
          places: [],
        });
      }

      const data = (await response.json()) as { places?: unknown[] };
      return res.json({
        liveAvailable: true,
        fetchedAt: new Date().toISOString(),
        places: Array.isArray(data.places) ? data.places : [],
      });
    } catch (err) {
      return res.status(200).json({
        liveAvailable: false,
        reason: err instanceof Error ? err.message : 'Unable to reach Places API',
        places: [],
      });
    }
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Yatra Wise server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Yatra Wise server:', err);
  process.exit(1);
});

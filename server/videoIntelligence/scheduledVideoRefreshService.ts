import {
  INDIA_CATALOGUE_108,
  PILOT_DEEP_DESTINATION_IDS,
} from '../../src/data/indiaCatalogue108.ts';
import type { Destination } from '../../src/types/travel.ts';
import type {
  DestinationInsightRecord,
  VideoDiscoveryJobRecord,
  VideoIntelligenceMonitoringSnapshot,
} from '../../src/types/videoIntelligence.ts';
import { publishDestinationInsight } from './destinationInsightPublishingService.ts';
import {
  analyzeYouTubeVideoWithGemini,
  isGeminiApiConfigured,
} from './geminiVideoAnalysisService.ts';
import { VideoIntelligenceStore } from './videoIntelligenceStore.ts';
import {
  discoverYouTubeVideosForDestination,
  fetchSingleVideoMetadata,
  isValidYouTubeVideoId,
  isYouTubeApiConfigured,
} from './youtubeDestinationDiscoveryService.ts';

const MAX_ANALYSIS_RETRIES = 2;
const DESTINATION_MAP = new Map<string, Destination>(
  INDIA_CATALOGUE_108.map((d) => [d.id, d])
);

export function getCatalogDestinationById(destinationId: string): Destination | undefined {
  return DESTINATION_MAP.get(destinationId);
}

/**
 * Selects the next batch of destinations due for quota-aware automatic refresh:
 * 1. Pilot 6 destinations due for refresh get highest priority.
 * 2. Frequently viewed destinations (high_traffic) get second priority.
 * 3. Remaining destinations advance via rotating cursor across all 108 destinations.
 */
export function selectDestinationsDueForRefresh(
  store: VideoIntelligenceStore,
  batchSize = 2,
  now: Date = new Date()
): Destination[] {
  const state = store.getState();
  const nowMs = now.getTime();
  const isDue = (destId: string): boolean => {
    const meta = state.destination_refresh_meta[destId];
    if (!meta || !meta.nextEligibleRefreshAtIso) return true;
    return new Date(meta.nextEligibleRefreshAtIso).getTime() <= nowMs;
  };

  const selected: Destination[] = [];
  const chosenIds = new Set<string>();

  // Tier 1: Pilot 6 priority destinations
  for (const pilotId of PILOT_DEEP_DESTINATION_IDS) {
    if (selected.length >= batchSize) break;
    if (isDue(pilotId)) {
      const dest = DESTINATION_MAP.get(pilotId);
      if (dest) {
        selected.push(dest);
        chosenIds.add(pilotId);
      }
    }
  }

  // Tier 2: High-traffic (frequently viewed) destinations
  if (selected.length < batchSize) {
    const highTraffic = Object.values(state.destination_refresh_meta)
      .filter((m) => m.priorityTier === 'high_traffic' && !chosenIds.has(m.destinationId) && isDue(m.destinationId))
      .sort((a, b) => b.viewCount - a.viewCount);

    for (const meta of highTraffic) {
      if (selected.length >= batchSize) break;
      const dest = DESTINATION_MAP.get(meta.destinationId);
      if (dest) {
        selected.push(dest);
        chosenIds.add(dest.id);
      }
    }
  }

  // Tier 3: Rotating schedule across remaining 108 destinations
  if (selected.length < batchSize) {
    const total = INDIA_CATALOGUE_108.length;
    let cursor = state.scheduler.rotatingCursorIndex % total;
    for (let checked = 0; checked < total && selected.length < batchSize; checked += 1) {
      const dest = INDIA_CATALOGUE_108[cursor];
      cursor = (cursor + 1) % total;
      if (!chosenIds.has(dest.id) && isDue(dest.id)) {
        selected.push(dest);
        chosenIds.add(dest.id);
      }
    }
    state.scheduler.rotatingCursorIndex = cursor;
    store.save();
  }

  return selected;
}

export class ScheduledVideoRefreshService {
  private store: VideoIntelligenceStore;
  private timer: ReturnType<typeof setInterval> | null = null;
  private isRunningJob = false;

  constructor(store: VideoIntelligenceStore) {
    this.store = store;
  }

  public start(): void {
    const state = this.store.getState();
    if (this.timer) clearInterval(this.timer);

    const intervalMs = Math.max(15, state.scheduler.intervalMinutes) * 60 * 1000;
    if (!state.scheduler.enabled) {
      state.scheduler.nextScheduledRefreshIso = null;
      this.store.save();
      return;
    }

    state.scheduler.nextScheduledRefreshIso = new Date(Date.now() + intervalMs).toISOString();
    this.store.save();

    this.timer = setInterval(() => {
      void this.runScheduledTick();
    }, intervalMs);
    if (typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public updateConfig(opts: {
    enabled?: boolean;
    intervalMinutes?: number;
    youtubeDailyLimit?: number;
    geminiDailyLimit?: number;
  }): void {
    const state = this.store.getState();
    if (typeof opts.enabled === 'boolean') {
      state.scheduler.enabled = opts.enabled;
    }
    if (typeof opts.intervalMinutes === 'number' && Number.isFinite(opts.intervalMinutes)) {
      state.scheduler.intervalMinutes = Math.min(Math.max(Math.round(opts.intervalMinutes), 15), 1440);
    }
    if (typeof opts.youtubeDailyLimit === 'number' && Number.isFinite(opts.youtubeDailyLimit)) {
      state.quota.youtubeDailyLimit = Math.min(Math.max(Math.round(opts.youtubeDailyLimit), 200), 10000);
    }
    if (typeof opts.geminiDailyLimit === 'number' && Number.isFinite(opts.geminiDailyLimit)) {
      state.quota.geminiDailyLimit = Math.min(Math.max(Math.round(opts.geminiDailyLimit), 5), 250);
    }
    this.store.save();
    this.start();
  }

  /**
   * Executes one full discovery -> deduplication -> Gemini video analysis -> classification -> publishing
   * pipeline for a given list of destinations.
   */
  public async runPipelineForDestinations(params: {
    destinations: Destination[];
    triggerType: 'scheduled' | 'manual';
    maxVideosPerDestination?: number;
    maxAnalysesPerDestination?: number;
  }): Promise<VideoDiscoveryJobRecord> {
    const {
      destinations,
      triggerType,
      maxVideosPerDestination = 5,
      maxAnalysesPerDestination = 2,
    } = params;

    const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const job: VideoDiscoveryJobRecord = {
      jobId,
      triggerType,
      destinationIds: destinations.map((d) => d.id),
      destinationNames: destinations.map((d) => d.name),
      startedAtIso: new Date().toISOString(),
      finishedAtIso: null,
      status: 'running',
      videosDiscovered: 0,
      newVideosQueued: 0,
      duplicatesSkipped: 0,
      rejectedIrrelevant: 0,
      videosAnalyzed: 0,
      insightsPublished: 0,
      failedAnalyses: 0,
      youtubeQuotaUnitsUsed: 0,
      geminiCallsUsed: 0,
      notes: [],
    };

    if (this.isRunningJob) {
      job.status = 'skipped_quota';
      job.finishedAtIso = new Date().toISOString();
      job.notes.push('Another discovery/analysis job is already running; skipped overlapping execution.');
      this.store.recordJob(job);
      return job;
    }

    if (!isYouTubeApiConfigured()) {
      job.status = 'skipped_missing_credentials';
      job.finishedAtIso = new Date().toISOString();
      job.notes.push(
        'YOUTUBE_API_KEY is missing from server secrets. Add YOUTUBE_API_KEY in Settings > Secrets to run YouTube discovery.'
      );
      this.store.recordJob(job);
      return job;
    }

    this.isRunningJob = true;
    this.store.recordJob(job);

    try {
      for (const destination of destinations) {
        // 1. Discover videos via official YouTube Data API v3
        const discovery = await discoverYouTubeVideosForDestination({
          destination,
          store: this.store,
          maxResults: maxVideosPerDestination,
        });

        job.youtubeQuotaUnitsUsed += discovery.quotaUnitsSpent;
        job.videosDiscovered += discovery.discoveredCount;
        job.duplicatesSkipped += discovery.duplicatesSkipped;
        job.rejectedIrrelevant += discovery.rejectedCount;
        job.newVideosQueued += discovery.newCandidates.length;

        if (discovery.quotaBlocked) {
          job.status = 'skipped_quota';
          job.notes.push(`${destination.name}: ${discovery.errorMessage || 'YouTube quota limit reached.'}`);
          this.store.markDestinationRefreshed(destination.id, 'quota_deferred');
          break;
        }

        if (discovery.errorMessage) {
          job.notes.push(`${destination.name} discovery error: ${discovery.errorMessage}`);
          this.store.markDestinationRefreshed(destination.id, 'discovery_error');
          continue;
        }

        // 2. Include retryable failed candidates (within controlled MAX_ANALYSIS_RETRIES limit)
        const retryable = this.store
          .getState()
          .youtube_video_candidates.filter(
            (c) =>
              c.destinationId === destination.id &&
              c.candidateStatus === 'failed' &&
              c.retryCount < MAX_ANALYSIS_RETRIES
          );

        const queue = [...discovery.newCandidates, ...retryable].slice(0, maxAnalysesPerDestination);

        if (!isGeminiApiConfigured()) {
          job.notes.push(
            `${destination.name}: Discovered ${discovery.newCandidates.length} eligible video(s), but GEMINI_API_KEY is not configured for video analysis.`
          );
          this.store.markDestinationRefreshed(destination.id, 'discovered_awaiting_gemini');
          continue;
        }

        // 3. Submit eligible videos to Gemini video understanding -> classify -> publish
        for (const candidate of queue) {
          const analysisResp = await analyzeYouTubeVideoWithGemini({
            destination,
            candidate,
            store: this.store,
          });

          if (analysisResp.quotaBlocked) {
            job.notes.push(`${destination.name}: Daily Gemini video analysis quota reached.`);
            break;
          }

          if (!analysisResp.ok) {
            job.failedAnalyses += 1;
            job.notes.push(
              `${destination.name} (${candidate.youtubeVideoId}): ${analysisResp.errorMessage || 'Analysis failed'}`
            );
            continue;
          }

          job.geminiCallsUsed += 1;
          job.videosAnalyzed += 1;

          if (analysisResp.rejectedAsIrrelevant) {
            job.rejectedIrrelevant += 1;
            continue;
          }

          if (analysisResp.analysisResult) {
            const pub = publishDestinationInsight({
              destination,
              candidate,
              analysis: analysisResp.analysisResult,
              store: this.store,
            });
            if (pub.published) {
              job.insightsPublished += 1;
            } else if (pub.duplicateSkipped) {
              job.duplicatesSkipped += 1;
            }
          }
        }

        this.store.markDestinationRefreshed(destination.id, 'completed');
      }

      if (job.status === 'running') {
        if (job.failedAnalyses > 0 && job.insightsPublished === 0 && job.videosDiscovered === 0) {
          job.status = 'failed';
        } else if (job.failedAnalyses > 0) {
          job.status = 'partial';
        } else {
          job.status = 'completed';
        }
      }
    } catch (err) {
      job.status = 'failed';
      job.notes.push(err instanceof Error ? err.message : 'Unexpected pipeline error');
    } finally {
      job.finishedAtIso = new Date().toISOString();
      this.isRunningJob = false;
      this.store.recordJob(job);
      // Schedule next refresh timestamp
      const state = this.store.getState();
      if (state.scheduler.enabled) {
        state.scheduler.nextScheduledRefreshIso = new Date(
          Date.now() + Math.max(15, state.scheduler.intervalMinutes) * 60 * 1000
        ).toISOString();
        this.store.save();
      }
    }

    return job;
  }

  /**
   * Runs one scheduled refresh tick selecting up to 2 due destinations (pilot / high-traffic / rotating).
   */
  public async runScheduledTick(): Promise<VideoDiscoveryJobRecord> {
    const dueDestinations = selectDestinationsDueForRefresh(this.store, 2);
    if (dueDestinations.length === 0) {
      const job: VideoDiscoveryJobRecord = {
        jobId: `job-${Date.now()}-idle`,
        triggerType: 'scheduled',
        destinationIds: [],
        destinationNames: [],
        startedAtIso: new Date().toISOString(),
        finishedAtIso: new Date().toISOString(),
        status: 'completed',
        videosDiscovered: 0,
        newVideosQueued: 0,
        duplicatesSkipped: 0,
        rejectedIrrelevant: 0,
        videosAnalyzed: 0,
        insightsPublished: 0,
        failedAnalyses: 0,
        youtubeQuotaUnitsUsed: 0,
        geminiCallsUsed: 0,
        notes: ['All destinations are currently fresh within their refresh cadence window.'],
      };
      this.store.recordJob(job);
      return job;
    }

    return this.runPipelineForDestinations({
      destinations: dueDestinations,
      triggerType: 'scheduled',
      maxVideosPerDestination: 5,
      maxAnalysesPerDestination: 2,
    });
  }

  /**
   * Runs Gemini video understanding + classification + publishing for a specific public YouTube video ID.
   */
  public async analyzeAndPublishSingleVideo(params: {
    destinationId: string;
    youtubeVideoId: string;
  }): Promise<{
    ok: boolean;
    job: VideoDiscoveryJobRecord;
    insight?: DestinationInsightRecord;
    errorMessage?: string;
  }> {
    const destination = getCatalogDestinationById(params.destinationId);
    const cleanVid = params.youtubeVideoId.trim();
    const job: VideoDiscoveryJobRecord = {
      jobId: `job-single-${Date.now()}`,
      triggerType: 'single_video',
      destinationIds: destination ? [destination.id] : [params.destinationId],
      destinationNames: destination ? [destination.name] : [params.destinationId],
      startedAtIso: new Date().toISOString(),
      finishedAtIso: null,
      status: 'running',
      videosDiscovered: 0,
      newVideosQueued: 0,
      duplicatesSkipped: 0,
      rejectedIrrelevant: 0,
      videosAnalyzed: 0,
      insightsPublished: 0,
      failedAnalyses: 0,
      youtubeQuotaUnitsUsed: 0,
      geminiCallsUsed: 0,
      notes: [],
    };

    if (!destination) {
      job.status = 'failed';
      job.finishedAtIso = new Date().toISOString();
      job.notes.push(`Unknown destinationId "${params.destinationId}".`);
      this.store.recordJob(job);
      return { ok: false, job, errorMessage: 'Unknown destination ID.' };
    }

    if (!isValidYouTubeVideoId(cleanVid)) {
      job.status = 'failed';
      job.finishedAtIso = new Date().toISOString();
      job.notes.push('Invalid 11-character YouTube video ID.');
      this.store.recordJob(job);
      return { ok: false, job, errorMessage: 'Invalid YouTube video ID.' };
    }

    // Prevent duplicate publication of same video for the same destination
    const existingInsight = this.store
      .getState()
      .destination_insights.find(
        (i) => i.destinationId === destination.id && i.youtubeVideoId === cleanVid
      );
    if (existingInsight) {
      job.status = 'completed';
      job.duplicatesSkipped = 1;
      job.finishedAtIso = new Date().toISOString();
      job.notes.push('Video is already analyzed and published for this destination.');
      this.store.recordJob(job);
      return { ok: true, job, insight: existingInsight };
    }

    const metaResult = await fetchSingleVideoMetadata({
      destination,
      youtubeVideoId: cleanVid,
      store: this.store,
    });
    job.youtubeQuotaUnitsUsed += metaResult.quotaSpent;

    if (!metaResult.candidate) {
      job.status = 'failed';
      job.failedAnalyses = 1;
      job.finishedAtIso = new Date().toISOString();
      job.notes.push(metaResult.error || 'Could not retrieve video metadata.');
      this.store.recordJob(job);
      return { ok: false, job, errorMessage: metaResult.error };
    }

    job.videosDiscovered = 1;
    job.newVideosQueued = 1;
    this.store.upsertCandidate(metaResult.candidate);

    if (!metaResult.candidate.embeddable) {
      job.status = 'completed';
      job.rejectedIrrelevant = 1;
      job.finishedAtIso = new Date().toISOString();
      job.notes.push('Rejected: video owner disabled embedding.');
      this.store.recordJob(job);
      return { ok: false, job, errorMessage: 'Video embedding is disabled by the creator.' };
    }

    const analysisResp = await analyzeYouTubeVideoWithGemini({
      destination,
      candidate: metaResult.candidate,
      store: this.store,
    });

    if (!analysisResp.ok) {
      job.status = 'failed';
      job.failedAnalyses = 1;
      job.finishedAtIso = new Date().toISOString();
      job.notes.push(analysisResp.errorMessage || 'Gemini video analysis failed.');
      this.store.recordJob(job);
      return { ok: false, job, errorMessage: analysisResp.errorMessage };
    }

    job.geminiCallsUsed = 1;
    job.videosAnalyzed = 1;

    if (analysisResp.rejectedAsIrrelevant) {
      job.status = 'completed';
      job.rejectedIrrelevant = 1;
      job.finishedAtIso = new Date().toISOString();
      job.notes.push(`Gemini determined this video is not about ${destination.name}.`);
      this.store.recordJob(job);
      return { ok: true, job };
    }

    if (analysisResp.analysisResult) {
      const pub = publishDestinationInsight({
        destination,
        candidate: metaResult.candidate,
        analysis: analysisResp.analysisResult,
        store: this.store,
      });
      if (pub.published) job.insightsPublished = 1;
      if (pub.duplicateSkipped) job.duplicatesSkipped = 1;
      job.status = 'completed';
      job.finishedAtIso = new Date().toISOString();
      this.store.markDestinationRefreshed(destination.id, 'completed');
      this.store.recordJob(job);
      return { ok: true, job, insight: pub.insight };
    }

    job.status = 'failed';
    job.finishedAtIso = new Date().toISOString();
    this.store.recordJob(job);
    return { ok: false, job, errorMessage: 'Analysis returned no structured result.' };
  }

  public getMonitoringSnapshot(): VideoIntelligenceMonitoringSnapshot {
    const state = this.store.getState();
    const youtubeConfigured = isYouTubeApiConfigured();
    const geminiConfigured = isGeminiApiConfigured();

    const rejectedCount = state.youtube_video_candidates.filter(
      (c) => c.candidateStatus === 'rejected_irrelevant'
    ).length;

    const unverifiedCount = state.destination_insights.filter(
      (i) =>
        i.verificationStatus === 'unverified' ||
        i.requiresAuthoritativeCorroboration
    ).length;

    const failedAnalysisCount = state.video_analysis_results.filter(
      (r) => r.analysisStatus === 'failed'
    ).length;

    const completedAnalysisCount = state.video_analysis_results.filter(
      (r) => r.analysisStatus === 'completed'
    ).length;

    return {
      integrations: {
        youtubeConfigured,
        geminiConfigured,
        youtubeStatusMessage: youtubeConfigured
          ? 'YOUTUBE_API_KEY detected in server environment secrets (YouTube Data API v3 ready).'
          : 'Awaiting YOUTUBE_API_KEY in Settings > Secrets. Discovery stays safely paused until configured.',
        geminiStatusMessage: geminiConfigured
          ? 'GEMINI_API_KEY active on server (Gemini video understanding ready).'
          : 'Awaiting GEMINI_API_KEY in Settings > Secrets.',
      },
      metrics: {
        totalVideosDiscovered: state.youtube_video_candidates.length,
        totalVideosAnalyzed: completedAnalysisCount,
        publishedInsights: state.destination_insights.length,
        rejectedIrrelevantVideos: rejectedCount,
        unverifiedReports: unverifiedCount,
        failedAnalysisJobs: failedAnalysisCount,
        lastSuccessfulRefreshIso: state.scheduler.lastSuccessfulRefreshIso,
        nextScheduledRefreshIso: state.scheduler.nextScheduledRefreshIso,
      },
      quota: state.quota,
      scheduler: {
        enabled: state.scheduler.enabled,
        running: this.isRunningJob,
        intervalMinutes: state.scheduler.intervalMinutes,
        pilotDestinationIds: [...PILOT_DEEP_DESTINATION_IDS],
        rotatingCursorIndex: state.scheduler.rotatingCursorIndex,
        totalCatalogDestinations: INDIA_CATALOGUE_108.length,
      },
      recentJobs: state.video_discovery_jobs.slice(0, 20),
      recentCandidates: state.youtube_video_candidates.slice(0, 25),
      publishedInsightsList: state.destination_insights.slice(0, 30),
    };
  }
}

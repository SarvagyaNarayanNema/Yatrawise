import fs from 'fs';
import path from 'path';
import {
  INDIA_CATALOGUE_108,
  PILOT_DEEP_DESTINATION_IDS,
} from '../../src/data/indiaCatalogue108.ts';
import type {
  DailyQuotaCounters,
  DestinationInsightRecord,
  DestinationRefreshMeta,
  VideoAnalysisResultRecord,
  VideoDiscoveryJobRecord,
  YouTubeVideoCandidate,
} from '../../src/types/videoIntelligence.ts';

export interface VideoIntelligenceDatabaseState {
  schemaVersion: number;
  youtube_video_candidates: YouTubeVideoCandidate[];
  video_analysis_results: VideoAnalysisResultRecord[];
  destination_insights: DestinationInsightRecord[];
  video_discovery_jobs: VideoDiscoveryJobRecord[];
  destination_refresh_meta: Record<string, DestinationRefreshMeta>;
  quota: DailyQuotaCounters;
  scheduler: {
    enabled: boolean;
    intervalMinutes: number;
    rotatingCursorIndex: number;
    lastSuccessfulRefreshIso: string | null;
    nextScheduledRefreshIso: string | null;
  };
}

const DATA_DIR = path.resolve(process.cwd(), '.yatra-wise-data');
const STORE_PATH = path.resolve(DATA_DIR, 'video-intelligence-store.json');

// Conservative default daily safety budget inside YouTube Data API v3's 10,000 unit/day default quota
export const DEFAULT_YOUTUBE_DAILY_QUOTA_LIMIT = 2000;
export const DEFAULT_GEMINI_DAILY_ANALYSIS_LIMIT = 40;

export function getUtcDateKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function createInitialState(): VideoIntelligenceDatabaseState {
  const pilotSet = new Set<string>(PILOT_DEEP_DESTINATION_IDS);
  const refreshMeta: Record<string, DestinationRefreshMeta> = {};

  for (const dest of INDIA_CATALOGUE_108) {
    refreshMeta[dest.id] = {
      destinationId: dest.id,
      priorityTier: pilotSet.has(dest.id) ? 'pilot' : 'rotating',
      viewCount: 0,
      lastRefreshedAtIso: null,
      nextEligibleRefreshAtIso: null,
      lastRefreshStatus: 'pending_initial_refresh',
      publishedInsightsCount: 0,
    };
  }

  return {
    schemaVersion: 1,
    youtube_video_candidates: [],
    video_analysis_results: [],
    destination_insights: [],
    video_discovery_jobs: [],
    destination_refresh_meta: refreshMeta,
    quota: {
      dateKey: getUtcDateKey(),
      youtubeUnitsUsed: 0,
      youtubeDailyLimit: DEFAULT_YOUTUBE_DAILY_QUOTA_LIMIT,
      youtubeSearchCalls: 0,
      youtubeVideoDetailCalls: 0,
      geminiVideoAnalyses: 0,
      geminiDailyLimit: DEFAULT_GEMINI_DAILY_ANALYSIS_LIMIT,
      geminiEstimatedTokens: 0,
    },
    scheduler: {
      enabled: true,
      intervalMinutes: 60,
      rotatingCursorIndex: 0,
      lastSuccessfulRefreshIso: null,
      nextScheduledRefreshIso: null,
    },
  };
}

export class VideoIntelligenceStore {
  private state: VideoIntelligenceDatabaseState;
  private persistToDisk: boolean;
  private filePath: string;

  constructor(options?: { persistToDisk?: boolean; filePath?: string }) {
    this.persistToDisk = options?.persistToDisk ?? true;
    const requestedPath = options?.filePath ? path.resolve(options.filePath) : STORE_PATH;
    // Enforce strict directory confinement when using default store path
    if (!options?.filePath && !requestedPath.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid store path confinement');
    }
    this.filePath = requestedPath;
    this.state = this.load();
    this.rolloverQuotaIfNeeded();
  }

  private load(): VideoIntelligenceDatabaseState {
    const initial = createInitialState();
    if (!this.persistToDisk) return initial;

    try {
      if (!fs.existsSync(this.filePath)) {
        return initial;
      }
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<VideoIntelligenceDatabaseState>;
      const mergedMeta: Record<string, DestinationRefreshMeta> = {
        ...initial.destination_refresh_meta,
        ...(parsed.destination_refresh_meta ?? {}),
      };
      return {
        ...initial,
        ...parsed,
        youtube_video_candidates: Array.isArray(parsed.youtube_video_candidates)
          ? parsed.youtube_video_candidates
          : [],
        video_analysis_results: Array.isArray(parsed.video_analysis_results)
          ? parsed.video_analysis_results
          : [],
        destination_insights: Array.isArray(parsed.destination_insights)
          ? parsed.destination_insights
          : [],
        video_discovery_jobs: Array.isArray(parsed.video_discovery_jobs)
          ? parsed.video_discovery_jobs
          : [],
        destination_refresh_meta: mergedMeta,
        quota: {
          ...initial.quota,
          ...(parsed.quota ?? {}),
        },
        scheduler: {
          ...initial.scheduler,
          ...(parsed.scheduler ?? {}),
        },
      };
    } catch {
      return initial;
    }
  }

  public save(): void {
    if (!this.persistToDisk) return;
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf-8');
      fs.renameSync(tmpPath, this.filePath);
    } catch (err) {
      console.error('Failed to persist video intelligence store:', err instanceof Error ? err.message : err);
    }
  }

  public rolloverQuotaIfNeeded(now: Date = new Date()): void {
    const today = getUtcDateKey(now);
    if (this.state.quota.dateKey !== today) {
      this.state.quota = {
        dateKey: today,
        youtubeUnitsUsed: 0,
        youtubeDailyLimit: this.state.quota.youtubeDailyLimit || DEFAULT_YOUTUBE_DAILY_QUOTA_LIMIT,
        youtubeSearchCalls: 0,
        youtubeVideoDetailCalls: 0,
        geminiVideoAnalyses: 0,
        geminiDailyLimit: this.state.quota.geminiDailyLimit || DEFAULT_GEMINI_DAILY_ANALYSIS_LIMIT,
        geminiEstimatedTokens: 0,
      };
      this.save();
    }
  }

  public getState(): VideoIntelligenceDatabaseState {
    this.rolloverQuotaIfNeeded();
    return this.state;
  }

  public canSpendYouTubeQuota(units: number): boolean {
    this.rolloverQuotaIfNeeded();
    return this.state.quota.youtubeUnitsUsed + units <= this.state.quota.youtubeDailyLimit;
  }

  public recordYouTubeQuota(units: number, kind: 'search' | 'videos'): void {
    this.rolloverQuotaIfNeeded();
    this.state.quota.youtubeUnitsUsed += units;
    if (kind === 'search') this.state.quota.youtubeSearchCalls += 1;
    if (kind === 'videos') this.state.quota.youtubeVideoDetailCalls += 1;
    this.save();
  }

  public canRunGeminiAnalysis(): boolean {
    this.rolloverQuotaIfNeeded();
    return this.state.quota.geminiVideoAnalyses < this.state.quota.geminiDailyLimit;
  }

  public recordGeminiUsage(estimatedTokens = 0): void {
    this.rolloverQuotaIfNeeded();
    this.state.quota.geminiVideoAnalyses += 1;
    this.state.quota.geminiEstimatedTokens += Math.max(0, Math.round(estimatedTokens));
    this.save();
  }

  public hasVideoForDestination(destinationId: string, youtubeVideoId: string): boolean {
    return this.state.youtube_video_candidates.some(
      (c) => c.destinationId === destinationId && c.youtubeVideoId === youtubeVideoId
    );
  }

  public getCandidate(destinationId: string, youtubeVideoId: string): YouTubeVideoCandidate | undefined {
    return this.state.youtube_video_candidates.find(
      (c) => c.destinationId === destinationId && c.youtubeVideoId === youtubeVideoId
    );
  }

  public upsertCandidate(candidate: YouTubeVideoCandidate): void {
    const idx = this.state.youtube_video_candidates.findIndex(
      (c) => c.candidateId === candidate.candidateId
    );
    if (idx >= 0) {
      this.state.youtube_video_candidates[idx] = candidate;
    } else {
      this.state.youtube_video_candidates.unshift(candidate);
      if (this.state.youtube_video_candidates.length > 600) {
        this.state.youtube_video_candidates = this.state.youtube_video_candidates.slice(0, 600);
      }
    }
    this.save();
  }

  public upsertAnalysisResult(result: VideoAnalysisResultRecord): void {
    const idx = this.state.video_analysis_results.findIndex(
      (r) => r.analysisId === result.analysisId
    );
    if (idx >= 0) {
      this.state.video_analysis_results[idx] = result;
    } else {
      this.state.video_analysis_results.unshift(result);
      if (this.state.video_analysis_results.length > 400) {
        this.state.video_analysis_results = this.state.video_analysis_results.slice(0, 400);
      }
    }
    this.save();
  }

  public upsertInsight(insight: DestinationInsightRecord): void {
    const idx = this.state.destination_insights.findIndex(
      (i) => i.destinationId === insight.destinationId && i.youtubeVideoId === insight.youtubeVideoId
    );
    if (idx >= 0) {
      this.state.destination_insights[idx] = insight;
    } else {
      this.state.destination_insights.unshift(insight);
    }

    const meta = this.ensureDestinationMeta(insight.destinationId);
    meta.publishedInsightsCount = this.state.destination_insights.filter(
      (i) => i.destinationId === insight.destinationId
    ).length;
    this.save();
  }

  public getInsightsForDestination(destinationId: string): DestinationInsightRecord[] {
    return this.state.destination_insights
      .filter((i) => i.destinationId === destinationId)
      .sort((a, b) => b.youtubePublicationDate.localeCompare(a.youtubePublicationDate));
  }

  public recordJob(job: VideoDiscoveryJobRecord): void {
    const idx = this.state.video_discovery_jobs.findIndex((j) => j.jobId === job.jobId);
    if (idx >= 0) {
      this.state.video_discovery_jobs[idx] = job;
    } else {
      this.state.video_discovery_jobs.unshift(job);
      if (this.state.video_discovery_jobs.length > 100) {
        this.state.video_discovery_jobs = this.state.video_discovery_jobs.slice(0, 100);
      }
    }
    if (job.status === 'completed' || job.status === 'partial') {
      this.state.scheduler.lastSuccessfulRefreshIso = job.finishedAtIso || new Date().toISOString();
    }
    this.save();
  }

  public ensureDestinationMeta(destinationId: string): DestinationRefreshMeta {
    if (!this.state.destination_refresh_meta[destinationId]) {
      const isPilot = (PILOT_DEEP_DESTINATION_IDS as readonly string[]).includes(destinationId);
      this.state.destination_refresh_meta[destinationId] = {
        destinationId,
        priorityTier: isPilot ? 'pilot' : 'rotating',
        viewCount: 0,
        lastRefreshedAtIso: null,
        nextEligibleRefreshAtIso: null,
        lastRefreshStatus: 'pending_initial_refresh',
        publishedInsightsCount: 0,
      };
    }
    return this.state.destination_refresh_meta[destinationId];
  }

  public incrementDestinationView(destinationId: string): DestinationRefreshMeta {
    const meta = this.ensureDestinationMeta(destinationId);
    meta.viewCount += 1;
    if (meta.priorityTier === 'rotating' && meta.viewCount >= 5) {
      meta.priorityTier = 'high_traffic';
    }
    this.save();
    return meta;
  }

  public markDestinationRefreshed(
    destinationId: string,
    statusLabel: string,
    now: Date = new Date()
  ): void {
    const meta = this.ensureDestinationMeta(destinationId);
    meta.lastRefreshedAtIso = now.toISOString();
    meta.lastRefreshStatus = statusLabel;
    // Pilot destinations refresh every 12h, high-traffic every 24h, rotating every 72h
    const cadenceHours =
      meta.priorityTier === 'pilot' ? 12 : meta.priorityTier === 'high_traffic' ? 24 : 72;
    meta.nextEligibleRefreshAtIso = new Date(
      now.getTime() + cadenceHours * 3600 * 1000
    ).toISOString();
    meta.publishedInsightsCount = this.state.destination_insights.filter(
      (i) => i.destinationId === destinationId
    ).length;
    this.save();
  }
}

let singletonStore: VideoIntelligenceStore | null = null;

export function getVideoIntelligenceStore(): VideoIntelligenceStore {
  if (!singletonStore) {
    singletonStore = new VideoIntelligenceStore({ persistToDisk: true });
  }
  return singletonStore;
}

import {
  DestinationInsightRecord,
  DestinationVideoIntelligencePayload,
  VideoDiscoveryJobRecord,
  VideoIntelligenceMonitoringSnapshot,
} from '../types/videoIntelligence';

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const message =
      (typeof data.message === 'string' && data.message) ||
      (typeof data.errorMessage === 'string' && data.errorMessage) ||
      (typeof data.error === 'string' && data.error) ||
      `Request failed with HTTP ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export async function fetchVideoIntelStatus(): Promise<VideoIntelligenceMonitoringSnapshot> {
  const res = await fetch('/api/video-intel/status');
  return parseJsonResponse<VideoIntelligenceMonitoringSnapshot>(res);
}

export async function fetchDestinationVideoIntelligence(
  destinationId: string,
  trackView = true
): Promise<DestinationVideoIntelligencePayload> {
  const qs = trackView ? '?trackView=1' : '';
  const res = await fetch(
    `/api/video-intel/destinations/${encodeURIComponent(destinationId)}${qs}`
  );
  return parseJsonResponse<DestinationVideoIntelligencePayload>(res);
}

export async function triggerManualVideoRefresh(params: {
  destinationId: string;
  maxAnalyses?: number;
  force?: boolean;
}): Promise<{
  job: VideoDiscoveryJobRecord;
  snapshot: VideoIntelligenceMonitoringSnapshot;
  payload: DestinationVideoIntelligencePayload;
}> {
  const res = await fetch('/api/video-intel/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const parsed = await parseJsonResponse<{
    job: VideoDiscoveryJobRecord;
    snapshot: VideoIntelligenceMonitoringSnapshot;
  }>(res);
  const payload = await fetchDestinationVideoIntelligence(params.destinationId, false);
  return {
    job: parsed.job,
    snapshot: parsed.snapshot,
    payload,
  };
}

export async function analyzePublicYouTubeUrl(params: {
  destinationId: string;
  youtubeUrlOrId: string;
}): Promise<{
  ok: boolean;
  job: VideoDiscoveryJobRecord;
  insight: DestinationInsightRecord | null;
  snapshot: VideoIntelligenceMonitoringSnapshot;
  payload: DestinationVideoIntelligencePayload;
}> {
  const res = await fetch('/api/video-intel/analyze-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      destinationId: params.destinationId,
      videoUrlOrId: params.youtubeUrlOrId,
    }),
  });
  const parsed = await parseJsonResponse<{
    ok: boolean;
    job: VideoDiscoveryJobRecord;
    insight: DestinationInsightRecord | null;
    snapshot: VideoIntelligenceMonitoringSnapshot;
  }>(res);
  const payload = await fetchDestinationVideoIntelligence(params.destinationId, false);
  return {
    ...parsed,
    payload,
  };
}

export async function triggerScheduledTick(maxDestinations = 2): Promise<{
  job: VideoDiscoveryJobRecord | null;
  status: VideoIntelligenceMonitoringSnapshot;
}> {
  const res = await fetch('/api/video-intel/scheduler/tick', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ maxDestinations }),
  });
  const parsed = await parseJsonResponse<{
    job: VideoDiscoveryJobRecord | null;
    snapshot: VideoIntelligenceMonitoringSnapshot;
  }>(res);
  return {
    job: parsed.job,
    status: parsed.snapshot,
  };
}

export async function updateVideoSchedulerConfig(params: {
  enabled?: boolean;
  intervalMinutes?: number;
}): Promise<VideoIntelligenceMonitoringSnapshot> {
  const res = await fetch('/api/video-intel/scheduler/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const parsed = await parseJsonResponse<{
    ok: boolean;
    snapshot: VideoIntelligenceMonitoringSnapshot;
  }>(res);
  return parsed.snapshot;
}

export async function corroborateInsightClaim(params: {
  insightId: string;
  claimId: string;
  sourceName: string;
  sourceUrl: string;
}): Promise<{
  insight: DestinationInsightRecord;
  snapshot: VideoIntelligenceMonitoringSnapshot;
}> {
  const res = await fetch(
    `/api/video-intel/insights/${encodeURIComponent(params.insightId)}/corroborate`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        claimId: params.claimId,
        authoritativeSourceName: params.sourceName,
        authoritativeSourceUrl: params.sourceUrl,
      }),
    }
  );
  return parseJsonResponse<{
    insight: DestinationInsightRecord;
    snapshot: VideoIntelligenceMonitoringSnapshot;
  }>(res);
}

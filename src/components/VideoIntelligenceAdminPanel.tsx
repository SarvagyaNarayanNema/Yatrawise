import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Youtube,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getAllDestinations } from '../services/catalogueService';
import {
  analyzePublicYouTubeUrl,
  corroborateInsightClaim,
  fetchVideoIntelStatus,
  triggerManualVideoRefresh,
  triggerScheduledTick,
  updateVideoSchedulerConfig,
} from '../services/videoIntelligenceClient';
import {
  EXPERIENCE_CLASSIFICATION_LABELS,
  VERIFICATION_LABEL_TEXT,
  VideoIntelligenceMonitoringSnapshot,
} from '../types/videoIntelligence';

interface VideoIntelligenceAdminPanelProps {
  onOpenDestination: (destinationId: string) => void;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Not yet run';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function VideoIntelligenceAdminPanel({
  onOpenDestination,
}: VideoIntelligenceAdminPanelProps) {
  const [snapshot, setSnapshot] = useState<VideoIntelligenceMonitoringSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Controlled manual refresh form
  const [selectedDestinationId, setSelectedDestinationId] = useState('rj-jaipur');
  const [maxAnalyses, setMaxAnalyses] = useState(1);

  // Direct public YouTube URL Gemini analysis tester
  const [urlDestinationId, setUrlDestinationId] = useState('rj-jaipur');
  const [youtubeUrlInput, setYoutubeUrlInput] = useState('');

  // Authoritative safety claim corroboration state
  const [corroboratingTarget, setCorroboratingTarget] = useState<{
    insightId: string;
    claimId: string;
    summary: string;
  } | null>(null);
  const [corroborationSourceName, setCorroborationSourceName] = useState('');
  const [corroborationSourceUrl, setCorroborationSourceUrl] = useState('');

  const allDestinations = useMemo(() => getAllDestinations(), []);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchVideoIntelStatus();
      setSnapshot(data);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load Video Intelligence monitoring status.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const pilotSet = useMemo(
    () => new Set(snapshot?.scheduler.pilotDestinationIds ?? []),
    [snapshot]
  );

  const pilotDestinations = useMemo(
    () => allDestinations.filter((d) => pilotSet.has(d.id)),
    [allDestinations, pilotSet]
  );

  const remainingDestinations = useMemo(
    () => allDestinations.filter((d) => !pilotSet.has(d.id)),
    [allDestinations, pilotSet]
  );

  const handleManualRefresh = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('manual_refresh');
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const res = await triggerManualVideoRefresh({
        destinationId: selectedDestinationId,
        maxAnalyses,
        force: true,
      });
      setStatusMessage(
        `Manual refresh (${res.job.status}): ${res.job.videosDiscovered} discovered, ${res.job.videosAnalyzed} analysed, ${res.job.insightsPublished} published. ${
          res.job.notes[0] ?? ''
        }`
      );
      await loadSnapshot();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Manual refresh failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAnalyzeSingleUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!youtubeUrlInput.trim()) return;
    setBusyAction('analyze_url');
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const res = await analyzePublicYouTubeUrl({
        destinationId: urlDestinationId,
        youtubeUrlOrId: youtubeUrlInput.trim(),
      });
      setStatusMessage(
        res.insight
          ? `Gemini analysed "${res.insight.title}" and published ${res.insight.claims.length} timestamped claim(s) as ${EXPERIENCE_CLASSIFICATION_LABELS[res.insight.overallClassification]} (${VERIFICATION_LABEL_TEXT[res.insight.verificationStatus]}).`
          : `Analysis finished (${res.job.status}): ${res.job.notes.join(' ')}`
      );
      setYoutubeUrlInput('');
      await loadSnapshot();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Single-URL Gemini analysis failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleScheduledTick = async () => {
    setBusyAction('tick');
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const res = await triggerScheduledTick(2);
      setSnapshot(res.status);
      setStatusMessage(
        res.job
          ? `Scheduled tick (${res.job.status}): processed ${res.job.destinationNames.join(', ') || 'queue'}. ${res.job.notes[0] ?? ''}`
          : 'No destinations currently due for refresh.'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Scheduled tick failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleScheduler = async () => {
    if (!snapshot) return;
    setBusyAction('toggle');
    setErrorMessage(null);
    try {
      const updated = await updateVideoSchedulerConfig({
        enabled: !snapshot.scheduler.enabled,
      });
      setSnapshot(updated);
      setStatusMessage(
        updated.scheduler.enabled
          ? 'Automated background video refresh scheduler resumed.'
          : 'Automated background video refresh scheduler paused.'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update scheduler.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitCorroboration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!corroboratingTarget) return;
    setBusyAction('corroborate');
    setErrorMessage(null);
    try {
      await corroborateInsightClaim({
        insightId: corroboratingTarget.insightId,
        claimId: corroboratingTarget.claimId,
        sourceName: corroborationSourceName.trim(),
        sourceUrl: corroborationSourceUrl.trim(),
      });
      setStatusMessage(
        `Authoritative corroboration recorded from ${corroborationSourceName.trim()}. Claim upgraded to Officially confirmed.`
      );
      setCorroboratingTarget(null);
      setCorroborationSourceName('');
      setCorroborationSourceUrl('');
      await loadSnapshot();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Corroboration failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const youtubeQuotaPct = snapshot
    ? Math.min(
        100,
        Math.round(
          (snapshot.quota.youtubeUnitsUsed / Math.max(1, snapshot.quota.youtubeDailyLimit)) * 100
        )
      )
    : 0;

  const geminiQuotaPct = snapshot
    ? Math.min(
        100,
        Math.round(
          (snapshot.quota.geminiVideoAnalyses / Math.max(1, snapshot.quota.geminiDailyLimit)) * 100
        )
      )
    : 0;

  return (
    <div className="space-y-6">
      {/* Live Integration Health Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E2DFD6] rounded-xl p-5 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#858C86] flex items-center gap-1.5">
              <Youtube className="w-4 h-4 text-[#A84F2D]" />
              YouTube Data API v3 (Server Secret)
            </p>
            <p className="font-serif text-xl text-[#183B35]">
              {snapshot?.integrations.youtubeConfigured
                ? 'Connected (YOUTUBE_API_KEY active)'
                : 'Awaiting YOUTUBE_API_KEY in Settings > Secrets'}
            </p>
            <p className="text-xs text-[#5A635E] leading-relaxed">
              {snapshot?.integrations.youtubeStatusMessage ?? 'Checking server configuration…'}
            </p>
          </div>
          <span
            className={`px-2.5 py-1 text-[11px] font-mono rounded-md border shrink-0 ${
              snapshot?.integrations.youtubeConfigured
                ? 'bg-[#EEF3EF] text-[#183B35] border-[#183B35]/25'
                : 'bg-[#FDF6F3] text-[#94391D] border-[#D77B55]/35'
            }`}
          >
            {snapshot?.integrations.youtubeConfigured ? 'LIVE' : 'MISSING'}
          </span>
        </div>

        <div className="bg-white border border-[#E2DFD6] rounded-xl p-5 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#858C86] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#183B35]" />
              Gemini Video Understanding (Server Secret)
            </p>
            <p className="font-serif text-xl text-[#183B35]">
              {snapshot?.integrations.geminiConfigured
                ? 'Connected (GEMINI_API_KEY active)'
                : 'Awaiting GEMINI_API_KEY'}
            </p>
            <p className="text-xs text-[#5A635E] leading-relaxed">
              {snapshot?.integrations.geminiStatusMessage ?? 'Checking server configuration…'}
            </p>
          </div>
          <span
            className={`px-2.5 py-1 text-[11px] font-mono rounded-md border shrink-0 ${
              snapshot?.integrations.geminiConfigured
                ? 'bg-[#EEF3EF] text-[#183B35] border-[#183B35]/25'
                : 'bg-[#FDF6F3] text-[#94391D] border-[#D77B55]/35'
            }`}
          >
            {snapshot?.integrations.geminiConfigured ? 'LIVE' : 'MISSING'}
          </span>
        </div>
      </div>

      {/* Feedback banners */}
      {errorMessage && (
        <div className="p-4 bg-[#FDF6F3] border border-[#D77B55]/35 rounded-xl text-xs text-[#94391D] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}
      {statusMessage && (
        <div className="p-4 bg-[#EEF3EF] border border-[#183B35]/20 rounded-xl text-xs text-[#183B35] flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* 10 Required Monitoring KPIs */}
      <section className="bg-white border border-[#E2DFD6] rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#858C86] flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" />
              Automated Pipeline Observability · 108 Indian Destinations
            </p>
            <h2 className="font-serif text-2xl text-[#183B35] mt-0.5">
              Discovery, analysis &amp; quota metrics
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadSnapshot()}
              disabled={loading}
              className="px-3 py-2 text-xs font-medium border border-[#E2DFD6] bg-[#F7F6F2] text-[#183B35] rounded-lg hover:border-[#183B35]/35 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Reload metrics
            </button>
            <button
              type="button"
              onClick={() => void handleToggleScheduler()}
              disabled={busyAction !== null || !snapshot}
              className="px-3 py-2 text-xs font-medium border border-[#E2DFD6] bg-white text-[#183B35] rounded-lg hover:bg-[#EEF3EF] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {snapshot?.scheduler.enabled ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  Pause scheduler
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Resume scheduler
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleScheduledTick()}
              disabled={busyAction !== null}
              className="px-3.5 py-2 text-xs font-medium bg-[#183B35] text-white rounded-lg hover:bg-[#112B26] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5" />
              {busyAction === 'tick' ? 'Running cycle…' : 'Run scheduled cycle now'}
            </button>
          </div>
        </div>

        {/* 8 Counter & Schedule KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          {[
            {
              label: 'Total videos discovered',
              value: snapshot?.metrics.totalVideosDiscovered ?? 0,
            },
            {
              label: 'Total videos analysed',
              value: snapshot?.metrics.totalVideosAnalyzed ?? 0,
            },
            {
              label: 'Published insights',
              value: snapshot?.metrics.publishedInsights ?? 0,
            },
            {
              label: 'Rejected irrelevant',
              value: snapshot?.metrics.rejectedIrrelevantVideos ?? 0,
            },
            {
              label: 'Unverified reports',
              value: snapshot?.metrics.unverifiedReports ?? 0,
            },
            {
              label: 'Failed analysis jobs',
              value: snapshot?.metrics.failedAnalysisJobs ?? 0,
            },
            {
              label: 'Last successful refresh',
              value: formatDateTime(snapshot?.metrics.lastSuccessfulRefreshIso),
              isText: true,
            },
            {
              label: 'Next scheduled refresh',
              value: snapshot?.scheduler.enabled
                ? formatDateTime(snapshot?.metrics.nextScheduledRefreshIso)
                : 'Paused',
              isText: true,
            },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="p-4 bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg space-y-1"
            >
              <p className="text-[11px] text-[#5A635E]">{kpi.label}</p>
              <p
                className={`font-mono tabular-nums text-[#183B35] font-semibold ${
                  kpi.isText ? 'text-xs' : 'text-2xl'
                }`}
              >
                {kpi.value}
              </p>
            </div>
          ))}
        </div>

        {/* KPIs 9 & 10: YouTube API Quota Usage & Gemini Processing Usage */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="p-4 bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#183B35]">YouTube Data API daily quota usage</span>
              <span className="font-mono tabular-nums text-[#222A27]">
                {snapshot?.quota.youtubeUnitsUsed ?? 0} / {snapshot?.quota.youtubeDailyLimit ?? 2000}{' '}
                units ({youtubeQuotaPct}%)
              </span>
            </div>
            <div className="w-full h-2 bg-[#E2DFD6] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  youtubeQuotaPct > 85 ? 'bg-[#D77B55]' : 'bg-[#183B35]'
                }`}
                style={{ width: `${youtubeQuotaPct}%` }}
              />
            </div>
            <p className="text-[11px] text-[#5A635E] font-mono">
              UTC {snapshot?.quota.dateKey ?? '—'} · search.list:{' '}
              {snapshot?.quota.youtubeSearchCalls ?? 0} · videos.list:{' '}
              {snapshot?.quota.youtubeVideoDetailCalls ?? 0}
            </p>
          </div>

          <div className="p-4 bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#183B35]">Gemini video processing usage</span>
              <span className="font-mono tabular-nums text-[#222A27]">
                {snapshot?.quota.geminiVideoAnalyses ?? 0} /{' '}
                {snapshot?.quota.geminiDailyLimit ?? 40} analyses ({geminiQuotaPct}%)
              </span>
            </div>
            <div className="w-full h-2 bg-[#E2DFD6] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  geminiQuotaPct > 85 ? 'bg-[#D77B55]' : 'bg-[#183B35]'
                }`}
                style={{ width: `${geminiQuotaPct}%` }}
              />
            </div>
            <p className="text-[11px] text-[#5A635E] font-mono">
              Est. tokens today: {(snapshot?.quota.geminiEstimatedTokens ?? 0).toLocaleString('en-IN')}{' '}
              · Rotating cursor: {snapshot?.scheduler.rotatingCursorIndex ?? 0} /{' '}
              {snapshot?.scheduler.totalCatalogDestinations ?? 108}
            </p>
          </div>
        </div>
      </section>

      {/* Controlled Manual Refresh Fallback + Direct Public URL Gemini Test */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleManualRefresh}
          className="bg-white border border-[#E2DFD6] rounded-xl p-6 space-y-4"
        >
          <div>
            <p className="text-xs font-medium text-[#858C86]">Controlled Manual Fallback</p>
            <h3 className="font-serif text-2xl text-[#183B35] mt-0.5">
              Refresh a specific destination
            </h3>
            <p className="text-xs text-[#5A635E] mt-1 leading-relaxed">
              Runs YouTube Data API v3 discovery (search.list + videos.list), deduplication,
              relevance filtering, Gemini video understanding, classification, and automatic
              publishing.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#222A27] mb-1">
                Target Destination (All 108)
              </label>
              <select
                value={selectedDestinationId}
                onChange={(e) => setSelectedDestinationId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
              >
                <optgroup label="Pilot 6 Priority Destinations">
                  {pilotDestinations.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.state})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Remaining 102 India Catalogue Destinations">
                  {remainingDestinations.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.state})
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#222A27] mb-1">
                Max Gemini runs
              </label>
              <select
                value={maxAnalyses}
                onChange={(e) => setMaxAnalyses(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
              >
                <option value={1}>1 video</option>
                <option value={2}>2 videos</option>
                <option value={3}>3 videos</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={busyAction !== null}
            className="w-full py-2.5 bg-[#183B35] text-white text-xs font-medium rounded-lg hover:bg-[#112B26] disabled:opacity-60 cursor-pointer"
          >
            {busyAction === 'manual_refresh'
              ? 'Discovering & analysing…'
              : 'Run discovery & Gemini analysis'}
          </button>
        </form>

        <form
          onSubmit={handleAnalyzeSingleUrl}
          className="bg-white border border-[#E2DFD6] rounded-xl p-6 space-y-4"
        >
          <div>
            <p className="text-xs font-medium text-[#858C86]">Direct Gemini Video Understanding</p>
            <h3 className="font-serif text-2xl text-[#183B35] mt-0.5">
              Analyse a public YouTube video URL
            </h3>
            <p className="text-xs text-[#5A635E] mt-1 leading-relaxed">
              Submit any public YouTube destination travel video directly to Gemini for multimodal
              claim extraction, 5-category classification, and automatic destination publishing.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#222A27] mb-1">
                Assign to Destination
              </label>
              <select
                value={urlDestinationId}
                onChange={(e) => setUrlDestinationId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
              >
                {allDestinations.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.state})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#222A27] mb-1">
                Public YouTube URL or 11-char Video ID
              </label>
              <input
                type="text"
                required
                value={youtubeUrlInput}
                onChange={(e) => setYoutubeUrlInput(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="w-full px-3 py-2 text-xs font-mono bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busyAction !== null}
            className="w-full py-2.5 bg-[#183B35] text-white text-xs font-medium rounded-lg hover:bg-[#112B26] disabled:opacity-60 cursor-pointer"
          >
            {busyAction === 'analyze_url'
              ? 'Analysing video with Gemini…'
              : 'Analyse & publish insight'}
          </button>
        </form>
      </div>

      {/* Published Insights & Authoritative Safety Corroboration */}
      <section className="bg-white border border-[#E2DFD6] rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-[#858C86]">Destination Insights Store</p>
            <h3 className="font-serif text-2xl text-[#183B35] mt-0.5">
              Published insights ({snapshot?.publishedInsightsList.length ?? 0})
            </h3>
          </div>
        </div>

        {corroboratingTarget && (
          <form
            onSubmit={handleSubmitCorroboration}
            className="p-4 bg-[#EEF3EF] border border-[#183B35]/25 rounded-xl space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#183B35] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  Record Authoritative Corroboration
                </p>
                <p className="text-xs text-[#222A27] mt-0.5">{corroboratingTarget.summary}</p>
              </div>
              <button
                type="button"
                onClick={() => setCorroboratingTarget(null)}
                className="text-xs text-[#5A635E] underline cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={corroborationSourceName}
                onChange={(e) => setCorroborationSourceName(e.target.value)}
                placeholder="Official source (e.g., Himachal Traffic Police / IMD)"
                className="px-3 py-2 text-xs bg-white border border-[#E2DFD6] rounded-lg"
              />
              <input
                type="url"
                required
                value={corroborationSourceUrl}
                onChange={(e) => setCorroborationSourceUrl(e.target.value)}
                placeholder="https://official-advisory-url..."
                className="px-3 py-2 text-xs font-mono bg-white border border-[#E2DFD6] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={busyAction !== null}
              className="px-4 py-2 bg-[#183B35] text-white text-xs font-medium rounded-lg cursor-pointer"
            >
              Upgrade claim to Officially confirmed
            </button>
          </form>
        )}

        {!snapshot || snapshot.publishedInsightsList.length === 0 ? (
          <p className="text-xs text-[#5A635E]">
            No YouTube insights published yet. Run a destination refresh or analyse a public YouTube
            travel video above.
          </p>
        ) : (
          <div className="divide-y divide-[#E2DFD6]">
            {snapshot.publishedInsightsList.slice(0, 12).map((ins) => (
              <div
                key={ins.insightId}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => onOpenDestination(ins.destinationId)}
                      className="font-semibold text-[#183B35] hover:underline cursor-pointer"
                    >
                      {ins.destinationName}
                    </button>
                    <span className="text-[#858C86]">·</span>
                    <span className="text-[#5A635E]">
                      {EXPERIENCE_CLASSIFICATION_LABELS[ins.overallClassification]}
                    </span>
                    <span className="text-[#858C86]">·</span>
                    <span className="font-mono text-[11px] text-[#222A27]">
                      {VERIFICATION_LABEL_TEXT[ins.verificationStatus]}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#222A27]">{ins.title}</p>
                  <p className="text-xs text-[#5A635E]">
                    {ins.channelTitle} · {ins.claims.length} claim(s) · Published{' '}
                    {formatDateTime(ins.youtubePublicationDate)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {ins.claims
                    .filter((c) => c.isHighImpactSafetyClaim && !c.publishAsOfficialAlert)
                    .slice(0, 1)
                    .map((claim) => (
                      <button
                        key={claim.claimId}
                        type="button"
                        onClick={() =>
                          setCorroboratingTarget({
                            insightId: ins.insightId,
                            claimId: claim.claimId,
                            summary: claim.summary,
                          })
                        }
                        className="px-3 py-1.5 text-xs font-medium bg-[#FDF6F3] border border-[#D77B55]/35 text-[#94391D] rounded-lg cursor-pointer"
                      >
                        Corroborate safety claim
                      </button>
                    ))}
                  <button
                    type="button"
                    onClick={() => onOpenDestination(ins.destinationId)}
                    className="px-3 py-1.5 text-xs font-medium border border-[#E2DFD6] text-[#183B35] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                  >
                    View on page
                  </button>
                  <a
                    href={ins.youtubeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1.5 text-xs text-[#5A635E] hover:text-[#183B35] inline-flex items-center gap-1"
                  >
                    YouTube
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Discovery & Analysis Jobs Log */}
      <section className="bg-white border border-[#E2DFD6] rounded-xl p-6 space-y-4">
        <div>
          <p className="text-xs font-medium text-[#858C86]">Execution Audit Trail</p>
          <h3 className="font-serif text-2xl text-[#183B35] mt-0.5">
            Recent discovery &amp; analysis jobs ({snapshot?.recentJobs.length ?? 0})
          </h3>
        </div>

        {!snapshot || snapshot.recentJobs.length === 0 ? (
          <p className="text-xs text-[#5A635E]">No discovery or analysis jobs recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2DFD6] text-[#858C86]">
                  <th className="py-2 pr-4 font-medium">Started</th>
                  <th className="py-2 pr-4 font-medium">Trigger</th>
                  <th className="py-2 pr-4 font-medium">Destinations</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium font-mono">Disc / Ana / Pub</th>
                  <th className="py-2 font-medium font-mono">YT Quota</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DFD6]">
                {snapshot.recentJobs.slice(0, 12).map((job) => (
                  <tr key={job.jobId}>
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-[#5A635E] whitespace-nowrap">
                      {formatDateTime(job.startedAtIso)}
                    </td>
                    <td className="py-2.5 pr-4 capitalize text-[#222A27]">
                      {job.triggerType.replace('_', ' ')}
                    </td>
                    <td className="py-2.5 pr-4 text-[#222A27]">
                      {job.destinationNames.join(', ') || '—'}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-[#183B35]">
                      {job.status}
                    </td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-[#222A27]">
                      {job.videosDiscovered} / {job.videosAnalyzed} / {job.insightsPublished}
                    </td>
                    <td className="py-2.5 font-mono tabular-nums text-[#5A635E]">
                      {job.youtubeQuotaUnitsUsed}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

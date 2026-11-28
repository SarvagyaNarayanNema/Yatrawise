import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Film,
  Info,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchDestinationVideoIntelligence,
  triggerManualVideoRefresh,
} from '../services/videoIntelligenceClient';
import { Destination } from '../types/travel';
import {
  DestinationInsightRecord,
  DestinationVideoIntelligencePayload,
  EXPERIENCE_CLASSIFICATION_LABELS,
  ExperienceClassification,
  VERIFICATION_LABEL_TEXT,
  VerificationLabel,
} from '../types/videoIntelligence';

interface DestinationVideoIntelligenceSectionProps {
  destination: Destination;
}

type RealityVideoTab =
  | 'latest'
  | 'destination_pros'
  | 'destination_cons'
  | 'current_travel_updates'
  | 'neutral_experiences'
  | 'mixed_experiences'
  | 'original_videos';

function formatShortDate(value: string | null | undefined): string {
  if (!value) return 'Not stated in video';
  if (value.startsWith('Unknown')) return 'Date unavailable';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getVerificationTone(status: VerificationLabel): string {
  switch (status) {
    case 'officially_confirmed':
      return 'text-[#183B35] bg-[#EEF3EF] border-[#183B35]/25';
    case 'multiple_source_supported':
      return 'text-[#183B35] bg-[#F3F6F3] border-[#183B35]/20';
    case 'conflicting_information':
      return 'text-[#94391D] bg-[#FDF6F3] border-[#D77B55]/40';
    case 'unverified':
      return 'text-[#8C531E] bg-[#FBF6EC] border-[#D9B675]/45';
    default:
      return 'text-[#5A635E] bg-[#F7F6F2] border-[#E2DFD6]';
  }
}

function getClassificationAccent(classification: ExperienceClassification): string {
  switch (classification) {
    case 'destination_pros':
      return 'text-[#183B35]';
    case 'destination_cons':
      return 'text-[#A84F2D]';
    case 'current_travel_updates':
      return 'text-[#8C531E]';
    case 'mixed_experiences':
      return 'text-[#183B35]';
    default:
      return 'text-[#5A635E]';
  }
}

export default function DestinationVideoIntelligenceSection({
  destination,
}: DestinationVideoIntelligenceSectionProps) {
  const [payload, setPayload] = useState<DestinationVideoIntelligencePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<RealityVideoTab>('latest');

  // Official YouTube embedded player state (never downloads or rehosts videos)
  const [playingVideo, setPlayingVideo] = useState<{
    insightId: string;
    videoId: string;
    startSeconds: number;
    title: string;
  } | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);

  const loadPayload = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchDestinationVideoIntelligence(destination.id, true);
      setPayload(data);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load analysed destination video insights.'
      );
    } finally {
      setLoading(false);
    }
  }, [destination.id]);

  useEffect(() => {
    setPlayingVideo(null);
    setRefreshNotice(null);
    setActiveCategory('latest');
    void loadPayload();
  }, [loadPayload]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    setRefreshNotice(null);
    setErrorMessage(null);
    try {
      const res = await triggerManualVideoRefresh({
        destinationId: destination.id,
        maxAnalyses: 2,
        force: true,
      });
      setPayload(res.payload);
      if (res.job.status === 'skipped_missing_credentials') {
        setRefreshNotice(
          'Live video discovery is currently unavailable. Existing verified traveller summaries remain available below.'
        );
      } else if (res.job.status === 'skipped_quota') {
        setRefreshNotice(
          'Daily video refresh limit reached for today. Existing published insights remain live.'
        );
      } else {
        setRefreshNotice(
          `Updated ${destination.name}: ${res.job.insightsPublished} new insight(s) published from ${res.job.videosAnalyzed} reviewed video(s).`
        );
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Video refresh failed.');
    } finally {
      setRefreshing(false);
    }
  };

  const visibleInsights = useMemo((): DestinationInsightRecord[] => {
    if (!payload) return [];
    switch (activeCategory) {
      case 'destination_pros':
        return payload.categorized.pros;
      case 'destination_cons':
        return payload.categorized.cons;
      case 'current_travel_updates':
        return payload.categorized.currentTravelUpdates;
      case 'neutral_experiences':
        return payload.categorized.neutral;
      case 'mixed_experiences':
        return payload.categorized.mixed;
      case 'original_videos':
      case 'latest':
      default:
        return payload.categorized.latest;
    }
  }, [payload, activeCategory]);

  const categoryTabs: { id: RealityVideoTab; label: string; count: number }[] = useMemo(() => {
    const counts = payload?.summaryCounts;
    return [
      { id: 'latest', label: 'Latest Experiences', count: counts?.totalInsights ?? 0 },
      { id: 'destination_pros', label: 'Destination Pros', count: counts?.prosCount ?? 0 },
      { id: 'destination_cons', label: 'Destination Cons', count: counts?.consCount ?? 0 },
      {
        id: 'current_travel_updates',
        label: 'Current Travel Updates',
        count: counts?.currentUpdatesCount ?? 0,
      },
      { id: 'neutral_experiences', label: 'Neutral Info', count: counts?.neutralCount ?? 0 },
      { id: 'mixed_experiences', label: 'Mixed Experiences', count: counts?.mixedCount ?? 0 },
      { id: 'original_videos', label: 'Original YouTube Videos', count: counts?.totalInsights ?? 0 },
    ];
  }, [payload]);

  const openTimestamp = (insight: DestinationInsightRecord, startSeconds: number) => {
    setPlayingVideo({
      insightId: insight.insightId,
      videoId: insight.youtubeVideoId,
      startSeconds: Math.max(0, Math.floor(startSeconds)),
      title: insight.title,
    });
    window.setTimeout(() => {
      playerContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  return (
    <section
      aria-labelledby="video-intel-heading"
      className="bg-white border border-[#E2DFD6] rounded-xl overflow-hidden"
    >
      {/* Editorial Section Masthead */}
      <div className="p-6 border-b border-[#E2DFD6] bg-[#F7F6F2]/70 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#A84F2D] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            Automated YouTube + Gemini Video Intelligence
          </p>
          <h2 id="video-intel-heading" className="font-serif text-2xl sm:text-3xl text-[#183B35]">
            Live traveller video reality for {destination.name}
          </h2>
          <p className="text-xs text-[#5A635E] max-w-2xl leading-relaxed">
            Public YouTube travel videos are analysed directly for visual &amp; spoken ground truth,
            separated into permanent traits vs temporary conditions, and linked to exact timestamps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            disabled={refreshing}
            className="px-3.5 py-2 text-xs font-medium bg-[#183B35] text-[#F7F6F2] rounded-lg hover:bg-[#112B26] disabled:opacity-60 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Checking videos…' : 'Refresh destination videos'}
          </button>
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="px-6 py-3 border-b border-[#E2DFD6] bg-white flex items-center gap-2 overflow-x-auto no-scrollbar">
        {categoryTabs.map((tab) => {
          const active = activeCategory === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveCategory(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#183B35] text-white'
                  : 'bg-[#F7F6F2] text-[#222A27] border border-[#E2DFD6] hover:border-[#183B35]/35'
              }`}
            >
              {tab.label}
              <span
                className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                  active ? 'text-white/80' : 'text-[#858C86]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="p-6 space-y-6">
        {/* Status & Credential Notices */}
        {errorMessage && (
          <div className="p-4 bg-[#FDF6F3] border border-[#D77B55]/35 rounded-lg text-xs text-[#94391D] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {refreshNotice && (
          <div className="p-4 bg-[#EEF3EF] border border-[#183B35]/20 rounded-lg text-xs text-[#183B35] flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{refreshNotice}</span>
          </div>
        )}

        {/* Active Official YouTube Embedded Player */}
        {playingVideo && (
          <div
            ref={playerContainerRef}
            className="border border-[#183B35]/25 rounded-xl overflow-hidden bg-[#183B35]"
          >
            <div className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-[#F7F6F2]">
              <span className="truncate font-medium">
                Playing official YouTube embed · {playingVideo.title}
                {playingVideo.startSeconds > 0
                  ? ` (starting at ${Math.floor(playingVideo.startSeconds / 60)}:${String(
                      playingVideo.startSeconds % 60
                    ).padStart(2, '0')})`
                  : ''}
              </span>
              <button
                type="button"
                onClick={() => setPlayingVideo(null)}
                className="text-xs text-[#F7F6F2]/80 hover:text-white underline shrink-0 cursor-pointer"
              >
                Close player
              </button>
            </div>
            <div className="aspect-[16/9] bg-black">
              <iframe
                key={`${playingVideo.videoId}-${playingVideo.startSeconds}`}
                src={`https://www.youtube-nocookie.com/embed/${playingVideo.videoId}?start=${playingVideo.startSeconds}&rel=0`}
                title={playingVideo.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          </div>
        )}

        {loading ? (
          <div className="py-10 text-center text-xs text-[#5A635E]">
            Loading analysed YouTube travel intelligence for {destination.name}…
          </div>
        ) : visibleInsights.length === 0 ? (
          <div className="p-6 bg-[#F7F6F2] border border-[#E2DFD6] rounded-xl space-y-3">
            <div className="flex items-start gap-3">
              <Film className="w-5 h-5 text-[#183B35] shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-[#183B35]">
                  {payload && payload.summaryCounts.totalInsights > 0
                    ? `No insights classified under "${
                        categoryTabs.find((t) => t.id === activeCategory)?.label ?? 'this category'
                      }" yet`
                    : `No automated YouTube video insights published for ${destination.name} yet`}
                </p>
                <p className="text-xs text-[#5A635E] leading-relaxed">
                  {payload && payload.summaryCounts.totalInsights > 0
                    ? `No videos are currently categorized under this filter for ${destination.name}. Try switching tabs above to browse available insights.`
                    : `Yatra Wise never invents traveller claims or summaries. Click "Refresh destination videos" to check for analysed public travel videos for ${destination.name}.`}
                </p>
              </div>
            </div>
          </div>
        ) : activeCategory === 'original_videos' ? (
          /* Original YouTube Videos Gallery View */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {visibleInsights.map((insight) => (
              <article
                key={insight.insightId}
                className="border border-[#E2DFD6] rounded-xl overflow-hidden bg-[#F7F6F2]/40 flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-[16/9] bg-[#183B35]">
                    <img
                      src={insight.thumbnailUrl}
                      alt={insight.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => openTimestamp(insight, insight.primaryTimestampSeconds)}
                      className="absolute inset-0 bg-black/30 hover:bg-black/45 transition-colors flex items-center justify-center cursor-pointer"
                      aria-label={`Play ${insight.title} in official YouTube embed`}
                    >
                      <span className="px-4 py-2 bg-[#183B35]/95 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5">
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Play YouTube embed ({insight.durationLabel})
                      </span>
                    </button>
                  </div>
                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className={`font-semibold ${getClassificationAccent(insight.overallClassification)}`}>
                        {EXPERIENCE_CLASSIFICATION_LABELS[insight.overallClassification]}
                      </span>
                      <span
                        className={`px-2 py-0.5 border rounded font-medium ${getVerificationTone(
                          insight.verificationStatus
                        )}`}
                      >
                        {VERIFICATION_LABEL_TEXT[insight.verificationStatus]}
                      </span>
                    </div>
                    <h3 className="font-serif text-lg text-[#183B35] leading-snug">
                      {insight.title}
                    </h3>
                    <p className="text-xs text-[#5A635E]">Creator: {insight.channelTitle}</p>
                    <p className="text-xs text-[#222A27]/85 leading-relaxed">{insight.aiSummary}</p>
                  </div>
                </div>
                <div className="px-4 py-3 border-t border-[#E2DFD6] bg-white flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5A635E]">
                  <span>Published: {formatShortDate(insight.youtubePublicationDate)}</span>
                  <a
                    href={insight.youtubeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-[#183B35] hover:underline inline-flex items-center gap-1"
                  >
                    Watch on YouTube
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </article>
            ))}
          </div>
        ) : (
          /* Structured Experience Cards with Separated Dates & Clickable Timestamps */
          <div className="space-y-5">
            {visibleInsights.map((insight) => (
              <article
                key={insight.insightId}
                className="border border-[#E2DFD6] rounded-xl overflow-hidden bg-white"
              >
                <div className="grid grid-cols-1 md:grid-cols-12">
                  {/* Thumbnail + Official Embed Trigger + Visual/Spoken Context Rail */}
                  <div className="md:col-span-4 bg-[#F7F6F2]/70 md:border-r border-b md:border-b-0 border-[#E2DFD6] flex flex-col">
                    <div className="aspect-[16/9] bg-[#183B35] relative overflow-hidden shrink-0">
                      <img
                        src={insight.thumbnailUrl}
                        alt={insight.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover scale-[1.15]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                      <button
                        type="button"
                        onClick={() => openTimestamp(insight, insight.primaryTimestampSeconds)}
                        className="absolute bottom-3 left-3 px-3 py-1.5 bg-[#183B35]/95 hover:bg-[#112B26] text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Watch at {insight.primaryTimestampLabel}
                      </button>
                      <span className="absolute top-3 right-3 px-2 py-0.5 bg-black/70 text-white font-mono text-[11px] rounded">
                        {insight.durationLabel}
                      </span>
                    </div>

                    <div className="p-4 space-y-3 text-xs text-[#222A27]/85 flex-1">
                      {insight.whatCreatorIsShowing && (
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#858C86] mb-1">
                            Shown on screen
                          </p>
                          <p className="leading-relaxed">{insight.whatCreatorIsShowing}</p>
                        </div>
                      )}
                      {insight.whatCreatorIsSaying && (
                        <div className="pt-2.5 border-t border-[#E2DFD6]">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#858C86] mb-1">
                            Spoken in narration
                          </p>
                          <p className="leading-relaxed">{insight.whatCreatorIsSaying}</p>
                        </div>
                      )}
                      {insight.featuredAttractions.length > 0 && (
                        <div className="pt-2.5 border-t border-[#E2DFD6]">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#858C86] mb-1.5">
                            Featured locations
                          </p>
                          <p className="text-[11px] text-[#183B35] font-medium leading-relaxed">
                            {insight.featuredAttractions.join(' · ')}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Structured Insight Content */}
                  <div className="md:col-span-8 p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`font-semibold ${getClassificationAccent(
                              insight.overallClassification
                            )}`}
                          >
                            {EXPERIENCE_CLASSIFICATION_LABELS[insight.overallClassification]}
                          </span>
                          <span className="text-[#858C86]" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-[#5A635E]">Creator: {insight.channelTitle}</span>
                        </div>
                        <h3 className="font-serif text-xl text-[#183B35] leading-snug">
                          {insight.title}
                        </h3>
                      </div>

                      <span
                        className={`px-2.5 py-1 text-[11px] font-medium border rounded-md shrink-0 ${getVerificationTone(
                          insight.verificationStatus
                        )}`}
                      >
                        {VERIFICATION_LABEL_TEXT[insight.verificationStatus]}
                      </span>
                    </div>

                    {/* High-Impact Unverified Safety Guardrail */}
                    {insight.hasHighImpactSafetyClaim &&
                      insight.requiresAuthoritativeCorroboration && (
                        <div className="p-3 bg-[#FDF6F3] border border-[#D77B55]/40 rounded-lg text-xs text-[#94391D] flex items-start gap-2">
                          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>
                            <strong>Unverified safety or route claim:</strong> Reported in a single
                            creator video and NOT officially confirmed. Verify with local police,
                            IMD, or NHAI advisories before altering travel plans.
                          </span>
                        </div>
                      )}

                    <p className="text-sm text-[#222A27]/90 leading-relaxed">{insight.aiSummary}</p>

                    {/* Separate Upload Date vs Visit/Recording Date (Never Equated) */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg text-[11px]">
                      <div>
                        <span className="text-[#858C86] flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          YouTube published
                        </span>
                        <p className="font-mono font-medium text-[#222A27] mt-0.5">
                          {formatShortDate(insight.youtubePublicationDate)}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#858C86] flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          Creator visit / recording
                        </span>
                        <p className="font-mono font-medium text-[#222A27] mt-0.5">
                          {insight.creatorReportedVisitDate ||
                            insight.actualRecordingDate ||
                            'Visit date not stated'}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#858C86]">AI analysed</span>
                        <p className="font-mono font-medium text-[#222A27] mt-0.5">
                          {formatShortDate(insight.videoAnalysisDate)}
                        </p>
                      </div>
                    </div>

                    {/* Extracted Timestamped Claims */}
                    {insight.claims.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#858C86]">
                          Timestamped claims extracted from video
                        </p>
                        <ul className="space-y-2">
                          {insight.claims.map((claim) => (
                            <li
                              key={claim.claimId}
                              className="p-3 bg-[#F7F6F2]/60 border border-[#E2DFD6] rounded-lg flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 text-xs"
                            >
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openTimestamp(insight, claim.timestampSeconds)}
                                    className="px-2 py-0.5 bg-[#183B35] text-white font-mono text-[11px] rounded inline-flex items-center gap-1 hover:bg-[#112B26] cursor-pointer"
                                  >
                                    <Play className="w-2.5 h-2.5 fill-current" />
                                    {claim.timestampLabel}
                                  </button>
                                  <span
                                    className={`font-semibold ${getClassificationAccent(
                                      claim.classification
                                    )}`}
                                  >
                                    {EXPERIENCE_CLASSIFICATION_LABELS[claim.classification]}
                                  </span>
                                  {claim.conditionScope === 'temporary_condition' && (
                                    <span className="text-[11px] font-medium text-[#8C531E]">
                                      · Temporary condition
                                    </span>
                                  )}
                                  {claim.featuredAttraction && (
                                    <span className="text-[11px] text-[#5A635E]">
                                      · {claim.featuredAttraction}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[#222A27] leading-relaxed">{claim.summary}</p>
                                <p className="text-[11px] text-[#5A635E] italic">
                                  Evidence: {claim.evidenceQuoteOrVisual}
                                </p>
                              </div>
                              <span
                                className={`px-2 py-0.5 text-[10px] font-medium border rounded whitespace-nowrap self-start ${getVerificationTone(
                                  claim.verificationStatus
                                )}`}
                              >
                                {VERIFICATION_LABEL_TEXT[claim.verificationStatus]}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Attribution Footer */}
                    <div className="pt-3 border-t border-[#E2DFD6] flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A635E]">
                      <span className="text-[11px] text-[#858C86]">
                        {insight.dateSeparationNote}
                      </span>
                      <a
                        href={`${insight.youtubeUrl}&t=${insight.primaryTimestampSeconds}s`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-[#183B35] hover:underline inline-flex items-center gap-1 shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Original YouTube video
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {payload?.policyNotice && (
          <p className="text-[11px] text-[#858C86] pt-2 border-t border-[#E2DFD6]">
            {payload.policyNotice}
          </p>
        )}
      </div>
    </section>
  );
}

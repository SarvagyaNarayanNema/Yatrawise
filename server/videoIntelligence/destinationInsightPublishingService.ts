import type { Destination } from '../../src/types/travel.ts';
import type {
  DestinationInsightRecord,
  DestinationVideoIntelligencePayload,
  InsightPublishStatus,
  VideoAnalysisResultRecord,
  YouTubeVideoCandidate,
} from '../../src/types/videoIntelligence.ts';
import {
  buildDateSeparationNote,
  determineOverallVerificationStatus,
} from './destinationExperienceClassificationService.ts';
import { isGeminiApiConfigured } from './geminiVideoAnalysisService.ts';
import type { VideoIntelligenceStore } from './videoIntelligenceStore.ts';
import { isYouTubeApiConfigured } from './youtubeDestinationDiscoveryService.ts';

/**
 * Publishes an analyzed YouTube travel video into `destination_insights` following:
 * - Zero duplicate publishing per (destinationId, youtubeVideoId)
 * - Automatic publishing for compliant normal positive/negative/neutral/mixed traveller experiences
 * - Safety gate: single-video high-impact safety claims are NEVER published as official alerts
 * - Policy compliance gate: if policy permission is restricted, falls back to official embed-only discovery
 */
export function publishDestinationInsight(params: {
  destination: Destination;
  candidate: YouTubeVideoCandidate;
  analysis: VideoAnalysisResultRecord;
  store: VideoIntelligenceStore;
  policyRestrictsDerivedClaims?: boolean;
}): { published: boolean; duplicateSkipped: boolean; insight: DestinationInsightRecord } {
  const {
    destination,
    candidate,
    analysis,
    store,
    policyRestrictsDerivedClaims = false,
  } = params;

  const existing = store
    .getState()
    .destination_insights.find(
      (i) =>
        i.destinationId === destination.id &&
        i.youtubeVideoId === candidate.youtubeVideoId
    );

  if (existing) {
    return { published: false, duplicateSkipped: true, insight: existing };
  }

  const nowIso = new Date().toISOString();
  const hasHighImpactSafetyClaim = analysis.claims.some((c) => c.isHighImpactSafetyClaim);
  const requiresAuthoritativeCorroboration = analysis.claims.some(
    (c) => c.requiresAuthoritativeCorroboration && c.verificationStatus !== 'officially_confirmed'
  );

  // Enforce strict YouTube policy & safety publishing rules
  let publishStatus: InsightPublishStatus = 'published';
  if (policyRestrictsDerivedClaims || !analysis.policyPermitsInsightPublishing) {
    publishStatus = 'embed_only_policy_guarded';
  } else if (
    hasHighImpactSafetyClaim &&
    analysis.claims.every((c) => c.isHighImpactSafetyClaim) &&
    requiresAuthoritativeCorroboration
  ) {
    // Video contains ONLY unverified high-impact safety claims — keep visible as unverified report, never official alert
    publishStatus = 'held_unverified_safety';
  }

  const primaryClaim = analysis.claims[0];
  const verificationStatus = determineOverallVerificationStatus(analysis.claims);
  const dateSeparationNote = buildDateSeparationNote({
    youtubePublicationDate: candidate.youtubePublicationDate,
    creatorReportedVisitDate: analysis.creatorReportedVisitDate,
    actualRecordingDate: analysis.actualRecordingDate,
  });

  const insight: DestinationInsightRecord = {
    insightId: `ins-${destination.id}-${candidate.youtubeVideoId}`,
    destinationId: destination.id,
    destinationName: destination.name,
    youtubeVideoId: candidate.youtubeVideoId,
    youtubeUrl: `https://www.youtube.com/watch?v=${candidate.youtubeVideoId}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${candidate.youtubeVideoId}`,
    title: candidate.title,
    channelTitle: candidate.channelTitle,
    thumbnailUrl: candidate.thumbnailUrl,
    durationLabel: candidate.durationLabel,
    viewCount: candidate.viewCount,
    youtubePublicationDate: candidate.youtubePublicationDate,
    creatorReportedVisitDate: analysis.creatorReportedVisitDate,
    actualRecordingDate: analysis.actualRecordingDate,
    videoAnalysisDate: analysis.videoAnalysisDate,
    dateSeparationNote,
    aiSummary:
      publishStatus === 'embed_only_policy_guarded'
        ? 'Original YouTube video discovered for this destination. Derived AI claims are withheld pending policy confirmation.'
        : analysis.aiSummary,
    whatCreatorIsShowing:
      publishStatus === 'embed_only_policy_guarded' ? '' : analysis.whatCreatorIsShowing,
    whatCreatorIsSaying:
      publishStatus === 'embed_only_policy_guarded' ? '' : analysis.whatCreatorIsSaying,
    featuredAttractions: analysis.featuredAttractions,
    overallClassification: analysis.overallClassification,
    verificationStatus,
    hasHighImpactSafetyClaim,
    requiresAuthoritativeCorroboration,
    publishStatus,
    claims: publishStatus === 'embed_only_policy_guarded' ? [] : analysis.claims,
    primaryTimestampLabel: primaryClaim?.timestampLabel ?? '00:00',
    primaryTimestampSeconds: primaryClaim?.timestampSeconds ?? 0,
    sourceAttribution: `YouTube · ${candidate.channelTitle}`,
    metadataFetchedAtIso: candidate.metadataFetchedAtIso,
    publishedAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  store.upsertInsight(insight);

  return { published: true, duplicateSkipped: false, insight };
}

/**
 * Records authoritative corroboration for a high-impact safety claim after verification
 * against an official government/tourism/disaster-management source.
 */
export function corroborateSafetyClaim(params: {
  insightId: string;
  claimId: string;
  authoritativeSourceName: string;
  authoritativeSourceUrl: string;
  store: VideoIntelligenceStore;
}): { ok: boolean; insight?: DestinationInsightRecord; error?: string } {
  const { insightId, claimId, authoritativeSourceName, authoritativeSourceUrl, store } = params;
  const cleanName = authoritativeSourceName.trim();
  const cleanUrl = authoritativeSourceUrl.trim();
  if (!cleanName || cleanName.length < 3 || !/^https?:\/\//i.test(cleanUrl)) {
    return {
      ok: false,
      error: 'Valid authoritative source name and https:// verification URL are required.',
    };
  }

  const target = store
    .getState()
    .destination_insights.find((i) => i.insightId === insightId);
  if (!target) {
    return { ok: false, error: 'Destination insight not found.' };
  }

  const updatedClaims = target.claims.map((c) => {
    if (c.claimId !== claimId) return c;
    return {
      ...c,
      verificationStatus: 'officially_confirmed' as const,
      requiresAuthoritativeCorroboration: false,
      publishAsOfficialAlert: c.isHighImpactSafetyClaim,
      corroborationSourceName: cleanName.slice(0, 120),
      corroborationSourceUrl: cleanUrl.slice(0, 300),
    };
  });

  const updated: DestinationInsightRecord = {
    ...target,
    claims: updatedClaims,
    verificationStatus: determineOverallVerificationStatus(updatedClaims),
    requiresAuthoritativeCorroboration: updatedClaims.some(
      (c) => c.requiresAuthoritativeCorroboration && c.verificationStatus !== 'officially_confirmed'
    ),
    publishStatus: 'published',
    updatedAtIso: new Date().toISOString(),
  };

  store.upsertInsight(updated);
  return { ok: true, insight: updated };
}

/**
 * Builds the categorized Travel Reality Check video intelligence payload for a destination page.
 */
export function buildDestinationVideoIntelligencePayload(params: {
  destination: Destination;
  store: VideoIntelligenceStore;
  recordPageView?: boolean;
}): DestinationVideoIntelligencePayload {
  const { destination, store, recordPageView = false } = params;
  const refreshMeta = recordPageView
    ? store.incrementDestinationView(destination.id)
    : store.ensureDestinationMeta(destination.id);

  const insights = store.getInsightsForDestination(destination.id);

  const pros = insights.filter(
    (i) =>
      i.overallClassification === 'destination_pros' ||
      i.claims.some((c) => c.classification === 'destination_pros')
  );
  const cons = insights.filter(
    (i) =>
      i.overallClassification === 'destination_cons' ||
      i.claims.some((c) => c.classification === 'destination_cons')
  );
  const currentTravelUpdates = insights.filter(
    (i) =>
      i.overallClassification === 'current_travel_updates' ||
      i.claims.some((c) => c.classification === 'current_travel_updates')
  );
  const neutral = insights.filter(
    (i) =>
      i.overallClassification === 'neutral_experiences' ||
      i.claims.some((c) => c.classification === 'neutral_experiences')
  );
  const mixed = insights.filter((i) => i.overallClassification === 'mixed_experiences');
  const unverifiedSafetyCount = insights.filter(
    (i) => i.hasHighImpactSafetyClaim && i.requiresAuthoritativeCorroboration
  ).length;

  return {
    destinationId: destination.id,
    destinationName: destination.name,
    integrations: {
      youtubeConfigured: isYouTubeApiConfigured(),
      geminiConfigured: isGeminiApiConfigured(),
    },
    refreshMeta,
    summaryCounts: {
      totalInsights: insights.length,
      prosCount: pros.length,
      consCount: cons.length,
      currentUpdatesCount: currentTravelUpdates.length,
      neutralCount: neutral.length,
      mixedCount: mixed.length,
      unverifiedSafetyCount,
    },
    insights,
    categorized: {
      latest: insights,
      pros,
      cons,
      currentTravelUpdates,
      neutral,
      mixed,
    },
    policyNotice:
      'Original videos stream exclusively via the official YouTube embedded player with full creator attribution. Publication dates are never assumed to match visit dates, and single-video safety reports require official corroboration.',
  };
}

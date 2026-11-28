import type {
  ConditionScope,
  DestinationInsightRecord,
  ExperienceClassification,
  ExtractedTravelClaim,
  RawGeminiClaim,
  VerificationLabel,
} from '../../src/types/videoIntelligence.ts';

/**
 * Parses timestamps like "02:15", "1:04:10", or "45s" safely into seconds and normalized MM:SS label.
 */
export function parseEvidenceTimestamp(raw: string): { label: string; seconds: number } {
  const cleaned = String(raw || '').trim();
  const hmsMatch = cleaned.match(/^(\d{1,2}):(\d{2}):(\d{2})$/);
  if (hmsMatch) {
    const h = Number(hmsMatch[1]);
    const m = Number(hmsMatch[2]);
    const s = Number(hmsMatch[3]);
    const total = h * 3600 + m * 60 + s;
    return {
      label: `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`,
      seconds: total,
    };
  }

  const msMatch = cleaned.match(/^(\d{1,3}):(\d{2})$/);
  if (msMatch) {
    const m = Number(msMatch[1]);
    const s = Math.min(59, Number(msMatch[2]));
    return {
      label: `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`,
      seconds: m * 60 + s,
    };
  }

  const secMatch = cleaned.match(/^(\d{1,5})s?$/i);
  if (secMatch) {
    const total = Number(secMatch[1]);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return {
      label: `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`,
      seconds: total,
    };
  }

  return { label: '00:00', seconds: 0 };
}

const TEMPORARY_CONDITION_PATTERN =
  /\b(road\s*clos|landslide|flood|heavy\s*rain|cloudburst|snowfall|blizzard|fog\s*delay|temporar|under\s*repair|under\s*construction|maintenance\s*clos|bridge\s*out|highway\s*block|curfew|strike|waterlogging|monsoon\s*clos|currently\s*closed|today|this\s*week|right\s*now|recent\s*rain|heatwave|fog|avalanche)\b/i;

const HIGH_IMPACT_SAFETY_PATTERN =
  /\b(road\s*clos|highway\s*closed|landslide|bridge\s*collaps|flood|cloudburst|avalanche|evacuat|emergency|danger|unsafe|curfew|riots|attack|scam\s*alert|wildlife\s*attack|fatal|drowning|medical\s*emergency|section\s*144|permit\s*suspended|alert)\b/i;

export function normalizeTopicKey(topicTag: string, featuredAttraction?: string | null): string {
  const base = `${featuredAttraction || 'general'} ${topicTag || 'experience'}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return base.slice(0, 60) || 'general_experience';
}

export function sanitizeDateString(
  raw: string | null | undefined,
  youtubePublicationDate: string
): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /^(unknown|not stated|n\/a|none|null|unspecified)$/i.test(trimmed)) {
    return null;
  }
  // Never blindly echo the exact ISO upload timestamp as a visit date unless the creator explicitly mentioned that date
  if (trimmed === youtubePublicationDate) {
    return null;
  }
  return trimmed.slice(0, 60);
}

/**
 * Classifies a single extracted travel claim enforcing:
 * 1. Temporary conditions are NEVER misclassified as permanent destination cons.
 * 2. High-impact safety claims from a single YouTube video NEVER become officially confirmed.
 */
export function classifySingleClaim(params: {
  raw: RawGeminiClaim;
  index: number;
  youtubeVideoId: string;
  existingDestinationInsights: DestinationInsightRecord[];
  currentChannelTitle: string;
}): ExtractedTravelClaim {
  const { raw, index, youtubeVideoId, existingDestinationInsights, currentChannelTitle } = params;
  const textToInspect = `${raw.summary} ${raw.evidenceQuoteOrVisual} ${raw.topicTag}`;
  const ts = parseEvidenceTimestamp(raw.timestampLabel);

  // Enforce temporary vs permanent distinction strictly
  const detectedTemporary =
    raw.conditionScope === 'temporary_condition' ||
    raw.sentiment === 'temporary_update' ||
    TEMPORARY_CONDITION_PATTERN.test(textToInspect);

  const conditionScope: ConditionScope = detectedTemporary
    ? 'temporary_condition'
    : raw.conditionScope === 'informational' || raw.sentiment === 'neutral'
      ? 'informational'
      : 'permanent_characteristic';

  let classification: ExperienceClassification;
  if (detectedTemporary) {
    // Rule 8: Temporary issues must NEVER be classified as permanent cons
    classification = 'current_travel_updates';
  } else if (raw.sentiment === 'positive') {
    classification = 'destination_pros';
  } else if (raw.sentiment === 'negative') {
    classification = 'destination_cons';
  } else {
    classification = 'neutral_experiences';
  }

  const isHighImpactSafetyClaim =
    Boolean(raw.isHighImpactSafetyClaim) || HIGH_IMPACT_SAFETY_PATTERN.test(textToInspect);

  const topicKey = normalizeTopicKey(raw.topicTag, raw.featuredAttraction);

  // Cross-source corroboration & conflict check against OTHER independent channels for the same destination
  const otherChannelInsights = existingDestinationInsights.filter(
    (ins) =>
      ins.youtubeVideoId !== youtubeVideoId &&
      ins.channelTitle.toLowerCase() !== currentChannelTitle.toLowerCase()
  );

  let sameTopicSupportCount = 0;
  let sameTopicConflictDetected = false;

  for (const other of otherChannelInsights) {
    for (const otherClaim of other.claims) {
      if (otherClaim.topicKey === topicKey) {
        if (otherClaim.classification === classification) {
          sameTopicSupportCount += 1;
        } else if (
          (otherClaim.classification === 'destination_pros' &&
            classification === 'destination_cons') ||
          (otherClaim.classification === 'destination_cons' &&
            classification === 'destination_pros')
        ) {
          sameTopicConflictDetected = true;
        }
      }
    }
  }

  // Verification label assignment:
  // A single YouTube video can NEVER produce 'officially_confirmed'.
  let verificationStatus: VerificationLabel;
  if (sameTopicConflictDetected) {
    verificationStatus = 'conflicting_information';
  } else if (isHighImpactSafetyClaim) {
    // High-impact safety claims require authoritative corroboration before appearing as confirmed alerts
    verificationStatus = sameTopicSupportCount >= 1 ? 'multiple_source_supported' : 'unverified';
  } else if (sameTopicSupportCount >= 1) {
    verificationStatus = 'multiple_source_supported';
  } else {
    verificationStatus = 'traveller_reported';
  }

  return {
    claimId: `${youtubeVideoId}-claim-${index + 1}`,
    summary: String(raw.summary || '').trim().slice(0, 320),
    evidenceQuoteOrVisual: String(raw.evidenceQuoteOrVisual || '').trim().slice(0, 280),
    destinationNameMentioned: String(raw.destinationNameMentioned || '').trim().slice(0, 100),
    featuredAttraction: raw.featuredAttraction
      ? String(raw.featuredAttraction).trim().slice(0, 120)
      : null,
    rawSentiment: raw.sentiment,
    classification,
    conditionScope,
    timestampLabel: ts.label,
    timestampSeconds: ts.seconds,
    isHighImpactSafetyClaim,
    requiresAuthoritativeCorroboration: isHighImpactSafetyClaim,
    // Always false until an authoritative government/official source corroborates it
    publishAsOfficialAlert: false,
    verificationStatus,
    topicKey,
  };
}

/**
 * Determines overall video classification from its extracted claims.
 * CRITICAL RULE 7: Videos containing BOTH positive and negative experiences MUST remain
 * 'mixed_experiences' — never forced into a single pro or con classification.
 */
export function determineOverallVideoClassification(
  claims: ExtractedTravelClaim[]
): ExperienceClassification {
  if (claims.length === 0) return 'neutral_experiences';

  const hasPros = claims.some((c) => c.classification === 'destination_pros');
  const hasCons = claims.some((c) => c.classification === 'destination_cons');
  const hasUpdates = claims.some((c) => c.classification === 'current_travel_updates');

  if (hasPros && hasCons) {
    return 'mixed_experiences';
  }
  if (hasUpdates && !hasPros && !hasCons) {
    return 'current_travel_updates';
  }
  if (hasUpdates && (hasPros || hasCons)) {
    // If a video contains both temporary negative disruption + positive showcase, keep mixed or updates clearly
    return hasPros ? 'mixed_experiences' : 'current_travel_updates';
  }
  if (hasPros) return 'destination_pros';
  if (hasCons) return 'destination_cons';
  return 'neutral_experiences';
}

export function determineOverallVerificationStatus(
  claims: ExtractedTravelClaim[]
): VerificationLabel {
  if (claims.length === 0) return 'unverified';
  if (claims.some((c) => c.verificationStatus === 'conflicting_information')) {
    return 'conflicting_information';
  }
  if (claims.some((c) => c.isHighImpactSafetyClaim && c.verificationStatus === 'unverified')) {
    return 'unverified';
  }
  if (claims.some((c) => c.verificationStatus === 'officially_confirmed')) {
    return 'officially_confirmed';
  }
  if (claims.some((c) => c.verificationStatus === 'multiple_source_supported')) {
    return 'multiple_source_supported';
  }
  if (claims.some((c) => c.verificationStatus === 'traveller_reported')) {
    return 'traveller_reported';
  }
  return 'unverified';
}

export function buildDateSeparationNote(params: {
  youtubePublicationDate: string;
  creatorReportedVisitDate: string | null;
  actualRecordingDate: string | null;
}): string {
  const hasIsoDate = /^\d{4}-\d{2}-\d{2}/.test(params.youtubePublicationDate);
  const uploadPrefix = hasIsoDate
    ? `Uploaded ${params.youtubePublicationDate.slice(0, 10)}`
    : 'Upload timestamp requires YOUTUBE_API_KEY';

  if (params.actualRecordingDate) {
    return `${uploadPrefix}; recorded ${params.actualRecordingDate}${
      params.creatorReportedVisitDate ? ` (visit: ${params.creatorReportedVisitDate})` : ''
    }.`;
  }
  if (params.creatorReportedVisitDate) {
    return `${uploadPrefix}; creator-reported visit: ${params.creatorReportedVisitDate}. Upload date is tracked separately from visit date.`;
  }
  return `${uploadPrefix}; visit/recording date not stated in video. Yatra Wise never assumes upload date equals visit date.`;
}

export function classifyVideoClaimsBundle(params: {
  youtubeVideoId: string;
  channelTitle: string;
  youtubePublicationDate: string;
  creatorReportedVisitDateRaw: string | null | undefined;
  actualRecordingDateRaw: string | null | undefined;
  rawClaims: RawGeminiClaim[];
  existingDestinationInsights: DestinationInsightRecord[];
}): {
  claims: ExtractedTravelClaim[];
  overallClassification: ExperienceClassification;
  verificationStatus: VerificationLabel;
  creatorReportedVisitDate: string | null;
  actualRecordingDate: string | null;
  dateSeparationNote: string;
  hasHighImpactSafetyClaim: boolean;
  requiresAuthoritativeCorroboration: boolean;
} {
  const claims = params.rawClaims
    .filter((c) => c && typeof c.summary === 'string' && c.summary.trim().length >= 6)
    .slice(0, 12)
    .map((raw, idx) =>
      classifySingleClaim({
        raw,
        index: idx,
        youtubeVideoId: params.youtubeVideoId,
        existingDestinationInsights: params.existingDestinationInsights,
        currentChannelTitle: params.channelTitle,
      })
    );

  const overallClassification = determineOverallVideoClassification(claims);
  const verificationStatus = determineOverallVerificationStatus(claims);
  const creatorReportedVisitDate = sanitizeDateString(
    params.creatorReportedVisitDateRaw,
    params.youtubePublicationDate
  );
  const actualRecordingDate = sanitizeDateString(
    params.actualRecordingDateRaw,
    params.youtubePublicationDate
  );
  const dateSeparationNote = buildDateSeparationNote({
    youtubePublicationDate: params.youtubePublicationDate,
    creatorReportedVisitDate,
    actualRecordingDate,
  });
  const hasHighImpactSafetyClaim = claims.some((c) => c.isHighImpactSafetyClaim);
  const requiresAuthoritativeCorroboration = claims.some(
    (c) => c.requiresAuthoritativeCorroboration && c.verificationStatus !== 'officially_confirmed'
  );

  return {
    claims,
    overallClassification,
    verificationStatus,
    creatorReportedVisitDate,
    actualRecordingDate,
    dateSeparationNote,
    hasHighImpactSafetyClaim,
    requiresAuthoritativeCorroboration,
  };
}

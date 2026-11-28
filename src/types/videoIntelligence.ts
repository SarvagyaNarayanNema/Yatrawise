export type ExperienceClassification =
  | 'destination_pros'
  | 'destination_cons'
  | 'current_travel_updates'
  | 'neutral_experiences'
  | 'mixed_experiences';

export const EXPERIENCE_CLASSIFICATION_LABELS: Record<ExperienceClassification, string> = {
  destination_pros: 'Destination Pros',
  destination_cons: 'Destination Cons',
  current_travel_updates: 'Current Travel Updates',
  neutral_experiences: 'Neutral Information',
  mixed_experiences: 'Mixed Experiences',
};

export type VerificationLabel =
  | 'officially_confirmed'
  | 'multiple_source_supported'
  | 'traveller_reported'
  | 'unverified'
  | 'conflicting_information';

export const VERIFICATION_LABEL_TEXT: Record<VerificationLabel, string> = {
  officially_confirmed: 'Officially confirmed',
  multiple_source_supported: 'Multiple-source supported',
  traveller_reported: 'Traveller reported',
  unverified: 'Unverified',
  conflicting_information: 'Conflicting information',
};

export type ConditionScope =
  | 'permanent_characteristic'
  | 'temporary_condition'
  | 'informational';

export interface RawGeminiClaim {
  summary: string;
  evidenceQuoteOrVisual: string;
  destinationNameMentioned: string;
  featuredAttraction: string | null;
  sentiment: 'positive' | 'negative' | 'neutral' | 'temporary_update';
  conditionScope: ConditionScope;
  timestampLabel: string;
  isHighImpactSafetyClaim: boolean;
  topicTag: string;
}

export interface ExtractedTravelClaim {
  claimId: string;
  summary: string;
  evidenceQuoteOrVisual: string;
  destinationNameMentioned: string;
  featuredAttraction: string | null;
  rawSentiment: 'positive' | 'negative' | 'neutral' | 'temporary_update';
  classification: ExperienceClassification;
  conditionScope: ConditionScope;
  timestampLabel: string;
  timestampSeconds: number;
  isHighImpactSafetyClaim: boolean;
  requiresAuthoritativeCorroboration: boolean;
  publishAsOfficialAlert: boolean;
  verificationStatus: VerificationLabel;
  corroborationSourceName?: string;
  corroborationSourceUrl?: string;
  topicKey: string;
}

export type CandidateStatus =
  | 'discovered'
  | 'queued_for_analysis'
  | 'analyzing'
  | 'analyzed'
  | 'rejected_irrelevant'
  | 'failed';

export interface YouTubeVideoCandidate {
  candidateId: string;
  destinationId: string;
  destinationName: string;
  youtubeVideoId: string;
  youtubeUrl: string;
  title: string;
  description: string;
  channelId: string;
  channelTitle: string;
  thumbnailUrl: string;
  youtubePublicationDate: string;
  durationSeconds: number;
  durationLabel: string;
  viewCount: number;
  likeCount: number;
  embeddable: boolean;
  queryUsed: string;
  relevanceScore: number;
  relevanceReason: string;
  candidateStatus: CandidateStatus;
  rejectionReason?: string;
  retryCount: number;
  discoveredAtIso: string;
  metadataFetchedAtIso: string;
  lastError?: string;
}

export interface VideoAnalysisResultRecord {
  analysisId: string;
  destinationId: string;
  youtubeVideoId: string;
  modelUsed: string;
  analysisMode: 'native_youtube_video_understanding';
  analysisStatus: 'completed' | 'failed' | 'policy_restricted';
  whatCreatorIsShowing: string;
  whatCreatorIsSaying: string;
  aiSummary: string;
  destinationDiscussed: string;
  featuredAttractions: string[];
  youtubePublicationDate: string;
  creatorReportedVisitDate: string | null;
  actualRecordingDate: string | null;
  videoAnalysisDate: string;
  overallClassification: ExperienceClassification;
  claims: ExtractedTravelClaim[];
  policyComplianceNote: string;
  policyPermitsInsightPublishing: boolean;
  tokenEstimate?: number;
  errorMessage?: string;
}

export type InsightPublishStatus =
  | 'published'
  | 'embed_only_policy_guarded'
  | 'held_unverified_safety';

export interface DestinationInsightRecord {
  insightId: string;
  destinationId: string;
  destinationName: string;
  youtubeVideoId: string;
  youtubeUrl: string;
  embedUrl: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  durationLabel: string;
  viewCount: number;
  youtubePublicationDate: string;
  creatorReportedVisitDate: string | null;
  actualRecordingDate: string | null;
  videoAnalysisDate: string;
  dateSeparationNote: string;
  aiSummary: string;
  whatCreatorIsShowing: string;
  whatCreatorIsSaying: string;
  featuredAttractions: string[];
  overallClassification: ExperienceClassification;
  verificationStatus: VerificationLabel;
  hasHighImpactSafetyClaim: boolean;
  requiresAuthoritativeCorroboration: boolean;
  publishStatus: InsightPublishStatus;
  claims: ExtractedTravelClaim[];
  primaryTimestampLabel: string;
  primaryTimestampSeconds: number;
  sourceAttribution: string;
  metadataFetchedAtIso: string;
  publishedAtIso: string;
  updatedAtIso: string;
}

export type DiscoveryJobStatus =
  | 'running'
  | 'completed'
  | 'partial'
  | 'skipped_quota'
  | 'skipped_missing_credentials'
  | 'failed';

export interface VideoDiscoveryJobRecord {
  jobId: string;
  triggerType: 'scheduled' | 'manual' | 'single_video';
  destinationIds: string[];
  destinationNames: string[];
  startedAtIso: string;
  finishedAtIso: string | null;
  status: DiscoveryJobStatus;
  videosDiscovered: number;
  newVideosQueued: number;
  duplicatesSkipped: number;
  rejectedIrrelevant: number;
  videosAnalyzed: number;
  insightsPublished: number;
  failedAnalyses: number;
  youtubeQuotaUnitsUsed: number;
  geminiCallsUsed: number;
  notes: string[];
}

export interface DailyQuotaCounters {
  dateKey: string; // YYYY-MM-DD (UTC)
  youtubeUnitsUsed: number;
  youtubeDailyLimit: number;
  youtubeSearchCalls: number;
  youtubeVideoDetailCalls: number;
  geminiVideoAnalyses: number;
  geminiDailyLimit: number;
  geminiEstimatedTokens: number;
}

export interface DestinationRefreshMeta {
  destinationId: string;
  priorityTier: 'pilot' | 'high_traffic' | 'rotating';
  viewCount: number;
  lastRefreshedAtIso: string | null;
  nextEligibleRefreshAtIso: string | null;
  lastRefreshStatus: string;
  publishedInsightsCount: number;
}

export interface VideoIntelligenceMonitoringSnapshot {
  integrations: {
    youtubeConfigured: boolean;
    geminiConfigured: boolean;
    youtubeStatusMessage: string;
    geminiStatusMessage: string;
  };
  metrics: {
    totalVideosDiscovered: number;
    totalVideosAnalyzed: number;
    publishedInsights: number;
    rejectedIrrelevantVideos: number;
    unverifiedReports: number;
    failedAnalysisJobs: number;
    lastSuccessfulRefreshIso: string | null;
    nextScheduledRefreshIso: string | null;
  };
  quota: DailyQuotaCounters;
  scheduler: {
    enabled: boolean;
    running: boolean;
    intervalMinutes: number;
    pilotDestinationIds: string[];
    rotatingCursorIndex: number;
    totalCatalogDestinations: number;
  };
  recentJobs: VideoDiscoveryJobRecord[];
  recentCandidates: YouTubeVideoCandidate[];
  publishedInsightsList: DestinationInsightRecord[];
}

export interface DestinationVideoIntelligencePayload {
  destinationId: string;
  destinationName: string;
  integrations: {
    youtubeConfigured: boolean;
    geminiConfigured: boolean;
  };
  refreshMeta: DestinationRefreshMeta;
  summaryCounts: {
    totalInsights: number;
    prosCount: number;
    consCount: number;
    currentUpdatesCount: number;
    neutralCount: number;
    mixedCount: number;
    unverifiedSafetyCount: number;
  };
  insights: DestinationInsightRecord[];
  categorized: {
    latest: DestinationInsightRecord[];
    pros: DestinationInsightRecord[];
    cons: DestinationInsightRecord[];
    currentTravelUpdates: DestinationInsightRecord[];
    neutral: DestinationInsightRecord[];
    mixed: DestinationInsightRecord[];
  };
  policyNotice: string;
}

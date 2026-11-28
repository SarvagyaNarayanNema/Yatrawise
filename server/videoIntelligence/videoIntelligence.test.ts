import assert from 'node:assert/strict';
import test from 'node:test';
import { INDIA_CATALOGUE_108, PILOT_DEEP_DESTINATION_IDS } from '../../src/data/indiaCatalogue108';
import {
  RawGeminiClaim,
  VideoAnalysisResultRecord,
  YouTubeVideoCandidate,
} from '../../src/types/videoIntelligence';
import {
  classifyVideoClaimsBundle,
  parseEvidenceTimestamp,
} from './destinationExperienceClassificationService';
import {
  buildDestinationVideoIntelligencePayload,
  corroborateSafetyClaim,
  publishDestinationInsight,
} from './destinationInsightPublishingService';
import {
  ScheduledVideoRefreshService,
  selectDestinationsDueForRefresh,
} from './scheduledVideoRefreshService';
import { VideoIntelligenceStore } from './videoIntelligenceStore';
import {
  YOUTUBE_SEARCH_QUOTA_COST,
  buildDestinationYouTubeQueries,
  discoverYouTubeVideosForDestination,
  evaluateCandidateRelevance,
  formatDurationSeconds,
  parseIsoDurationToSeconds,
} from './youtubeDestinationDiscoveryService';

const jaipur = INDIA_CATALOGUE_108.find((d) => d.id === 'rj-jaipur')!;
const manali = INDIA_CATALOGUE_108.find((d) => d.id === 'hp-manali')!;

function makeCandidate(overrides?: Partial<YouTubeVideoCandidate>): YouTubeVideoCandidate {
  return {
    candidateId: `${jaipur.id}__abc123XYZ01`,
    destinationId: jaipur.id,
    destinationName: jaipur.name,
    youtubeVideoId: 'abc123XYZ01',
    youtubeUrl: 'https://www.youtube.com/watch?v=abc123XYZ01',
    title: 'Jaipur 3-Day Travel Vlog & Budget Reality Check',
    description: 'Visiting Amber Fort, Johari Bazaar, and local kachori stalls in Jaipur, Rajasthan.',
    channelId: 'ch-1',
    channelTitle: 'Nomad Bharat',
    thumbnailUrl: 'https://i.ytimg.com/vi/abc123XYZ01/hqdefault.jpg',
    youtubePublicationDate: '2026-11-20T10:00:00Z',
    durationSeconds: 740,
    durationLabel: '12:20',
    viewCount: 45200,
    likeCount: 1900,
    embeddable: true,
    queryUsed: 'Jaipur Rajasthan travel vlog',
    relevanceScore: 90,
    relevanceReason: 'Title directly references Jaipur',
    candidateStatus: 'analyzed',
    retryCount: 0,
    discoveredAtIso: '2026-11-28T10:00:00Z',
    metadataFetchedAtIso: '2026-11-28T10:00:00Z',
    ...overrides,
  };
}

test('AT-2 & AT-3: Query builder covers all 108 Indian destinations with Hindi + English keywords and relevance filter rejects noise', () => {
  assert.equal(INDIA_CATALOGUE_108.length, 108);
  for (const dest of INDIA_CATALOGUE_108) {
    const queries = buildDestinationYouTubeQueries(dest);
    assert.ok(queries.length >= 3);
    assert.ok(queries[0].includes(dest.name));
    assert.ok(queries.some((q) => /यात्रा|घूमने/.test(q)), `Hindi query missing for ${dest.name}`);
  }

  const good = evaluateCandidateRelevance({
    destination: jaipur,
    title: 'Jaipur Travel Guide 2026: Amber Fort, Street Food & Budget Stay',
    description: 'Complete Jaipur Rajasthan itinerary and food tips.',
    durationSeconds: 610,
    embeddable: true,
    privacyStatus: 'public',
  });
  assert.equal(good.eligible, true);
  assert.ok(good.score >= 60);

  const noise = evaluateCandidateRelevance({
    destination: jaipur,
    title: 'Jaipur Official Movie Trailer DJ Remix',
    description: 'Music video release',
    durationSeconds: 180,
    embeddable: true,
    privacyStatus: 'public',
  });
  assert.equal(noise.eligible, false);

  const nonEmbeddable = evaluateCandidateRelevance({
    destination: jaipur,
    title: 'Jaipur Travel Vlog',
    description: 'Jaipur Rajasthan guide',
    durationSeconds: 420,
    embeddable: false,
    privacyStatus: 'public',
  });
  assert.equal(nonEmbeddable.eligible, false);

  assert.equal(parseIsoDurationToSeconds('PT14M08S'), 848);
  assert.equal(formatDurationSeconds(848), '14:08');
  assert.deepEqual(parseEvidenceTimestamp('02:15'), { label: '02:15', seconds: 135 });
});

test('AT-5, AT-6 & AT-7: Multiple claims extracted from one video; positive + negative stay Mixed Experiences', () => {
  const rawClaims: RawGeminiClaim[] = [
    {
      summary: 'Sunrise views from Nahargarh ramparts are clear and uncrowded before 07:30.',
      evidenceQuoteOrVisual: 'Wide morning shot over Pink City with almost no queues.',
      destinationNameMentioned: 'Jaipur',
      featuredAttraction: 'Nahargarh Fort',
      sentiment: 'positive',
      conditionScope: 'permanent_characteristic',
      timestampLabel: '01:45',
      isHighImpactSafetyClaim: false,
      topicTag: 'scenery',
    },
    {
      summary: 'Old City auto fares surge sharply near Hawa Mahal after 17:00 due to heavy traffic congestion.',
      evidenceQuoteOrVisual: 'Creator shows gridlocked Badi Chaupar junction and quoted ₹350 for 3 km.',
      destinationNameMentioned: 'Jaipur',
      featuredAttraction: 'Hawa Mahal',
      sentiment: 'negative',
      conditionScope: 'permanent_characteristic',
      timestampLabel: '06:20',
      isHighImpactSafetyClaim: false,
      topicTag: 'traffic_pricing',
    },
    {
      summary: 'Rawat pyaz kachori costs roughly ₹50 per piece with quick counter service.',
      evidenceQuoteOrVisual: 'Menu board visible on screen.',
      destinationNameMentioned: 'Jaipur',
      featuredAttraction: 'Sindhi Camp',
      sentiment: 'neutral',
      conditionScope: 'informational',
      timestampLabel: '09:10',
      isHighImpactSafetyClaim: false,
      topicTag: 'local_food',
    },
  ];

  const classified = classifyVideoClaimsBundle({
    youtubeVideoId: 'abc123XYZ01',
    channelTitle: 'Nomad Bharat',
    youtubePublicationDate: '2026-11-20T10:00:00Z',
    creatorReportedVisitDateRaw: 'October 2026',
    actualRecordingDateRaw: null,
    rawClaims,
    existingDestinationInsights: [],
  });

  assert.equal(classified.claims.length, 3);
  assert.equal(classified.claims[0].classification, 'destination_pros');
  assert.equal(classified.claims[1].classification, 'destination_cons');
  assert.equal(classified.claims[2].classification, 'neutral_experiences');
  // Mixed video MUST remain mixed_experiences
  assert.equal(classified.overallClassification, 'mixed_experiences');
});

test('AT-8, AT-9 & AT-10: Temporary issues never become permanent cons; dates stay separate; single-video safety claims stay unverified until corroborated', () => {
  const store = new VideoIntelligenceStore({ persistToDisk: false });
  const rawClaims: RawGeminiClaim[] = [
    {
      summary: 'Heavy rainfall caused temporary road closure near Atal Tunnel approach road this week.',
      evidenceQuoteOrVisual: 'Barricades and wet highway visible on camera.',
      destinationNameMentioned: 'Manali',
      featuredAttraction: 'Atal Tunnel Approach',
      sentiment: 'negative', // Even if raw sentiment says negative, temporary guard MUST route to current_travel_updates!
      conditionScope: 'permanent_characteristic',
      timestampLabel: '03:40',
      isHighImpactSafetyClaim: true,
      topicTag: 'road_closure',
    },
  ];

  const classified = classifyVideoClaimsBundle({
    youtubeVideoId: 'mnl987QWE12',
    channelTitle: 'Himalaya Riders',
    youtubePublicationDate: '2026-11-25T08:00:00Z',
    // If someone mistakenly passed upload timestamp as visit date, sanitizer MUST reject it as separate!
    creatorReportedVisitDateRaw: '2026-11-25T08:00:00Z',
    actualRecordingDateRaw: null,
    rawClaims,
    existingDestinationInsights: [],
  });

  assert.equal(classified.claims[0].classification, 'current_travel_updates');
  assert.equal(classified.claims[0].conditionScope, 'temporary_condition');
  assert.equal(classified.creatorReportedVisitDate, null);
  assert.match(classified.dateSeparationNote, /never assumes upload date equals visit date/i);

  // Single YouTube video MUST NOT become officially_confirmed
  assert.equal(classified.claims[0].verificationStatus, 'unverified');
  assert.equal(classified.claims[0].requiresAuthoritativeCorroboration, true);
  assert.equal(classified.claims[0].publishAsOfficialAlert, false);

  const candidate = makeCandidate({
    candidateId: `${manali.id}__mnl987QWE12`,
    destinationId: manali.id,
    destinationName: manali.name,
    youtubeVideoId: 'mnl987QWE12',
    youtubeUrl: 'https://www.youtube.com/watch?v=mnl987QWE12',
    channelTitle: 'Himalaya Riders',
  });

  const analysis: VideoAnalysisResultRecord = {
    analysisId: `${manali.id}__mnl987QWE12`,
    destinationId: manali.id,
    youtubeVideoId: 'mnl987QWE12',
    modelUsed: 'gemini-4-hydrogen',
    analysisMode: 'native_youtube_video_understanding',
    analysisStatus: 'completed',
    whatCreatorIsShowing: 'Wet road with traffic cones.',
    whatCreatorIsSaying: 'Road briefly blocked after heavy rain.',
    aiSummary: 'Traveller reports temporary rain-related traffic hold near Atal Tunnel.',
    destinationDiscussed: 'Manali',
    featuredAttractions: ['Atal Tunnel'],
    youtubePublicationDate: candidate.youtubePublicationDate,
    creatorReportedVisitDate: classified.creatorReportedVisitDate,
    actualRecordingDate: classified.actualRecordingDate,
    videoAnalysisDate: '2026-11-28T10:00:00Z',
    overallClassification: classified.overallClassification,
    claims: classified.claims,
    policyComplianceNote: 'Compliant',
    policyPermitsInsightPublishing: true,
  };

  const pub = publishDestinationInsight({ destination: manali, candidate, analysis, store });
  assert.equal(pub.published, true);
  assert.equal(pub.insight.publishStatus, 'held_unverified_safety');

  // Authoritative corroboration upgrades it cleanly
  const corrob = corroborateSafetyClaim({
    insightId: pub.insight.insightId,
    claimId: pub.insight.claims[0].claimId,
    authoritativeSourceName: 'Himachal Pradesh Traffic Police Bulletin',
    authoritativeSourceUrl: 'https://himachal.nic.in/',
    store,
  });
  assert.equal(corrob.ok, true);
  assert.equal(corrob.insight?.verificationStatus, 'officially_confirmed');
  assert.equal(corrob.insight?.claims[0].publishAsOfficialAlert, true);
});

test('AT-11, AT-12 & AT-13: Published insights route to the correct destination with attribution and zero duplicates', () => {
  const store = new VideoIntelligenceStore({ persistToDisk: false });
  const candidate = makeCandidate();
  const classified = classifyVideoClaimsBundle({
    youtubeVideoId: candidate.youtubeVideoId,
    channelTitle: candidate.channelTitle,
    youtubePublicationDate: candidate.youtubePublicationDate,
    creatorReportedVisitDateRaw: 'November 2026',
    actualRecordingDateRaw: '2026-11-14',
    rawClaims: [
      {
        summary: 'Amber Fort courtyard architecture and early morning light are unforgettable.',
        evidenceQuoteOrVisual: 'Sunlit sandstone colonnades at 08:00 AM.',
        destinationNameMentioned: 'Jaipur',
        featuredAttraction: 'Amber Fort',
        sentiment: 'positive',
        conditionScope: 'permanent_characteristic',
        timestampLabel: '01:20',
        isHighImpactSafetyClaim: false,
        topicTag: 'architecture',
      },
    ],
    existingDestinationInsights: [],
  });

  const analysis: VideoAnalysisResultRecord = {
    analysisId: `${jaipur.id}__${candidate.youtubeVideoId}`,
    destinationId: jaipur.id,
    youtubeVideoId: candidate.youtubeVideoId,
    modelUsed: 'gemini-4-hydrogen',
    analysisMode: 'native_youtube_video_understanding',
    analysisStatus: 'completed',
    whatCreatorIsShowing: 'Amber Fort courtyards.',
    whatCreatorIsSaying: 'Arrive early at 08:00 AM.',
    aiSummary: 'Detailed walkthrough of Amber Fort with timing tips.',
    destinationDiscussed: 'Jaipur',
    featuredAttractions: ['Amber Fort'],
    youtubePublicationDate: candidate.youtubePublicationDate,
    creatorReportedVisitDate: classified.creatorReportedVisitDate,
    actualRecordingDate: classified.actualRecordingDate,
    videoAnalysisDate: '2026-11-28T10:00:00Z',
    overallClassification: classified.overallClassification,
    claims: classified.claims,
    policyComplianceNote: 'Compliant',
    policyPermitsInsightPublishing: true,
  };

  const first = publishDestinationInsight({ destination: jaipur, candidate, analysis, store });
  assert.equal(first.published, true);
  assert.equal(first.duplicateSkipped, false);

  // Duplicate attempt MUST be skipped
  const second = publishDestinationInsight({ destination: jaipur, candidate, analysis, store });
  assert.equal(second.published, false);
  assert.equal(second.duplicateSkipped, true);

  const jaipurPayload = buildDestinationVideoIntelligencePayload({
    destination: jaipur,
    store,
    recordPageView: true,
  });
  const manaliPayload = buildDestinationVideoIntelligencePayload({
    destination: manali,
    store,
  });

  assert.equal(jaipurPayload.insights.length, 1);
  assert.equal(jaipurPayload.insights[0].channelTitle, 'Nomad Bharat');
  assert.equal(jaipurPayload.insights[0].youtubeUrl, 'https://www.youtube.com/watch?v=abc123XYZ01');
  assert.equal(jaipurPayload.insights[0].embedUrl, 'https://www.youtube-nocookie.com/embed/abc123XYZ01');
  assert.equal(manaliPayload.insights.length, 0);
});

test('AT-14, AT-15 & AT-16: Priority scheduler, quota enforcement, and graceful missing-credentials behavior', async () => {
  const store = new VideoIntelligenceStore({ persistToDisk: false });

  // Priority tier 1 picks pilot destinations first
  const pilotSet = new Set<string>(PILOT_DEEP_DESTINATION_IDS);
  const batch1 = selectDestinationsDueForRefresh(store, 2);
  assert.equal(batch1.length, 2);
  assert.ok(pilotSet.has(batch1[0].id));
  assert.ok(pilotSet.has(batch1[1].id));

  // Mark all 6 pilot destinations fresh -> should pick high-traffic destination next
  for (const pid of PILOT_DEEP_DESTINATION_IDS) {
    store.markDestinationRefreshed(pid, 'completed');
  }
  const targetHighTraffic = INDIA_CATALOGUE_108.find((d) => !pilotSet.has(d.id))!;
  for (let i = 0; i < 6; i += 1) {
    store.incrementDestinationView(targetHighTraffic.id);
  }
  const batch2 = selectDestinationsDueForRefresh(store, 2);
  assert.equal(batch2[0].id, targetHighTraffic.id);

  // Quota enforcement blocks calls when daily cap is exhausted
  const state = store.getState();
  state.quota.youtubeDailyLimit = 200;
  store.recordYouTubeQuota(150, 'search');
  assert.equal(store.canSpendYouTubeQuota(YOUTUBE_SEARCH_QUOTA_COST), false);

  // Missing YOUTUBE_API_KEY never crashes discovery or scheduler
  const prevKey = process.env.YOUTUBE_API_KEY;
  delete process.env.YOUTUBE_API_KEY;
  try {
    const disc = await discoverYouTubeVideosForDestination({ destination: jaipur, store });
    assert.equal(disc.configured, false);
    assert.match(disc.errorMessage || '', /YOUTUBE_API_KEY/i);

    const scheduler = new ScheduledVideoRefreshService(store);
    const job = await scheduler.runScheduledTick();
    assert.equal(job.status, 'skipped_missing_credentials');
  } finally {
    if (prevKey !== undefined) process.env.YOUTUBE_API_KEY = prevKey;
  }
});

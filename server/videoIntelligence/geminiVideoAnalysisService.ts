import { GoogleGenAI, Type } from '@google/genai';
import type { Destination } from '../../src/types/travel.ts';
import type {
  DestinationInsightRecord,
  RawGeminiClaim,
  VideoAnalysisResultRecord,
  YouTubeVideoCandidate,
} from '../../src/types/videoIntelligence.ts';
import { classifyVideoClaimsBundle } from './destinationExperienceClassificationService.ts';
import type { VideoIntelligenceStore } from './videoIntelligenceStore.ts';

const GEMINI_VIDEO_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;

export function isGeminiApiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

function createServerGeminiClient(): GoogleGenAI | null {
  if (!isGeminiApiConfigured()) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface RawGeminiVideoAnalysisPayload {
  isRelevantToDestination: boolean;
  relevanceExplanation: string;
  whatCreatorIsShowing: string;
  whatCreatorIsSaying: string;
  aiSummary: string;
  destinationDiscussed: string;
  featuredAttractions: string[];
  creatorReportedVisitDate: string | null;
  actualRecordingDate: string | null;
  claims: RawGeminiClaim[];
}

export interface AnalyzeVideoResponse {
  ok: boolean;
  quotaBlocked?: boolean;
  notConfigured?: boolean;
  rejectedAsIrrelevant?: boolean;
  analysisResult?: VideoAnalysisResultRecord;
  dateSeparationNote?: string;
  hasHighImpactSafetyClaim?: boolean;
  requiresAuthoritativeCorroboration?: boolean;
  verificationStatus?: DestinationInsightRecord['verificationStatus'];
  errorMessage?: string;
}

/**
 * Analyzes an eligible public YouTube video URL directly using Gemini's native video understanding
 * (watching visuals AND listening to audio — never classifying from title/thumbnail alone).
 */
export async function analyzeYouTubeVideoWithGemini(params: {
  destination: Destination;
  candidate: YouTubeVideoCandidate;
  store: VideoIntelligenceStore;
}): Promise<AnalyzeVideoResponse> {
  const { destination, candidate, store } = params;
  const ai = createServerGeminiClient();

  if (!ai) {
    return {
      ok: false,
      notConfigured: true,
      errorMessage: 'GEMINI_API_KEY is not configured in server environment secrets.',
    };
  }

  if (!store.canRunGeminiAnalysis()) {
    return {
      ok: false,
      quotaBlocked: true,
      errorMessage: 'Daily Gemini video analysis limit reached. Resumes on UTC rollover.',
    };
  }

  const promptText = [
    `You are Yatra Wise's Travel Video Intelligence Analyst.`,
    `Analyze the ACTUAL visual footage and spoken audio (Hindi, English, or regional Indian languages) of this public YouTube video for destination "${destination.name}, ${destination.state}" (India).`,
    `DO NOT guess from the title alone — inspect what is genuinely shown on screen and spoken in the narration.`,
    `Video metadata context (for attribution reference only):`,
    `- Title: ${candidate.title}`,
    `- Channel: ${candidate.channelTitle}`,
    `- YouTube Publication Date: ${candidate.youtubePublicationDate}`,
    ``,
    `Extraction & Verification Rules:`,
    `1. Confirm whether this video is genuinely about visiting or experiencing ${destination.name}, ${destination.state}. Set isRelevantToDestination=false if unrelated.`,
    `2. Summarize what the creator is visually showing AND what the creator is verbally saying.`,
    `3. Extract 2 to 8 distinct, specific travel claims from the video (multiple claims per video when present).`,
    `4. For EVERY claim, provide:`,
    `   - Exact supporting timestamp in MM:SS format (e.g., "01:45") where this appears in the video.`,
    `   - Featured attraction or locality name if applicable.`,
    `   - sentiment: "positive" | "negative" | "neutral" | "temporary_update".`,
    `   - conditionScope: "permanent_characteristic" (e.g., scenic valley, narrow historic lanes, budget thalis), "temporary_condition" (e.g., recent landslide, heavy rain, temporary road closure, renovation, snowfall block), or "informational" (e.g., ticket steps, walkthrough, food menu, hotel tour).`,
    `   - isHighImpactSafetyClaim: true ONLY if claiming a road closure, landslide, flood, evacuation, emergency danger, or severe safety hazard.`,
    `5. If a video contains BOTH positive and negative observations, extract BOTH faithfully so mixed experiences stay mixed.`,
    `6. Date Separation: Extract creatorReportedVisitDate (only if creator explicitly mentions when they visited, e.g. "October 2026" or "Last Diwali") and actualRecordingDate (only if visually/verbally established). NEVER copy the YouTube publication date into visit/recording date — return null if unstated.`,
    `7. Never fabricate attractions, prices, or closures not actually present in the video.`,
  ].join('\n');

  let lastError = 'Gemini video analysis failed.';
  let lastModelAttempted: string = GEMINI_VIDEO_MODELS[0];

  for (const activeModel of GEMINI_VIDEO_MODELS) {
    lastModelAttempted = activeModel;
    try {
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: [
          {
            role: 'user',
            parts: [
              {
                fileData: {
                  fileUri: candidate.youtubeUrl,
                  mimeType: 'video/mp4',
                },
              },
              {
                text: promptText,
              },
            ],
          },
        ],
        config: {
          systemInstruction:
            'You are Yatra Wise Video Understanding Intelligence. Analyze actual video visuals and audio truthfully. Separate upload dates from visit dates, separate temporary travel conditions from permanent destination traits, preserve mixed positive+negative viewpoints, and flag high-impact safety claims accurately.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isRelevantToDestination: {
                type: Type.BOOLEAN,
                description: 'True only if the video genuinely covers the target Indian destination.',
              },
              relevanceExplanation: { type: Type.STRING },
              whatCreatorIsShowing: {
                type: Type.STRING,
                description: 'Concise factual summary of actual visual scenes shown in the video.',
              },
              whatCreatorIsSaying: {
                type: Type.STRING,
                description: 'Concise factual summary of key spoken narration points in the video.',
              },
              aiSummary: {
                type: Type.STRING,
                description: '2-3 sentence balanced traveller summary of the video.',
              },
              destinationDiscussed: { type: Type.STRING },
              featuredAttractions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              creatorReportedVisitDate: {
                type: Type.STRING,
                nullable: true,
                description: 'Visit date explicitly stated by creator, or null if not stated.',
              },
              actualRecordingDate: {
                type: Type.STRING,
                nullable: true,
                description: 'Actual recording date if clearly shown/stated, else null.',
              },
              claims: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    summary: { type: Type.STRING },
                    evidenceQuoteOrVisual: { type: Type.STRING },
                    destinationNameMentioned: { type: Type.STRING },
                    featuredAttraction: { type: Type.STRING, nullable: true },
                    sentiment: {
                      type: Type.STRING,
                      enum: ['positive', 'negative', 'neutral', 'temporary_update'],
                    },
                    conditionScope: {
                      type: Type.STRING,
                      enum: ['permanent_characteristic', 'temporary_condition', 'informational'],
                    },
                    timestampLabel: {
                      type: Type.STRING,
                      description: 'Timestamp in MM:SS format where claim appears.',
                    },
                    isHighImpactSafetyClaim: { type: Type.BOOLEAN },
                    topicTag: {
                      type: Type.STRING,
                      description: 'Short 1-3 word topic key e.g. crowds, food_price, road_access, scenery.',
                    },
                  },
                  required: [
                    'summary',
                    'evidenceQuoteOrVisual',
                    'destinationNameMentioned',
                    'sentiment',
                    'conditionScope',
                    'timestampLabel',
                    'isHighImpactSafetyClaim',
                    'topicTag',
                  ],
                },
              },
            },
            required: [
              'isRelevantToDestination',
              'relevanceExplanation',
              'whatCreatorIsShowing',
              'whatCreatorIsSaying',
              'aiSummary',
              'destinationDiscussed',
              'featuredAttractions',
              'claims',
            ],
          },
        },
      });

      const estimatedTokens =
        (response.usageMetadata?.totalTokenCount as number | undefined) ?? 3500;
      store.recordGeminiUsage(estimatedTokens);

      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText) as RawGeminiVideoAnalysisPayload;
      const nowIso = new Date().toISOString();

      if (!parsed.isRelevantToDestination) {
        store.upsertCandidate({
          ...candidate,
          candidateStatus: 'rejected_irrelevant',
          rejectionReason:
            parsed.relevanceExplanation ||
            `Gemini video analysis confirmed video does not cover ${destination.name}.`,
        });
        return {
          ok: true,
          rejectedAsIrrelevant: true,
        };
      }

      const existingInsights = store.getInsightsForDestination(destination.id);
      const classified = classifyVideoClaimsBundle({
        youtubeVideoId: candidate.youtubeVideoId,
        channelTitle: candidate.channelTitle,
        youtubePublicationDate: candidate.youtubePublicationDate,
        creatorReportedVisitDateRaw: parsed.creatorReportedVisitDate,
        actualRecordingDateRaw: parsed.actualRecordingDate,
        rawClaims: Array.isArray(parsed.claims) ? parsed.claims : [],
        existingDestinationInsights: existingInsights,
      });

      const analysisResult: VideoAnalysisResultRecord = {
        analysisId: `${destination.id}__${candidate.youtubeVideoId}`,
        destinationId: destination.id,
        youtubeVideoId: candidate.youtubeVideoId,
        modelUsed: activeModel,
        analysisMode: 'native_youtube_video_understanding',
        analysisStatus: 'completed',
        whatCreatorIsShowing: String(parsed.whatCreatorIsShowing || '').slice(0, 500),
        whatCreatorIsSaying: String(parsed.whatCreatorIsSaying || '').slice(0, 500),
        aiSummary: String(parsed.aiSummary || '').slice(0, 600),
        destinationDiscussed: String(parsed.destinationDiscussed || destination.name).slice(0, 120),
        featuredAttractions: Array.isArray(parsed.featuredAttractions)
          ? parsed.featuredAttractions.map((a) => String(a).trim()).filter(Boolean).slice(0, 8)
          : [],
        youtubePublicationDate: candidate.youtubePublicationDate,
        creatorReportedVisitDate: classified.creatorReportedVisitDate,
        actualRecordingDate: classified.actualRecordingDate,
        videoAnalysisDate: nowIso,
        overallClassification: classified.overallClassification,
        claims: classified.claims,
        policyComplianceNote:
          'Analyzed from public YouTube URL via Gemini video understanding without downloading, copying, or rehosting video files; original creator attribution & official YouTube embed retained.',
        policyPermitsInsightPublishing: true,
        tokenEstimate: estimatedTokens,
      };

      store.upsertAnalysisResult(analysisResult);
      store.upsertCandidate({
        ...candidate,
        candidateStatus: 'analyzed',
        lastError: undefined,
      });

      return {
        ok: true,
        analysisResult,
        dateSeparationNote: classified.dateSeparationNote,
        hasHighImpactSafetyClaim: classified.hasHighImpactSafetyClaim,
        requiresAuthoritativeCorroboration: classified.requiresAuthoritativeCorroboration,
        verificationStatus: classified.verificationStatus,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      lastError = msg.replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED]');
      const isTransient = /\b(429|500|502|503|504|RESOURCE_EXHAUSTED|UNAVAILABLE)\b/i.test(lastError);
      if (isTransient) {
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
      break;
    }
  }

  // Record failed analysis honestly without fabricating results
  const failedAtIso = new Date().toISOString();
  store.upsertAnalysisResult({
    analysisId: `${destination.id}__${candidate.youtubeVideoId}`,
    destinationId: destination.id,
    youtubeVideoId: candidate.youtubeVideoId,
    modelUsed: lastModelAttempted,
    analysisMode: 'native_youtube_video_understanding',
    analysisStatus: 'failed',
    whatCreatorIsShowing: '',
    whatCreatorIsSaying: '',
    aiSummary: '',
    destinationDiscussed: destination.name,
    featuredAttractions: [],
    youtubePublicationDate: candidate.youtubePublicationDate,
    creatorReportedVisitDate: null,
    actualRecordingDate: null,
    videoAnalysisDate: failedAtIso,
    overallClassification: 'neutral_experiences',
    claims: [],
    policyComplianceNote: 'Analysis did not complete.',
    policyPermitsInsightPublishing: false,
    errorMessage: lastError.slice(0, 300),
  });

  store.upsertCandidate({
    ...candidate,
    candidateStatus: 'failed',
    retryCount: candidate.retryCount + 1,
    lastError: lastError.slice(0, 300),
  });

  return {
    ok: false,
    errorMessage: lastError,
  };
}

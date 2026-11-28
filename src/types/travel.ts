export type PriceStatus =
  | 'live_provider'
  | 'sourced_estimate'
  | 'historical_estimate'
  | 'user_entered'
  | 'demonstration';

export type InformationClassification =
  | 'officially_sourced'
  | 'provider_sourced'
  | 'verified_visitor'
  | 'unverified_submission'
  | 'editorial_summary'
  | 'historical_info'
  | 'estimated_info'
  | 'demonstration_data'
  | 'unavailable';

export const INFORMATION_CLASSIFICATION_LABELS: Record<InformationClassification, string> = {
  officially_sourced: 'Officially sourced',
  provider_sourced: 'Provider-sourced',
  verified_visitor: 'Verified visitor experience',
  unverified_submission: 'Unverified visitor submission',
  editorial_summary: 'Editorial summary',
  historical_info: 'Historical information',
  estimated_info: 'Estimated information',
  demonstration_data: 'Demonstration data',
  unavailable: 'Information unavailable',
};

export type IndiaRegion =
  | 'North India'
  | 'South India'
  | 'East India'
  | 'West India'
  | 'Central India'
  | 'Northeast India'
  | 'Union Territories';

export type DataLevel = 1 | 2 | 3;
export type DataCompletenessStatus = 'CATALOGUED' | 'PARTIALLY ENRICHED' | 'DEEP RESEARCH';

export type DestinationCategory =
  | 'Heritage & Culture'
  | 'Hill Station & Mountains'
  | 'Coastal & Beaches'
  | 'Wildlife & National Park'
  | 'Spiritual & Pilgrimage'
  | 'Lakes & Backwaters'
  | 'Desert & Landscapes'
  | 'Urban & Architecture'
  | 'Islands & Marine'
  | 'Waterfalls & Valleys';

export type TravelStyle = 'budget' | 'balanced' | 'comfort' | 'premium' | 'luxury';
export type TransportMode = 'train' | 'flight' | 'bus' | 'car';
export type InterestTag =
  | 'Heritage'
  | 'Hidden Gems'
  | 'Nature'
  | 'Adventure'
  | 'Spiritual'
  | 'Food'
  | 'Photography'
  | 'Relaxation'
  | 'Family'
  | 'Couples';

export type PlaceCategory =
  | 'Famous Attraction'
  | 'Hidden Gem'
  | 'Adventure'
  | 'Historical'
  | 'Family-Friendly'
  | 'Couples'
  | 'Nature'
  | 'Spiritual'
  | 'Photography'
  | 'Relaxation';

export type FoodCategory =
  | 'Famous Local Dish'
  | 'Street Food'
  | 'Budget Restaurant'
  | 'Family Restaurant'
  | 'Cafe'
  | 'Premium Restaurant'
  | 'Vegetarian'
  | 'Vegan';

export type StayCategory = 'Hotel' | 'Hostel' | 'Dormitory' | 'Resort' | 'Homestay';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface InformationSourceRecord {
  sourceId: string;
  sourceName: string;
  sourceType: InformationClassification;
  sourceUrl?: string;
  providerIdentifier?: string;
  retrievedAt: string;
  lastUpdated: string;
  verificationStatus: 'verified' | 'provisional' | 'unverified';
}

export interface IndianStateRecord {
  stateId: string;
  stateName: string;
  stateCode: string;
  region: Exclude<IndiaRegion, 'Union Territories'>;
  country: 'India';
  overview: string;
  createdAt: string;
}

export interface IndianUnionTerritoryRecord {
  utId: string;
  utName: string;
  utCode: string;
  geographicRegion: Exclude<IndiaRegion, 'Union Territories'>;
  country: 'India';
  overview: string;
  createdAt: string;
}

export interface SeasonalityWindow {
  label: 'Peak Season' | 'Shoulder Season' | 'Off-Season / Monsoon';
  months: string;
  crowdPattern: string;
  priceEffect: string;
  historicalClimate: string;
  note: string;
  classification: InformationClassification;
  sourceName: string;
}

export interface DestinationPlace {
  id: string;
  name: string;
  description: string;
  area: string;
  category: PlaceCategory;
  tags: InterestTag[];
  coordinates: Coordinates;
  visitDurationHours: number;
  entryFeeINR: number;
  entryFeeStatus: PriceStatus;
  classification: InformationClassification;
  openHour: number;
  closeHour: number;
  hoursLabel: string;
  bestSlot: 'morning' | 'midday' | 'afternoon' | 'evening';
  accessibilityNote: string;
  sourceNote: string;
  lastUpdated: string;
}

export interface FoodSpot {
  id: string;
  name: string;
  signatureDish: string;
  address: string;
  categories: FoodCategory[];
  pricePerPersonINR: number;
  priceStatus: PriceStatus;
  classification: InformationClassification;
  hours: string;
  coordinates: Coordinates;
  dietaryTags: ('Veg' | 'Vegan-Friendly' | 'Non-Veg')[];
  editorialNote: string;
  sourceName: string;
  lastUpdated: string;
}

export interface StayOption {
  id: string;
  name: string;
  category: StayCategory;
  area: string;
  pricePerNightINR: number;
  priceStatus: PriceStatus;
  classification: InformationClassification;
  amenities: string[];
  recommendedStyle: TravelStyle;
  coordinates: Coordinates;
  editorialNote: string;
  externalSearchUrl: string;
  sourceName: string;
  lastUpdated: string;
}

export interface RealityReportItem {
  id: string;
  authorName: string;
  visitDate: string;
  sourceLabel: string;
  classification: InformationClassification;
  verificationStatus: 'verified_visit' | 'unverified_opinion';
  pros: string[];
  cons: string[];
  hiddenCosts: string[];
  crowdNote: string;
  accessibilityNote: string;
  transportChallenge: string;
  weatherSuitability: string;
  safetyNote: string;
}

export interface ShortVideoExperience {
  id: string;
  title: string;
  topic:
    | 'Destination Walkthrough'
    | 'Traveller Experience'
    | 'Food Experience'
    | 'Stay Walkthrough'
    | 'Attraction Reality'
    | 'Local Craft & Culture';
  durationLabel: string;
  creatorCredit: string;
  licenseType: 'Curated Field Dispatch' | 'Authorised Creator Story';
  classification: InformationClassification;
  recordedSeason: string;
  summary: string;
  chapters: { time: string; label: string; insight: string }[];
  thumbnailUrl: string;
}

export interface CompletenessDetail {
  percentage: number;
  status: DataCompletenessStatus;
  availableModules: string[];
  unavailableModules: string[];
}

export interface Destination {
  id: string;
  slug: string;
  name: string;
  state: string;
  stateId?: string;
  utId?: string;
  isUnionTerritory: boolean;
  region: Exclude<IndiaRegion, 'Union Territories'>;
  country: 'India';
  regionLabel: string;
  category: DestinationCategory;
  searchAliases: string[];
  tagline: string;
  shortDescription: string;
  heroImage?: string;
  heroCaption?: string;
  coordinates: Coordinates;
  dataLevel: DataLevel;
  verificationStatus: 'deeply_researched' | 'partially_enriched' | 'catalogued_only';
  completeness: CompletenessDetail;
  primarySource: InformationSourceRecord;
  historySummary?: string;
  cultureTraditions?: string;
  bestTimeToVisit?: string;
  localTransportGuide?: string;
  localTransportDailyINR: number;
  estimatedDailySpendRangeINR: [number, number];
  localEtiquette: string[];
  seasonality: SeasonalityWindow[];
  historicalClimateSummary?: string;
  places: DestinationPlace[];
  foodSpots: FoodSpot[];
  stays: StayOption[];
  realityReports: RealityReportItem[];
  videos: ShortVideoExperience[];
  emergencyNote: string;
  createdAt: string;
  updatedAt: string;
  dataFreshness: string;
}

export interface OriginCity {
  name: string;
  state: string;
  coordinates: Coordinates;
}

export interface BudgetInput {
  originCity: string;
  destination: Destination;
  days: number;
  travellers: number;
  budgetTotalINR: number;
  transportMode: TransportMode;
  travelStyle: TravelStyle;
  accommodationId?: string;
  selectedAttractionIds?: string[];
  customEmergencyReservePct?: number;
}

export interface BudgetLineItem {
  key: 'intercity' | 'accommodation' | 'food' | 'attractions' | 'localTransport' | 'emergencyReserve' | 'misc';
  label: string;
  amountINR: number;
  perPersonINR: number;
  priceStatus: PriceStatus;
  classification: InformationClassification;
  sourceNote: string;
  calculationDetail: string;
}

export interface BudgetAlternativeSuggestion {
  id: string;
  title: string;
  detail: string;
  savingsINR: number;
  actionType: 'switch_stay' | 'switch_transport' | 'switch_style';
  targetValue: string;
}

export interface BudgetCalculationResult {
  budgetTotalINR: number;
  perPersonBudgetINR: number;
  estimatedTotalINR: number;
  estimatedPerPersonINR: number;
  deltaINR: number;
  status: 'within_budget' | 'tight' | 'over_budget';
  budgetLockTriggered: boolean;
  budgetLockMessage: string;
  estimateConfidence: 'defensible' | 'provisional';
  estimateConfidenceNote: string;
  lineItems: BudgetLineItem[];
  selectedStay: StayOption | null;
  alternatives: BudgetAlternativeSuggestion[];
  distanceFromOriginKm: number;
}

export interface StyleBudgetExample {
  style: TravelStyle;
  label: string;
  estimatedTotalINR: number;
  perPersonPerDayINR: number;
  classification: InformationClassification;
  summary: string;
}

export interface ItineraryStop {
  id: string;
  slot: 'Morning' | 'Midday' | 'Afternoon' | 'Evening';
  startTime: string;
  endTime: string;
  type: 'attraction' | 'meal';
  placeId: string;
  title: string;
  area: string;
  category: string;
  costPerPersonINR: number;
  totalCostINR: number;
  priceStatus: PriceStatus;
  coordinates: Coordinates;
  travelFromPrevKm: number;
  travelMinutesFromPrev: number;
  notes: string;
}

export interface ItineraryDay {
  dayNumber: number;
  theme: string;
  stops: ItineraryStop[];
  totalDistanceKm: number;
  estimatedDayActivityINR: number;
}

export interface GeneratedItinerary {
  destinationId: string;
  destinationName: string;
  dataLevel: DataLevel;
  isProvisionalOutline: boolean;
  days: ItineraryDay[];
  includedAttractionIds: string[];
  validationChecks: string[];
}

export interface PlanBAlternative {
  place: DestinationPlace;
  distanceFromReplacedKm: number;
  costDeltaTotalINR: number;
  hoursLabel: string;
  reason: string;
}

export interface BudgetDiscoveryMatch {
  destination: Destination;
  budgetResult: BudgetCalculationResult;
  matchScore: number;
  matchedInterests: InterestTag[];
  recommendedTransport: TransportMode;
  verdictLabel: 'Comfortable Fit' | 'Tight Fit' | 'Provisional Fit' | 'Over Budget';
}

export interface SavedTripRecord {
  tripId: string;
  ownerId: string;
  title: string;
  destinationId: string;
  destinationName: string;
  originCity: string;
  startDate: string;
  days: number;
  travellers: number;
  budgetTotal: number;
  estimatedTotal: number;
  budgetStatus: 'within_budget' | 'tight' | 'over_budget';
  accommodationId: string;
  transportMode: TransportMode;
  travelStyle: TravelStyle;
  interests: InterestTag[];
  notes: string;
  itinerary: GeneratedItinerary;
  groupMemberNames: string[];
  expenses: TripExpenseRecord[];
  status: 'draft' | 'planned' | 'archived';
  storageSource: 'firestore' | 'local';
  createdAtIso: string;
  updatedAtIso: string;
  decisionSnapshot?: TripDecisionSnapshot;
}

export interface TripExpenseRecord {
  expenseId: string;
  tripId: string;
  category: 'transport' | 'accommodation' | 'food' | 'attractions' | 'local_transport' | 'emergency' | 'misc';
  label: string;
  amount: number;
  paidBy: string;
  priceSource: PriceStatus;
  createdAtIso: string;
}

export interface EmergencyFacility {
  id: string;
  name: string;
  type: 'Hospital' | 'Police Station' | 'Pharmacy';
  address: string;
  phone?: string;
  coordinates: Coordinates;
  distanceKm?: number;
  openNow?: boolean;
  googleMapsUri?: string;
  source: 'Google Places API (Live)' | 'Official Directory Reference';
  classification: InformationClassification;
  lastUpdated: string;
}

export interface AiEditorialBrief {
  editorialHeadline: string;
  whyItFits: string;
  budgetWisdom: string;
  localEtiquette: string[];
  planBAdvice: string;
}

export interface DestinationImportRecord {
  destination_id: string;
  destination_name: string;
  state_or_ut_id: string;
  destination_category: DestinationCategory;
  short_description: string;
  latitude: number;
  longitude: number;
  search_aliases?: string[];
  source_name: string;
  source_url?: string;
}

export interface ImportValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  acceptedRecords: DestinationImportRecord[];
}

/* ============================================================================
 * MODULES A–H: INTELLIGENT TRAVEL DECISION & BUDGETLOCK SYSTEM TYPES
 * ============================================================================ */

export type ExtendedInterestTag =
  | 'Adventure'
  | 'Mountains'
  | 'Nature'
  | 'Beaches'
  | 'Wildlife'
  | 'History'
  | 'Food'
  | 'Culture'
  | 'Spirituality'
  | 'Photography'
  | 'Relaxation'
  | 'Shopping';

export type BudgetInputType = 'total_group' | 'per_person';

export type ExtendedTransportMode =
  | 'train'
  | 'bus'
  | 'flight'
  | 'car'
  | 'motorcycle'
  | 'taxi'
  | 'public_transit';

export type TripDirection = 'round_trip' | 'one_way';

export type RouteStylePreference =
  | 'fastest'
  | 'cheapest'
  | 'scenic'
  | 'adventure'
  | 'nature_photo'
  | 'relaxed_road'
  | 'food_culture';

export type PricingBasis =
  | 'per_person'
  | 'per_group'
  | 'per_room'
  | 'per_bed'
  | 'per_night'
  | 'one_time'
  | 'daily_per_person'
  | 'daily_per_vehicle';

export type PriceReliabilityTier =
  | 'live_provider'
  | 'provider_sourced'
  | 'historical_estimate'
  | 'user_entered'
  | 'app_estimate'
  | 'demonstration'
  | 'unavailable';

export interface PriceMetadata {
  tier: PriceReliabilityTier;
  label: string;
  sourceName: string;
  lastCheckedIso: string;
  disclaimer: string;
}

/* --- Module A: Destination Comparison --- */
export interface DestinationDiscoveryInput {
  originCity: string;
  budgetAmountINR: number;
  budgetType: BudgetInputType;
  travellers: number;
  days: number;
  startDate: string;
  flexibleDates: boolean;
  interests: ExtendedInterestTag[];
  travelStyle: TravelStyle;
  preferredTransport: ExtendedTransportMode | 'compare_all';
  maxDistanceKm?: number;
  regionFilter?: string;
  enrichedOnly?: boolean;
}

export interface DestinationRecommendationItem {
  destination: Destination;
  distanceFromOriginKm: number;
  estimatedTravelTimeLabel: string;
  bestTransportOption: ExtendedTransportMode;
  estimatedTransportTotalINR: number;
  estimatedStayTotalINR: number;
  estimatedFoodTotalINR: number;
  estimatedActivitiesTotalINR: number;
  estimatedLocalTransportINR: number;
  estimatedMiscINR: number;
  emergencyReserveINR: number;
  estimatedCompleteTripINR: number;
  estimatedPerPersonINR: number;
  approvedGroupBudgetINR: number;
  remainingAfterTripINR: number;
  budgetFitStatus: 'comfortable' | 'tight' | 'over_budget';
  seasonLabel: 'Peak Season' | 'Shoulder Season' | 'Off-Season / Monsoon';
  seasonNote: string;
  crowdPattern: string;
  matchedInterests: ExtendedInterestTag[];
  topAttractionsPreview: string[];
  practicalHighlights: string[];
  practicalCaution: string;
  recommendationReasons: string[];
  dataReliabilityLabel: string;
  comparisonRankScore: number;
}

/* --- Module B: Smart Transport Comparison --- */
export interface TransportOptionItem {
  id: string;
  mode: ExtendedTransportMode;
  modeLabel: string;
  serviceTier: string;
  available: boolean;
  unavailableReason?: string;
  tripDirection: TripDirection;
  outboundCostGroupINR: number;
  returnCostGroupINR: number;
  totalGroupCostINR: number;
  perPersonCostINR: number;
  pricingBasis: PricingBasis;
  pricingFormula: string;
  durationOneWayHours: number;
  durationLabel: string;
  transfersCount: number;
  stopsSummary: string;
  comfortLevel: 'Basic' | 'Standard' | 'Comfortable' | 'High Comfort';
  convenienceNote: string;
  availabilityNote: string;
  cancellationPolicyNote: string;
  vehicleCount?: number;
  fuelAndTollDetail?: string;
  externalBookingLabel: string;
  externalBookingUrl: string;
  priceMeta: PriceMetadata;
  badges: ('Cheapest' | 'Fastest' | 'Best Overall')[];
  recommendationReason?: string;
}

export interface TransportComparisonResult {
  originCity: string;
  destinationName: string;
  distanceKm: number;
  roadDistanceKm: number;
  tripDirection: TripDirection;
  travellers: number;
  isIslandDestination: boolean;
  options: TransportOptionItem[];
  cheapestId: string | null;
  fastestId: string | null;
  bestOverallId: string | null;
  cheapestExplanation: string;
  fastestExplanation: string;
  bestOverallExplanation: string;
  lastUpdatedIso: string;
}

/* --- Module C: Journey Your Way (Scenic & Adventure Routes) --- */
export interface RouteStopItem {
  id: string;
  name: string;
  stateOrRegion: string;
  stopType: 'on_route' | 'detour';
  category: 'Scenic' | 'Heritage' | 'Nature & Photography' | 'Food & Culture' | 'Adventure' | 'Spiritual';
  coordinates: Coordinates;
  extraDistanceKm: number;
  extraTimeMinutes: number;
  estimatedEntryAndStopCostPerPersonINR: number;
  highlight: string;
  accessibilityNote: string;
  permitOrSafetyNote?: string;
  verifiedSource: string;
}

export interface RouteAlternativeOption {
  id: string;
  title: string;
  style: RouteStylePreference;
  isDirect: boolean;
  corridorSummary: string;
  highwayOrPathNote: string;
  baseDistanceKm: number;
  extraDistanceKm: number;
  totalDistanceKm: number;
  baseTravelHours: number;
  extraTravelHours: number;
  totalTravelHours: number;
  extraFuelAndTollGroupINR: number;
  stops: RouteStopItem[];
  permitAndSafetyNotes: string[];
  suitabilityNote: string;
  compatibleModes: ExtendedTransportMode[];
  isCuratedCorridor: boolean;
  sourceNote: string;
  mapsDirectionsUrl: string;
}

/* --- Module D: Smart Date Advisor --- */
export interface DateWindowRecommendation {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
  seasonType: 'Peak Season' | 'Shoulder Season' | 'Off-Season / Monsoon';
  crowdLevel: 'Low' | 'Moderate' | 'High';
  priceMultiplier: number;
  estimatedTripTotalINR: number;
  savingsVsCurrentINR: number;
  historicalClimateSummary: string;
  festivalOrEventNote: string;
  attractionScheduleNote: string;
  pros: string[];
  cons: string[];
  dataClassificationNote: string;
}

export interface DateAdvisorResult {
  destinationName: string;
  selectedStartDate: string;
  selectedEndDate: string;
  selectedEvaluation: DateWindowRecommendation;
  alternatives: DateWindowRecommendation[];
  liveWeatherDisclaimer: string;
  priceDisclaimer: string;
}

/* --- Module E & F: Complete 10-Category Trip Cost & Hard BudgetLock --- */
export interface OptionalExperienceItem {
  id: string;
  title: string;
  category: string;
  pricingBasis: 'per_person' | 'per_group';
  unitCostINR: number;
  durationLabel: string;
  note: string;
  priceMeta: PriceMetadata;
}

export type CompleteCostCategoryKey =
  | 'outboundTransport'
  | 'returnTransport'
  | 'accommodation'
  | 'food'
  | 'activities'
  | 'localTransport'
  | 'routeDetours'
  | 'optionalExperiences'
  | 'emergencyReserve'
  | 'misc';

export interface CompleteCostLineItem {
  key: CompleteCostCategoryKey;
  label: string;
  groupAmountINR: number;
  perPersonAmountINR: number;
  pricingBasis: PricingBasis;
  formulaDetail: string;
  priceMeta: PriceMetadata;
  isProtectedReserve?: boolean;
}

export interface BudgetExtensionEntry {
  id: string;
  timestampIso: string;
  previousApprovedBudgetINR: number;
  additionalAmountINR: number;
  newApprovedBudgetINR: number;
  reason: string;
  triggeredByLabel?: string;
}

export interface CompleteTripCostInput {
  originCity: string;
  destination: Destination;
  days: number;
  travellers: number;
  originalBudgetGroupINR: number;
  approvedBudgetGroupINR: number;
  budgetInputType: BudgetInputType;
  travelStyle: TravelStyle;
  tripDirection: TripDirection;
  selectedTransportOption: TransportOptionItem;
  selectedRouteOption?: RouteAlternativeOption | null;
  selectedRouteStopIds?: string[];
  accommodationId?: string;
  customStayNightlyINR?: number;
  selectedAttractionIds?: string[];
  selectedOptionalExperiences?: OptionalExperienceItem[];
  seasonalPriceMultiplier?: number;
  emergencyReservePct?: number;
  extraInterDestinationTransferINR?: number;
  extraNearbyDestinationCostINR?: number;
}

export interface CompleteTripCostSummary {
  originalBudgetGroupINR: number;
  approvedBudgetGroupINR: number;
  budgetExtensionsTotalINR: number;
  originalBudgetPerPersonINR: number;
  approvedBudgetPerPersonINR: number;
  spendableTripCostINR: number;
  emergencyReserveINR: number;
  estimatedCompleteTripINR: number;
  estimatedPerPersonINR: number;
  remainingSpendableBudgetINR: number;
  remainingIncludingReserveINR: number;
  overrunAmountINR: number;
  exceedsApprovedBudget: boolean;
  touchesEmergencyReserve: boolean;
  status: 'comfortable' | 'tight' | 'over_budget';
  lineItems: CompleteCostLineItem[];
  selectedStay: StayOption | null;
  nights: number;
  estimateConfidence: 'defensible' | 'provisional';
  estimateConfidenceNote: string;
  lastCalculatedIso: string;
}

export interface BudgetLockAlternativeAction {
  id: string;
  title: string;
  description: string;
  savingsINR: number;
  actionKind:
    | 'switch_stay'
    | 'switch_transport'
    | 'switch_style'
    | 'remove_route_detour'
    | 'remove_optional_exp';
  targetValue: string;
}

export interface BudgetLockEvaluation {
  allowed: boolean;
  requiresBudgetExtension: boolean;
  touchesEmergencyReserve: boolean;
  proposedLabel: string;
  currentApprovedBudgetINR: number;
  originalBudgetINR: number;
  currentCompleteTotalINR: number;
  projectedCompleteTotalINR: number;
  additionalAmountRequiredINR: number;
  reserveAmountINR: number;
  warningMessage: string;
  alternatives: BudgetLockAlternativeAction[];
}

export interface PriceUpdateNotice {
  id: string;
  categoryLabel: string;
  previousAmountINR: number;
  updatedAmountINR: number;
  deltaINR: number;
  detectedAtIso: string;
  exceedsApprovedBudget: boolean;
  note: string;
}

/* --- Module H: Extend My Trip --- */
export type TripExtensionMode = 'extend_current' | 'add_nearby';

export type TripExtensionPreference =
  | 'Adventure'
  | 'Nature & Relaxation'
  | 'Sightseeing'
  | 'Food & Culture'
  | 'History & Heritage'
  | 'Budget-Friendly'
  | 'Balanced';

export interface NearbyExtensionCandidate {
  destination: Destination;
  distanceFromBaseKm: number;
  estimatedTransferHours: number;
  estimatedTransferGroupINR: number;
  feasibilityLabel: 'Ideal short transfer' | 'Half-day road/rail transfer' | 'Longer regional hop';
  reason: string;
}

export interface TripExtensionProposal {
  mode: TripExtensionMode;
  extraDays: number;
  preference: TripExtensionPreference;
  originalDays: number;
  extendedDays: number;
  originalEndDate: string;
  extendedEndDate: string;
  baseDestination: Destination;
  nearbyDestination?: NearbyExtensionCandidate | null;
  originalTotalINR: number;
  extendedTotalINR: number;
  additionalCostINR: number;
  originalPerPersonINR: number;
  extendedPerPersonINR: number;
  costBreakdownDiff: {
    label: string;
    originalINR: number;
    extendedINR: number;
    deltaINR: number;
  }[];
  extendedItinerary: GeneratedItinerary;
  budgetLock: BudgetLockEvaluation;
  providerRecheckNotices: string[];
}

/* --- Persisted Snapshot inside SavedTripRecord --- */
export interface TripDecisionSnapshot {
  originalBudgetGroupINR: number;
  approvedBudgetGroupINR: number;
  budgetInputType: BudgetInputType;
  budgetExtensions: BudgetExtensionEntry[];
  extendedTransportMode: ExtendedTransportMode;
  tripDirection: TripDirection;
  selectedTransportId?: string;
  selectedRouteId?: string;
  selectedRouteStopIds?: string[];
  selectedOptionalExperienceIds?: string[];
  extendedInterests?: ExtendedInterestTag[];
  seasonalMultiplier?: number;
  lastGeneratedAtIso?: string;
  extensionHistory?: {
    appliedAtIso: string;
    extraDays: number;
    mode: TripExtensionMode;
    nearbyDestinationName?: string;
    addedCostINR: number;
  }[];
}


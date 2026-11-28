import {
  BudgetInputType,
  ExtendedInterestTag,
  ExtendedTransportMode,
  InterestTag,
  PriceMetadata,
  PriceReliabilityTier,
  TransportMode,
} from '../types/travel';

export const PRICE_RELIABILITY_LABELS: Record<PriceReliabilityTier, string> = {
  live_provider: 'Live Provider Price',
  provider_sourced: 'Provider-Sourced Fare / Tariff',
  historical_estimate: 'Historical Estimate',
  user_entered: 'User-Entered Amount',
  app_estimate: 'Estimated Reference Price',
  demonstration: 'Sample / Demonstration',
  unavailable: 'Unavailable — Verify Directly',
};

export const ALL_EXTENDED_INTERESTS: ExtendedInterestTag[] = [
  'Adventure',
  'Mountains',
  'Nature',
  'Beaches',
  'Wildlife',
  'History',
  'Food',
  'Culture',
  'Spirituality',
  'Photography',
  'Relaxation',
  'Shopping',
];

export function createPriceMeta(params: {
  tier: PriceReliabilityTier;
  sourceName: string;
  disclaimer?: string;
}): PriceMetadata {
  const { tier, sourceName, disclaimer } = params;
  return {
    tier,
    label: PRICE_RELIABILITY_LABELS[tier],
    sourceName,
    lastCheckedIso: new Date().toISOString(),
    disclaimer:
      disclaimer ??
      'Estimated reference only. Verify exact tariffs and live availability directly with the provider before booking.',
  };
}

/**
 * Converts user's budget input (either Total Group or Per Person) into Group Budget INR.
 */
export function resolveGroupBudgetINR(
  budgetAmountINR: number,
  budgetType: BudgetInputType,
  travellers: number
): number {
  const safeAmount = Math.max(1000, Math.round(Number(budgetAmountINR) || 0));
  const safeTravellers = Math.min(20, Math.max(1, Math.round(travellers || 1)));
  return budgetType === 'per_person' ? safeAmount * safeTravellers : safeAmount;
}

/**
 * Maps ExtendedTransportMode (7 modes) safely onto the 4 core Firestore-validated
 * transportMode values while preserving the exact mode inside decisionSnapshot.
 */
export function toFirestoreTransportMode(mode: ExtendedTransportMode): TransportMode {
  if (mode === 'train' || mode === 'flight' || mode === 'bus' || mode === 'car') {
    return mode;
  }
  if (mode === 'motorcycle' || mode === 'taxi') {
    return 'car';
  }
  return 'bus';
}

/**
 * Maps the 12 ExtendedInterestTag items to the legacy InterestTag union for compatibility
 * with existing itinerary & Firestore schemas.
 */
export function toLegacyInterests(extended: ExtendedInterestTag[]): InterestTag[] {
  const map: Record<ExtendedInterestTag, InterestTag> = {
    Adventure: 'Adventure',
    Mountains: 'Nature',
    Nature: 'Nature',
    Beaches: 'Relaxation',
    Wildlife: 'Nature',
    History: 'Heritage',
    Food: 'Food',
    Culture: 'Heritage',
    Spirituality: 'Spiritual',
    Photography: 'Photography',
    Relaxation: 'Relaxation',
    Shopping: 'Family',
  };
  const out = new Set<InterestTag>();
  extended.forEach((tag) => out.add(map[tag]));
  return out.size > 0 ? Array.from(out) : ['Heritage', 'Nature'];
}

export function fromLegacyInterests(legacy: InterestTag[]): ExtendedInterestTag[] {
  const map: Record<InterestTag, ExtendedInterestTag> = {
    Heritage: 'History',
    'Hidden Gems': 'Culture',
    Nature: 'Nature',
    Adventure: 'Adventure',
    Spiritual: 'Spirituality',
    Food: 'Food',
    Photography: 'Photography',
    Relaxation: 'Relaxation',
    Family: 'Culture',
    Couples: 'Relaxation',
  };
  const out = new Set<ExtendedInterestTag>();
  legacy.forEach((t) => out.add(map[t]));
  return out.size > 0 ? Array.from(out) : ['History', 'Nature', 'Food'];
}

export function addDaysToIsoDate(isoDate: string, daysToAdd: number): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + Math.max(0, daysToAdd));
    return fallback.toISOString().slice(0, 10);
  }
  parsed.setUTCDate(parsed.getUTCDate() + daysToAdd);
  return parsed.toISOString().slice(0, 10);
}

export function formatDisplayDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function getMonthIndexFromIso(isoDate: string): number {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return 10; // November fallback
  return parsed.getUTCMonth(); // 0-11
}

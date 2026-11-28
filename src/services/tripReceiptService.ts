import {
  BudgetExtensionEntry,
  CompleteCostCategoryKey,
  CompleteTripCostSummary,
  Destination,
  OptionalExperienceItem,
  PriceMetadata,
  PriceReliabilityTier,
  PricingBasis,
  RouteAlternativeOption,
  TransportOptionItem,
  TravelStyle,
  TripDirection,
} from '../types/travel';
import { TRAVEL_STYLE_META } from './budgetEngine';
import { PRICE_RELIABILITY_LABELS, formatDisplayDate } from './priceReliabilityService';

export type ReceiptStatus = 'confirmed' | 'provisional_over_budget';

export type SpendableExpenseKey = Exclude<CompleteCostCategoryKey, 'emergencyReserve'>;

export interface ReceiptExpenseRow {
  key: SpendableExpenseKey;
  label: string;
  selectedOption: string;
  detail: string;
  groupAmountINR: number;
  perPersonAmountINR: number;
  pricingBasis: PricingBasis;
  pricingBasisLabel: string;
  priceMeta: PriceMetadata;
  reliabilityBucket: 'provider_sourced' | 'user_entered' | 'estimated';
  isEditable: boolean;
}

export interface CostReliabilityTierSlice {
  tier: PriceReliabilityTier;
  label: string;
  amountINR: number;
  pct: number;
  itemCount: number;
}

export interface TripCostReliabilitySummary {
  totalSpendableINR: number;
  providerSourcedINR: number;
  userEnteredINR: number;
  estimatedINR: number;
  providerSourcedPct: number;
  userEnteredPct: number;
  estimatedPct: number;
  tierBreakdown: CostReliabilityTierSlice[];
  lastRetrievedIso: string;
  explanationNote: string;
}

export interface TripLedgerVersionSnapshot {
  versionId: string;
  capturedAtIso: string;
  destinationId: string;
  destinationName: string;
  days: number;
  nights: number;
  travellers: number;
  travelStyle: TravelStyle;
  travelStyleLabel: string;
  transportMode: string;
  transportLabel: string;
  tripDirection: TripDirection;
  routeId: string;
  routeLabel: string;
  selectedRouteStopIds: string[];
  accommodationId?: string;
  accommodationLabel: string;
  foodPreference: string;
  optionalExperienceIds: string[];
  optionalExperiencesCount: number;
  spendableSubtotalINR: number;
  emergencyReserveINR: number;
  completeEstimatedTripCostINR: number;
  approvedBudgetINR: number;
  remainingBudgetINR: number;
}

export interface TripRevisionDiffItem {
  field: string;
  original: string;
  revised: string;
}

export interface TripRevisionComparison {
  hasChanges: boolean;
  originalVersion: TripLedgerVersionSnapshot;
  revisedVersion: TripLedgerVersionSnapshot;
  costDeltaINR: number;
  savingsINR: number;
  additionalSpendingINR: number;
  newRemainingBudgetINR: number;
  changedFields: TripRevisionDiffItem[];
}

export interface TripReceiptModel {
  receiptReferenceCode: string;
  issuedAtLabel: string;
  issuedAtIso: string;
  receiptStatus: ReceiptStatus;
  canGenerateConfirmedBill: boolean;
  touchesEmergencyReserve: boolean;
  statusLabel: string;
  invoiceDisclaimer: string;
  tripInfo: {
    destinationId: string;
    destinationName: string;
    stateName: string;
    countryName: string;
    originCity: string;
    days: number;
    nights: number;
    travellers: number;
    travelStyle: TravelStyle;
    travelStyleLabel: string;
    selectedTransportMode: string;
    selectedTransportLabel: string;
    transportTier: string;
    tripDirection: TripDirection;
    tripDirectionLabel: string;
    routeId: string;
    routeLabel: string;
    selectedRouteStopsCount: number;
    travelDatesLabel: string;
    accommodationId?: string;
    accommodationLabel: string;
    foodPreference: string;
    attractionsCount: number;
    optionalExperiencesCount: number;
  };
  expenseLines: ReceiptExpenseRow[];
  plannedSpendableSubtotalINR: number;
  emergencyReserveINR: number;
  costReliability: TripCostReliabilitySummary;
  budgetSummary: {
    originalBudgetINR: number;
    approvedExtendedBudgetINR: number;
    amountExtendedINR: number;
    hasBudgetExtension: boolean;
    completeEstimatedTripCostINR: number;
    totalCostPerPersonINR: number;
    remainingBudgetINR: number;
    overrunAmountINR: number;
    emergencyReserveINR: number;
    budgetUtilisationPct: number;
    extensions: BudgetExtensionEntry[];
  };
  estimateConfidenceNote: string;
}

export interface BuildTripReceiptInput {
  destination: Destination;
  originCity: string;
  days: number;
  travellers: number;
  startDate: string;
  flexibleDates: boolean;
  travelStyle: TravelStyle;
  tripDirection: TripDirection;
  selectedTransportOption: TransportOptionItem;
  activeRouteOption: RouteAlternativeOption | null;
  selectedRouteStopIds: string[];
  foodPreference: string;
  attractionsCount: number;
  selectedOptionalExperiences: OptionalExperienceItem[];
  costSummary: CompleteTripCostSummary;
  budgetExtensions: BudgetExtensionEntry[];
  issuedDate?: Date;
}

export const THERMAL_LEDGER_INVOICE_DISCLAIMER =
  'Estimated trip expenses — not a confirmed booking invoice.';

const PRICING_BASIS_LABELS: Record<PricingBasis, string> = {
  per_person: 'Per person',
  per_group: 'Per group',
  per_room: 'Per room / night',
  per_bed: 'Per bed / night',
  per_night: 'Per night',
  daily_per_person: 'Daily per person',
  daily_per_vehicle: 'Daily per vehicle',
  one_time: 'One-time add-on',
};

const DISPLAY_LABELS_BY_KEY: Record<SpendableExpenseKey, string> = {
  outboundTransport: 'Outbound transportation',
  returnTransport: 'Return transportation',
  accommodation: 'Accommodation',
  food: 'Food',
  activities: 'Attraction fees & activities',
  localTransport: 'Local transportation',
  routeDetours: 'Selected route detours',
  optionalExperiences: 'Additional experiences',
  misc: 'Daily travel incidentals',
};

function addDaysIso(startDateIso: string, deltaDays: number): string {
  const parsed = new Date(`${startDateIso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return startDateIso;
  parsed.setDate(parsed.getDate() + Math.max(0, deltaDays));
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTravelDateRange(
  startDate: string,
  days: number,
  flexibleDates: boolean
): string {
  if (flexibleDates) {
    return `Flexible window (${days} day${days === 1 ? '' : 's'})`;
  }
  const startLabel = formatDisplayDate(startDate);
  if (days <= 1) return startLabel;
  const endIso = addDaysIso(startDate, days - 1);
  return `${startLabel} – ${formatDisplayDate(endIso)}`;
}

function buildReferenceCode(destination: Destination, days: number, travellers: number): string {
  const letters = destination.name
    .replace(/[^A-Za-z]/g, '')
    .slice(0, 3)
    .toUpperCase()
    .padEnd(3, 'X');
  return `YW-${letters}-${days}D${travellers}P`;
}

function classifyReliabilityBucket(
  tier: PriceReliabilityTier
): 'provider_sourced' | 'user_entered' | 'estimated' {
  if (tier === 'live_provider' || tier === 'provider_sourced') {
    return 'provider_sourced';
  }
  if (tier === 'user_entered') {
    return 'user_entered';
  }
  return 'estimated';
}

function distributeRoundedPercentages(values: number[]): number[] {
  const total = values.reduce((s, v) => s + v, 0);
  if (total <= 0) return values.map((_, idx) => (idx === values.length - 1 ? 100 : 0));

  const exact = values.map((v) => (v / total) * 100);
  const floors = exact.map((e) => Math.floor(e));
  let remainder = 100 - floors.reduce((s, f) => s + f, 0);

  const order = exact
    .map((e, idx) => ({ idx, frac: e - floors[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainder; i += 1) {
    floors[order[i % order.length].idx] += 1;
  }
  return floors;
}

/**
 * Calculates real INR-weighted Trip Cost Confidence directly from the canonical
 * `CompleteTripCostSummary` spendable line items (never arbitrary AI scores).
 */
export function computeCostReliability(
  costSummary: CompleteTripCostSummary
): TripCostReliabilitySummary {
  const spendableItems = costSummary.lineItems.filter((item) => !item.isProtectedReserve);
  const totalSpendableINR = spendableItems.reduce((s, i) => s + i.groupAmountINR, 0);

  let providerSourcedINR = 0;
  let userEnteredINR = 0;
  let estimatedINR = 0;

  const tierMap = new Map<PriceReliabilityTier, { amountINR: number; itemCount: number }>();
  let latestIso = costSummary.lastCalculatedIso;

  for (const item of spendableItems) {
    const tier = item.priceMeta.tier;
    const bucket = classifyReliabilityBucket(tier);
    if (bucket === 'provider_sourced') providerSourcedINR += item.groupAmountINR;
    else if (bucket === 'user_entered') userEnteredINR += item.groupAmountINR;
    else estimatedINR += item.groupAmountINR;

    const existing = tierMap.get(tier) ?? { amountINR: 0, itemCount: 0 };
    existing.amountINR += item.groupAmountINR;
    existing.itemCount += 1;
    tierMap.set(tier, existing);

    if (item.priceMeta.lastCheckedIso && item.priceMeta.lastCheckedIso > latestIso) {
      latestIso = item.priceMeta.lastCheckedIso;
    }
  }

  const [providerSourcedPct, userEnteredPct, estimatedPct] = distributeRoundedPercentages([
    providerSourcedINR,
    userEnteredINR,
    estimatedINR,
  ]);

  const tierEntries = Array.from(tierMap.entries()).sort((a, b) => b[1].amountINR - a[1].amountINR);
  const tierPcts = distributeRoundedPercentages(tierEntries.map(([, val]) => val.amountINR));
  const tierBreakdown: CostReliabilityTierSlice[] = tierEntries.map(([tier, val], idx) => ({
    tier,
    label: PRICE_RELIABILITY_LABELS[tier],
    amountINR: val.amountINR,
    pct: tierPcts[idx],
    itemCount: val.itemCount,
  }));

  let explanationNote =
    'All major trip expenses use provider-sourced or published tariff references. Verify live fares prior to booking.';
  if (estimatedPct >= 50) {
    explanationNote = `${estimatedPct}% of this trip estimate uses approximate regional or historical prices. Final spending may differ based on live availability and season.`;
  } else if (estimatedPct > 0) {
    explanationNote = `${estimatedPct}% of this trip estimate uses approximate prices. Final spending may differ.`;
  }

  return {
    totalSpendableINR,
    providerSourcedINR,
    userEnteredINR,
    estimatedINR,
    providerSourcedPct,
    userEnteredPct,
    estimatedPct,
    tierBreakdown,
    lastRetrievedIso: latestIso,
    explanationNote,
  };
}

/**
 * Maps the canonical TripCostEngine output (`CompleteTripCostSummary`) and active user selections
 * into the Interactive Thermal Travel Ledger receipt model.
 *
 * Accounting guarantees:
 * 1. Zero double-counting: sum(expenseLines) === costSummary.spendableTripCostINR.
 * 2. Protected Emergency Reserve is separated from planned spendable expenses and added once:
 *    plannedSpendableSubtotalINR + emergencyReserveINR === completeEstimatedTripCostINR.
 * 3. Hard BudgetLock: `canGenerateConfirmedBill` is strictly false whenever
 *    `costSummary.exceedsApprovedBudget` is true (including Emergency Reserve encroachment).
 */
export function buildTripReceiptModel(input: BuildTripReceiptInput): TripReceiptModel {
  const { costSummary, destination, travellers, days } = input;
  const safeTravellers = Math.max(1, travellers);

  const activeStopsCount =
    input.activeRouteOption && !input.activeRouteOption.isDirect
      ? input.selectedRouteStopIds.length
      : 0;
  const routeLabel = input.activeRouteOption
    ? activeStopsCount > 0
      ? `${input.activeRouteOption.title} (${activeStopsCount} scenic stop${activeStopsCount > 1 ? 's' : ''})`
      : input.activeRouteOption.title
    : 'Direct corridor';

  const accommodationLabel = costSummary.selectedStay
    ? `${costSummary.selectedStay.name} (${costSummary.selectedStay.category})`
    : `Provisional ${TRAVEL_STYLE_META[input.travelStyle].label} Stay Band`;

  const selectedOptionByKey: Record<SpendableExpenseKey, string> = {
    outboundTransport: `${input.selectedTransportOption.modeLabel} · ${input.selectedTransportOption.serviceTier}`,
    returnTransport:
      input.tripDirection === 'round_trip'
        ? `${input.selectedTransportOption.modeLabel} · Return leg`
        : 'One-way trip (not included)',
    accommodation: accommodationLabel,
    food: `${input.foodPreference === 'Any' ? 'Regional dining' : input.foodPreference} · ${TRAVEL_STYLE_META[input.travelStyle].label}`,
    activities: `${input.attractionsCount} curated attraction${input.attractionsCount === 1 ? '' : 's'}`,
    localTransport: `${TRAVEL_STYLE_META[input.travelStyle].label} local transit`,
    routeDetours: routeLabel,
    optionalExperiences:
      input.selectedOptionalExperiences.length > 0
        ? `${input.selectedOptionalExperiences.length} add-on experience${input.selectedOptionalExperiences.length === 1 ? '' : 's'}`
        : 'No optional add-ons selected',
    misc: `${TRAVEL_STYLE_META[input.travelStyle].label} daily buffer`,
  };

  const spendableLineItems = costSummary.lineItems.filter(
    (item): item is typeof item & { key: SpendableExpenseKey } => !item.isProtectedReserve
  );

  const expenseLines: ReceiptExpenseRow[] = spendableLineItems.map((item) => ({
    key: item.key,
    label: DISPLAY_LABELS_BY_KEY[item.key],
    selectedOption: selectedOptionByKey[item.key],
    detail: item.formulaDetail,
    groupAmountINR: item.groupAmountINR,
    perPersonAmountINR: item.perPersonAmountINR,
    pricingBasis: item.pricingBasis,
    pricingBasisLabel: PRICING_BASIS_LABELS[item.pricingBasis],
    priceMeta: item.priceMeta,
    reliabilityBucket: classifyReliabilityBucket(item.priceMeta.tier),
    isEditable: true,
  }));

  const canGenerateConfirmedBill = !costSummary.exceedsApprovedBudget;
  const receiptStatus: ReceiptStatus = canGenerateConfirmedBill
    ? 'confirmed'
    : 'provisional_over_budget';

  const utilisationPct = Math.round(
    (costSummary.estimatedCompleteTripINR / Math.max(1, costSummary.approvedBudgetGroupINR)) * 100
  );

  const issued = input.issuedDate ?? new Date();
  const issuedAtLabel = issued.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const statusLabel = !canGenerateConfirmedBill
    ? costSummary.touchesEmergencyReserve
      ? 'Provisional · Encroaches Emergency Reserve'
      : 'Provisional · Over Approved Budget'
    : costSummary.status === 'tight'
      ? 'Confirmed · Within Budget (Tight Buffer)'
      : 'Confirmed · Within Approved Budget';

  const costReliability = computeCostReliability(costSummary);

  return {
    receiptReferenceCode: buildReferenceCode(destination, days, safeTravellers),
    issuedAtLabel,
    issuedAtIso: issued.toISOString(),
    receiptStatus,
    canGenerateConfirmedBill,
    touchesEmergencyReserve: costSummary.touchesEmergencyReserve,
    statusLabel,
    invoiceDisclaimer: THERMAL_LEDGER_INVOICE_DISCLAIMER,
    tripInfo: {
      destinationId: destination.id,
      destinationName: destination.name,
      stateName: destination.state,
      countryName: 'India',
      originCity: input.originCity,
      days,
      nights: costSummary.nights,
      travellers: safeTravellers,
      travelStyle: input.travelStyle,
      travelStyleLabel: TRAVEL_STYLE_META[input.travelStyle].label,
      selectedTransportMode: input.selectedTransportOption.mode,
      selectedTransportLabel: `${input.selectedTransportOption.modeLabel} (${input.tripDirection === 'round_trip' ? 'Round-Trip' : 'One-Way'})`,
      transportTier: input.selectedTransportOption.serviceTier,
      tripDirection: input.tripDirection,
      tripDirectionLabel: input.tripDirection === 'round_trip' ? 'Round-Trip' : 'One-Way',
      routeId: input.activeRouteOption?.id ?? '',
      routeLabel,
      selectedRouteStopsCount: activeStopsCount,
      travelDatesLabel: formatTravelDateRange(input.startDate, days, input.flexibleDates),
      accommodationId: costSummary.selectedStay?.id,
      accommodationLabel,
      foodPreference:
        input.foodPreference === 'Any' ? 'All regional cuisines' : input.foodPreference,
      attractionsCount: input.attractionsCount,
      optionalExperiencesCount: input.selectedOptionalExperiences.length,
    },
    expenseLines,
    plannedSpendableSubtotalINR: costSummary.spendableTripCostINR,
    emergencyReserveINR: costSummary.emergencyReserveINR,
    costReliability,
    budgetSummary: {
      originalBudgetINR: costSummary.originalBudgetGroupINR,
      approvedExtendedBudgetINR: costSummary.approvedBudgetGroupINR,
      amountExtendedINR: costSummary.budgetExtensionsTotalINR,
      hasBudgetExtension: costSummary.budgetExtensionsTotalINR > 0,
      completeEstimatedTripCostINR: costSummary.estimatedCompleteTripINR,
      totalCostPerPersonINR: costSummary.estimatedPerPersonINR,
      remainingBudgetINR: costSummary.remainingSpendableBudgetINR,
      overrunAmountINR: costSummary.overrunAmountINR,
      emergencyReserveINR: costSummary.emergencyReserveINR,
      budgetUtilisationPct: utilisationPct,
      extensions: input.budgetExtensions,
    },
    estimateConfidenceNote: costSummary.estimateConfidenceNote,
  };
}

/**
 * Captures an immutable ledger version snapshot for Original vs Revised comparison & restore.
 */
export function createTripVersionSnapshot(
  receipt: TripReceiptModel,
  extra: {
    selectedRouteStopIds: string[];
    optionalExperienceIds: string[];
    versionNumber?: number;
  }
): TripLedgerVersionSnapshot {
  return {
    versionId: `v${extra.versionNumber ?? 1}-${receipt.receiptReferenceCode}`,
    capturedAtIso: new Date().toISOString(),
    destinationId: receipt.tripInfo.destinationId,
    destinationName: receipt.tripInfo.destinationName,
    days: receipt.tripInfo.days,
    nights: receipt.tripInfo.nights,
    travellers: receipt.tripInfo.travellers,
    travelStyle: receipt.tripInfo.travelStyle,
    travelStyleLabel: receipt.tripInfo.travelStyleLabel,
    transportMode: receipt.tripInfo.selectedTransportMode,
    transportLabel: receipt.tripInfo.selectedTransportLabel,
    tripDirection: receipt.tripInfo.tripDirection,
    routeId: receipt.tripInfo.routeId,
    routeLabel: receipt.tripInfo.routeLabel,
    selectedRouteStopIds: [...extra.selectedRouteStopIds],
    accommodationId: receipt.tripInfo.accommodationId,
    accommodationLabel: receipt.tripInfo.accommodationLabel,
    foodPreference: receipt.tripInfo.foodPreference,
    optionalExperienceIds: [...extra.optionalExperienceIds],
    optionalExperiencesCount: receipt.tripInfo.optionalExperiencesCount,
    spendableSubtotalINR: receipt.plannedSpendableSubtotalINR,
    emergencyReserveINR: receipt.emergencyReserveINR,
    completeEstimatedTripCostINR: receipt.budgetSummary.completeEstimatedTripCostINR,
    approvedBudgetINR: receipt.budgetSummary.approvedExtendedBudgetINR,
    remainingBudgetINR: receipt.budgetSummary.remainingBudgetINR,
  };
}

/**
 * Compares the baseline original trip snapshot against the current revised trip snapshot.
 */
export function computeTripRevisionComparison(
  originalVersion: TripLedgerVersionSnapshot,
  revisedVersion: TripLedgerVersionSnapshot
): TripRevisionComparison {
  const changedFields: TripRevisionDiffItem[] = [];

  if (originalVersion.days !== revisedVersion.days) {
    changedFields.push({
      field: 'Duration',
      original: `${originalVersion.days} days (${originalVersion.nights} nights)`,
      revised: `${revisedVersion.days} days (${revisedVersion.nights} nights)`,
    });
  }
  if (
    originalVersion.transportMode !== revisedVersion.transportMode ||
    originalVersion.tripDirection !== revisedVersion.tripDirection
  ) {
    changedFields.push({
      field: 'Transport',
      original: originalVersion.transportLabel,
      revised: revisedVersion.transportLabel,
    });
  }
  if (
    originalVersion.routeLabel !== revisedVersion.routeLabel ||
    originalVersion.selectedRouteStopIds.join(',') !== revisedVersion.selectedRouteStopIds.join(',')
  ) {
    changedFields.push({
      field: 'Route & Stops',
      original: originalVersion.routeLabel,
      revised: revisedVersion.routeLabel,
    });
  }
  if (originalVersion.accommodationLabel !== revisedVersion.accommodationLabel) {
    changedFields.push({
      field: 'Accommodation',
      original: originalVersion.accommodationLabel,
      revised: revisedVersion.accommodationLabel,
    });
  }
  if (originalVersion.travelStyle !== revisedVersion.travelStyle) {
    changedFields.push({
      field: 'Travel Style',
      original: originalVersion.travelStyleLabel,
      revised: revisedVersion.travelStyleLabel,
    });
  }
  if (originalVersion.foodPreference !== revisedVersion.foodPreference) {
    changedFields.push({
      field: 'Dining Preference',
      original: originalVersion.foodPreference,
      revised: revisedVersion.foodPreference,
    });
  }
  if (
    originalVersion.optionalExperienceIds.join(',') !==
    revisedVersion.optionalExperienceIds.join(',')
  ) {
    changedFields.push({
      field: 'Additional Experiences',
      original: `${originalVersion.optionalExperiencesCount} selected`,
      revised: `${revisedVersion.optionalExperiencesCount} selected`,
    });
  }

  const costDeltaINR =
    revisedVersion.completeEstimatedTripCostINR - originalVersion.completeEstimatedTripCostINR;
  const savingsINR = costDeltaINR < 0 ? Math.abs(costDeltaINR) : 0;
  const additionalSpendingINR = costDeltaINR > 0 ? costDeltaINR : 0;
  const hasChanges = changedFields.length > 0 || costDeltaINR !== 0;

  return {
    hasChanges,
    originalVersion,
    revisedVersion,
    costDeltaINR,
    savingsINR,
    additionalSpendingINR,
    newRemainingBudgetINR: revisedVersion.remainingBudgetINR,
    changedFields,
  };
}

/**
 * Formats a clean, privacy-safe plain-text trip summary (never exposes user emails or private IDs).
 */
export function formatTripSummaryShareText(model: TripReceiptModel): string {
  const { tripInfo, expenseLines, budgetSummary, costReliability } = model;
  const headerBadge =
    model.receiptStatus === 'confirmed'
      ? 'THERMAL LEDGER · CONFIRMED TRIP SUMMARY'
      : 'THERMAL LEDGER · PROVISIONAL OVER-BUDGET ESTIMATE';

  const lines: string[] = [
    `YATRA WISE — ${headerBadge} (${model.receiptReferenceCode})`,
    `Your entire journey, accounted for.`,
    `==========================================`,
    `Destination: ${tripInfo.destinationName}, ${tripInfo.stateName}, ${tripInfo.countryName}`,
    `Route: ${tripInfo.originCity} -> ${tripInfo.destinationName} (${tripInfo.routeLabel})`,
    `Duration: ${tripInfo.days} day(s) / ${tripInfo.nights} night(s) · ${tripInfo.travellers} traveller(s)`,
    `Travel Dates: ${tripInfo.travelDatesLabel}`,
    `Transport: ${tripInfo.selectedTransportLabel} · ${tripInfo.transportTier}`,
    `Accommodation: ${tripInfo.accommodationLabel}`,
    `Dining & Style: ${tripInfo.foodPreference} · ${tripInfo.travelStyleLabel}`,
    ``,
    `EXPENSE BREAKDOWN (PLANNED SPENDING)`,
    ...expenseLines.map(
      (row) =>
        `- ${row.label}: ₹${row.groupAmountINR.toLocaleString('en-IN')} (${row.pricingBasisLabel} · ${row.priceMeta.label})`
    ),
    `Planned Spendable Subtotal: ₹${model.plannedSpendableSubtotalINR.toLocaleString('en-IN')}`,
    ``,
    `FINANCIAL SUMMARY`,
    `- Original Budget: ₹${budgetSummary.originalBudgetINR.toLocaleString('en-IN')}`,
    `- Approved Extended Budget: ₹${budgetSummary.approvedExtendedBudgetINR.toLocaleString('en-IN')}`,
    ...(budgetSummary.hasBudgetExtension
      ? [`- Amount Extended: +₹${budgetSummary.amountExtendedINR.toLocaleString('en-IN')}`]
      : []),
    `- Protected Emergency Reserve (separate): ₹${budgetSummary.emergencyReserveINR.toLocaleString('en-IN')}`,
    `- Complete Estimated Trip Cost: ₹${budgetSummary.completeEstimatedTripCostINR.toLocaleString('en-IN')}`,
    `- Cost Per Person: ₹${budgetSummary.totalCostPerPersonINR.toLocaleString('en-IN')}`,
    budgetSummary.overrunAmountINR > 0
      ? `- Over Approved Budget By: +₹${budgetSummary.overrunAmountINR.toLocaleString('en-IN')}`
      : `- Remaining Budget: ₹${budgetSummary.remainingBudgetINR.toLocaleString('en-IN')}`,
    `- Budget Utilisation: ${budgetSummary.budgetUtilisationPct}%`,
    ``,
    `TRIP COST CONFIDENCE`,
    `- Provider-sourced / tariff references: ${costReliability.providerSourcedPct}%`,
    `- Approximate / historical estimates: ${costReliability.estimatedPct}%`,
    ``,
    `${model.invoiceDisclaimer}`,
    `Prepared with Yatra Wise Thermal Ledger (${model.issuedAtLabel}).`,
  ];

  return lines.join('\n');
}

function sanitizePdfText(input: string): string {
  return input
    .replace(/₹/g, 'Rs. ')
    .replace(/[–—]/g, '-')
    .replace(/·/g, '|')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function formatPdfINR(amount: number): string {
  const absFormatted = Math.abs(Math.round(amount)).toLocaleString('en-IN');
  return amount < 0 ? `-Rs. ${absFormatted}` : `Rs. ${absFormatted}`;
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(0, maxChars - 3))}...`;
}

/**
 * Generates a real, standards-compliant PDF 1.4 byte stream with zero external dependencies.
 * Clean printable layout containing complete financial summary, all expense categories,
 * cost reliability indicators, and explicit non-invoice disclosure.
 */
export function generateTripSummaryPdfBytes(model: TripReceiptModel): Uint8Array {
  const ops: string[] = [];
  const pageWidth = 595; // A4 pt
  const pageHeight = 842;
  const marginX = 44;
  const rightX = pageWidth - marginX;

  const drawText = (
    text: string,
    x: number,
    y: number,
    font: 'F1' | 'F2' | 'F3' | 'F4',
    size: number,
    rgb: [number, number, number] = [0.133, 0.165, 0.153]
  ) => {
    ops.push(`${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg`);
    ops.push(`BT /${font} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${sanitizePdfText(text)}) Tj ET`);
  };

  const drawRightText = (
    text: string,
    y: number,
    font: 'F3' | 'F4',
    size: number,
    rgb: [number, number, number] = [0.094, 0.231, 0.208]
  ) => {
    const clean = sanitizePdfText(text);
    const approxWidth = clean.length * size * 0.6;
    const x = Math.max(marginX + 180, rightX - approxWidth);
    drawText(text, x, y, font, size, rgb);
  };

  const drawRule = (
    y: number,
    rgb: [number, number, number] = [0.886, 0.875, 0.839],
    width = 0.6
  ) => {
    ops.push(`${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} RG ${width} w`);
    ops.push(`${marginX} ${y.toFixed(1)} m ${rightX} ${y.toFixed(1)} l S`);
  };

  // Warm ivory page tint
  ops.push('0.969 0.965 0.949 rg');
  ops.push(`0 0 ${pageWidth} ${pageHeight} re f`);

  // Forest green top brand band
  ops.push('0.094 0.231 0.208 rg');
  ops.push(`0 ${pageHeight - 84} ${pageWidth} 84 re f`);

  // Terracotta thin accent line under header
  ops.push('0.843 0.482 0.333 rg');
  ops.push(`0 ${pageHeight - 88} ${pageWidth} 4 re f`);

  drawText('YATRA WISE - THERMAL LEDGER', marginX, pageHeight - 34, 'F2', 17, [0.969, 0.965, 0.949]);
  drawText(
    'Your entire journey, accounted for.',
    marginX,
    pageHeight - 52,
    'F1',
    9.5,
    [0.847, 0.894, 0.863]
  );
  drawText(
    `TRIP ID: ${model.receiptReferenceCode}  |  ISSUED: ${model.issuedAtLabel}  |  ${model.statusLabel.toUpperCase()}`,
    marginX,
    pageHeight - 69,
    'F3',
    8,
    [0.847, 0.894, 0.863]
  );

  // SECTION 1: TRIP INFORMATION
  let y = pageHeight - 108;
  drawText('TRIP INFORMATION', marginX, y, 'F2', 9.5, [0.094, 0.231, 0.208]);
  y -= 6;
  drawRule(y, [0.094, 0.231, 0.208], 0.9);

  const infoRows: Array<[string, string]> = [
    ['Destination', `${model.tripInfo.destinationName}, ${model.tripInfo.stateName}, ${model.tripInfo.countryName}`],
    ['Origin & Route', `${model.tripInfo.originCity} -> ${truncateText(model.tripInfo.routeLabel, 50)}`],
    ['Duration & Group', `${model.tripInfo.days} day(s) / ${model.tripInfo.nights} night(s) | ${model.tripInfo.travellers} traveller(s)`],
    ['Travel Dates', model.tripInfo.travelDatesLabel],
    ['Transport & Style', `${model.tripInfo.selectedTransportLabel} | ${model.tripInfo.travelStyleLabel}`],
    ['Accommodation', truncateText(model.tripInfo.accommodationLabel, 58)],
  ];

  y -= 14;
  for (const [label, value] of infoRows) {
    drawText(label, marginX, y, 'F1', 8.8, [0.353, 0.388, 0.369]);
    drawText(value, marginX + 122, y, 'F2', 8.8, [0.133, 0.165, 0.153]);
    y -= 13.5;
  }

  // SECTION 2: COMPLETE EXPENSE BREAKDOWN
  y -= 6;
  drawText('COMPLETE EXPENSE BREAKDOWN (PLANNED SPENDABLE ITEMS)', marginX, y, 'F2', 9.5, [0.094, 0.231, 0.208]);
  y -= 6;
  drawRule(y, [0.094, 0.231, 0.208], 0.9);

  y -= 14;
  for (const row of model.expenseLines) {
    drawText(row.label, marginX, y, 'F2', 8.8, [0.133, 0.165, 0.153]);
    drawRightText(formatPdfINR(row.groupAmountINR), y, 'F4', 8.8, [0.094, 0.231, 0.208]);
    y -= 10.5;
    drawText(
      truncateText(`${row.selectedOption} | ${row.pricingBasisLabel} | ${row.priceMeta.label}`, 86),
      marginX,
      y,
      'F1',
      7.4,
      [0.353, 0.388, 0.369]
    );
    y -= 7.5;
    drawRule(y, [0.91, 0.9, 0.87], 0.4);
    y -= 11.5;
  }

  // Planned Spendable Subtotal
  drawText('Planned Spendable Subtotal', marginX, y, 'F2', 9.2, [0.133, 0.165, 0.153]);
  drawRightText(formatPdfINR(model.plannedSpendableSubtotalINR), y, 'F4', 9.2, [0.094, 0.231, 0.208]);

  // SECTION 3: FINANCIAL SUMMARY & TRIP COST CONFIDENCE
  y -= 20;
  drawText('FINANCIAL SUMMARY & EMERGENCY RESERVE PROTECTION', marginX, y, 'F2', 9.5, [0.094, 0.231, 0.208]);
  y -= 6;
  drawRule(y, [0.094, 0.231, 0.208], 0.9);

  const summaryRows: Array<[string, string, boolean?]> = [
    ['Original Budget', formatPdfINR(model.budgetSummary.originalBudgetINR)],
    ['Current Approved Budget', formatPdfINR(model.budgetSummary.approvedExtendedBudgetINR)],
    [
      'Amount Extended',
      model.budgetSummary.hasBudgetExtension
        ? `+${formatPdfINR(model.budgetSummary.amountExtendedINR)}`
        : 'Rs. 0 (Original)',
    ],
    [
      'Emergency Reserve (Protected Contingency — Separate)',
      formatPdfINR(model.budgetSummary.emergencyReserveINR),
    ],
    [
      'COMPLETE ESTIMATED TRIP COST',
      formatPdfINR(model.budgetSummary.completeEstimatedTripCostINR),
      true,
    ],
    ['Cost Per Person', formatPdfINR(model.budgetSummary.totalCostPerPersonINR)],
    [
      model.budgetSummary.overrunAmountINR > 0 ? 'Over Approved Budget By' : 'Remaining Budget',
      model.budgetSummary.overrunAmountINR > 0
        ? `+${formatPdfINR(model.budgetSummary.overrunAmountINR)}`
        : formatPdfINR(model.budgetSummary.remainingBudgetINR),
    ],
    ['Budget Utilisation', `${model.budgetSummary.budgetUtilisationPct}% of approved ceiling`],
  ];

  y -= 15;
  for (const [label, value, highlight] of summaryRows) {
    if (highlight) {
      ops.push('0.933 0.953 0.937 rg');
      ops.push(`${marginX - 4} ${y - 4} ${rightX - marginX + 8} 16 re f`);
    }
    drawText(
      label,
      marginX,
      y,
      highlight ? 'F2' : 'F1',
      highlight ? 9.5 : 8.6,
      highlight ? [0.094, 0.231, 0.208] : [0.25, 0.29, 0.27]
    );
    drawRightText(
      value,
      y,
      highlight ? 'F4' : 'F3',
      highlight ? 9.8 : 8.6,
      highlight ? [0.094, 0.231, 0.208] : [0.133, 0.165, 0.153]
    );
    y -= 15;
  }

  // Trip Cost Confidence line
  y -= 4;
  drawText(
    `TRIP COST CONFIDENCE: Provider-sourced ${model.costReliability.providerSourcedPct}% | Estimated ${model.costReliability.estimatedPct}%`,
    marginX,
    y,
    'F2',
    8.2,
    [0.094, 0.231, 0.208]
  );
  y -= 12;
  drawText(truncateText(model.costReliability.explanationNote, 96), marginX, y, 'F1', 7.6, [0.353, 0.388, 0.369]);

  // Footer disclosure
  y = Math.max(36, y - 16);
  drawRule(y + 11);
  drawText(model.invoiceDisclaimer, marginX, y, 'F2', 8, [0.133, 0.165, 0.153]);
  drawText(
    'Yatra Wise does not process payments or live bookings. Verify live tariffs on official provider portals.',
    marginX,
    y - 11,
    'F1',
    7.4,
    [0.45, 0.49, 0.46]
  );

  const streamContent = ops.join('\n');
  const encoder = new TextEncoder();
  const streamByteLength = encoder.encode(streamContent).length;

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R /F4 7 0 R >> >> /Contents 8 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n',
    '7 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>\nendobj\n',
    `8 0 obj\n<< /Length ${streamByteLength} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  const parts: string[] = [header];
  const offsets: number[] = [0];
  let currentOffset = encoder.encode(header).length;

  for (const obj of objects) {
    offsets.push(currentOffset);
    parts.push(obj);
    currentOffset += encoder.encode(obj).length;
  }

  const xrefOffset = currentOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  parts.push(xref, trailer);
  return encoder.encode(parts.join(''));
}

export function generateTripSummaryPdfBlob(model: TripReceiptModel): Blob {
  const bytes = generateTripSummaryPdfBytes(model);
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}

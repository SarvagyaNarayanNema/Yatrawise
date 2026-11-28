import assert from 'node:assert/strict';
import test from 'node:test';
import { getAllDestinations, getDestinationById } from './catalogueService';
import { analyzeTravelDates, getSeasonalMultiplierForDate } from './dateAdvisorService';
import { recommendDestinationsForCriteria } from './destinationComparisonService';
import { generateIntelligentItinerary } from './itineraryEngine';
import {
  ALL_EXTENDED_INTERESTS,
  resolveGroupBudgetINR,
  toFirestoreTransportMode,
} from './priceReliabilityService';
import {
  calculateRouteDetourImpact,
  discoverRouteAlternatives,
} from './routeAlternativeService';
import {
  ALL_EXTENDED_TRANSPORT_MODES,
  compareTransportOptions,
} from './transportComparisonService';
import {
  calculateCompleteTripCost,
  createBudgetExtensionEntry,
  evaluateBudgetLock,
  evaluateDynamicPriceUpdate,
  getOptionalExperiencesForDestination,
} from './tripCostAndBudgetLockService';
import {
  buildTripExtensionProposal,
  findNearbyExtensionCandidates,
} from './tripExtensionService';

test('TEST 01–03 (Module A): Budget & interest discovery returns 3–5 tailored recommendations with factual reasons and supports per-person conversion & distance filtering', () => {
  assert.equal(ALL_EXTENDED_INTERESTS.length, 12, 'Must support all 12 travel interests');

  const perPersonResolved = resolveGroupBudgetINR(12000, 'per_person', 2);
  assert.equal(perPersonResolved, 24000);

  const res = recommendDestinationsForCriteria({
    originCity: 'Bhopal',
    budgetAmountINR: 15000,
    budgetType: 'per_person',
    travellers: 2,
    days: 3,
    startDate: '2026-11-15',
    flexibleDates: false,
    interests: ['Nature', 'Mountains', 'History'],
    travelStyle: 'balanced',
    preferredTransport: 'compare_all',
    maxDistanceKm: 900,
  });

  assert.equal(res.approvedGroupBudgetINR, 30000);
  assert.ok(res.recommended.length >= 3 && res.recommended.length <= 5);
  for (const item of res.recommended) {
    assert.ok(item.distanceFromOriginKm <= 900, 'Must respect maxDistanceKm radius');
    assert.ok(item.recommendationReasons.length >= 2, 'Must provide factual recommendation reasons');
    assert.ok(
      item.recommendationReasons.every((r) => !/98%\s*perfect/i.test(r)),
      'Must never emit meaningless percentage perfection copy'
    );
    assert.ok(item.estimatedCompleteTripINR > 0);
    assert.ok(item.emergencyReserveINR >= 800);
  }
});

test('TEST 04–06 (Module B): Smart Transport Comparison covers all 7 modes, round-trip vs one-way, car/motorcycle fuel+toll, taxi capacity, island honesty & Cheapest/Fastest/Best Overall', () => {
  assert.equal(ALL_EXTENDED_TRANSPORT_MODES.length, 7);

  const pachmarhi = getDestinationById('mp-pachmarhi')!;
  const rt = compareTransportOptions({
    originCity: 'Bhopal',
    destination: pachmarhi,
    travellers: 5,
    tripDirection: 'round_trip',
  });
  const ow = compareTransportOptions({
    originCity: 'Bhopal',
    destination: pachmarhi,
    travellers: 5,
    tripDirection: 'one_way',
  });

  assert.equal(rt.options.length, 7);
  assert.ok(rt.cheapestId && rt.fastestId && rt.bestOverallId);

  const rtCar = rt.options.find((o) => o.mode === 'car')!;
  assert.equal(rtCar.vehicleCount, 2, '5 travellers require 2 personal cars (4 pax/car)');
  assert.ok(rtCar.fuelAndTollDetail && rtCar.fuelAndTollDetail.includes('FASTag'));
  assert.equal(rtCar.returnCostGroupINR, rtCar.outboundCostGroupINR);

  const owCar = ow.options.find((o) => o.mode === 'car')!;
  assert.equal(owCar.returnCostGroupINR, 0, 'One-way must not charge return leg');
  assert.ok(owCar.totalGroupCostINR < rtCar.totalGroupCostINR);

  const rtTaxi = rt.options.find((o) => o.mode === 'taxi')!;
  assert.ok(rtTaxi.serviceTier.includes('SUV'), '5 travellers must auto-select SUV/Innova capacity');

  const rtBike = rt.options.find((o) => o.mode === 'motorcycle')!;
  assert.equal(rtBike.vehicleCount, 3, '5 travellers require 3 motorcycles (2 pax/bike)');

  // Island destination truthfulness: Andaman must NOT offer fake train/car/bus across sea
  const andaman = getDestinationById('an-sri-vijaya-puram')!;
  const islandComp = compareTransportOptions({
    originCity: 'Delhi',
    destination: andaman,
    travellers: 2,
    tripDirection: 'round_trip',
  });
  assert.equal(islandComp.isIslandDestination, true);
  assert.equal(islandComp.options.find((o) => o.mode === 'train')!.available, false);
  assert.equal(islandComp.options.find((o) => o.mode === 'car')!.available, false);
  assert.equal(islandComp.options.find((o) => o.mode === 'flight')!.available, true);
});

test('TEST 07–08 (Module C): Journey Your Way returns genuine scenic corridors (Bhopal → Pachmarhi via Bhojpur & Bhimbetka) and recalculates cost & time when toggling stops', () => {
  const pachmarhi = getDestinationById('mp-pachmarhi')!;
  const routes = discoverRouteAlternatives({
    originCity: 'Bhopal',
    destination: pachmarhi,
    transportMode: 'car',
    preference: 'scenic',
    travellers: 2,
  });

  assert.ok(routes.length >= 2, 'Should include curated Satpura corridor + direct route');
  const scenic = routes.find((r) => !r.isDirect)!;
  assert.ok(scenic.stops.some((s) => s.name.includes('Bhimbetka')));
  assert.ok(scenic.stops.some((s) => s.name.includes('Bhojeshwar')));

  const oneStopImpact = calculateRouteDetourImpact({
    route: scenic,
    selectedStopIds: [scenic.stops[0].id],
    travellers: 2,
  });
  const allStopsImpact = calculateRouteDetourImpact({
    route: scenic,
    selectedStopIds: scenic.stops.map((s) => s.id),
    travellers: 2,
  });

  assert.ok(oneStopImpact.extraGroupCostINR > 0);
  assert.ok(allStopsImpact.extraGroupCostINR > oneStopImpact.extraGroupCostINR);
  assert.ok(allStopsImpact.extraDistanceKm > oneStopImpact.extraDistanceKm);
});

test('TEST 09–10 (Module D): Smart Date Advisor provides historical seasonality, non-fabricated disclaimers, and alternative windows that recalculate cost', () => {
  const jaipur = getDestinationById('rj-jaipur')!;
  const advisor = analyzeTravelDates({
    destination: jaipur,
    startDate: '2026-12-24',
    days: 3,
    baseTripCostAt1xINR: 25000,
  });

  assert.equal(advisor.selectedEvaluation.seasonType, 'Peak Season');
  assert.ok(advisor.alternatives.length >= 2);
  assert.ok(advisor.liveWeatherDisclaimer.includes('historical'));
  assert.ok(advisor.priceDisclaimer.includes('estimates'));

  const decMult = getSeasonalMultiplierForDate(jaipur, '2026-12-24');
  const febMult = getSeasonalMultiplierForDate(jaipur, '2027-02-12');
  assert.ok(decMult > 1, 'December peak must carry positive seasonal uplift');
  assert.ok(febMult !== decMult);
});

test('TEST 11–16 (Modules E & F): Complete 10-category cost math, Hard BudgetLock blocks over-budget upgrades, protects Emergency Reserve, and records explicit Extend My Budget audit trail', () => {
  const jaipur = getDestinationById('rj-jaipur')!;
  const comp = compareTransportOptions({
    originCity: 'Delhi',
    destination: jaipur,
    travellers: 2,
    tripDirection: 'round_trip',
  });
  const trainOpt = comp.options.find((o) => o.mode === 'train')!;
  const flightOpt = comp.options.find((o) => o.mode === 'flight')!;

  const baseInput = {
    originCity: 'Delhi',
    destination: jaipur,
    days: 3,
    travellers: 2,
    originalBudgetGroupINR: 18000,
    approvedBudgetGroupINR: 18000,
    budgetInputType: 'total_group' as const,
    travelStyle: 'budget' as const,
    tripDirection: 'round_trip' as const,
    selectedTransportOption: trainOpt,
    seasonalPriceMultiplier: 1,
  };

  const baseSummary = calculateCompleteTripCost(baseInput);
  assert.equal(baseSummary.lineItems.length, 10, 'Must itemize all 10 required expense categories');

  // Verify exact arithmetic sum without double-counting
  const sumOfCategories = baseSummary.lineItems.reduce((s, item) => s + item.groupAmountINR, 0);
  assert.equal(sumOfCategories, baseSummary.estimatedCompleteTripINR);
  assert.equal(
    baseSummary.spendableTripCostINR + baseSummary.emergencyReserveINR,
    baseSummary.estimatedCompleteTripINR
  );

  // Attempt expensive upgrade (Flight + Luxury stay) against ₹18,000 ceiling -> MUST BE BLOCKED
  const luxuryStay = [...jaipur.stays].sort((a, b) => b.pricePerNightINR - a.pricePerNightINR)[0];
  const lockEval = evaluateBudgetLock({
    proposedLabel: `Flight + ${luxuryStay.name}`,
    currentSummary: baseSummary,
    proposedInput: {
      ...baseInput,
      selectedTransportOption: flightOpt,
      accommodationId: luxuryStay.id,
    },
  });

  assert.equal(lockEval.allowed, false, 'Hard BudgetLock must block over-budget selection');
  assert.equal(lockEval.requiresBudgetExtension, true);
  assert.ok(lockEval.additionalAmountRequiredINR > 0);
  assert.ok(lockEval.warningMessage.includes('This selection exceeds your available travel budget.'));
  assert.ok(lockEval.alternatives.length >= 2, 'Must offer affordable alternatives');

  // Emergency Reserve protection test: set budget strictly between spendable and completeTotal
  const tightReserveCeiling = baseSummary.spendableTripCostINR + 200;
  const reserveSummary = calculateCompleteTripCost({
    ...baseInput,
    originalBudgetGroupINR: tightReserveCeiling,
    approvedBudgetGroupINR: tightReserveCeiling,
  });
  assert.equal(
    reserveSummary.exceedsApprovedBudget,
    true,
    'Emergency reserve must not be silently consumed to make trip appear affordable'
  );
  assert.equal(reserveSummary.touchesEmergencyReserve, true);

  // Explicit Extend My Budget audit trail
  const extensionEntry = createBudgetExtensionEntry({
    previousApprovedBudgetINR: 18000,
    additionalAmountINR: lockEval.additionalAmountRequiredINR,
    reason: 'User approved flight and heritage stay upgrade',
  });
  assert.equal(extensionEntry.previousApprovedBudgetINR, 18000);
  assert.equal(
    extensionEntry.newApprovedBudgetINR,
    18000 + lockEval.additionalAmountRequiredINR
  );

  // After explicit approval, re-evaluating passes cleanly while Original Budget stays ₹18,000
  const approvedSummary = calculateCompleteTripCost({
    ...baseInput,
    approvedBudgetGroupINR: extensionEntry.newApprovedBudgetINR,
    selectedTransportOption: flightOpt,
    accommodationId: luxuryStay.id,
  });
  assert.equal(approvedSummary.originalBudgetGroupINR, 18000);
  assert.equal(approvedSummary.approvedBudgetGroupINR, extensionEntry.newApprovedBudgetINR);
  assert.equal(approvedSummary.exceedsApprovedBudget, false);

  // Optional experiences per-person vs per-group math
  const opts = getOptionalExperiencesForDestination(jaipur);
  assert.ok(opts.length >= 3);
  const perPersonOpt = opts.find((o) => o.pricingBasis === 'per_person')!;
  const perGroupOpt = opts.find((o) => o.pricingBasis === 'per_group')!;
  const withOpts = calculateCompleteTripCost({
    ...baseInput,
    selectedOptionalExperiences: [perPersonOpt, perGroupOpt],
  });
  const optLine = withOpts.lineItems.find((l) => l.key === 'optionalExperiences')!;
  assert.equal(optLine.groupAmountINR, perPersonOpt.unitCostINR * 2 + perGroupOpt.unitCostINR);

  // Dynamic price update revalidation without dropping user choices
  const priceNotice = evaluateDynamicPriceUpdate({
    categoryLabel: 'Accommodation',
    previousAmountINR: 6000,
    updatedAmountINR: 8500,
    currentCompleteTotalINR: 17000,
    approvedBudgetGroupINR: 18000,
  });
  assert.equal(priceNotice.exceedsApprovedBudget, true);
  assert.equal(priceNotice.deltaINR, 2500);
});

test('TEST 17–21 (Modules G & H): Extend My Trip Mode A & Mode B recalculate itinerary + costs, preserve original plan, and enforce BudgetLock', () => {
  const bhopal = getDestinationById('mp-bhopal')!;
  const nearby = findNearbyExtensionCandidates(bhopal, 2);
  assert.ok(nearby.length >= 1, 'Must find real nearby Indian destinations from 108 catalogue');
  assert.ok(
    nearby.some((n) => n.destination.id === 'mp-pachmarhi' || n.distanceFromBaseKm <= 350),
    'Nearby destinations should be geographically sensible'
  );

  const comp = compareTransportOptions({
    originCity: 'Delhi',
    destination: bhopal,
    travellers: 2,
    tripDirection: 'round_trip',
  });
  const trainOpt = comp.options.find((o) => o.mode === 'train')!;
  const baseInput = {
    originCity: 'Delhi',
    destination: bhopal,
    days: 3,
    travellers: 2,
    originalBudgetGroupINR: 18000,
    approvedBudgetGroupINR: 18000,
    budgetInputType: 'total_group' as const,
    travelStyle: 'balanced' as const,
    tripDirection: 'round_trip' as const,
    selectedTransportOption: trainOpt,
  };
  const origSummary = calculateCompleteTripCost(baseInput);
  const origItin = generateIntelligentItinerary({
    destination: bhopal,
    days: 3,
    travellers: 2,
    interests: ['Heritage', 'Nature'],
    travelStyle: 'balanced',
  });

  // Mode A: Extend Current Destination (+2 days)
  const modeA = buildTripExtensionProposal({
    baseCostInput: baseInput,
    originalCostSummary: origSummary,
    originalItinerary: origItin,
    startDate: '2026-12-10',
    extraDays: 2,
    mode: 'extend_current',
    preference: 'History & Heritage',
  });
  assert.equal(modeA.originalDays, 3);
  assert.equal(modeA.extendedDays, 5);
  assert.equal(modeA.extendedItinerary.days.length, 5);
  assert.equal(origItin.days.length, 3, 'Original itinerary must remain unmutated');
  assert.ok(modeA.extendedTotalINR > modeA.originalTotalINR);
  assert.ok(modeA.providerRecheckNotices.length >= 2);
  assert.equal(
    modeA.budgetLock.allowed,
    false,
    'Over-budget extension must trigger Hard BudgetLock'
  );

  // Mode B: Add Nearby Destination (+2 days) with higher approved budget
  const modeB = buildTripExtensionProposal({
    baseCostInput: { ...baseInput, approvedBudgetGroupINR: 55000 },
    originalCostSummary: calculateCompleteTripCost({
      ...baseInput,
      approvedBudgetGroupINR: 55000,
    }),
    originalItinerary: origItin,
    startDate: '2026-12-10',
    extraDays: 2,
    mode: 'add_nearby',
    preference: 'Nature & Relaxation',
    nearbyDestinationId: nearby[0].destination.id,
  });
  assert.equal(modeB.extendedDays, 5);
  assert.ok(modeB.nearbyDestination);
  assert.ok(modeB.extendedItinerary.destinationName.includes(nearby[0].destination.name));
  assert.equal(modeB.budgetLock.allowed, true);
});

test('TEST 22 & 25: Existing 108 catalogue intact & Firestore transport mode mapping safe for all 7 modes', () => {
  assert.equal(getAllDestinations().length, 108);
  for (const mode of ALL_EXTENDED_TRANSPORT_MODES) {
    const fsMode = toFirestoreTransportMode(mode);
    assert.ok(['train', 'flight', 'bus', 'car'].includes(fsMode));
  }
});

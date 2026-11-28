import {
  Destination,
  DestinationDiscoveryInput,
  DestinationRecommendationItem,
  ExtendedInterestTag,
} from '../types/travel';
import { calculateHaversineKm, getOriginCoordinates } from './budgetEngine';
import { getAllDestinations } from './catalogueService';
import { analyzeTravelDates, getSeasonalMultiplierForDate } from './dateAdvisorService';
import { resolveGroupBudgetINR } from './priceReliabilityService';
import { compareTransportOptions } from './transportComparisonService';
import { calculateCompleteTripCost } from './tripCostAndBudgetLockService';

/**
 * Maps every destination in the 108-destination catalogue onto the 12 ExtendedInterestTag dimensions
 * honestly using curated place tags + destination category (never fabricating random matches).
 */
export function getDestinationExtendedInterests(dest: Destination): ExtendedInterestTag[] {
  const out = new Set<ExtendedInterestTag>();

  switch (dest.category) {
    case 'Heritage & Culture':
      out.add('History');
      out.add('Culture');
      out.add('Photography');
      out.add('Food');
      break;
    case 'Hill Station & Mountains':
      out.add('Mountains');
      out.add('Nature');
      out.add('Relaxation');
      out.add('Photography');
      out.add('Adventure');
      break;
    case 'Coastal & Beaches':
    case 'Islands & Marine':
      out.add('Beaches');
      out.add('Relaxation');
      out.add('Nature');
      out.add('Photography');
      out.add('Adventure');
      break;
    case 'Wildlife & National Park':
      out.add('Wildlife');
      out.add('Nature');
      out.add('Adventure');
      out.add('Photography');
      break;
    case 'Spiritual & Pilgrimage':
      out.add('Spirituality');
      out.add('Culture');
      out.add('History');
      break;
    case 'Lakes & Backwaters':
      out.add('Nature');
      out.add('Relaxation');
      out.add('Culture');
      out.add('Photography');
      out.add('Food');
      break;
    case 'Desert & Landscapes':
      out.add('Adventure');
      out.add('History');
      out.add('Culture');
      out.add('Photography');
      break;
    case 'Urban & Architecture':
      out.add('History');
      out.add('Food');
      out.add('Shopping');
      out.add('Culture');
      break;
    case 'Waterfalls & Valleys':
      out.add('Nature');
      out.add('Adventure');
      out.add('Mountains');
      out.add('Photography');
      break;
  }

  for (const p of dest.places) {
    if (p.tags.includes('Heritage')) out.add('History');
    if (p.tags.includes('Adventure')) out.add('Adventure');
    if (p.tags.includes('Nature')) out.add('Nature');
    if (p.tags.includes('Spiritual')) out.add('Spirituality');
    if (p.tags.includes('Food')) out.add('Food');
    if (p.tags.includes('Photography')) out.add('Photography');
    if (p.tags.includes('Relaxation')) out.add('Relaxation');
    if (p.tags.includes('Hidden Gems')) out.add('Culture');
  }

  if (dest.foodSpots.length >= 2) {
    out.add('Food');
  }

  return Array.from(out);
}

/**
 * Module A — Intelligent Destination Comparison & Recommendation Engine
 * Evaluates all 108 domestic destinations using complete journey cost (transport + stay + food +
 * activities + local transport + misc + emergency reserve), interest alignment, historical
 * seasonality for chosen date, optional distance cap, and data reliability.
 *
 * Returns top 3–5 genuinely recommended destinations + full ranked list, with factual reasons
 * (zero meaningless "98% perfect" scores).
 */
export function recommendDestinationsForCriteria(input: DestinationDiscoveryInput): {
  recommended: DestinationRecommendationItem[];
  allRanked: DestinationRecommendationItem[];
  approvedGroupBudgetINR: number;
} {
  const travellers = Math.min(20, Math.max(1, Math.round(input.travellers || 1)));
  const days = Math.min(14, Math.max(1, Math.round(input.days || 1)));
  const approvedGroupBudgetINR = resolveGroupBudgetINR(
    input.budgetAmountINR,
    input.budgetType,
    travellers
  );
  const originCoords = getOriginCoordinates(input.originCity);

  const pool = getAllDestinations().filter((dest) => {
    if (input.enrichedOnly && dest.dataLevel < 2) return false;
    if (input.regionFilter && input.regionFilter !== 'All') {
      if (input.regionFilter === 'Union Territories') {
        if (!dest.isUnionTerritory) return false;
      } else if (dest.isUnionTerritory || dest.region !== input.regionFilter) {
        return false;
      }
    }
    if (input.maxDistanceKm && input.maxDistanceKm > 0) {
      const dist = calculateHaversineKm(originCoords, dest.coordinates);
      if (dist > input.maxDistanceKm) return false;
    }
    return true;
  });

  const evaluated: DestinationRecommendationItem[] = pool.map((destination) => {
    const distanceFromOriginKm = Math.round(
      calculateHaversineKm(originCoords, destination.coordinates)
    );
    const seasonalMult = input.flexibleDates
      ? 1
      : getSeasonalMultiplierForDate(destination, input.startDate);

    const transportComp = compareTransportOptions({
      originCity: input.originCity,
      destination,
      travellers,
      tripDirection: 'round_trip',
      seasonalMultiplier: seasonalMult,
      preferredMode:
        input.preferredTransport === 'compare_all' ? undefined : input.preferredTransport,
    });

    const preferredOpt =
      input.preferredTransport !== 'compare_all'
        ? transportComp.options.find(
            (o) => o.mode === input.preferredTransport && o.available
          )
        : undefined;
    const bestOverallOpt = transportComp.options.find(
      (o) => o.id === transportComp.bestOverallId
    );
    const cheapestOpt = transportComp.options.find((o) => o.id === transportComp.cheapestId);

    let chosenTransport = preferredOpt ?? bestOverallOpt ?? cheapestOpt ?? transportComp.options[0];

    let costSummary = calculateCompleteTripCost({
      originCity: input.originCity,
      destination,
      days,
      travellers,
      originalBudgetGroupINR: approvedGroupBudgetINR,
      approvedBudgetGroupINR: approvedGroupBudgetINR,
      budgetInputType: input.budgetType,
      travelStyle: input.travelStyle,
      tripDirection: 'round_trip',
      selectedTransportOption: chosenTransport,
      seasonalPriceMultiplier: seasonalMult,
    });

    // If user chose compare_all and bestOverall exceeded budget, check if cheapest transport makes it fit
    if (
      input.preferredTransport === 'compare_all' &&
      costSummary.exceedsApprovedBudget &&
      cheapestOpt &&
      cheapestOpt.id !== chosenTransport.id
    ) {
      const altCost = calculateCompleteTripCost({
        originCity: input.originCity,
        destination,
        days,
        travellers,
        originalBudgetGroupINR: approvedGroupBudgetINR,
        approvedBudgetGroupINR: approvedGroupBudgetINR,
        budgetInputType: input.budgetType,
        travelStyle: input.travelStyle,
        tripDirection: 'round_trip',
        selectedTransportOption: cheapestOpt,
        seasonalPriceMultiplier: seasonalMult,
      });
      if (altCost.estimatedCompleteTripINR < costSummary.estimatedCompleteTripINR) {
        chosenTransport = cheapestOpt;
        costSummary = altCost;
      }
    }

    const destInterests = getDestinationExtendedInterests(destination);
    const matchedInterests = input.interests.filter((tag) => destInterests.includes(tag));

    const dateEval = analyzeTravelDates({
      destination,
      startDate: input.startDate || '2026-12-12',
      days,
      baseTripCostAt1xINR: Math.round(costSummary.estimatedCompleteTripINR / seasonalMult),
    }).selectedEvaluation;

    const getLine = (key: string) =>
      costSummary.lineItems.find((l) => l.key === key)?.groupAmountINR ?? 0;

    const transportTotal = getLine('outboundTransport') + getLine('returnTransport');
    const stayTotal = getLine('accommodation');
    const foodTotal = getLine('food');
    const activitiesTotal = getLine('activities');
    const localTotal = getLine('localTransport');
    const miscTotal = getLine('misc');

    // Factual, transparent reasons (zero fabricated percentage match scores)
    const reasons: string[] = [];
    if (costSummary.status === 'comfortable') {
      reasons.push(
        `Complete trip (~₹${costSummary.estimatedCompleteTripINR.toLocaleString('en-IN')}) fits ₹${costSummary.remainingSpendableBudgetINR.toLocaleString('en-IN')} below your budget, including protected reserve.`
      );
    } else if (costSummary.status === 'tight') {
      reasons.push(
        `Fits within your ₹${approvedGroupBudgetINR.toLocaleString('en-IN')} ceiling with a lean ₹${costSummary.remainingSpendableBudgetINR.toLocaleString('en-IN')} margin.`
      );
    } else {
      reasons.push(
        `Estimated complete cost exceeds budget by ₹${costSummary.overrunAmountINR.toLocaleString('en-IN')} using ${chosenTransport.modeLabel}.`
      );
    }

    if (matchedInterests.length > 0) {
      reasons.push(
        `Aligns with ${matchedInterests.length} of your interests: ${matchedInterests.join(', ')}.`
      );
    } else {
      reasons.push(`Primary destination character: ${destination.category}.`);
    }

    reasons.push(
      `~${distanceFromOriginKm} km from ${input.originCity} (${chosenTransport.durationLabel} via ${chosenTransport.modeLabel}); ${dateEval.seasonType} (${dateEval.crowdLevel.toLowerCase()} historical crowds).`
    );

    const topAttractionsPreview =
      destination.places.length > 0
        ? destination.places.slice(0, 3).map((p) => p.name)
        : [`${destination.name} Core Precinct (${destination.category}) — Level 1 Catalogued`];

    const practicalHighlights: string[] = [
      `${destination.category} · ${destination.state}`,
      destination.dataLevel === 3
        ? 'Deeply researched stays, food spots & monument hours'
        : destination.dataLevel === 2
          ? 'Partially enriched guide with verified anchors'
          : 'Catalogued Indian destination (provisional stay & entry bands)',
    ];
    if (destination.realityReports[0]?.pros[0]) {
      practicalHighlights.push(destination.realityReports[0].pros[0]);
    }

    const practicalCaution =
      destination.realityReports[0]?.cons[0] ??
      (dateEval.seasonType === 'Off-Season / Monsoon'
        ? dateEval.attractionScheduleNote
        : destination.dataLevel === 1
          ? 'Level 1 catalogued entry — verify exact hotel tariffs and monument timings locally.'
          : 'Book intercity tickets and peak-weekend stays in advance.');

    // Deterministic ranking score (internal sort only — never displayed as a fake "% match")
    const budgetRank =
      costSummary.status === 'comfortable'
        ? 60
        : costSummary.status === 'tight'
          ? 45
          : Math.max(0, 22 - Math.round((costSummary.overrunAmountINR / approvedGroupBudgetINR) * 35));
    const interestRank =
      input.interests.length > 0
        ? Math.round((matchedInterests.length / input.interests.length) * 26)
        : 14;
    const seasonRank =
      dateEval.seasonType === 'Peak Season'
        ? 8
        : dateEval.seasonType === 'Shoulder Season'
          ? 10
          : 2;
    const dataRank = destination.dataLevel === 3 ? 9 : destination.dataLevel === 2 ? 5 : 0;
    const distancePenalty = distanceFromOriginKm > 1500 && days <= 3 ? -12 : 0;

    return {
      destination,
      distanceFromOriginKm,
      estimatedTravelTimeLabel: chosenTransport.durationLabel,
      bestTransportOption: chosenTransport.mode,
      estimatedTransportTotalINR: transportTotal,
      estimatedStayTotalINR: stayTotal,
      estimatedFoodTotalINR: foodTotal,
      estimatedActivitiesTotalINR: activitiesTotal,
      estimatedLocalTransportINR: localTotal,
      estimatedMiscINR: miscTotal,
      emergencyReserveINR: costSummary.emergencyReserveINR,
      estimatedCompleteTripINR: costSummary.estimatedCompleteTripINR,
      estimatedPerPersonINR: costSummary.estimatedPerPersonINR,
      approvedGroupBudgetINR,
      remainingAfterTripINR: costSummary.remainingSpendableBudgetINR,
      budgetFitStatus: costSummary.status,
      seasonLabel: dateEval.seasonType,
      seasonNote: dateEval.historicalClimateSummary,
      crowdPattern: `${dateEval.crowdLevel} (${dateEval.seasonType})`,
      matchedInterests,
      topAttractionsPreview,
      practicalHighlights,
      practicalCaution,
      recommendationReasons: reasons,
      dataReliabilityLabel:
        destination.dataLevel === 3
          ? 'Level 3 · Deep Research (Defensible Estimate)'
          : destination.dataLevel === 2
            ? 'Level 2 · Partially Enriched'
            : 'Level 1 · Catalogued (Provisional Estimate)',
      comparisonRankScore: budgetRank + interestRank + seasonRank + dataRank + distancePenalty,
    };
  });

  const allRanked = evaluated.sort((a, b) => {
    const order = { comfortable: 0, tight: 1, over_budget: 2 };
    if (order[a.budgetFitStatus] !== order[b.budgetFitStatus]) {
      return order[a.budgetFitStatus] - order[b.budgetFitStatus];
    }
    if (b.comparisonRankScore !== a.comparisonRankScore) {
      return b.comparisonRankScore - a.comparisonRankScore;
    }
    return a.estimatedCompleteTripINR - b.estimatedCompleteTripINR;
  });

  // Select 3–5 diverse top recommendations (avoid 5 destinations from the exact same state if possible)
  const recommended: DestinationRecommendationItem[] = [];
  const stateCounts: Record<string, number> = {};
  for (const item of allRanked) {
    if (recommended.length >= 5) break;
    const st = item.destination.state;
    if ((stateCounts[st] ?? 0) >= 2 && allRanked.length > 8) continue;
    recommended.push(item);
    stateCounts[st] = (stateCounts[st] ?? 0) + 1;
  }
  if (recommended.length < 3) {
    for (const item of allRanked) {
      if (recommended.length >= 3) break;
      if (!recommended.some((r) => r.destination.id === item.destination.id)) {
        recommended.push(item);
      }
    }
  }

  return {
    recommended,
    allRanked,
    approvedGroupBudgetINR,
  };
}

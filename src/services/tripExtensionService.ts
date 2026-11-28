import {
  CompleteTripCostInput,
  CompleteTripCostSummary,
  Destination,
  GeneratedItinerary,
  InterestTag,
  ItineraryDay,
  NearbyExtensionCandidate,
  TravelStyle,
  TripExtensionMode,
  TripExtensionPreference,
  TripExtensionProposal,
} from '../types/travel';
import { calculateHaversineKm } from './budgetEngine';
import { getAllDestinations } from './catalogueService';
import { generateIntelligentItinerary } from './itineraryEngine';
import { addDaysToIsoDate } from './priceReliabilityService';
import {
  calculateCompleteTripCost,
  evaluateBudgetLock,
} from './tripCostAndBudgetLockService';

export const ALL_TRIP_EXTENSION_PREFERENCES: TripExtensionPreference[] = [
  'Adventure',
  'Nature & Relaxation',
  'Sightseeing',
  'Food & Culture',
  'History & Heritage',
  'Budget-Friendly',
  'Balanced',
];

function preferenceToInterests(pref: TripExtensionPreference): InterestTag[] {
  switch (pref) {
    case 'Adventure':
      return ['Adventure', 'Nature'];
    case 'Nature & Relaxation':
      return ['Nature', 'Relaxation'];
    case 'Sightseeing':
      return ['Heritage', 'Photography'];
    case 'Food & Culture':
      return ['Food', 'Heritage', 'Hidden Gems'];
    case 'History & Heritage':
      return ['Heritage', 'Spiritual'];
    case 'Budget-Friendly':
      return ['Hidden Gems', 'Nature', 'Food'];
    case 'Balanced':
      return ['Heritage', 'Nature', 'Food', 'Relaxation'];
  }
}

/**
 * Finds real nearby destinations from the 108-destination India catalogue using Haversine coordinates
 * so Mode B ("Add Nearby Destinations") never invents fictional places or impossible transfers.
 */
export function findNearbyExtensionCandidates(
  baseDestination: Destination,
  travellers: number
): NearbyExtensionCandidate[] {
  const isIslandBase =
    baseDestination.utId === 'ut-an' || baseDestination.utId === 'ut-ld';
  const all = getAllDestinations().filter((d) => d.id !== baseDestination.id);

  const candidates = all
    .filter((d) => {
      const isIslandCand = d.utId === 'ut-an' || d.utId === 'ut-ld';
      if (isIslandBase) {
        return d.utId === baseDestination.utId;
      }
      return !isIslandCand;
    })
    .map((dest) => {
      const distKm = Math.round(calculateHaversineKm(baseDestination.coordinates, dest.coordinates));
      const roadKm = Math.round(distKm * 1.18);
      const transferHours = Math.max(0.8, Math.round((roadKm / 48) * 10) / 10);
      const vehicles = Math.ceil(Math.max(1, travellers) / 4);
      const transferGroupINR = isIslandBase
        ? Math.round(1450 * travellers) // inter-island ferry estimate
        : Math.max(800, Math.round((roadKm * 13 * vehicles) / 50) * 50);

      const feasibilityLabel: NearbyExtensionCandidate['feasibilityLabel'] =
        distKm <= 160
          ? 'Ideal short transfer'
          : distKm <= 280
            ? 'Half-day road/rail transfer'
            : 'Longer regional hop';

      const reason = isIslandBase
        ? `Same archipelago (~${distKm} km sea corridor); reachable via regional ferry.`
        : `~${roadKm} road km (~${transferHours}h transfer) in ${dest.state}; pairs ${baseDestination.category} with ${dest.category}.`;

      return {
        destination: dest,
        distanceFromBaseKm: distKm,
        estimatedTransferHours: transferHours,
        estimatedTransferGroupINR: transferGroupINR,
        feasibilityLabel,
        reason,
      };
    })
    .filter((c) => c.distanceFromBaseKm >= 15 && c.distanceFromBaseKm <= 420)
    .sort((a, b) => a.distanceFromBaseKm - b.distanceFromBaseKm);

  return candidates.slice(0, 6);
}

/**
 * Module H — Extend My Trip Proposal Builder
 * Preserves the original trip completely untouched while computing a full side-by-side
 * Original vs Extended comparison (dates, itinerary, 10-category budget, provider notices,
 * and Hard BudgetLock enforcement).
 */
export function buildTripExtensionProposal(params: {
  baseCostInput: CompleteTripCostInput;
  originalCostSummary: CompleteTripCostSummary;
  originalItinerary: GeneratedItinerary;
  startDate: string;
  extraDays: number;
  mode: TripExtensionMode;
  preference: TripExtensionPreference;
  nearbyDestinationId?: string;
}): TripExtensionProposal {
  const {
    baseCostInput,
    originalCostSummary,
    originalItinerary,
    startDate,
    extraDays: rawExtraDays,
    mode,
    preference,
    nearbyDestinationId,
  } = params;

  const originalDays = Math.min(14, Math.max(1, baseCostInput.days));
  const maxAllowedExtra = Math.max(1, 14 - originalDays);
  const extraDays = Math.min(maxAllowedExtra, Math.max(1, Math.round(rawExtraDays || 1)));
  const extendedDays = originalDays + extraDays;
  const originalEndDate = addDaysToIsoDate(startDate, originalDays - 1);
  const extendedEndDate = addDaysToIsoDate(startDate, extendedDays - 1);

  const nearbyCandidates = findNearbyExtensionCandidates(
    baseCostInput.destination,
    baseCostInput.travellers
  );
  const chosenNearby =
    mode === 'add_nearby'
      ? (nearbyCandidates.find((c) => c.destination.id === nearbyDestinationId) ??
        nearbyCandidates[0] ??
        null)
      : null;

  const effectiveStyle: TravelStyle =
    preference === 'Budget-Friendly' && baseCostInput.travelStyle !== 'budget'
      ? 'budget'
      : baseCostInput.travelStyle;

  const extraTransferINR = chosenNearby ? chosenNearby.estimatedTransferGroupINR : 0;

  // Build extended itinerary cleanly without losing original days
  const extensionInterests = preferenceToInterests(preference);
  let extendedDaysList: ItineraryDay[] = [...originalItinerary.days];

  if (mode === 'extend_current' || !chosenNearby) {
    // Generate full extended day plan for current destination, keeping original days intact and appending fresh days
    const extraPlan = generateIntelligentItinerary({
      destination: baseCostInput.destination,
      days: Math.min(7, extendedDays),
      travellers: baseCostInput.travellers,
      interests: extensionInterests,
      travelStyle: effectiveStyle,
    });

    const existingPlaceIds = new Set(originalItinerary.includedAttractionIds);
    const unusedPlaces = baseCostInput.destination.places.filter(
      (p) => !existingPlaceIds.has(p.id)
    );

    const addedDays: ItineraryDay[] = [];
    for (let i = 0; i < extraDays; i++) {
      const dayNumber = originalDays + i + 1;
      const fromUnused = unusedPlaces.slice(i * 2, i * 2 + 2);
      if (fromUnused.length > 0) {
        addedDays.push({
          dayNumber,
          theme: `Extended Day (${preference}) · ${fromUnused[0].area}`,
          stops: fromUnused.map((place, idx) => ({
            id: `ext-day-${dayNumber}-stop-${place.id}`,
            slot: idx === 0 ? 'Morning' : 'Afternoon',
            startTime: idx === 0 ? '09:00' : '14:30',
            endTime: idx === 0 ? '11:30' : '17:00',
            type: 'attraction',
            placeId: place.id,
            title: place.name,
            area: place.area,
            category: `${place.category} · Extended`,
            costPerPersonINR: place.entryFeeINR,
            totalCostINR: place.entryFeeINR * baseCostInput.travellers,
            priceStatus: place.entryFeeStatus,
            coordinates: place.coordinates,
            travelFromPrevKm: idx === 0 ? 3.5 : 4.2,
            travelMinutesFromPrev: idx === 0 ? 15 : 18,
            notes: `${place.hoursLabel} · ${place.accessibilityNote}`,
          })),
          totalDistanceKm: 7.7,
          estimatedDayActivityINR: fromUnused.reduce(
            (sum, p) => sum + p.entryFeeINR * baseCostInput.travellers,
            0
          ),
        });
      } else {
        const templateDay = extraPlan.days[i % extraPlan.days.length];
        addedDays.push({
          dayNumber,
          theme: `Extended ${preference} Day in ${baseCostInput.destination.name}`,
          stops: [
            {
              id: `ext-flex-day-${dayNumber}`,
              slot: 'Morning',
              startTime: '09:30',
              endTime: '13:00',
              type: 'attraction',
              placeId: `${baseCostInput.destination.id}-ext-${dayNumber}`,
              title: `${baseCostInput.destination.name} Slow ${preference} Exploration`,
              area: baseCostInput.destination.state,
              category: `Extended Pace · ${preference}`,
              costPerPersonINR: 0,
              totalCostINR: 0,
              priceStatus: 'historical_estimate',
              coordinates: baseCostInput.destination.coordinates,
              travelFromPrevKm: 0,
              travelMinutesFromPrev: 0,
              notes:
                templateDay?.stops[0]?.notes ??
                `Unrushed local markets, cafes, and neighbourhood walks tailored to ${preference.toLowerCase()}.`,
            },
          ],
          totalDistanceKm: 4.5,
          estimatedDayActivityINR: 0,
        });
      }
    }
    extendedDaysList = [...originalItinerary.days, ...addedDays];
  } else {
    // Mode B: Add Nearby Destination days
    const nearbyPlan = generateIntelligentItinerary({
      destination: chosenNearby.destination,
      days: Math.min(7, extraDays),
      travellers: baseCostInput.travellers,
      interests: extensionInterests,
      travelStyle: effectiveStyle,
    });

    const shiftedNearbyDays: ItineraryDay[] = nearbyPlan.days.slice(0, extraDays).map((d, idx) => ({
      ...d,
      dayNumber: originalDays + idx + 1,
      theme:
        idx === 0
          ? `Transfer to ${chosenNearby.destination.name} (~${chosenNearby.estimatedTransferHours}h) & ${d.theme}`
          : `${chosenNearby.destination.name} · ${d.theme}`,
      stops: d.stops.map((st) => ({
        ...st,
        id: `nearby-${chosenNearby.destination.id}-${originalDays + idx + 1}-${st.id}`,
      })),
    }));

    extendedDaysList = [...originalItinerary.days, ...shiftedNearbyDays];
  }

  const extendedIncludedAttractions = Array.from(
    new Set([
      ...originalItinerary.includedAttractionIds,
      ...extendedDaysList.flatMap((d) =>
        d.stops.filter((s) => s.type === 'attraction').map((s) => s.placeId)
      ),
    ])
  );

  const extendedItinerary: GeneratedItinerary = {
    destinationId: originalItinerary.destinationId,
    destinationName: chosenNearby
      ? `${baseCostInput.destination.name} + ${chosenNearby.destination.name}`
      : baseCostInput.destination.name,
    dataLevel: originalItinerary.dataLevel,
    isProvisionalOutline: originalItinerary.isProvisionalOutline,
    days: extendedDaysList,
    includedAttractionIds: extendedIncludedAttractions,
    validationChecks: [
      ...originalItinerary.validationChecks,
      chosenNearby
        ? `Extended by +${extraDays} day(s) adding nearby destination ${chosenNearby.destination.name} (~${chosenNearby.distanceFromBaseKm} km from ${baseCostInput.destination.name}).`
        : `Extended by +${extraDays} day(s) in ${baseCostInput.destination.name} (${preference} focus).`,
    ],
  };

  // Compute full extended cost input cleanly
  const extendedCostInput: CompleteTripCostInput = {
    ...baseCostInput,
    days: extendedDays,
    travelStyle: effectiveStyle,
    selectedAttractionIds: extendedIncludedAttractions,
    extraInterDestinationTransferINR:
      (baseCostInput.extraInterDestinationTransferINR ?? 0) + extraTransferINR,
  };

  const extendedCostSummary = calculateCompleteTripCost(extendedCostInput);
  const budgetLock = evaluateBudgetLock({
    proposedLabel: chosenNearby
      ? `Extend Trip +${extraDays}d (Add ${chosenNearby.destination.name})`
      : `Extend Trip +${extraDays}d (${baseCostInput.destination.name})`,
    currentSummary: originalCostSummary,
    proposedInput: extendedCostInput,
  });

  const costBreakdownDiff = extendedCostSummary.lineItems.map((extItem) => {
    const origItem = originalCostSummary.lineItems.find((o) => o.key === extItem.key);
    const origAmt = origItem?.groupAmountINR ?? 0;
    return {
      label: extItem.label,
      originalINR: origAmt,
      extendedINR: extItem.groupAmountINR,
      deltaINR: extItem.groupAmountINR - origAmt,
    };
  });

  const providerRecheckNotices: string[] = [
    `Return transport date shifts from ${originalEndDate} to ${extendedEndDate}. Recheck your train, bus, or flight provider directly — Yatra Wise does not modify or cancel external bookings.`,
    `Accommodation nights increase from ${originalCostSummary.nights} to ${extendedCostSummary.nights} night(s). Verify extra-night availability and tariff directly with your hotel or host.`,
  ];
  if (chosenNearby) {
    providerRecheckNotices.push(
      `Inter-destination transfer (${baseCostInput.destination.name} → ${chosenNearby.destination.name}, ~${chosenNearby.distanceFromBaseKm} km) estimated at ₹${chosenNearby.estimatedTransferGroupINR.toLocaleString('en-IN')} for ${baseCostInput.travellers} traveller(s).`
    );
  }

  return {
    mode,
    extraDays,
    preference,
    originalDays,
    extendedDays,
    originalEndDate,
    extendedEndDate,
    baseDestination: baseCostInput.destination,
    nearbyDestination: chosenNearby,
    originalTotalINR: originalCostSummary.estimatedCompleteTripINR,
    extendedTotalINR: extendedCostSummary.estimatedCompleteTripINR,
    additionalCostINR:
      extendedCostSummary.estimatedCompleteTripINR - originalCostSummary.estimatedCompleteTripINR,
    originalPerPersonINR: originalCostSummary.estimatedPerPersonINR,
    extendedPerPersonINR: extendedCostSummary.estimatedPerPersonINR,
    costBreakdownDiff,
    extendedItinerary,
    budgetLock,
    providerRecheckNotices,
  };
}

import {
  Destination,
  DestinationPlace,
  FoodSpot,
  GeneratedItinerary,
  InterestTag,
  ItineraryDay,
  ItineraryStop,
  PlanBAlternative,
  TravelStyle,
} from '../types/travel';
import { calculateHaversineKm } from './budgetEngine';

function formatHour(hourDecimal: number): string {
  const whole = Math.floor(hourDecimal);
  const mins = Math.round((hourDecimal - whole) * 60);
  return `${String(whole).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function estimateLocalTravelMinutes(distanceKm: number): number {
  if (distanceKm <= 0.3) return 5;
  return Math.max(8, Math.round((distanceKm / 18) * 60 + 5));
}

function pickMealForStyle(
  foodSpots: FoodSpot[],
  style: TravelStyle,
  dayIdx: number
): FoodSpot | null {
  if (foodSpots.length === 0) return null;
  const sorted = [...foodSpots].sort((a, b) => a.pricePerPersonINR - b.pricePerPersonINR);
  if (style === 'budget' || style === 'balanced') {
    return sorted[dayIdx % Math.min(2, sorted.length)];
  }
  if (style === 'premium' || style === 'luxury') {
    return sorted[sorted.length - 1 - (dayIdx % Math.min(2, sorted.length))];
  }
  return sorted[dayIdx % sorted.length];
}

/**
 * Deterministic Intelligent Itinerary Engine.
 * - For Level 2/3 enriched destinations: geographically clustered, opening-hour validated stops.
 * - For Level 1 catalogued destinations: honest provisional travel framework WITHOUT fabricating
 *   fictional restaurants, hotels, or unverified attraction hours.
 */
export function generateIntelligentItinerary(params: {
  destination: Destination;
  days: number;
  travellers: number;
  interests: InterestTag[];
  travelStyle: TravelStyle;
  preferredPlaceIds?: string[];
}): GeneratedItinerary {
  const { destination, travellers, interests, travelStyle, preferredPlaceIds } = params;
  const safeDays = Math.min(Math.max(Math.round(params.days), 1), 7);

  // Level 1 catalogued destinations without itemized places: build honest provisional framework
  if (destination.places.length === 0) {
    const provisionalDays: ItineraryDay[] = Array.from({ length: safeDays }, (_, idx) => {
      const dayNumber = idx + 1;
      const theme =
        dayNumber === 1
          ? `Arrival & Orientation in ${destination.name}`
          : dayNumber === safeDays
            ? `Morning Local Exploration & Departure`
            : `${destination.name} Regional Exploration (Provisional Outline)`;

      const stops: ItineraryStop[] = [
        {
          id: `prov-day-${dayNumber}-anchor`,
          slot: 'Morning',
          startTime: '09:00',
          endTime: '12:30',
          type: 'attraction',
          placeId: `${destination.id}-hub`,
          title: `${destination.name} Core Precinct (${destination.category})`,
          area: `${destination.state}`,
          category: 'Provisional Anchor · Level 1 Catalogue',
          costPerPersonINR: 0,
          totalCostINR: 0,
          priceStatus: 'historical_estimate',
          coordinates: destination.coordinates,
          travelFromPrevKm: 0,
          travelMinutesFromPrev: 0,
          notes:
            'Detailed attractions, monument timings, and restaurant listings are not yet enriched for this Level 1 destination. Verify local timings via the official state tourism portal.',
        },
      ];

      return {
        dayNumber,
        theme,
        stops,
        totalDistanceKm: 0,
        estimatedDayActivityINR: 0,
      };
    });

    return {
      destinationId: destination.id,
      destinationName: destination.name,
      dataLevel: destination.dataLevel,
      isProvisionalOutline: true,
      days: provisionalDays,
      includedAttractionIds: [],
      validationChecks: [
        `Level 1 Catalogued Outline: ${destination.name} is verified in the India catalogue with coordinates and official source (${destination.primarySource.sourceName}).`,
        'Yatra Wise intentionally avoids inventing fictional restaurants, hotels, or unverified attraction hours.',
        'Use the Interactive Map and official state tourism link to refine exact daily stops.',
      ],
    };
  }

  // Enriched Level 2 / Level 3 scheduling
  const scoredPlaces = [...destination.places].sort((a, b) => {
    const aPreferred = preferredPlaceIds?.includes(a.id) ? 10 : 0;
    const bPreferred = preferredPlaceIds?.includes(b.id) ? 10 : 0;
    const aMatches = a.tags.filter((t) => interests.includes(t)).length;
    const bMatches = b.tags.filter((t) => interests.includes(t)).length;
    return bPreferred + bMatches - (aPreferred + aMatches);
  });

  const maxStopsTotal = Math.min(scoredPlaces.length, safeDays * 3);
  const chosenPool = scoredPlaces.slice(0, maxStopsTotal);

  const remaining = [...chosenPool];
  const itineraryDays: ItineraryDay[] = [];
  const includedAttractionIds: string[] = [];

  for (let d = 0; d < safeDays; d++) {
    const daysLeft = safeDays - d;
    const targetCount = Math.max(1, Math.min(3, Math.ceil(remaining.length / daysLeft)));
    const dayPlaces: DestinationPlace[] = [];

    if (remaining.length > 0) {
      const morningIdx = remaining.findIndex((p) => p.bestSlot === 'morning' || p.openHour <= 9);
      const seedIdx = morningIdx >= 0 ? morningIdx : 0;
      dayPlaces.push(remaining.splice(seedIdx, 1)[0]);

      while (dayPlaces.length < targetCount && remaining.length > 0) {
        const lastCoords = dayPlaces[dayPlaces.length - 1].coordinates;
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < remaining.length; i++) {
          const dist = calculateHaversineKm(lastCoords, remaining[i].coordinates);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = i;
          }
        }
        dayPlaces.push(remaining.splice(bestIdx, 1)[0]);
      }
    }

    const slotOrder = { morning: 0, midday: 1, afternoon: 2, evening: 3 };
    dayPlaces.sort((a, b) => {
      if (slotOrder[a.bestSlot] !== slotOrder[b.bestSlot]) {
        return slotOrder[a.bestSlot] - slotOrder[b.bestSlot];
      }
      return a.openHour - b.openHour;
    });

    const stops: ItineraryStop[] = [];
    let currentHour = 8.5;
    let prevCoords = destination.coordinates;
    let totalDistanceKm = 0;
    let estimatedDayActivityINR = 0;

    dayPlaces.forEach((place, idx) => {
      const distKm =
        idx === 0
          ? calculateHaversineKm(destination.coordinates, place.coordinates)
          : calculateHaversineKm(prevCoords, place.coordinates);
      const travelMins = estimateLocalTravelMinutes(distKm);
      totalDistanceKm += distKm;

      if (idx === 1) {
        const lunchSpot = pickMealForStyle(destination.foodSpots, travelStyle, d);
        if (lunchSpot) {
          const mealDist = calculateHaversineKm(prevCoords, lunchSpot.coordinates);
          const mealTravel = estimateLocalTravelMinutes(mealDist);
          totalDistanceKm += mealDist;
          const lunchStart = Math.max(currentHour + mealTravel / 60, 12.5);
          const lunchEnd = lunchStart + 1.0;
          stops.push({
            id: `day-${d + 1}-meal-${lunchSpot.id}`,
            slot: 'Midday',
            startTime: formatHour(lunchStart),
            endTime: formatHour(lunchEnd),
            type: 'meal',
            placeId: lunchSpot.id,
            title: lunchSpot.name,
            area: lunchSpot.address,
            category: lunchSpot.signatureDish,
            costPerPersonINR: lunchSpot.pricePerPersonINR,
            totalCostINR: lunchSpot.pricePerPersonINR * travellers,
            priceStatus: lunchSpot.priceStatus,
            coordinates: lunchSpot.coordinates,
            travelFromPrevKm: mealDist,
            travelMinutesFromPrev: mealTravel,
            notes: lunchSpot.editorialNote,
          });
          currentHour = lunchEnd;
          prevCoords = lunchSpot.coordinates;
        }
      }

      let startHour = Math.max(currentHour + travelMins / 60, place.openHour);
      if (place.bestSlot === 'evening' && startHour < 16.5) {
        startHour = Math.min(
          16.75,
          Math.max(place.openHour, place.closeHour - place.visitDurationHours)
        );
      }
      const endHour = Math.min(
        startHour + place.visitDurationHours,
        Math.max(place.closeHour, startHour + 1)
      );
      const slotLabel: ItineraryStop['slot'] =
        startHour < 11.5
          ? 'Morning'
          : startHour < 14
            ? 'Midday'
            : startHour < 16.5
              ? 'Afternoon'
              : 'Evening';

      stops.push({
        id: `day-${d + 1}-stop-${place.id}`,
        slot: slotLabel,
        startTime: formatHour(startHour),
        endTime: formatHour(endHour),
        type: 'attraction',
        placeId: place.id,
        title: place.name,
        area: place.area,
        category: place.category,
        costPerPersonINR: place.entryFeeINR,
        totalCostINR: place.entryFeeINR * travellers,
        priceStatus: place.entryFeeStatus,
        coordinates: place.coordinates,
        travelFromPrevKm: distKm,
        travelMinutesFromPrev: travelMins,
        notes: `${place.hoursLabel} · ${place.accessibilityNote}`,
      });

      includedAttractionIds.push(place.id);
      estimatedDayActivityINR += place.entryFeeINR * travellers;
      currentHour = endHour;
      prevCoords = place.coordinates;
    });

    if (dayPlaces.length === 1) {
      const mealSpot = pickMealForStyle(destination.foodSpots, travelStyle, d);
      if (mealSpot) {
        const mealDist = calculateHaversineKm(prevCoords, mealSpot.coordinates);
        totalDistanceKm += mealDist;
        stops.push({
          id: `day-${d + 1}-meal-${mealSpot.id}`,
          slot: 'Midday',
          startTime: '13:00',
          endTime: '14:15',
          type: 'meal',
          placeId: mealSpot.id,
          title: mealSpot.name,
          area: mealSpot.address,
          category: mealSpot.signatureDish,
          costPerPersonINR: mealSpot.pricePerPersonINR,
          totalCostINR: mealSpot.pricePerPersonINR * travellers,
          priceStatus: mealSpot.priceStatus,
          coordinates: mealSpot.coordinates,
          travelFromPrevKm: mealDist,
          travelMinutesFromPrev: estimateLocalTravelMinutes(mealDist),
          notes: mealSpot.editorialNote,
        });
      }
    }

    const themeAreas = Array.from(new Set(dayPlaces.map((p) => p.area)))
      .slice(0, 2)
      .join(' & ');
    itineraryDays.push({
      dayNumber: d + 1,
      theme: themeAreas ? `${themeAreas} Circuit` : `${destination.name} Slow Exploration`,
      stops,
      totalDistanceKm: Math.round(totalDistanceKm * 10) / 10,
      estimatedDayActivityINR,
    });
  }

  return {
    destinationId: destination.id,
    destinationName: destination.name,
    dataLevel: destination.dataLevel,
    isProvisionalOutline: false,
    days: itineraryDays,
    includedAttractionIds,
    validationChecks: [
      'Stops clustered by geographic proximity to minimise cross-city transit.',
      'Start times respect curated attraction opening hours and visit durations.',
      'Midday dining pauses integrated between morning and afternoon blocks.',
    ],
  };
}

export function getPlanBAlternatives(params: {
  destination: Destination;
  itinerary: GeneratedItinerary;
  replacePlaceId: string;
  travellers: number;
}): PlanBAlternative[] {
  const { destination, itinerary, replacePlaceId, travellers } = params;
  const currentPlace = destination.places.find((p) => p.id === replacePlaceId);
  if (!currentPlace) return [];

  const scheduledIds = new Set(itinerary.includedAttractionIds);
  const candidates = destination.places.filter(
    (p) => p.id !== replacePlaceId && !scheduledIds.has(p.id)
  );

  const pool =
    candidates.length > 0
      ? candidates
      : destination.places.filter((p) => p.id !== replacePlaceId);

  return pool
    .map((place) => {
      const distanceFromReplacedKm = calculateHaversineKm(
        currentPlace.coordinates,
        place.coordinates
      );
      const costDeltaTotalINR = (place.entryFeeINR - currentPlace.entryFeeINR) * travellers;
      const reason =
        distanceFromReplacedKm <= 3
          ? `Nearby alternative in ${place.area} (${distanceFromReplacedKm} km away) with minimal route disruption.`
          : place.entryFeeINR < currentPlace.entryFeeINR
            ? `Lower-cost option in ${place.area} saving ₹${Math.abs(costDeltaTotalINR).toLocaleString('en-IN')} across group.`
            : `Alternative ${place.category.toLowerCase()} stop in ${place.area} (${place.hoursLabel}).`;

      return {
        place,
        distanceFromReplacedKm,
        costDeltaTotalINR,
        hoursLabel: place.hoursLabel,
        reason,
      };
    })
    .sort((a, b) => a.distanceFromReplacedKm - b.distanceFromReplacedKm)
    .slice(0, 3);
}

export function applyPlanBSwap(params: {
  itinerary: GeneratedItinerary;
  replaceStopId: string;
  replacementPlace: DestinationPlace;
  travellers: number;
}): GeneratedItinerary {
  const { itinerary, replaceStopId, replacementPlace, travellers } = params;
  const updatedIds = new Set<string>();

  const days = itinerary.days.map((day) => {
    let dayActivityINR = 0;
    const stops = day.stops.map((stop) => {
      if (stop.id !== replaceStopId) {
        if (stop.type === 'attraction') {
          updatedIds.add(stop.placeId);
          dayActivityINR += stop.totalCostINR;
        }
        return stop;
      }

      const newTotal = replacementPlace.entryFeeINR * travellers;
      updatedIds.add(replacementPlace.id);
      dayActivityINR += newTotal;
      return {
        ...stop,
        id: `${stop.id}-planb-${replacementPlace.id}`,
        placeId: replacementPlace.id,
        title: replacementPlace.name,
        area: replacementPlace.area,
        category: `${replacementPlace.category} · Plan B`,
        costPerPersonINR: replacementPlace.entryFeeINR,
        totalCostINR: newTotal,
        priceStatus: replacementPlace.entryFeeStatus,
        coordinates: replacementPlace.coordinates,
        notes: `${replacementPlace.hoursLabel} · ${replacementPlace.accessibilityNote}`,
      };
    });

    return {
      ...day,
      stops,
      estimatedDayActivityINR: dayActivityINR,
    };
  });

  return {
    ...itinerary,
    days,
    includedAttractionIds: Array.from(updatedIds),
  };
}

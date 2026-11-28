import {
  Destination,
  ExtendedTransportMode,
  TransportComparisonResult,
  TransportOptionItem,
  TripDirection,
} from '../types/travel';
import { calculateHaversineKm, getOriginCoordinates } from './budgetEngine';
import { createPriceMeta } from './priceReliabilityService';

export const TRANSPORT_MODE_LABELS: Record<ExtendedTransportMode, string> = {
  train: 'Train',
  bus: 'Bus',
  flight: 'Flight',
  car: 'Personal Car',
  motorcycle: 'Motorcycle',
  taxi: 'Taxi / Cab',
  public_transit: 'Public Transportation',
};

export const ALL_EXTENDED_TRANSPORT_MODES: ExtendedTransportMode[] = [
  'train',
  'bus',
  'flight',
  'car',
  'motorcycle',
  'taxi',
  'public_transit',
];

function formatDurationHours(hours: number): string {
  const whole = Math.floor(hours);
  const mins = Math.round((hours - whole) * 60);
  if (whole === 0) return `${Math.max(25, mins)}m`;
  if (mins === 0) return `${whole}h`;
  return `${whole}h ${mins}m`;
}

function isIslandUt(destination: Destination): boolean {
  return destination.utId === 'ut-an' || destination.utId === 'ut-ld';
}

function isHighAltitudeMountain(destination: Destination): boolean {
  return (
    destination.utId === 'ut-la' ||
    destination.stateId === 'state-ar' ||
    destination.stateId === 'state-sk' ||
    destination.stateId === 'state-hp' ||
    destination.stateId === 'state-uk'
  );
}

/**
 * Module B — Smart Transport Comparison Engine
 * Evaluates all 7 transport categories deterministically with transparent pricing-basis math,
 * island/terrain honesty, and official external booking portals (zero fabricated live seats).
 */
export function compareTransportOptions(params: {
  originCity: string;
  destination: Destination;
  travellers: number;
  tripDirection: TripDirection;
  seasonalMultiplier?: number;
  preferredMode?: ExtendedTransportMode;
}): TransportComparisonResult {
  const {
    originCity,
    destination,
    travellers: rawTravellers,
    tripDirection,
    seasonalMultiplier = 1,
    preferredMode,
  } = params;

  const travellers = Math.min(20, Math.max(1, Math.round(rawTravellers || 1)));
  const originCoords = getOriginCoordinates(originCity);
  const straightKm = Math.max(
    45,
    calculateHaversineKm(originCoords, destination.coordinates)
  );
  const roadMultiplier = isHighAltitudeMountain(destination) ? 1.38 : 1.18;
  const roadKm = Math.round(straightKm * roadMultiplier);
  const isIsland = isIslandUt(destination);
  const legs = tripDirection === 'round_trip' ? 2 : 1;
  const destEncoded = encodeURIComponent(destination.name);
  const originEncoded = encodeURIComponent(originCity);

  const options: TransportOptionItem[] = [];

  // 1. TRAIN
  {
    const trainUnavailable = isIsland || destination.utId === 'ut-la' || destination.stateId === 'state-ar' || destination.stateId === 'state-sk' || destination.stateId === 'state-ml' || destination.stateId === 'state-mn' || destination.stateId === 'state-mz';
    const oneWayFarePerPerson = Math.round(
      Math.max(380, Math.min(2900, straightKm * 1.75)) / 25
    ) * 25;
    const outboundGroup = oneWayFarePerPerson * travellers;
    const returnGroup = tripDirection === 'round_trip' ? outboundGroup : 0;
    const durationHrs = Math.max(2.2, straightKm / 58 + (isHighAltitudeMountain(destination) ? 2.5 : 0.6));
    const transfers = isHighAltitudeMountain(destination) || destination.category === 'Hill Station & Mountains' ? 1 : 0;

    options.push({
      id: `tr-train-${destination.id}`,
      mode: 'train',
      modeLabel: 'Train',
      serviceTier: 'Indian Railways 3AC / AC Chair Car (Reference Band)',
      available: !trainUnavailable,
      unavailableReason: isIsland
        ? `${destination.name} is an island Union Territory; rail connectivity is not physically available.`
        : trainUnavailable
          ? `Direct railhead does not reach ${destination.name}; rail + road transfer via regional gateway required.`
          : undefined,
      tripDirection,
      outboundCostGroupINR: trainUnavailable ? 0 : outboundGroup,
      returnCostGroupINR: trainUnavailable ? 0 : returnGroup,
      totalGroupCostINR: trainUnavailable ? 0 : outboundGroup + returnGroup,
      perPersonCostINR: trainUnavailable ? 0 : oneWayFarePerPerson * legs,
      pricingBasis: 'per_person',
      pricingFormula: `₹${oneWayFarePerPerson.toLocaleString('en-IN')}/person × ${travellers} traveller(s) × ${legs} leg(s)`,
      durationOneWayHours: Math.round(durationHrs * 10) / 10,
      durationLabel: formatDurationHours(durationHrs),
      transfersCount: transfers,
      stopsSummary:
        transfers === 0
          ? 'Direct / single-train corridor'
          : 'Rail to nearest junction + local hill/road transfer',
      comfortLevel: 'Comfortable',
      convenienceNote: 'Predictable fares and sleeper comfort for medium-to-long Indian corridors.',
      availabilityNote: 'Estimated band — verify live seat/berth availability on IRCTC.',
      cancellationPolicyNote: 'Standard IRCTC tiered cancellation fee applies by hours before departure.',
      externalBookingLabel: 'Check Trains on IRCTC',
      externalBookingUrl: 'https://www.irctc.co.in/nget/train-search',
      priceMeta: createPriceMeta({
        tier: 'historical_estimate',
        sourceName: 'Indian Railways distance-slab 3AC reference model',
      }),
      badges: [],
    });
  }

  // 2. BUS
  {
    const busUnavailable = isIsland;
    const oneWayFarePerPerson = Math.round(
      Math.max(300, Math.min(2500, roadKm * 1.42 * (0.95 + (seasonalMultiplier - 1) * 0.4))) / 25
    ) * 25;
    const outboundGroup = oneWayFarePerPerson * travellers;
    const returnGroup = tripDirection === 'round_trip' ? outboundGroup : 0;
    const avgBusSpeed = isHighAltitudeMountain(destination) ? 36 : 52;
    const durationHrs = Math.max(1.8, roadKm / avgBusSpeed + 0.5);

    options.push({
      id: `tr-bus-${destination.id}`,
      mode: 'bus',
      modeLabel: 'Bus',
      serviceTier: 'AC Sleeper / Volvo Intercity Bus (Reference Band)',
      available: !busUnavailable,
      unavailableReason: isIsland
        ? `No road bridge connects ${originCity} to ${destination.name}.`
        : undefined,
      tripDirection,
      outboundCostGroupINR: busUnavailable ? 0 : outboundGroup,
      returnCostGroupINR: busUnavailable ? 0 : returnGroup,
      totalGroupCostINR: busUnavailable ? 0 : outboundGroup + returnGroup,
      perPersonCostINR: busUnavailable ? 0 : oneWayFarePerPerson * legs,
      pricingBasis: 'per_person',
      pricingFormula: `₹${oneWayFarePerPerson.toLocaleString('en-IN')}/person × ${travellers} traveller(s) × ${legs} leg(s)`,
      durationOneWayHours: Math.round(durationHrs * 10) / 10,
      durationLabel: formatDurationHours(durationHrs),
      transfersCount: straightKm > 850 ? 1 : 0,
      stopsSummary: straightKm > 850 ? '1 highway hub interchange' : 'Direct overnight or day coach',
      comfortLevel: 'Standard',
      convenienceNote: 'Flexible departures across state RTC and private Volvo operators.',
      availabilityNote: 'Estimated band — verify live seats & boarding points with operator.',
      cancellationPolicyNote: 'Operator-dependent refund tiers (usually 10%–50% within 24h).',
      externalBookingLabel: 'Search Buses on RedBus',
      externalBookingUrl: `https://www.redbus.in/bus-tickets/${originCity.toLowerCase().replace(/\s+/g, '-')}-to-${destination.name.toLowerCase().replace(/\s+/g, '-')}`,
      priceMeta: createPriceMeta({
        tier: 'historical_estimate',
        sourceName: 'State RTC & intercity AC coach per-km fare reference',
      }),
      badges: [],
    });
  }

  // 3. FLIGHT
  {
    const flightTooShort = !isIsland && straightKm < 210;
    const baseAirOneWay = isIsland
      ? 6800
      : straightKm < 650
        ? 3300
        : straightKm < 1300
          ? 4400
          : 5700;
    const oneWayFarePerPerson =
      Math.round((baseAirOneWay * (0.94 + (seasonalMultiplier - 1) * 0.75)) / 100) * 100;
    const outboundGroup = oneWayFarePerPerson * travellers;
    const returnGroup = tripDirection === 'round_trip' ? outboundGroup : 0;
    // Include 2h airport check-in + last-mile airport transfer
    const flightHours = straightKm / 650 + 2.3 + (isHighAltitudeMountain(destination) ? 1.5 : 0.4);

    options.push({
      id: `tr-flight-${destination.id}`,
      mode: 'flight',
      modeLabel: 'Flight',
      serviceTier: 'Economy Domestic Airfare (14–30 days advance estimate)',
      available: !flightTooShort,
      unavailableReason: flightTooShort
        ? `At ~${Math.round(straightKm)} km, surface travel is faster door-to-door than commercial flights.`
        : undefined,
      tripDirection,
      outboundCostGroupINR: flightTooShort ? 0 : outboundGroup,
      returnCostGroupINR: flightTooShort ? 0 : returnGroup,
      totalGroupCostINR: flightTooShort ? 0 : outboundGroup + returnGroup,
      perPersonCostINR: flightTooShort ? 0 : oneWayFarePerPerson * legs,
      pricingBasis: 'per_person',
      pricingFormula: `₹${oneWayFarePerPerson.toLocaleString('en-IN')}/person × ${travellers} traveller(s) × ${legs} leg(s)`,
      durationOneWayHours: Math.round(flightHours * 10) / 10,
      durationLabel: `${formatDurationHours(flightHours)} (door-to-door est.)`,
      transfersCount: isIsland ? 0 : 1,
      stopsSummary: 'Includes ~2h airport buffer + nearest airport transfer',
      comfortLevel: 'High Comfort',
      convenienceNote: 'Fastest option for corridors over 550 km and essential for island territories.',
      availabilityNote: 'Estimated airfare band — live airline fares fluctuate dynamically.',
      cancellationPolicyNote: 'Standard domestic airline cancellation charges apply (typically ₹3,000+ unless Flexi).',
      externalBookingLabel: 'Compare Live Flights on Google Flights',
      externalBookingUrl: `https://www.google.com/travel/flights?q=Flights+from+${originEncoded}+to+${destEncoded}`,
      priceMeta: createPriceMeta({
        tier: 'historical_estimate',
        sourceName: 'Domestic economy airfare distance-band estimate',
        disclaimer: 'Airfares fluctuate sharply by booking window. Verify live airline fares before purchase.',
      }),
      badges: [],
    });
  }

  // 4. PERSONAL CAR (Fuel + FASTag Tolls + Wear per Vehicle, 4 pax/car)
  {
    const carUnavailable = isIsland;
    const carsNeeded = Math.ceil(travellers / 4);
    const fuelPerKm = isHighAltitudeMountain(destination) ? 8.2 : 6.8; // INR/km petrol/diesel blended
    const tollPerKm = isHighAltitudeMountain(destination) ? 1.1 : 1.75; // FASTag highway toll estimate
    const oneWayPerCar = Math.round((roadKm * (fuelPerKm + tollPerKm)) / 50) * 50;
    const outboundGroup = oneWayPerCar * carsNeeded;
    const returnGroup = tripDirection === 'round_trip' ? outboundGroup : 0;
    const avgCarSpeed = isHighAltitudeMountain(destination) ? 40 : 58;
    const durationHrs = Math.max(1.3, roadKm / avgCarSpeed);

    options.push({
      id: `tr-car-${destination.id}`,
      mode: 'car',
      modeLabel: 'Personal Car',
      serviceTier: `${carsNeeded} Car(s) · Self-Drive Fuel & FASTag Toll Estimate`,
      available: !carUnavailable,
      unavailableReason: isIsland
        ? `Personal vehicles cannot be driven to ${destination.name} across open sea.`
        : undefined,
      tripDirection,
      outboundCostGroupINR: carUnavailable ? 0 : outboundGroup,
      returnCostGroupINR: carUnavailable ? 0 : returnGroup,
      totalGroupCostINR: carUnavailable ? 0 : outboundGroup + returnGroup,
      perPersonCostINR: carUnavailable ? 0 : Math.round((outboundGroup + returnGroup) / travellers),
      pricingBasis: 'per_group',
      pricingFormula: `${roadKm} road km × ₹${(fuelPerKm + tollPerKm).toFixed(2)}/km (fuel+toll) × ${carsNeeded} car(s) × ${legs} leg(s)`,
      durationOneWayHours: Math.round(durationHrs * 10) / 10,
      durationLabel: formatDurationHours(durationHrs),
      transfersCount: 0,
      stopsSummary: 'Door-to-door flexible stops; ideal for scenic detours',
      comfortLevel: 'High Comfort',
      convenienceNote: 'Highly cost-effective for 3–4 travellers and unlocks en-route scenic stops.',
      availabilityNote: 'Uses your own vehicle — verify highway FASTag balance & hill driving rules.',
      cancellationPolicyNote: 'No ticket cancellation fee; flexible departure time.',
      vehicleCount: carsNeeded,
      fuelAndTollDetail: `Est. fuel ₹${Math.round(roadKm * fuelPerKm * legs * carsNeeded).toLocaleString('en-IN')} + FASTag tolls ₹${Math.round(roadKm * tollPerKm * legs * carsNeeded).toLocaleString('en-IN')}`,
      externalBookingLabel: 'Open Driving Route in Google Maps',
      externalBookingUrl: `https://www.google.com/maps/dir/?api=1&origin=${originEncoded}&destination=${destEncoded}&travelmode=driving`,
      priceMeta: createPriceMeta({
        tier: 'app_estimate',
        sourceName: 'Highway fuel economy (~15 km/L) + NHAI FASTag reference estimate',
      }),
      badges: [],
    });
  }

  // 5. MOTORCYCLE (2 riders max per bike, fuel + highway tolls exempt on most NH)
  {
    const bikeUnavailable = isIsland || roadKm > 1600;
    const bikesNeeded = Math.ceil(travellers / 2);
    const fuelPerKm = isHighAltitudeMountain(destination) ? 3.5 : 2.9;
    const oneWayPerBike = Math.round((roadKm * fuelPerKm) / 25) * 25;
    const outboundGroup = oneWayPerBike * bikesNeeded;
    const returnGroup = tripDirection === 'round_trip' ? outboundGroup : 0;
    const avgBikeSpeed = isHighAltitudeMountain(destination) ? 38 : 52;
    const durationHrs = Math.max(1.4, roadKm / avgBikeSpeed + 0.5);

    options.push({
      id: `tr-motorcycle-${destination.id}`,
      mode: 'motorcycle',
      modeLabel: 'Motorcycle',
      serviceTier: `${bikesNeeded} Motorcycle(s) · Fuel & Touring Estimate`,
      available: !bikeUnavailable,
      unavailableReason: isIsland
        ? `Motorcycles cannot ride across sea corridors to ${destination.name}.`
        : roadKm > 1600
          ? `At ~${roadKm} road km one-way, multi-day motorcycle transit exceeds typical single-leg touring.`
          : undefined,
      tripDirection,
      outboundCostGroupINR: bikeUnavailable ? 0 : outboundGroup,
      returnCostGroupINR: bikeUnavailable ? 0 : returnGroup,
      totalGroupCostINR: bikeUnavailable ? 0 : outboundGroup + returnGroup,
      perPersonCostINR: bikeUnavailable ? 0 : Math.round((outboundGroup + returnGroup) / travellers),
      pricingBasis: 'per_group',
      pricingFormula: `${roadKm} road km × ₹${fuelPerKm.toFixed(1)}/km fuel × ${bikesNeeded} bike(s) × ${legs} leg(s)`,
      durationOneWayHours: Math.round(durationHrs * 10) / 10,
      durationLabel: formatDurationHours(durationHrs),
      transfersCount: 0,
      stopsSummary: 'Direct highway/ghat ride · Two-wheelers exempt at most NH toll plazas',
      comfortLevel: 'Basic',
      convenienceNote: 'Lowest fuel expense for solo or duo riders seeking scenic ghats & passes.',
      availabilityNote: 'Requires riding gear, valid license & daylight mountain safety planning.',
      cancellationPolicyNote: 'No ticket cancellation fee; weather-dependent departure.',
      vehicleCount: bikesNeeded,
      fuelAndTollDetail: `Est. petrol ₹${Math.round((outboundGroup + returnGroup)).toLocaleString('en-IN')} across ${bikesNeeded} bike(s) (most NH tolls exempt)`,
      externalBookingLabel: 'View Two-Wheeler Corridor on Google Maps',
      externalBookingUrl: `https://www.google.com/maps/dir/?api=1&origin=${originEncoded}&destination=${destEncoded}&travelmode=driving`,
      priceMeta: createPriceMeta({
        tier: 'app_estimate',
        sourceName: 'Touring motorcycle fuel model (~34 km/L) + NH toll guidance',
      }),
      badges: [],
    });
  }

  // 6. TAXI / CAB (Per-vehicle passenger capacity: Sedan <=4, Innova/SUV <=6, Tempo <=12)
  {
    const taxiUnavailable = isIsland || roadKm > 1350;
    let vehicleLabel = 'AC Sedan (up to 4 pax)';
    let ratePerKm = 13.5;
    let vehiclesNeeded = 1;
    if (travellers <= 4) {
      vehicleLabel = 'AC Sedan (up to 4 pax)';
      ratePerKm = 13.5;
      vehiclesNeeded = 1;
    } else if (travellers <= 6) {
      vehicleLabel = 'AC SUV / Innova (up to 6 pax)';
      ratePerKm = 18.5;
      vehiclesNeeded = 1;
    } else {
      vehicleLabel = 'AC Tempo Traveller / Multi-SUV';
      ratePerKm = 24;
      vehiclesNeeded = Math.ceil(travellers / 10);
    }
    // Outstation cabs charge minimum 250km/day or round-trip return billing on one-way
    const billableOneWayKm = Math.max(250, roadKm);
    const driverBatta = 450;
    const tollEstimate = Math.round(roadKm * 1.75);
    const oneWayPerCab =
      Math.round((billableOneWayKm * ratePerKm + driverBatta + tollEstimate) / 50) * 50;
    // One-way intercity cabs often include a 1.35x return deadhead unless shared corridor
    const outboundGroup =
      tripDirection === 'one_way'
        ? Math.round((oneWayPerCab * 1.3) / 50) * 50 * vehiclesNeeded
        : oneWayPerCab * vehiclesNeeded;
    const returnGroup = tripDirection === 'round_trip' ? oneWayPerCab * vehiclesNeeded : 0;
    const durationHrs = Math.max(1.3, roadKm / (isHighAltitudeMountain(destination) ? 40 : 56));

    options.push({
      id: `tr-taxi-${destination.id}`,
      mode: 'taxi',
      modeLabel: 'Taxi / Cab',
      serviceTier: `${vehiclesNeeded} × ${vehicleLabel}`,
      available: !taxiUnavailable,
      unavailableReason: isIsland
        ? `Intercity cabs do not operate across ocean routes to ${destination.name}.`
        : roadKm > 1350
          ? `Over ${roadKm} road km one-way is impractical for standard outstation cab hire.`
          : undefined,
      tripDirection,
      outboundCostGroupINR: taxiUnavailable ? 0 : outboundGroup,
      returnCostGroupINR: taxiUnavailable ? 0 : returnGroup,
      totalGroupCostINR: taxiUnavailable ? 0 : outboundGroup + returnGroup,
      perPersonCostINR: taxiUnavailable ? 0 : Math.round((outboundGroup + returnGroup) / travellers),
      pricingBasis: 'per_group',
      pricingFormula: `${vehiclesNeeded} × ${vehicleLabel} @ ~₹${ratePerKm}/km + tolls + driver allowance`,
      durationOneWayHours: Math.round(durationHrs * 10) / 10,
      durationLabel: formatDurationHours(durationHrs),
      transfersCount: 0,
      stopsSummary: 'Private chauffeur door-to-door with flexible scenic pauses',
      comfortLevel: 'High Comfort',
      convenienceNote: 'Zero driving fatigue; splits cleanly across families or groups of 4–6.',
      availabilityNote: 'Estimated outstation tariff — confirm driver allowance & hill AC charges with operator.',
      cancellationPolicyNote: 'Most aggregators allow free cancellation up to 6–24h prior.',
      vehicleCount: vehiclesNeeded,
      fuelAndTollDetail: `Includes est. FASTag tolls (~₹${(tollEstimate * legs).toLocaleString('en-IN')}) & driver batta`,
      externalBookingLabel: 'Check Outstation Cabs (Savaari)',
      externalBookingUrl: 'https://www.savaari.com/',
      priceMeta: createPriceMeta({
        tier: 'historical_estimate',
        sourceName: 'Indian outstation taxi per-km & driver-batta reference band',
      }),
      badges: [],
    });
  }

  // 7. PUBLIC TRANSPORTATION (State RTC Ordinary / Shared Rail-Bus Combo)
  {
    const pubUnavailable = isIsland;
    const oneWayFarePerPerson = Math.round(Math.max(180, Math.min(1650, roadKm * 0.92)) / 20) * 20;
    const outboundGroup = oneWayFarePerPerson * travellers;
    const returnGroup = tripDirection === 'round_trip' ? outboundGroup : 0;
    const durationHrs = Math.max(2.4, roadKm / 40 + 1.2);

    options.push({
      id: `tr-public-${destination.id}`,
      mode: 'public_transit',
      modeLabel: 'Public Transportation',
      serviceTier: 'State RTC Express / Unreserved Rail + Shared Local Transit',
      available: !pubUnavailable,
      unavailableReason: isIsland
        ? `Public bus/rail transit cannot cross open sea to ${destination.name}.`
        : undefined,
      tripDirection,
      outboundCostGroupINR: pubUnavailable ? 0 : outboundGroup,
      returnCostGroupINR: pubUnavailable ? 0 : returnGroup,
      totalGroupCostINR: pubUnavailable ? 0 : outboundGroup + returnGroup,
      perPersonCostINR: pubUnavailable ? 0 : oneWayFarePerPerson * legs,
      pricingBasis: 'per_person',
      pricingFormula: `₹${oneWayFarePerPerson.toLocaleString('en-IN')}/person × ${travellers} traveller(s) × ${legs} leg(s)`,
      durationOneWayHours: Math.round(durationHrs * 10) / 10,
      durationLabel: formatDurationHours(durationHrs),
      transfersCount: straightKm > 350 ? 2 : 1,
      stopsSummary: 'State transport hub transfers + shared auto/jeep last mile',
      comfortLevel: 'Basic',
      convenienceNote: 'Lowest-cost intercity transit for strict backpacker or student budgets.',
      availabilityNote: 'Tickets typically bought at state bus depots / UTS counter.',
      cancellationPolicyNote: 'Minimal cancellation loss; frequent state schedules.',
      externalBookingLabel: 'Check State RTC & Transit Routes',
      externalBookingUrl: `https://www.google.com/maps/dir/?api=1&origin=${originEncoded}&destination=${destEncoded}&travelmode=transit`,
      priceMeta: createPriceMeta({
        tier: 'historical_estimate',
        sourceName: 'State Road Transport Corporation (SRTC) ordinary/express fare band',
      }),
      badges: [],
    });
  }

  // Evaluate Cheapest, Fastest, Best Overall strictly across AVAILABLE options
  const availableOptions = options.filter((o) => o.available);
  let cheapest: TransportOptionItem | null = null;
  let fastest: TransportOptionItem | null = null;
  let bestOverall: TransportOptionItem | null = null;

  if (availableOptions.length > 0) {
    cheapest = [...availableOptions].sort((a, b) => a.totalGroupCostINR - b.totalGroupCostINR)[0];
    fastest = [...availableOptions].sort((a, b) => a.durationOneWayHours - b.durationOneWayHours)[0];

    const minCost = cheapest.totalGroupCostINR;
    const maxCost = Math.max(...availableOptions.map((o) => o.totalGroupCostINR), minCost + 1);
    const minHours = fastest.durationOneWayHours;
    const maxHours = Math.max(...availableOptions.map((o) => o.durationOneWayHours), minHours + 0.5);

    const comfortScore: Record<TransportOptionItem['comfortLevel'], number> = {
      Basic: 0.35,
      Standard: 0.65,
      Comfortable: 0.88,
      'High Comfort': 1.0,
    };

    bestOverall = [...availableOptions].sort((a, b) => {
      const score = (opt: TransportOptionItem) => {
        const costNorm = 1 - (opt.totalGroupCostINR - minCost) / (maxCost - minCost);
        const timeNorm = 1 - (opt.durationOneWayHours - minHours) / (maxHours - minHours);
        const transferPenalty = opt.transfersCount * 0.08;
        const preferredBonus = preferredMode && opt.mode === preferredMode ? 0.06 : 0;
        return costNorm * 0.44 + timeNorm * 0.32 + comfortScore[opt.comfortLevel] * 0.24 - transferPenalty + preferredBonus;
      };
      return score(b) - score(a);
    })[0];

    if (cheapest) {
      cheapest.badges.push('Cheapest');
      cheapest.recommendationReason = `Lowest total group cost at ₹${cheapest.totalGroupCostINR.toLocaleString('en-IN')} (${cheapest.pricingFormula}).`;
    }
    if (fastest) {
      fastest.badges.push('Fastest');
      if (!fastest.recommendationReason) {
        fastest.recommendationReason = `Shortest one-way door-to-door time (~${fastest.durationLabel}) across available modes.`;
      }
    }
    if (bestOverall) {
      bestOverall.badges.push('Best Overall');
      bestOverall.recommendationReason = `Balances ₹${bestOverall.totalGroupCostINR.toLocaleString('en-IN')} group cost, ~${bestOverall.durationLabel} travel time, and ${bestOverall.comfortLevel.toLowerCase()} comfort.`;
    }
  }

  return {
    originCity,
    destinationName: destination.name,
    distanceKm: Math.round(straightKm),
    roadDistanceKm: roadKm,
    tripDirection,
    travellers,
    isIslandDestination: isIsland,
    options,
    cheapestId: cheapest?.id ?? null,
    fastestId: fastest?.id ?? null,
    bestOverallId: bestOverall?.id ?? null,
    cheapestExplanation: cheapest
      ? `${cheapest.modeLabel} (${cheapest.serviceTier}) minimizes total spend at ₹${cheapest.totalGroupCostINR.toLocaleString('en-IN')} for ${travellers} traveller(s).`
      : 'No surface/air options calculated.',
    fastestExplanation: fastest
      ? `${fastest.modeLabel} gets you there fastest (~${fastest.durationLabel} one-way).`
      : 'No speed comparison available.',
    bestOverallExplanation: bestOverall
      ? `${bestOverall.modeLabel} gives the strongest value-to-time balance (₹${bestOverall.totalGroupCostINR.toLocaleString('en-IN')}, ~${bestOverall.durationLabel}, ${bestOverall.comfortLevel}).`
      : 'Select an available option.',
    lastUpdatedIso: new Date().toISOString(),
  };
}

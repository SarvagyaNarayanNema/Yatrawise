import { ORIGIN_CITIES } from '../data/indiaRegionsAndStates';
import {
  BudgetAlternativeSuggestion,
  BudgetCalculationResult,
  BudgetDiscoveryMatch,
  BudgetInput,
  BudgetLineItem,
  Coordinates,
  Destination,
  InterestTag,
  StayOption,
  StyleBudgetExample,
  TransportMode,
  TravelStyle,
} from '../types/travel';
import { getAllDestinations } from './catalogueService';

const EARTH_RADIUS_KM = 6371;

export const TRAVEL_STYLE_META: Record<
  TravelStyle,
  { label: string; foodDailyINR: number; stayFraction: number; summary: string }
> = {
  budget: {
    label: 'Budget',
    foodDailyINR: 520,
    stayFraction: 0.0,
    summary: 'Hostels or modest lodges, local street classics, and public or shared transit.',
  },
  balanced: {
    label: 'Balanced',
    foodDailyINR: 850,
    stayFraction: 0.25,
    summary: 'Family homestays or clean guesthouses, regional thalis, and selective private autos.',
  },
  comfort: {
    label: 'Comfort',
    foodDailyINR: 1300,
    stayFraction: 0.5,
    summary: 'Well-reviewed boutique hotels, sit-down dining, and convenient local cabs.',
  },
  premium: {
    label: 'Premium',
    foodDailyINR: 1950,
    stayFraction: 0.78,
    summary: 'Heritage stays or upscale hotels, curated regional kitchens, and private transfers.',
  },
  luxury: {
    label: 'Luxury',
    foodDailyINR: 3100,
    stayFraction: 1.0,
    summary: 'Palace or wilderness resorts, signature fine dining, and dedicated chauffeur vehicles.',
  },
};

export const ALL_TRAVEL_STYLES: TravelStyle[] = [
  'budget',
  'balanced',
  'comfort',
  'premium',
  'luxury',
];

export function calculateHaversineKm(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return Math.round(2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h))) * 10) / 10;
}

export function getOriginCoordinates(originCity: string): Coordinates {
  const match = ORIGIN_CITIES.find(
    (c) => c.name.toLowerCase() === originCity.trim().toLowerCase()
  );
  return match ? match.coordinates : ORIGIN_CITIES[0].coordinates;
}

/**
 * Deterministic round-trip intercity transport cost estimate per traveller (INR).
 * Car returns total vehicle fuel+toll estimate; caller divides by car capacity (4 pax).
 */
export function estimateIntercityRoundTripPerPersonINR(
  distanceKm: number,
  mode: TransportMode
): { amountINR: number; detail: string } {
  const safeDistance = Math.max(distanceKm, 120);
  if (mode === 'flight') {
    const base = safeDistance < 650 ? 6400 : safeDistance < 1300 ? 8600 : 11200;
    return {
      amountINR: Math.round(base / 100) * 100,
      detail: `Round-trip economy airfare band (~${Math.round(safeDistance)} km each way, booked 2–4 weeks ahead)`,
    };
  }
  if (mode === 'train') {
    const perKm = 1.85;
    const raw = Math.max(900, Math.min(5400, safeDistance * 2 * perKm));
    return {
      amountINR: Math.round(raw / 50) * 50,
      detail: `Round-trip 3AC / AC Chair Car rail band (~${Math.round(safeDistance)} km each way)`,
    };
  }
  if (mode === 'bus') {
    const perKm = 1.55;
    const raw = Math.max(700, Math.min(4600, safeDistance * 2 * perKm));
    return {
      amountINR: Math.round(raw / 50) * 50,
      detail: `Round-trip AC sleeper / intercity bus band (~${Math.round(safeDistance)} km each way)`,
    };
  }
  const roadKm = safeDistance * 1.18 * 2;
  const fuelAndToll = roadKm * 9.5;
  return {
    amountINR: Math.round(fuelAndToll / 100) * 100,
    detail: `Estimated round-trip highway fuel & FASTag tolls (~${Math.round(roadKm)} road km per vehicle)`,
  };
}

export function selectStayForStyle(
  destination: Destination,
  style: TravelStyle,
  preferredId?: string
): StayOption | null {
  if (destination.stays.length === 0) return null;
  if (preferredId) {
    const exact = destination.stays.find((s) => s.id === preferredId);
    if (exact) return exact;
  }
  const exactStyle = destination.stays.find((s) => s.recommendedStyle === style);
  if (exactStyle) return exactStyle;

  const sorted = [...destination.stays].sort((a, b) => a.pricePerNightINR - b.pricePerNightINR);
  const frac = TRAVEL_STYLE_META[style].stayFraction;
  const idx = Math.min(sorted.length - 1, Math.round(frac * (sorted.length - 1)));
  return sorted[idx];
}

export function getFoodDailyPerPersonINR(style: TravelStyle): number {
  return TRAVEL_STYLE_META[style].foodDailyINR;
}

/**
 * Estimates nightly accommodation cost for Level 1 catalogued destinations without fabricating
 * specific hotel names — strictly marked as a provisional regional band estimate.
 */
function estimateProvisionalNightlyStayINR(destination: Destination, style: TravelStyle): number {
  const [lowDaily, highDaily] = destination.estimatedDailySpendRangeINR;
  const lowStay = Math.max(750, Math.round((lowDaily * 0.52) / 50) * 50);
  const highStay = Math.max(3800, Math.round((highDaily * 0.78) / 100) * 100);
  const frac = TRAVEL_STYLE_META[style].stayFraction;
  const raw = lowStay + (highStay - lowStay) * frac;
  return Math.round(raw / 50) * 50;
}

/**
 * Core deterministic Budget Reality Engine across all 108+ destinations.
 * Never uses an LLM. Never silently increases the user's budget ceiling.
 * Clearly distinguishes Defensible Estimates (Level 2/3) vs Provisional Estimates (Level 1).
 */
export function calculateTripBudget(input: BudgetInput): BudgetCalculationResult {
  const days = Math.min(Math.max(Math.round(input.days), 1), 14);
  const nights = Math.max(days - 1, 1);
  const travellers = Math.min(Math.max(Math.round(input.travellers), 1), 20);
  const budgetTotalINR = Math.max(Math.round(input.budgetTotalINR), 1000);
  const perPersonBudgetINR = Math.round(budgetTotalINR / travellers);

  const originCoords = getOriginCoordinates(input.originCity);
  const distanceFromOriginKm = calculateHaversineKm(originCoords, input.destination.coordinates);
  const isEnriched = input.destination.dataLevel >= 2 && input.destination.stays.length > 0;

  // 1. Intercity Transport
  const intercityEst = estimateIntercityRoundTripPerPersonINR(
    distanceFromOriginKm,
    input.transportMode
  );
  const intercityTotalINR =
    input.transportMode === 'car'
      ? Math.ceil(travellers / 4) * intercityEst.amountINR
      : intercityEst.amountINR * travellers;

  // 2. Accommodation (sourced stay option when Level 2/3; honest provisional band when Level 1)
  const selectedStay = selectStayForStyle(
    input.destination,
    input.travelStyle,
    input.accommodationId
  );
  let accommodationTotalINR = 0;
  let accommodationLabel = '';
  let accommodationDetail = '';
  let accommodationSourceNote = '';
  let accommodationPriceStatus: BudgetLineItem['priceStatus'] = 'historical_estimate';
  let accommodationClassification: BudgetLineItem['classification'] = 'estimated_info';

  if (selectedStay) {
    const isPerBed = selectedStay.category === 'Hostel' || selectedStay.category === 'Dormitory';
    const unitsNeeded = isPerBed ? travellers : Math.ceil(travellers / 2);
    accommodationTotalINR = selectedStay.pricePerNightINR * nights * unitsNeeded;
    accommodationLabel = `Accommodation (${selectedStay.name})`;
    accommodationDetail = `₹${selectedStay.pricePerNightINR.toLocaleString('en-IN')} × ${nights} night(s) × ${unitsNeeded} ${isPerBed ? 'bed(s)' : 'room(s)'}`;
    accommodationSourceNote = selectedStay.sourceName;
    accommodationPriceStatus = selectedStay.priceStatus;
    accommodationClassification = selectedStay.classification;
  } else {
    const provisionalNightly = estimateProvisionalNightlyStayINR(
      input.destination,
      input.travelStyle
    );
    const isBudgetPerBed = input.travelStyle === 'budget';
    const unitsNeeded = isBudgetPerBed ? travellers : Math.ceil(travellers / 2);
    accommodationTotalINR = provisionalNightly * nights * unitsNeeded;
    accommodationLabel = `Accommodation (Provisional ${TRAVEL_STYLE_META[input.travelStyle].label} Band)`;
    accommodationDetail = `~₹${provisionalNightly.toLocaleString('en-IN')}/night × ${nights} night(s) × ${unitsNeeded} ${isBudgetPerBed ? 'bed(s)' : 'room(s)'} (provisional regional band)`;
    accommodationSourceNote =
      'Provisional estimate only — named property tariffs are not yet catalogued for this Level 1 destination.';
    accommodationPriceStatus = 'historical_estimate';
    accommodationClassification = 'estimated_info';
  }

  // 3. Food
  const foodDailyPerPerson = getFoodDailyPerPersonINR(input.travelStyle);
  const foodTotalINR = foodDailyPerPerson * days * travellers;

  // 4. Attractions
  let attractionsTotalINR = 0;
  let attractionLabel = '';
  let attractionDetail = '';
  let attractionSource = '';
  let attractionClassification: BudgetLineItem['classification'] = 'officially_sourced';

  if (input.destination.places.length > 0) {
    const includedPlaces =
      input.selectedAttractionIds && input.selectedAttractionIds.length > 0
        ? input.destination.places.filter((p) => input.selectedAttractionIds!.includes(p.id))
        : input.destination.places.slice(0, Math.min(days * 2, input.destination.places.length));
    const attractionPerPersonINR = includedPlaces.reduce((sum, p) => sum + p.entryFeeINR, 0);
    attractionsTotalINR = attractionPerPersonINR * travellers;
    attractionLabel = `Attractions & Entry Fees (${includedPlaces.length} curated stops)`;
    attractionDetail = `₹${attractionPerPersonINR.toLocaleString('en-IN')}/person × ${travellers} traveller(s)`;
    attractionSource = 'Published ASI / state tourism & monument tariff estimates';
    attractionClassification = 'officially_sourced';
  } else {
    // Provisional entry fee allowance without inventing fake attractions
    const provisionalAllowancePerDay = 150;
    attractionsTotalINR = provisionalAllowancePerDay * days * travellers;
    attractionLabel = 'Attractions & Entry Allowance (Provisional)';
    attractionDetail = `~₹${provisionalAllowancePerDay}/person/day × ${days} day(s) × ${travellers} (monument tickets not yet itemized)`;
    attractionSource = 'Provisional allowance for Level 1 catalogued destination';
    attractionClassification = 'estimated_info';
  }

  // 5. Local Transport
  const localTransportGroups = Math.ceil(travellers / 3);
  const styleTransportMult =
    input.travelStyle === 'luxury' ? 1.5 : input.travelStyle === 'premium' ? 1.25 : 1.0;
  const dailyLocalINR = Math.round((input.destination.localTransportDailyINR * styleTransportMult) / 10) * 10;
  const localTransportTotalINR = dailyLocalINR * days * localTransportGroups;

  // 6. Miscellaneous
  const miscPerDay = input.travelStyle === 'luxury' ? 450 : input.travelStyle === 'premium' ? 350 : 250;
  const miscTotalINR = Math.round(miscPerDay * days * travellers);

  // 7. Emergency Reserve (8%, min ₹1,000)
  const subtotal =
    intercityTotalINR +
    accommodationTotalINR +
    foodTotalINR +
    attractionsTotalINR +
    localTransportTotalINR +
    miscTotalINR;
  const reservePct = input.customEmergencyReservePct ?? 0.08;
  const emergencyReserveINR = Math.max(1000, Math.round((subtotal * reservePct) / 100) * 100);

  const estimatedTotalINR = subtotal + emergencyReserveINR;
  const estimatedPerPersonINR = Math.round(estimatedTotalINR / travellers);
  const deltaINR = budgetTotalINR - estimatedTotalINR;

  let status: 'within_budget' | 'tight' | 'over_budget' = 'within_budget';
  if (deltaINR < 0) {
    status = 'over_budget';
  } else if (deltaINR < budgetTotalINR * 0.1) {
    status = 'tight';
  }

  const budgetLockTriggered = status === 'over_budget';
  const budgetLockMessage = budgetLockTriggered
    ? `Budget Lock active: Current selections exceed your ₹${budgetTotalINR.toLocaleString('en-IN')} ceiling by ₹${Math.abs(deltaINR).toLocaleString('en-IN')}. Yatra Wise never raises your budget silently—use a deterministic swap below.`
    : status === 'tight'
      ? `Tight margin: ₹${deltaINR.toLocaleString('en-IN')} buffer remains beyond your 8% emergency reserve.`
      : `Comfortable fit: Estimated spend sits ₹${deltaINR.toLocaleString('en-IN')} below your ceiling, including emergency reserve.`;

  const estimateConfidence: 'defensible' | 'provisional' = isEnriched
    ? 'defensible'
    : 'provisional';
  const estimateConfidenceNote = isEnriched
    ? `Defensible Estimate backed by Level ${input.destination.dataLevel} researched stays, curated attractions, and regional food benchmarks.`
    : 'Provisional Estimate: This destination is Level 1 Catalogued. Stay and attraction allowances use regional price bands until deep property research is completed.';

  const lineItems: BudgetLineItem[] = [
    {
      key: 'intercity',
      label: `Intercity Transport (${input.transportMode.toUpperCase()})`,
      amountINR: intercityTotalINR,
      perPersonINR: Math.round(intercityTotalINR / travellers),
      priceStatus: 'historical_estimate',
      classification: 'estimated_info',
      sourceNote: 'Yatra Wise distance-band fare model (verify live IRCTC / airline portals)',
      calculationDetail: `${intercityEst.detail} · ${travellers} traveller(s)`,
    },
    {
      key: 'accommodation',
      label: accommodationLabel,
      amountINR: accommodationTotalINR,
      perPersonINR: Math.round(accommodationTotalINR / travellers),
      priceStatus: accommodationPriceStatus,
      classification: accommodationClassification,
      sourceNote: accommodationSourceNote,
      calculationDetail: accommodationDetail,
    },
    {
      key: 'food',
      label: `Food & Local Dining (${TRAVEL_STYLE_META[input.travelStyle].label})`,
      amountINR: foodTotalINR,
      perPersonINR: Math.round(foodTotalINR / travellers),
      priceStatus: 'historical_estimate',
      classification: 'estimated_info',
      sourceNote: `Curated ${TRAVEL_STYLE_META[input.travelStyle].label.toLowerCase()} dining benchmark`,
      calculationDetail: `₹${foodDailyPerPerson.toLocaleString('en-IN')}/person/day × ${days} day(s) × ${travellers}`,
    },
    {
      key: 'attractions',
      label: attractionLabel,
      amountINR: attractionsTotalINR,
      perPersonINR: Math.round(attractionsTotalINR / travellers),
      priceStatus: input.destination.places.length > 0 ? 'sourced_estimate' : 'historical_estimate',
      classification: attractionClassification,
      sourceNote: attractionSource,
      calculationDetail: attractionDetail,
    },
    {
      key: 'localTransport',
      label: 'Local Transport & City Commute',
      amountINR: localTransportTotalINR,
      perPersonINR: Math.round(localTransportTotalINR / travellers),
      priceStatus: 'historical_estimate',
      classification: 'estimated_info',
      sourceNote: 'Regional local auto / ferry / cab daily band',
      calculationDetail: `₹${dailyLocalINR}/day × ${days} day(s) × ${localTransportGroups} vehicle group(s)`,
    },
    {
      key: 'misc',
      label: 'Miscellaneous (Water, Tips, Incidentals)',
      amountINR: miscTotalINR,
      perPersonINR: Math.round(miscTotalINR / travellers),
      priceStatus: 'sourced_estimate',
      classification: 'estimated_info',
      sourceNote: `Standard ₹${miscPerDay}/person/day travel allowance`,
      calculationDetail: `₹${miscPerDay} × ${days} day(s) × ${travellers} traveller(s)`,
    },
    {
      key: 'emergencyReserve',
      label: 'Emergency Contingency Reserve (8%)',
      amountINR: emergencyReserveINR,
      perPersonINR: Math.round(emergencyReserveINR / travellers),
      priceStatus: 'sourced_estimate',
      classification: 'estimated_info',
      sourceNote: 'Yatra Wise safety buffer — protected inside your total budget',
      calculationDetail: '8% buffer (min ₹1,000) reserved for unexpected transit or medical needs',
    },
  ];

  // Deterministic swaps
  const alternatives: BudgetAlternativeSuggestion[] = [];

  if (selectedStay && input.destination.stays.length > 1) {
    const cheaperStays = input.destination.stays
      .filter((s) => s.id !== selectedStay.id)
      .map((s) => {
        const altPerBed = s.category === 'Hostel' || s.category === 'Dormitory';
        const altUnits = altPerBed ? travellers : Math.ceil(travellers / 2);
        const altCost = s.pricePerNightINR * nights * altUnits;
        return { stay: s, savings: accommodationTotalINR - altCost };
      })
      .filter((x) => x.savings > 0)
      .sort((a, b) => b.savings - a.savings);

    if (cheaperStays.length > 0) {
      const bestStayAlt = cheaperStays[0];
      alternatives.push({
        id: `alt-stay-${bestStayAlt.stay.id}`,
        title: `Switch stay to ${bestStayAlt.stay.name}`,
        detail: `${bestStayAlt.stay.category} in ${bestStayAlt.stay.area} (₹${bestStayAlt.stay.pricePerNightINR.toLocaleString('en-IN')}/night)`,
        savingsINR: bestStayAlt.savings,
        actionType: 'switch_stay',
        targetValue: bestStayAlt.stay.id,
      });
    }
  }

  if (input.transportMode === 'flight') {
    const trainEst =
      estimateIntercityRoundTripPerPersonINR(distanceFromOriginKm, 'train').amountINR * travellers;
    const savings = intercityTotalINR - trainEst;
    if (savings > 0) {
      alternatives.push({
        id: 'alt-transport-train',
        title: 'Switch intercity travel from Flight to 3AC Train',
        detail: 'Substantial round-trip savings while keeping full trip days intact',
        savingsINR: savings,
        actionType: 'switch_transport',
        targetValue: 'train',
      });
    }
  } else if (input.transportMode === 'train') {
    const busEst =
      estimateIntercityRoundTripPerPersonINR(distanceFromOriginKm, 'bus').amountINR * travellers;
    const savings = intercityTotalINR - busEst;
    if (savings > 200) {
      alternatives.push({
        id: 'alt-transport-bus',
        title: 'Switch intercity travel to AC Sleeper Bus',
        detail: 'Lower round-trip intercity fare for tighter ceilings',
        savingsINR: savings,
        actionType: 'switch_transport',
        targetValue: 'bus',
      });
    }
  }

  const styleIdx = ALL_TRAVEL_STYLES.indexOf(input.travelStyle);
  if (styleIdx > 0) {
    const lowerStyle = ALL_TRAVEL_STYLES[styleIdx - 1];
    const altResult = calculateStyleTotalOnly(input, lowerStyle, nights, days, travellers, intercityTotalINR, attractionsTotalINR);
    const savings = Math.max(0, estimatedTotalINR - altResult);
    if (savings > 200) {
      alternatives.push({
        id: `alt-style-${lowerStyle}`,
        title: `Shift travel style to ${TRAVEL_STYLE_META[lowerStyle].label}`,
        detail: TRAVEL_STYLE_META[lowerStyle].summary,
        savingsINR: savings,
        actionType: 'switch_style',
        targetValue: lowerStyle,
      });
    }
  }

  return {
    budgetTotalINR,
    perPersonBudgetINR,
    estimatedTotalINR,
    estimatedPerPersonINR,
    deltaINR,
    status,
    budgetLockTriggered,
    budgetLockMessage,
    estimateConfidence,
    estimateConfidenceNote,
    lineItems,
    selectedStay,
    alternatives,
    distanceFromOriginKm,
  };
}

function calculateStyleTotalOnly(
  input: BudgetInput,
  style: TravelStyle,
  nights: number,
  days: number,
  travellers: number,
  intercityTotalINR: number,
  attractionsTotalINR: number
): number {
  const stay = selectStayForStyle(input.destination, style);
  let stayTotal = 0;
  if (stay) {
    const perBed = stay.category === 'Hostel' || stay.category === 'Dormitory';
    stayTotal = stay.pricePerNightINR * nights * (perBed ? travellers : Math.ceil(travellers / 2));
  } else {
    const nightly = estimateProvisionalNightlyStayINR(input.destination, style);
    stayTotal = nightly * nights * (style === 'budget' ? travellers : Math.ceil(travellers / 2));
  }
  const food = getFoodDailyPerPersonINR(style) * days * travellers;
  const localGroups = Math.ceil(travellers / 3);
  const mult = style === 'luxury' ? 1.5 : style === 'premium' ? 1.25 : 1.0;
  const local = Math.round((input.destination.localTransportDailyINR * mult) / 10) * 10 * days * localGroups;
  const misc = (style === 'luxury' ? 450 : style === 'premium' ? 350 : 250) * days * travellers;
  const sub = intercityTotalINR + stayTotal + food + attractionsTotalINR + local + misc;
  const reserve = Math.max(1000, Math.round((sub * 0.08) / 100) * 100);
  return sub + reserve;
}

/**
 * Generates realistic budget examples across all 5 travel styles for any destination.
 */
export function getStyleBudgetExamples(params: {
  destination: Destination;
  originCity?: string;
  days?: number;
  travellers?: number;
}): StyleBudgetExample[] {
  const { destination, originCity = 'Delhi', days = 3, travellers = 2 } = params;
  return ALL_TRAVEL_STYLES.map((style) => {
    const transportMode: TransportMode =
      style === 'luxury' || style === 'premium' ? 'flight' : 'train';
    const calc = calculateTripBudget({
      originCity,
      destination,
      days,
      travellers,
      budgetTotalINR: 500000,
      transportMode,
      travelStyle: style,
    });
    return {
      style,
      label: TRAVEL_STYLE_META[style].label,
      estimatedTotalINR: calc.estimatedTotalINR,
      perPersonPerDayINR: Math.round(calc.estimatedTotalINR / (travellers * days)),
      classification: 'estimated_info',
      summary: TRAVEL_STYLE_META[style].summary,
    };
  });
}

function inferCategoryInterests(dest: Destination): InterestTag[] {
  const tags = new Set<InterestTag>();
  dest.places.forEach((p) => p.tags.forEach((t) => tags.add(t)));
  if (tags.size > 0) return Array.from(tags);

  switch (dest.category) {
    case 'Heritage & Culture':
      return ['Heritage', 'Photography', 'Family'];
    case 'Hill Station & Mountains':
      return ['Nature', 'Relaxation', 'Photography', 'Couples'];
    case 'Coastal & Beaches':
    case 'Islands & Marine':
      return ['Relaxation', 'Nature', 'Couples', 'Photography'];
    case 'Wildlife & National Park':
      return ['Nature', 'Adventure', 'Family'];
    case 'Spiritual & Pilgrimage':
      return ['Spiritual', 'Heritage', 'Family'];
    case 'Lakes & Backwaters':
      return ['Nature', 'Relaxation', 'Couples'];
    case 'Desert & Landscapes':
      return ['Adventure', 'Photography', 'Heritage'];
    case 'Urban & Architecture':
      return ['Heritage', 'Food', 'Family'];
    case 'Waterfalls & Valleys':
      return ['Nature', 'Adventure', 'Hidden Gems'];
  }
}

/**
 * MODE B — Find a Destination for My Budget across ALL 108+ domestic destinations.
 * Clearly marks Defensible vs Provisional estimates and never fabricates missing details.
 */
export function discoverDestinationsForBudget(params: {
  originCity: string;
  budgetTotalINR: number;
  days: number;
  travellers: number;
  travelStyle: TravelStyle;
  interests: InterestTag[];
  regionFilter?: string;
  enrichedOnly?: boolean;
}): BudgetDiscoveryMatch[] {
  const {
    originCity,
    budgetTotalINR,
    days,
    travellers,
    travelStyle,
    interests,
    regionFilter = 'All',
    enrichedOnly = false,
  } = params;

  const pool = getAllDestinations().filter((dest) => {
    if (enrichedOnly && dest.dataLevel < 2) return false;
    if (regionFilter && regionFilter !== 'All') {
      if (regionFilter === 'Union Territories') {
        if (!dest.isUnionTerritory) return false;
      } else if (dest.isUnionTerritory || dest.region !== regionFilter) {
        return false;
      }
    }
    return true;
  });

  const matches: BudgetDiscoveryMatch[] = pool.map((destination) => {
    const originCoords = getOriginCoordinates(originCity);
    const distKm = calculateHaversineKm(originCoords, destination.coordinates);

    const isIsland =
      destination.utId === 'ut-an' || destination.utId === 'ut-ld';
    const preferredTransport: TransportMode = isIsland
      ? 'flight'
      : distKm > 1400 && (travelStyle === 'premium' || travelStyle === 'luxury')
        ? 'flight'
        : distKm < 380
          ? 'bus'
          : 'train';

    let budgetResult = calculateTripBudget({
      originCity,
      destination,
      days,
      travellers,
      budgetTotalINR,
      transportMode: preferredTransport,
      travelStyle,
    });

    let chosenTransport = preferredTransport;
    if (!isIsland && budgetResult.status === 'over_budget' && preferredTransport !== 'bus') {
      const busCheck = calculateTripBudget({
        originCity,
        destination,
        days,
        travellers,
        budgetTotalINR,
        transportMode: 'bus',
        travelStyle,
      });
      if (busCheck.estimatedTotalINR < budgetResult.estimatedTotalINR) {
        budgetResult = busCheck;
        chosenTransport = 'bus';
      }
    }

    const destInterestSet = new Set<InterestTag>(inferCategoryInterests(destination));
    const matchedInterests = interests.filter((tag) => destInterestSet.has(tag));

    const affordabilityPoints =
      budgetResult.status === 'within_budget'
        ? 58 + Math.min(14, Math.round((budgetResult.deltaINR / budgetTotalINR) * 28))
        : budgetResult.status === 'tight'
          ? 46
          : Math.max(5, 28 - Math.round((Math.abs(budgetResult.deltaINR) / budgetTotalINR) * 38));

    const interestPoints =
      interests.length > 0 ? Math.round((matchedInterests.length / interests.length) * 20) : 12;

    // Slight quality bonus for defensible Level 2/3 researched destinations
    const confidenceBonus = destination.dataLevel === 3 ? 7 : destination.dataLevel === 2 ? 4 : 0;

    let verdictLabel: BudgetDiscoveryMatch['verdictLabel'] = 'Over Budget';
    if (budgetResult.status === 'within_budget') {
      verdictLabel =
        budgetResult.estimateConfidence === 'defensible' ? 'Comfortable Fit' : 'Provisional Fit';
    } else if (budgetResult.status === 'tight') {
      verdictLabel =
        budgetResult.estimateConfidence === 'defensible' ? 'Tight Fit' : 'Provisional Fit';
    }

    return {
      destination,
      budgetResult,
      matchScore: Math.min(99, affordabilityPoints + interestPoints + confidenceBonus),
      matchedInterests,
      recommendedTransport: chosenTransport,
      verdictLabel,
    };
  });

  return matches.sort((a, b) => {
    const rankOrder = { within_budget: 0, tight: 1, over_budget: 2 };
    const statusDiff = rankOrder[a.budgetResult.status] - rankOrder[b.budgetResult.status];
    if (statusDiff !== 0) return statusDiff;
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    return a.budgetResult.estimatedTotalINR - b.budgetResult.estimatedTotalINR;
  });
}

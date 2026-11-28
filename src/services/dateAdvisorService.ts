import {
  DateAdvisorResult,
  DateWindowRecommendation,
  Destination,
} from '../types/travel';
import { addDaysToIsoDate, getMonthIndexFromIso } from './priceReliabilityService';

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

interface MonthSeasonProfile {
  seasonType: 'Peak Season' | 'Shoulder Season' | 'Off-Season / Monsoon';
  crowdLevel: 'Low' | 'Moderate' | 'High';
  priceMultiplier: number;
  climateNote: string;
  festivalNote: string;
  attractionNote: string;
}

/**
 * Evaluates historical Indian climate & tourism seasonality by destination category and region.
 * Explicitly avoids fabricating future weather forecasts or guaranteed booking prices.
 */
function getHistoricalMonthProfile(destination: Destination, monthIdx: number): MonthSeasonProfile {
  const isHimalayan =
    destination.utId === 'ut-la' ||
    destination.stateId === 'state-hp' ||
    destination.stateId === 'state-uk' ||
    destination.stateId === 'state-sk' ||
    destination.stateId === 'state-ar' ||
    destination.utId === 'ut-jk';
  const isCoastalOrIsland =
    destination.category === 'Coastal & Beaches' ||
    destination.category === 'Islands & Marine' ||
    destination.category === 'Lakes & Backwaters';
  const isDesertOrPlains =
    destination.category === 'Desert & Landscapes' ||
    destination.category === 'Heritage & Culture' ||
    destination.category === 'Urban & Architecture';
  const isWildlife = destination.category === 'Wildlife & National Park';

  // Regional festival calendar awareness (factual general Indian windows)
  const festivalByMonth: Record<number, string> = {
    0: 'Makar Sankranti / Pongal / Republic Day long-weekend travel demand',
    1: 'Pleasant winter craft fairs & cultural festivals across North/West India',
    2: 'Holi festival window (mid-March) — lively heritage towns; some local shops close half-day',
    3: 'Spring harvest festivals (Baisakhi / Vishu / Bohag Bihu)',
    4: 'School summer vacation surge in hill stations; hot daytime afternoons in plains',
    5: 'Early southwest monsoon onset along Konkan, Kerala, and Northeast hills',
    6: 'Peak southwest monsoon — lush landscapes, possible hill-road landslide delays',
    7: 'Independence Day long weekend & Onam / Raksha Bandhan regional demand',
    8: 'Retreating monsoon — clearing skies and quieter heritage circuits',
    9: 'Navratri / Dussehra / Durga Puja peak festive travel surge across India',
    10: 'Diwali / Dev Deepawali / Pushkar seasonal peak — advance booking advised',
    11: 'Christmas & New Year peak travel window — highest seasonal accommodation pressure',
  };

  if (isHimalayan) {
    if (monthIdx === 3 || monthIdx === 4 || monthIdx === 5 || monthIdx === 9) {
      return {
        seasonType: 'Peak Season',
        crowdLevel: 'High',
        priceMultiplier: monthIdx === 4 || monthIdx === 5 ? 1.18 : 1.12,
        climateNote: 'Historically crisp daytime mountain air and open high-altitude passes.',
        festivalNote: festivalByMonth[monthIdx],
        attractionNote: 'Most scenic viewpoints, valley roads, and treks operate on full schedules.',
      };
    }
    if (monthIdx === 6 || monthIdx === 7) {
      return {
        seasonType: 'Off-Season / Monsoon',
        crowdLevel: 'Low',
        priceMultiplier: 0.86,
        climateNote: 'Historical monsoon period in lower Himalayas — heavy rainfall and mist.',
        festivalNote: festivalByMonth[monthIdx],
        attractionNote: 'Monitor state highway advisories; steep trails may be slippery or restricted.',
      };
    }
    return {
      seasonType: 'Shoulder Season',
      crowdLevel: monthIdx === 11 ? 'High' : 'Moderate',
      priceMultiplier: monthIdx === 11 ? 1.16 : 0.94,
      climateNote:
        monthIdx === 11 || monthIdx <= 1
          ? 'Historically cold winter nights with snowfall possibility at higher elevations.'
          : 'Historically mild shoulder climate with clear morning ridge visibility.',
      festivalNote: festivalByMonth[monthIdx],
      attractionNote: 'Check snow-pass openings (e.g., Rohtang / high passes) before planning day trips.',
    };
  }

  if (isWildlife) {
    if (monthIdx >= 6 && monthIdx <= 8) {
      return {
        seasonType: 'Off-Season / Monsoon',
        crowdLevel: 'Low',
        priceMultiplier: 0.85,
        climateNote: 'Historically monsoon season — lush forest cover and humid trails.',
        festivalNote: festivalByMonth[monthIdx],
        attractionNote: 'Core tiger/national park safari zones typically remain closed Jul–Sep; buffer zones only.',
      };
    }
    if (monthIdx === 10 || monthIdx === 11 || monthIdx <= 2) {
      return {
        seasonType: 'Peak Season',
        crowdLevel: 'High',
        priceMultiplier: monthIdx === 11 ? 1.2 : 1.12,
        climateNote: 'Historically pleasant cool mornings ideal for early-morning forest safaris.',
        festivalNote: festivalByMonth[monthIdx],
        attractionNote: 'Core safari zones open; book state forest department permits weeks ahead.',
      };
    }
    return {
      seasonType: 'Shoulder Season',
      crowdLevel: 'Moderate',
      priceMultiplier: 0.96,
      climateNote: 'Historically warm dry pre-monsoon days with good waterhole wildlife visibility.',
      festivalNote: festivalByMonth[monthIdx],
      attractionNote: 'Morning safaris recommended before midday heat.',
    };
  }

  if (isCoastalOrIsland) {
    if (monthIdx === 10 || monthIdx === 11 || monthIdx <= 1) {
      return {
        seasonType: 'Peak Season',
        crowdLevel: 'High',
        priceMultiplier: monthIdx === 11 ? 1.25 : 1.14,
        climateNote: 'Historically dry, calm coastal seas and comfortable evening breeze.',
        festivalNote: festivalByMonth[monthIdx],
        attractionNote: 'Water sports, island ferries, and beach shacks typically operate at full capacity.',
      };
    }
    if (monthIdx >= 5 && monthIdx <= 8) {
      return {
        seasonType: 'Off-Season / Monsoon',
        crowdLevel: 'Low',
        priceMultiplier: 0.82,
        climateNote: 'Historically heavy coastal monsoon showers and rough sea swells.',
        festivalNote: festivalByMonth[monthIdx],
        attractionNote: 'Sea swimming and boat excursions are frequently restricted during monsoon alerts.',
      };
    }
    return {
      seasonType: 'Shoulder Season',
      crowdLevel: 'Moderate',
      priceMultiplier: 0.94,
      climateNote: 'Historically warm humid afternoons with quieter beaches and softer stay tariffs.',
      festivalNote: festivalByMonth[monthIdx],
      attractionNote: 'Plan outdoor excursions early morning and late afternoon.',
    };
  }

  // Default Plains / Heritage / Hills in Central & South India
  if (monthIdx === 9 || monthIdx === 10 || monthIdx === 11 || monthIdx <= 1) {
    return {
      seasonType: 'Peak Season',
      crowdLevel: monthIdx === 11 ? 'High' : 'Moderate',
      priceMultiplier: monthIdx === 11 ? 1.18 : 1.08,
      climateNote: 'Historically pleasant winter daytime temperatures suited for walking & monuments.',
      festivalNote: festivalByMonth[monthIdx],
      attractionNote: 'All monuments, museums, and outdoor trails operate normally; popular sites busy on weekends.',
    };
  }
  if (monthIdx >= 3 && monthIdx <= 5) {
    return {
      seasonType: isDesertOrPlains ? 'Off-Season / Monsoon' : 'Shoulder Season',
      crowdLevel: 'Low',
      priceMultiplier: 0.86,
      climateNote: 'Historically hot daytime afternoons across Indian plains — plan indoor midday breaks.',
      festivalNote: festivalByMonth[monthIdx],
      attractionNote: 'Early-morning monument visits (06:30–10:30) strongly advised; lighter queues.',
    };
  }
  return {
    seasonType: 'Shoulder Season',
    crowdLevel: 'Moderate',
    priceMultiplier: 0.92,
    climateNote: 'Historically monsoon-to-post-monsoon greenery with moderate tourist density.',
    festivalNote: festivalByMonth[monthIdx],
    attractionNote: 'Check local monument hours and carry rain protection during July–September.',
  };
}

function buildWindowRecommendation(params: {
  id: string;
  label: string;
  startDate: string;
  days: number;
  destination: Destination;
  baseTripCostAt1xINR: number;
  currentTripCostINR: number;
}): DateWindowRecommendation {
  const { id, label, startDate, days, destination, baseTripCostAt1xINR, currentTripCostINR } = params;
  const monthIdx = getMonthIndexFromIso(startDate);
  const profile = getHistoricalMonthProfile(destination, monthIdx);
  const endDate = addDaysToIsoDate(startDate, Math.max(1, days) - 1);

  // Use destination's curated seasonality climate summary when matched, else honest regional historical note
  const curatedSeasonMatch = destination.seasonality.find((s) => s.label === profile.seasonType);
  const climateSummary = curatedSeasonMatch?.historicalClimate ?? profile.climateNote;
  const crowdNote = curatedSeasonMatch?.crowdPattern ?? `${profile.crowdLevel} typical crowd density`;

  const estimatedTripTotalINR = Math.round((baseTripCostAt1xINR * profile.priceMultiplier) / 50) * 50;
  const savingsVsCurrentINR = currentTripCostINR - estimatedTripTotalINR;

  const pros: string[] = [];
  const cons: string[] = [];

  if (profile.seasonType === 'Peak Season') {
    pros.push(`Historically optimal climate in ${MONTH_NAMES[monthIdx]} for ${destination.name}`);
    pros.push('Full attraction, safari, and local activity availability');
    cons.push(`Higher estimated stay & transport pressure (~${Math.round((profile.priceMultiplier - 1) * 100)}% seasonal uplift)`);
    cons.push(crowdNote);
  } else if (profile.seasonType === 'Shoulder Season') {
    pros.push('Balanced value: noticeably softer accommodation tariffs than peak holiday weeks');
    pros.push('Lighter crowds at heritage sites and viewpoints');
    cons.push('Transitional weather — verify short-range forecast 5–7 days prior');
  } else {
    pros.push('Lowest estimated accommodation & flight rates of the year');
    pros.push('Quiet local pace with minimal queues');
    cons.push(profile.attractionNote);
    cons.push('Off-season climate (monsoon rain or summer heat depending on region)');
  }

  return {
    id,
    label,
    startDate,
    endDate,
    seasonType: profile.seasonType,
    crowdLevel: profile.crowdLevel,
    priceMultiplier: profile.priceMultiplier,
    estimatedTripTotalINR,
    savingsVsCurrentINR,
    historicalClimateSummary: climateSummary,
    festivalOrEventNote: profile.festivalNote,
    attractionScheduleNote: profile.attractionNote,
    pros,
    cons,
    dataClassificationNote: curatedSeasonMatch
      ? `Historical seasonality (${curatedSeasonMatch.sourceName}) · Estimated price multiplier`
      : 'Historical Indian regional seasonality pattern · Estimated price multiplier',
  };
}

/**
 * Module D — Smart Date Advisor
 * Evaluates selected travel dates and produces 2–3 actionable alternative windows with
 * clear pros/cons and transparent historical-vs-live disclaimers.
 */
export function analyzeTravelDates(params: {
  destination: Destination;
  startDate: string;
  days: number;
  baseTripCostAt1xINR: number;
}): DateAdvisorResult {
  const { destination, startDate, days, baseTripCostAt1xINR } = params;
  const safeStart = startDate || '2026-12-12';
  const currentMonthIdx = getMonthIndexFromIso(safeStart);
  const currentProfile = getHistoricalMonthProfile(destination, currentMonthIdx);
  const currentTripCostINR =
    Math.round((baseTripCostAt1xINR * currentProfile.priceMultiplier) / 50) * 50;

  const selectedEvaluation = buildWindowRecommendation({
    id: 'window-selected',
    label: 'Your Selected Window',
    startDate: safeStart,
    days,
    destination,
    baseTripCostAt1xINR,
    currentTripCostINR,
  });

  // Construct 3 sensible alternative windows:
  // 1) +21 days (mid-month / post-peak shift)
  // 2) Shoulder Value Window (Feb or Sep/Oct depending on region)
  // 3) Off-Peak Budget Saver Window
  const yearNum = Number(safeStart.slice(0, 4)) || 2026;
  const isHimalayan =
    destination.utId === 'ut-la' ||
    destination.stateId === 'state-hp' ||
    destination.stateId === 'state-uk' ||
    destination.stateId === 'state-sk';

  const shift21Start = addDaysToIsoDate(safeStart, 21);
  const shoulderStart = isHimalayan
    ? `${yearNum + (currentMonthIdx >= 9 ? 1 : 0)}-03-14`
    : `${yearNum + (currentMonthIdx >= 1 ? 1 : 0)}-02-12`;
  const valueStart = isHimalayan
    ? `${yearNum + (currentMonthIdx >= 10 ? 1 : 0)}-10-22`
    : `${yearNum + (currentMonthIdx >= 8 ? 1 : 0)}-09-18`;

  const candidateSpecs = [
    {
      id: 'alt-shift-3w',
      label: '3 Weeks Later (Crowd & Tariff Shift)',
      startDate: shift21Start,
    },
    {
      id: 'alt-shoulder-balance',
      label: 'Shoulder Season Balance Window',
      startDate: shoulderStart,
    },
    {
      id: 'alt-value-window',
      label: 'Value-Focused Quieter Window',
      startDate: valueStart,
    },
  ];

  // Deduplicate if any candidate lands in the exact same month/day
  const seenDates = new Set<string>([safeStart]);
  const alternatives: DateWindowRecommendation[] = [];

  for (const spec of candidateSpecs) {
    if (seenDates.has(spec.startDate)) continue;
    seenDates.add(spec.startDate);
    alternatives.push(
      buildWindowRecommendation({
        id: spec.id,
        label: spec.label,
        startDate: spec.startDate,
        days,
        destination,
        baseTripCostAt1xINR,
        currentTripCostINR,
      })
    );
  }

  return {
    destinationName: destination.name,
    selectedStartDate: safeStart,
    selectedEndDate: selectedEvaluation.endDate,
    selectedEvaluation,
    alternatives,
    liveWeatherDisclaimer:
      'Climate notes reflect historical seasonal averages only — live meteorological forecasts are unavailable beyond short-range (5–7 day) IMD windows.',
    priceDisclaimer:
      'Seasonal cost multipliers are historical tourism estimates, not guaranteed live hotel or airline prices.',
  };
}

export function getSeasonalMultiplierForDate(destination: Destination, startDate: string): number {
  const monthIdx = getMonthIndexFromIso(startDate);
  return getHistoricalMonthProfile(destination, monthIdx).priceMultiplier;
}

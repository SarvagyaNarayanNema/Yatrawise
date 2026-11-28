import { ORIGIN_CITIES } from '../data/indiaRegionsAndStates';
import { Destination, OriginCity, SeasonalityWindow } from '../types/travel';
import { getAllDestinations, getDestinationById, searchCatalogue } from './catalogueService';

export const DestinationService = {
  getAll(): Destination[] {
    return getAllDestinations();
  },

  getById(id: string): Destination | undefined {
    return getDestinationById(id);
  },

  search(query: string): Destination[] {
    return searchCatalogue({ query, pageSize: 200 }).items;
  },

  getOriginCities(): OriginCity[] {
    return ORIGIN_CITIES;
  },
};

export const SeasonalityService = {
  getHistoricalPatterns(destination: Destination): SeasonalityWindow[] {
    return destination.seasonality;
  },

  getMonthHistoricalCategory(
    monthIndex0To11: number,
    destinationId: string
  ): {
    seasonType: 'Peak Season' | 'Shoulder Season' | 'Off-Season / Monsoon';
    disclaimer: string;
  } {
    const disclaimer =
      'Based on historical seasonal averages only — not a live weather, crowd, or closure alert.';
    if (
      destinationId.startsWith('sk-') ||
      destinationId.startsWith('hp-') ||
      destinationId.startsWith('la-') ||
      destinationId.startsWith('ar-')
    ) {
      if ([3, 4, 5, 9, 10].includes(monthIndex0To11)) {
        return { seasonType: 'Peak Season', disclaimer };
      }
      if ([6, 7, 8].includes(monthIndex0To11)) {
        return { seasonType: 'Off-Season / Monsoon', disclaimer };
      }
      return { seasonType: 'Shoulder Season', disclaimer };
    }
    if ([10, 11, 0, 1].includes(monthIndex0To11)) {
      return { seasonType: 'Peak Season', disclaimer };
    }
    if ([2, 8, 9].includes(monthIndex0To11)) {
      return { seasonType: 'Shoulder Season', disclaimer };
    }
    return { seasonType: 'Off-Season / Monsoon', disclaimer };
  },
};

export const WeatherService = {
  getConditionNotice(destination: Destination): {
    historicalSummary: string;
    liveWeatherStatus: string;
    liveCrowdStatus: string;
    liveClosureStatus: string;
  } {
    return {
      historicalSummary:
        destination.historicalClimateSummary ||
        'Detailed historical climate summary is not yet enriched for this Level 1 catalogued destination.',
      liveWeatherStatus:
        'Information unavailable: Live meteorological feed is not connected in this session. Verify IMD (mausam.imd.gov.in) 48 hours before departure.',
      liveCrowdStatus:
        'Information unavailable: Live footfall telemetry is not connected; crowd remarks reflect historical seasonal trends only.',
      liveClosureStatus:
        'Information unavailable: No live monument closure feed connected; confirm official state tourism advisories on the morning of your visit.',
    };
  },
};

import { Coordinates, EmergencyFacility } from '../types/travel';
import { calculateHaversineKm } from './budgetEngine';

export interface OfficialHelpline {
  id: string;
  label: string;
  number: string;
  scope: string;
  description: string;
}

export const INDIA_OFFICIAL_HELPLINES: OfficialHelpline[] = [
  {
    id: 'erSS-112',
    label: 'National Emergency Response (ERSS)',
    number: '112',
    scope: 'Pan-India · Police, Fire, Medical',
    description: 'Single official Indian national emergency number (works from any mobile network).',
  },
  {
    id: 'ambulance-108',
    label: 'Emergency Medical Ambulance',
    number: '108',
    scope: 'Pan-India State EMS',
    description: '24/7 toll-free emergency medical and trauma ambulance response.',
  },
  {
    id: 'police-100',
    label: 'Police Control Room',
    number: '100',
    scope: 'Pan-India Police',
    description: 'Direct police control room dispatch (also integrated with 112).',
  },
  {
    id: 'tourist-1363',
    label: 'Ministry of Tourism Helpline',
    number: '1363',
    scope: '24/7 Multilingual Tourist Support',
    description: 'Official Ministry of Tourism India 24/7 traveller assistance helpline (or 1800-11-1363).',
  },
  {
    id: 'women-181',
    label: 'Women Helpline',
    number: '181',
    scope: 'Pan-India 24/7',
    description: 'Immediate support and response helpline for women travellers in distress.',
  },
];

interface LivePlaceResponseItem {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  regularOpeningHours?: { openNow?: boolean };
  googleMapsUri?: string;
}

export async function fetchNearbyEmergencyFacilities(params: {
  coordinates: Coordinates;
  facilityType: 'Hospital' | 'Police Station' | 'Pharmacy';
}): Promise<{
  liveAvailable: boolean;
  quotaExceeded?: boolean;
  facilities: EmergencyFacility[];
  notice: string;
  checkedAt: string;
}> {
  const { coordinates, facilityType } = params;
  const googleTypeMap: Record<'Hospital' | 'Police Station' | 'Pharmacy', string[]> = {
    Hospital: ['hospital'],
    'Police Station': ['police'],
    Pharmacy: ['pharmacy'],
  };

  const checkedAt = new Date().toISOString();

  try {
    const res = await fetch('/api/places/nearby', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: coordinates.lat,
        lng: coordinates.lng,
        includedTypes: googleTypeMap[facilityType],
        radiusMeters: 8000,
        maxResultCount: 6,
      }),
    });

    if (res.status === 429) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      return {
        liveAvailable: false,
        quotaExceeded: true,
        facilities: [],
        notice: 'Google Places quota reached. Use official emergency number 112 or Google Maps direct search below.',
        checkedAt,
      };
    }

    const data = (await res.json()) as {
      liveAvailable?: boolean;
      reason?: string;
      places?: LivePlaceResponseItem[];
    };

    if (!data.liveAvailable || !Array.isArray(data.places)) {
      return {
        liveAvailable: false,
        facilities: [],
        notice:
          'Live nearby facility lookup is unavailable right now. Yatra Wise never invents hospital or police phone numbers — use official number 112 or open Google Maps search directly.',
        checkedAt,
      };
    }

    const facilities: EmergencyFacility[] = data.places
      .filter((p) => p.displayName?.text && p.location?.latitude && p.location?.longitude)
      .map((p, idx) => {
        const coords = {
          lat: p.location!.latitude!,
          lng: p.location!.longitude!,
        };
        return {
          id: p.id || `live-${facilityType}-${idx}`,
          name: p.displayName!.text!,
          type: facilityType,
          address: p.formattedAddress || 'Address available in Google Maps',
          phone: p.nationalPhoneNumber || p.internationalPhoneNumber,
          coordinates: coords,
          distanceKm: calculateHaversineKm(coordinates, coords),
          openNow: p.regularOpeningHours?.openNow,
          googleMapsUri:
            p.googleMapsUri ||
            `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.displayName!.text!)}`,
          source: 'Google Places API (Live)' as const,
          classification: 'provider_sourced' as const,
          lastUpdated: checkedAt,
        };
      })
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

    return {
      liveAvailable: true,
      facilities,
      notice:
        facilities.length > 0
          ? `Showing ${facilities.length} live ${facilityType.toLowerCase()} results via Google Places API.`
          : `No ${facilityType.toLowerCase()} records returned within 8 km; try Google Maps directly or call 112.`,
      checkedAt,
    };
  } catch {
    return {
      liveAvailable: false,
      facilities: [],
      notice:
        'Unable to reach nearby lookup service. Yatra Wise never fabricates emergency facilities — dial 112 for immediate dispatch.',
      checkedAt,
    };
  }
}

export function buildExternalMapsSearchUrl(query: string, coordinates: Coordinates): string {
  return `https://www.google.com/maps/search/${encodeURIComponent(query)}/@${coordinates.lat},${coordinates.lng},14z`;
}

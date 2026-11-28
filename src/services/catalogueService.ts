import {
  INDIA_CATALOGUE_108,
  PILOT_DEEP_DESTINATION_IDS,
  computeDestinationCompleteness,
} from '../data/indiaCatalogue108';
import { INDIA_STATES, INDIA_UNION_TERRITORIES } from '../data/indiaRegionsAndStates';
import {
  DataLevel,
  Destination,
  DestinationCategory,
  DestinationImportRecord,
  ImportValidationResult,
  IndiaRegion,
  IndianStateRecord,
  IndianUnionTerritoryRecord,
} from '../types/travel';

const CUSTOM_STORAGE_KEY = 'yatra_wise_custom_destinations_v1';

const VALID_CATEGORIES: DestinationCategory[] = [
  'Heritage & Culture',
  'Hill Station & Mountains',
  'Coastal & Beaches',
  'Wildlife & National Park',
  'Spiritual & Pilgrimage',
  'Lakes & Backwaters',
  'Desert & Landscapes',
  'Urban & Architecture',
  'Islands & Marine',
  'Waterfalls & Valleys',
];

const STATE_MAP = new Map<string, IndianStateRecord>(INDIA_STATES.map((s) => [s.stateId, s]));
const UT_MAP = new Map<string, IndianUnionTerritoryRecord>(
  INDIA_UNION_TERRITORIES.map((u) => [u.utId, u])
);

let runtimeAddedDestinations: Destination[] = loadPersistedCustomDestinations();

function loadPersistedCustomDestinations(): Destination[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(CUSTOM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Destination[]) : [];
  } catch {
    return [];
  }
}

function persistCustomDestinations(items: Destination[]): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

export function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[–—\-'’.,()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getAllDestinations(): Destination[] {
  return [...INDIA_CATALOGUE_108, ...runtimeAddedDestinations];
}

export function getPilotDeepDestinations(): Destination[] {
  const map = new Map(getAllDestinations().map((d) => [d.id, d]));
  return PILOT_DEEP_DESTINATION_IDS.map((id) => map.get(id)).filter(
    (d): d is Destination => Boolean(d)
  );
}

export function getDestinationById(id: string): Destination | undefined {
  return getAllDestinations().find((d) => d.id === id || d.slug === id);
}

export function getAllStates(): IndianStateRecord[] {
  return INDIA_STATES;
}

export function getAllUnionTerritories(): IndianUnionTerritoryRecord[] {
  return INDIA_UNION_TERRITORIES;
}

export function getDestinationsForStateOrUt(stateOrUtId: string): Destination[] {
  return getAllDestinations().filter(
    (d) => d.stateId === stateOrUtId || d.utId === stateOrUtId
  );
}

export interface CatalogueSearchParams {
  query?: string;
  region?: IndiaRegion | 'All';
  stateOrUtId?: string;
  category?: DestinationCategory | 'All';
  dataLevel?: DataLevel | 'All';
  maxDailyBudgetINR?: number;
  sortBy?: 'relevance' | 'name' | 'completeness' | 'budget_low';
  page?: number;
  pageSize?: number;
}

export interface CatalogueSearchResult {
  items: Destination[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

function scoreMatch(dest: Destination, normalizedQuery: string): number {
  if (!normalizedQuery) return 1;

  const normName = normalizeSearchText(dest.name);
  const normState = normalizeSearchText(dest.state);
  const normRegion = normalizeSearchText(dest.region);
  const normCategory = normalizeSearchText(dest.category);
  const normDesc = normalizeSearchText(dest.shortDescription);
  const normAliases = dest.searchAliases.map(normalizeSearchText);

  if (normName === normalizedQuery) return 120;
  if (normAliases.some((a) => a === normalizedQuery)) return 110;
  if (normName.startsWith(normalizedQuery)) return 95;
  if (normAliases.some((a) => a.startsWith(normalizedQuery))) return 85;
  if (normName.includes(normalizedQuery)) return 75;
  if (normAliases.some((a) => a.includes(normalizedQuery))) return 70;
  if (normState === normalizedQuery || normState.includes(normalizedQuery)) return 55;
  if (normRegion.includes(normalizedQuery) || normCategory.includes(normalizedQuery)) return 40;
  if (normDesc.includes(normalizedQuery)) return 25;

  // Multi-token partial match
  const tokens = normalizedQuery.split(' ').filter((t) => t.length >= 2);
  if (tokens.length > 1) {
    const haystack = `${normName} ${normState} ${normRegion} ${normCategory} ${normAliases.join(' ')} ${normDesc}`;
    const allPresent = tokens.every((tok) => haystack.includes(tok));
    if (allPresent) return 50;
  }

  return 0;
}

export function searchCatalogue(params: CatalogueSearchParams = {}): CatalogueSearchResult {
  const {
    query = '',
    region = 'All',
    stateOrUtId,
    category = 'All',
    dataLevel = 'All',
    maxDailyBudgetINR,
    sortBy = 'relevance',
    page = 1,
    pageSize = 24,
  } = params;

  const normalizedQuery = normalizeSearchText(query);
  const all = getAllDestinations();

  const scored: { dest: Destination; score: number }[] = [];

  for (const dest of all) {
    if (region !== 'All') {
      if (region === 'Union Territories') {
        if (!dest.isUnionTerritory) continue;
      } else {
        if (dest.isUnionTerritory || dest.region !== region) continue;
      }
    }

    if (stateOrUtId && stateOrUtId !== 'All') {
      if (dest.stateId !== stateOrUtId && dest.utId !== stateOrUtId) continue;
    }

    if (category !== 'All' && dest.category !== category) continue;

    if (dataLevel !== 'All' && dest.dataLevel !== dataLevel) continue;

    if (
      typeof maxDailyBudgetINR === 'number' &&
      maxDailyBudgetINR > 0 &&
      dest.estimatedDailySpendRangeINR[0] > maxDailyBudgetINR
    ) {
      continue;
    }

    const relevance = scoreMatch(dest, normalizedQuery);
    if (normalizedQuery && relevance === 0) continue;

    scored.push({ dest, score: relevance });
  }

  scored.sort((a, b) => {
    if (sortBy === 'name') {
      return a.dest.name.localeCompare(b.dest.name);
    }
    if (sortBy === 'completeness') {
      if (b.dest.completeness.percentage !== a.dest.completeness.percentage) {
        return b.dest.completeness.percentage - a.dest.completeness.percentage;
      }
      return a.dest.name.localeCompare(b.dest.name);
    }
    if (sortBy === 'budget_low') {
      if (a.dest.estimatedDailySpendRangeINR[0] !== b.dest.estimatedDailySpendRangeINR[0]) {
        return a.dest.estimatedDailySpendRangeINR[0] - b.dest.estimatedDailySpendRangeINR[0];
      }
      return a.dest.name.localeCompare(b.dest.name);
    }
    // Default relevance: query score first, then data level / completeness, then alpha
    if (b.score !== a.score) return b.score - a.score;
    if (b.dest.dataLevel !== a.dest.dataLevel) return b.dest.dataLevel - a.dest.dataLevel;
    return a.dest.name.localeCompare(b.dest.name);
  });

  const totalCount = scored.length;
  const safePageSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * safePageSize;
  const items = scored.slice(start, start + safePageSize).map((s) => s.dest);

  return {
    items,
    totalCount,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
  };
}

export function validateDestinationImport(
  records: DestinationImportRecord[],
  existingIdsOverride?: Set<string>
): ImportValidationResult {
  const existingIds = existingIdsOverride ?? new Set(getAllDestinations().map((d) => d.id));
  const batchIds = new Set<string>();
  const errors: string[] = [];
  const warnings: string[] = [];
  const acceptedRecords: DestinationImportRecord[] = [];

  if (!Array.isArray(records) || records.length === 0) {
    return {
      valid: false,
      errors: ['Import payload must contain at least one destination record.'],
      warnings: [],
      acceptedRecords: [],
    };
  }

  records.forEach((rec, index) => {
    const rowLabel = `Row ${index + 1}`;
    const rowErrors: string[] = [];

    const id = (rec.destination_id || '').trim().toLowerCase();
    if (!id || !/^[a-z0-9-]+$/.test(id)) {
      rowErrors.push(`${rowLabel}: destination_id must be non-empty lowercase alphanumeric/hyphen (e.g. "mp-orchha").`);
    } else if (existingIds.has(id) || batchIds.has(id)) {
      rowErrors.push(`${rowLabel}: Duplicate destination_id "${id}".`);
    }

    if (!rec.destination_name || rec.destination_name.trim().length < 2) {
      rowErrors.push(`${rowLabel}: Missing or too short destination_name.`);
    }

    const parentId = (rec.state_or_ut_id || '').trim();
    if (!STATE_MAP.has(parentId) && !UT_MAP.has(parentId)) {
      rowErrors.push(
        `${rowLabel}: Invalid state_or_ut_id "${parentId}". Must match one of the 28 state IDs (state-*) or 8 UT IDs (ut-*).`
      );
    }

    if (!VALID_CATEGORIES.includes(rec.destination_category)) {
      rowErrors.push(
        `${rowLabel}: Invalid destination_category "${String(rec.destination_category)}".`
      );
    }

    if (!rec.short_description || rec.short_description.trim().length < 12) {
      rowErrors.push(`${rowLabel}: short_description must be at least 12 characters.`);
    }

    const lat = Number(rec.latitude);
    const lng = Number(rec.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 6 || lat > 38 || lng < 67 || lng > 98) {
      rowErrors.push(
        `${rowLabel}: Coordinates (${rec.latitude}, ${rec.longitude}) fall outside valid Indian geography bounds (lat 6–38, lng 67–98).`
      );
    }

    if (!rec.source_name || rec.source_name.trim().length < 3) {
      rowErrors.push(`${rowLabel}: source_name is required for truthfulness provenance.`);
    }

    if (rec.source_url && rec.source_url.trim().length > 0) {
      const url = rec.source_url.trim();
      if (!url.startsWith('https://') && !url.startsWith('http://')) {
        rowErrors.push(`${rowLabel}: source_url must begin with https:// or http://.`);
      }
    } else {
      warnings.push(`${rowLabel} (${rec.destination_name || id}): No source_url supplied; marked provisional.`);
    }

    if (rowErrors.length > 0) {
      errors.push(...rowErrors);
    } else {
      batchIds.add(id);
      acceptedRecords.push({
        ...rec,
        destination_id: id,
        destination_name: rec.destination_name.trim(),
        state_or_ut_id: parentId,
        short_description: rec.short_description.trim(),
        latitude: lat,
        longitude: lng,
        source_name: rec.source_name.trim(),
        source_url: rec.source_url?.trim() || undefined,
        search_aliases: (rec.search_aliases || []).map((a) => a.trim()).filter(Boolean),
      });
    }
  });

  return {
    valid: errors.length === 0 && acceptedRecords.length > 0,
    errors,
    warnings,
    acceptedRecords,
  };
}

function buildRuntimeDestination(rec: DestinationImportRecord): Destination {
  const stateRec = STATE_MAP.get(rec.state_or_ut_id);
  const utRec = UT_MAP.get(rec.state_or_ut_id);
  const isUnionTerritory = Boolean(utRec);
  const stateName = stateRec ? stateRec.stateName : utRec!.utName;
  const region = stateRec ? stateRec.region : utRec!.geographicRegion;
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);

  const baseObj = {
    id: rec.destination_id,
    slug: rec.destination_id,
    name: rec.destination_name,
    state: stateName,
    stateId: stateRec?.stateId,
    utId: utRec?.utId,
    isUnionTerritory,
    region,
    country: 'India' as const,
    regionLabel: isUnionTerritory
      ? `${region} · Union Territory`
      : `${region} · ${stateName}`,
    category: rec.destination_category,
    searchAliases: Array.from(new Set([...(rec.search_aliases || []), stateName, region])),
    tagline: rec.short_description,
    shortDescription: rec.short_description,
    coordinates: { lat: rec.latitude, lng: rec.longitude },
    dataLevel: 1 as const,
    verificationStatus: 'catalogued_only' as const,
    primarySource: {
      sourceId: `src-${rec.destination_id}`,
      sourceName: rec.source_name,
      sourceType: 'editorial_summary' as const,
      sourceUrl: rec.source_url,
      retrievedAt: nowIso,
      lastUpdated: today,
      verificationStatus: 'provisional' as const,
    },
    localTransportDailyINR: 450,
    estimatedDailySpendRangeINR: [1800, 5200] as [number, number],
    localEtiquette: [],
    seasonality: [],
    places: [],
    foodSpots: [],
    stays: [],
    realityReports: [],
    videos: [],
    emergencyNote:
      'India National Emergency Helpline: 112 (Police, Fire & Ambulance). Use Emergency Centre live lookup for nearby facilities.',
    createdAt: nowIso,
    updatedAt: today,
    dataFreshness: `Added ${today}`,
  };

  return {
    ...baseObj,
    completeness: computeDestinationCompleteness(baseObj),
  };
}

export function addDestinationRecord(record: DestinationImportRecord): {
  ok: boolean;
  destination?: Destination;
  validation: ImportValidationResult;
} {
  const validation = validateDestinationImport([record]);
  if (!validation.valid || validation.acceptedRecords.length === 0) {
    return { ok: false, validation };
  }
  const dest = buildRuntimeDestination(validation.acceptedRecords[0]);
  runtimeAddedDestinations = [...runtimeAddedDestinations, dest];
  persistCustomDestinations(runtimeAddedDestinations);
  return { ok: true, destination: dest, validation };
}

export function importDestinationRecords(records: DestinationImportRecord[]): {
  added: Destination[];
  validation: ImportValidationResult;
} {
  const validation = validateDestinationImport(records);
  if (!validation.valid) {
    return { added: [], validation };
  }
  const built = validation.acceptedRecords.map(buildRuntimeDestination);
  runtimeAddedDestinations = [...runtimeAddedDestinations, ...built];
  persistCustomDestinations(runtimeAddedDestinations);
  return { added: built, validation };
}

export function parseCsvToImportRecords(csvText: string): DestinationImportRecord[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const records: DestinationImportRecord[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = cols[idx] ?? '';
    });
    records.push({
      destination_id: row['destination_id'] || '',
      destination_name: row['destination_name'] || '',
      state_or_ut_id: row['state_or_ut_id'] || '',
      destination_category: (row['destination_category'] || 'Heritage & Culture') as DestinationCategory,
      short_description: row['short_description'] || '',
      latitude: Number(row['latitude']),
      longitude: Number(row['longitude']),
      search_aliases: row['search_aliases']
        ? row['search_aliases'].split('|').map((s) => s.trim()).filter(Boolean)
        : [],
      source_name: row['source_name'] || '',
      source_url: row['source_url'] || undefined,
    });
  }

  return records;
}

export function getCustomAddedDestinations(): Destination[] {
  return [...runtimeAddedDestinations];
}

export function resetCustomDestinations(): void {
  runtimeAddedDestinations = [];
  persistCustomDestinations([]);
}

export const CATALOGUE_CATEGORIES: DestinationCategory[] = VALID_CATEGORIES;
export const CATALOGUE_REGIONS: IndiaRegion[] = [
  'North India',
  'South India',
  'East India',
  'West India',
  'Central India',
  'Northeast India',
  'Union Territories',
];

import assert from 'node:assert/strict';
import test from 'node:test';
import { INDIA_CATALOGUE_108, PILOT_DEEP_DESTINATION_IDS } from '../data/indiaCatalogue108';
import { INDIA_STATES, INDIA_UNION_TERRITORIES } from '../data/indiaRegionsAndStates';
import {
  calculateTripBudget,
  discoverDestinationsForBudget,
  getStyleBudgetExamples,
} from './budgetEngine';
import {
  addDestinationRecord,
  getAllDestinations,
  getDestinationById,
  getDestinationsForStateOrUt,
  parseCsvToImportRecords,
  resetCustomDestinations,
  searchCatalogue,
  validateDestinationImport,
} from './catalogueService';
import {
  applyPlanBSwap,
  generateIntelligentItinerary,
  getPlanBAlternatives,
} from './itineraryEngine';

test('TEST 1 & 2: Exact 28 Indian states and 8 Union Territories exist', () => {
  assert.equal(INDIA_STATES.length, 28, 'Must contain exactly 28 Indian states');
  assert.equal(INDIA_UNION_TERRITORIES.length, 8, 'Must contain exactly 8 Indian Union Territories');

  const uniqueStateIds = new Set(INDIA_STATES.map((s) => s.stateId));
  const uniqueUtIds = new Set(INDIA_UNION_TERRITORIES.map((u) => u.utId));
  assert.equal(uniqueStateIds.size, 28);
  assert.equal(uniqueUtIds.size, 8);
});

test('TEST 3, 4, 5, 6: Exactly 3 destinations per state (84), 3 per UT (24), 108 total', () => {
  resetCustomDestinations();
  assert.equal(INDIA_CATALOGUE_108.length, 108, 'Total domestic catalogue must equal 108');

  const stateDests = INDIA_CATALOGUE_108.filter((d) => !d.isUnionTerritory);
  const utDests = INDIA_CATALOGUE_108.filter((d) => d.isUnionTerritory);
  assert.equal(stateDests.length, 84, 'Must have 84 state destinations');
  assert.equal(utDests.length, 24, 'Must have 24 Union Territory destinations');

  for (const st of INDIA_STATES) {
    const list = getDestinationsForStateOrUt(st.stateId);
    assert.equal(list.length, 3, `State ${st.stateName} must have exactly 3 destinations`);
  }
  for (const ut of INDIA_UNION_TERRITORIES) {
    const list = getDestinationsForStateOrUt(ut.utId);
    assert.equal(list.length, 3, `UT ${ut.utName} must have exactly 3 destinations`);
  }
});

test('TEST 7: All 108 destinations searchable by name and normalized aliases (Port Blair, Goa, Pondicherry, Sohra)', () => {
  resetCustomDestinations();
  for (const dest of INDIA_CATALOGUE_108) {
    const res = searchCatalogue({ query: dest.name, pageSize: 120 });
    assert.ok(
      res.items.some((item) => item.id === dest.id),
      `Destination "${dest.name}" (${dest.id}) must be discoverable via search`
    );
  }

  // Former-name & alias normalization checks
  const portBlair = searchCatalogue({ query: 'Port Blair' });
  assert.equal(portBlair.items[0]?.id, 'an-sri-vijaya-puram');

  const havelock = searchCatalogue({ query: 'Havelock Island' });
  assert.equal(havelock.items[0]?.id, 'an-swaraj-dweep');

  const goa = searchCatalogue({ query: 'Goa' });
  assert.ok(goa.items.some((d) => d.id === 'ga-panaji'));

  const pondy = searchCatalogue({ query: 'Pondicherry' });
  assert.ok(pondy.items.some((d) => d.utId === 'ut-py'));

  const sohra = searchCatalogue({ query: 'Sohra' });
  assert.equal(sohra.items[0]?.id, 'ml-cherrapunji');
});

test('TEST 8 & 9: State, Union Territory, and Regional filters return accurate counts', () => {
  resetCustomDestinations();
  const north = searchCatalogue({ region: 'North India', pageSize: 120 });
  const south = searchCatalogue({ region: 'South India', pageSize: 120 });
  const east = searchCatalogue({ region: 'East India', pageSize: 120 });
  const west = searchCatalogue({ region: 'West India', pageSize: 120 });
  const central = searchCatalogue({ region: 'Central India', pageSize: 120 });
  const northeast = searchCatalogue({ region: 'Northeast India', pageSize: 120 });
  const uts = searchCatalogue({ region: 'Union Territories', pageSize: 120 });

  assert.equal(north.totalCount, 18); // 6 states x 3
  assert.equal(south.totalCount, 15); // 5 states x 3
  assert.equal(east.totalCount, 12); // 4 states x 3
  assert.equal(west.totalCount, 9); // 3 states x 3
  assert.equal(central.totalCount, 6); // 2 states x 3
  assert.equal(northeast.totalCount, 24); // 8 states x 3
  assert.equal(uts.totalCount, 24); // 8 UTs x 3
  assert.equal(
    north.totalCount +
      south.totalCount +
      east.totalCount +
      west.totalCount +
      central.totalCount +
      northeast.totalCount +
      uts.totalCount,
    108
  );

  const mp = searchCatalogue({ stateOrUtId: 'state-mp', pageSize: 20 });
  assert.equal(mp.totalCount, 3);
});

test('TEST 10, 11 & 14: 6 Pilot Level 3 destinations are DEEP RESEARCH; Level 1 records are accurately CATALOGUED with zero fabricated data', () => {
  for (const id of PILOT_DEEP_DESTINATION_IDS) {
    const dest = getDestinationById(id);
    assert.ok(dest, `Pilot destination ${id} must exist`);
    assert.equal(dest.dataLevel, 3);
    assert.equal(dest.completeness.status, 'DEEP RESEARCH');
    assert.ok(dest.completeness.percentage >= 85);
    assert.ok(dest.places.length >= 6);
    assert.ok(dest.foodSpots.length >= 2);
    assert.ok(dest.stays.length >= 4);
    assert.ok(dest.realityReports.length >= 1);
    assert.ok(dest.videos.length >= 1);
  }

  const level1List = INDIA_CATALOGUE_108.filter((d) => d.dataLevel === 1);
  assert.equal(level1List.length, 98);
  for (const dest of level1List) {
    assert.equal(dest.completeness.status, 'CATALOGUED');
    assert.ok(dest.completeness.percentage < 50, `${dest.name} completeness must be < 50%`);
    assert.equal(dest.places.length, 0, `${dest.name} must not invent fake places`);
    assert.equal(dest.foodSpots.length, 0, `${dest.name} must not invent fake restaurants`);
    assert.equal(dest.stays.length, 0, `${dest.name} must not invent fake hotels`);
    assert.equal(dest.videos.length, 0, `${dest.name} must not invent fake videos`);
  }
});

test('TEST 12 & Budget Lock: Deterministic Budget Engine enforces Budget Lock and generates 5 travel style examples', () => {
  const jaipur = getDestinationById('rj-jaipur')!;
  const tightResult = calculateTripBudget({
    originCity: 'Mumbai',
    destination: jaipur,
    days: 4,
    travellers: 2,
    budgetTotalINR: 12000,
    transportMode: 'flight',
    travelStyle: 'luxury',
  });

  assert.equal(tightResult.budgetTotalINR, 12000, 'Budget Lock must never silently raise budget');
  assert.equal(tightResult.status, 'over_budget');
  assert.equal(tightResult.budgetLockTriggered, true);
  assert.equal(tightResult.estimateConfidence, 'defensible');
  assert.ok(tightResult.alternatives.length >= 2);

  const examples = getStyleBudgetExamples({ destination: jaipur, originCity: 'Delhi', days: 3, travellers: 2 });
  assert.equal(examples.length, 5);
  assert.ok(examples[0].estimatedTotalINR < examples[4].estimatedTotalINR);

  // Level 1 destination produces provisional confidence cleanly
  const tawang = getDestinationById('ar-tawang')!;
  const provBudget = calculateTripBudget({
    originCity: 'Guwahati',
    destination: tawang,
    days: 3,
    travellers: 2,
    budgetTotalINR: 35000,
    transportMode: 'car',
    travelStyle: 'balanced',
  });
  assert.equal(provBudget.estimateConfidence, 'provisional');
  assert.equal(provBudget.selectedStay, null);

  const provItin = generateIntelligentItinerary({
    destination: tawang,
    days: 3,
    travellers: 2,
    interests: ['Nature'],
    travelStyle: 'balanced',
  });
  assert.equal(provItin.isProvisionalOutline, true);
  assert.equal(provItin.days.length, 3);
});

test('TEST 13: Mode B Budget-First Discovery ranks all 108 destinations with Defensible vs Provisional clarity', () => {
  resetCustomDestinations();
  const matches = discoverDestinationsForBudget({
    originCity: 'Bhopal',
    budgetTotalINR: 28000,
    days: 3,
    travellers: 2,
    travelStyle: 'balanced',
    interests: ['Heritage', 'Nature'],
  });

  assert.equal(matches.length, 108);
  assert.ok(matches[0].budgetResult.status !== 'over_budget');
  assert.ok(matches.some((m) => m.budgetResult.estimateConfidence === 'defensible'));
  assert.ok(matches.some((m) => m.budgetResult.estimateConfidence === 'provisional'));
});

test('Dynamic Plan B swaps attraction cleanly only after explicit applyPlanBSwap', () => {
  const bhopal = getDestinationById('mp-bhopal')!;
  const itin = generateIntelligentItinerary({
    destination: bhopal,
    days: 2,
    travellers: 2,
    interests: ['Heritage', 'Nature'],
    travelStyle: 'balanced',
  });

  const firstAttraction = itin.days[0].stops.find((s) => s.type === 'attraction')!;
  const alternatives = getPlanBAlternatives({
    destination: bhopal,
    itinerary: itin,
    replacePlaceId: firstAttraction.placeId,
    travellers: 2,
  });
  assert.ok(alternatives.length >= 1);

  const updated = applyPlanBSwap({
    itinerary: itin,
    replaceStopId: firstAttraction.id,
    replacementPlace: alternatives[0].place,
    travellers: 2,
  });
  assert.ok(updated.includedAttractionIds.includes(alternatives[0].place.id));
  assert.ok(!updated.includedAttractionIds.includes(firstAttraction.placeId));
});

test('TEST 17: Dynamically adding a new destination validates inputs and makes it immediately searchable & plannable', () => {
  resetCustomDestinations();

  // Reject invalid duplicate ID & out-of-bounds coordinates
  const badCheck = validateDestinationImport([
    {
      destination_id: 'mp-bhopal',
      destination_name: 'Duplicate Bhopal',
      state_or_ut_id: 'state-mp',
      destination_category: 'Heritage & Culture',
      short_description: 'Should fail duplicate check cleanly.',
      latitude: 23.25,
      longitude: 77.41,
      source_name: 'Test',
    },
    {
      destination_id: 'bad-coord',
      destination_name: 'Nowhere',
      state_or_ut_id: 'invalid-state',
      destination_category: 'Heritage & Culture',
      short_description: 'Invalid state and coordinates test.',
      latitude: 52.0,
      longitude: 0.1,
      source_name: 'Test',
    },
  ]);
  assert.equal(badCheck.valid, false);
  assert.ok(badCheck.errors.length >= 3);

  // Add valid 109th destination via CSV parser + runtime registry
  const csv = [
    'destination_id,destination_name,state_or_ut_id,destination_category,short_description,latitude,longitude,search_aliases,source_name,source_url',
    'mp-orchha,Orchha,state-mp,Heritage & Culture,Bundela riverfront cenotaphs and medieval sandstone palaces along the Betwa River.,25.3519,78.6419,Bundelkhand|Betwa,MP Tourism,https://www.mptourism.com/',
  ].join('\n');
  const parsed = parseCsvToImportRecords(csv);
  assert.equal(parsed.length, 1);

  const addRes = addDestinationRecord(parsed[0]);
  assert.equal(addRes.ok, true);
  assert.equal(getAllDestinations().length, 109);

  const found = searchCatalogue({ query: 'Bundelkhand' });
  assert.equal(found.items[0]?.id, 'mp-orchha');

  // Plannable immediately
  const budget = calculateTripBudget({
    originCity: 'Delhi',
    destination: found.items[0],
    days: 2,
    travellers: 2,
    budgetTotalINR: 18000,
    transportMode: 'train',
    travelStyle: 'balanced',
  });
  assert.equal(budget.estimateConfidence, 'provisional');
  assert.ok(budget.estimatedTotalINR > 0);

  // Clean up test state
  resetCustomDestinations();
  assert.equal(getAllDestinations().length, 108);
});

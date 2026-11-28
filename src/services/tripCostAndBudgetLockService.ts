import {
  BudgetExtensionEntry,
  BudgetLockAlternativeAction,
  BudgetLockEvaluation,
  CompleteCostLineItem,
  CompleteTripCostInput,
  CompleteTripCostSummary,
  Destination,
  OptionalExperienceItem,
  PriceUpdateNotice,
  TravelStyle,
} from '../types/travel';
import {
  ALL_TRAVEL_STYLES,
  TRAVEL_STYLE_META,
  getFoodDailyPerPersonINR,
  selectStayForStyle,
} from './budgetEngine';
import { createPriceMeta } from './priceReliabilityService';
import { calculateRouteDetourImpact } from './routeAlternativeService';
import { compareTransportOptions } from './transportComparisonService';

function estimateProvisionalNightlyStayINR(destination: Destination, style: TravelStyle): number {
  const [lowDaily, highDaily] = destination.estimatedDailySpendRangeINR;
  const lowStay = Math.max(750, Math.round((lowDaily * 0.52) / 50) * 50);
  const highStay = Math.max(3800, Math.round((highDaily * 0.78) / 100) * 100);
  const frac = TRAVEL_STYLE_META[style].stayFraction;
  const raw = lowStay + (highStay - lowStay) * frac;
  return Math.round(raw / 50) * 50;
}

/**
 * Curated optional add-on experiences appropriate to the destination's category,
 * clearly labeled as reference estimates (never live inventory).
 */
export function getOptionalExperiencesForDestination(
  destination: Destination
): OptionalExperienceItem[] {
  const items: OptionalExperienceItem[] = [
    {
      id: `opt-heritage-walk-${destination.id}`,
      title: `Guided Old-Town / Heritage Walking Tour (${destination.name})`,
      category: 'Culture & History',
      pricingBasis: 'per_person',
      unitCostINR: 650,
      durationLabel: '2.5 hrs',
      note: 'Local licensed guide or heritage walk collective (reference tariff).',
      priceMeta: createPriceMeta({
        tier: 'historical_estimate',
        sourceName: 'State tourism guide tariff reference',
      }),
    },
    {
      id: `opt-food-trail-${destination.id}`,
      title: 'Curated Regional Culinary & Street-Food Tasting',
      category: 'Food & Culture',
      pricingBasis: 'per_person',
      unitCostINR: 850,
      durationLabel: '2 hrs',
      note: 'Covers 4–5 regional tasting portions beyond routine daily meals.',
      priceMeta: createPriceMeta({
        tier: 'app_estimate',
        sourceName: 'Regional local dining tasting allowance',
      }),
    },
  ];

  if (
    destination.category === 'Wildlife & National Park' ||
    destination.category === 'Hill Station & Mountains' ||
    destination.category === 'Waterfalls & Valleys'
  ) {
    items.push({
      id: `opt-jeep-safari-${destination.id}`,
      title: 'Private 4x4 Forest / Viewpoint Gypsy Excursion',
      category: 'Nature & Adventure',
      pricingBasis: 'per_group',
      unitCostINR: 3400,
      durationLabel: '3.5 hrs',
      note: 'Per-vehicle jeep & forest guide estimate (up to 6 pax); verify official permit portal.',
      priceMeta: createPriceMeta({
        tier: 'historical_estimate',
        sourceName: 'State Forest Department Gypsy / permit band',
      }),
    });
  } else if (
    destination.category === 'Coastal & Beaches' ||
    destination.category === 'Islands & Marine' ||
    destination.category === 'Lakes & Backwaters'
  ) {
    items.push({
      id: `opt-boat-cruise-${destination.id}`,
      title: 'Private Backwater / Coastal Sunset Boat Charter',
      category: 'Water & Relaxation',
      pricingBasis: 'per_group',
      unitCostINR: 2600,
      durationLabel: '2 hrs',
      note: 'Per-boat group charter estimate; check state maritime safety & weather clearance.',
      priceMeta: createPriceMeta({
        tier: 'historical_estimate',
        sourceName: 'Local licensed boat operator reference',
      }),
    });
  } else {
    items.push({
      id: `opt-private-day-cab-${destination.id}`,
      title: 'Private Chauffeur Half-Day Outskirts Excursion',
      category: 'Convenience & Sightseeing',
      pricingBasis: 'per_group',
      unitCostINR: 2200,
      durationLabel: '4 hrs',
      note: 'Dedicated AC sedan for outlying forts, craft villages, or sunset viewpoints.',
      priceMeta: createPriceMeta({
        tier: 'historical_estimate',
        sourceName: 'Local tourist taxi union reference',
      }),
    });
  }

  return items;
}

/**
 * Module E — Complete 10-Category Deterministic Trip Cost Engine
 * Strictly separates pricing bases (per-person, per-group, per-room/bed, per-night, daily)
 * with zero double-counting and protected Emergency Reserve accounting.
 */
export function calculateCompleteTripCost(input: CompleteTripCostInput): CompleteTripCostSummary {
  const days = Math.min(14, Math.max(1, Math.round(input.days || 1)));
  const nights = Math.max(1, days - 1);
  const travellers = Math.min(20, Math.max(1, Math.round(input.travellers || 1)));
  const originalBudgetGroupINR = Math.max(1000, Math.round(input.originalBudgetGroupINR));
  const approvedBudgetGroupINR = Math.max(
    originalBudgetGroupINR,
    Math.round(input.approvedBudgetGroupINR)
  );
  const seasonalMult = input.seasonalPriceMultiplier ?? 1;
  const isEnriched = input.destination.dataLevel >= 2 && input.destination.stays.length > 0;

  // 1 & 2. Outbound & Return Transport (strictly split, zero double-counting)
  const outboundTransportGroup = input.selectedTransportOption.available
    ? input.selectedTransportOption.outboundCostGroupINR
    : 0;
  const returnTransportGroup =
    input.tripDirection === 'round_trip' && input.selectedTransportOption.available
      ? input.selectedTransportOption.returnCostGroupINR
      : 0;

  // 3. Accommodation (per-bed for Hostel/Dormitory; per-room for Hotels/Homestays/Resorts)
  const selectedStay = selectStayForStyle(
    input.destination,
    input.travelStyle,
    input.accommodationId
  );
  let stayGroupTotal = 0;
  let stayLabel = '';
  let stayFormula = '';
  let stayBasis: CompleteCostLineItem['pricingBasis'] = 'per_room';
  let stayMeta = createPriceMeta({
    tier: 'historical_estimate',
    sourceName: 'Provisional regional stay band',
  });

  if (selectedStay) {
    const isPerBed = selectedStay.category === 'Hostel' || selectedStay.category === 'Dormitory';
    const units = isPerBed ? travellers : Math.ceil(travellers / 2);
    const baseNightly = input.customStayNightlyINR ?? selectedStay.pricePerNightINR;
    const adjustedNightly = Math.round((baseNightly * seasonalMult) / 25) * 25;
    stayGroupTotal = adjustedNightly * nights * units;
    stayBasis = isPerBed ? 'per_bed' : 'per_room';
    stayLabel = `Accommodation (${selectedStay.name})`;
    stayFormula = `₹${adjustedNightly.toLocaleString('en-IN')}/${isPerBed ? 'bed' : 'room'}/night × ${nights} night(s) × ${units} ${isPerBed ? 'bed(s)' : 'room(s)'}${seasonalMult !== 1 ? ` (×${seasonalMult.toFixed(2)} seasonal)` : ''}`;
    stayMeta = createPriceMeta({
      tier: selectedStay.priceStatus === 'sourced_estimate' ? 'provider_sourced' : 'historical_estimate',
      sourceName: selectedStay.sourceName,
    });
  } else {
    const baseNightly =
      input.customStayNightlyINR ??
      estimateProvisionalNightlyStayINR(input.destination, input.travelStyle);
    const adjustedNightly = Math.round((baseNightly * seasonalMult) / 25) * 25;
    const isPerBed = input.travelStyle === 'budget';
    const units = isPerBed ? travellers : Math.ceil(travellers / 2);
    stayGroupTotal = adjustedNightly * nights * units;
    stayBasis = isPerBed ? 'per_bed' : 'per_room';
    stayLabel = `Accommodation (Provisional ${TRAVEL_STYLE_META[input.travelStyle].label} Band)`;
    stayFormula = `~₹${adjustedNightly.toLocaleString('en-IN')}/night × ${nights} night(s) × ${units} ${isPerBed ? 'bed(s)' : 'room(s)'}`;
    stayMeta = createPriceMeta({
      tier: 'historical_estimate',
      sourceName: 'Provisional Level 1 regional tariff band',
    });
  }

  // 4. Food (daily per-person)
  const foodDailyPerPerson = getFoodDailyPerPersonINR(input.travelStyle);
  const foodGroupTotal = foodDailyPerPerson * days * travellers;

  // 5. Activities & Attractions (per-person entry fees)
  let activitiesGroupTotal = 0;
  let activitiesLabel = '';
  let activitiesFormula = '';
  let activitiesMeta = createPriceMeta({
    tier: 'provider_sourced',
    sourceName: 'Published ASI / state tourism entry tariff reference',
  });

  if (input.destination.places.length > 0) {
    const chosenPlaces =
      input.selectedAttractionIds && input.selectedAttractionIds.length > 0
        ? input.destination.places.filter((p) => input.selectedAttractionIds!.includes(p.id))
        : input.destination.places.slice(0, Math.min(days * 2, input.destination.places.length));
    const entryPerPerson = chosenPlaces.reduce((sum, p) => sum + p.entryFeeINR, 0);
    activitiesGroupTotal = entryPerPerson * travellers;
    activitiesLabel = `Activities & Attractions (${chosenPlaces.length} stops)`;
    activitiesFormula = `₹${entryPerPerson.toLocaleString('en-IN')}/person × ${travellers} traveller(s)`;
  } else {
    const provisionalDailyEntry = 150;
    activitiesGroupTotal = provisionalDailyEntry * days * travellers;
    activitiesLabel = 'Activities & Entry Allowance (Provisional)';
    activitiesFormula = `~₹${provisionalDailyEntry}/person/day × ${days} day(s) × ${travellers}`;
    activitiesMeta = createPriceMeta({
      tier: 'historical_estimate',
      sourceName: 'Provisional entry allowance for Level 1 destination',
    });
  }

  // 6. Local Transport (daily per vehicle group of up to 3)
  const vehicleGroups = Math.ceil(travellers / 3);
  const styleTransportMult =
    input.travelStyle === 'luxury' ? 1.5 : input.travelStyle === 'premium' ? 1.25 : 1.0;
  const dailyLocalPerVehicle =
    Math.round((input.destination.localTransportDailyINR * styleTransportMult) / 10) * 10;
  const localTransportGroupTotal =
    dailyLocalPerVehicle * days * vehicleGroups + (input.extraInterDestinationTransferINR ?? 0);

  // 7. Selected Route Detours & En-Route Stops
  const detourImpact = calculateRouteDetourImpact({
    route: input.selectedRouteOption,
    selectedStopIds: input.selectedRouteStopIds ?? [],
    travellers,
  });
  const routeDetourGroupTotal = detourImpact.extraGroupCostINR;

  // 8. Optional Experiences (strictly honoring per_person vs per_group)
  const optionalList = input.selectedOptionalExperiences ?? [];
  const optionalGroupTotal = optionalList.reduce((sum, exp) => {
    return sum + (exp.pricingBasis === 'per_person' ? exp.unitCostINR * travellers : exp.unitCostINR);
  }, 0);

  // 9. Miscellaneous (incidentals + optional nearby extension delta)
  const miscPerPersonPerDay =
    input.travelStyle === 'luxury' ? 450 : input.travelStyle === 'premium' ? 350 : 220;
  const miscGroupTotal =
    miscPerPersonPerDay * days * travellers + (input.extraNearbyDestinationCostINR ?? 0);

  // Spendable Subtotal (all 9 active categories BEFORE protected Emergency Reserve)
  const spendableTripCostINR =
    outboundTransportGroup +
    returnTransportGroup +
    stayGroupTotal +
    foodGroupTotal +
    activitiesGroupTotal +
    localTransportGroupTotal +
    routeDetourGroupTotal +
    optionalGroupTotal +
    miscGroupTotal;

  // 10. Emergency Reserve (protected separate contingency: default 8% of spendable subtotal, min ₹800)
  const reservePct = input.emergencyReservePct ?? 0.08;
  const emergencyReserveINR = Math.max(
    800,
    Math.round((spendableTripCostINR * reservePct) / 100) * 100
  );

  const estimatedCompleteTripINR = spendableTripCostINR + emergencyReserveINR;
  const estimatedPerPersonINR = Math.round(estimatedCompleteTripINR / travellers);

  // Strict Emergency Reserve Protection:
  // Complete budget must cover BOTH spendable trip costs AND protected Emergency Reserve.
  // If spendable alone fits approvedBudget, but adding Emergency Reserve crosses approvedBudget,
  // touchesEmergencyReserve is flagged so the user knows reserve would be eaten unless they extend or adjust.
  const remainingSpendableBudgetINR = approvedBudgetGroupINR - estimatedCompleteTripINR;
  const remainingIncludingReserveINR = approvedBudgetGroupINR - spendableTripCostINR;
  const exceedsApprovedBudget = estimatedCompleteTripINR > approvedBudgetGroupINR;
  const touchesEmergencyReserve =
    exceedsApprovedBudget && spendableTripCostINR <= approvedBudgetGroupINR;
  const overrunAmountINR = Math.max(0, estimatedCompleteTripINR - approvedBudgetGroupINR);

  let status: CompleteTripCostSummary['status'] = 'comfortable';
  if (exceedsApprovedBudget) {
    status = 'over_budget';
  } else if (remainingSpendableBudgetINR < approvedBudgetGroupINR * 0.1) {
    status = 'tight';
  }

  const lineItems: CompleteCostLineItem[] = [
    {
      key: 'outboundTransport',
      label: `Outbound Transport (${input.selectedTransportOption.modeLabel})`,
      groupAmountINR: outboundTransportGroup,
      perPersonAmountINR: Math.round(outboundTransportGroup / travellers),
      pricingBasis: input.selectedTransportOption.pricingBasis,
      formulaDetail: `${input.selectedTransportOption.serviceTier} · Outbound leg`,
      priceMeta: input.selectedTransportOption.priceMeta,
    },
    {
      key: 'returnTransport',
      label:
        input.tripDirection === 'round_trip'
          ? `Return Transport (${input.selectedTransportOption.modeLabel})`
          : 'Return Transport (One-Way Trip)',
      groupAmountINR: returnTransportGroup,
      perPersonAmountINR: Math.round(returnTransportGroup / travellers),
      pricingBasis: input.selectedTransportOption.pricingBasis,
      formulaDetail:
        input.tripDirection === 'round_trip'
          ? `${input.selectedTransportOption.serviceTier} · Return leg`
          : 'Not included — One-way journey selected',
      priceMeta: input.selectedTransportOption.priceMeta,
    },
    {
      key: 'accommodation',
      label: stayLabel,
      groupAmountINR: stayGroupTotal,
      perPersonAmountINR: Math.round(stayGroupTotal / travellers),
      pricingBasis: stayBasis,
      formulaDetail: stayFormula,
      priceMeta: stayMeta,
    },
    {
      key: 'food',
      label: `Food & Local Dining (${TRAVEL_STYLE_META[input.travelStyle].label})`,
      groupAmountINR: foodGroupTotal,
      perPersonAmountINR: Math.round(foodGroupTotal / travellers),
      pricingBasis: 'daily_per_person',
      formulaDetail: `₹${foodDailyPerPerson.toLocaleString('en-IN')}/person/day × ${days} day(s) × ${travellers}`,
      priceMeta: createPriceMeta({
        tier: 'historical_estimate',
        sourceName: `Curated ${TRAVEL_STYLE_META[input.travelStyle].label.toLowerCase()} dining benchmark`,
      }),
    },
    {
      key: 'activities',
      label: activitiesLabel,
      groupAmountINR: activitiesGroupTotal,
      perPersonAmountINR: Math.round(activitiesGroupTotal / travellers),
      pricingBasis: 'per_person',
      formulaDetail: activitiesFormula,
      priceMeta: activitiesMeta,
    },
    {
      key: 'localTransport',
      label: input.extraInterDestinationTransferINR
        ? 'Local Transport & Inter-Destination Transfer'
        : 'Local Transport & City Commute',
      groupAmountINR: localTransportGroupTotal,
      perPersonAmountINR: Math.round(localTransportGroupTotal / travellers),
      pricingBasis: 'daily_per_vehicle',
      formulaDetail: `₹${dailyLocalPerVehicle}/vehicle/day × ${days} day(s) × ${vehicleGroups} vehicle(s)${
        input.extraInterDestinationTransferINR
          ? ` + ₹${input.extraInterDestinationTransferINR.toLocaleString('en-IN')} inter-destination transfer`
          : ''
      }`,
      priceMeta: createPriceMeta({
        tier: 'historical_estimate',
        sourceName: 'Regional local auto / taxi / ferry reference band',
      }),
    },
    {
      key: 'routeDetours',
      label: 'Selected Scenic Route & En-Route Stops',
      groupAmountINR: routeDetourGroupTotal,
      perPersonAmountINR: Math.round(routeDetourGroupTotal / travellers),
      pricingBasis: 'per_group',
      formulaDetail: detourImpact.formulaDetail,
      priceMeta: createPriceMeta({
        tier: 'app_estimate',
        sourceName: 'Detour highway fuel + verified stop tariff estimate',
      }),
    },
    {
      key: 'optionalExperiences',
      label:
        optionalList.length > 0
          ? `Optional Experiences (${optionalList.length} selected)`
          : 'Optional Experiences (None selected)',
      groupAmountINR: optionalGroupTotal,
      perPersonAmountINR: Math.round(optionalGroupTotal / travellers),
      pricingBasis: 'one_time',
      formulaDetail:
        optionalList.length > 0
          ? optionalList
              .map(
                (o) =>
                  `${o.title} (${o.pricingBasis === 'per_person' ? `₹${o.unitCostINR}/pax` : `₹${o.unitCostINR}/group`})`
              )
              .join(' + ')
          : 'Add optional tours, safaris, or boat charters as desired',
      priceMeta: createPriceMeta({
        tier: 'historical_estimate',
        sourceName: 'Destination optional experience reference band',
      }),
    },
    {
      key: 'misc',
      label: 'Other / Miscellaneous (Water, Tips, Incidentals)',
      groupAmountINR: miscGroupTotal,
      perPersonAmountINR: Math.round(miscGroupTotal / travellers),
      pricingBasis: 'daily_per_person',
      formulaDetail: `₹${miscPerPersonPerDay}/person/day × ${days} day(s) × ${travellers}`,
      priceMeta: createPriceMeta({
        tier: 'app_estimate',
        sourceName: 'Standard daily travel incidental allowance',
      }),
    },
    {
      key: 'emergencyReserve',
      label: `Emergency Reserve (${Math.round(reservePct * 100)}% Protected Buffer)`,
      groupAmountINR: emergencyReserveINR,
      perPersonAmountINR: Math.round(emergencyReserveINR / travellers),
      pricingBasis: 'per_group',
      formulaDetail: 'Kept strictly separate — never auto-spent on optional upgrades',
      priceMeta: createPriceMeta({
        tier: 'app_estimate',
        sourceName: 'Yatra Wise contingency protection policy',
      }),
      isProtectedReserve: true,
    },
  ];

  return {
    originalBudgetGroupINR,
    approvedBudgetGroupINR,
    budgetExtensionsTotalINR: Math.max(0, approvedBudgetGroupINR - originalBudgetGroupINR),
    originalBudgetPerPersonINR: Math.round(originalBudgetGroupINR / travellers),
    approvedBudgetPerPersonINR: Math.round(approvedBudgetGroupINR / travellers),
    spendableTripCostINR,
    emergencyReserveINR,
    estimatedCompleteTripINR,
    estimatedPerPersonINR,
    remainingSpendableBudgetINR,
    remainingIncludingReserveINR,
    overrunAmountINR,
    exceedsApprovedBudget,
    touchesEmergencyReserve,
    status,
    lineItems,
    selectedStay,
    nights,
    estimateConfidence: isEnriched ? 'defensible' : 'provisional',
    estimateConfidenceNote: isEnriched
      ? `Defensible estimate backed by Level ${input.destination.dataLevel} researched stays, curated attractions, and regional benchmarks.`
      : 'Provisional estimate: Level 1 catalogued destination using regional price bands until deep property research is completed.',
    lastCalculatedIso: new Date().toISOString(),
  };
}

/**
 * Module F — Hard BudgetLock Evaluator
 * Checks whether a proposed change (stay, transport, route detour, optional experience, date shift, or trip extension)
 * would exceed the user's current approved budget (while protecting Emergency Reserve).
 * Never silently raises the budget or auto-applies an over-budget selection.
 */
export function evaluateBudgetLock(params: {
  proposedLabel: string;
  currentSummary: CompleteTripCostSummary;
  proposedInput: CompleteTripCostInput;
}): BudgetLockEvaluation {
  const { proposedLabel, currentSummary, proposedInput } = params;
  const projected = calculateCompleteTripCost(proposedInput);

  const allowed = !projected.exceedsApprovedBudget;
  const additionalAmountRequiredINR = projected.overrunAmountINR;

  const alternatives: BudgetLockAlternativeAction[] = [];

  if (!allowed) {
    // 1. Cheaper stay option if available
    if (proposedInput.destination.stays.length > 1 && projected.selectedStay) {
      const currentStayCost =
        projected.lineItems.find((i) => i.key === 'accommodation')?.groupAmountINR ?? 0;
      const cheaperStays = proposedInput.destination.stays
        .filter((s) => s.id !== projected.selectedStay!.id)
        .map((s) => {
          const isPerBed = s.category === 'Hostel' || s.category === 'Dormitory';
          const units = isPerBed ? proposedInput.travellers : Math.ceil(proposedInput.travellers / 2);
          const seasonalNightly =
            Math.round((s.pricePerNightINR * (proposedInput.seasonalPriceMultiplier ?? 1)) / 25) * 25;
          const altCost = seasonalNightly * projected.nights * units;
          return { stay: s, savings: currentStayCost - altCost };
        })
        .filter((x) => x.savings > 0)
        .sort((a, b) => b.savings - a.savings);

      if (cheaperStays.length > 0) {
        alternatives.push({
          id: `bl-stay-${cheaperStays[0].stay.id}`,
          title: `Choose ${cheaperStays[0].stay.name} (${cheaperStays[0].stay.category})`,
          description: `In ${cheaperStays[0].stay.area} (~₹${cheaperStays[0].stay.pricePerNightINR.toLocaleString('en-IN')}/night)`,
          savingsINR: cheaperStays[0].savings,
          actionKind: 'switch_stay',
          targetValue: cheaperStays[0].stay.id,
        });
      }
    }

    // 2. Cheaper available transport option
    const transportComp = compareTransportOptions({
      originCity: proposedInput.originCity,
      destination: proposedInput.destination,
      travellers: proposedInput.travellers,
      tripDirection: proposedInput.tripDirection,
      seasonalMultiplier: proposedInput.seasonalPriceMultiplier,
    });
    const cheapestTransport = transportComp.options
      .filter((o) => o.available && o.mode !== proposedInput.selectedTransportOption.mode)
      .sort((a, b) => a.totalGroupCostINR - b.totalGroupCostINR)[0];

    if (
      cheapestTransport &&
      cheapestTransport.totalGroupCostINR < proposedInput.selectedTransportOption.totalGroupCostINR
    ) {
      const savings =
        proposedInput.selectedTransportOption.totalGroupCostINR -
        cheapestTransport.totalGroupCostINR;
      alternatives.push({
        id: `bl-transport-${cheapestTransport.mode}`,
        title: `Switch transport to ${cheapestTransport.modeLabel}`,
        description: `${cheapestTransport.serviceTier} (~${cheapestTransport.durationLabel})`,
        savingsINR: savings,
        actionKind: 'switch_transport',
        targetValue: cheapestTransport.mode,
      });
    }

    // 3. Remove active route detour if costing money
    const detourCost = projected.lineItems.find((i) => i.key === 'routeDetours')?.groupAmountINR ?? 0;
    if (detourCost > 0) {
      alternatives.push({
        id: 'bl-remove-detour',
        title: 'Switch back to Direct Corridor',
        description: 'Removes optional scenic stop fuel & entry expenses',
        savingsINR: detourCost,
        actionKind: 'remove_route_detour',
        targetValue: 'direct',
      });
    }

    // 4. Remove optional experiences if any
    const optCost =
      projected.lineItems.find((i) => i.key === 'optionalExperiences')?.groupAmountINR ?? 0;
    if (optCost > 0 && proposedInput.selectedOptionalExperiences?.length) {
      const mostExpensiveOpt = [...proposedInput.selectedOptionalExperiences].sort(
        (a, b) => b.unitCostINR - a.unitCostINR
      )[0];
      const itemSavings =
        mostExpensiveOpt.pricingBasis === 'per_person'
          ? mostExpensiveOpt.unitCostINR * proposedInput.travellers
          : mostExpensiveOpt.unitCostINR;
      alternatives.push({
        id: `bl-remove-opt-${mostExpensiveOpt.id}`,
        title: `Remove "${mostExpensiveOpt.title}"`,
        description: 'Trim optional add-on experience to stay within ceiling',
        savingsINR: itemSavings,
        actionKind: 'remove_optional_exp',
        targetValue: mostExpensiveOpt.id,
      });
    }

    // 5. Lower travel style
    const styleIdx = ALL_TRAVEL_STYLES.indexOf(proposedInput.travelStyle);
    if (styleIdx > 0) {
      const lowerStyle = ALL_TRAVEL_STYLES[styleIdx - 1];
      const lowerCalc = calculateCompleteTripCost({
        ...proposedInput,
        travelStyle: lowerStyle,
        accommodationId: undefined,
      });
      const styleSavings = projected.estimatedCompleteTripINR - lowerCalc.estimatedCompleteTripINR;
      if (styleSavings > 200) {
        alternatives.push({
          id: `bl-style-${lowerStyle}`,
          title: `Shift travel style to ${TRAVEL_STYLE_META[lowerStyle].label}`,
          description: TRAVEL_STYLE_META[lowerStyle].summary,
          savingsINR: styleSavings,
          actionKind: 'switch_style',
          targetValue: lowerStyle,
        });
      }
    }
  }

  const warningMessage = allowed
    ? `Fits within your ₹${projected.approvedBudgetGroupINR.toLocaleString('en-IN')} approved budget (including protected ₹${projected.emergencyReserveINR.toLocaleString('en-IN')} Emergency Reserve).`
    : projected.touchesEmergencyReserve
      ? `This selection exceeds your available travel budget. Applying "${proposedLabel}" would encroach on your protected ₹${projected.emergencyReserveINR.toLocaleString('en-IN')} Emergency Reserve by ₹${additionalAmountRequiredINR.toLocaleString('en-IN')}.`
      : `This selection exceeds your available travel budget. "${proposedLabel}" pushes the complete trip to ₹${projected.estimatedCompleteTripINR.toLocaleString('en-IN')} — ₹${additionalAmountRequiredINR.toLocaleString('en-IN')} above your ₹${projected.approvedBudgetGroupINR.toLocaleString('en-IN')} approved ceiling.`;

  return {
    allowed,
    requiresBudgetExtension: !allowed,
    touchesEmergencyReserve: projected.touchesEmergencyReserve,
    proposedLabel,
    currentApprovedBudgetINR: projected.approvedBudgetGroupINR,
    originalBudgetINR: projected.originalBudgetGroupINR,
    currentCompleteTotalINR: currentSummary.estimatedCompleteTripINR,
    projectedCompleteTotalINR: projected.estimatedCompleteTripINR,
    additionalAmountRequiredINR,
    reserveAmountINR: projected.emergencyReserveINR,
    warningMessage,
    alternatives,
  };
}

/**
 * Records an explicit user-approved budget extension without overwriting Original Budget.
 */
export function createBudgetExtensionEntry(params: {
  previousApprovedBudgetINR: number;
  additionalAmountINR: number;
  reason: string;
  triggeredByLabel?: string;
}): BudgetExtensionEntry {
  const safeAdd = Math.max(100, Math.round(params.additionalAmountINR));
  return {
    id: `bext-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestampIso: new Date().toISOString(),
    previousApprovedBudgetINR: params.previousApprovedBudgetINR,
    additionalAmountINR: safeAdd,
    newApprovedBudgetINR: params.previousApprovedBudgetINR + safeAdd,
    reason: params.reason.trim() || 'Explicit user-approved budget extension',
    triggeredByLabel: params.triggeredByLabel,
  };
}

/**
 * Evaluates a dynamic price update (e.g. seasonal/fare refresh) without silently dropping selections.
 */
export function evaluateDynamicPriceUpdate(params: {
  categoryLabel: string;
  previousAmountINR: number;
  updatedAmountINR: number;
  currentCompleteTotalINR: number;
  approvedBudgetGroupINR: number;
}): PriceUpdateNotice {
  const deltaINR = params.updatedAmountINR - params.previousAmountINR;
  const newTotal = params.currentCompleteTotalINR + deltaINR;
  const exceedsApprovedBudget = newTotal > params.approvedBudgetGroupINR;

  return {
    id: `price-upd-${Date.now()}`,
    categoryLabel: params.categoryLabel,
    previousAmountINR: params.previousAmountINR,
    updatedAmountINR: params.updatedAmountINR,
    deltaINR,
    detectedAtIso: new Date().toISOString(),
    exceedsApprovedBudget,
    note: exceedsApprovedBudget
      ? `${params.categoryLabel} rose by ₹${deltaINR.toLocaleString('en-IN')}, pushing your trip ₹${(newTotal - params.approvedBudgetGroupINR).toLocaleString('en-IN')} over budget. Your selection was kept—choose an affordable alternative or extend your budget.`
      : `${params.categoryLabel} updated by ${deltaINR >= 0 ? '+' : '−'}₹${Math.abs(deltaINR).toLocaleString('en-IN')}. Trip remains within your approved budget.`,
  };
}

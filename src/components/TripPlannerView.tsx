import {
  ArrowRight,
  BookmarkCheck,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  History,
  Info,
  Lock,
  MapPin,
  Receipt,
  RefreshCw,
  Route,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ORIGIN_CITIES } from '../data/indiaRegionsAndStates';
import {
  ALL_TRAVEL_STYLES,
  TRAVEL_STYLE_META,
} from '../services/budgetEngine';
import {
  CATALOGUE_REGIONS,
  getAllDestinations,
  getDestinationById,
} from '../services/catalogueService';
import {
  analyzeTravelDates,
  getSeasonalMultiplierForDate,
} from '../services/dateAdvisorService';
import { recommendDestinationsForCriteria } from '../services/destinationComparisonService';
import {
  applyPlanBSwap,
  generateIntelligentItinerary,
  getPlanBAlternatives,
} from '../services/itineraryEngine';
import {
  ALL_EXTENDED_INTERESTS,
  formatDisplayDate,
  fromLegacyInterests,
  resolveGroupBudgetINR,
  toFirestoreTransportMode,
  toLegacyInterests,
} from '../services/priceReliabilityService';
import { discoverRouteAlternatives } from '../services/routeAlternativeService';
import {
  TRANSPORT_MODE_LABELS,
  compareTransportOptions,
} from '../services/transportComparisonService';
import {
  calculateCompleteTripCost,
  createBudgetExtensionEntry,
  evaluateBudgetLock,
  evaluateDynamicPriceUpdate,
  getOptionalExperiencesForDestination,
} from '../services/tripCostAndBudgetLockService';
import {
  AiEditorialBrief,
  BudgetExtensionEntry,
  BudgetInputType,
  BudgetLockAlternativeAction,
  BudgetLockEvaluation,
  CompleteTripCostInput,
  DateWindowRecommendation,
  DestinationPlace,
  DestinationRecommendationItem,
  ExtendedInterestTag,
  ExtendedTransportMode,
  GeneratedItinerary,
  OptionalExperienceItem,
  PlanBAlternative,
  PriceUpdateNotice,
  RouteAlternativeOption,
  RouteStylePreference,
  SavedTripRecord,
  TravelStyle,
  TripDirection,
  TripExtensionProposal,
} from '../types/travel';
import {
  TripLedgerVersionSnapshot,
  buildTripReceiptModel,
} from '../services/tripReceiptService';
import {
  BudgetLockWarningModal,
  ExtendBudgetModal,
} from './planner/BudgetLockModals';
import CompactLiveBudgetBar from './planner/CompactLiveBudgetBar';
import DateAdvisorPanel from './planner/DateAdvisorPanel';
import DestinationComparisonPanel from './planner/DestinationComparisonPanel';
import ScenicRoutePanel from './planner/ScenicRoutePanel';
import TransportComparisonPanel from './planner/TransportComparisonPanel';
import TripBillReceiptStage from './planner/TripBillReceiptStage';
import TripExtensionModal from './planner/TripExtensionModal';
import { DestinationPhoto, MetaLine } from './ui/EditorialPrimitives';

type PlannerStage = 'discover' | 'transport' | 'dates_stay' | 'bill' | 'itinerary';

const COST_SEGMENT_COLORS = [
  'bg-[#183B35]',
  'bg-[#28544B]',
  'bg-[#3F7065]',
  'bg-[#D77B55]',
  'bg-[#B68B59]',
  'bg-[#6D8F84]',
  'bg-[#8A6D4F]',
  'bg-[#5A635E]',
  'bg-[#9FB2A8]',
  'bg-[#C85A34]',
];

interface PendingLockedAction {
  evaluation: BudgetLockEvaluation;
  apply: () => void;
}

interface TripPlannerViewProps {
  catalogueVersion: number;
  initialMode: 'destination' | 'budget';
  initialDestinationId: string;
  initialBudgetINR?: number;
  editingTrip: SavedTripRecord | null;
  onSaveTrip: (trip: SavedTripRecord) => Promise<void>;
  onOpenDestination: (destinationId: string) => void;
  onOpenMapWithItinerary: (destinationId: string, itinerary: GeneratedItinerary) => void;
}

export default function TripPlannerView({
  catalogueVersion,
  initialMode,
  initialDestinationId,
  initialBudgetINR,
  editingTrip,
  onSaveTrip,
  onOpenDestination,
  onOpenMapWithItinerary,
}: TripPlannerViewProps) {
  const snapshot = editingTrip?.decisionSnapshot;

  // Stage Navigation
  const [stage, setStage] = useState<PlannerStage>(
    initialMode === 'budget' ? 'discover' : editingTrip ? 'bill' : 'transport'
  );

  // Core Trip Requirements
  const [originCity, setOriginCity] = useState(editingTrip?.originCity ?? 'Delhi');
  const [destinationId, setDestinationId] = useState(
    editingTrip?.destinationId ?? initialDestinationId
  );
  const [days, setDays] = useState(editingTrip?.days ?? 3);
  const [travellers, setTravellers] = useState(editingTrip?.travellers ?? 2);
  const [startDate, setStartDate] = useState(editingTrip?.startDate ?? '2026-12-12');
  const [flexibleDates, setFlexibleDates] = useState(false);

  // Budget Governance (Immutable Original vs Approved + Extension History)
  const initialGroupBudget =
    snapshot?.originalBudgetGroupINR ??
    editingTrip?.budgetTotal ??
    initialBudgetINR ??
    28000;
  const [budgetInputType, setBudgetInputType] = useState<BudgetInputType>(
    snapshot?.budgetInputType ?? 'total_group'
  );
  const [budgetInputValue, setBudgetInputValue] = useState<number>(
    snapshot?.budgetInputType === 'per_person'
      ? Math.round(initialGroupBudget / Math.max(1, editingTrip?.travellers ?? 2))
      : initialGroupBudget
  );
  const [budgetExtensions, setBudgetExtensions] = useState<BudgetExtensionEntry[]>(
    snapshot?.budgetExtensions ?? []
  );

  // Travel Preferences & 12 Interests
  const [travelStyle, setTravelStyle] = useState<TravelStyle>(
    editingTrip?.travelStyle ?? 'balanced'
  );
  const [extendedInterests, setExtendedInterests] = useState<ExtendedInterestTag[]>(
    snapshot?.extendedInterests ??
      (editingTrip?.interests ? fromLegacyInterests(editingTrip.interests) : ['History', 'Nature', 'Food'])
  );
  const [foodPreference, setFoodPreference] = useState<
    'Any' | 'Vegetarian' | 'Local Specialties'
  >('Any');
  const [regionFilter, setRegionFilter] = useState<string>('All');
  const [maxDistanceKm, setMaxDistanceKm] = useState<number>(0);
  const [enrichedOnly, setEnrichedOnly] = useState<boolean>(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Module A: Comparison (up to 4 destinations)
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // Module B: Transport State
  const [transportMode, setTransportMode] = useState<ExtendedTransportMode>(
    snapshot?.extendedTransportMode ?? editingTrip?.transportMode ?? 'train'
  );
  const [tripDirection, setTripDirection] = useState<TripDirection>(
    snapshot?.tripDirection ?? 'round_trip'
  );

  // Module C: Scenic Route State
  const [routePreference, setRoutePreference] = useState<RouteStylePreference>('scenic');
  const [selectedRouteId, setSelectedRouteId] = useState<string>(
    snapshot?.selectedRouteId ?? ''
  );
  const [selectedRouteStopIds, setSelectedRouteStopIds] = useState<string[]>(
    snapshot?.selectedRouteStopIds ?? []
  );

  // Module D & E: Stay, Optional Experiences, Dynamic Price Check
  const [accommodationId, setAccommodationId] = useState<string | undefined>(
    editingTrip?.accommodationId && editingTrip.accommodationId !== 'provisional-band'
      ? editingTrip.accommodationId
      : undefined
  );
  const [selectedOptionalExpIds, setSelectedOptionalExpIds] = useState<string[]>(
    snapshot?.selectedOptionalExperienceIds ?? []
  );
  const [extraTransferINR, setExtraTransferINR] = useState<number>(0);
  const [priceNotice, setPriceNotice] = useState<PriceUpdateNotice | null>(null);

  // Module F: Hard BudgetLock & Extend Budget Modals
  const [pendingLockedAction, setPendingLockedAction] = useState<PendingLockedAction | null>(null);
  const [extendBudgetModalOpen, setExtendBudgetModalOpen] = useState(false);
  const [extendSuggestedINR, setExtendSuggestedINR] = useState(0);
  const [extendTriggeredBy, setExtendTriggeredBy] = useState<string | undefined>(undefined);
  const [afterBudgetExtensionCallback, setAfterBudgetExtensionCallback] = useState<
    (() => void) | null
  >(null);

  // Module G: Explicit Best-Fit Itinerary State (no auto-regeneration on every small edit)
  const [generatedItinerary, setGeneratedItinerary] = useState<GeneratedItinerary | null>(
    editingTrip?.itinerary ?? null
  );
  const [itineraryNeedsRefresh, setItineraryNeedsRefresh] = useState<boolean>(false);
  const [lastGeneratedSignature, setLastGeneratedSignature] = useState<string>('');
  const [activeDayTab, setActiveDayTab] = useState<'all' | number>('all');
  const [planBTarget, setPlanBTarget] = useState<{
    stopId: string;
    placeId: string;
    title: string;
    alternatives: PlanBAlternative[];
  } | null>(null);

  // Module H: Extend My Trip Modal
  const [tripExtensionModalOpen, setTripExtensionModalOpen] = useState(false);
  const [extensionHistory, setExtensionHistory] = useState<
    NonNullable<SavedTripRecord['decisionSnapshot']>['extensionHistory']
  >(snapshot?.extensionHistory ?? []);

  // Optional Gemini Editorial Brief
  const [aiBrief, setAiBrief] = useState<AiEditorialBrief | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  // Save State
  const [tripTitle, setTripTitle] = useState(editingTrip?.title ?? '');
  const [saving, setSaving] = useState(false);
  const [saveToast, setSaveToast] = useState('');

  useEffect(() => {
    if (initialMode === 'budget') {
      setStage('discover');
    } else if (!editingTrip) {
      setStage('transport');
    }
  }, [initialMode, editingTrip]);

  useEffect(() => {
    if (initialBudgetINR && !editingTrip) {
      setBudgetInputType('total_group');
      setBudgetInputValue(initialBudgetINR);
      setBudgetExtensions([]);
    }
  }, [initialBudgetINR, editingTrip]);

  useEffect(() => {
    if (initialDestinationId && !editingTrip) {
      setDestinationId(initialDestinationId);
      setAccommodationId(undefined);
      setSelectedRouteId('');
      setSelectedRouteStopIds([]);
      setSelectedOptionalExpIds([]);
      setExtraTransferINR(0);
      setAiBrief(null);
      setActiveDayTab('all');
    }
  }, [initialDestinationId, editingTrip]);

  // Derived Budgets (Original vs Approved)
  const originalBudgetGroupINR = useMemo(
    () => resolveGroupBudgetINR(budgetInputValue, budgetInputType, travellers),
    [budgetInputValue, budgetInputType, travellers]
  );

  const totalApprovedExtensionsINR = useMemo(
    () => budgetExtensions.reduce((sum, e) => sum + e.additionalAmountINR, 0),
    [budgetExtensions]
  );

  const approvedBudgetGroupINR = originalBudgetGroupINR + totalApprovedExtensionsINR;

  // Destinations
  const allDestinations = useMemo(() => {
    void catalogueVersion;
    return getAllDestinations();
  }, [catalogueVersion]);

  const selectedDestination = useMemo(() => {
    void catalogueVersion;
    return getDestinationById(destinationId) ?? allDestinations[0];
  }, [catalogueVersion, destinationId, allDestinations]);

  const legacyInterests = useMemo(
    () => toLegacyInterests(extendedInterests),
    [extendedInterests]
  );

  // Module A: Destination Recommendations & Comparison
  const discoveryResult = useMemo(() => {
    void catalogueVersion;
    return recommendDestinationsForCriteria({
      originCity,
      budgetAmountINR: approvedBudgetGroupINR,
      budgetType: 'total_group',
      travellers,
      days,
      startDate,
      flexibleDates,
      interests: extendedInterests,
      travelStyle,
      preferredTransport: 'compare_all',
      maxDistanceKm: maxDistanceKm > 0 ? maxDistanceKm : undefined,
      regionFilter,
      enrichedOnly,
    });
  }, [
    catalogueVersion,
    originCity,
    approvedBudgetGroupINR,
    travellers,
    days,
    startDate,
    flexibleDates,
    extendedInterests,
    travelStyle,
    maxDistanceKm,
    regionFilter,
    enrichedOnly,
  ]);

  // Seed up to 3 top recommended destinations into compareIds initially when empty
  useEffect(() => {
    if (compareIds.length === 0 && discoveryResult.recommended.length >= 2) {
      setCompareIds(discoveryResult.recommended.slice(0, 3).map((r) => r.destination.id));
    }
  }, [discoveryResult.recommended, compareIds.length]);

  // Seasonal Multiplier from Module D
  const seasonalMultiplier = useMemo(
    () => (flexibleDates ? 1 : getSeasonalMultiplierForDate(selectedDestination, startDate)),
    [selectedDestination, startDate, flexibleDates]
  );

  // Module B: Transport Comparison
  const transportComparison = useMemo(
    () =>
      compareTransportOptions({
        originCity,
        destination: selectedDestination,
        travellers,
        tripDirection,
        seasonalMultiplier,
        preferredMode: transportMode,
      }),
    [originCity, selectedDestination, travellers, tripDirection, seasonalMultiplier, transportMode]
  );

  const selectedTransportOption = useMemo(() => {
    const exact = transportComparison.options.find(
      (o) => o.mode === transportMode && o.available
    );
    if (exact) return exact;
    const best = transportComparison.options.find(
      (o) => o.id === transportComparison.bestOverallId
    );
    return best ?? transportComparison.options[0];
  }, [transportComparison, transportMode]);

  // Module C: Scenic Route Alternatives
  const routeAlternatives = useMemo(
    () =>
      discoverRouteAlternatives({
        originCity,
        destination: selectedDestination,
        transportMode: selectedTransportOption.mode,
        preference: routePreference,
        travellers,
      }),
    [originCity, selectedDestination, selectedTransportOption.mode, routePreference, travellers]
  );

  const activeRouteOption = useMemo(() => {
    const match = routeAlternatives.find((r) => r.id === selectedRouteId);
    if (match) return match;
    return routeAlternatives.find((r) => r.isDirect) ?? routeAlternatives[0] ?? null;
  }, [routeAlternatives, selectedRouteId]);

  // Optional Experiences
  const destinationOptionalExperiences = useMemo(
    () => getOptionalExperiencesForDestination(selectedDestination),
    [selectedDestination]
  );

  const selectedOptionalExperiences: OptionalExperienceItem[] = useMemo(
    () =>
      destinationOptionalExperiences.filter((exp) => selectedOptionalExpIds.includes(exp.id)),
    [destinationOptionalExperiences, selectedOptionalExpIds]
  );

  // Active Itinerary (Explicitly Generated or Initial Deterministic Plan)
  const initialDefaultItinerary = useMemo(
    () =>
      generateIntelligentItinerary({
        destination: selectedDestination,
        days,
        travellers,
        interests: legacyInterests,
        travelStyle,
      }),
    // Only recompute default fallback if user has never generated one for this destination
    [selectedDestination, days, travellers, legacyInterests, travelStyle]
  );

  const activeItinerary =
    generatedItinerary && generatedItinerary.destinationId === selectedDestination.id
      ? generatedItinerary
      : initialDefaultItinerary;

  const currentDecisionSignature = useMemo(
    () =>
      JSON.stringify({
        destinationId: selectedDestination.id,
        days,
        travellers,
        travelStyle,
        transportMode: selectedTransportOption.mode,
        routeId: activeRouteOption?.id,
        routeStops: selectedRouteStopIds,
        startDate,
        accommodationId,
        optionalExp: selectedOptionalExpIds,
        foodPreference,
        interests: extendedInterests,
      }),
    [
      selectedDestination.id,
      days,
      travellers,
      travelStyle,
      selectedTransportOption.mode,
      activeRouteOption?.id,
      selectedRouteStopIds,
      startDate,
      accommodationId,
      selectedOptionalExpIds,
      foodPreference,
      extendedInterests,
    ]
  );

  useEffect(() => {
    if (lastGeneratedSignature && lastGeneratedSignature !== currentDecisionSignature) {
      setItineraryNeedsRefresh(true);
    }
  }, [currentDecisionSignature, lastGeneratedSignature]);

  // Module E: Complete 10-Category Trip Cost Input & Summary (Live deterministic calculation)
  const completeCostInput: CompleteTripCostInput = useMemo(
    () => ({
      originCity,
      destination: selectedDestination,
      days,
      travellers,
      originalBudgetGroupINR,
      approvedBudgetGroupINR,
      budgetInputType,
      travelStyle,
      tripDirection,
      selectedTransportOption,
      selectedRouteOption: activeRouteOption,
      selectedRouteStopIds,
      accommodationId,
      selectedAttractionIds:
        activeItinerary.includedAttractionIds.length > 0
          ? activeItinerary.includedAttractionIds
          : undefined,
      selectedOptionalExperiences,
      seasonalPriceMultiplier: seasonalMultiplier,
      extraInterDestinationTransferINR: extraTransferINR,
    }),
    [
      originCity,
      selectedDestination,
      days,
      travellers,
      originalBudgetGroupINR,
      approvedBudgetGroupINR,
      budgetInputType,
      travelStyle,
      tripDirection,
      selectedTransportOption,
      activeRouteOption,
      selectedRouteStopIds,
      accommodationId,
      activeItinerary.includedAttractionIds,
      selectedOptionalExperiences,
      seasonalMultiplier,
      extraTransferINR,
    ]
  );

  const costSummary = useMemo(
    () => calculateCompleteTripCost(completeCostInput),
    [completeCostInput]
  );

  // Final Trip Summary Receipt Model (strictly derived from canonical costSummary)
  const tripReceiptModel = useMemo(
    () =>
      buildTripReceiptModel({
        destination: selectedDestination,
        originCity,
        days,
        travellers,
        startDate,
        flexibleDates,
        travelStyle,
        tripDirection,
        selectedTransportOption,
        activeRouteOption,
        selectedRouteStopIds,
        foodPreference,
        attractionsCount:
          activeItinerary.includedAttractionIds.length > 0
            ? activeItinerary.includedAttractionIds.length
            : selectedDestination.places.length,
        selectedOptionalExperiences,
        costSummary,
        budgetExtensions,
      }),
    [
      selectedDestination,
      originCity,
      days,
      travellers,
      startDate,
      flexibleDates,
      travelStyle,
      tripDirection,
      selectedTransportOption,
      activeRouteOption,
      selectedRouteStopIds,
      foodPreference,
      activeItinerary.includedAttractionIds.length,
      selectedOptionalExperiences,
      costSummary,
      budgetExtensions,
    ]
  );

  // Module D: Smart Date Advisor
  const dateAdvisor = useMemo(
    () =>
      analyzeTravelDates({
        destination: selectedDestination,
        startDate,
        days,
        baseTripCostAt1xINR: Math.round(
          costSummary.estimatedCompleteTripINR / Math.max(0.5, seasonalMultiplier)
        ),
      }),
    [selectedDestination, startDate, days, costSummary.estimatedCompleteTripINR, seasonalMultiplier]
  );

  // =========================================================================
  // HARD BUDGETLOCK GUARD HELPER
  // Never auto-applies an over-budget selection. Shows warning + options.
  // =========================================================================
  const attemptGuardedChange = (
    proposedLabel: string,
    proposedOverrides: Partial<CompleteTripCostInput>,
    applyChange: () => void
  ) => {
    const proposedInput: CompleteTripCostInput = {
      ...completeCostInput,
      ...proposedOverrides,
    };
    const evaluation = evaluateBudgetLock({
      proposedLabel,
      currentSummary: costSummary,
      proposedInput,
    });

    if (evaluation.allowed) {
      applyChange();
      return;
    }

    // Hard BudgetLock triggered — do NOT apply automatically
    setPendingLockedAction({
      evaluation,
      apply: applyChange,
    });
  };

  // Module A: Select / Switch Destination without restarting
  const handleSelectRecommendedDestination = (item: DestinationRecommendationItem) => {
    setDestinationId(item.destination.id);
    setTransportMode(item.bestTransportOption);
    setAccommodationId(undefined);
    setSelectedRouteId('');
    setSelectedRouteStopIds([]);
    setSelectedOptionalExpIds([]);
    setExtraTransferINR(0);
    setGeneratedItinerary(null);
    setLastGeneratedSignature('');
    setItineraryNeedsRefresh(false);
    setAiBrief(null);
    setActiveDayTab('all');
    setStage('transport');
  };

  const handleToggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  // Module B: Transport Selection (BudgetLock gated)
  const handleRequestSelectTransport = (option: typeof selectedTransportOption) => {
    if (!option.available) return;
    if (option.mode === selectedTransportOption.mode) return;
    attemptGuardedChange(
      `Switch transport to ${option.modeLabel}`,
      { selectedTransportOption: option },
      () => {
        setTransportMode(option.mode);
      }
    );
  };

  // Module C: Route & Stop Toggles (BudgetLock gated)
  const handleRequestSelectRoute = (route: RouteAlternativeOption, stopIds: string[]) => {
    attemptGuardedChange(
      `Route: ${route.title}`,
      {
        selectedRouteOption: route,
        selectedRouteStopIds: stopIds,
      },
      () => {
        setSelectedRouteId(route.id);
        setSelectedRouteStopIds(stopIds);
      }
    );
  };

  const handleRequestToggleStop = (route: RouteAlternativeOption, stopId: string) => {
    const isSameRoute = activeRouteOption?.id === route.id;
    const currentStops = isSameRoute ? selectedRouteStopIds : [];
    const nextStops = currentStops.includes(stopId)
      ? currentStops.filter((id) => id !== stopId)
      : [...currentStops, stopId];

    // Removing a stop always saves money — apply directly
    if (nextStops.length < currentStops.length && isSameRoute) {
      setSelectedRouteStopIds(nextStops);
      return;
    }

    const stopObj = route.stops.find((s) => s.id === stopId);
    attemptGuardedChange(
      `Add en-route stop: ${stopObj?.name ?? 'Scenic Stop'}`,
      {
        selectedRouteOption: route,
        selectedRouteStopIds: nextStops,
      },
      () => {
        setSelectedRouteId(route.id);
        setSelectedRouteStopIds(nextStops);
      }
    );
  };

  // Module D: Apply Date Window (BudgetLock gated if more expensive)
  const handleRequestApplyDateWindow = (windowRec: DateWindowRecommendation) => {
    const nextMult = windowRec.priceMultiplier;
    const nextTransportComp = compareTransportOptions({
      originCity,
      destination: selectedDestination,
      travellers,
      tripDirection,
      seasonalMultiplier: nextMult,
      preferredMode: selectedTransportOption.mode,
    });
    const nextTransport =
      nextTransportComp.options.find(
        (o) => o.mode === selectedTransportOption.mode && o.available
      ) ?? selectedTransportOption;

    attemptGuardedChange(
      `Switch travel dates to ${formatDisplayDate(windowRec.startDate)}`,
      {
        seasonalPriceMultiplier: nextMult,
        selectedTransportOption: nextTransport,
      },
      () => {
        setStartDate(windowRec.startDate);
        setFlexibleDates(false);
      }
    );
  };

  // Stay Selection (BudgetLock gated)
  const handleRequestStayChange = (nextStayId: string) => {
    const stayObj = selectedDestination.stays.find((s) => s.id === nextStayId);
    if (!stayObj) return;
    attemptGuardedChange(
      `Stay upgrade: ${stayObj.name}`,
      { accommodationId: nextStayId },
      () => {
        setAccommodationId(nextStayId);
      }
    );
  };

  // Trip Direction Change (BudgetLock gated when adding return leg)
  const handleRequestTripDirectionChange = (nextDirection: TripDirection) => {
    if (nextDirection === tripDirection) return;
    if (nextDirection === 'one_way') {
      setTripDirection('one_way');
      return;
    }
    const nextTransportComp = compareTransportOptions({
      originCity,
      destination: selectedDestination,
      travellers,
      tripDirection: 'round_trip',
      seasonalMultiplier,
      preferredMode: selectedTransportOption.mode,
    });
    const nextTransport =
      nextTransportComp.options.find(
        (o) => o.mode === selectedTransportOption.mode && o.available
      ) ?? selectedTransportOption;
    attemptGuardedChange(
      'Switch to Round-Trip return transport',
      {
        tripDirection: 'round_trip',
        selectedTransportOption: nextTransport,
      },
      () => {
        setTripDirection('round_trip');
      }
    );
  };

  // Travel Style Change from Thermal Ledger Inspector (BudgetLock gated)
  const handleRequestTravelStyleChange = (nextStyle: TravelStyle) => {
    if (nextStyle === travelStyle) return;
    attemptGuardedChange(
      `Switch travel style to ${TRAVEL_STYLE_META[nextStyle].label}`,
      { travelStyle: nextStyle },
      () => {
        setTravelStyle(nextStyle);
      }
    );
  };

  // Restore Original Ledger Snapshot without creating duplicate trips
  const handleRestoreLedgerSnapshot = (snap: TripLedgerVersionSnapshot) => {
    setDays(snap.days);
    setTransportMode(snap.transportMode as ExtendedTransportMode);
    setTripDirection(snap.tripDirection);
    setSelectedRouteId(snap.routeId);
    setSelectedRouteStopIds([...snap.selectedRouteStopIds]);
    setAccommodationId(snap.accommodationId);
    setTravelStyle(snap.travelStyle);
    const restoredFood =
      snap.foodPreference === 'Vegetarian' || snap.foodPreference === 'Local Specialties'
        ? snap.foodPreference
        : 'Any';
    setFoodPreference(restoredFood);
    setSelectedOptionalExpIds([...snap.optionalExperienceIds]);
  };

  // Optional Experience Toggle (BudgetLock gated on add)
  const handleRequestToggleOptionalExp = (exp: OptionalExperienceItem) => {
    if (selectedOptionalExpIds.includes(exp.id)) {
      setSelectedOptionalExpIds((prev) => prev.filter((id) => id !== exp.id));
      return;
    }
    const nextList = [...selectedOptionalExperiences, exp];
    attemptGuardedChange(
      `Add optional experience: ${exp.title}`,
      { selectedOptionalExperiences: nextList },
      () => {
        setSelectedOptionalExpIds((prev) => [...prev, exp.id]);
      }
    );
  };

  // BudgetLock Alternative Action Handler
  const handleApplyBudgetAlternative = (alt: BudgetLockAlternativeAction) => {
    if (alt.actionKind === 'switch_stay') {
      setAccommodationId(alt.targetValue);
    } else if (alt.actionKind === 'switch_transport') {
      setTransportMode(alt.targetValue as ExtendedTransportMode);
    } else if (alt.actionKind === 'switch_style') {
      setTravelStyle(alt.targetValue as TravelStyle);
      setAccommodationId(undefined);
    } else if (alt.actionKind === 'remove_route_detour') {
      const direct = routeAlternatives.find((r) => r.isDirect);
      if (direct) setSelectedRouteId(direct.id);
      setSelectedRouteStopIds([]);
    } else if (alt.actionKind === 'remove_optional_exp') {
      setSelectedOptionalExpIds((prev) => prev.filter((id) => id !== alt.targetValue));
    }
    setPendingLockedAction(null);
  };

  // Explicit Extend My Budget Approval
  const handleOpenExtendBudget = (
    suggestedINR: number,
    triggeredBy?: string,
    afterApprove?: () => void
  ) => {
    setExtendSuggestedINR(suggestedINR);
    setExtendTriggeredBy(triggeredBy);
    setAfterBudgetExtensionCallback(() => afterApprove ?? null);
    setExtendBudgetModalOpen(true);
  };

  const handleApproveBudgetExtension = (additionalAmountINR: number, reason: string) => {
    const entry = createBudgetExtensionEntry({
      previousApprovedBudgetINR: approvedBudgetGroupINR,
      additionalAmountINR,
      reason,
      triggeredByLabel: extendTriggeredBy,
    });
    setBudgetExtensions((prev) => [...prev, entry]);
    setExtendBudgetModalOpen(false);
    setPendingLockedAction(null);
    if (afterBudgetExtensionCallback) {
      const cb = afterBudgetExtensionCallback;
      setAfterBudgetExtensionCallback(null);
      cb();
    }
  };

  // Module G: Explicit "Generate My Best-Fit Itinerary"
  const handleGenerateBestFitItinerary = () => {
    const fresh = generateIntelligentItinerary({
      destination: selectedDestination,
      days,
      travellers,
      interests: legacyInterests,
      travelStyle,
    });

    // Inject verified en-route scenic stops into Day 1 Arrival & Orientation if active
    const activeScenicStops =
      activeRouteOption && !activeRouteOption.isDirect
        ? activeRouteOption.stops.filter((s) => selectedRouteStopIds.includes(s.id))
        : [];

    const enrichedDays = fresh.days.map((day, idx) => {
      if (idx !== 0 || activeScenicStops.length === 0) return day;
      const routeItineraryStops = activeScenicStops.map((st, sIdx) => ({
        id: `day-1-enroute-${st.id}`,
        slot: 'Morning' as const,
        startTime: `0${7 + sIdx}:30`,
        endTime: `0${8 + sIdx}:30`,
        type: 'attraction' as const,
        placeId: st.id,
        title: `${st.name} (En-Route Scenic Stop)`,
        area: st.stateOrRegion,
        category: `${st.category} · ${activeRouteOption?.title ?? 'Scenic Corridor'}`,
        costPerPersonINR: st.estimatedEntryAndStopCostPerPersonINR,
        totalCostINR: st.estimatedEntryAndStopCostPerPersonINR * travellers,
        priceStatus: 'historical_estimate' as const,
        coordinates: st.coordinates,
        travelFromPrevKm: st.extraDistanceKm,
        travelMinutesFromPrev: st.extraTimeMinutes,
        notes: `${st.highlight} · ${st.accessibilityNote}`,
      }));

      return {
        ...day,
        theme: `${day.theme} + Scenic Arrival Stops`,
        stops: [...routeItineraryStops, ...day.stops],
      };
    });

    const checks = [
      ...fresh.validationChecks,
      `Honors selected ${selectedTransportOption.modeLabel} (${tripDirection === 'round_trip' ? 'Round-Trip' : 'One-Way'}) & ${TRAVEL_STYLE_META[travelStyle].label} style.`,
      activeScenicStops.length > 0
        ? `Includes ${activeScenicStops.length} approved en-route stop(s) along ${activeRouteOption?.title}.`
        : 'Direct corridor selected to maximize destination exploration time.',
      costSummary.exceedsApprovedBudget
        ? `BudgetLock notice: review ₹${costSummary.overrunAmountINR.toLocaleString('en-IN')} over-budget variance before finalizing.`
        : `Verified within approved ₹${approvedBudgetGroupINR.toLocaleString('en-IN')} ceiling with ₹${costSummary.emergencyReserveINR.toLocaleString('en-IN')} Emergency Reserve protected.`,
    ];

    setGeneratedItinerary({
      ...fresh,
      days: enrichedDays,
      validationChecks: checks,
    });
    setLastGeneratedSignature(currentDecisionSignature);
    setItineraryNeedsRefresh(false);
    setActiveDayTab('all');
    setStage('itinerary');
  };

  // Inline Itinerary Stop Removal (recalculates budget immediately)
  const handleRemoveStop = (stopId: string) => {
    const nextDays = activeItinerary.days.map((d) => ({
      ...d,
      stops: d.stops.filter((s) => s.id !== stopId),
    }));
    const nextIncluded = Array.from(
      new Set(
        nextDays.flatMap((d) =>
          d.stops.filter((s) => s.type === 'attraction').map((s) => s.placeId)
        )
      )
    );
    setGeneratedItinerary({
      ...activeItinerary,
      days: nextDays,
      includedAttractionIds: nextIncluded,
    });
  };

  // Plan B Swap
  const handleOpenPlanB = (stopId: string, placeId: string, title: string) => {
    const alts = getPlanBAlternatives({
      destination: selectedDestination,
      itinerary: activeItinerary,
      replacePlaceId: placeId,
      travellers,
    });
    setPlanBTarget({ stopId, placeId, title, alternatives: alts });
  };

  const handleConfirmPlanBSwap = (replacementPlace: DestinationPlace) => {
    if (!planBTarget) return;
    const updated = applyPlanBSwap({
      itinerary: activeItinerary,
      replaceStopId: planBTarget.stopId,
      replacementPlace,
      travellers,
    });
    // Check BudgetLock if replacement is more expensive
    attemptGuardedChange(
      `Plan B Swap: ${replacementPlace.name}`,
      { selectedAttractionIds: updated.includedAttractionIds },
      () => {
        setGeneratedItinerary(updated);
        setPlanBTarget(null);
      }
    );
  };

  // Module H: Approve Trip Extension
  const handleApproveTripExtension = (proposal: TripExtensionProposal) => {
    setDays(proposal.extendedDays);
    setGeneratedItinerary(proposal.extendedItinerary);
    if (proposal.nearbyDestination) {
      setExtraTransferINR(
        (prev) => prev + proposal.nearbyDestination!.estimatedTransferGroupINR
      );
    }
    setExtensionHistory((prev) => [
      ...(prev ?? []),
      {
        appliedAtIso: new Date().toISOString(),
        extraDays: proposal.extraDays,
        mode: proposal.mode,
        nearbyDestinationName: proposal.nearbyDestination?.destination.name,
        addedCostINR: proposal.additionalCostINR,
      },
    ]);
    setTripExtensionModalOpen(false);
    setSaveToast(
      `Extended trip to ${proposal.extendedDays} days. Remember to recheck external transport/stay providers.`
    );
  };

  // Dynamic Price Check Demonstration (truthfully tests price-drift handling without dropping choices)
  const handleRevalidatePrices = () => {
    const stayLine = costSummary.lineItems.find((l) => l.key === 'accommodation');
    if (!stayLine) return;
    const simulatedUpdated = Math.round(stayLine.groupAmountINR * 1.04);
    const notice = evaluateDynamicPriceUpdate({
      categoryLabel: stayLine.label,
      previousAmountINR: stayLine.groupAmountINR,
      updatedAmountINR: simulatedUpdated,
      currentCompleteTotalINR: costSummary.estimatedCompleteTripINR,
      approvedBudgetGroupINR,
    });
    setPriceNotice(notice);
  };

  // Optional Gemini Editorial Brief
  const handleGenerateAiBrief = async () => {
    setAiLoading(true);
    setAiError('');
    try {
      const res = await fetch('/api/ai/trip-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destinationName: `${selectedDestination.name}, ${selectedDestination.state}`,
          originCity,
          days,
          travellers,
          budgetTotalINR: approvedBudgetGroupINR,
          estimatedTotalINR: costSummary.estimatedCompleteTripINR,
          budgetStatus:
            costSummary.status === 'comfortable' ? 'within_budget' : costSummary.status,
          travelStyle,
          interests: legacyInterests,
          itineraryHighlights: activeItinerary.days.flatMap((d) =>
            d.stops.map((s) => s.title)
          ),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.brief) {
        setAiError(
          data.error ||
            'AI Editorial Brief is temporarily unavailable; deterministic budget & itinerary remain active.'
        );
      } else {
        setAiBrief(data.brief as AiEditorialBrief);
      }
    } catch {
      setAiError(
        'Could not reach AI Editorial Brief service. Deterministic budget & itinerary calculations are unaffected.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  // Save Trip (Persists full decisionSnapshot cleanly to LocalStorage & Firestore)
  const handleSaveCurrentTrip = async () => {
    setSaving(true);
    setSaveToast('');
    try {
      const nowIso = new Date().toISOString();
      const record: SavedTripRecord = {
        tripId: editingTrip?.tripId ?? `trip-${selectedDestination.id}-${Date.now()}`,
        ownerId: editingTrip?.ownerId ?? 'local-traveller',
        title:
          tripTitle.trim() ||
          `${days}-Day ${activeItinerary.destinationName} (${TRAVEL_STYLE_META[travelStyle].label})`,
        destinationId: selectedDestination.id,
        destinationName: selectedDestination.name,
        originCity,
        startDate,
        days,
        travellers,
        budgetTotal: approvedBudgetGroupINR,
        estimatedTotal: costSummary.estimatedCompleteTripINR,
        budgetStatus:
          costSummary.status === 'comfortable' ? 'within_budget' : costSummary.status,
        accommodationId: costSummary.selectedStay?.id ?? 'provisional-band',
        transportMode: toFirestoreTransportMode(selectedTransportOption.mode),
        travelStyle,
        interests: legacyInterests,
        notes: aiBrief?.editorialHeadline ?? selectedDestination.tagline,
        itinerary: activeItinerary,
        groupMemberNames: editingTrip?.groupMemberNames ?? ['Traveller 1', 'Traveller 2'],
        expenses: editingTrip?.expenses ?? [],
        status: 'planned',
        storageSource: editingTrip?.storageSource ?? 'local',
        createdAtIso: editingTrip?.createdAtIso ?? nowIso,
        updatedAtIso: nowIso,
        decisionSnapshot: {
          originalBudgetGroupINR,
          approvedBudgetGroupINR,
          budgetInputType,
          budgetExtensions,
          extendedTransportMode: selectedTransportOption.mode,
          tripDirection,
          selectedTransportId: selectedTransportOption.id,
          selectedRouteId: activeRouteOption?.id,
          selectedRouteStopIds,
          selectedOptionalExperienceIds: selectedOptionalExpIds,
          extendedInterests,
          seasonalMultiplier,
          lastGeneratedAtIso: nowIso,
          extensionHistory,
        },
      };
      await onSaveTrip(record);
      setSaveToast('Trip & approved BudgetLock record saved to My Trips.');
    } catch {
      setSaveToast('Saved locally; sign in with Google to sync across devices.');
    } finally {
      setSaving(false);
    }
  };

  const toggleExtendedInterest = (tag: ExtendedInterestTag) => {
    setExtendedInterests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const visibleDays = useMemo(() => {
    if (activeDayTab === 'all') return activeItinerary.days;
    const found = activeItinerary.days.filter((d) => d.dayNumber === activeDayTab);
    return found.length > 0 ? found : activeItinerary.days;
  }, [activeItinerary.days, activeDayTab]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 pb-20 space-y-6">
      {/* ================================================================= */}
      {/* TOP WORKSPACE HEADER & BUDGETLOCK COMMAND BAR                     */}
      {/* ================================================================= */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#E2DFD6]">
        <div>
          <p className="text-xs font-medium text-[#858C86] mb-1">
            Yatra Wise Decision Engine · {allDestinations.length} Indian Destinations · Hard BudgetLock Active
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#183B35] tracking-[-0.015em]">
            Plan, compare &amp; lock your journey
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              handleOpenExtendBudget(
                costSummary.overrunAmountINR,
                'Manual budget ceiling adjustment'
              )
            }
            className="px-3.5 py-2 border border-[#E2DFD6] bg-white text-[#183B35] text-xs font-medium rounded-lg hover:border-[#183B35]/40 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <TrendingUp className="w-3.5 h-3.5 text-[#D77B55]" />
            Extend My Budget
          </button>

          <button
            type="button"
            onClick={() => setTripExtensionModalOpen(true)}
            className="px-3.5 py-2 border border-[#183B35]/30 bg-[#EEF3EF] text-[#183B35] text-xs font-medium rounded-lg hover:bg-[#DFE9E2] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            Extend My Trip
          </button>

          <button
            type="button"
            onClick={() => setStage('bill')}
            className="px-4 py-2 bg-[#183B35] text-[#F7F6F2] text-xs font-medium rounded-lg hover:bg-[#112B26] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Receipt className="w-3.5 h-3.5 text-[#D77B55]" />
            Final Trip Bill
          </button>
        </div>
      </div>

      {/* Compact Live Budget Indicator (visible during trip selection; full financial summary lives in Final Trip Bill) */}
      {stage !== 'bill' && (
        <CompactLiveBudgetBar
          costSummary={costSummary}
          onExtendBudget={() =>
            handleOpenExtendBudget(
              costSummary.overrunAmountINR,
              costSummary.touchesEmergencyReserve
                ? 'Protect Emergency Reserve allocation'
                : 'Manual budget ceiling adjustment'
            )
          }
          onOpenFinalBill={() => setStage('bill')}
          showFinalBillShortcut={stage === 'dates_stay' || stage === 'transport'}
        />
      )}

      {/* ================================================================= */}
      {/* CORE TRIP INPUTS & COLLAPSIBLE FILTERS (SHARED ACROSS ALL STAGES) */}
      {/* ================================================================= */}
      <section className="bg-white border border-[#E2DFD6] rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-2">
            <label
              htmlFor="planner-origin"
              className="block text-xs font-medium text-[#5A635E] mb-1"
            >
              Starting location
            </label>
            <select
              id="planner-origin"
              value={originCity}
              onChange={(e) => setOriginCity(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg focus:outline-none focus:border-[#183B35]"
            >
              {ORIGIN_CITIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="planner-destination"
              className="block text-xs font-medium text-[#5A635E] mb-1"
            >
              Active destination ({allDestinations.length} places)
            </label>
            <select
              id="planner-destination"
              value={selectedDestination.id}
              onChange={(e) => {
                setDestinationId(e.target.value);
                setAccommodationId(undefined);
                setSelectedRouteId('');
                setSelectedRouteStopIds([]);
                setSelectedOptionalExpIds([]);
                setExtraTransferINR(0);
                setGeneratedItinerary(null);
                setLastGeneratedSignature('');
                setAiBrief(null);
              }}
              className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg focus:outline-none focus:border-[#183B35]"
            >
              {allDestinations.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}, {d.state}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="planner-budget" className="text-xs font-medium text-[#5A635E]">
                Original budget (₹)
              </label>
              <div className="inline-flex text-[10px] border border-[#E2DFD6] rounded-md overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    if (budgetInputType === 'per_person') {
                      setBudgetInputValue(budgetInputValue * travellers);
                      setBudgetInputType('total_group');
                    }
                  }}
                  className={`px-2 py-0.5 cursor-pointer ${
                    budgetInputType === 'total_group'
                      ? 'bg-[#183B35] text-white'
                      : 'bg-[#F7F6F2] text-[#5A635E]'
                  }`}
                >
                  Total
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (budgetInputType === 'total_group') {
                      setBudgetInputValue(Math.round(budgetInputValue / travellers));
                      setBudgetInputType('per_person');
                    }
                  }}
                  className={`px-2 py-0.5 cursor-pointer ${
                    budgetInputType === 'per_person'
                      ? 'bg-[#183B35] text-white'
                      : 'bg-[#F7F6F2] text-[#5A635E]'
                  }`}
                >
                  Per Person
                </button>
              </div>
            </div>
            <input
              id="planner-budget"
              type="number"
              min={2000}
              max={1000000}
              step={1000}
              value={budgetInputValue}
              onChange={(e) => {
                setBudgetInputValue(Math.max(1000, Number(e.target.value) || 0));
              }}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg focus:outline-none focus:border-[#183B35]"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-[#5A635E] mb-1">
              Days / Travellers
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                max={14}
                value={days}
                onChange={(e) => setDays(Math.min(14, Math.max(1, Number(e.target.value) || 1)))}
                aria-label="Number of days"
                className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
              />
              <input
                type="number"
                min={1}
                max={20}
                value={travellers}
                onChange={(e) =>
                  setTravellers(Math.min(20, Math.max(1, Number(e.target.value) || 1)))
                }
                aria-label="Number of travellers"
                className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="planner-style"
              className="block text-xs font-medium text-[#5A635E] mb-1"
            >
              Travel style
            </label>
            <select
              id="planner-style"
              value={travelStyle}
              onChange={(e) => {
                const nextStyle = e.target.value as TravelStyle;
                attemptGuardedChange(
                  `Travel style: ${TRAVEL_STYLE_META[nextStyle].label}`,
                  { travelStyle: nextStyle, accommodationId: undefined },
                  () => {
                    setTravelStyle(nextStyle);
                    setAccommodationId(undefined);
                  }
                );
              }}
              className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg focus:outline-none focus:border-[#183B35]"
            >
              {ALL_TRAVEL_STYLES.map((st) => (
                <option key={st} value={st}>
                  {TRAVEL_STYLE_META[st].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Disclosure Bar for 12 Interests, Dates, Distance Radius & Region Filter */}
        <div className="pt-3 border-t border-[#E2DFD6] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowAdvancedFilters((v) => !v)}
            aria-expanded={showAdvancedFilters}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#183B35] hover:text-[#D77B55] cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {showAdvancedFilters
              ? 'Hide interests, dates & distance filters'
              : 'Refine 12 travel interests, dates, region & max distance'}
            {showAdvancedFilters ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          <MetaLine
            items={[
              `Start: ${flexibleDates ? 'Flexible' : formatDisplayDate(startDate)}`,
              `${extendedInterests.length} interests`,
              maxDistanceKm > 0 ? `Within ${maxDistanceKm} km` : 'All distances',
              regionFilter !== 'All' ? regionFilter : 'All India',
            ]}
            className="text-xs text-[#858C86]"
          />
        </div>

        {showAdvancedFilters && (
          <div className="pt-4 border-t border-[#E2DFD6] space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label
                  htmlFor="planner-start-date"
                  className="block text-xs font-medium text-[#5A635E] mb-1"
                >
                  Departure date
                </label>
                <input
                  id="planner-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setFlexibleDates(false);
                  }}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                />
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#5A635E] mt-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={flexibleDates}
                    onChange={(e) => setFlexibleDates(e.target.checked)}
                    className="accent-[#183B35]"
                  />
                  Flexible travel dates
                </label>
              </div>

              <div>
                <label
                  htmlFor="planner-region"
                  className="block text-xs font-medium text-[#5A635E] mb-1"
                >
                  Region scope (Discovery)
                </label>
                <select
                  id="planner-region"
                  value={regionFilter}
                  onChange={(e) => setRegionFilter(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                >
                  <option value="All">All India ({allDestinations.length})</option>
                  {CATALOGUE_REGIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="planner-max-dist"
                  className="block text-xs font-medium text-[#5A635E] mb-1"
                >
                  Max distance from {originCity}
                </label>
                <select
                  id="planner-max-dist"
                  value={maxDistanceKm}
                  onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                >
                  <option value={0}>Any distance across India</option>
                  <option value={350}>Within 350 km (Weekend drive)</option>
                  <option value={650}>Within 650 km (Overnight train/bus)</option>
                  <option value={1200}>Within 1,200 km</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="planner-food-pref"
                  className="block text-xs font-medium text-[#5A635E] mb-1"
                >
                  Dining preference
                </label>
                <select
                  id="planner-food-pref"
                  value={foodPreference}
                  onChange={(e) => setFoodPreference(e.target.value as typeof foodPreference)}
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                >
                  <option value="Any">All regional cuisines</option>
                  <option value="Vegetarian">Vegetarian focus</option>
                  <option value="Local Specialties">Signature local specialties</option>
                </select>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#5A635E] mt-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enrichedOnly}
                    onChange={(e) => setEnrichedOnly(e.target.checked)}
                    className="accent-[#183B35]"
                  />
                  Deep / enriched guides only
                </label>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#5A635E] mb-2">
                Travel interests (all 12 categories)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {ALL_EXTENDED_INTERESTS.map((tag) => {
                  const active = extendedInterests.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleExtendedInterest(tag)}
                      className={`px-3 py-1.5 text-xs rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#183B35] text-white border-[#183B35]'
                          : 'bg-[#F7F6F2] text-[#5A635E] border-[#E2DFD6] hover:border-[#183B35]/35'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* 5-STAGE CONNECTED DECISION WORKFLOW TABS                          */}
      {/* ================================================================= */}
      <nav
        aria-label="Trip decision workflow stages"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
      >
        {[
          { id: 'discover' as const, label: '1. Discover & Compare', icon: Wallet },
          { id: 'transport' as const, label: '2. Transport & Scenic Routes', icon: Route },
          { id: 'dates_stay' as const, label: '3. Dates, Stay & Experiences', icon: Calendar },
          { id: 'bill' as const, label: '4. Final Trip Bill', icon: Receipt },
          { id: 'itinerary' as const, label: '5. Best-Fit Itinerary', icon: Compass },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = stage === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStage(tab.id)}
              className={`px-4 py-2.5 text-xs font-medium rounded-xl border inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#183B35] text-[#F7F6F2] border-[#183B35]'
                  : 'bg-white text-[#222A27] border-[#E2DFD6] hover:border-[#183B35]/35'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* ================================================================= */}
      {/* STAGE 1: MODULE A — DISCOVER & COMPARE DESTINATIONS               */}
      {/* ================================================================= */}
      {stage === 'discover' && (
        <DestinationComparisonPanel
          originCity={originCity}
          travellers={travellers}
          days={days}
          recommended={discoveryResult.recommended}
          allRanked={discoveryResult.allRanked}
          selectedDestinationId={selectedDestination.id}
          compareIds={compareIds}
          onToggleCompare={handleToggleCompare}
          onClearCompare={() => setCompareIds([])}
          onSelectDestination={handleSelectRecommendedDestination}
          onOpenDestinationGuide={onOpenDestination}
        />
      )}

      {/* ================================================================= */}
      {/* STAGE 2: MODULE B (TRANSPORT) + MODULE C (SCENIC ROUTES)          */}
      {/* ================================================================= */}
      {stage === 'transport' && (
        <div className="space-y-6">
          <TransportComparisonPanel
            comparison={transportComparison}
            selectedMode={selectedTransportOption.mode}
            tripDirection={tripDirection}
            onChangeDirection={(dir) => setTripDirection(dir)}
            onRequestSelectTransport={handleRequestSelectTransport}
            checkIfOptionExceedsBudget={(option) => {
              const check = evaluateBudgetLock({
                proposedLabel: option.modeLabel,
                currentSummary: costSummary,
                proposedInput: { ...completeCostInput, selectedTransportOption: option },
              });
              return {
                exceeds: !check.allowed,
                overrunINR: check.additionalAmountRequiredINR,
              };
            }}
          />

          <ScenicRoutePanel
            originCity={originCity}
            destinationName={selectedDestination.name}
            transportMode={selectedTransportOption.mode}
            travellers={travellers}
            routePreference={routePreference}
            onChangePreference={setRoutePreference}
            routes={routeAlternatives}
            selectedRouteId={activeRouteOption?.id ?? ''}
            selectedStopIds={selectedRouteStopIds}
            onRequestSelectRoute={handleRequestSelectRoute}
            onRequestToggleStop={handleRequestToggleStop}
            onOpenInteractiveMap={() =>
              onOpenMapWithItinerary(selectedDestination.id, activeItinerary)
            }
            checkRouteExceedsBudget={(route, stopIds) => {
              const check = evaluateBudgetLock({
                proposedLabel: route.title,
                currentSummary: costSummary,
                proposedInput: {
                  ...completeCostInput,
                  selectedRouteOption: route,
                  selectedRouteStopIds: stopIds,
                },
              });
              return {
                exceeds: !check.allowed,
                overrunINR: check.additionalAmountRequiredINR,
              };
            }}
          />

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setStage('dates_stay')}
              className="px-5 py-2.5 bg-[#183B35] text-[#F7F6F2] text-xs font-medium rounded-xl hover:bg-[#112B26] inline-flex items-center gap-2 cursor-pointer"
            >
              Next: Dates, Stay &amp; Experiences
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* STAGE 3: MODULE D (SMART DATES) + STAY & OPTIONAL EXPERIENCES     */}
      {/* ================================================================= */}
      {stage === 'dates_stay' && (
        <div className="space-y-6">
          <DateAdvisorPanel
            advisor={dateAdvisor}
            onRequestApplyWindow={handleRequestApplyDateWindow}
            checkWindowExceedsBudget={(win) => {
              const check = evaluateBudgetLock({
                proposedLabel: win.label,
                currentSummary: costSummary,
                proposedInput: {
                  ...completeCostInput,
                  seasonalPriceMultiplier: win.priceMultiplier,
                },
              });
              return {
                exceeds: !check.allowed,
                overrunINR: check.additionalAmountRequiredINR,
              };
            }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Accommodation Selector (BudgetLock Gated) */}
            <section className="lg:col-span-6 bg-white border border-[#E2DFD6] rounded-xl p-5 sm:p-6 space-y-4">
              <div>
                <p className="text-xs font-medium text-[#858C86]">
                  Accommodation Selection · {costSummary.nights} night(s)
                </p>
                <h2 className="font-serif text-2xl text-[#183B35] mt-0.5">
                  Choose stay in {selectedDestination.name}
                </h2>
              </div>

              {selectedDestination.stays.length === 0 ? (
                <div className="p-4 bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg text-xs text-[#5A635E] leading-relaxed">
                  <strong>Provisional Level 1 Band:</strong> Named properties are not yet catalogued for {selectedDestination.name}. Cost uses an honest regional {TRAVEL_STYLE_META[travelStyle].label.toLowerCase()} tariff band without fabricating hotel names.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {selectedDestination.stays.map((stay) => {
                    const isSelected = costSummary.selectedStay?.id === stay.id;
                    const check = evaluateBudgetLock({
                      proposedLabel: stay.name,
                      currentSummary: costSummary,
                      proposedInput: { ...completeCostInput, accommodationId: stay.id },
                    });

                    return (
                      <div
                        key={stay.id}
                        className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isSelected
                            ? 'bg-[#EEF3EF]/60 border-[#183B35]'
                            : 'bg-[#F7F6F2] border-[#E2DFD6]'
                        }`}
                      >
                        <div className="space-y-0.5 text-xs">
                          <p className="font-semibold text-sm text-[#183B35]">{stay.name}</p>
                          <p className="text-[#5A635E]">
                            {stay.category} · {stay.area} · {stay.sourceName}
                          </p>
                          <p className="font-mono text-[#183B35]">
                            ~₹{stay.pricePerNightINR.toLocaleString('en-IN')}/
                            {stay.category === 'Hostel' || stay.category === 'Dormitory'
                              ? 'bed'
                              : 'room'}
                            /night
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRequestStayChange(stay.id)}
                          className={`px-3.5 py-2 text-xs font-medium rounded-lg shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                            isSelected
                              ? 'bg-[#183B35] text-white'
                              : !check.allowed
                                ? 'bg-[#FDF6F3] text-[#94391D] border border-[#D77B55]/45 hover:bg-[#FAE9E1]'
                                : 'bg-white border border-[#E2DFD6] text-[#183B35] hover:border-[#183B35]/40'
                          }`}
                        >
                          {isSelected ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Selected
                            </>
                          ) : !check.allowed ? (
                            <>
                              <Lock className="w-3.5 h-3.5" />
                              Over Budget (+₹{check.additionalAmountRequiredINR.toLocaleString('en-IN')})
                            </>
                          ) : (
                            'Select Stay'
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Optional Experiences (BudgetLock Gated) */}
            <section className="lg:col-span-6 bg-white border border-[#E2DFD6] rounded-xl p-5 sm:p-6 space-y-4">
              <div>
                <p className="text-xs font-medium text-[#858C86]">
                  Optional Experiences &amp; Tours · Per-Person / Per-Group Clarity
                </p>
                <h2 className="font-serif text-2xl text-[#183B35] mt-0.5">
                  Optional add-ons
                </h2>
              </div>

              <div className="space-y-2.5">
                {destinationOptionalExperiences.map((exp) => {
                  const isAdded = selectedOptionalExpIds.includes(exp.id);
                  const totalGroupExp =
                    exp.pricingBasis === 'per_person' ? exp.unitCostINR * travellers : exp.unitCostINR;
                  const check = isAdded
                    ? { allowed: true, additionalAmountRequiredINR: 0 }
                    : evaluateBudgetLock({
                        proposedLabel: exp.title,
                        currentSummary: costSummary,
                        proposedInput: {
                          ...completeCostInput,
                          selectedOptionalExperiences: [...selectedOptionalExperiences, exp],
                        },
                      });

                  return (
                    <div
                      key={exp.id}
                      className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isAdded
                          ? 'bg-[#EEF3EF]/60 border-[#183B35]'
                          : 'bg-[#F7F6F2] border-[#E2DFD6]'
                      }`}
                    >
                      <div className="space-y-0.5 text-xs">
                        <p className="font-semibold text-sm text-[#183B35]">{exp.title}</p>
                        <p className="text-[#5A635E]">
                          {exp.category} · {exp.durationLabel} · {exp.note}
                        </p>
                        <p className="font-mono text-[#183B35]">
                          ₹{totalGroupExp.toLocaleString('en-IN')} group (
                          {exp.pricingBasis === 'per_person'
                            ? `₹${exp.unitCostINR}/person`
                            : 'per group'}
                          )
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRequestToggleOptionalExp(exp)}
                        className={`px-3.5 py-2 text-xs font-medium rounded-lg shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                          isAdded
                            ? 'bg-[#183B35] text-white'
                            : !check.allowed
                              ? 'bg-[#FDF6F3] text-[#94391D] border border-[#D77B55]/45 hover:bg-[#FAE9E1]'
                              : 'bg-white border border-[#E2DFD6] text-[#183B35] hover:border-[#183B35]/40'
                        }`}
                      >
                        {isAdded ? (
                          'Added (Remove)'
                        ) : !check.allowed ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            Locked (+₹{check.additionalAmountRequiredINR.toLocaleString('en-IN')})
                          </>
                        ) : (
                          'Add Experience'
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Forward Progression Strip to Final Trip Bill Stage */}
          <div className="bg-white border border-[#E2DFD6] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#858C86]">Ready for Final Trip Summary</p>
              <p className="text-sm font-semibold text-[#183B35] mt-0.5">
                Review your complete itemized trip bill and BudgetLock verification
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStage('bill')}
              className="px-5 py-2.5 bg-[#183B35] text-[#F7F6F2] text-xs font-semibold rounded-xl hover:bg-[#112B26] inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              <Receipt className="w-4 h-4 text-[#D77B55]" />
              Continue to Final Trip Bill
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* STAGE 4: YATRA WISE — INTERACTIVE 3D THERMAL TRAVEL LEDGER        */}
      {/* ================================================================= */}
      {stage === 'bill' && (
        <TripBillReceiptStage
          receipt={tripReceiptModel}
          destination={selectedDestination}
          completeCostInput={completeCostInput}
          costSummary={costSummary}
          transportComparison={transportComparison}
          routeAlternatives={routeAlternatives}
          activeRouteOption={activeRouteOption}
          selectedRouteStopIds={selectedRouteStopIds}
          destinationOptionalExperiences={destinationOptionalExperiences}
          selectedOptionalExpIds={selectedOptionalExpIds}
          travelStyle={travelStyle}
          tripDirection={tripDirection}
          foodPreference={foodPreference}
          saving={saving}
          saveToast={saveToast}
          onGenerateBestFitItinerary={handleGenerateBestFitItinerary}
          onEditSelections={(target = 'dates_stay') => setStage(target)}
          onSaveTrip={handleSaveCurrentTrip}
          onExtendBudget={() =>
            handleOpenExtendBudget(
              costSummary.overrunAmountINR,
              costSummary.touchesEmergencyReserve
                ? 'Protect Emergency Reserve allocation'
                : 'Approve budget extension to unlock Final Trip Bill'
            )
          }
          onOpenExtendTrip={() => setTripExtensionModalOpen(true)}
          onSelectTransport={handleRequestSelectTransport}
          onChangeTripDirection={handleRequestTripDirectionChange}
          onSelectStay={handleRequestStayChange}
          onChangeTravelStyle={handleRequestTravelStyleChange}
          onChangeFoodPreference={setFoodPreference}
          onSelectRoute={handleRequestSelectRoute}
          onToggleRouteStop={handleRequestToggleStop}
          onToggleOptionalExp={handleRequestToggleOptionalExp}
          onRestoreSnapshot={handleRestoreLedgerSnapshot}
        />
      )}

      {/* ================================================================= */}
      {/* STAGE 5: MODULE E (10-CATEGORY COST) + MODULE G (ITINERARY) + H   */}
      {/* ================================================================= */}
      {stage === 'itinerary' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
          {/* Left 5 Cols: Complete 10-Category Breakdown + Budget Extension History + Save */}
          <div className="lg:col-span-5 space-y-6">
            <section className="bg-white border border-[#E2DFD6] rounded-xl p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E2DFD6]">
                <div>
                  <p className="text-xs font-medium text-[#858C86]">
                    Module E · Complete 10-Category Cost Breakdown
                  </p>
                  <h2 className="font-serif text-2xl text-[#183B35] mt-0.5">
                    {selectedDestination.name} financial plan
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleRevalidatePrices}
                  className="text-[11px] font-medium text-[#183B35] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  Recheck estimates
                </button>
              </div>

              {priceNotice && (
                <div
                  className={`p-3.5 rounded-lg border text-xs leading-relaxed flex items-start justify-between gap-2 ${
                    priceNotice.exceedsApprovedBudget
                      ? 'bg-[#FDF6F3] border-[#D77B55]/40 text-[#7C2E14]'
                      : 'bg-[#EEF3EF] border-[#183B35]/20 text-[#183B35]'
                  }`}
                >
                  <p>{priceNotice.note}</p>
                  <button
                    type="button"
                    onClick={() => setPriceNotice(null)}
                    aria-label="Dismiss price notice"
                    className="p-0.5 shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* 10 Transparent Line Items */}
              <div className="divide-y divide-[#E2DFD6]">
                {costSummary.lineItems.map((item, idx) => (
                  <div
                    key={item.key}
                    className={`py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3 text-xs ${
                      item.isProtectedReserve ? 'bg-[#FAF9F6] -mx-2 px-2 rounded-lg' : ''
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`w-2.5 h-2.5 rounded-xs shrink-0 mt-1 ${
                          COST_SEGMENT_COLORS[idx % COST_SEGMENT_COLORS.length]
                        }`}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-medium text-[#222A27]">{item.label}</p>
                        <p className="text-[11px] text-[#5A635E] mt-0.5">{item.formulaDetail}</p>
                        <p className="text-[10px] text-[#858C86] mt-0.5">
                          {item.priceMeta.label} · {item.priceMeta.sourceName}
                        </p>
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <p className="font-semibold text-[#183B35]">
                        ₹{item.groupAmountINR.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[10px] text-[#858C86]">
                        ₹{item.perPersonAmountINR.toLocaleString('en-IN')}/pax
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Approved Budget Extension Audit Trail */}
              {budgetExtensions.length > 0 && (
                <div className="pt-4 border-t border-[#E2DFD6] space-y-2">
                  <p className="text-xs font-medium text-[#183B35] flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" />
                    Approved Budget Extensions (Original ₹
                    {costSummary.originalBudgetGroupINR.toLocaleString('en-IN')} + ₹
                    {costSummary.budgetExtensionsTotalINR.toLocaleString('en-IN')} = ₹
                    {costSummary.approvedBudgetGroupINR.toLocaleString('en-IN')})
                  </p>
                  <div className="space-y-1.5">
                    {budgetExtensions.map((ext) => (
                      <div
                        key={ext.id}
                        className="p-2.5 bg-[#F7F6F2] rounded-lg flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="text-[#222A27]">{ext.reason}</span>
                        <span className="font-mono font-semibold text-[#183B35] tabular-nums shrink-0">
                          +₹{ext.additionalAmountINR.toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-[11px] text-[#5A635E] bg-[#F7F6F2] p-3 rounded-lg leading-relaxed">
                <Info className="w-3.5 h-3.5 inline mr-1 -mt-0.5 text-[#183B35]" />
                {costSummary.estimateConfidenceNote} Yatra Wise does not process payments or bookings; verify live tariffs on provider portals.
              </p>
            </section>

            {/* Save, Map & Extend Trip Actions */}
            <section className="bg-white border border-[#E2DFD6] rounded-xl p-5 sm:p-6 space-y-4">
              <h3 className="font-serif text-2xl text-[#183B35]">Save, extend &amp; navigate</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={tripTitle}
                  onChange={(e) => setTripTitle(e.target.value)}
                  placeholder={`${days}-Day ${activeItinerary.destinationName}`}
                  aria-label="Trip title"
                  className="px-3.5 py-2 text-sm bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                />
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setFlexibleDates(false);
                  }}
                  aria-label="Trip start date"
                  className="px-3.5 py-2 text-sm font-mono bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                />
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveCurrentTrip}
                  className="flex-1 py-2.5 px-4 bg-[#183B35] text-white text-xs font-medium rounded-lg hover:bg-[#112B26] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <BookmarkCheck className="w-4 h-4" />
                  {saving ? 'Saving…' : 'Save to My Trips'}
                </button>

                <button
                  type="button"
                  onClick={() => setTripExtensionModalOpen(true)}
                  className="px-4 py-2.5 bg-[#EEF3EF] border border-[#183B35]/30 text-[#183B35] text-xs font-medium rounded-lg hover:bg-[#DFE9E2] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CalendarPlus className="w-4 h-4" />
                  Extend My Trip
                </button>

                <button
                  type="button"
                  onClick={() => onOpenMapWithItinerary(selectedDestination.id, activeItinerary)}
                  className="px-4 py-2.5 border border-[#E2DFD6] bg-[#F7F6F2] text-[#183B35] text-xs font-medium rounded-lg hover:border-[#183B35]/35 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MapPin className="w-4 h-4" />
                  Map
                </button>
              </div>

              {saveToast && (
                <p className="text-xs text-[#183B35] bg-[#EEF3EF] px-3.5 py-2.5 rounded-lg">
                  {saveToast}
                </p>
              )}
            </section>
          </div>

          {/* Right 7 Cols: Module G Best-Fit Itinerary & AI Editorial Brief */}
          <div className="lg:col-span-7 space-y-6">
            {itineraryNeedsRefresh && (
              <div className="p-4 bg-[#FBF7EE] border border-[#C99B57]/40 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#6F4B15]">
                <p className="leading-relaxed">
                  <strong>Trip inputs updated:</strong> Budget totals recalculated immediately. Click <strong>Generate My Best-Fit Itinerary</strong> when ready to rebuild the day-by-day schedule around your updated choices.
                </p>
                <button
                  type="button"
                  onClick={handleGenerateBestFitItinerary}
                  className="shrink-0 px-3.5 py-2 bg-[#183B35] text-white font-medium rounded-lg hover:bg-[#112B26] cursor-pointer"
                >
                  Generate My Best-Fit Itinerary
                </button>
              </div>
            )}

            <section className="bg-white border border-[#E2DFD6] rounded-xl overflow-hidden">
              {/* Destination Visual Header */}
              <div className="grid grid-cols-1 sm:grid-cols-12 border-b border-[#E2DFD6]">
                <div className="sm:col-span-4 aspect-[16/9] sm:aspect-auto">
                  <DestinationPhoto
                    destination={selectedDestination}
                    className="w-full h-full min-h-[150px]"
                  />
                </div>
                <div className="sm:col-span-8 p-5 flex flex-col justify-between gap-3">
                  <div>
                    <MetaLine
                      items={[
                        `${days} days`,
                        `${travellers} traveller${travellers > 1 ? 's' : ''}`,
                        selectedTransportOption.modeLabel,
                        TRAVEL_STYLE_META[travelStyle].label,
                        foodPreference !== 'Any' ? foodPreference : null,
                      ]}
                      className="text-xs text-[#858C86] mb-1"
                    />
                    <h2 className="font-serif text-2xl sm:text-3xl text-[#183B35]">
                      {days}-Day {activeItinerary.destinationName} Itinerary
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <button
                      type="button"
                      onClick={handleGenerateBestFitItinerary}
                      className="px-3.5 py-1.5 bg-[#183B35] text-white font-medium rounded-lg hover:bg-[#112B26] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#D77B55]" />
                      Generate My Best-Fit Itinerary
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDestination(selectedDestination.id)}
                      className="font-medium text-[#183B35] hover:underline underline-offset-4 cursor-pointer"
                    >
                      Open destination guide →
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-6 space-y-6">
                {/* Day Tabs */}
                {activeItinerary.days.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                    <button
                      type="button"
                      onClick={() => setActiveDayTab('all')}
                      className={`px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer ${
                        activeDayTab === 'all'
                          ? 'bg-[#183B35] text-white'
                          : 'bg-[#F7F6F2] text-[#5A635E] hover:text-[#183B35]'
                      }`}
                    >
                      All {activeItinerary.days.length} days
                    </button>
                    {activeItinerary.days.map((d) => (
                      <button
                        key={d.dayNumber}
                        type="button"
                        onClick={() => setActiveDayTab(d.dayNumber)}
                        className={`px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer ${
                          activeDayTab === d.dayNumber
                            ? 'bg-[#183B35] text-white'
                            : 'bg-[#F7F6F2] text-[#5A635E] hover:text-[#183B35]'
                        }`}
                      >
                        Day {d.dayNumber}
                      </button>
                    ))}
                  </div>
                )}

                {activeItinerary.isProvisionalOutline && (
                  <div className="p-4 bg-[#FBF7EE] border border-[#C99B57]/35 rounded-xl text-xs text-[#6F4B15] leading-relaxed">
                    <strong>Provisional Level 1 Outline:</strong> {selectedDestination.name} is verified in the India catalogue while itemized monument hours are pending deep research. Yatra Wise never invents fake stops.
                  </div>
                )}

                {/* Vertical Day-by-Day Timeline */}
                <div className="space-y-7">
                  {visibleDays.map((day) => (
                    <div key={day.dayNumber} className="space-y-3.5">
                      <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-[#E2DFD6]">
                        <h3 className="font-serif text-2xl text-[#183B35]">
                          Day {day.dayNumber} · {day.theme}
                        </h3>
                        <span className="font-mono text-xs tabular-nums text-[#858C86]">
                          {day.totalDistanceKm > 0
                            ? `~${day.totalDistanceKm} km local`
                            : 'Flexible pace'}
                        </span>
                      </div>

                      <div className="space-y-3">
                        {day.stops.map((stop) => (
                          <div
                            key={stop.id}
                            className="p-4 bg-[#F7F6F2] border border-[#E2DFD6] rounded-xl flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                          >
                            <div className="space-y-1">
                              <MetaLine
                                items={[
                                  `${stop.startTime}–${stop.endTime}`,
                                  stop.slot,
                                  stop.category,
                                  stop.travelMinutesFromPrev > 0
                                    ? `~${stop.travelMinutesFromPrev} min (${stop.travelFromPrevKm} km)`
                                    : null,
                                ]}
                                className="text-[11px] font-mono tabular-nums text-[#5A635E]"
                              />
                              <h4 className="font-semibold text-base text-[#183B35]">
                                {stop.title}
                              </h4>
                              <p className="text-xs text-[#858C86]">{stop.area}</p>
                              <p className="text-xs text-[#222A27]/85 leading-relaxed">
                                {stop.notes}
                              </p>
                            </div>

                            <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                              <span className="font-mono text-xs font-semibold tabular-nums text-[#183B35]">
                                {stop.totalCostINR === 0
                                  ? 'Free / Est.'
                                  : `~₹${stop.totalCostINR.toLocaleString('en-IN')}`}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {stop.type === 'attraction' &&
                                  !activeItinerary.isProvisionalOutline &&
                                  !stop.id.startsWith('day-1-enroute-') && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleOpenPlanB(stop.id, stop.placeId, stop.title)
                                      }
                                      className="px-2.5 py-1 text-[11px] font-medium text-[#183B35] bg-white border border-[#E2DFD6] rounded-md hover:border-[#183B35]/40 cursor-pointer"
                                    >
                                      Plan B Swap
                                    </button>
                                  )}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveStop(stop.id)}
                                  aria-label={`Remove ${stop.title}`}
                                  className="p-1.5 text-[#858C86] hover:text-[#94391D] rounded-md cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Validation Checks */}
                {activeItinerary.validationChecks.length > 0 && (
                  <div className="pt-4 border-t border-[#E2DFD6] space-y-1.5 text-xs text-[#5A635E]">
                    <p className="font-medium text-[#183B35]">Schedule &amp; Budget Verification</p>
                    {activeItinerary.validationChecks.map((check, i) => (
                      <p key={i} className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#183B35] shrink-0 mt-0.5" />
                        <span>{check}</span>
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Optional AI Editorial Brief */}
            <section className="bg-white border border-[#E2DFD6] rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#858C86]">
                    Optional Editorial Summary · Grounded in Your Approved Choices
                  </p>
                  <h3 className="font-serif text-2xl text-[#183B35] mt-0.5">
                    Trip narrative &amp; etiquette notes
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={handleGenerateAiBrief}
                  className="px-4 py-2 border border-[#183B35] text-[#183B35] text-xs font-medium rounded-lg hover:bg-[#183B35] hover:text-white transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {aiLoading ? 'Drafting brief…' : 'Draft Editorial Brief'}
                </button>
              </div>

              {aiError && (
                <p className="text-xs text-[#94391D] bg-[#FDF6F3] border border-[#D77B55]/35 p-3 rounded-lg">
                  {aiError}
                </p>
              )}

              {aiBrief && (
                <div className="p-4 bg-[#F7F6F2] border border-[#E2DFD6] rounded-xl space-y-3 text-xs leading-relaxed">
                  <h4 className="font-serif text-xl text-[#183B35]">{aiBrief.editorialHeadline}</h4>
                  <p className="text-[#222A27]">{aiBrief.whyItFits}</p>
                  <p className="text-[#183B35]">
                    <strong>Budget wisdom:</strong> {aiBrief.budgetWisdom}
                  </p>
                  <p className="text-[#5A635E]">
                    <strong>Plan B note:</strong> {aiBrief.planBAdvice}
                  </p>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* PLAN B SWAP MODAL                                                 */}
      {/* ================================================================= */}
      {planBTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="planb-modal-title"
            className="fixed inset-0 z-[65] bg-[#183B35]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <div className="w-full max-w-lg bg-white border border-[#E2DFD6] rounded-xl shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[#858C86]">Dynamic Plan B Replacement</p>
                <h3 id="planb-modal-title" className="font-serif text-2xl text-[#183B35] mt-0.5">
                  Swap {planBTarget.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPlanBTarget(null)}
                aria-label="Close Plan B dialog"
                className="p-1 text-[#858C86] hover:text-[#183B35] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {planBTarget.alternatives.length === 0 ? (
              <p className="text-xs text-[#5A635E]">
                No additional unscheduled attractions are catalogued for this destination yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {planBTarget.alternatives.map((alt) => (
                  <div
                    key={alt.place.id}
                    className="p-3.5 bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#183B35]">{alt.place.name}</p>
                      <p className="text-[#5A635E] mt-0.5">{alt.reason}</p>
                      <p className="text-[11px] font-mono text-[#858C86] mt-0.5">
                        {alt.hoursLabel} ·{' '}
                        {alt.costDeltaTotalINR === 0
                          ? 'Same cost'
                          : `${alt.costDeltaTotalINR > 0 ? '+' : '−'}₹${Math.abs(alt.costDeltaTotalINR).toLocaleString('en-IN')}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleConfirmPlanBSwap(alt.place)}
                      className="px-3 py-1.5 bg-[#183B35] text-white rounded-lg hover:bg-[#112B26] shrink-0 cursor-pointer"
                    >
                      Approve Swap
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* ================================================================= */}
      {/* MODULE F: HARD BUDGETLOCK WARNING & EXTEND MY BUDGET MODALS       */}
      {/* ================================================================= */}
      <BudgetLockWarningModal
        open={Boolean(pendingLockedAction)}
        evaluation={pendingLockedAction?.evaluation ?? null}
        onClose={() => setPendingLockedAction(null)}
        onApplyAlternative={handleApplyBudgetAlternative}
        onOpenExtendBudget={(suggestedINR, triggeredLabel) => {
          const pendingApply = pendingLockedAction?.apply;
          setPendingLockedAction(null);
          handleOpenExtendBudget(suggestedINR, triggeredLabel, pendingApply);
        }}
      />

      <ExtendBudgetModal
        open={extendBudgetModalOpen}
        originalBudgetGroupINR={originalBudgetGroupINR}
        currentApprovedBudgetGroupINR={approvedBudgetGroupINR}
        currentTripTotalINR={costSummary.estimatedCompleteTripINR}
        suggestedAdditionalINR={extendSuggestedINR}
        triggeredByLabel={extendTriggeredBy}
        history={budgetExtensions}
        onClose={() => {
          setExtendBudgetModalOpen(false);
          setAfterBudgetExtensionCallback(null);
        }}
        onApproveExtension={handleApproveBudgetExtension}
      />

      {/* ================================================================= */}
      {/* MODULE H: EXTEND MY TRIP MODAL                                    */}
      {/* ================================================================= */}
      <TripExtensionModal
        open={tripExtensionModalOpen}
        baseCostInput={completeCostInput}
        originalCostSummary={costSummary}
        originalItinerary={activeItinerary}
        startDate={startDate}
        onClose={() => setTripExtensionModalOpen(false)}
        onApproveExtension={handleApproveTripExtension}
        onRequestExtendBudget={(requiredINR, label) => {
          handleOpenExtendBudget(requiredINR, label);
        }}
      />
    </div>
  );
}

import type { User } from 'firebase/auth';
import {
  Activity,
  AlertCircle,
  Bookmark,
  CalendarPlus,
  CheckCircle2,
  Compass,
  Database,
  ExternalLink,
  Plus,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { INDIA_STATES, INDIA_UNION_TERRITORIES } from '../data/indiaRegionsAndStates';
import {
  CATALOGUE_CATEGORIES,
  addDestinationRecord,
  getAllDestinations,
  getCustomAddedDestinations,
  getDestinationById,
  importDestinationRecords,
  parseCsvToImportRecords,
  validateDestinationImport,
} from '../services/catalogueService';
import { getSeasonalMultiplierForDate } from '../services/dateAdvisorService';
import { compareTransportOptions } from '../services/transportComparisonService';
import {
  calculateCompleteTripCost,
  createBudgetExtensionEntry,
} from '../services/tripCostAndBudgetLockService';
import {
  CompleteTripCostInput,
  DestinationCategory,
  DestinationImportRecord,
  ImportValidationResult,
  SavedTripRecord,
  TripExpenseRecord,
  TripExtensionProposal,
} from '../types/travel';
import { ExtendBudgetModal } from './planner/BudgetLockModals';
import TripExtensionModal from './planner/TripExtensionModal';
import { DestinationPhoto, MetaLine } from './ui/EditorialPrimitives';
import VideoIntelligenceAdminPanel from './VideoIntelligenceAdminPanel';

interface MyTripsAndAdminViewProps {
  user: User | null;
  savedTrips: SavedTripRecord[];
  onOpenAuthModal: () => void;
  onEditTrip: (trip: SavedTripRecord) => void;
  onDeleteTrip: (tripId: string) => Promise<void>;
  onUpdateTrip: (trip: SavedTripRecord) => Promise<void>;
  onOpenDestination: (destinationId: string) => void;
  onStartPlanner: () => void;
  onCatalogueChanged: () => void;
}

const SAMPLE_CSV = `destination_id,destination_name,state_or_ut_id,destination_category,short_description,latitude,longitude,search_aliases,source_name,source_url
mp-orchha,Orchha,state-mp,Heritage & Culture,Bundela riverfront sandstone palaces and Betwa cenotaphs in Niwari district.,25.3519,78.6419,Bundelkhand|Betwa,MP Tourism,https://www.mptourism.com/`;

export default function MyTripsAndAdminView({
  user,
  savedTrips,
  onOpenAuthModal,
  onEditTrip,
  onDeleteTrip,
  onUpdateTrip,
  onOpenDestination,
  onStartPlanner,
  onCatalogueChanged,
}: MyTripsAndAdminViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<'trips' | 'catalogue' | 'video_intel'>('trips');
  const [selectedTripId, setSelectedTripId] = useState<string | null>(
    savedTrips[0]?.tripId ?? null
  );

  // Expense split form state
  const [expLabel, setExpLabel] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expPaidBy, setExpPaidBy] = useState('Traveller 1');

  // Single destination addition form
  const [destId, setDestId] = useState('');
  const [destName, setDestName] = useState('');
  const [parentId, setParentId] = useState('state-mp');
  const [destCategory, setDestCategory] = useState<DestinationCategory>('Heritage & Culture');
  const [shortDesc, setShortDesc] = useState('');
  const [latInput, setLatInput] = useState('');
  const [lngInput, setLngInput] = useState('');
  const [aliasesInput, setAliasesInput] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [singleResult, setSingleResult] = useState<{
    ok: boolean;
    message: string;
    errors?: string[];
  } | null>(null);

  // Bulk JSON / CSV import workbench
  const [importFormat, setImportFormat] = useState<'csv' | 'json'>('csv');
  const [bulkPayload, setBulkPayload] = useState(SAMPLE_CSV);
  const [bulkValidation, setBulkValidation] = useState<ImportValidationResult | null>(null);
  const [bulkStatusMsg, setBulkStatusMsg] = useState('');

  const [extendingTripId, setExtendingTripId] = useState<string | null>(null);
  const [extendBudgetContext, setExtendBudgetContext] = useState<{
    trip: SavedTripRecord;
    requiredINR: number;
    label: string;
  } | null>(null);

  const activeTrip =
    savedTrips.find((t) => t.tripId === selectedTripId) ?? savedTrips[0] ?? null;

  const extendingTrip = useMemo(
    () => savedTrips.find((t) => t.tripId === extendingTripId) ?? null,
    [savedTrips, extendingTripId]
  );

  const extendingTripContext = useMemo(() => {
    if (!extendingTrip) return null;
    const dest = getDestinationById(extendingTrip.destinationId);
    if (!dest) return null;
    const snap = extendingTrip.decisionSnapshot;
    const mode = snap?.extendedTransportMode ?? extendingTrip.transportMode;
    const dir = snap?.tripDirection ?? 'round_trip';
    const mult =
      snap?.seasonalMultiplier ??
      getSeasonalMultiplierForDate(dest, extendingTrip.startDate || '2026-12-12');
    const comp = compareTransportOptions({
      originCity: extendingTrip.originCity,
      destination: dest,
      travellers: extendingTrip.travellers,
      tripDirection: dir,
      seasonalMultiplier: mult,
      preferredMode: mode,
    });
    const chosenTransport =
      comp.options.find((o) => o.mode === mode && o.available) ??
      comp.options.find((o) => o.id === comp.bestOverallId) ??
      comp.options[0];
    const origBudget = snap?.originalBudgetGroupINR ?? extendingTrip.budgetTotal;
    const approvedBudget = snap?.approvedBudgetGroupINR ?? extendingTrip.budgetTotal;

    const baseCostInput: CompleteTripCostInput = {
      originCity: extendingTrip.originCity,
      destination: dest,
      days: extendingTrip.days,
      travellers: extendingTrip.travellers,
      originalBudgetGroupINR: origBudget,
      approvedBudgetGroupINR: approvedBudget,
      budgetInputType: snap?.budgetInputType ?? 'total_group',
      travelStyle: extendingTrip.travelStyle,
      tripDirection: dir,
      selectedTransportOption: chosenTransport,
      accommodationId:
        extendingTrip.accommodationId && extendingTrip.accommodationId !== 'provisional-band'
          ? extendingTrip.accommodationId
          : undefined,
      selectedAttractionIds:
        extendingTrip.itinerary.includedAttractionIds.length > 0
          ? extendingTrip.itinerary.includedAttractionIds
          : undefined,
      seasonalPriceMultiplier: mult,
    };
    const originalCostSummary = calculateCompleteTripCost(baseCostInput);
    return { baseCostInput, originalCostSummary };
  }, [extendingTrip]);

  const handleApproveSavedTripExtension = async (proposal: TripExtensionProposal) => {
    if (!extendingTrip) return;
    const snap = extendingTrip.decisionSnapshot;
    const updatedTrip: SavedTripRecord = {
      ...extendingTrip,
      title: proposal.nearbyDestination
        ? `${proposal.extendedDays}-Day ${proposal.baseDestination.name} + ${proposal.nearbyDestination.destination.name}`
        : `${proposal.extendedDays}-Day ${proposal.baseDestination.name} (Extended)`,
      days: proposal.extendedDays,
      estimatedTotal: proposal.extendedTotalINR,
      budgetStatus:
        proposal.extendedTotalINR > extendingTrip.budgetTotal ? 'over_budget' : 'within_budget',
      itinerary: proposal.extendedItinerary,
      decisionSnapshot: {
        originalBudgetGroupINR: snap?.originalBudgetGroupINR ?? extendingTrip.budgetTotal,
        approvedBudgetGroupINR: snap?.approvedBudgetGroupINR ?? extendingTrip.budgetTotal,
        budgetInputType: snap?.budgetInputType ?? 'total_group',
        budgetExtensions: snap?.budgetExtensions ?? [],
        extendedTransportMode: snap?.extendedTransportMode ?? extendingTrip.transportMode,
        tripDirection: snap?.tripDirection ?? 'round_trip',
        extensionHistory: [
          ...(snap?.extensionHistory ?? []),
          {
            appliedAtIso: new Date().toISOString(),
            extraDays: proposal.extraDays,
            mode: proposal.mode,
            nearbyDestinationName: proposal.nearbyDestination?.destination.name,
            addedCostINR: proposal.additionalCostINR,
          },
        ],
      },
    };
    await onUpdateTrip(updatedTrip);
    setExtendingTripId(null);
  };

  const handleApproveSavedTripBudgetExtension = async (
    additionalAmountINR: number,
    reason: string
  ) => {
    if (!extendBudgetContext) return;
    const t = extendBudgetContext.trip;
    const snap = t.decisionSnapshot;
    const prevApproved = snap?.approvedBudgetGroupINR ?? t.budgetTotal;
    const entry = createBudgetExtensionEntry({
      previousApprovedBudgetINR: prevApproved,
      additionalAmountINR,
      reason,
      triggeredByLabel: extendBudgetContext.label,
    });
    const updatedTrip: SavedTripRecord = {
      ...t,
      budgetTotal: entry.newApprovedBudgetINR,
      budgetStatus:
        t.estimatedTotal > entry.newApprovedBudgetINR ? 'over_budget' : 'within_budget',
      decisionSnapshot: {
        originalBudgetGroupINR: snap?.originalBudgetGroupINR ?? t.budgetTotal,
        approvedBudgetGroupINR: entry.newApprovedBudgetINR,
        budgetInputType: snap?.budgetInputType ?? 'total_group',
        budgetExtensions: [...(snap?.budgetExtensions ?? []), entry],
        extendedTransportMode: snap?.extendedTransportMode ?? t.transportMode,
        tripDirection: snap?.tripDirection ?? 'round_trip',
        extensionHistory: snap?.extensionHistory ?? [],
      },
    };
    await onUpdateTrip(updatedTrip);
    setExtendBudgetContext(null);
  };

  const customDestinations = useMemo(
    () => getCustomAddedDestinations(),
    [singleResult, bulkStatusMsg]
  );
  const totalCatalogueCount = useMemo(
    () => getAllDestinations().length,
    [singleResult, bulkStatusMsg]
  );

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip || !expLabel.trim() || !Number(expAmount)) return;
    const newExp: TripExpenseRecord = {
      expenseId: `exp-${Date.now()}`,
      tripId: activeTrip.tripId,
      category: 'misc',
      label: expLabel.trim(),
      amount: Math.round(Number(expAmount)),
      paidBy: expPaidBy.trim() || 'Traveller 1',
      priceSource: 'user_entered',
      createdAtIso: new Date().toISOString(),
    };
    const members = Array.from(
      new Set([...(activeTrip.groupMemberNames || []), newExp.paidBy])
    );
    await onUpdateTrip({
      ...activeTrip,
      groupMemberNames: members,
      expenses: [newExp, ...(activeTrip.expenses || [])],
    });
    setExpLabel('');
    setExpAmount('');
  };

  const splitSummary = useMemo(() => {
    if (!activeTrip || !activeTrip.expenses || activeTrip.expenses.length === 0) return null;
    const members =
      activeTrip.groupMemberNames?.length > 0
        ? activeTrip.groupMemberNames
        : Array.from(new Set(activeTrip.expenses.map((e) => e.paidBy)));
    const totalSpent = activeTrip.expenses.reduce((s, e) => s + e.amount, 0);
    const fairShare = totalSpent / Math.max(1, members.length);
    const paidByMember: Record<string, number> = {};
    members.forEach((m) => (paidByMember[m] = 0));
    activeTrip.expenses.forEach((e) => {
      paidByMember[e.paidBy] = (paidByMember[e.paidBy] || 0) + e.amount;
    });
    return {
      totalSpent,
      fairShare: Math.round(fairShare),
      balances: members.map((m) => ({
        name: m,
        paid: paidByMember[m] || 0,
        net: Math.round((paidByMember[m] || 0) - fairShare),
      })),
    };
  }, [activeTrip]);

  const handleAddSingleDestination = (e: React.FormEvent) => {
    e.preventDefault();
    const record: DestinationImportRecord = {
      destination_id: destId.trim().toLowerCase(),
      destination_name: destName.trim(),
      state_or_ut_id: parentId,
      destination_category: destCategory,
      short_description: shortDesc.trim(),
      latitude: Number(latInput),
      longitude: Number(lngInput),
      search_aliases: aliasesInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      source_name: sourceName.trim(),
      source_url: sourceUrl.trim() || undefined,
    };
    const res = addDestinationRecord(record);
    if (!res.ok) {
      setSingleResult({
        ok: false,
        message: 'Validation failed. Fix the issues below before adding.',
        errors: res.validation.errors,
      });
      return;
    }
    setSingleResult({
      ok: true,
      message: `Added "${res.destination!.name}" (${res.destination!.id}) to the live Yatra Wise India catalogue. It is now searchable, filterable, and plannable.`,
    });
    setDestId('');
    setDestName('');
    setShortDesc('');
    setLatInput('');
    setLngInput('');
    setAliasesInput('');
    setSourceName('');
    setSourceUrl('');
    onCatalogueChanged();
  };

  const parsePayloadRecords = (): { records: DestinationImportRecord[]; parseError?: string } => {
    try {
      if (importFormat === 'csv') {
        const recs = parseCsvToImportRecords(bulkPayload);
        return { records: recs };
      }
      const parsed = JSON.parse(bulkPayload);
      return { records: Array.isArray(parsed) ? parsed : [parsed] };
    } catch {
      return {
        records: [],
        parseError: `Could not parse ${importFormat.toUpperCase()} payload. Check syntax and column headers.`,
      };
    }
  };

  const handleValidateBulk = () => {
    setBulkStatusMsg('');
    const { records, parseError } = parsePayloadRecords();
    if (parseError) {
      setBulkValidation({ valid: false, errors: [parseError], warnings: [], acceptedRecords: [] });
      return;
    }
    setBulkValidation(validateDestinationImport(records));
  };

  const handleCommitBulk = () => {
    const { records, parseError } = parsePayloadRecords();
    if (parseError) {
      setBulkValidation({ valid: false, errors: [parseError], warnings: [], acceptedRecords: [] });
      return;
    }
    const res = importDestinationRecords(records);
    setBulkValidation(res.validation);
    if (res.added.length > 0) {
      setBulkStatusMsg(
        `Successfully imported ${res.added.length} destination(s) into the live nationwide catalogue.`
      );
      onCatalogueChanged();
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E2DFD6] mb-8">
        <div>
          <p className="text-xs font-medium text-[#858C86] mb-1">
            {user ? `Signed in as ${user.email}` : 'Personal Travel Journal · Browser Storage'}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#183B35]">
            {activeSubTab === 'trips'
              ? 'My saved trips'
              : activeSubTab === 'catalogue'
                ? 'Catalogue studio'
                : 'Video intelligence monitor'}
          </h1>
        </div>

        <div className="inline-flex flex-wrap p-1 bg-[#EFECE5] rounded-xl border border-[#E2DFD6] self-start md:self-auto">
          <button
            type="button"
            onClick={() => setActiveSubTab('trips')}
            className={`px-4 py-2 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'trips'
                ? 'bg-[#183B35] text-white'
                : 'text-[#222A27] hover:text-[#183B35]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            Saved Trips ({savedTrips.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('catalogue')}
            className={`px-4 py-2 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'catalogue'
                ? 'bg-[#183B35] text-white'
                : 'text-[#222A27] hover:text-[#183B35]'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            Catalogue ({totalCatalogueCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('video_intel')}
            className={`px-4 py-2 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'video_intel'
                ? 'bg-[#183B35] text-white'
                : 'text-[#222A27] hover:text-[#183B35]'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            Video Intelligence
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: SAVED TRIPS & EXPENSE SPLIT ==================== */}
      {activeSubTab === 'trips' && (
        <div className="space-y-6">
          {!user && (
            <div className="bg-white border border-[#E2DFD6] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <img
                  src="/assets/aistudio/yatra-wise-app-icon_754260be.png"
                  alt="Yatra Wise"
                  className="w-10 h-10 rounded-lg shrink-0"
                />
                <div>
                  <p className="text-sm font-semibold text-[#183B35]">
                    Sync your itineraries across devices
                  </p>
                  <p className="text-xs text-[#5A635E]">
                    Trips currently save in your local browser. Sign in with Google to store itineraries and shared expenses in Cloud Firestore.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="shrink-0 px-4 py-2.5 bg-[#183B35] text-white text-xs font-medium rounded-lg hover:bg-[#112B26] cursor-pointer"
              >
                Sign in with Google
              </button>
            </div>
          )}

          {savedTrips.length === 0 ? (
            <div className="bg-white border border-[#E2DFD6] rounded-xl p-12 text-center space-y-4">
              <Bookmark className="w-7 h-7 text-[#858C86] mx-auto" />
              <div className="space-y-1">
                <h2 className="font-serif text-3xl text-[#183B35]">No saved trips yet</h2>
                <p className="text-sm text-[#5A635E] max-w-md mx-auto leading-relaxed">
                  Build a budget-checked itinerary in the Trip Planner and save it here to track expenses, split bills with companions, and revisit routes anytime.
                </p>
              </div>
              <button
                type="button"
                onClick={onStartPlanner}
                className="px-5 py-2.5 bg-[#183B35] text-white text-xs font-medium rounded-lg hover:bg-[#112B26] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                Plan your first journey
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 space-y-4">
                {savedTrips.map((trip) => {
                  const selected = activeTrip?.tripId === trip.tripId;
                  const destObj = getDestinationById(trip.destinationId);
                  const pct = Math.min(
                    100,
                    Math.round((trip.estimatedTotal / Math.max(1, trip.budgetTotal)) * 100)
                  );
                  return (
                    <article
                      key={trip.tripId}
                      onClick={() => setSelectedTripId(trip.tripId)}
                      className={`bg-white border rounded-xl overflow-hidden cursor-pointer transition-colors grid grid-cols-1 sm:grid-cols-12 ${
                        selected
                          ? 'border-[#183B35] ring-1 ring-[#183B35]/20'
                          : 'border-[#E2DFD6] hover:border-[#183B35]/35'
                      }`}
                    >
                      {destObj && (
                        <div className="sm:col-span-4 aspect-[16/9] sm:aspect-auto">
                          <DestinationPhoto
                            destination={destObj}
                            className="w-full h-full min-h-[140px]"
                          />
                        </div>
                      )}
                      <div className={`${destObj ? 'sm:col-span-8' : 'sm:col-span-12'} p-5 flex flex-col justify-between gap-4`}>
                        <div>
                          <MetaLine
                            items={[
                              `${trip.originCity} → ${trip.destinationName}`,
                              `${trip.days} days`,
                              `${trip.travellers} traveller${trip.travellers > 1 ? 's' : ''}`,
                              trip.startDate || 'Flexible dates',
                            ]}
                            className="text-xs text-[#858C86] mb-1"
                          />
                          <h3 className="font-serif text-2xl text-[#183B35]">{trip.title}</h3>
                          <div className="mt-3 space-y-1">
                            <div className="flex justify-between text-xs font-mono tabular-nums">
                              <span className="text-[#183B35] font-semibold">
                                Est. ₹{trip.estimatedTotal.toLocaleString('en-IN')}
                              </span>
                              <span className="text-[#858C86]">
                                Ceiling ₹{trip.budgetTotal.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-[#EFECE5] rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  trip.estimatedTotal > trip.budgetTotal
                                    ? 'bg-[#D77B55]'
                                    : 'bg-[#183B35]'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-[#E2DFD6] flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="text-[#858C86] capitalize">
                            <span>
                              {trip.travelStyle} · {trip.decisionSnapshot?.extendedTransportMode ?? trip.transportMode} · {trip.status}
                            </span>
                            {trip.decisionSnapshot &&
                              trip.decisionSnapshot.approvedBudgetGroupINR >
                                trip.decisionSnapshot.originalBudgetGroupINR && (
                                <span className="block font-mono text-[10px] text-[#183B35] mt-0.5 normal-case">
                                  Budget: Original ₹
                                  {trip.decisionSnapshot.originalBudgetGroupINR.toLocaleString('en-IN')}{' '}
                                  + ₹
                                  {(
                                    trip.decisionSnapshot.approvedBudgetGroupINR -
                                    trip.decisionSnapshot.originalBudgetGroupINR
                                  ).toLocaleString('en-IN')}{' '}
                                  approved ext.
                                </span>
                              )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExtendingTripId(trip.tripId);
                              }}
                              className="px-3 py-1.5 bg-[#EEF3EF] border border-[#183B35]/30 text-[#183B35] font-medium rounded-lg hover:bg-[#DFE9E2] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CalendarPlus className="w-3.5 h-3.5" />
                              Extend My Trip
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onEditTrip(trip);
                              }}
                              className="px-3.5 py-1.5 bg-[#183B35] text-white font-medium rounded-lg hover:bg-[#112B26] cursor-pointer"
                            >
                              Open in planner
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void onDeleteTrip(trip.tripId);
                              }}
                              aria-label={`Delete ${trip.title}`}
                              className="p-2 text-[#A84F2D] hover:bg-[#FDF6F3] rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Group Travel Expense Split Ledger */}
              <aside className="lg:col-span-5">
                {activeTrip && (
                  <section className="bg-white border border-[#E2DFD6] rounded-xl p-6 space-y-5 sticky top-24">
                    <div>
                      <p className="text-xs font-medium text-[#858C86] flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5" />
                        Group Expense Ledger · {activeTrip.destinationName}
                      </p>
                      <h2 className="font-serif text-2xl text-[#183B35] mt-0.5">
                        {activeTrip.title}
                      </h2>
                    </div>

                    <form onSubmit={handleAddExpense} className="space-y-3">
                      <input
                        type="text"
                        required
                        value={expLabel}
                        onChange={(e) => setExpLabel(e.target.value)}
                        placeholder="Expense item (e.g., Train tickets, Hotel deposit)"
                        className="w-full px-3.5 py-2.5 text-xs bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                      />
                      <div className="grid grid-cols-2 gap-2.5">
                        <input
                          type="number"
                          required
                          min={1}
                          value={expAmount}
                          onChange={(e) => setExpAmount(e.target.value)}
                          placeholder="Amount (₹)"
                          className="px-3.5 py-2.5 text-xs font-mono bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                        />
                        <input
                          type="text"
                          required
                          value={expPaidBy}
                          onChange={(e) => setExpPaidBy(e.target.value)}
                          placeholder="Paid by"
                          className="px-3.5 py-2.5 text-xs bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full py-2.5 bg-[#183B35] text-white text-xs font-medium rounded-lg hover:bg-[#112B26] cursor-pointer"
                      >
                        Log shared expense
                      </button>
                    </form>

                    {splitSummary ? (
                      <div className="pt-4 border-t border-[#E2DFD6] space-y-3 text-xs">
                        <div className="flex justify-between font-mono tabular-nums">
                          <span className="text-[#5A635E]">Total logged</span>
                          <span className="font-semibold text-[#183B35]">
                            ₹{splitSummary.totalSpent.toLocaleString('en-IN')} (₹
                            {splitSummary.fairShare.toLocaleString('en-IN')}/person)
                          </span>
                        </div>
                        <div className="divide-y divide-[#E2DFD6] border-t border-[#E2DFD6]">
                          {splitSummary.balances.map((b) => (
                            <div
                              key={b.name}
                              className="py-2.5 flex justify-between font-mono tabular-nums"
                            >
                              <span className="text-[#222A27] font-sans">{b.name}</span>
                              <span
                                className={
                                  b.net >= 0 ? 'text-[#183B35] font-semibold' : 'text-[#A84F2D]'
                                }
                              >
                                {b.net >= 0
                                  ? `Gets back ₹${b.net.toLocaleString('en-IN')}`
                                  : `Owes ₹${Math.abs(b.net).toLocaleString('en-IN')}`}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[#5A635E] pt-1">
                        Log shared bookings above to calculate exact per-traveller settlements.
                      </p>
                    )}
                  </section>
                )}
              </aside>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: CATALOGUE MANAGEMENT & IMPORT WORKBENCH ==================== */}
      {activeSubTab === 'catalogue' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddSingleDestination}
            className="lg:col-span-6 bg-white border border-[#E2DFD6] rounded-xl p-6 space-y-4"
          >
            <div>
              <p className="text-xs font-medium text-[#858C86]">Dynamic Catalogue Expansion</p>
              <h2 className="font-serif text-2xl text-[#183B35] mt-0.5 flex items-center gap-2">
                <Plus className="w-5 h-5" />
                Add new Indian destination
              </h2>
              <p className="text-xs text-[#5A635E] mt-1 leading-relaxed">
                Validates ID uniqueness, state/UT relations, India coordinates, and source provenance before entering Explorer, Map, and Planner immediately.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#222A27] mb-1">
                  Destination ID *
                </label>
                <input
                  type="text"
                  required
                  value={destId}
                  onChange={(e) => setDestId(e.target.value)}
                  placeholder="e.g., mp-khajuraho"
                  className="w-full px-3 py-2 text-xs font-mono bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#222A27] mb-1">
                  Destination Name *
                </label>
                <input
                  type="text"
                  required
                  value={destName}
                  onChange={(e) => setDestName(e.target.value)}
                  placeholder="e.g., Khajuraho"
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#222A27] mb-1">
                  State or Union Territory *
                </label>
                <select
                  value={parentId}
                  onChange={(e) => setParentId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                >
                  <optgroup label="28 Indian States">
                    {INDIA_STATES.map((s) => (
                      <option key={s.stateId} value={s.stateId}>
                        {s.stateName} ({s.region})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="8 Union Territories">
                    {INDIA_UNION_TERRITORIES.map((u) => (
                      <option key={u.utId} value={u.utId}>
                        {u.utName} (UT)
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#222A27] mb-1">Category *</label>
                <select
                  value={destCategory}
                  onChange={(e) => setDestCategory(e.target.value as DestinationCategory)}
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                >
                  {CATALOGUE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#222A27] mb-1">
                Short Editorial Description *
              </label>
              <textarea
                required
                rows={2}
                value={shortDesc}
                onChange={(e) => setShortDesc(e.target.value)}
                placeholder="Verified factual summary of the destination..."
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#222A27] mb-1">
                  Latitude (6–38) *
                </label>
                <input
                  type="number"
                  step="0.0001"
                  required
                  value={latInput}
                  onChange={(e) => setLatInput(e.target.value)}
                  placeholder="24.8318"
                  className="w-full px-3 py-2 text-xs font-mono bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#222A27] mb-1">
                  Longitude (67–98) *
                </label>
                <input
                  type="number"
                  step="0.0001"
                  required
                  value={lngInput}
                  onChange={(e) => setLngInput(e.target.value)}
                  placeholder="79.9199"
                  className="w-full px-3 py-2 text-xs font-mono bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#222A27] mb-1">
                  Official Source Name *
                </label>
                <input
                  type="text"
                  required
                  value={sourceName}
                  onChange={(e) => setSourceName(e.target.value)}
                  placeholder="e.g., MP Tourism / ASI"
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#222A27] mb-1">
                  Source URL (optional)
                </label>
                <input
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://www.mptourism.com/"
                  className="w-full px-3 py-2 text-xs font-mono bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#222A27] mb-1">
                Searchable Aliases / Former Names (comma separated)
              </label>
              <input
                type="text"
                value={aliasesInput}
                onChange={(e) => setAliasesInput(e.target.value)}
                placeholder="e.g., Chandela Temples, Bundelkhand"
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-[#183B35] text-white text-xs font-medium rounded-lg hover:bg-[#112B26] cursor-pointer"
            >
              Validate &amp; add to live catalogue
            </button>

            {singleResult && (
              <div
                className={`p-3.5 rounded-lg text-xs ${
                  singleResult.ok
                    ? 'bg-[#EEF3EF] text-[#183B35] border border-[#183B35]/20'
                    : 'bg-[#FDF6F3] text-[#94391D] border border-[#D77B55]/35'
                }`}
              >
                <p className="font-semibold">{singleResult.message}</p>
                {singleResult.errors?.map((err, i) => (
                  <p key={i} className="mt-1">
                    · {err}
                  </p>
                ))}
              </div>
            )}
          </form>

          <div className="lg:col-span-6 space-y-6">
            <section className="bg-white border border-[#E2DFD6] rounded-xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-[#858C86]">Batch Import Pipeline</p>
                  <h2 className="font-serif text-2xl text-[#183B35] mt-0.5 flex items-center gap-2">
                    <Upload className="w-5 h-5" />
                    CSV / JSON validator
                  </h2>
                </div>
                <div className="inline-flex border border-[#E2DFD6] rounded-lg overflow-hidden text-xs">
                  <button
                    type="button"
                    onClick={() => setImportFormat('csv')}
                    className={`px-3 py-1.5 font-mono cursor-pointer ${
                      importFormat === 'csv' ? 'bg-[#183B35] text-white' : 'bg-[#F7F6F2]'
                    }`}
                  >
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportFormat('json')}
                    className={`px-3 py-1.5 font-mono cursor-pointer ${
                      importFormat === 'json' ? 'bg-[#183B35] text-white' : 'bg-[#F7F6F2]'
                    }`}
                  >
                    JSON
                  </button>
                </div>
              </div>

              <textarea
                rows={6}
                value={bulkPayload}
                onChange={(e) => setBulkPayload(e.target.value)}
                className="w-full p-3 text-xs font-mono bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg focus:outline-none focus:border-[#183B35]"
              />

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleValidateBulk}
                  className="px-4 py-2 border border-[#E2DFD6] text-[#183B35] text-xs font-medium rounded-lg hover:bg-[#EEF3EF] cursor-pointer"
                >
                  Run validation check
                </button>
                <button
                  type="button"
                  onClick={handleCommitBulk}
                  className="px-4 py-2 bg-[#183B35] text-white text-xs font-medium rounded-lg hover:bg-[#112B26] cursor-pointer"
                >
                  Import validated records
                </button>
              </div>

              {bulkValidation && (
                <div
                  className={`p-3.5 rounded-lg text-xs space-y-1 ${
                    bulkValidation.valid
                      ? 'bg-[#EEF3EF] border border-[#183B35]/20 text-[#183B35]'
                      : 'bg-[#FDF6F3] border border-[#D77B55]/35 text-[#94391D]'
                  }`}
                >
                  <p className="font-semibold flex items-center gap-1.5">
                    {bulkValidation.valid ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <AlertCircle className="w-4 h-4" />
                    )}
                    {bulkValidation.valid
                      ? `Validation passed (${bulkValidation.acceptedRecords.length} record ready)`
                      : `Validation blocked (${bulkValidation.errors.length} error(s))`}
                  </p>
                  {bulkValidation.errors.map((err, i) => (
                    <p key={i}>· {err}</p>
                  ))}
                  {bulkValidation.warnings.map((w, i) => (
                    <p key={i} className="text-[#8C531E]">
                      Warning: {w}
                    </p>
                  ))}
                </div>
              )}

              {bulkStatusMsg && (
                <p className="text-xs text-[#183B35] font-medium bg-[#EEF3EF] p-3 rounded-lg">
                  {bulkStatusMsg}
                </p>
              )}
            </section>

            <section className="bg-white border border-[#E2DFD6] rounded-xl p-6">
              <h3 className="font-serif text-xl text-[#183B35] mb-2">
                Added destinations ({customDestinations.length})
              </h3>
              {customDestinations.length === 0 ? (
                <p className="text-xs text-[#5A635E]">
                  Base nationwide catalogue currently holds 108 destinations (84 state + 24 Union Territory). Any validated destination added above appears here immediately.
                </p>
              ) : (
                <ul className="divide-y divide-[#E2DFD6]">
                  {customDestinations.map((d) => (
                    <li
                      key={d.id}
                      className="py-3 flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#183B35]">{d.name}</p>
                        <p className="font-mono text-[11px] text-[#858C86]">
                          {d.id} · {d.state} · {d.completeness.percentage}%
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenDestination(d.id)}
                        className="inline-flex items-center gap-1 text-[#183B35] font-medium hover:underline cursor-pointer"
                      >
                        Open
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: YOUTUBE + GEMINI VIDEO INTELLIGENCE MONITOR ==================== */}
      {activeSubTab === 'video_intel' && (
        <VideoIntelligenceAdminPanel onOpenDestination={onOpenDestination} />
      )}
      {/* Saved Trip Extension Modal (Module H) */}
      {extendingTrip && extendingTripContext && (
        <TripExtensionModal
          open={Boolean(extendingTrip)}
          baseCostInput={extendingTripContext.baseCostInput}
          originalCostSummary={extendingTripContext.originalCostSummary}
          originalItinerary={extendingTrip.itinerary}
          startDate={extendingTrip.startDate || '2026-12-12'}
          onClose={() => setExtendingTripId(null)}
          onApproveExtension={(proposal) => void handleApproveSavedTripExtension(proposal)}
          onRequestExtendBudget={(requiredINR, label) => {
            setExtendBudgetContext({
              trip: extendingTrip,
              requiredINR,
              label,
            });
          }}
        />
      )}

      {/* Saved Trip Budget Extension Modal (Module F) */}
      {extendBudgetContext && (
        <ExtendBudgetModal
          open={Boolean(extendBudgetContext)}
          originalBudgetGroupINR={
            extendBudgetContext.trip.decisionSnapshot?.originalBudgetGroupINR ??
            extendBudgetContext.trip.budgetTotal
          }
          currentApprovedBudgetGroupINR={
            extendBudgetContext.trip.decisionSnapshot?.approvedBudgetGroupINR ??
            extendBudgetContext.trip.budgetTotal
          }
          currentTripTotalINR={extendBudgetContext.trip.estimatedTotal}
          suggestedAdditionalINR={extendBudgetContext.requiredINR}
          triggeredByLabel={extendBudgetContext.label}
          history={extendBudgetContext.trip.decisionSnapshot?.budgetExtensions ?? []}
          onClose={() => setExtendBudgetContext(null)}
          onApproveExtension={(addAmt, reason) =>
            void handleApproveSavedTripBudgetExtension(addAmt, reason)
          }
        />
      )}
    </div>
  );
}

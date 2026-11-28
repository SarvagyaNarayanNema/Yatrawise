import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Clock,
  Info,
  Lock,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ALL_TRAVEL_STYLES, TRAVEL_STYLE_META } from '../../services/budgetEngine';
import {
  calculateCompleteTripCost,
  evaluateBudgetLock,
} from '../../services/tripCostAndBudgetLockService';
import {
  ReceiptExpenseRow,
  SpendableExpenseKey,
} from '../../services/tripReceiptService';
import {
  CompleteTripCostInput,
  CompleteTripCostSummary,
  Destination,
  OptionalExperienceItem,
  RouteAlternativeOption,
  TransportComparisonResult,
  TransportOptionItem,
  TravelStyle,
  TripDirection,
} from '../../types/travel';

interface ExpenseInspectorPanelProps {
  selectedRow: ReceiptExpenseRow;
  destination: Destination;
  completeCostInput: CompleteTripCostInput;
  costSummary: CompleteTripCostSummary;
  transportComparison: TransportComparisonResult;
  routeAlternatives: RouteAlternativeOption[];
  activeRouteOption: RouteAlternativeOption | null;
  selectedRouteStopIds: string[];
  destinationOptionalExperiences: OptionalExperienceItem[];
  selectedOptionalExpIds: string[];
  travelStyle: TravelStyle;
  tripDirection: TripDirection;
  foodPreference: 'Any' | 'Vegetarian' | 'Local Specialties';
  onClose: () => void;
  onSelectTransport: (option: TransportOptionItem) => void;
  onChangeTripDirection: (nextDirection: TripDirection) => void;
  onSelectStay: (stayId: string) => void;
  onChangeTravelStyle: (style: TravelStyle) => void;
  onChangeFoodPreference: (pref: 'Any' | 'Vegetarian' | 'Local Specialties') => void;
  onSelectRoute: (route: RouteAlternativeOption, stopIds: string[]) => void;
  onToggleRouteStop: (route: RouteAlternativeOption, stopId: string) => void;
  onToggleOptionalExp: (exp: OptionalExperienceItem) => void;
  onEditFullSelections: (targetStage: 'discover' | 'transport' | 'dates_stay') => void;
}

function formatTimestampShort(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Recent check';
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function DeltaTag({ deltaINR }: { deltaINR: number }) {
  if (deltaINR === 0) {
    return (
      <span className="font-mono text-[11px] text-[#858C86] tabular-nums">No change</span>
    );
  }
  if (deltaINR < 0) {
    return (
      <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold text-[#183B35] tabular-nums">
        <ArrowDownRight className="w-3 h-3 text-[#183B35]" />
        Save ₹{Math.abs(deltaINR).toLocaleString('en-IN')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold text-[#94391D] tabular-nums">
      <ArrowUpRight className="w-3 h-3 text-[#D77B55]" />
      +₹{deltaINR.toLocaleString('en-IN')}
    </span>
  );
}

export default function ExpenseInspectorPanel({
  selectedRow,
  destination,
  completeCostInput,
  costSummary,
  transportComparison,
  routeAlternatives,
  activeRouteOption,
  selectedRouteStopIds,
  destinationOptionalExperiences,
  selectedOptionalExpIds,
  travelStyle,
  tripDirection,
  foodPreference,
  onClose,
  onSelectTransport,
  onChangeTripDirection,
  onSelectStay,
  onChangeTravelStyle,
  onChangeFoodPreference,
  onSelectRoute,
  onToggleRouteStop,
  onToggleOptionalExp,
  onEditFullSelections,
}: ExpenseInspectorPanelProps) {
  const projectDelta = (overrides: Partial<CompleteTripCostInput>, label: string) => {
    const nextInput: CompleteTripCostInput = {
      ...completeCostInput,
      ...overrides,
    };
    const nextSummary = calculateCompleteTripCost(nextInput);
    const lockCheck = evaluateBudgetLock({
      proposedLabel: label,
      currentSummary: costSummary,
      proposedInput: nextInput,
    });
    return {
      deltaINR: nextSummary.estimatedCompleteTripINR - costSummary.estimatedCompleteTripINR,
      allowed: lockCheck.allowed,
      overrunINR: lockCheck.additionalAmountRequiredINR,
      projectedTotalINR: nextSummary.estimatedCompleteTripINR,
    };
  };

  const renderAlternativesForKey = (key: SpendableExpenseKey) => {
    // 1. OUTBOUND TRANSPORTATION
    if (key === 'outboundTransport') {
      const availableOptions = transportComparison.options.filter((o) => o.available);
      return (
        <div className="space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5A635E]">
            Compare &amp; Switch Transport Mode
          </p>
          <div className="space-y-2">
            {availableOptions.map((opt) => {
              const isCurrent = opt.mode === completeCostInput.selectedTransportOption.mode;
              const projection = isCurrent
                ? { deltaINR: 0, allowed: true, overrunINR: 0 }
                : projectDelta(
                    { selectedTransportOption: opt },
                    `Switch transport to ${opt.modeLabel}`
                  );

              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`inspector-transport-${opt.mode}`}
                  disabled={isCurrent}
                  onClick={() => onSelectTransport(opt)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    isCurrent
                      ? 'bg-[#EEF3EF] border-[#183B35] cursor-default'
                      : !projection.allowed
                        ? 'bg-[#FDF6F3] border-[#D77B55]/45 hover:bg-[#FAE9E1]/60 cursor-pointer'
                        : 'bg-[#F7F6F2] border-[#E2DFD6] hover:border-[#183B35]/50 hover:bg-white cursor-pointer'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#183B35] flex items-center gap-1.5">
                        {opt.modeLabel}
                        {isCurrent && (
                          <span className="text-[10px] font-mono uppercase text-[#183B35] inline-flex items-center gap-0.5">
                            <Check className="w-3 h-3" /> Selected
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[#5A635E] mt-0.5">
                        {opt.serviceTier} · {opt.durationLabel} · {opt.comfortLevel}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-xs font-semibold text-[#222A27] tabular-nums">
                        ₹{opt.totalGroupCostINR.toLocaleString('en-IN')}
                      </p>
                      {!isCurrent && (
                        <div className="mt-0.5">
                          {!projection.allowed ? (
                            <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold text-[#94391D]">
                              <Lock className="w-3 h-3" />
                              Locked (+₹{projection.overrunINR.toLocaleString('en-IN')})
                            </span>
                          ) : (
                            <DeltaTag deltaINR={projection.deltaINR} />
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    // 2. RETURN TRANSPORTATION
    if (key === 'returnTransport') {
      const options: Array<{ value: TripDirection; title: string; subtitle: string }> = [
        {
          value: 'round_trip',
          title: 'Round-Trip Return Leg',
          subtitle: `Includes return ${completeCostInput.selectedTransportOption.modeLabel} back to ${completeCostInput.originCity}`,
        },
        {
          value: 'one_way',
          title: 'One-Way Journey Only',
          subtitle: 'Excludes return leg (useful for multi-city onward travel)',
        },
      ];

      return (
        <div className="space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5A635E]">
            Return Leg Configuration
          </p>
          <div className="space-y-2">
            {options.map((opt) => {
              const isCurrent = tripDirection === opt.value;
              const projection = isCurrent
                ? { deltaINR: 0, allowed: true, overrunINR: 0 }
                : projectDelta({ tripDirection: opt.value }, `Switch to ${opt.title}`);

              return (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`inspector-direction-${opt.value}`}
                  disabled={isCurrent}
                  onClick={() => onChangeTripDirection(opt.value)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    isCurrent
                      ? 'bg-[#EEF3EF] border-[#183B35] cursor-default'
                      : !projection.allowed
                        ? 'bg-[#FDF6F3] border-[#D77B55]/45 hover:bg-[#FAE9E1]/60 cursor-pointer'
                        : 'bg-[#F7F6F2] border-[#E2DFD6] hover:border-[#183B35]/50 hover:bg-white cursor-pointer'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#183B35] flex items-center gap-1.5">
                        {opt.title}
                        {isCurrent && (
                          <span className="text-[10px] font-mono uppercase text-[#183B35] inline-flex items-center gap-0.5">
                            <Check className="w-3 h-3" /> Selected
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[#5A635E] mt-0.5">{opt.subtitle}</p>
                    </div>
                    {!isCurrent && (
                      <div className="text-right shrink-0">
                        {!projection.allowed ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold text-[#94391D]">
                            <Lock className="w-3 h-3" />
                            Locked (+₹{projection.overrunINR.toLocaleString('en-IN')})
                          </span>
                        ) : (
                          <DeltaTag deltaINR={projection.deltaINR} />
                        )}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    // 3. ACCOMMODATION
    if (key === 'accommodation') {
      const stays = destination.stays;
      if (stays.length === 0) {
        return renderTravelStyleOptions('Accommodation Band (Travel Style)');
      }

      return (
        <div className="space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5A635E]">
            Available Stays in {destination.name} ({costSummary.nights} night
            {costSummary.nights === 1 ? '' : 's'})
          </p>
          <div className="space-y-2">
            {stays.map((stay) => {
              const isCurrent = costSummary.selectedStay?.id === stay.id;
              const projection = isCurrent
                ? { deltaINR: 0, allowed: true, overrunINR: 0 }
                : projectDelta({ accommodationId: stay.id }, `Switch stay to ${stay.name}`);

              return (
                <button
                  key={stay.id}
                  type="button"
                  data-testid={`inspector-stay-${stay.id}`}
                  disabled={isCurrent}
                  onClick={() => onSelectStay(stay.id)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    isCurrent
                      ? 'bg-[#EEF3EF] border-[#183B35] cursor-default'
                      : !projection.allowed
                        ? 'bg-[#FDF6F3] border-[#D77B55]/45 hover:bg-[#FAE9E1]/60 cursor-pointer'
                        : 'bg-[#F7F6F2] border-[#E2DFD6] hover:border-[#183B35]/50 hover:bg-white cursor-pointer'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#183B35] flex items-center gap-1.5">
                        <span className="truncate">{stay.name}</span>
                        {isCurrent && (
                          <span className="text-[10px] font-mono uppercase text-[#183B35] inline-flex items-center gap-0.5 shrink-0">
                            <Check className="w-3 h-3" /> Selected
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[#5A635E] mt-0.5">
                        {stay.category} · {stay.area} · ₹
                        {stay.pricePerNightINR.toLocaleString('en-IN')}/night
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      {!isCurrent && (
                        <div>
                          {!projection.allowed ? (
                            <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold text-[#94391D]">
                              <Lock className="w-3 h-3" />
                              Locked (+₹{projection.overrunINR.toLocaleString('en-IN')})
                            </span>
                          ) : (
                            <DeltaTag deltaINR={projection.deltaINR} />
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    // 4. FOOD
    if (key === 'food') {
      const prefs: Array<'Any' | 'Vegetarian' | 'Local Specialties'> = [
        'Any',
        'Vegetarian',
        'Local Specialties',
      ];
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5A635E]">
              Dietary &amp; Cuisine Focus
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {prefs.map((pref) => (
                <button
                  key={pref}
                  type="button"
                  onClick={() => onChangeFoodPreference(pref)}
                  className={`py-2 px-2.5 text-[11px] font-medium rounded-lg border cursor-pointer transition-colors ${
                    foodPreference === pref
                      ? 'bg-[#183B35] text-[#F7F6F2] border-[#183B35]'
                      : 'bg-[#F7F6F2] text-[#222A27] border-[#E2DFD6] hover:border-[#183B35]/40'
                  }`}
                >
                  {pref === 'Any' ? 'All Regional' : pref}
                </button>
              ))}
            </div>
          </div>
          {renderTravelStyleOptions('Daily Dining Tier (Travel Style)')}
        </div>
      );
    }

    // 5. ROUTE DETOURS
    if (key === 'routeDetours') {
      return (
        <div className="space-y-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5A635E]">
            Corridor &amp; En-Route Scenic Stops
          </p>
          <div className="space-y-2">
            {routeAlternatives.map((route) => {
              const isCurrent = activeRouteOption?.id === route.id;
              const defaultStops = route.isDirect ? [] : route.stops.slice(0, 1).map((s) => s.id);
              const projection = isCurrent
                ? { deltaINR: 0, allowed: true, overrunINR: 0 }
                : projectDelta(
                    { selectedRouteOption: route, selectedRouteStopIds: defaultStops },
                    `Switch corridor to ${route.title}`
                  );

              return (
                <div
                  key={route.id}
                  className={`p-3 rounded-lg border space-y-2 ${
                    isCurrent
                      ? 'bg-[#EEF3EF] border-[#183B35]'
                      : 'bg-[#F7F6F2] border-[#E2DFD6]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#183B35]">{route.title}</p>
                      <p className="text-[11px] text-[#5A635E] mt-0.5">
                        {route.totalDistanceKm} km · ~{route.totalTravelHours.toFixed(1)}h
                      </p>
                    </div>
                    {isCurrent ? (
                      <span className="text-[10px] font-mono uppercase text-[#183B35] inline-flex items-center gap-0.5 shrink-0">
                        <Check className="w-3 h-3" /> Active
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectRoute(route, defaultStops)}
                        className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-white border border-[#E2DFD6] hover:border-[#183B35] text-[#183B35] shrink-0 cursor-pointer"
                      >
                        {!projection.allowed
                          ? `Locked (+₹${projection.overrunINR.toLocaleString('en-IN')})`
                          : projection.deltaINR < 0
                            ? `Switch (Save ₹${Math.abs(projection.deltaINR).toLocaleString('en-IN')})`
                            : projection.deltaINR > 0
                              ? `Switch (+₹${projection.deltaINR.toLocaleString('en-IN')})`
                              : 'Select'}
                      </button>
                    )}
                  </div>

                  {!route.isDirect && route.stops.length > 0 && (
                    <div className="pt-1.5 border-t border-[#E2DFD6]/80 space-y-1.5">
                      {route.stops.map((stop) => {
                        const included = isCurrent && selectedRouteStopIds.includes(stop.id);
                        return (
                          <div
                            key={stop.id}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="text-[#222A27] truncate">
                              {stop.name} (+{stop.extraDistanceKm} km)
                            </span>
                            <button
                              type="button"
                              onClick={() => onToggleRouteStop(route, stop.id)}
                              className={`px-2 py-0.5 rounded font-medium shrink-0 cursor-pointer ${
                                included
                                  ? 'bg-[#183B35] text-white'
                                  : 'bg-white border border-[#E2DFD6] text-[#183B35]'
                              }`}
                            >
                              {included ? 'Remove' : 'Add Stop'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    // 6. OPTIONAL EXPERIENCES
    if (key === 'optionalExperiences') {
      return (
        <div className="space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5A635E]">
            Optional Destination Experiences
          </p>
          <div className="space-y-2">
            {destinationOptionalExperiences.map((exp) => {
              const isAdded = selectedOptionalExpIds.includes(exp.id);
              const currentOptionalExps = completeCostInput.selectedOptionalExperiences ?? [];
              const nextExps = isAdded
                ? currentOptionalExps.filter((e) => e.id !== exp.id)
                : [...currentOptionalExps, exp];
              const projection = projectDelta(
                { selectedOptionalExperiences: nextExps },
                `${isAdded ? 'Remove' : 'Add'} ${exp.title}`
              );

              return (
                <div
                  key={exp.id}
                  className={`p-3 rounded-lg border flex items-start justify-between gap-2.5 ${
                    isAdded
                      ? 'bg-[#EEF3EF] border-[#183B35]'
                      : !projection.allowed
                        ? 'bg-[#FDF6F3] border-[#D77B55]/45'
                        : 'bg-[#F7F6F2] border-[#E2DFD6]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#183B35]">{exp.title}</p>
                    <p className="text-[11px] text-[#5A635E] mt-0.5">
                      {exp.category} · {exp.durationLabel}
                    </p>
                    <div className="mt-1">
                      <DeltaTag deltaINR={projection.deltaINR} />
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid={`inspector-exp-${exp.id}`}
                    onClick={() => onToggleOptionalExp(exp)}
                    className={`px-2.5 py-1.5 text-[11px] font-medium rounded-lg shrink-0 cursor-pointer ${
                      isAdded
                        ? 'bg-[#183B35] text-white'
                        : !projection.allowed
                          ? 'bg-white border border-[#D77B55]/50 text-[#94391D]'
                          : 'bg-white border border-[#E2DFD6] text-[#183B35] hover:border-[#183B35]'
                    }`}
                  >
                    {isAdded ? 'Remove' : !projection.allowed ? 'Locked' : 'Add'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    // 7. LOCAL TRANSPORT, ATTRACTIONS, MISC (Travel Style Optimisation)
    return renderTravelStyleOptions(
      key === 'activities'
        ? 'Pace & Sightseeing Tier (Travel Style)'
        : key === 'localTransport'
          ? 'Local Transit Tier (Travel Style)'
          : 'Daily Incidental Allocation (Travel Style)'
    );
  };

  function renderTravelStyleOptions(heading: string) {
    return (
      <div className="space-y-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5A635E]">
          {heading}
        </p>
        <div className="space-y-2">
          {ALL_TRAVEL_STYLES.map((style) => {
            const isCurrent = travelStyle === style;
            const meta = TRAVEL_STYLE_META[style];
            const projection = isCurrent
              ? { deltaINR: 0, allowed: true, overrunINR: 0 }
              : projectDelta({ travelStyle: style }, `Switch travel style to ${meta.label}`);

            return (
              <button
                key={style}
                type="button"
                data-testid={`inspector-style-${style}`}
                disabled={isCurrent}
                onClick={() => onChangeTravelStyle(style)}
                className={`w-full text-left p-3 rounded-lg border transition-colors ${
                  isCurrent
                    ? 'bg-[#EEF3EF] border-[#183B35] cursor-default'
                    : !projection.allowed
                      ? 'bg-[#FDF6F3] border-[#D77B55]/45 hover:bg-[#FAE9E1]/60 cursor-pointer'
                      : 'bg-[#F7F6F2] border-[#E2DFD6] hover:border-[#183B35]/50 hover:bg-white cursor-pointer'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#183B35] flex items-center gap-1.5">
                      {meta.label}
                      {isCurrent && (
                        <span className="text-[10px] font-mono uppercase text-[#183B35] inline-flex items-center gap-0.5">
                          <Check className="w-3 h-3" /> Active
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-[#5A635E] mt-0.5">{meta.summary}</p>
                  </div>
                  {!isCurrent && (
                    <div className="text-right shrink-0">
                      {!projection.allowed ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold text-[#94391D]">
                          <Lock className="w-3 h-3" />
                          Locked (+₹{projection.overrunINR.toLocaleString('en-IN')})
                        </span>
                      ) : (
                        <DeltaTag deltaINR={projection.deltaINR} />
                      )}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const editStageTarget: 'discover' | 'transport' | 'dates_stay' =
    selectedRow.key === 'outboundTransport' ||
    selectedRow.key === 'returnTransport' ||
    selectedRow.key === 'routeDetours'
      ? 'transport'
      : 'dates_stay';

  return (
    <aside
      aria-label={`Inspect and optimize ${selectedRow.label}`}
      data-testid="expense-inspector-panel"
      className="bg-white border border-[#183B35]/30 rounded-2xl p-5 shadow-[0_14px_30px_-18px_rgba(24,59,53,0.28)] space-y-4 yw-receipt-line-in"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2DFD6]">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#858C86]">
            Expense Inspector &amp; Optimisation
          </p>
          <h3 className="font-serif text-xl text-[#183B35] mt-0.5 leading-snug">
            {selectedRow.label}
          </h3>
          <p className="text-xs text-[#5A635E] mt-0.5 truncate">{selectedRow.selectedOption}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close expense inspector"
          data-testid="close-expense-inspector-btn"
          className="p-1.5 rounded-lg text-[#5A635E] hover:text-[#183B35] hover:bg-[#F7F6F2] shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Cost & Formula Summary */}
      <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-[#F7F6F2] border border-[#E2DFD6]">
        <div>
          <p className="text-[10.5px] text-[#5A635E]">Group Total</p>
          <p className="font-mono text-base font-bold text-[#183B35] tabular-nums">
            ₹{selectedRow.groupAmountINR.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10.5px] text-[#5A635E]">Per Person</p>
          <p className="font-mono text-sm font-semibold text-[#222A27] tabular-nums">
            ₹{selectedRow.perPersonAmountINR.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="col-span-2 pt-2 border-t border-[#E2DFD6] text-[11px] text-[#5A635E] space-y-1">
          <p>
            <strong className="text-[#222A27]">Pricing basis:</strong>{' '}
            {selectedRow.pricingBasisLabel}
          </p>
          <p className="leading-relaxed">
            <strong className="text-[#222A27]">Calculation:</strong> {selectedRow.detail}
          </p>
        </div>
      </div>

      {/* Reliability Source Metadata */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5A635E] bg-[#FAF9F5] border border-[#E2DFD6] rounded-lg px-3 py-2">
        <span className="inline-flex items-center gap-1.5 font-medium text-[#183B35]">
          <Info className="w-3.5 h-3.5 shrink-0" />
          {selectedRow.priceMeta.label} · {selectedRow.priceMeta.sourceName}
        </span>
        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#858C86]">
          <Clock className="w-3 h-3" />
          {formatTimestampShort(selectedRow.priceMeta.lastCheckedIso)}
        </span>
      </div>

      {/* Interactive Alternatives (BudgetLock Enforced) */}
      {renderAlternativesForKey(selectedRow.key)}

      {/* Footer link to full planner step */}
      <div className="pt-2 border-t border-[#E2DFD6] flex items-center justify-between gap-2 text-[11px]">
        <span className="text-[#5A635E]">
          Changes respect BudgetLock &amp; update the receipt live.
        </span>
        <button
          type="button"
          onClick={() => onEditFullSelections(editStageTarget)}
          className="font-medium text-[#183B35] hover:underline underline-offset-4 inline-flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <SlidersHorizontal className="w-3 h-3" />
          Full stage
        </button>
      </div>
    </aside>
  );
}

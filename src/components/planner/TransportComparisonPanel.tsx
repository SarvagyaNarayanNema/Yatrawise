import {
  ArrowLeftRight,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  IndianRupee,
  Lock,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import {
  ExtendedTransportMode,
  TransportComparisonResult,
  TransportOptionItem,
  TripDirection,
} from '../../types/travel';
import { TRANSPORT_MODE_LABELS } from '../../services/transportComparisonService';

interface TransportComparisonPanelProps {
  comparison: TransportComparisonResult;
  selectedMode: ExtendedTransportMode;
  tripDirection: TripDirection;
  onChangeDirection: (dir: TripDirection) => void;
  onRequestSelectTransport: (option: TransportOptionItem) => void;
  checkIfOptionExceedsBudget: (option: TransportOptionItem) => {
    exceeds: boolean;
    overrunINR: number;
  };
}

export default function TransportComparisonPanel({
  comparison,
  selectedMode,
  tripDirection,
  onChangeDirection,
  onRequestSelectTransport,
  checkIfOptionExceedsBudget,
}: TransportComparisonPanelProps) {
  const [viewMode, setViewMode] = useState<'compare_all' | 'preferred_only'>('compare_all');

  const visibleOptions =
    viewMode === 'preferred_only'
      ? comparison.options.filter((o) => o.mode === selectedMode)
      : comparison.options;

  const cheapestOpt = comparison.options.find((o) => o.id === comparison.cheapestId);
  const fastestOpt = comparison.options.find((o) => o.id === comparison.fastestId);
  const bestOverallOpt = comparison.options.find((o) => o.id === comparison.bestOverallId);

  return (
    <section className="bg-white border border-[#E2DFD6] rounded-xl p-5 sm:p-6 space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E2DFD6]">
        <div>
          <p className="text-xs font-medium text-[#858C86]">
            Module B · Smart Transport Comparison · {comparison.originCity} → {comparison.destinationName} (~{comparison.roadDistanceKm} road km)
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl text-[#183B35] mt-0.5">
            Compare all 7 Indian transport modes
          </h2>
          <p className="text-xs text-[#5A635E] mt-1">
            Fares are transparent distance-band estimates—never fabricated live seat inventory. Verify and book on official portals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Round-trip vs One-way toggle */}
          <div className="inline-flex p-1 bg-[#EFECE5] rounded-lg border border-[#E2DFD6]">
            <button
              type="button"
              onClick={() => onChangeDirection('round_trip')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1 cursor-pointer transition-colors ${
                tripDirection === 'round_trip'
                  ? 'bg-[#183B35] text-white'
                  : 'text-[#222A27] hover:text-[#183B35]'
              }`}
            >
              <ArrowLeftRight className="w-3 h-3" />
              Round-Trip
            </button>
            <button
              type="button"
              onClick={() => onChangeDirection('one_way')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1 cursor-pointer transition-colors ${
                tripDirection === 'one_way'
                  ? 'bg-[#183B35] text-white'
                  : 'text-[#222A27] hover:text-[#183B35]'
              }`}
            >
              <ArrowRight className="w-3 h-3" />
              One-Way
            </button>
          </div>

          {/* Compare all vs Preferred only */}
          <div className="inline-flex p-1 bg-[#EFECE5] rounded-lg border border-[#E2DFD6]">
            <button
              type="button"
              onClick={() => setViewMode('compare_all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                viewMode === 'compare_all'
                  ? 'bg-[#183B35] text-white'
                  : 'text-[#222A27] hover:text-[#183B35]'
              }`}
            >
              Compare All Options
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preferred_only')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                viewMode === 'preferred_only'
                  ? 'bg-[#183B35] text-white'
                  : 'text-[#222A27] hover:text-[#183B35]'
              }`}
            >
              Selected ({TRANSPORT_MODE_LABELS[selectedMode]})
            </button>
          </div>
        </div>
      </div>

      {/* Three Explained Recommendations: Cheapest / Fastest / Best Overall */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            label: 'Cheapest Option',
            icon: IndianRupee,
            option: cheapestOpt,
            explanation: comparison.cheapestExplanation,
          },
          {
            label: 'Fastest Option',
            icon: Clock,
            option: fastestOpt,
            explanation: comparison.fastestExplanation,
          },
          {
            label: 'Best Overall Value',
            icon: Award,
            option: bestOverallOpt,
            explanation: comparison.bestOverallExplanation,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="p-4 bg-[#F7F6F2] border border-[#E2DFD6] rounded-xl space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#183B35] inline-flex items-center gap-1.5">
                  <Icon className="w-3.5 h-3.5 text-[#D77B55]" />
                  {card.label}
                </span>
                {card.option && (
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#183B35]">
                    ₹{card.option.totalGroupCostINR.toLocaleString('en-IN')}
                  </span>
                )}
              </div>
              <p className="font-serif text-xl text-[#183B35]">
                {card.option ? card.option.modeLabel : 'Unavailable'}
              </p>
              <p className="text-xs text-[#5A635E] leading-relaxed">{card.explanation}</p>
            </div>
          );
        })}
      </div>

      {/* All 7 Transport Option Rows */}
      <div className="space-y-3">
        {visibleOptions.map((option) => {
          const isSelected = option.mode === selectedMode;
          const budgetCheck = option.available
            ? checkIfOptionExceedsBudget(option)
            : { exceeds: false, overrunINR: 0 };

          return (
            <div
              key={option.id}
              className={`p-4 sm:p-5 rounded-xl border transition-colors ${
                !option.available
                  ? 'bg-[#FAF9F6] border-[#E2DFD6] opacity-75'
                  : isSelected
                    ? 'bg-[#EEF3EF]/60 border-[#183B35]'
                    : 'bg-white border-[#E2DFD6] hover:border-[#183B35]/35'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <h3 className="font-serif text-xl text-[#183B35]">{option.modeLabel}</h3>
                    <span className="text-xs text-[#5A635E]">· {option.serviceTier}</span>
                    {option.badges.length > 0 && (
                      <span className="text-[11px] font-medium text-[#94391D] inline-flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        {option.badges.join(' / ')}
                      </span>
                    )}
                  </div>

                  {!option.available ? (
                    <p className="text-xs text-[#94391D]">{option.unavailableReason}</p>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#222A27]">
                        <span>
                          <strong>Time:</strong> ~{option.durationLabel} one-way
                        </span>
                        <span>
                          <strong>Transfers:</strong>{' '}
                          {option.transfersCount === 0
                            ? 'Direct'
                            : `${option.transfersCount} transfer(s)`}
                        </span>
                        <span>
                          <strong>Comfort:</strong> {option.comfortLevel}
                        </span>
                      </div>
                      <p className="text-xs text-[#5A635E]">{option.pricingFormula}</p>
                      {option.fuelAndTollDetail && (
                        <p className="text-[11px] font-mono text-[#183B35]">
                          {option.fuelAndTollDetail}
                        </p>
                      )}
                      <p className="text-[11px] text-[#858C86]">
                        {option.priceMeta.label} ({option.priceMeta.sourceName}) ·{' '}
                        {option.cancellationPolicyNote}
                      </p>
                    </>
                  )}
                </div>

                {/* Pricing & Actions */}
                {option.available && (
                  <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3 shrink-0 lg:min-w-[220px]">
                    <div className="text-left lg:text-right font-mono tabular-nums">
                      <p className="text-lg font-semibold text-[#183B35]">
                        ₹{option.totalGroupCostINR.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-[#5A635E]">
                        ₹{option.perPersonCostINR.toLocaleString('en-IN')}/person ·{' '}
                        {tripDirection === 'round_trip' ? 'Round-trip' : 'One-way'}
                      </p>
                      {budgetCheck.exceeds && !isSelected && (
                        <p className="text-[11px] text-[#94391D] font-sans font-medium mt-0.5">
                          Exceeds budget by +₹{budgetCheck.overrunINR.toLocaleString('en-IN')}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={option.externalBookingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 text-xs font-medium text-[#183B35] border border-[#E2DFD6] rounded-lg hover:bg-[#F7F6F2] inline-flex items-center gap-1"
                      >
                        {option.externalBookingLabel}
                        <ExternalLink className="w-3 h-3" />
                      </a>

                      <button
                        type="button"
                        onClick={() => onRequestSelectTransport(option)}
                        className={`px-3.5 py-1.5 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#183B35] text-white'
                            : budgetCheck.exceeds
                              ? 'bg-[#FDF6F3] text-[#94391D] border border-[#D77B55]/45 hover:bg-[#FAE9E1]'
                              : 'bg-[#183B35] text-white hover:bg-[#112B26]'
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Active Mode
                          </>
                        ) : budgetCheck.exceeds ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            Review BudgetLock
                          </>
                        ) : (
                          `Use ${option.modeLabel}`
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

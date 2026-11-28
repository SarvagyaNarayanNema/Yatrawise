import {
  ArrowRight,
  Check,
  Columns3,
  ExternalLink,
  Info,
  Scale,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { DestinationRecommendationItem } from '../../types/travel';
import { TRANSPORT_MODE_LABELS } from '../../services/transportComparisonService';
import { DestinationPhoto, MetaLine } from '../ui/EditorialPrimitives';

interface DestinationComparisonPanelProps {
  originCity: string;
  travellers: number;
  days: number;
  recommended: DestinationRecommendationItem[];
  allRanked: DestinationRecommendationItem[];
  selectedDestinationId: string;
  compareIds: string[];
  onToggleCompare: (destId: string) => void;
  onClearCompare: () => void;
  onSelectDestination: (item: DestinationRecommendationItem) => void;
  onOpenDestinationGuide: (destId: string) => void;
}

export default function DestinationComparisonPanel({
  originCity,
  travellers,
  days,
  recommended,
  allRanked,
  selectedDestinationId,
  compareIds,
  onToggleCompare,
  onClearCompare,
  onSelectDestination,
  onOpenDestinationGuide,
}: DestinationComparisonPanelProps) {
  const [showAllPool, setShowAllPool] = useState(false);

  const comparedItems = allRanked.filter((item) => compareIds.includes(item.destination.id));
  const displayedList = showAllPool ? allRanked.slice(0, 24) : recommended;
  const affordableTotal = allRanked.filter((m) => m.budgetFitStatus !== 'over_budget').length;

  return (
    <div className="space-y-8">
      {/* Header Summary */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#858C86]">
            Module A · Complete-Cost Destination Discovery
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl text-[#183B35] mt-0.5">
            Top {recommended.length} recommended destinations from {originCity}
          </h2>
          <p className="text-xs text-[#5A635E] mt-1">
            {affordableTotal} of {allRanked.length} evaluated Indian destinations fit your current approved budget for {travellers} traveller{travellers > 1 ? 's' : ''} · {days} day{days > 1 ? 's' : ''}. Select up to 4 destinations to compare side by side.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAllPool((v) => !v)}
            className="px-3.5 py-2 border border-[#E2DFD6] bg-white text-xs font-medium text-[#183B35] rounded-lg hover:border-[#183B35]/40 cursor-pointer"
          >
            {showAllPool ? `Show Top ${recommended.length} Picks` : `Browse All (${allRanked.length})`}
          </button>
        </div>
      </div>

      {/* Top 3–5 Recommended Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {displayedList.map((item) => {
          const isSelected = item.destination.id === selectedDestinationId;
          const isCompared = compareIds.includes(item.destination.id);
          const fitColor =
            item.budgetFitStatus === 'comfortable'
              ? 'text-[#183B35]'
              : item.budgetFitStatus === 'tight'
                ? 'text-[#8C531E]'
                : 'text-[#94391D]';
          const fitText =
            item.budgetFitStatus === 'comfortable'
              ? `Fits with ₹${item.remainingAfterTripINR.toLocaleString('en-IN')} buffer`
              : item.budgetFitStatus === 'tight'
                ? `Tight fit (₹${item.remainingAfterTripINR.toLocaleString('en-IN')} left)`
                : `Over budget by ₹${Math.abs(item.remainingAfterTripINR).toLocaleString('en-IN')}`;

          return (
            <article
              key={item.destination.id}
              className={`bg-white border rounded-xl overflow-hidden flex flex-col justify-between transition-colors ${
                isSelected
                  ? 'border-[#183B35] ring-1 ring-[#183B35]/20'
                  : 'border-[#E2DFD6] hover:border-[#183B35]/35'
              }`}
            >
              <div>
                <div className="aspect-[16/10] w-full overflow-hidden">
                  <DestinationPhoto destination={item.destination} className="w-full h-full" />
                </div>
                <div className="p-5 space-y-3">
                  <div>
                    <MetaLine
                      items={[
                        item.destination.state,
                        `~${item.distanceFromOriginKm} km`,
                        item.seasonLabel,
                      ]}
                      className="text-[11px] text-[#858C86]"
                    />
                    <div className="flex items-start justify-between gap-2 mt-1">
                      <h3 className="font-serif text-2xl text-[#183B35] leading-tight">
                        {item.destination.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => onOpenDestinationGuide(item.destination.id)}
                        aria-label={`Open guide for ${item.destination.name}`}
                        className="p-1 text-[#858C86] hover:text-[#183B35] cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Cost Summary Row */}
                  <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg space-y-1">
                    <div className="flex items-baseline justify-between font-mono tabular-nums">
                      <span className="text-base font-semibold text-[#183B35]">
                        ~₹{item.estimatedCompleteTripINR.toLocaleString('en-IN')}
                      </span>
                      <span className="text-[11px] text-[#5A635E]">
                        ₹{item.estimatedPerPersonINR.toLocaleString('en-IN')}/person
                      </span>
                    </div>
                    <p className={`text-[11px] font-medium ${fitColor}`}>{fitText}</p>
                    <p className="text-[11px] text-[#858C86]">
                      Best mode: {TRANSPORT_MODE_LABELS[item.bestTransportOption]} (~{item.estimatedTravelTimeLabel})
                    </p>
                  </div>

                  {/* Transparent Factual Reasons (Zero fake % scores) */}
                  <ul className="space-y-1.5 text-xs text-[#222A27] leading-relaxed">
                    {item.recommendationReasons.slice(0, 2).map((reason, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="text-[#183B35] font-semibold mt-0.5">·</span>
                        <span>{reason}</span>
                      </li>
                    ))}
                  </ul>

                  <p className="text-[11px] text-[#858C86]">{item.dataReliabilityLabel}</p>
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-[#E2DFD6] bg-[#FAF9F6] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onToggleCompare(item.destination.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isCompared
                      ? 'bg-[#EEF3EF] text-[#183B35] border-[#183B35]/35'
                      : 'bg-white text-[#5A635E] border-[#E2DFD6] hover:border-[#183B35]/35'
                  }`}
                >
                  {isCompared ? <Check className="w-3.5 h-3.5" /> : <Scale className="w-3.5 h-3.5" />}
                  {isCompared ? 'Comparing' : 'Compare'}
                </button>

                <button
                  type="button"
                  onClick={() => onSelectDestination(item)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#EEF3EF] text-[#183B35] border border-[#183B35]/30'
                      : 'bg-[#183B35] text-white hover:bg-[#112B26]'
                  }`}
                >
                  {isSelected ? 'Selected' : 'Select & Plan'}
                  {!isSelected && <ArrowRight className="w-3.5 h-3.5" />}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Side-by-Side Comparison Matrix (Up to 4 Destinations, all 17 attributes) */}
      <section className="bg-white border border-[#E2DFD6] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2DFD6] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Columns3 className="w-4 h-4 text-[#183B35]" />
            <div>
              <h3 className="font-serif text-xl text-[#183B35]">
                Side-by-Side Destination Comparison ({comparedItems.length}/4)
              </h3>
              <p className="text-[11px] text-[#858C86]">
                Compare up to 4 Indian destinations across complete costs, travel time, seasonality, interests, and trade-offs.
              </p>
            </div>
          </div>

          {comparedItems.length > 0 && (
            <button
              type="button"
              onClick={onClearCompare}
              className="text-xs text-[#5A635E] hover:text-[#183B35] inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Clear comparison
            </button>
          )}
        </div>

        {comparedItems.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#5A635E] space-y-2">
            <Info className="w-5 h-5 text-[#858C86] mx-auto" />
            <p>
              Click <strong>Compare</strong> on any 2 to 4 destinations above to inspect their full 17-point breakdown side by side.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2DFD6] bg-[#FAF9F6]">
                  <th className="py-3 px-4 font-medium text-[#5A635E] w-44 align-top">Attribute</th>
                  {comparedItems.map((col) => (
                    <th key={col.destination.id} className="py-3 px-4 min-w-[210px] align-top">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-serif text-lg text-[#183B35] font-normal">
                            {col.destination.name}
                          </p>
                          <p className="text-[11px] font-normal text-[#858C86]">
                            {col.destination.state} · {col.destination.region}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onToggleCompare(col.destination.id)}
                          aria-label={`Remove ${col.destination.name} from comparison`}
                          className="p-1 text-[#858C86] hover:text-[#94391D] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DFD6]">
                <tr>
                  <td className="py-2.5 px-4 font-medium text-[#5A635E]">Distance from {originCity}</td>
                  {comparedItems.map((c) => (
                    <td key={c.destination.id} className="py-2.5 px-4 font-mono tabular-nums">
                      ~{c.distanceFromOriginKm} km
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-[#5A635E]">Best Transport &amp; Time</td>
                  {comparedItems.map((c) => (
                    <td key={c.destination.id} className="py-2.5 px-4">
                      {TRANSPORT_MODE_LABELS[c.bestTransportOption]} · {c.estimatedTravelTimeLabel}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-[#5A635E]">Est. Intercity Transport</td>
                  {comparedItems.map((c) => (
                    <td key={c.destination.id} className="py-2.5 px-4 font-mono tabular-nums">
                      ₹{c.estimatedTransportTotalINR.toLocaleString('en-IN')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-[#5A635E]">Est. Accommodation</td>
                  {comparedItems.map((c) => (
                    <td key={c.destination.id} className="py-2.5 px-4 font-mono tabular-nums">
                      ₹{c.estimatedStayTotalINR.toLocaleString('en-IN')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-[#5A635E]">Est. Food &amp; Dining</td>
                  {comparedItems.map((c) => (
                    <td key={c.destination.id} className="py-2.5 px-4 font-mono tabular-nums">
                      ₹{c.estimatedFoodTotalINR.toLocaleString('en-IN')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-[#5A635E]">Est. Activities &amp; Local Transit</td>
                  {comparedItems.map((c) => (
                    <td key={c.destination.id} className="py-2.5 px-4 font-mono tabular-nums">
                      ₹{(c.estimatedActivitiesTotalINR + c.estimatedLocalTransportINR).toLocaleString('en-IN')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-[#5A635E]">Protected Emergency Reserve</td>
                  {comparedItems.map((c) => (
                    <td key={c.destination.id} className="py-2.5 px-4 font-mono tabular-nums text-[#5A635E]">
                      ₹{c.emergencyReserveINR.toLocaleString('en-IN')}
                    </td>
                  ))}
                </tr>
                <tr className="bg-[#FAF9F6]">
                  <td className="py-3 px-4 font-semibold text-[#183B35]">Complete Trip Total</td>
                  {comparedItems.map((c) => (
                    <td key={c.destination.id} className="py-3 px-4 font-mono tabular-nums">
                      <span className="font-semibold text-sm text-[#183B35]">
                        ₹{c.estimatedCompleteTripINR.toLocaleString('en-IN')}
                      </span>
                      <span className="block text-[11px] text-[#5A635E]">
                        ₹{c.estimatedPerPersonINR.toLocaleString('en-IN')}/person
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-[#5A635E]">Budget Fit Status</td>
                  {comparedItems.map((c) => (
                    <td
                      key={c.destination.id}
                      className={`py-2.5 px-4 font-medium ${
                        c.budgetFitStatus === 'comfortable'
                          ? 'text-[#183B35]'
                          : c.budgetFitStatus === 'tight'
                            ? 'text-[#8C531E]'
                            : 'text-[#94391D]'
                      }`}
                    >
                      {c.budgetFitStatus === 'over_budget'
                        ? `Over by ₹${Math.abs(c.remainingAfterTripINR).toLocaleString('en-IN')}`
                        : `Within ceiling (₹${c.remainingAfterTripINR.toLocaleString('en-IN')} buffer)`}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-[#5A635E]">Season &amp; Crowd Pattern</td>
                  {comparedItems.map((c) => (
                    <td key={c.destination.id} className="py-2.5 px-4">
                      <span className="font-medium text-[#222A27]">{c.crowdPattern}</span>
                      <span className="block text-[11px] text-[#5A635E] mt-0.5">{c.seasonNote}</span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-[#5A635E]">Interest Match</td>
                  {comparedItems.map((c) => (
                    <td key={c.destination.id} className="py-2.5 px-4">
                      {c.matchedInterests.length > 0
                        ? c.matchedInterests.join(', ')
                        : c.destination.category}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-[#5A635E]">Top Attractions Preview</td>
                  {comparedItems.map((c) => (
                    <td key={c.destination.id} className="py-2.5 px-4 text-[#222A27]">
                      {c.topAttractionsPreview.join(' · ')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-[#5A635E]">Practical Caution</td>
                  {comparedItems.map((c) => (
                    <td key={c.destination.id} className="py-2.5 px-4 text-[#5A635E]">
                      {c.practicalCaution}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-[#5A635E]">Data Reliability</td>
                  {comparedItems.map((c) => (
                    <td key={c.destination.id} className="py-2.5 px-4 text-[#5A635E]">
                      {c.dataReliabilityLabel}
                    </td>
                  ))}
                </tr>
                <tr className="bg-[#FAF9F6]">
                  <td className="py-3 px-4 font-medium text-[#5A635E]">Decision</td>
                  {comparedItems.map((c) => {
                    const isSelected = c.destination.id === selectedDestinationId;
                    return (
                      <td key={c.destination.id} className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onSelectDestination(c)}
                          className={`w-full py-2 px-3 rounded-lg text-xs font-medium cursor-pointer ${
                            isSelected
                              ? 'bg-[#EEF3EF] text-[#183B35] border border-[#183B35]/30'
                              : 'bg-[#183B35] text-white hover:bg-[#112B26]'
                          }`}
                        >
                          {isSelected ? 'Currently Selected' : `Choose ${c.destination.name}`}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

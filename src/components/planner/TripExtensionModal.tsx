import {
  AlertTriangle,
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  Compass,
  Lock,
  MapPin,
  TrendingUp,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CompleteTripCostInput,
  CompleteTripCostSummary,
  GeneratedItinerary,
  TripExtensionMode,
  TripExtensionPreference,
  TripExtensionProposal,
} from '../../types/travel';
import { formatDisplayDate } from '../../services/priceReliabilityService';
import {
  ALL_TRIP_EXTENSION_PREFERENCES,
  buildTripExtensionProposal,
  findNearbyExtensionCandidates,
} from '../../services/tripExtensionService';

interface TripExtensionModalProps {
  open: boolean;
  baseCostInput: CompleteTripCostInput;
  originalCostSummary: CompleteTripCostSummary;
  originalItinerary: GeneratedItinerary;
  startDate: string;
  onClose: () => void;
  onApproveExtension: (proposal: TripExtensionProposal) => void;
  onRequestExtendBudget: (requiredAmountINR: number, label: string) => void;
}

export default function TripExtensionModal({
  open,
  baseCostInput,
  originalCostSummary,
  originalItinerary,
  startDate,
  onClose,
  onApproveExtension,
  onRequestExtendBudget,
}: TripExtensionModalProps) {
  const maxAddableDays = Math.max(1, 14 - baseCostInput.days);
  const [extraDays, setExtraDays] = useState<number>(Math.min(2, maxAddableDays));
  const [mode, setMode] = useState<TripExtensionMode>('extend_current');
  const [preference, setPreference] = useState<TripExtensionPreference>('Balanced');

  const nearbyCandidates = useMemo(
    () => findNearbyExtensionCandidates(baseCostInput.destination, baseCostInput.travellers),
    [baseCostInput.destination, baseCostInput.travellers]
  );

  const [nearbyDestinationId, setNearbyDestinationId] = useState<string>(
    nearbyCandidates[0]?.destination.id ?? ''
  );

  const effectiveNearbyId = nearbyCandidates.some((c) => c.destination.id === nearbyDestinationId)
    ? nearbyDestinationId
    : nearbyCandidates[0]?.destination.id;

  const proposal = useMemo(
    () =>
      buildTripExtensionProposal({
        baseCostInput,
        originalCostSummary,
        originalItinerary,
        startDate,
        extraDays: Math.min(maxAddableDays, Math.max(1, extraDays)),
        mode,
        preference,
        nearbyDestinationId: effectiveNearbyId,
      }),
    [
      baseCostInput,
      originalCostSummary,
      originalItinerary,
      startDate,
      extraDays,
      maxAddableDays,
      mode,
      preference,
      effectiveNearbyId,
    ]
  );

  if (!open || typeof document === 'undefined') return null;

  const isLockedByBudget = !proposal.budgetLock.allowed;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="extend-trip-modal-title"
      className="fixed inset-0 z-[65] bg-[#183B35]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl bg-white border border-[#E2DFD6] rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-[#183B35] text-[#F7F6F2] flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-[#D8E4DC] inline-flex items-center gap-1.5">
              <CalendarPlus className="w-3.5 h-3.5" />
              Module H · Extend My Trip · Original Plan Preserved Until Approved
            </p>
            <h2 id="extend-trip-modal-title" className="font-serif text-2xl sm:text-3xl mt-0.5">
              Extend your {baseCostInput.destination.name} journey
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Extend My Trip dialog"
            className="p-1.5 text-[#D8E4DC] hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto">
          {/* Controls: Extra Days, Mode A vs Mode B, Experience Preference */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pb-5 border-b border-[#E2DFD6]">
            {/* Extra days */}
            <div className="lg:col-span-4 space-y-2">
              <label className="block text-xs font-medium text-[#5A635E]">
                How many extra days? (Max +{maxAddableDays}d)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[1, 2, 3, 5]
                  .filter((d) => d <= maxAddableDays)
                  .map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setExtraDays(d)}
                      className={`px-3 py-1.5 text-xs font-mono rounded-lg border cursor-pointer transition-colors ${
                        extraDays === d
                          ? 'bg-[#183B35] text-white border-[#183B35]'
                          : 'bg-[#F7F6F2] text-[#222A27] border-[#E2DFD6] hover:border-[#183B35]/40'
                      }`}
                    >
                      +{d}d
                    </button>
                  ))}
                <input
                  type="number"
                  min={1}
                  max={maxAddableDays}
                  value={extraDays}
                  onChange={(e) =>
                    setExtraDays(
                      Math.min(maxAddableDays, Math.max(1, Number(e.target.value) || 1))
                    )
                  }
                  aria-label="Custom extra days"
                  className="w-16 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg"
                />
              </div>
            </div>

            {/* Extension Mode */}
            <div className="lg:col-span-4 space-y-2">
              <p className="text-xs font-medium text-[#5A635E]">Extension mode</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('extend_current')}
                  className={`p-2.5 text-left rounded-lg border text-xs cursor-pointer transition-colors ${
                    mode === 'extend_current'
                      ? 'bg-[#EEF3EF] border-[#183B35] text-[#183B35]'
                      : 'bg-[#F7F6F2] border-[#E2DFD6] text-[#222A27]'
                  }`}
                >
                  <p className="font-semibold">Mode A · Same Base</p>
                  <p className="text-[11px] text-[#5A635E] mt-0.5">
                    Deeper stay in {baseCostInput.destination.name}
                  </p>
                </button>
                <button
                  type="button"
                  disabled={nearbyCandidates.length === 0}
                  onClick={() => setMode('add_nearby')}
                  className={`p-2.5 text-left rounded-lg border text-xs cursor-pointer transition-colors disabled:opacity-50 ${
                    mode === 'add_nearby'
                      ? 'bg-[#EEF3EF] border-[#183B35] text-[#183B35]'
                      : 'bg-[#F7F6F2] border-[#E2DFD6] text-[#222A27]'
                  }`}
                >
                  <p className="font-semibold">Mode B · Add Nearby</p>
                  <p className="text-[11px] text-[#5A635E] mt-0.5">
                    Pair a real nearby destination
                  </p>
                </button>
              </div>
            </div>

            {/* Experience Preference */}
            <div className="lg:col-span-4 space-y-2">
              <label
                htmlFor="ext-experience-pref"
                className="block text-xs font-medium text-[#5A635E]"
              >
                Extra days focus
              </label>
              <select
                id="ext-experience-pref"
                value={preference}
                onChange={(e) => setPreference(e.target.value as TripExtensionPreference)}
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg focus:outline-none focus:border-[#183B35]"
              >
                {ALL_TRIP_EXTENSION_PREFERENCES.map((pref) => (
                  <option key={pref} value={pref}>
                    {pref}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Mode B Nearby Destination Selector */}
          {mode === 'add_nearby' && nearbyCandidates.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-[#183B35] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                Verified nearby destinations from the 108-destination India catalogue
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {nearbyCandidates.map((cand) => {
                  const active = cand.destination.id === effectiveNearbyId;
                  return (
                    <button
                      key={cand.destination.id}
                      type="button"
                      onClick={() => setNearbyDestinationId(cand.destination.id)}
                      className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#EEF3EF] border-[#183B35]'
                          : 'bg-[#F7F6F2] border-[#E2DFD6] hover:border-[#183B35]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#183B35]">
                          {cand.destination.name}
                        </span>
                        <span className="font-mono text-[11px] text-[#5A635E]">
                          ~{cand.distanceFromBaseKm} km
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5A635E] mt-0.5">
                        {cand.destination.state} · {cand.feasibilityLabel}
                      </p>
                      <p className="text-[11px] font-mono text-[#183B35] mt-1">
                        Transfer ~₹{cand.estimatedTransferGroupINR.toLocaleString('en-IN')} (~
                        {cand.estimatedTransferHours}h)
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Side-by-Side Original vs Extended Trip Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-[#F7F6F2] border border-[#E2DFD6] rounded-xl space-y-2">
              <p className="text-[11px] font-medium text-[#858C86]">ORIGINAL TRIP (PRESERVED)</p>
              <h3 className="font-serif text-xl text-[#183B35]">
                {proposal.originalDays} Days · {baseCostInput.destination.name}
              </h3>
              <p className="text-xs text-[#5A635E]">
                {formatDisplayDate(startDate)} → {formatDisplayDate(proposal.originalEndDate)}
              </p>
              <div className="pt-2 border-t border-[#E2DFD6] font-mono tabular-nums text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="font-sans text-[#5A635E]">Complete Trip Total</span>
                  <span className="font-semibold text-[#183B35]">
                    ₹{proposal.originalTotalINR.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[#5A635E]">Per Person</span>
                  <span>₹{proposal.originalPerPersonINR.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            <div className="p-4 bg-[#EEF3EF]/60 border border-[#183B35]/35 rounded-xl space-y-2">
              <p className="text-[11px] font-medium text-[#183B35]">
                EXTENDED PROPOSAL (+{proposal.extraDays} DAY{proposal.extraDays > 1 ? 'S' : ''})
              </p>
              <h3 className="font-serif text-xl text-[#183B35]">
                {proposal.extendedDays} Days ·{' '}
                {proposal.nearbyDestination
                  ? `${baseCostInput.destination.name} + ${proposal.nearbyDestination.destination.name}`
                  : baseCostInput.destination.name}
              </h3>
              <p className="text-xs text-[#5A635E]">
                {formatDisplayDate(startDate)} → {formatDisplayDate(proposal.extendedEndDate)}
              </p>
              <div className="pt-2 border-t border-[#183B35]/15 font-mono tabular-nums text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="font-sans text-[#5A635E]">Extended Complete Total</span>
                  <span className="font-semibold text-[#183B35]">
                    ₹{proposal.extendedTotalINR.toLocaleString('en-IN')} (+₹
                    {proposal.additionalCostINR.toLocaleString('en-IN')})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[#5A635E]">Extended Per Person</span>
                  <span>₹{proposal.extendedPerPersonINR.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Detailed Cost Diff Table */}
          <div className="border border-[#E2DFD6] rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#FAF9F6] border-b border-[#E2DFD6] text-[#5A635E]">
                  <th className="py-2.5 px-4 font-medium">Expense Category</th>
                  <th className="py-2.5 px-4 font-medium text-right">Original</th>
                  <th className="py-2.5 px-4 font-medium text-right">Extended</th>
                  <th className="py-2.5 px-4 font-medium text-right">Difference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DFD6] font-mono tabular-nums">
                {proposal.costBreakdownDiff
                  .filter((r) => r.originalINR > 0 || r.extendedINR > 0)
                  .map((row) => (
                    <tr key={row.label}>
                      <td className="py-2 px-4 font-sans text-[#222A27]">{row.label}</td>
                      <td className="py-2 px-4 text-right text-[#5A635E]">
                        ₹{row.originalINR.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2 px-4 text-right font-medium text-[#183B35]">
                        ₹{row.extendedINR.toLocaleString('en-IN')}
                      </td>
                      <td
                        className={`py-2 px-4 text-right font-semibold ${
                          row.deltaINR > 0
                            ? 'text-[#94391D]'
                            : row.deltaINR < 0
                              ? 'text-[#183B35]'
                              : 'text-[#858C86]'
                        }`}
                      >
                        {row.deltaINR === 0
                          ? '—'
                          : `${row.deltaINR > 0 ? '+' : '−'}₹${Math.abs(row.deltaINR).toLocaleString('en-IN')}`}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {/* Preview of Added Days */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#183B35] flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" />
              New days added to itinerary ({proposal.extraDays})
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {proposal.extendedItinerary.days.slice(proposal.originalDays).map((day) => (
                <div
                  key={day.dayNumber}
                  className="p-3.5 bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg text-xs space-y-1"
                >
                  <p className="font-semibold text-[#183B35]">
                    Day {day.dayNumber} · {day.theme}
                  </p>
                  <ul className="text-[#5A635E] space-y-0.5">
                    {day.stops.map((s) => (
                      <li key={s.id}>
                        · {s.startTime} — {s.title}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* Provider Recheck Notices */}
          <div className="p-3.5 bg-[#FBF7EE] border border-[#C99B57]/35 rounded-lg space-y-1.5 text-xs text-[#6F4B15]">
            <p className="font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Important Provider Recheck Notice (Non-Booking Platform)
            </p>
            {proposal.providerRecheckNotices.map((notice, idx) => (
              <p key={idx} className="leading-relaxed">
                · {notice}
              </p>
            ))}
          </div>

          {/* Hard BudgetLock Gate on Extended Proposal */}
          {isLockedByBudget ? (
            <div className="p-4 bg-[#FDF6F3] border border-[#D77B55]/45 rounded-xl space-y-3">
              <div className="flex items-start gap-2.5 text-xs text-[#7C2E14]">
                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[#94391D]" />
                <div className="space-y-1">
                  <p className="font-semibold text-sm">
                    This selection exceeds your available travel budget.
                  </p>
                  <p className="leading-relaxed">{proposal.budgetLock.warningMessage}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#D77B55]/25">
                <span className="text-xs font-mono text-[#94391D]">
                  Additional budget needed: +₹
                  {proposal.budgetLock.additionalAmountRequiredINR.toLocaleString('en-IN')}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onRequestExtendBudget(
                      proposal.budgetLock.additionalAmountRequiredINR,
                      proposal.budgetLock.proposedLabel
                    )
                  }
                  className="px-4 py-2 bg-[#D77B55] text-white text-xs font-medium rounded-lg hover:bg-[#BF6642] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  Extend My Budget (+₹
                  {proposal.budgetLock.additionalAmountRequiredINR.toLocaleString('en-IN')})
                </button>
              </div>
            </div>
          ) : (
            <div className="p-3.5 bg-[#EEF3EF] border border-[#183B35]/20 rounded-xl text-xs text-[#183B35] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Extended trip fits within your approved ₹
                {baseCostInput.approvedBudgetGroupINR.toLocaleString('en-IN')} budget (including protected Emergency Reserve).
              </span>
            </div>
          )}

          {/* Modal Footer Actions */}
          <div className="pt-4 border-t border-[#E2DFD6] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 border border-[#E2DFD6] text-[#222A27] text-xs font-medium rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
            >
              Keep Original {proposal.originalDays}-Day Trip
            </button>

            <button
              type="button"
              disabled={isLockedByBudget}
              onClick={() => onApproveExtension(proposal)}
              className="px-5 py-2.5 bg-[#183B35] text-white text-xs font-medium rounded-lg hover:bg-[#112B26] disabled:bg-[#EFECE5] disabled:text-[#858C86] disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {isLockedByBudget ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  Extend Budget First to Apply
                </>
              ) : (
                <>
                  Approve &amp; Apply {proposal.extendedDays}-Day Extended Trip
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

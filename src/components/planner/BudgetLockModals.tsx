import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  History,
  Lock,
  ShieldAlert,
  TrendingUp,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BudgetExtensionEntry,
  BudgetLockAlternativeAction,
  BudgetLockEvaluation,
} from '../../types/travel';
import { formatDisplayDate } from '../../services/priceReliabilityService';

interface BudgetLockWarningModalProps {
  open: boolean;
  evaluation: BudgetLockEvaluation | null;
  onClose: () => void;
  onApplyAlternative: (alt: BudgetLockAlternativeAction) => void;
  onOpenExtendBudget: (suggestedAmountINR: number, triggeredByLabel: string) => void;
}

export function BudgetLockWarningModal({
  open,
  evaluation,
  onClose,
  onApplyAlternative,
  onOpenExtendBudget,
}: BudgetLockWarningModalProps) {
  if (!open || !evaluation || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="budget-lock-title"
      className="fixed inset-0 z-[70] bg-[#183B35]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl bg-white border border-[#E2DFD6] rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-[#FDF6F3] border-b border-[#D77B55]/30 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#D77B55]/15 text-[#94391D] flex items-center justify-center shrink-0 mt-0.5">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-medium text-[#94391D]">Yatra Wise Hard BudgetLock</p>
              <h2 id="budget-lock-title" className="font-serif text-2xl text-[#183B35] mt-0.5">
                This selection exceeds your available travel budget.
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close BudgetLock warning"
            className="p-1.5 text-[#5A635E] hover:text-[#183B35] rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <p className="text-sm text-[#222A27] leading-relaxed">{evaluation.warningMessage}</p>

          {/* Exact Financial Comparison Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F7F6F2] border border-[#E2DFD6] rounded-xl p-4">
            <div>
              <p className="text-[11px] text-[#858C86]">Original budget</p>
              <p className="font-mono text-sm font-semibold tabular-nums text-[#222A27] mt-0.5">
                ₹{evaluation.originalBudgetINR.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#858C86]">Approved budget</p>
              <p className="font-mono text-sm font-semibold tabular-nums text-[#183B35] mt-0.5">
                ₹{evaluation.currentApprovedBudgetINR.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#858C86]">Projected total</p>
              <p className="font-mono text-sm font-semibold tabular-nums text-[#94391D] mt-0.5">
                ₹{evaluation.projectedCompleteTotalINR.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#858C86]">Additional needed</p>
              <p className="font-mono text-sm font-semibold tabular-nums text-[#94391D] mt-0.5">
                +₹{evaluation.additionalAmountRequiredINR.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          {/* Emergency Reserve Protection Callout */}
          <div className="p-3.5 bg-[#FBF7EE] border border-[#C99B57]/35 rounded-lg flex items-start gap-2.5 text-xs text-[#6F4B15]">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#94641B]" />
            <span>
              <strong>Emergency Reserve Protected:</strong> Your ₹
              {evaluation.reserveAmountINR.toLocaleString('en-IN')} emergency contingency reserve is kept separate and will never be automatically spent to make over-budget upgrades look affordable.
            </span>
          </div>

          {/* Option 1 & 2: Affordable Alternatives / Reduce Existing Expenses */}
          {evaluation.alternatives.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-[#5A635E]">
                Option 1 &amp; 2 — Choose an affordable alternative or reduce an existing expense
              </p>
              <div className="space-y-2">
                {evaluation.alternatives.slice(0, 3).map((alt) => (
                  <div
                    key={alt.id}
                    className="p-3.5 bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg flex items-center justify-between gap-3"
                  >
                    <div className="text-xs">
                      <p className="font-semibold text-[#183B35]">{alt.title}</p>
                      <p className="text-[#5A635E] mt-0.5">{alt.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onApplyAlternative(alt)}
                      className="shrink-0 px-3 py-1.5 bg-[#183B35] text-white text-xs font-mono tabular-nums rounded-lg hover:bg-[#112B26] cursor-pointer"
                    >
                      Save ₹{alt.savingsINR.toLocaleString('en-IN')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Disabled Confirmation Proof + Explicit Extend CTA */}
          <div className="pt-4 border-t border-[#E2DFD6] flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-2.5">
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="px-3.5 py-2.5 bg-[#EFECE5] text-[#858C86] text-xs font-medium rounded-lg border border-[#E2DFD6] cursor-not-allowed inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              Selection Locked (Over Budget)
            </button>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2.5 border border-[#E2DFD6] text-[#222A27] text-xs font-medium rounded-lg hover:bg-[#F7F6F2] cursor-pointer whitespace-nowrap"
              >
                Keep Current Plan
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenExtendBudget(
                    evaluation.additionalAmountRequiredINR,
                    evaluation.proposedLabel
                  )
                }
                className="px-4 py-2.5 bg-[#D77B55] text-white text-xs font-medium rounded-lg hover:bg-[#BF6642] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                Extend My Budget (+₹{evaluation.additionalAmountRequiredINR.toLocaleString('en-IN')})
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

interface ExtendBudgetModalProps {
  open: boolean;
  originalBudgetGroupINR: number;
  currentApprovedBudgetGroupINR: number;
  currentTripTotalINR: number;
  suggestedAdditionalINR: number;
  triggeredByLabel?: string;
  history: BudgetExtensionEntry[];
  onClose: () => void;
  onApproveExtension: (additionalAmountINR: number, reason: string) => void;
}

export function ExtendBudgetModal({
  open,
  originalBudgetGroupINR,
  currentApprovedBudgetGroupINR,
  currentTripTotalINR,
  suggestedAdditionalINR,
  triggeredByLabel,
  history,
  onClose,
  onApproveExtension,
}: ExtendBudgetModalProps) {
  const defaultAdd = Math.max(500, Math.ceil(suggestedAdditionalINR / 100) * 100 || 1000);
  const [additionalAmount, setAdditionalAmount] = useState<number>(defaultAdd);
  const [reason, setReason] = useState<string>(
    triggeredByLabel ? `Unlock: ${triggeredByLabel}` : 'Approved trip comfort or duration upgrade'
  );

  useEffect(() => {
    if (open) {
      const nextDefault =
        suggestedAdditionalINR > 0
          ? Math.max(100, suggestedAdditionalINR)
          : 2000;
      setAdditionalAmount(nextDefault);
      setReason(
        triggeredByLabel
          ? `Unlock: ${triggeredByLabel}`
          : 'Approved trip comfort or duration upgrade'
      );
    }
  }, [open, suggestedAdditionalINR, triggeredByLabel]);

  if (!open || typeof document === 'undefined') return null;

  const safeAdd = Math.max(100, Math.round(Number(additionalAmount) || 0));
  const newProposedBudget = currentApprovedBudgetGroupINR + safeAdd;
  const totalExtensionsAfter = newProposedBudget - originalBudgetGroupINR;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="extend-budget-title"
      className="fixed inset-0 z-[70] bg-[#183B35]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg bg-white border border-[#E2DFD6] rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 bg-[#183B35] text-[#F7F6F2] flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-[#D8E4DC]">Explicit Budget Governance</p>
            <h2 id="extend-budget-title" className="font-serif text-2xl mt-0.5">
              Extend My Budget
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Extend My Budget dialog"
            className="p-1.5 text-[#D8E4DC] hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <p className="text-xs text-[#5A635E] leading-relaxed">
            Your original budget (₹{originalBudgetGroupINR.toLocaleString('en-IN')}) stays permanently recorded. Approving an extension adds a transparent, auditable increment to your approved spending ceiling.
          </p>

          {/* Financial Breakdown */}
          <div className="bg-[#F7F6F2] border border-[#E2DFD6] rounded-xl p-4 space-y-2.5 text-xs">
            <div className="flex justify-between font-mono tabular-nums">
              <span className="font-sans text-[#5A635E]">Original Budget (Immutable)</span>
              <span className="font-semibold text-[#222A27]">
                ₹{originalBudgetGroupINR.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between font-mono tabular-nums">
              <span className="font-sans text-[#5A635E]">Current Approved Budget</span>
              <span className="font-semibold text-[#183B35]">
                ₹{currentApprovedBudgetGroupINR.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between font-mono tabular-nums">
              <span className="font-sans text-[#5A635E]">Current Trip Total</span>
              <span className="text-[#222A27]">
                ₹{currentTripTotalINR.toLocaleString('en-IN')}
              </span>
            </div>
            {suggestedAdditionalINR > 0 && (
              <div className="flex justify-between font-mono tabular-nums text-[#94391D]">
                <span className="font-sans font-medium">Minimum Required for Pending Selection</span>
                <span className="font-semibold">
                  +₹{suggestedAdditionalINR.toLocaleString('en-IN')}
                </span>
              </div>
            )}
            <div className="pt-2.5 border-t border-[#E2DFD6] flex justify-between font-mono tabular-nums text-sm">
              <span className="font-sans font-semibold text-[#183B35]">New Proposed Approved Budget</span>
              <span className="font-semibold text-[#183B35]">
                ₹{newProposedBudget.toLocaleString('en-IN')}
              </span>
            </div>
            <p className="text-[11px] font-mono text-[#5A635E]">
              Record preview: Original ₹{originalBudgetGroupINR.toLocaleString('en-IN')} + ₹
              {totalExtensionsAfter.toLocaleString('en-IN')} extension = ₹
              {newProposedBudget.toLocaleString('en-IN')}
            </p>
          </div>

          {/* Custom Extension Amount + Quick Increment Buttons */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="extend-budget-amount"
                className="block text-xs font-medium text-[#222A27] mb-1.5"
              >
                Additional budget amount to approve (₹)
              </label>
              <input
                id="extend-budget-amount"
                type="number"
                min={100}
                max={500000}
                step={100}
                value={additionalAmount}
                onChange={(e) => setAdditionalAmount(Math.max(100, Number(e.target.value) || 0))}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg focus:outline-none focus:border-[#183B35]"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {suggestedAdditionalINR > 0 && (
                  <button
                    type="button"
                    onClick={() => setAdditionalAmount(suggestedAdditionalINR)}
                    className="px-2.5 py-1 text-[11px] font-mono bg-[#FDF6F3] text-[#94391D] border border-[#D77B55]/35 rounded-md hover:bg-[#FAE9E1] cursor-pointer"
                  >
                    Exact +₹{suggestedAdditionalINR.toLocaleString('en-IN')}
                  </button>
                )}
                {[1000, 2500, 5000, 10000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAdditionalAmount(preset)}
                    className="px-2.5 py-1 text-[11px] font-mono bg-[#F7F6F2] text-[#222A27] border border-[#E2DFD6] rounded-md hover:border-[#183B35]/40 cursor-pointer"
                  >
                    +₹{preset.toLocaleString('en-IN')}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="extend-budget-reason"
                className="block text-xs font-medium text-[#222A27] mb-1.5"
              >
                Reason for extension (saved in budget history)
              </label>
              <input
                id="extend-budget-reason"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Upgrade to heritage stay or add scenic detour"
                className="w-full px-3.5 py-2.5 text-xs bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg focus:outline-none focus:border-[#183B35]"
              />
            </div>
          </div>

          {/* Audit History */}
          {history.length > 0 && (
            <div className="pt-3 border-t border-[#E2DFD6] space-y-2">
              <p className="text-xs font-medium text-[#5A635E] flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" />
                Approved budget extension history ({history.length})
              </p>
              <div className="space-y-1.5 max-h-28 overflow-y-auto">
                {history.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-2.5 bg-[#F7F6F2] rounded-lg flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div>
                      <p className="font-medium text-[#222A27]">{entry.reason}</p>
                      <p className="text-[#858C86]">
                        {formatDisplayDate(entry.timestampIso.slice(0, 10))}
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-[#183B35] tabular-nums shrink-0">
                      +₹{entry.additionalAmountINR.toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Explicit Approval Actions */}
          <div className="pt-4 border-t border-[#E2DFD6] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 border border-[#E2DFD6] text-[#222A27] text-xs font-medium rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onApproveExtension(safeAdd, reason)}
              className="px-5 py-2.5 bg-[#183B35] text-white text-xs font-medium rounded-lg hover:bg-[#112B26] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Approve +₹{safeAdd.toLocaleString('en-IN')} Extension
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

interface EmergencyReserveWarningBannerProps {
  reserveINR: number;
  overrunINR: number;
  onExtendBudget: () => void;
}

export function EmergencyReserveWarningBanner({
  reserveINR,
  overrunINR,
  onExtendBudget,
}: EmergencyReserveWarningBannerProps) {
  return (
    <div className="p-4 bg-[#FDF6F3] border border-[#D77B55]/40 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#7C2E14]">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#A84F2D]" />
        <p className="leading-relaxed">
          <strong>Emergency Reserve Encroachment Warning:</strong> Current selections leave ₹
          {overrunINR.toLocaleString('en-IN')} uncovered inside your protected ₹
          {reserveINR.toLocaleString('en-IN')} Emergency Reserve. Trim expenses or explicitly approve a budget extension.
        </p>
      </div>
      <button
        type="button"
        onClick={onExtendBudget}
        className="shrink-0 px-3.5 py-2 bg-[#D77B55] text-white font-medium rounded-lg hover:bg-[#BF6642] cursor-pointer"
      >
        Extend My Budget
      </button>
    </div>
  );
}

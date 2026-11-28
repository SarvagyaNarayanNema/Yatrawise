import { AlertTriangle, CheckCircle2, ShieldAlert, TrendingUp } from 'lucide-react';
import { CompleteTripCostSummary } from '../../types/travel';
import { EmergencyReserveWarningBanner } from './BudgetLockModals';

interface CompactLiveBudgetBarProps {
  costSummary: CompleteTripCostSummary;
  onExtendBudget: () => void;
  onOpenFinalBill?: () => void;
  showFinalBillShortcut?: boolean;
}

/**
 * Unobtrusive, minimal live budget indicator displayed during trip selection.
 * Shows only:
 *  - Current estimated trip cost
 *  - Remaining approved budget (or exact overrun when over budget)
 *  - Within-budget / tight / over-budget status
 * Preserves BudgetLock visibility and Emergency Reserve protection warnings.
 */
export default function CompactLiveBudgetBar({
  costSummary,
  onExtendBudget,
  onOpenFinalBill,
  showFinalBillShortcut = false,
}: CompactLiveBudgetBarProps) {
  const isOver = costSummary.exceedsApprovedBudget;
  const isTight = !isOver && costSummary.status === 'tight';

  const statusText = isOver
    ? costSummary.touchesEmergencyReserve
      ? 'Reserve encroached'
      : 'Over budget'
    : isTight
      ? 'Within budget · Tight'
      : 'Within budget';

  return (
    <section
      aria-label="Live Budget Indicator"
      data-testid="compact-live-budget-bar"
      className="space-y-2.5"
    >
      <div
        className={`rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 transition-colors ${
          isOver
            ? 'bg-[#FDF6F3] border-[#D77B55]/50'
            : 'bg-white border-[#E2DFD6]'
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono tabular-nums text-xs">
          <div className="flex items-baseline gap-2">
            <span className="font-sans text-[11px] text-[#5A635E]">Est. trip cost</span>
            <span
              data-testid="compact-estimated-cost"
              className={`text-sm font-semibold ${
                isOver ? 'text-[#94391D]' : 'text-[#183B35]'
              }`}
            >
              ₹{costSummary.estimatedCompleteTripINR.toLocaleString('en-IN')}
            </span>
          </div>

          <span className="hidden sm:inline-block h-3.5 w-px bg-[#E2DFD6]" aria-hidden="true" />

          <div className="flex items-baseline gap-2">
            <span className="font-sans text-[11px] text-[#5A635E]">
              {isOver ? 'Over approved budget' : 'Remaining budget'}
            </span>
            <span
              data-testid="compact-remaining-budget"
              className={`text-sm font-semibold ${
                isOver ? 'text-[#94391D]' : 'text-[#183B35]'
              }`}
            >
              {isOver
                ? `+₹${costSummary.overrunAmountINR.toLocaleString('en-IN')}`
                : `₹${costSummary.remainingSpendableBudgetINR.toLocaleString('en-IN')}`}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            data-testid="compact-budget-status"
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
              isOver
                ? 'text-[#94391D]'
                : isTight
                  ? 'text-[#8A5A12]'
                  : 'text-[#183B35]'
            }`}
          >
            {isOver ? (
              costSummary.touchesEmergencyReserve ? (
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{statusText}</span>
          </span>

          {isOver && (
            <button
              type="button"
              onClick={onExtendBudget}
              className="px-2.5 py-1 text-[11px] font-medium bg-[#183B35] text-[#F7F6F2] rounded-md hover:bg-[#112B26] inline-flex items-center gap-1 cursor-pointer"
            >
              <TrendingUp className="w-3 h-3 text-[#D77B55]" />
              Extend Budget
            </button>
          )}

          {showFinalBillShortcut && onOpenFinalBill && (
            <button
              type="button"
              onClick={onOpenFinalBill}
              className="text-[11px] font-medium text-[#183B35] hover:text-[#D77B55] underline underline-offset-4 cursor-pointer"
            >
              Review final bill →
            </button>
          )}
        </div>
      </div>

      {costSummary.touchesEmergencyReserve && (
        <EmergencyReserveWarningBanner
          reserveINR={costSummary.emergencyReserveINR}
          overrunINR={costSummary.overrunAmountINR}
          onExtendBudget={onExtendBudget}
        />
      )}
    </section>
  );
}

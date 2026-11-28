import {
  Calendar,
  CheckCircle2,
  CloudSun,
  Info,
  Lock,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { DateAdvisorResult, DateWindowRecommendation } from '../../types/travel';
import { formatDisplayDate } from '../../services/priceReliabilityService';

interface DateAdvisorPanelProps {
  advisor: DateAdvisorResult;
  onRequestApplyWindow: (windowRec: DateWindowRecommendation) => void;
  checkWindowExceedsBudget: (windowRec: DateWindowRecommendation) => {
    exceeds: boolean;
    overrunINR: number;
  };
}

export default function DateAdvisorPanel({
  advisor,
  onRequestApplyWindow,
  checkWindowExceedsBudget,
}: DateAdvisorPanelProps) {
  const current = advisor.selectedEvaluation;

  return (
    <section className="bg-white border border-[#E2DFD6] rounded-xl p-5 sm:p-6 space-y-6">
      <div className="pb-5 border-b border-[#E2DFD6]">
        <p className="text-xs font-medium text-[#858C86]">
          Module D · Smart Date Advisor · {advisor.destinationName}
        </p>
        <h2 className="font-serif text-2xl sm:text-3xl text-[#183B35] mt-0.5">
          Seasonal timing &amp; alternative travel windows
        </h2>
        <p className="text-xs text-[#5A635E] mt-1">
          Evaluates your selected dates against historical Indian regional seasonality, crowd patterns, and festivals. Never changes your dates without explicit approval.
        </p>
      </div>

      {/* Selected Window Evaluation */}
      <div className="p-5 bg-[#F7F6F2] border border-[#183B35]/25 rounded-xl space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-[#183B35] inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              Current Selected Window · {formatDisplayDate(current.startDate)} to{' '}
              {formatDisplayDate(current.endDate)}
            </p>
            <p className="font-serif text-xl text-[#183B35] mt-0.5">
              {current.seasonType} · {current.crowdLevel} Historical Crowds
            </p>
          </div>
          <div className="text-left sm:text-right font-mono tabular-nums">
            <p className="text-base font-semibold text-[#183B35]">
              Est. ₹{current.estimatedTripTotalINR.toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-[#5A635E]">
              Seasonal index ×{current.priceMultiplier.toFixed(2)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-2 border-t border-[#E2DFD6]">
          <div>
            <p className="font-medium text-[#183B35] mb-0.5">Historical Climate</p>
            <p className="text-[#5A635E] leading-relaxed">{current.historicalClimateSummary}</p>
          </div>
          <div>
            <p className="font-medium text-[#183B35] mb-0.5">Festivals &amp; Events</p>
            <p className="text-[#5A635E] leading-relaxed">{current.festivalOrEventNote}</p>
          </div>
          <div>
            <p className="font-medium text-[#183B35] mb-0.5">Attraction Operations</p>
            <p className="text-[#5A635E] leading-relaxed">{current.attractionScheduleNote}</p>
          </div>
        </div>
      </div>

      {/* Alternative Travel Windows */}
      <div className="space-y-3">
        <p className="text-xs font-medium text-[#5A635E]">
          Alternative date windows to compare ({advisor.alternatives.length})
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {advisor.alternatives.map((alt) => {
            const savesMoney = alt.savingsVsCurrentINR > 0;
            const budgetCheck = checkWindowExceedsBudget(alt);

            return (
              <div
                key={alt.id}
                className="p-4 bg-white border border-[#E2DFD6] rounded-xl flex flex-col justify-between gap-4 hover:border-[#183B35]/35 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-medium text-[#858C86]">{alt.label}</p>
                      <h3 className="font-serif text-lg text-[#183B35] mt-0.5">
                        {formatDisplayDate(alt.startDate)} – {formatDisplayDate(alt.endDate)}
                      </h3>
                    </div>
                  </div>

                  <div className="p-2.5 bg-[#F7F6F2] rounded-lg flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="font-semibold text-[#183B35]">
                      ~₹{alt.estimatedTripTotalINR.toLocaleString('en-IN')}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                        savesMoney ? 'text-[#183B35]' : 'text-[#94391D]'
                      }`}
                    >
                      {savesMoney ? (
                        <>
                          <TrendingDown className="w-3.5 h-3.5" />
                          Est. −₹{alt.savingsVsCurrentINR.toLocaleString('en-IN')}
                        </>
                      ) : alt.savingsVsCurrentINR === 0 ? (
                        'Same est. band'
                      ) : (
                        <>
                          <TrendingUp className="w-3.5 h-3.5" />
                          Est. +₹{Math.abs(alt.savingsVsCurrentINR).toLocaleString('en-IN')}
                        </>
                      )}
                    </span>
                  </div>

                  <p className="text-[11px] text-[#5A635E]">
                    <strong>{alt.seasonType}</strong> · {alt.crowdLevel} crowds ·{' '}
                    {alt.festivalOrEventNote}
                  </p>

                  <div className="space-y-1 text-[11px]">
                    {alt.pros.slice(0, 2).map((pro, i) => (
                      <p key={i} className="text-[#183B35] flex items-start gap-1.5">
                        <CheckCircle2 className="w-3 h-3 shrink-0 mt-0.5" />
                        <span>{pro}</span>
                      </p>
                    ))}
                    {alt.cons.slice(0, 1).map((con, i) => (
                      <p key={i} className="text-[#8C531E] flex items-start gap-1.5">
                        <Info className="w-3 h-3 shrink-0 mt-0.5" />
                        <span>{con}</span>
                      </p>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onRequestApplyWindow(alt)}
                  className={`w-full py-2 px-3 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    budgetCheck.exceeds
                      ? 'bg-[#FDF6F3] text-[#94391D] border border-[#D77B55]/45 hover:bg-[#FAE9E1]'
                      : 'bg-[#183B35] text-white hover:bg-[#112B26]'
                  }`}
                >
                  {budgetCheck.exceeds ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      Review BudgetLock (+₹{budgetCheck.overrunINR.toLocaleString('en-IN')})
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      Switch to These Dates
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Explicit Truthfulness Disclaimers */}
      <div className="p-3.5 bg-[#FAF9F6] border border-[#E2DFD6] rounded-lg space-y-1 text-[11px] text-[#5A635E]">
        <p className="flex items-start gap-1.5">
          <CloudSun className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#183B35]" />
          <span>{advisor.liveWeatherDisclaimer}</span>
        </p>
        <p className="pl-5">{advisor.priceDisclaimer}</p>
      </div>
    </section>
  );
}

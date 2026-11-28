import test from 'node:test';
import assert from 'node:assert/strict';
import { getAllDestinations } from './catalogueService';
import { compareTransportOptions } from './transportComparisonService';
import { discoverRouteAlternatives } from './routeAlternativeService';
import {
  calculateCompleteTripCost,
  createBudgetExtensionEntry,
  getOptionalExperiencesForDestination,
} from './tripCostAndBudgetLockService';
import {
  THERMAL_LEDGER_INVOICE_DISCLAIMER,
  buildTripReceiptModel,
  computeCostReliability,
  computeTripRevisionComparison,
  createTripVersionSnapshot,
  formatTripSummaryShareText,
  generateTripSummaryPdfBytes,
} from './tripReceiptService';

function buildFixture(overrides: {
  originalBudget?: number;
  approvedBudget?: number;
  extensionAmount?: number;
  includeOptionalExp?: boolean;
  accommodationId?: string;
  days?: number;
}) {
  const destination = getAllDestinations().find((d) => d.name === 'Jaipur');
  assert.ok(destination, 'Jaipur destination fixture must exist');

  const travellers = 2;
  const days = overrides.days ?? 3;
  const originCity = 'Delhi';

  const transportComp = compareTransportOptions({
    originCity,
    destination,
    travellers,
    tripDirection: 'round_trip',
    preferredMode: 'train',
  });
  const selectedTransportOption =
    transportComp.options.find((o) => o.mode === 'train' && o.available) ??
    transportComp.options[0];

  const routes = discoverRouteAlternatives({
    originCity,
    destination,
    transportMode: selectedTransportOption.mode,
    preference: 'scenic',
    travellers,
  });
  const activeRouteOption = routes[0] ?? null;

  const optionalExps = overrides.includeOptionalExp
    ? getOptionalExperiencesForDestination(destination).slice(0, 1)
    : [];

  const originalBudget = overrides.originalBudget ?? 35000;
  const extensions =
    overrides.extensionAmount && overrides.extensionAmount > 0
      ? [
          createBudgetExtensionEntry({
            previousApprovedBudgetINR: originalBudget,
            additionalAmountINR: overrides.extensionAmount,
            reason: 'Heritage stay upgrade',
          }),
        ]
      : [];
  const approvedBudget =
    overrides.approvedBudget ??
    originalBudget + extensions.reduce((s, e) => s + e.additionalAmountINR, 0);

  const costSummary = calculateCompleteTripCost({
    originCity,
    destination,
    days,
    travellers,
    originalBudgetGroupINR: originalBudget,
    approvedBudgetGroupINR: approvedBudget,
    budgetInputType: 'total_group',
    travelStyle: 'balanced',
    tripDirection: 'round_trip',
    selectedTransportOption,
    selectedRouteOption: activeRouteOption,
    selectedRouteStopIds: [],
    accommodationId: overrides.accommodationId,
    selectedOptionalExperiences: optionalExps,
  });

  const receipt = buildTripReceiptModel({
    destination,
    originCity,
    days,
    travellers,
    startDate: '2026-12-12',
    flexibleDates: false,
    travelStyle: 'balanced',
    tripDirection: 'round_trip',
    selectedTransportOption,
    activeRouteOption,
    selectedRouteStopIds: [],
    foodPreference: 'Local Specialties',
    attractionsCount: 6,
    selectedOptionalExperiences: optionalExps,
    costSummary,
    budgetExtensions: extensions,
    issuedDate: new Date('2026-11-28T10:00:00Z'),
  });

  return { destination, costSummary, receipt };
}

test('within-budget receipt maps all 9 spendable categories with zero double-counting and separates Emergency Reserve', () => {
  const { costSummary, receipt } = buildFixture({
    originalBudget: 40000,
    includeOptionalExp: true,
  });

  assert.equal(receipt.canGenerateConfirmedBill, true);
  assert.equal(receipt.receiptStatus, 'confirmed');
  assert.equal(receipt.expenseLines.length, 9);
  assert.equal(receipt.invoiceDisclaimer, THERMAL_LEDGER_INVOICE_DISCLAIMER);

  const expenseSum = receipt.expenseLines.reduce((sum, row) => sum + row.groupAmountINR, 0);
  assert.equal(
    expenseSum,
    costSummary.spendableTripCostINR,
    'Sum of 9 spendable expense rows must equal spendableTripCostINR exactly'
  );
  assert.equal(
    receipt.plannedSpendableSubtotalINR + receipt.emergencyReserveINR,
    receipt.budgetSummary.completeEstimatedTripCostINR,
    'Planned spendable + protected Emergency Reserve must equal Complete Estimated Trip Cost'
  );
  assert.equal(receipt.budgetSummary.overrunAmountINR, 0);
  assert.ok(receipt.budgetSummary.remainingBudgetINR >= 0);
});

test('Trip Cost Confidence calculates real INR-weighted percentages summing to 100%', () => {
  const { costSummary, receipt } = buildFixture({ originalBudget: 40000 });
  const rel = computeCostReliability(costSummary);

  assert.equal(
    rel.providerSourcedPct + rel.userEnteredPct + rel.estimatedPct,
    100,
    'Cost reliability percentages must sum cleanly to 100%'
  );
  assert.equal(
    rel.providerSourcedINR + rel.userEnteredINR + rel.estimatedINR,
    costSummary.spendableTripCostINR,
    'Cost reliability INR buckets must equal spendableTripCostINR'
  );
  assert.equal(receipt.costReliability.estimatedPct, rel.estimatedPct);
  assert.ok(rel.tierBreakdown.length > 0);
  if (rel.estimatedPct > 0) {
    assert.match(rel.explanationNote, /approximate|differ/i);
  }
});

test('Original vs Revised comparison detects savings, additional spending, and changed selections', () => {
  const baseline = buildFixture({ originalBudget: 45000, includeOptionalExp: true });
  const cheaper = buildFixture({ originalBudget: 45000, includeOptionalExp: false });
  const extended = buildFixture({ originalBudget: 45000, includeOptionalExp: true, days: 5 });

  const baseSnap = createTripVersionSnapshot(baseline.receipt, {
    selectedRouteStopIds: [],
    optionalExperienceIds: ['opt-heritage-walk'],
    versionNumber: 1,
  });
  const cheaperSnap = createTripVersionSnapshot(cheaper.receipt, {
    selectedRouteStopIds: [],
    optionalExperienceIds: [],
    versionNumber: 2,
  });
  const extendedSnap = createTripVersionSnapshot(extended.receipt, {
    selectedRouteStopIds: [],
    optionalExperienceIds: ['opt-heritage-walk'],
    versionNumber: 3,
  });

  const savedDiff = computeTripRevisionComparison(baseSnap, cheaperSnap);
  assert.equal(savedDiff.hasChanges, true);
  assert.ok(savedDiff.savingsINR > 0, 'Removing optional experience must report positive savings');
  assert.equal(savedDiff.additionalSpendingINR, 0);
  assert.ok(savedDiff.changedFields.some((c) => c.field === 'Additional Experiences'));

  const extraDiff = computeTripRevisionComparison(baseSnap, extendedSnap);
  assert.equal(extraDiff.hasChanges, true);
  assert.ok(extraDiff.additionalSpendingINR > 0, 'Extending days must report additional spending');
  assert.equal(extraDiff.savingsINR, 0);
  assert.ok(extraDiff.changedFields.some((c) => c.field === 'Duration'));
});

test('extended-budget receipt preserves Original Budget and tracks Amount Extended transparently', () => {
  const { receipt } = buildFixture({
    originalBudget: 15000,
    extensionAmount: 15000,
  });

  assert.equal(receipt.canGenerateConfirmedBill, true);
  assert.equal(receipt.budgetSummary.originalBudgetINR, 15000);
  assert.equal(receipt.budgetSummary.approvedExtendedBudgetINR, 30000);
  assert.equal(receipt.budgetSummary.amountExtendedINR, 15000);
  assert.equal(receipt.budgetSummary.hasBudgetExtension, true);
  assert.equal(receipt.budgetSummary.extensions.length, 1);
});

test('over-budget and emergency reserve encroachment strictly block confirmed bill generation', () => {
  const over = buildFixture({ originalBudget: 5000 });
  assert.equal(over.receipt.canGenerateConfirmedBill, false);
  assert.equal(over.receipt.receiptStatus, 'provisional_over_budget');
  assert.ok(over.receipt.budgetSummary.overrunAmountINR > 0);

  const baseline = buildFixture({ originalBudget: 50000 });
  const encroachingBudget = baseline.costSummary.spendableTripCostINR + 100;
  const reserveHit = buildFixture({
    originalBudget: encroachingBudget,
    approvedBudget: encroachingBudget,
  });
  assert.equal(reserveHit.receipt.touchesEmergencyReserve, true);
  assert.equal(reserveHit.receipt.canGenerateConfirmedBill, false);
  assert.equal(reserveHit.receipt.receiptStatus, 'provisional_over_budget');
});

test('share text and PDF binary export include Thermal Ledger branding, reliability, and non-invoice disclosure', () => {
  const { receipt } = buildFixture({ originalBudget: 40000 });

  const shareText = formatTripSummaryShareText(receipt);
  assert.match(shareText, /YATRA WISE/);
  assert.match(shareText, /Your entire journey, accounted for/);
  assert.match(shareText, /TRIP COST CONFIDENCE/);
  assert.match(shareText, /Estimated trip expenses — not a confirmed booking invoice/);

  const pdfBytes = generateTripSummaryPdfBytes(receipt);
  const pdfText = new TextDecoder().decode(pdfBytes);
  assert.ok(pdfText.startsWith('%PDF-1.4\n'), 'PDF must start with %PDF-1.4 header');
  assert.ok(pdfText.trimEnd().endsWith('%%EOF'), 'PDF must terminate with %%EOF');
  assert.match(pdfText, /YATRA WISE - THERMAL LEDGER/);
  assert.match(pdfText, /TRIP COST CONFIDENCE/);
  assert.match(pdfText, /Estimated trip expenses - not a confirmed booking invoice/);
});

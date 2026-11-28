import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BookmarkCheck,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Download,
  FastForward,
  History,
  Lock,
  Pencil,
  Receipt,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  playPaperFeedTickSound,
  playPaperTearSound,
  playPrinterActivateSound,
} from '../../services/printerSoundService';
import {
  UserAudioSettings,
  loadUserSettings,
  saveUserSettings,
  subscribeUserSettings,
} from '../../services/userSettingsService';
import {
  SpendableExpenseKey,
  TripLedgerVersionSnapshot,
  TripReceiptModel,
  computeTripRevisionComparison,
  createTripVersionSnapshot,
  formatTripSummaryShareText,
  generateTripSummaryPdfBlob,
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
import ExpenseInspectorPanel from './ExpenseInspectorPanel';

export type LedgerPhase =
  | 'idle'
  | 'activating'
  | 'printing'
  | 'tearing'
  | 'extracting'
  | 'settling'
  | 'interactive'
  | 'editing'
  | 'completed';

interface SlotGeometry {
  dx: number;
  dy: number;
  paperScale: number;
  isDesktop: boolean;
}

interface TripBillReceiptStageProps {
  receipt: TripReceiptModel;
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
  saving: boolean;
  saveToast: string;
  onGenerateBestFitItinerary: () => void;
  onEditSelections: (targetStage?: 'discover' | 'transport' | 'dates_stay') => void;
  onSaveTrip: () => void;
  onExtendBudget: () => void;
  onOpenExtendTrip: () => void;
  onSelectTransport: (option: TransportOptionItem) => void;
  onChangeTripDirection: (nextDirection: TripDirection) => void;
  onSelectStay: (stayId: string) => void;
  onChangeTravelStyle: (style: TravelStyle) => void;
  onChangeFoodPreference: (pref: 'Any' | 'Vegetarian' | 'Local Specialties') => void;
  onSelectRoute: (route: RouteAlternativeOption, stopIds: string[]) => void;
  onToggleRouteStop: (route: RouteAlternativeOption, stopId: string) => void;
  onToggleOptionalExp: (exp: OptionalExperienceItem) => void;
  onRestoreSnapshot: (snapshot: TripLedgerVersionSnapshot) => void;
}

function formatShortTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Just now';
  return parsed.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatShortDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Recent';
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function TripBillReceiptStage({
  receipt,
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
  saving,
  saveToast,
  onGenerateBestFitItinerary,
  onEditSelections,
  onSaveTrip,
  onExtendBudget,
  onOpenExtendTrip,
  onSelectTransport,
  onChangeTripDirection,
  onSelectStay,
  onChangeTravelStyle,
  onChangeFoodPreference,
  onSelectRoute,
  onToggleRouteStop,
  onToggleOptionalExp,
  onRestoreSnapshot,
}: TripBillReceiptStageProps) {
  const [phase, setPhase] = useState<LedgerPhase>('idle');
  const [revealedLineCount, setRevealedLineCount] = useState<number>(0);
  const [selectedExpenseKey, setSelectedExpenseKey] = useState<SpendableExpenseKey | null>(null);
  const [audioSettings, setAudioSettings] = useState<UserAudioSettings>(() => loadUserSettings());
  const soundEnabled = audioSettings.thermalPrinterSoundEnabled;
  const [showProvisionalEstimate, setShowProvisionalEstimate] = useState<boolean>(false);
  const [actionFeedback, setActionFeedback] = useState<string>('');
  const [copiedShareText, setCopiedShareText] = useState<boolean>(false);
  const [showShareFallbackText, setShowShareFallbackText] = useState<boolean>(false);
  const [slotGeometry, setSlotGeometry] = useState<SlotGeometry>({
    dx: 0,
    dy: 0,
    paperScale: 0.92,
    isDesktop: false,
  });

  // Original vs Revised Trip Versioning
  const [baselineSnapshot, setBaselineSnapshot] = useState<TripLedgerVersionSnapshot | null>(null);
  const [versionNumber, setVersionNumber] = useState<number>(1);

  const timersRef = useRef<number[]>([]);
  const audioSettingsRef = useRef<UserAudioSettings>(audioSettings);
  const lastDestinationIdRef = useRef<string>(destination.id);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const printerSlotRef = useRef<HTMLDivElement | null>(null);
  const receiptLandingRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    audioSettingsRef.current = audioSettings;
  }, [audioSettings]);

  useEffect(() => {
    return subscribeUserSettings((next) => {
      setAudioSettings(next);
    });
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  // Reset only when switching to a completely different destination (never during live expense edits!)
  useEffect(() => {
    if (lastDestinationIdRef.current !== destination.id) {
      lastDestinationIdRef.current = destination.id;
      clearTimers();
      setPhase('idle');
      setRevealedLineCount(0);
      setSelectedExpenseKey(null);
      setBaselineSnapshot(null);
      setVersionNumber(1);
      setShowProvisionalEstimate(false);
      setActionFeedback('');
      setCopiedShareText(false);
      setShowShareFallbackText(false);
    }
  }, [destination.id, clearTimers]);

  // If budget drops into over-budget state while animating, lock cleanly
  useEffect(() => {
    if (!receipt.canGenerateConfirmedBill && phase !== 'idle') {
      clearTimers();
      setPhase('idle');
      setRevealedLineCount(0);
      setSelectedExpenseKey(null);
    }
  }, [receipt.canGenerateConfirmedBill, phase, clearTimers]);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const totalExpenseRows = receipt.expenseLines.length;

  const isAnimating =
    phase === 'activating' ||
    phase === 'printing' ||
    phase === 'tearing' ||
    phase === 'extracting' ||
    phase === 'settling';

  const isDetached =
    phase === 'extracting' ||
    phase === 'settling' ||
    phase === 'interactive' ||
    phase === 'editing' ||
    phase === 'completed';

  const isInteractiveReady =
    phase === 'interactive' || phase === 'editing' || phase === 'completed';

  const isProvisionalVisible = !receipt.canGenerateConfirmedBill && showProvisionalEstimate;

  const isPaperRendered =
    phase === 'activating' ||
    phase === 'printing' ||
    phase === 'tearing' ||
    isDetached ||
    isProvisionalVisible;

  const isPaperVisible =
    phase === 'printing' || phase === 'tearing' || isDetached || isProvisionalVisible;

  const showTotalBlock =
    revealedLineCount >= totalExpenseRows ||
    phase === 'tearing' ||
    isDetached ||
    isProvisionalVisible;

  const showTopSerratedEdge =
    phase === 'tearing' || isDetached || isProvisionalVisible;

  const showFinalActions = receipt.canGenerateConfirmedBill && isInteractiveReady;

  // Live current snapshot & Original vs Revised comparison
  const currentSnapshot = useMemo(
    () =>
      createTripVersionSnapshot(receipt, {
        selectedRouteStopIds,
        optionalExperienceIds: selectedOptionalExpIds,
        versionNumber: versionNumber + 1,
      }),
    [receipt, selectedRouteStopIds, selectedOptionalExpIds, versionNumber]
  );

  // Capture initial baseline when receipt first becomes interactive
  useEffect(() => {
    if (isInteractiveReady && !baselineSnapshot) {
      setBaselineSnapshot(
        createTripVersionSnapshot(receipt, {
          selectedRouteStopIds,
          optionalExperienceIds: selectedOptionalExpIds,
          versionNumber: 1,
        })
      );
    }
  }, [
    isInteractiveReady,
    baselineSnapshot,
    receipt,
    selectedRouteStopIds,
    selectedOptionalExpIds,
  ]);

  const revisionComparison = useMemo(() => {
    if (!baselineSnapshot) return null;
    return computeTripRevisionComparison(baselineSnapshot, currentSnapshot);
  }, [baselineSnapshot, currentSnapshot]);

  const selectedExpenseRow = useMemo(() => {
    if (!selectedExpenseKey) return null;
    return receipt.expenseLines.find((row) => row.key === selectedExpenseKey) ?? null;
  }, [receipt.expenseLines, selectedExpenseKey]);

  const measureSlotToLandingGeometry = useCallback((): SlotGeometry => {
    if (typeof window === 'undefined') {
      return { dx: 0, dy: 0, paperScale: 0.92, isDesktop: false };
    }
    const isDesktop = window.innerWidth >= 1024;
    if (!isDesktop) {
      return { dx: 0, dy: -10, paperScale: 0.96, isDesktop: false };
    }
    const slotEl = printerSlotRef.current;
    const landingEl = receiptLandingRef.current;
    if (!slotEl || !landingEl) {
      return { dx: -440, dy: 120, paperScale: 0.84, isDesktop: true };
    }
    const slotRect = slotEl.getBoundingClientRect();
    const landingRect = landingEl.getBoundingClientRect();
    const slotCenterX = slotRect.left + slotRect.width / 2;
    const landingCenterX = landingRect.left + landingRect.width / 2;
    const dx = Math.round(slotCenterX - landingCenterX);
    const dy = Math.round(slotRect.bottom - landingRect.top - 6);
    const targetPaperWidth = Math.max(300, landingRect.width - 12);
    const slotFitWidth = Math.max(260, slotRect.width - 14);
    const paperScale = Number(Math.min(0.95, Math.max(0.76, slotFitWidth / targetPaperWidth)).toFixed(3));
    return { dx, dy, paperScale, isDesktop: true };
  }, []);

  const handleSkipAnimation = () => {
    clearTimers();
    setRevealedLineCount(totalExpenseRows);
    setPhase('interactive');
  };

  const handleStartReceiptPrint = () => {
    if (!receipt.canGenerateConfirmedBill || isAnimating) return;
    clearTimers();
    setActionFeedback('');
    setShowShareFallbackText(false);
    setSelectedExpenseKey(null);

    stageContainerRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });

    if (prefersReducedMotion) {
      setRevealedLineCount(totalExpenseRows);
      setPhase('interactive');
      return;
    }

    // Measure exact live coordinates so the SAME receipt object physically emerges out of the left printer slot
    const geom = measureSlotToLandingGeometry();
    setSlotGeometry(geom);
    setRevealedLineCount(0);

    // Stage 2: Activating (tactile button press + LED illuminate + snap receipt cleanly inside printer mouth while invisible)
    setPhase('activating');
    playPrinterActivateSound(
      audioSettingsRef.current.thermalPrinterSoundEnabled,
      audioSettingsRef.current.thermalPrinterVolume
    );

    // Stage 3 & 4: Continuous physical paper emergence + progressive line-by-line printing
    const printStartMs = 340;
    const stepIntervalMs = 145;
    timersRef.current.push(
      window.setTimeout(() => {
        setPhase('printing');
        setRevealedLineCount(1);
        playPaperFeedTickSound(
          audioSettingsRef.current.thermalPrinterSoundEnabled,
          audioSettingsRef.current.thermalPrinterVolume,
          0
        );
      }, printStartMs)
    );

    for (let i = 2; i <= totalExpenseRows; i += 1) {
      timersRef.current.push(
        window.setTimeout(() => {
          setRevealedLineCount(i);
          playPaperFeedTickSound(
            audioSettingsRef.current.thermalPrinterSoundEnabled,
            audioSettingsRef.current.thermalPrinterVolume,
            i - 1
          );
        }, printStartMs + (i - 1) * stepIntervalMs)
      );
    }

    // Stage 5: Paper feed stops -> brief pause -> realistic metallic cutter tearing & separation
    const tearStartMs = printStartMs + totalExpenseRows * stepIntervalMs + 260;
    timersRef.current.push(
      window.setTimeout(() => {
        setPhase('tearing');
        playPaperTearSound(
          audioSettingsRef.current.thermalPrinterSoundEnabled,
          audioSettingsRef.current.thermalPrinterVolume
        );
      }, tearStartMs)
    );

    // Stage 6: Detached receipt physically glides in 3D from LEFT printer slot to RIGHT floating showcase
    const extractStartMs = tearStartMs + 560;
    timersRef.current.push(
      window.setTimeout(() => {
        setPhase('extracting');
      }, extractStartMs)
    );

    // Settle softly into dimensional floating posture
    const settleStartMs = extractStartMs + 880;
    timersRef.current.push(
      window.setTimeout(() => {
        setPhase('settling');
      }, settleStartMs)
    );

    // Stage 7: Fully interactive floating travel ledger
    timersRef.current.push(
      window.setTimeout(() => {
        setPhase('interactive');
      }, settleStartMs + 320)
    );
  };

  const handleSelectExpenseRow = (key: SpendableExpenseKey) => {
    if (!isInteractiveReady && !isProvisionalVisible) return;
    if (selectedExpenseKey === key) {
      setSelectedExpenseKey(null);
      if (phase === 'editing') setPhase('interactive');
      return;
    }
    setSelectedExpenseKey(key);
    if (isInteractiveReady) {
      setPhase('editing');
    }
  };

  const handleCloseInspector = () => {
    setSelectedExpenseKey(null);
    if (phase === 'editing') {
      setPhase('interactive');
    }
  };

  const handleRestoreOriginal = () => {
    if (!baselineSnapshot) return;
    onRestoreSnapshot(baselineSnapshot);
    setActionFeedback('Restored your original Thermal Ledger selections and costs.');
  };

  const handleKeepRevised = () => {
    const nextVersion = versionNumber + 1;
    setVersionNumber(nextVersion);
    setBaselineSnapshot(
      createTripVersionSnapshot(receipt, {
        selectedRouteStopIds,
        optionalExperienceIds: selectedOptionalExpIds,
        versionNumber: nextVersion,
      })
    );
    setActionFeedback(`Locked revised ledger as Version ${nextVersion}.`);
  };

  const handleDownloadPdf = () => {
    try {
      const blob = generateTripSummaryPdfBlob(receipt);
      const url = URL.createObjectURL(blob);
      const slug = receipt.tripInfo.destinationName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const filename = `Yatra-Wise-Thermal-Ledger-${slug || 'india'}.pdf`;

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);

      setActionFeedback(`Downloaded ${filename} with your full expense ledger and reliability notes.`);
    } catch {
      setActionFeedback('Could not prepare PDF download in this browser session.');
    }
  };

  const handleShareTripSummary = async () => {
    const shareText = formatTripSummaryShareText(receipt);
    const shareTitle = `Yatra Wise Thermal Ledger · ${receipt.tripInfo.days}-Day ${receipt.tripInfo.destinationName}`;

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: shareTitle,
          text: shareText,
        });
        setActionFeedback('Trip summary shared.');
        return;
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
        setCopiedShareText(true);
        setActionFeedback('Privacy-safe trip summary copied to clipboard.');
        window.setTimeout(() => setCopiedShareText(false), 3000);
        return;
      }
    } catch {
      // Fallback to inline selectable text box
    }

    setShowShareFallbackText(true);
    setActionFeedback('Copy your formatted trip summary below to share.');
  };

  const handlePrimaryItineraryAction = () => {
    setPhase('completed');
    onGenerateBestFitItinerary();
  };

  // Compute exact 3D transform for the SINGLE continuous receipt shell
  const receiptShellStyle = useMemo((): CSSProperties => {
    if (isProvisionalVisible) {
      return {
        transform: 'translate3d(0px, 0px, 0px)',
        opacity: 1,
        transformOrigin: 'top center',
      };
    }

    if (phase === 'idle') {
      return {
        transform: 'translate3d(0px, -12px, 0px) scale(0.95)',
        opacity: 0,
        pointerEvents: 'none',
        transformOrigin: 'top center',
      };
    }

    if (phase === 'activating') {
      // Silently position the receipt directly inside the printer's horizontal exit mouth before revealing
      return {
        transform: `translate3d(${slotGeometry.dx}px, ${slotGeometry.dy}px, 0px) rotateX(-6deg) scale(${slotGeometry.paperScale})`,
        opacity: 0,
        transition: 'none',
        transformOrigin: 'top center',
        pointerEvents: 'none',
      };
    }

    if (phase === 'printing') {
      return {
        transform: `translate3d(${slotGeometry.dx}px, ${slotGeometry.dy}px, 2px) rotateX(-4.5deg) scale(${slotGeometry.paperScale})`,
        opacity: 1,
        transition: 'opacity 140ms ease-out',
        transformOrigin: 'top center',
        zIndex: 15,
      };
    }

    if (phase === 'tearing') {
      return {
        transform: `translate3d(${slotGeometry.dx}px, ${slotGeometry.dy + 16}px, 10px) rotateX(-1.5deg) rotateZ(-0.4deg) scale(${slotGeometry.paperScale})`,
        opacity: 1,
        transition: 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1)',
        transformOrigin: 'top center',
        zIndex: 25,
      };
    }

    if (phase === 'extracting') {
      return {
        transform: slotGeometry.isDesktop
          ? 'translate3d(0px, -4px, 26px) rotateY(-4.5deg) rotateX(1.6deg) rotateZ(0.85deg) scale(1)'
          : 'translate3d(0px, 0px, 8px) scale(1)',
        opacity: 1,
        transition:
          'transform 860ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 860ms ease-out',
        transformOrigin: 'top center',
        zIndex: 30,
      };
    }

    if (phase === 'settling') {
      return {
        transform: slotGeometry.isDesktop
          ? 'translate3d(0px, 0px, 14px) rotateY(-2deg) rotateX(0.8deg) rotateZ(0.3deg) scale(1)'
          : 'translate3d(0px, 0px, 0px) scale(1)',
        opacity: 1,
        transition: 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1)',
        transformOrigin: 'top center',
        zIndex: 20,
      };
    }

    // interactive / editing / completed — let .yw-receipt-floating-settled manage crisp 3D posture & hover-to-flatten
    return {
      opacity: 1,
      transformOrigin: 'top center',
      zIndex: 20,
    };
  }, [phase, slotGeometry, isProvisionalVisible]);

  const paperVisibleLineCount = isProvisionalVisible
    ? totalExpenseRows
    : isDetached
      ? totalExpenseRows
      : revealedLineCount;

  const lcdStatusText = !receipt.canGenerateConfirmedBill
    ? showProvisionalEstimate
      ? 'PROVISIONAL'
      : 'BUDGET LOCK'
    : phase === 'idle'
      ? 'READY'
      : phase === 'activating'
        ? 'ENGAGING…'
        : phase === 'printing'
          ? `FEED ${revealedLineCount}/${totalExpenseRows}`
          : phase === 'tearing'
            ? 'CUTTING…'
            : phase === 'extracting' || phase === 'settling'
              ? 'EXTRACTING'
              : phase === 'editing'
                ? 'INSPECTING'
                : 'LEDGER LIVE';

  const ledClass = !receipt.canGenerateConfirmedBill
    ? 'bg-[#D77B55] shadow-[0_0_8px_rgba(215,123,85,0.8)]'
    : isAnimating
      ? 'bg-[#D77B55] animate-pulse shadow-[0_0_10px_rgba(215,123,85,0.95)]'
      : isInteractiveReady
        ? 'bg-[#6EE7B7] shadow-[0_0_8px_rgba(110,231,183,0.8)]'
        : 'bg-[#A7C4B5]';

  const primaryPrinterLabel =
    phase === 'activating'
      ? 'ACTIVATING PRINTER…'
      : phase === 'printing'
        ? 'PRINTING TRIP BILL…'
        : phase === 'tearing'
          ? 'TEARING RECEIPT…'
          : phase === 'extracting' || phase === 'settling'
            ? 'EXTRACTING LEDGER…'
            : isInteractiveReady
              ? 'REPRINT MY TRIP BILL'
              : 'PRINT MY TRIP BILL';

  return (
    <section
      aria-label="Yatra Wise Interactive 3D Thermal Travel Ledger"
      data-testid="final-trip-bill-stage"
      data-printer-phase={phase}
      className="space-y-6"
    >
      {/* ================================================================= */}
      {/* HEADER: YATRA WISE — THERMAL LEDGER                               */}
      {/* ================================================================= */}
      <div className="bg-white border border-[#E2DFD6] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[#E2DFD6]">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#5A635E]">
              Yatra Wise — Thermal Ledger
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl text-[#183B35] mt-1">
              Your entire journey, accounted for.
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenExtendTrip}
              data-testid="ledger-header-extend-trip-btn"
              className="px-3 py-1.5 text-xs font-medium text-[#183B35] bg-[#EEF3EF] border border-[#183B35]/25 rounded-lg hover:bg-[#DFE9E2] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              Extend My Trip
            </button>

            <button
              type="button"
              onClick={() => onEditSelections('dates_stay')}
              className="px-3 py-1.5 text-xs font-medium text-[#183B35] bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg hover:border-[#183B35]/40 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Selections
            </button>
          </div>
        </div>

        {/* Compact 6-Field Trip Manifest */}
        <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-3 text-xs">
          <div>
            <dt className="text-[11px] text-[#858C86]">Destination</dt>
            <dd className="font-semibold text-[#183B35] mt-0.5 truncate">
              {receipt.tripInfo.destinationName}
            </dd>
            <dd className="text-[11px] text-[#5A635E] truncate">
              {receipt.tripInfo.stateName}, {receipt.tripInfo.countryName}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[#858C86]">Transport &amp; Route</dt>
            <dd className="font-semibold text-[#222A27] mt-0.5 truncate">
              {receipt.tripInfo.selectedTransportLabel}
            </dd>
            <dd className="text-[11px] text-[#5A635E] truncate">{receipt.tripInfo.routeLabel}</dd>
          </div>
          <div>
            <dt className="text-[11px] text-[#858C86]">Travel Dates</dt>
            <dd className="font-semibold text-[#222A27] mt-0.5">
              {receipt.tripInfo.travelDatesLabel}
            </dd>
            <dd className="text-[11px] text-[#5A635E]">
              {receipt.tripInfo.days}d / {receipt.tripInfo.nights}n · {receipt.tripInfo.travellers}{' '}
              pax
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[#858C86]">Accommodation</dt>
            <dd className="font-semibold text-[#222A27] mt-0.5 truncate">
              {receipt.tripInfo.accommodationLabel}
            </dd>
            <dd className="text-[11px] text-[#5A635E]">{receipt.tripInfo.travelStyleLabel}</dd>
          </div>
          <div>
            <dt className="text-[11px] text-[#858C86]">Dining</dt>
            <dd className="font-semibold text-[#222A27] mt-0.5 truncate">
              {receipt.tripInfo.foodPreference}
            </dd>
            <dd className="text-[11px] text-[#5A635E]">Curated daily meals</dd>
          </div>
          <div>
            <dt className="text-[11px] text-[#858C86]">Attractions &amp; Add-ons</dt>
            <dd className="font-semibold text-[#222A27] mt-0.5">
              {receipt.tripInfo.attractionsCount} scheduled stops
            </dd>
            <dd className="text-[11px] text-[#5A635E]">
              {receipt.tripInfo.optionalExperiencesCount} optional add-on
              {receipt.tripInfo.optionalExperiencesCount === 1 ? '' : 's'}
            </dd>
          </div>
        </dl>
      </div>

      {/* ================================================================= */}
      {/* OVER-BUDGET HARD BUDGETLOCK GATE                                  */}
      {/* ================================================================= */}
      {!receipt.canGenerateConfirmedBill && (
        <div
          role="alert"
          data-testid="over-budget-bill-lock"
          className="bg-[#FDF6F3] border border-[#D77B55]/55 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[#FAE9E1] text-[#94391D] shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1 text-xs leading-relaxed">
              <p className="font-semibold text-sm text-[#7C2E14]">
                Confirmed Thermal Ledger Locked — Over Approved Budget by ₹
                {receipt.budgetSummary.overrunAmountINR.toLocaleString('en-IN')}
              </p>
              <p className="text-[#7C2E14]/90">
                {receipt.touchesEmergencyReserve
                  ? `Your planned spending fits on its own, but reserving your protected ₹${receipt.emergencyReserveINR.toLocaleString('en-IN')} Emergency Reserve crosses your ₹${receipt.budgetSummary.approvedExtendedBudgetINR.toLocaleString('en-IN')} approved ceiling. Extend your budget or trim a selection before printing a confirmed bill.`
                  : `Your complete estimated trip cost (₹${receipt.budgetSummary.completeEstimatedTripCostINR.toLocaleString('en-IN')}) exceeds your ₹${receipt.budgetSummary.approvedExtendedBudgetINR.toLocaleString('en-IN')} approved ceiling. Resolve the overrun to unlock your confirmed receipt.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onExtendBudget}
              className="px-4 py-2 bg-[#183B35] text-[#F7F6F2] text-xs font-medium rounded-lg hover:bg-[#112B26] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <TrendingUp className="w-3.5 h-3.5 text-[#D77B55]" />
              Extend My Budget (+₹{receipt.budgetSummary.overrunAmountINR.toLocaleString('en-IN')})
            </button>

            <button
              type="button"
              onClick={() => onEditSelections('transport')}
              className="px-4 py-2 bg-white border border-[#D77B55]/45 text-[#7C2E14] text-xs font-medium rounded-lg hover:bg-[#FAE9E1]/60 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Adjust Selections
            </button>

            <button
              type="button"
              onClick={() => setShowProvisionalEstimate((prev) => !prev)}
              className="px-3.5 py-2 text-xs font-medium text-[#7C2E14] underline underline-offset-4 hover:text-[#183B35] cursor-pointer"
            >
              {showProvisionalEstimate
                ? 'Hide Provisional Estimate'
                : 'Inspect Provisional Over-Budget Estimate'}
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* INTERACTIVE 3D THERMAL PRINTER & FLOATING RECEIPT STAGE           */}
      {/* Desktop (>= 1024px): Printer LEFT (stationary) | Receipt RIGHT    */}
      {/* Mobile/Tablet (< 1024px): Printer TOP | Receipt BELOW (vertical)  */}
      {/* ================================================================= */}
      <div
        ref={stageContainerRef}
        className="scroll-mt-28 yw-printer-scene bg-[#EFECE5]/75 border border-[#E2DFD6] rounded-2xl p-4 sm:p-7 lg:p-9 lg:min-h-[680px] overflow-x-clip"
      >
        <div className="grid grid-cols-1 lg:grid-cols-[410px_minmax(0,1fr)] gap-7 lg:gap-10 items-start">
          {/* ============================================================= */}
          {/* LEFT COLUMN: STATIONARY 3D PRINTER + INSPECTOR + CONFIDENCE   */}
          {/* ============================================================= */}
          <div className="space-y-5 relative z-20">
            {/* Miniature 3D Forest-Green Thermal Receipt Printer */}
            <div
              data-testid="thermal-printer-unit"
              className="w-full max-w-[410px] mx-auto lg:mx-0"
            >
              {/* Top Chamfered 3D Deck (micro-hum strictly confined to non-interactive deck) */}
              <div
                className={`yw-printer-deck mx-2.5 h-14 rounded-t-2xl bg-gradient-to-b from-[#235249] via-[#1C443D] to-[#183B35] border-x border-t border-[#2E6258]/60 px-4.5 sm:px-5 flex items-center justify-between gap-3 ${
                  phase === 'activating' || phase === 'printing' ? 'yw-printer-humming' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    data-testid="printer-chassis-logo-well"
                    className="yw-printer-logo-deboss relative w-10 h-10 rounded-xl p-[2px] shrink-0 overflow-hidden"
                  >
                    <img
                      src="/assets/aistudio/yatra-wise-app-icon_754260be.png"
                      alt=""
                      aria-hidden="true"
                      className="w-full h-full object-cover rounded-[9px] brightness-95"
                    />
                    <span
                      aria-hidden="true"
                      className="yw-printer-logo-deboss-overlay pointer-events-none absolute inset-0 rounded-xl"
                    />
                  </div>
                  <div className="min-w-0 leading-none space-y-0.5">
                    <span className="yw-printer-engraved-text block font-serif text-sm sm:text-[15px] font-semibold tracking-tight text-[#EDF4EF] truncate">
                      Yatra Wise
                    </span>
                    <span className="yw-printer-engraved-text block font-mono text-[9.5px] font-medium tracking-[0.16em] uppercase text-[#B9CFC3]/85 truncate">
                      Thermal Ledger
                    </span>
                  </div>
                </div>
                <span className="yw-printer-engraved-text font-mono text-[10.5px] font-medium tracking-[0.14em] text-[#B9CFC3]/75 shrink-0">
                  YW-01
                </span>
              </div>

              {/* Main 3D Printer Front Body */}
              <div className="yw-printer-front-face rounded-2xl bg-gradient-to-b from-[#183B35] to-[#122C27] border border-[#27554C]/70 px-5 pt-4 pb-5 space-y-4 relative">
                {/* Recessed Instrument Bezel: Status LED + LCD + Sound Toggle */}
                <div className="rounded-xl bg-[#0D211D] border border-[#244D45]/70 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 transition-colors ${ledClass}`}
                      aria-hidden="true"
                    />
                    <span
                      aria-live="polite"
                      data-testid="printer-lcd-status"
                      className="font-mono text-[11px] tracking-[0.12em] uppercase text-[#D8E4DC] truncate"
                    >
                      {lcdStatusText}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      data-testid="printer-bezel-trip-id"
                      className="font-mono text-[11.5px] font-semibold text-[#C9DDD3] tabular-nums tracking-wide"
                    >
                      {receipt.receiptReferenceCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const updated = saveUserSettings({
                          thermalPrinterSoundEnabled: !soundEnabled,
                        });
                        setAudioSettings(updated);
                      }}
                      aria-pressed={soundEnabled}
                      aria-label={
                        soundEnabled
                          ? 'Mute thermal printer sound effects'
                          : 'Enable thermal printer sound effects'
                      }
                      data-testid="printer-sound-toggle-btn"
                      className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                        soundEnabled
                          ? 'bg-[#1F4A42] border-[#6EE7B7]/40 text-[#D8E4DC]'
                          : 'bg-[#102823] border-[#244D45] text-[#8DA69B] hover:text-[#D8E4DC]'
                      }`}
                      title={
                        soundEnabled
                          ? `Printer mechanical audio on (${Math.round(audioSettings.thermalPrinterVolume * 100)}%) · Configurable in Settings`
                          : 'Printer audio muted (default) · Configurable in User Settings'
                      }
                    >
                      {soundEnabled ? (
                        <Volume2 className="w-3.5 h-3.5" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Tactile Primary Trigger / Skip Control */}
                <div className="flex flex-col items-center gap-2.5">
                  {receipt.canGenerateConfirmedBill ? (
                    <button
                      type="button"
                      data-testid="generate-trip-bill-btn"
                      disabled={isAnimating}
                      onClick={handleStartReceiptPrint}
                      className={`w-full py-3 px-5 rounded-xl font-sans text-xs sm:text-sm font-semibold tracking-[0.06em] uppercase inline-flex items-center justify-center gap-2 transition-all duration-150 ease-settle cursor-pointer ${
                        phase === 'activating'
                          ? 'bg-[#C46A45] text-[#F7F6F2] translate-y-[3px] shadow-[0_1px_0_#7F3A1F]'
                          : isAnimating
                            ? 'bg-[#214B43] text-[#D8E4DC] translate-y-[1px] shadow-[0_2px_0_#0A1A17] cursor-wait'
                            : 'bg-[#D77B55] hover:bg-[#C96E48] text-[#F7F6F2] shadow-[0_4px_0_#8C4326] active:translate-y-[3px] active:shadow-[0_1px_0_#8C4326]'
                      }`}
                    >
                      <Receipt className="w-4 h-4 shrink-0" />
                      {primaryPrinterLabel}
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="generate-trip-bill-btn"
                      disabled
                      aria-disabled="true"
                      className="w-full py-3 px-5 rounded-xl bg-[#203D37] text-[#A2B4AC] border border-[#2F534C] font-sans text-xs font-semibold tracking-[0.06em] uppercase inline-flex items-center justify-center gap-2 cursor-not-allowed"
                    >
                      <Lock className="w-4 h-4 shrink-0 text-[#D77B55]" />
                      PRINT MY TRIP BILL (OVER BUDGET)
                    </button>
                  )}

                  {isAnimating && (
                    <button
                      type="button"
                      data-testid="skip-receipt-animation-btn"
                      onClick={handleSkipAnimation}
                      className="text-[11px] font-medium text-[#D8E4DC] hover:text-white inline-flex items-center gap-1.5 py-0.5 cursor-pointer"
                    >
                      <FastForward className="w-3.5 h-3.5 text-[#D77B55]" />
                      Skip animation
                    </button>
                  )}
                </div>

                {/* Machined Horizontal Paper Exit Slot (Measured Origin for Physical Receipt Extraction) */}
                <div className="pt-1">
                  <div className="flex items-center justify-between text-[9px] font-mono uppercase tracking-[0.14em] text-[#9BB2A7]/75 px-1 mb-1">
                    <span>Paper Exit Slot</span>
                    <span>80mm Thermal Cutter</span>
                  </div>
                  <div
                    ref={printerSlotRef}
                    aria-hidden="true"
                    className="yw-printer-slot-mouth h-4 rounded-full bg-[#071310] border border-[#264D45]/75 relative overflow-hidden"
                  >
                    {/* Metallic serrated cutter bar highlight */}
                    <div className="absolute inset-x-3 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#B7CCC1]/50 to-transparent" />
                    {phase === 'printing' && (
                      <div className="absolute inset-x-5 bottom-0.5 h-[2px] bg-[#FCFBF7]/60 rounded-full animate-pulse" />
                    )}
                    {phase === 'tearing' && (
                      <div className="yw-tear-cutter-sweep absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-[#F7F6F2] to-transparent opacity-90" />
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* ACTIVE EXPENSE INSPECTOR PANEL (Opens when clicking any expense row on the receipt) */}
            {selectedExpenseRow && (isInteractiveReady || isProvisionalVisible) && (
              <ExpenseInspectorPanel
                selectedRow={selectedExpenseRow}
                destination={destination}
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
                onClose={handleCloseInspector}
                onSelectTransport={onSelectTransport}
                onChangeTripDirection={onChangeTripDirection}
                onSelectStay={onSelectStay}
                onChangeTravelStyle={onChangeTravelStyle}
                onChangeFoodPreference={onChangeFoodPreference}
                onSelectRoute={onSelectRoute}
                onToggleRouteStop={onToggleRouteStop}
                onToggleOptionalExp={onToggleOptionalExp}
                onEditFullSelections={(stageTarget) => onEditSelections(stageTarget)}
              />
            )}

            {/* ORIGINAL VS REVISED COMPARISON PANEL (Shown live whenever user modifies selections) */}
            {isInteractiveReady && revisionComparison?.hasChanges && (
              <div
                data-testid="original-vs-revised-card"
                className="bg-white border border-[#183B35]/30 rounded-2xl p-5 space-y-4 yw-receipt-line-in"
              >
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E2DFD6]">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#858C86]">
                      Version Comparison · v{versionNumber} vs Draft
                    </p>
                    <h3 className="font-serif text-xl text-[#183B35] mt-0.5">
                      Original vs Revised Trip
                    </h3>
                  </div>
                  {revisionComparison.savingsINR > 0 ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#EEF3EF] text-[#183B35] font-mono text-xs font-semibold tabular-nums shrink-0">
                      <ArrowDownRight className="w-3.5 h-3.5" />
                      Save ₹{revisionComparison.savingsINR.toLocaleString('en-IN')}
                    </span>
                  ) : revisionComparison.additionalSpendingINR > 0 ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FDF6F3] text-[#94391D] font-mono text-xs font-semibold tabular-nums shrink-0">
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      +₹{revisionComparison.additionalSpendingINR.toLocaleString('en-IN')}
                    </span>
                  ) : (
                    <span className="font-mono text-xs text-[#5A635E]">Cost neutral</span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#F7F6F2] border border-[#E2DFD6]">
                    <p className="text-[10.5px] text-[#5A635E]">Original Total</p>
                    <p className="font-mono text-sm font-semibold text-[#222A27] tabular-nums mt-0.5">
                      ₹
                      {revisionComparison.originalVersion.completeEstimatedTripCostINR.toLocaleString(
                        'en-IN'
                      )}
                    </p>
                    <p className="text-[10px] text-[#858C86] mt-0.5">
                      Captured {formatShortTime(revisionComparison.originalVersion.capturedAtIso)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#EEF3EF]/85 border border-[#183B35]/20">
                    <p className="text-[10.5px] text-[#183B35]">Revised Total</p>
                    <p className="font-mono text-sm font-bold text-[#183B35] tabular-nums mt-0.5">
                      ₹
                      {revisionComparison.revisedVersion.completeEstimatedTripCostINR.toLocaleString(
                        'en-IN'
                      )}
                    </p>
                    <p className="text-[10px] text-[#5A635E] mt-0.5">
                      New remaining: ₹
                      {revisionComparison.newRemainingBudgetINR.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>

                {revisionComparison.changedFields.length > 0 && (
                  <ul className="space-y-1.5 text-[11px] border-t border-[#E2DFD6] pt-3">
                    {revisionComparison.changedFields.map((diff) => (
                      <li key={diff.field} className="space-y-0.5">
                        <span className="font-semibold text-[#183B35]">{diff.field}: </span>
                        <span className="line-through text-[#858C86]">{diff.original}</span>
                        <span className="text-[#5A635E]"> → </span>
                        <span className="font-medium text-[#222A27]">{diff.revised}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    data-testid="restore-original-trip-btn"
                    onClick={handleRestoreOriginal}
                    className="flex-1 py-2 px-3 bg-white border border-[#E2DFD6] hover:border-[#183B35] text-[#183B35] text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore Original
                  </button>
                  <button
                    type="button"
                    data-testid="keep-revised-trip-btn"
                    onClick={handleKeepRevised}
                    className="flex-1 py-2 px-3 bg-[#183B35] hover:bg-[#112B26] text-[#F7F6F2] text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Keep Revised
                  </button>
                </div>
              </div>
            )}

            {/* TRIP COST CONFIDENCE CARD (Real INR-Weighted Price Reliability) */}
            {(isInteractiveReady || isProvisionalVisible) && (
              <div
                data-testid="trip-cost-confidence-card"
                className="bg-white border border-[#E2DFD6] rounded-2xl p-5 space-y-3.5 yw-receipt-line-in"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#858C86]">
                      Price Transparency
                    </p>
                    <h3 className="font-serif text-xl text-[#183B35] mt-0.5">
                      Trip Cost Confidence
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#858C86] shrink-0 mt-1">
                    <Clock className="w-3 h-3" />
                    {formatShortDate(receipt.costReliability.lastRetrievedIso)}
                  </span>
                </div>

                {/* Proportional Bar */}
                <div className="space-y-1.5">
                  <div className="w-full h-2.5 rounded-full bg-[#EFECE5] overflow-hidden flex">
                    {receipt.costReliability.providerSourcedPct > 0 && (
                      <div
                        className="h-full bg-[#183B35] transition-all duration-500"
                        style={{ width: `${receipt.costReliability.providerSourcedPct}%` }}
                        title={`Provider-sourced: ${receipt.costReliability.providerSourcedPct}%`}
                      />
                    )}
                    {receipt.costReliability.userEnteredPct > 0 && (
                      <div
                        className="h-full bg-[#5C8778] transition-all duration-500"
                        style={{ width: `${receipt.costReliability.userEnteredPct}%` }}
                        title={`User-entered: ${receipt.costReliability.userEnteredPct}%`}
                      />
                    )}
                    {receipt.costReliability.estimatedPct > 0 && (
                      <div
                        className="h-full bg-[#D77B55] transition-all duration-500"
                        style={{ width: `${receipt.costReliability.estimatedPct}%` }}
                        title={`Estimated: ${receipt.costReliability.estimatedPct}%`}
                      />
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-[#183B35] font-semibold">
                      Provider-sourced: {receipt.costReliability.providerSourcedPct}%
                    </span>
                    <span className="text-[#94391D] font-semibold">
                      Estimated: {receipt.costReliability.estimatedPct}%
                    </span>
                  </div>
                </div>

                {/* Tier Breakdown */}
                <dl className="space-y-1.5 pt-2 border-t border-[#E2DFD6] text-[11px]">
                  {receipt.costReliability.tierBreakdown.map((slice) => (
                    <div key={slice.tier} className="flex items-center justify-between gap-2">
                      <dt className="text-[#5A635E]">
                        {slice.label} ({slice.itemCount} item{slice.itemCount === 1 ? '' : 's'})
                      </dt>
                      <dd className="font-mono text-[#222A27] tabular-nums shrink-0">
                        {slice.pct}% · ₹{slice.amountINR.toLocaleString('en-IN')}
                      </dd>
                    </div>
                  ))}
                </dl>

                <p className="text-[11px] text-[#5A635E] bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg p-2.5 leading-relaxed">
                  {receipt.costReliability.explanationNote}
                </p>
              </div>
            )}
          </div>

          {/* ============================================================= */}
          {/* RIGHT COLUMN: SINGLE CONTINUOUS 3D EXTRACTING RECEIPT         */}
          {/* Physically emerges from LEFT printer slot, tears, & glides    */}
          {/* smoothly into this RIGHT floating showcase without swapping.  */}
          {/* ============================================================= */}
          <div className="flex flex-col items-center w-full relative">
            {/* Landing Reference Anchor — always mounted for accurate slot-to-right geometry */}
            <div
              ref={receiptLandingRef}
              className="w-full max-w-[470px] relative"
            >
              {/* Idle Architectural Placeholder (Desktop/Mobile before printing starts) */}
              {phase === 'idle' && !isProvisionalVisible && (
                <div
                  data-testid="thermal-ledger-idle-placeholder"
                  className="rounded-2xl border border-dashed border-[#C7C2B4] bg-[#F7F6F2]/80 p-7 sm:p-9 text-center space-y-4 min-h-[340px] flex flex-col items-center justify-center"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#EEF3EF] border border-[#183B35]/20 flex items-center justify-center text-[#183B35]">
                    <Receipt className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5 max-w-sm">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#858C86]">
                      Awaiting Thermal Ledger Print
                    </p>
                    <h3 className="font-serif text-2xl text-[#183B35]">
                      Ready to account for {receipt.tripInfo.destinationName}
                    </h3>
                    <p className="text-xs text-[#5A635E] leading-relaxed">
                      {receipt.canGenerateConfirmedBill
                        ? 'Press PRINT MY TRIP BILL on the thermal printer to feed, tear, and extract your interactive 3D travel ledger. Click any expense line afterwards to compare alternatives and optimize savings.'
                        : 'Resolve the BudgetLock overrun above to unlock printing, or click "Inspect Provisional Over-Budget Estimate" to preview your current breakdown.'}
                    </p>
                  </div>
                  <div className="pt-2 grid grid-cols-3 gap-3 w-full max-w-xs text-center font-mono text-[11px] tabular-nums">
                    <div className="p-2 rounded-lg bg-white border border-[#E2DFD6]">
                      <span className="block text-[9.5px] font-sans text-[#858C86]">Categories</span>
                      <span className="font-semibold text-[#183B35]">{totalExpenseRows}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-white border border-[#E2DFD6]">
                      <span className="block text-[9.5px] font-sans text-[#858C86]">Days</span>
                      <span className="font-semibold text-[#183B35]">{receipt.tripInfo.days}d</span>
                    </div>
                    <div className="p-2 rounded-lg bg-white border border-[#E2DFD6]">
                      <span className="block text-[9.5px] font-sans text-[#858C86]">Reserve</span>
                      <span className="font-semibold text-[#183B35]">Protected</span>
                    </div>
                  </div>
                </div>
              )}

              {/* SINGLE CONTINUOUS 3D THERMAL RECEIPT OBJECT */}
              {isPaperRendered && (
                <div
                  style={receiptShellStyle}
                  data-receipt-editing={selectedExpenseKey ? 'true' : 'false'}
                  className={`yw-receipt-3d-shell w-full ${
                    isInteractiveReady && !isProvisionalVisible ? 'yw-receipt-floating-settled' : ''
                  }`}
                >
                  <article
                    aria-label={
                      receipt.receiptStatus === 'confirmed'
                        ? 'Interactive Yatra Wise Thermal Travel Ledger Receipt'
                        : 'Provisional Over-Budget Trip Estimate Receipt'
                    }
                    data-testid="trip-bill-receipt-paper"
                    data-receipt-detached={isDetached ? 'true' : 'false'}
                    className={`w-full transition-[max-height] duration-300 ease-out ${
                      isPaperVisible ? 'max-h-[2800px]' : 'max-h-0 overflow-hidden'
                    }`}
                  >
                    {/* Top Serrated Torn Paper Edge (Revealed at Stage 5 Tear!) */}
                    {showTopSerratedEdge && (
                      <div
                        data-testid="receipt-top-tear-edge"
                        className="yw-receipt-serrated-top -mb-[1px]"
                        aria-hidden="true"
                      />
                    )}

                    {/* Main Thermal Paper Surface */}
                    <div
                      className={`yw-thermal-paper border-x border-[#DFDCD2] px-5 sm:px-6 pt-6 pb-6 text-[#222A27] space-y-5 relative ${
                        isDetached ? 'yw-thermal-paper-detached' : ''
                      }`}
                    >
                      {/* Realistic dark slot-mouth shadow cast across emerging paper while still feeding */}
                      {phase === 'printing' && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-5 bg-gradient-to-b from-[#071310]/25 to-transparent"
                        />
                      )}

                      {/* Subtle metallic tear shimmer line across top seam during tearing */}
                      {phase === 'tearing' && (
                        <div
                          aria-hidden="true"
                          className="absolute inset-x-0 top-0 h-[2px] overflow-hidden"
                        >
                          <div className="yw-tear-cutter-sweep h-full w-1/2 bg-gradient-to-r from-transparent via-[#183B35]/60 to-transparent" />
                        </div>
                      )}

                      {/* Receipt Brand Masthead */}
                      <header className="text-center space-y-2 pb-4 border-b border-dashed border-[#C9C4B6]">
                        <div className="inline-flex items-center justify-center gap-3">
                          <img
                            src="/assets/aistudio/yatra-wise-app-icon_754260be.png"
                            alt="Yatra Wise"
                            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg shrink-0"
                          />
                          <span
                            data-testid="receipt-brand-wordmark"
                            className="font-serif text-2xl sm:text-[26px] font-semibold tracking-tight text-[#183B35] leading-none"
                          >
                            Yatra Wise
                          </span>
                        </div>
                        <p
                          data-testid="receipt-brand-subtitle"
                          className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#5A635E]"
                        >
                          Thermal Travel Ledger
                        </p>
                        <p
                          data-testid="receipt-trip-id"
                          className="font-mono text-xs sm:text-[13px] font-semibold uppercase tracking-[0.12em] text-[#183B35] tabular-nums pt-0.5"
                        >
                          Trip ID · {receipt.receiptReferenceCode}
                        </p>
                        <p className="text-xs italic text-[#5A635E]">
                          Your entire journey, accounted for.
                        </p>

                        {/* Confirmed vs Provisional Stamp */}
                        <div className="pt-0.5">
                          <div
                            data-testid="receipt-status-stamp"
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md border font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] ${
                              receipt.receiptStatus === 'confirmed'
                                ? 'bg-[#EEF3EF] border-[#183B35]/30 text-[#183B35]'
                                : 'bg-[#FDF6F3] border-[#D77B55] text-[#94391D]'
                            }`}
                          >
                            {receipt.receiptStatus === 'confirmed' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>
                              {receipt.receiptStatus === 'confirmed'
                                ? 'Confirmed Within Budget'
                                : 'Provisional · Over Budget'}
                            </span>
                          </div>
                        </div>
                      </header>

                      {/* SECTION A: TRIP INFORMATION */}
                      <div className="space-y-2 pb-4 border-b border-dashed border-[#C9C4B6] yw-receipt-line-in">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#183B35]">
                          A. Trip Information
                        </p>
                        <dl className="space-y-1.5 text-xs">
                          <div className="flex justify-between gap-3">
                            <dt className="text-[#5A635E]">Destination</dt>
                            <dd className="font-semibold text-right text-[#183B35]">
                              {receipt.tripInfo.destinationName}, {receipt.tripInfo.stateName},{' '}
                              {receipt.tripInfo.countryName}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-3">
                            <dt className="text-[#5A635E]">Travel dates</dt>
                            <dd className="font-mono text-[11px] tabular-nums text-right">
                              {receipt.tripInfo.travelDatesLabel}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-3">
                            <dt className="text-[#5A635E]">Days / Nights</dt>
                            <dd className="font-mono tabular-nums text-right">
                              {receipt.tripInfo.days} day{receipt.tripInfo.days === 1 ? '' : 's'} ·{' '}
                              {receipt.tripInfo.nights} night
                              {receipt.tripInfo.nights === 1 ? '' : 's'}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-3">
                            <dt className="text-[#5A635E]">Travellers</dt>
                            <dd className="font-mono tabular-nums text-right">
                              {receipt.tripInfo.travellers} traveller
                              {receipt.tripInfo.travellers === 1 ? '' : 's'}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-3">
                            <dt className="text-[#5A635E]">Selected transport</dt>
                            <dd className="text-right font-medium">
                              {receipt.tripInfo.selectedTransportLabel}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-3">
                            <dt className="text-[#5A635E]">Selected route</dt>
                            <dd className="text-right text-[11px] text-[#222A27]">
                              {receipt.tripInfo.originCity} → {receipt.tripInfo.routeLabel}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-3">
                            <dt className="text-[#5A635E]">Travel style</dt>
                            <dd className="text-right text-[11px] font-medium text-[#183B35]">
                              {receipt.tripInfo.travelStyleLabel}
                            </dd>
                          </div>
                        </dl>
                      </div>

                      {/* SECTION B: INTERACTIVE COMPLETE EXPENSE BREAKDOWN (9 CLICKABLE ROWS) */}
                      <div className="space-y-2.5 pb-4 border-b border-dashed border-[#C9C4B6]">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#183B35]">
                            B. Expense Breakdown
                          </p>
                          <span className="text-[10px] text-[#5A635E]">
                            {isInteractiveReady || isProvisionalVisible
                              ? 'Click any line to inspect & optimise'
                              : 'INR (Group)'}
                          </span>
                        </div>

                        <ul className="space-y-1.5">
                          {receipt.expenseLines.slice(0, paperVisibleLineCount).map((row) => {
                            const isSelected = selectedExpenseKey === row.key;
                            const isClickable = isInteractiveReady || isProvisionalVisible;

                            return (
                              <li key={row.key} className="yw-receipt-line-in">
                                <button
                                  type="button"
                                  data-testid={`receipt-expense-row-${row.key}`}
                                  disabled={!isClickable}
                                  aria-expanded={isSelected}
                                  onClick={() => handleSelectExpenseRow(row.key)}
                                  className={`w-full text-left rounded-lg px-2.5 py-2 -mx-2.5 transition-colors flex items-start justify-between gap-3 text-xs group ${
                                    isSelected
                                      ? 'bg-[#EEF3EF] ring-1 ring-[#183B35]/35'
                                      : isClickable
                                        ? 'hover:bg-[#F2EFE7] cursor-pointer'
                                        : 'cursor-default'
                                  }`}
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-semibold text-[#222A27] leading-snug">
                                        {row.label}
                                      </span>
                                      {isClickable && (
                                        <ChevronRight
                                          className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                                            isSelected
                                              ? 'text-[#183B35] translate-x-0.5'
                                              : 'text-[#858C86] opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5'
                                          }`}
                                          aria-hidden="true"
                                        />
                                      )}
                                    </div>
                                    <p className="text-[10.5px] text-[#5A635E] leading-snug mt-0.5 truncate">
                                      {row.selectedOption}
                                    </p>
                                    <p className="text-[10px] text-[#858C86] leading-snug mt-0.5">
                                      {row.pricingBasisLabel} · {row.priceMeta.label}
                                    </p>
                                  </div>

                                  <div className="text-right shrink-0">
                                    <span className="block font-mono font-semibold tabular-nums text-[#183B35]">
                                      ₹{row.groupAmountINR.toLocaleString('en-IN')}
                                    </span>
                                    <span className="block font-mono text-[9.5px] text-[#858C86] tabular-nums">
                                      ₹{row.perPersonAmountINR.toLocaleString('en-IN')}/pax
                                    </span>
                                  </div>
                                </button>
                              </li>
                            );
                          })}
                        </ul>

                        {paperVisibleLineCount >= totalExpenseRows && (
                          <div className="pt-2.5 mt-2 border-t border-[#E2DFD6] flex items-center justify-between text-xs yw-receipt-line-in">
                            <span className="font-medium text-[#5A635E]">
                              Planned spendable subtotal
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-[#222A27]">
                              ₹{receipt.plannedSpendableSubtotalINR.toLocaleString('en-IN')}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* SECTION C: PROTECTED EMERGENCY RESERVE & FINANCIAL SUMMARY */}
                      {showTotalBlock && (
                        <div className="space-y-4 yw-receipt-total-in">
                          {/* Protected Emergency Reserve — Explicitly Separate, Zero Double-Counting */}
                          <div className="rounded-lg bg-[#EEF3EF]/85 border border-[#183B35]/20 p-3 flex items-start justify-between gap-3">
                            <div className="space-y-0.5">
                              <p className="text-xs font-semibold text-[#183B35] inline-flex items-center gap-1.5">
                                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                Protected Emergency Reserve
                              </p>
                              <p className="text-[10.5px] text-[#5A635E] leading-snug">
                                Separate safety contingency — never merged into ordinary spending or
                                double-counted.
                              </p>
                            </div>
                            <span className="font-mono text-xs font-semibold tabular-nums text-[#183B35] shrink-0">
                              ₹{receipt.budgetSummary.emergencyReserveINR.toLocaleString('en-IN')}
                            </span>
                          </div>

                          {/* Complete Financial Summary */}
                          <div className="space-y-2">
                            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#183B35]">
                              C. Financial Summary
                            </p>

                            <dl className="space-y-1.5 text-xs font-mono tabular-nums">
                              <div className="flex justify-between gap-2">
                                <dt className="font-sans text-[#5A635E]">Original budget</dt>
                                <dd className="text-[#222A27]">
                                  ₹{receipt.budgetSummary.originalBudgetINR.toLocaleString('en-IN')}
                                </dd>
                              </div>

                              <div className="flex justify-between gap-2">
                                <dt className="font-sans text-[#5A635E]">Current approved budget</dt>
                                <dd className="font-semibold text-[#183B35]">
                                  ₹
                                  {receipt.budgetSummary.approvedExtendedBudgetINR.toLocaleString(
                                    'en-IN'
                                  )}
                                </dd>
                              </div>

                              <div className="flex justify-between gap-2">
                                <dt className="font-sans text-[#5A635E]">Amount extended</dt>
                                <dd
                                  className={
                                    receipt.budgetSummary.hasBudgetExtension
                                      ? 'font-semibold text-[#D77B55]'
                                      : 'text-[#858C86]'
                                  }
                                >
                                  {receipt.budgetSummary.hasBudgetExtension
                                    ? `+₹${receipt.budgetSummary.amountExtendedINR.toLocaleString('en-IN')}`
                                    : '₹0 (Original)'}
                                </dd>
                              </div>
                            </dl>

                            {/* Highlighted Complete Estimated Trip Cost */}
                            <div
                              data-testid="receipt-complete-total"
                              className={`mt-2.5 pt-3 pb-2.5 px-3.5 rounded-lg border flex items-baseline justify-between gap-2 ${
                                receipt.receiptStatus === 'confirmed'
                                  ? 'bg-[#183B35] text-[#F7F6F2] border-[#183B35]'
                                  : 'bg-[#94391D] text-[#FDF6F3] border-[#94391D]'
                              }`}
                            >
                              <div>
                                <p className="font-sans text-[11px] uppercase tracking-[0.08em] opacity-85">
                                  Complete Estimated Trip Cost
                                </p>
                                <p className="font-sans text-[10px] opacity-75">
                                  Spendable subtotal + protected reserve
                                </p>
                              </div>
                              <span className="font-mono text-lg sm:text-xl font-bold tabular-nums shrink-0">
                                ₹
                                {receipt.budgetSummary.completeEstimatedTripCostINR.toLocaleString(
                                  'en-IN'
                                )}
                              </span>
                            </div>

                            <dl className="pt-2 space-y-1.5 text-xs font-mono tabular-nums">
                              <div className="flex justify-between gap-2">
                                <dt className="font-sans text-[#5A635E]">Cost per person</dt>
                                <dd className="font-semibold text-[#222A27]">
                                  ₹
                                  {receipt.budgetSummary.totalCostPerPersonINR.toLocaleString(
                                    'en-IN'
                                  )}
                                </dd>
                              </div>

                              <div className="flex justify-between gap-2">
                                <dt className="font-sans text-[#5A635E]">
                                  {receipt.budgetSummary.overrunAmountINR > 0
                                    ? 'Over approved budget by'
                                    : 'Remaining budget'}
                                </dt>
                                <dd
                                  data-testid="receipt-remaining-budget"
                                  className={`font-semibold ${
                                    receipt.budgetSummary.overrunAmountINR > 0
                                      ? 'text-[#94391D]'
                                      : 'text-[#183B35]'
                                  }`}
                                >
                                  {receipt.budgetSummary.overrunAmountINR > 0
                                    ? `+₹${receipt.budgetSummary.overrunAmountINR.toLocaleString('en-IN')}`
                                    : `₹${receipt.budgetSummary.remainingBudgetINR.toLocaleString('en-IN')}`}
                                </dd>
                              </div>

                              <div className="flex justify-between gap-2">
                                <dt className="font-sans text-[#5A635E]">Budget utilisation</dt>
                                <dd className="text-[#222A27]">
                                  {receipt.budgetSummary.budgetUtilisationPct}%
                                </dd>
                              </div>
                            </dl>

                            {/* Budget Utilisation Bar */}
                            <div className="pt-1">
                              <div className="w-full h-2 bg-[#E8E4DA] rounded-full overflow-hidden">
                                <div
                                  className={`h-full transition-all duration-500 ease-settle ${
                                    receipt.receiptStatus === 'confirmed'
                                      ? 'bg-[#183B35]'
                                      : 'bg-[#D77B55]'
                                  }`}
                                  style={{
                                    width: `${Math.min(100, receipt.budgetSummary.budgetUtilisationPct)}%`,
                                  }}
                                />
                              </div>
                            </div>

                            {/* Approved Budget Extensions Audit Log */}
                            {receipt.budgetSummary.extensions.length > 0 && (
                              <div className="pt-2.5 border-t border-dashed border-[#C9C4B6] space-y-1">
                                <p className="font-mono text-[10px] uppercase tracking-wider text-[#5A635E] inline-flex items-center gap-1">
                                  <History className="w-3 h-3" />
                                  Approved Extension Log
                                </p>
                                {receipt.budgetSummary.extensions.map((ext) => (
                                  <div
                                    key={ext.id}
                                    className="flex items-center justify-between gap-2 text-[11px]"
                                  >
                                    <span className="text-[#5A635E] truncate">{ext.reason}</span>
                                    <span className="font-mono text-[#183B35] tabular-nums shrink-0">
                                      +₹{ext.additionalAmountINR.toLocaleString('en-IN')}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Mandatory Non-Invoice Disclosure & Ledger Footer */}
                          <footer className="pt-3 border-t border-dashed border-[#C9C4B6] text-center space-y-1.5">
                            <p
                              data-testid="receipt-non-invoice-disclaimer"
                              className="text-[11px] font-semibold text-[#183B35]"
                            >
                              {receipt.invoiceDisclaimer}
                            </p>
                            <p className="font-mono text-[11px] font-medium text-[#5A635E]">
                              Issued {receipt.issuedAtLabel} · Trip ID {receipt.receiptReferenceCode}
                            </p>
                            <p className="text-[10px] text-[#858C86] leading-relaxed">
                              Backed by Yatra Wise BudgetLock. Verify live tariffs directly on
                              official provider portals before booking.
                            </p>
                          </footer>
                        </div>
                      )}
                    </div>

                    {/* Bottom Serrated Thermal Edge */}
                    <div className="yw-receipt-serrated -mt-[1px]" aria-hidden="true" />
                  </article>
                </div>
              )}
            </div>

            {/* ============================================================= */}
            {/* FINAL RECEIPT ACTIONS (Shown cleanly once detached)           */}
            {/* ============================================================= */}
            {showFinalActions && (
              <div
                data-testid="final-receipt-actions"
                className="w-full max-w-[470px] mt-6 space-y-3 yw-receipt-line-in"
              >
                {/* Primary CTA */}
                <button
                  type="button"
                  data-testid="receipt-generate-itinerary-btn"
                  onClick={handlePrimaryItineraryAction}
                  className="w-full py-3.5 px-5 bg-[#183B35] hover:bg-[#112B26] text-[#F7F6F2] text-sm font-semibold tracking-[0.03em] rounded-xl shadow-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[#D77B55]" />
                  GENERATE MY BEST-FIT ITINERARY
                </button>

                {/* Secondary Actions Grid */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="receipt-edit-selections-btn"
                    onClick={() => onEditSelections('dates_stay')}
                    className="py-2.5 px-3.5 bg-white border border-[#E2DFD6] hover:border-[#183B35]/45 text-[#183B35] text-xs font-medium rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 shrink-0" />
                    Edit My Selections
                  </button>

                  <button
                    type="button"
                    data-testid="receipt-download-pdf-btn"
                    onClick={handleDownloadPdf}
                    className="py-2.5 px-3.5 bg-white border border-[#E2DFD6] hover:border-[#183B35]/45 text-[#183B35] text-xs font-medium rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    Download Trip Summary
                  </button>

                  <button
                    type="button"
                    data-testid="receipt-share-summary-btn"
                    onClick={handleShareTripSummary}
                    className="py-2.5 px-3.5 bg-white border border-[#E2DFD6] hover:border-[#183B35]/45 text-[#183B35] text-xs font-medium rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedShareText ? (
                      <>
                        <Check className="w-3.5 h-3.5 shrink-0 text-[#183B35]" />
                        Copied Summary
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5 shrink-0" />
                        Share My Trip
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    data-testid="receipt-reprint-btn"
                    onClick={handleStartReceiptPrint}
                    className="py-2.5 px-3.5 bg-white border border-[#E2DFD6] hover:border-[#183B35]/45 text-[#183B35] text-xs font-medium rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                    Reprint My Trip Bill
                  </button>

                  <button
                    type="button"
                    data-testid="receipt-extend-trip-btn"
                    onClick={onOpenExtendTrip}
                    className="py-2.5 px-3.5 bg-[#EEF3EF] border border-[#183B35]/25 hover:bg-[#DFE9E2] text-[#183B35] text-xs font-medium rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
                    Extend My Trip
                  </button>

                  <button
                    type="button"
                    data-testid="receipt-save-trip-btn"
                    disabled={saving}
                    onClick={onSaveTrip}
                    className="py-2.5 px-3.5 bg-white border border-[#E2DFD6] hover:border-[#183B35]/45 text-[#183B35] text-xs font-medium rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5 shrink-0" />
                    {saving ? 'Saving…' : 'Save My Trip'}
                  </button>
                </div>

                {(saveToast || actionFeedback) && (
                  <div
                    role="status"
                    data-testid="receipt-action-feedback"
                    className="p-3 rounded-xl bg-[#EEF3EF] border border-[#183B35]/20 text-xs text-[#183B35] flex items-center justify-between gap-2"
                  >
                    <span>{actionFeedback || saveToast}</span>
                    <button
                      type="button"
                      onClick={() => setActionFeedback('')}
                      aria-label="Dismiss status message"
                      className="text-[11px] font-medium underline underline-offset-4 shrink-0 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {showShareFallbackText && (
                  <div className="p-3 bg-white border border-[#E2DFD6] rounded-xl space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#183B35]">Shareable Trip Summary</span>
                      <button
                        type="button"
                        onClick={() => setShowShareFallbackText(false)}
                        className="text-[11px] text-[#5A635E] hover:text-[#183B35] cursor-pointer"
                      >
                        Hide
                      </button>
                    </div>
                    <textarea
                      readOnly
                      rows={6}
                      aria-label="Shareable Trip Summary Text"
                      value={formatTripSummaryShareText(receipt)}
                      className="w-full font-mono text-[11px] bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg p-2.5 text-[#222A27]"
                    />
                    <div className="flex items-center gap-1.5 text-[11px] text-[#5A635E]">
                      <Copy className="w-3.5 h-3.5" />
                      Select all and copy to share via WhatsApp, email, or notes.
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

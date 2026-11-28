import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  Film,
  Info,
  MapPin,
  Play,
  ShieldAlert,
  Utensils,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getStyleBudgetExamples } from '../services/budgetEngine';
import { WeatherService } from '../services/destinationService';
import { AccommodationService, FoodService, PlacesService } from '../services/placesService';
import {
  Destination,
  FoodCategory,
  INFORMATION_CLASSIFICATION_LABELS,
  PlaceCategory,
  RealityReportItem,
  StayCategory,
} from '../types/travel';
import { getRegionalFoodPhoto } from '../data/realPlacePhotos';
import DestinationVideoIntelligenceSection from './DestinationVideoIntelligenceSection';
import {
  CompletenessMeter,
  DestinationPhoto,
  MetaLine,
  VerifiedPlaceImage,
} from './ui/EditorialPrimitives';

interface DestinationDetailViewProps {
  destination: Destination;
  onBack: () => void;
  onPlanDestination: (destinationId: string) => void;
  onViewOnMap: (destinationId: string) => void;
  onOpenEmergency: (destinationId: string) => void;
}

type DetailTab = 'overview' | 'places' | 'food' | 'stays' | 'reality' | 'budget';

export default function DestinationDetailView({
  destination,
  onBack,
  onPlanDestination,
  onViewOnMap,
  onOpenEmergency,
}: DestinationDetailViewProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [placeFilter, setPlaceFilter] = useState<PlaceCategory | 'All'>('All');
  const [foodFilter, setFoodFilter] = useState<FoodCategory | 'All'>('All');
  const [foodMaxBudget, setFoodMaxBudget] = useState<number | 'All'>('All');
  const [stayFilter, setStayFilter] = useState<StayCategory | 'All'>('All');
  const [activeVideoId, setActiveVideoId] = useState<string | null>(
    destination.videos[0]?.id ?? null
  );
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);

  // Community unverified submission state
  const [userReports, setUserReports] = useState<RealityReportItem[]>([]);
  const [authorName, setAuthorName] = useState('');
  const [visitDate, setVisitDate] = useState('November 2026');
  const [prosInput, setProsInput] = useState('');
  const [consInput, setConsInput] = useState('');
  const [hiddenCostInput, setHiddenCostInput] = useState('');
  const [submitNotice, setSubmitNotice] = useState('');

  // Reset tab, filter, and video selection cleanly when switching destinations
  useEffect(() => {
    setActiveTab('overview');
    setPlaceFilter('All');
    setFoodFilter('All');
    setFoodMaxBudget('All');
    setStayFilter('All');
    setActiveVideoId(destination.videos[0]?.id ?? null);
    setActiveChapterIdx(0);
    setUserReports([]);
    setSubmitNotice('');
  }, [destination.id, destination.videos]);

  const weatherNotice = useMemo(
    () => WeatherService.getConditionNotice(destination),
    [destination]
  );

  const styleBudgetExamples = useMemo(
    () => getStyleBudgetExamples({ destination, originCity: 'Delhi', days: 3, travellers: 2 }),
    [destination]
  );

  const maxStyleTotal = useMemo(
    () => Math.max(1, ...styleBudgetExamples.map((e) => e.estimatedTotalINR)),
    [styleBudgetExamples]
  );

  const filteredPlaces = useMemo(
    () => PlacesService.filterByCategory(destination, placeFilter),
    [destination, placeFilter]
  );

  const hiddenGemPlaces = useMemo(
    () => destination.places.filter((p) => p.category === 'Hidden Gem'),
    [destination]
  );

  const filteredFood = useMemo(() => {
    const byCat = FoodService.filterByCategory(destination, foodFilter);
    if (foodMaxBudget === 'All') return byCat;
    return byCat.filter((s) => s.pricePerPersonINR <= foodMaxBudget);
  }, [destination, foodFilter, foodMaxBudget]);

  const filteredStays = useMemo(
    () => AccommodationService.filterByCategory(destination, stayFilter),
    [destination, stayFilter]
  );

  const allReports = useMemo(
    () => [...userReports, ...destination.realityReports],
    [userReports, destination.realityReports]
  );

  const activeVideo =
    destination.videos.find((v) => v.id === activeVideoId) ?? destination.videos[0] ?? null;

  const handleSubmitReality = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prosInput.trim() || !consInput.trim()) return;

    const newItem: RealityReportItem = {
      id: `user-rep-${Date.now()}`,
      authorName: authorName.trim() || 'Community Traveller',
      visitDate: visitDate.trim() || 'Recent Visit',
      sourceLabel: 'Traveller Submission (Unverified)',
      classification: 'unverified_submission',
      verificationStatus: 'unverified_opinion',
      pros: [prosInput.trim()],
      cons: [consInput.trim()],
      hiddenCosts: hiddenCostInput.trim() ? [hiddenCostInput.trim()] : [],
      crowdNote: 'Community-reported observation.',
      accessibilityNote: 'Unverified visitor impression.',
      transportChallenge: 'Unverified visitor impression.',
      weatherSuitability: 'Seasonal impression from visit month.',
      safetyNote: 'Use official 112 helpline for urgent assistance.',
    };

    setUserReports((prev) => [newItem, ...prev]);
    setAuthorName('');
    setProsInput('');
    setConsInput('');
    setHiddenCostInput('');
    setSubmitNotice(
      'Submitted and tagged as "Unverified visitor submission". Yatra Wise separates community notes from verified field dispatches.'
    );
  };

  const tabs: { id: DetailTab; label: string; count?: number }[] = [
    { id: 'overview', label: 'Overview & Seasonality' },
    { id: 'places', label: 'Places & Gems', count: destination.places.length },
    { id: 'food', label: 'Local Food', count: destination.foodSpots.length },
    { id: 'stays', label: 'Stay Finder', count: destination.stays.length },
    { id: 'reality', label: 'Travel Reality', count: allReports.length },
    { id: 'budget', label: '5-Style Budgets' },
  ];

  return (
    <div className="pb-20">
      {/* ===================================================================== */}
      {/* MAGAZINE MASTHEAD & VIVID EDITORIAL HERO                              */}
      {/* ===================================================================== */}
      <section className="bg-white border-b border-[#E2DFD6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5A635E] hover:text-[#183B35] mb-6 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Explore India
          </button>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-end mb-7">
            <div className="lg:col-span-8 space-y-3">
              <MetaLine
                items={[
                  destination.regionLabel,
                  destination.category,
                  `${destination.coordinates.lat.toFixed(4)}°N, ${destination.coordinates.lng.toFixed(4)}°E`,
                ]}
                className="text-xs text-[#858C86]"
              />
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-[54px] text-[#183B35] leading-[1.06] tracking-[-0.02em]">
                {destination.name}
              </h1>
              <p className="text-base sm:text-lg text-[#5A635E] leading-relaxed max-w-2xl">
                {destination.tagline}
              </p>
            </div>

            <div className="lg:col-span-4 flex flex-wrap lg:justify-end items-center gap-2.5">
              <button
                type="button"
                onClick={() => onPlanDestination(destination.id)}
                className="px-5 py-3 bg-[#183B35] text-[#F7F6F2] text-sm font-medium rounded-lg hover:bg-[#112B26] transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <Compass className="w-4 h-4" />
                Plan this trip
              </button>
              <button
                type="button"
                onClick={() => onViewOnMap(destination.id)}
                className="px-4 py-3 bg-[#F7F6F2] text-[#183B35] border border-[#E2DFD6] text-sm font-medium rounded-lg hover:border-[#183B35]/35 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MapPin className="w-4 h-4" />
                Map
              </button>
              <button
                type="button"
                onClick={() => onOpenEmergency(destination.id)}
                className="px-4 py-3 text-[#A84F2D] border border-[#D77B55]/35 text-sm font-medium rounded-lg hover:bg-[#FDF6F3] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4" />
                112
              </button>
            </div>
          </div>

          {/* Unobscured Framed Destination Photograph */}
          <div className="rounded-xl overflow-hidden border border-[#E2DFD6] bg-[#EFECE5]">
            <DestinationPhoto
              destination={destination}
              priority
              className="aspect-[21/9] min-h-[220px] max-h-[440px] w-full"
              imgClassName="w-full h-full object-cover"
            />
          </div>

          {/* Operational Metadata & Completeness Ribbon */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center pt-6 mt-6 border-t border-[#E2DFD6]">
            <div className="md:col-span-5">
              <CompletenessMeter destination={destination} />
            </div>
            <div className="md:col-span-7 flex flex-wrap md:justify-end items-center gap-x-5 gap-y-2 text-xs text-[#5A635E]">
              <span className="font-mono tabular-nums">
                Est. ₹{destination.estimatedDailySpendRangeINR[0].toLocaleString('en-IN')}–₹
                {destination.estimatedDailySpendRangeINR[1].toLocaleString('en-IN')}/day
              </span>
              <span aria-hidden="true" className="opacity-40">
                ·
              </span>
              <span>{INFORMATION_CLASSIFICATION_LABELS[destination.primarySource.sourceType]}</span>
              {destination.primarySource.sourceUrl && (
                <>
                  <span aria-hidden="true" className="opacity-40">
                    ·
                  </span>
                  <a
                    href={destination.primarySource.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#183B35] hover:underline"
                  >
                    {destination.primarySource.sourceName}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Chapter Tab Bar */}
        <div className="border-t border-[#E2DFD6] bg-white sticky top-[76px] sm:top-[82px] z-30">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-6 overflow-x-auto no-scrollbar">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-3.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#183B35] text-[#183B35]'
                      : 'border-transparent text-[#5A635E] hover:text-[#183B35]'
                  }`}
                >
                  {tab.label}
                  {typeof tab.count === 'number' && (
                    <span className="ml-1.5 font-mono text-xs tabular-nums text-[#858C86]">
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
        {/* ================================================================= */}
        {/* TAB 1: OVERVIEW, EDITORIAL KNOWLEDGE & SEASONALITY                */}
        {/* ================================================================= */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            {/* Main 70% Editorial Essay Column */}
            <div className="lg:col-span-8 space-y-10">
              {destination.dataLevel === 1 && (
                <div className="p-5 bg-[#EEF3EF] border border-[#183B35]/15 rounded-xl text-sm text-[#222A27] leading-relaxed">
                  <strong className="text-[#183B35]">Level 1 Catalogued Record:</strong> Verified coordinates, official regional context, searchable aliases, and provisional budget bands are active. Yatra Wise never fabricates missing restaurants, hotels, videos, or visitor reviews.
                </div>
              )}

              <article className="space-y-7 max-w-prose">
                <p className="editorial-dropcap text-base sm:text-[17px] text-[#222A27] leading-[1.75]">
                  {destination.shortDescription}
                </p>

                {destination.historySummary && (
                  <section className="pt-6 border-t border-[#E2DFD6] space-y-2">
                    <h2 className="font-serif text-2xl text-[#183B35]">History &amp; heritage</h2>
                    <p className="text-[15px] text-[#222A27]/90 leading-[1.75]">
                      {destination.historySummary}
                    </p>
                  </section>
                )}

                {destination.cultureTraditions && (
                  <section className="pt-6 border-t border-[#E2DFD6] space-y-2">
                    <h2 className="font-serif text-2xl text-[#183B35]">
                      Culture, craft &amp; living traditions
                    </h2>
                    <p className="text-[15px] text-[#222A27]/90 leading-[1.75]">
                      {destination.cultureTraditions}
                    </p>
                  </section>
                )}

                {destination.localTransportGuide && (
                  <section className="pt-6 border-t border-[#E2DFD6] space-y-2">
                    <h2 className="font-serif text-2xl text-[#183B35]">Getting around locally</h2>
                    <p className="text-[15px] text-[#222A27]/90 leading-[1.75]">
                      {destination.localTransportGuide}
                    </p>
                  </section>
                )}

                {destination.localEtiquette.length > 0 && (
                  <section className="pt-6 border-t border-[#E2DFD6] space-y-3">
                    <h2 className="font-serif text-2xl text-[#183B35]">
                      Local etiquette &amp; ground notes
                    </h2>
                    <ul className="space-y-2.5">
                      {destination.localEtiquette.map((tip, i) => (
                        <li
                          key={i}
                          className="text-sm text-[#222A27]/90 leading-relaxed flex items-start gap-2.5"
                        >
                          <CheckCircle2 className="w-4 h-4 text-[#183B35] shrink-0 mt-0.5" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </article>

              {/* Historical Seasonality vs Live Conditions */}
              <section className="pt-8 border-t border-[#E2DFD6] space-y-5">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-[#858C86] mb-1">Weather &amp; Timing</p>
                    <h2 className="font-serif text-3xl text-[#183B35]">
                      Seasonality &amp; climate patterns
                    </h2>
                  </div>
                  <span className="text-xs text-[#858C86]">Historical norms · Not live forecast</span>
                </div>

                {destination.seasonality.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {destination.seasonality.map((s) => (
                      <div
                        key={s.label}
                        className="p-5 bg-white border border-[#E2DFD6] rounded-xl flex flex-col justify-between gap-3"
                      >
                        <div>
                          <p className="text-xs font-semibold text-[#A84F2D]">{s.label}</p>
                          <p className="font-serif text-xl text-[#183B35] mt-0.5 mb-3">
                            {s.months}
                          </p>
                          <p className="text-xs text-[#222A27]/85 leading-relaxed mb-2">
                            <strong className="text-[#183B35]">Climate:</strong> {s.historicalClimate}
                          </p>
                          <p className="text-xs text-[#222A27]/85 leading-relaxed mb-2">
                            <strong className="text-[#183B35]">Crowds:</strong> {s.crowdPattern}
                          </p>
                          <p className="text-xs text-[#5A635E] leading-relaxed">{s.note}</p>
                        </div>
                        <p className="text-[11px] text-[#858C86] pt-3 border-t border-[#E2DFD6]">
                          {s.sourceName}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-5 bg-white border border-[#E2DFD6] rounded-xl">
                    <p className="text-sm font-medium text-[#183B35] mb-1">
                      Detailed seasonal window table pending enrichment
                    </p>
                    <p className="text-xs text-[#5A635E] leading-relaxed">
                      Check IMD climate normals and official {destination.state} tourism updates before locking travel dates for {destination.name}.
                    </p>
                  </div>
                )}

                <div className="p-5 bg-[#FDF6F3] border border-[#D77B55]/25 rounded-xl space-y-1.5 text-xs text-[#222A27]">
                  <p className="font-semibold text-[#A84F2D] flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5" />
                    Live Weather, Crowd &amp; Closure Separation Notice
                  </p>
                  <p className="text-[#5A635E]">{weatherNotice.liveWeatherStatus}</p>
                  <p className="text-[#5A635E]">{weatherNotice.liveCrowdStatus}</p>
                  <p className="text-[#5A635E]">{weatherNotice.liveClosureStatus}</p>
                </div>
              </section>
            </div>

            {/* Right 30% Margin Notes & Provenance Rail */}
            <aside className="lg:col-span-4 space-y-6">
              <div className="bg-white border border-[#E2DFD6] rounded-xl p-6 space-y-4">
                <h3 className="font-serif text-2xl text-[#183B35]">Field dossier</h3>
                <dl className="divide-y divide-[#E2DFD6] text-xs">
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#858C86]">State / UT</dt>
                    <dd className="font-medium text-[#222A27] text-right">{destination.state}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#858C86]">Region</dt>
                    <dd className="font-medium text-[#222A27] text-right">{destination.region}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#858C86]">Coordinates</dt>
                    <dd className="font-mono tabular-nums text-[#222A27] text-right">
                      {destination.coordinates.lat.toFixed(4)}°N, {destination.coordinates.lng.toFixed(4)}°E
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#858C86]">Last verified</dt>
                    <dd className="font-mono text-[#222A27] text-right">{destination.updatedAt}</dd>
                  </div>
                  {destination.searchAliases.length > 0 && (
                    <div className="py-2.5">
                      <dt className="text-[#858C86] mb-1">Also known as</dt>
                      <dd className="text-[#222A27]">{destination.searchAliases.join(' · ')}</dd>
                    </div>
                  )}
                </dl>

                <div className="pt-3 border-t border-[#E2DFD6] space-y-2.5">
                  <p className="text-xs font-medium text-[#183B35]">
                    Available modules ({destination.completeness.availableModules.length})
                  </p>
                  <ul className="space-y-1.5">
                    {destination.completeness.availableModules.map((m) => (
                      <li key={m} className="text-xs text-[#222A27] flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#183B35] shrink-0" />
                        {m}
                      </li>
                    ))}
                  </ul>
                  {destination.completeness.unavailableModules.length > 0 && (
                    <div className="pt-3 border-t border-[#E2DFD6]">
                      <p className="text-xs font-medium text-[#858C86] mb-1.5">
                        Pending enrichment ({destination.completeness.unavailableModules.length})
                      </p>
                      <ul className="space-y-1">
                        {destination.completeness.unavailableModules.map((m) => (
                          <li key={m} className="text-xs text-[#858C86] flex items-center gap-2">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            {m}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-[#FDF6F3] border border-[#D77B55]/30 rounded-xl p-6 space-y-3">
                <h3 className="font-serif text-2xl text-[#A84F2D] flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5" />
                  Emergency readiness
                </h3>
                <p className="text-xs text-[#222A27]/85 leading-relaxed">
                  {destination.emergencyNote}
                </p>
                <button
                  type="button"
                  onClick={() => onOpenEmergency(destination.id)}
                  className="w-full py-2.5 text-xs font-medium bg-[#A84F2D] text-white rounded-lg hover:bg-[#8E3F21] transition-colors cursor-pointer"
                >
                  Open live nearby hospitals &amp; 112
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: PLACES & HIDDEN GEMS                                       */}
        {/* ================================================================= */}
        {activeTab === 'places' && (
          <div className="space-y-8">
            {destination.places.length === 0 ? (
              <div className="bg-white border border-[#E2DFD6] rounded-xl p-10 text-center max-w-2xl mx-auto">
                <p className="text-xs font-medium text-[#858C86] mb-2">
                  Level 1 Catalogued Destination
                </p>
                <h2 className="font-serif text-3xl text-[#183B35] mb-2">
                  Curated attraction cards pending deep research
                </h2>
                <p className="text-sm text-[#5A635E] mb-6 leading-relaxed">
                  Yatra Wise never invents attraction opening hours, ticket fees, or coordinates. You can still build a provisional trip plan or inspect {destination.name} on the interactive map.
                </p>
                <div className="flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => onPlanDestination(destination.id)}
                    className="px-5 py-2.5 text-xs font-medium bg-[#183B35] text-white rounded-lg cursor-pointer"
                  >
                    Plan provisional trip
                  </button>
                  <button
                    type="button"
                    onClick={() => onViewOnMap(destination.id)}
                    className="px-5 py-2.5 text-xs font-medium border border-[#E2DFD6] bg-[#F7F6F2] text-[#183B35] rounded-lg cursor-pointer"
                  >
                    Inspect on map
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Dedicated Hidden Gems Editorial Band */}
                {hiddenGemPlaces.length > 0 && (
                  <section className="bg-[#EEF3EF] border border-[#183B35]/15 rounded-xl p-6 sm:p-8">
                    <p className="text-xs font-medium text-[#A84F2D] mb-1">Beyond the Crowds</p>
                    <h2 className="font-serif text-2xl sm:text-3xl text-[#183B35] mb-5">
                      Hidden gems in &amp; around {destination.name}
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {hiddenGemPlaces.map((gem) => (
                        <div
                          key={gem.id}
                          className="bg-white border border-[#E2DFD6] rounded-lg p-5 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-serif text-xl text-[#183B35]">{gem.name}</h3>
                            <span className="font-mono text-xs tabular-nums text-[#183B35] shrink-0">
                              {gem.entryFeeINR === 0 ? 'Free' : `~₹${gem.entryFeeINR}`}
                            </span>
                          </div>
                          <p className="text-xs text-[#858C86]">{gem.area} · {gem.hoursLabel}</p>
                          <p className="text-sm text-[#222A27]/85 leading-relaxed">{gem.description}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Filter Rail */}
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                  <button
                    type="button"
                    onClick={() => setPlaceFilter('All')}
                    className={`px-4 py-2 text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                      placeFilter === 'All'
                        ? 'bg-[#183B35] text-white'
                        : 'bg-white border border-[#E2DFD6] text-[#222A27] hover:border-[#183B35]/35'
                    }`}
                  >
                    All places ({destination.places.length})
                  </button>
                  {PlacesService.getCategories(destination).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setPlaceFilter(cat)}
                      className={`px-4 py-2 text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                        placeFilter === cat
                          ? 'bg-[#183B35] text-white'
                          : 'bg-white border border-[#E2DFD6] text-[#222A27] hover:border-[#183B35]/35'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Structured Editorial Directory of Attractions */}
                <div className="divide-y divide-[#E2DFD6] bg-white border border-[#E2DFD6] rounded-xl overflow-hidden">
                  {filteredPlaces.map((place, idx) => (
                    <article
                      key={place.id}
                      className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 hover:bg-[#F7F6F2]/50 transition-colors"
                    >
                      <div className="lg:col-span-8 space-y-2">
                        <MetaLine
                          items={[`0${idx + 1}`, place.category, place.area]}
                          className="text-xs text-[#858C86]"
                        />
                        <h3 className="font-serif text-2xl text-[#183B35]">{place.name}</h3>
                        <p className="text-sm text-[#222A27]/85 leading-relaxed">
                          {place.description}
                        </p>
                      </div>
                      <div className="lg:col-span-4 lg:border-l lg:border-[#E2DFD6] lg:pl-6 flex flex-col justify-between gap-3 text-xs">
                        <div className="space-y-1.5">
                          <div className="flex justify-between">
                            <span className="text-[#858C86]">Entry estimate</span>
                            <span className="font-mono font-semibold tabular-nums text-[#183B35]">
                              {place.entryFeeINR === 0
                                ? 'Free'
                                : `~₹${place.entryFeeINR.toLocaleString('en-IN')}`}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#858C86]">Typical visit</span>
                            <span className="font-mono tabular-nums text-[#222A27]">
                              ~{place.visitDurationHours} hrs
                            </span>
                          </div>
                          <p className="text-[#5A635E] pt-1">
                            <strong className="text-[#222A27]">Hours:</strong> {place.hoursLabel}
                          </p>
                          <p className="text-[#5A635E]">
                            <strong className="text-[#222A27]">Access:</strong> {place.accessibilityNote}
                          </p>
                        </div>
                        <p className="text-[11px] text-[#858C86] pt-2 border-t border-[#E2DFD6]">
                          {INFORMATION_CLASSIFICATION_LABELS[place.classification]}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: FOOD DISCOVERY (Photographic Culinary Spread)              */}
        {/* ================================================================= */}
        {activeTab === 'food' && (
          <div className="space-y-8">
            {destination.foodSpots.length === 0 ? (
              <div className="bg-white border border-[#E2DFD6] rounded-xl p-10 text-center max-w-2xl mx-auto">
                <Utensils className="w-6 h-6 text-[#858C86] mx-auto mb-2" />
                <h2 className="font-serif text-2xl text-[#183B35] mb-1">
                  Local food guide pending research
                </h2>
                <p className="text-sm text-[#5A635E]">
                  Verified dining benchmarks for {destination.name} have not been added yet. Yatra Wise never invents fictional restaurants or menus.
                </p>
              </div>
            ) : (
              <>
                {/* Photographic Culinary Header */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-white border border-[#E2DFD6] rounded-xl overflow-hidden">
                  <div className="lg:col-span-5 aspect-[4/3] lg:h-full bg-[#EFECE5]">
                    {(() => {
                      const regionalFood = getRegionalFoodPhoto(
                        destination.region,
                        destination.state,
                        destination.name
                      );
                      return (
                        <VerifiedPlaceImage
                          src={regionalFood.url}
                          alt={regionalFood.alt}
                          className="w-full h-full object-cover"
                        />
                      );
                    })()}
                  </div>
                  <div className="lg:col-span-7 p-6 sm:p-8 space-y-4">
                    <p className="text-xs font-medium text-[#A84F2D]">Regional Table</p>
                    <h2 className="font-serif text-3xl text-[#183B35]">
                      Eating well in {destination.name}
                    </h2>
                    <p className="text-sm text-[#5A635E] leading-relaxed">
                      Filter verified local eateries, historic tea houses, and regional thali rooms by cuisine style or per-person budget. All rupee rates are transparent benchmarks.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      {FoodService.getAllCategories().map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setFoodFilter(cat)}
                          className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                            foodFilter === cat
                              ? 'bg-[#183B35] text-white'
                              : 'bg-[#F7F6F2] text-[#222A27] border border-[#E2DFD6] hover:border-[#183B35]/35'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                      <select
                        value={String(foodMaxBudget)}
                        onChange={(e) =>
                          setFoodMaxBudget(e.target.value === 'All' ? 'All' : Number(e.target.value))
                        }
                        aria-label="Filter food by price per person"
                        className="px-3 py-2 text-xs bg-white border border-[#E2DFD6] rounded-lg text-[#222A27]"
                      >
                        <option value="All">Any price</option>
                        <option value="250">Under ₹250 / person</option>
                        <option value="600">Under ₹600 / person</option>
                        <option value="1200">Under ₹1,200 / person</option>
                      </select>
                    </div>
                  </div>
                </div>

                {filteredFood.length === 0 ? (
                  <p className="text-sm text-[#5A635E] py-6">
                    No food spots match the selected category and price ceiling.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {filteredFood.map((spot) => (
                      <article
                        key={spot.id}
                        className="bg-white border border-[#E2DFD6] rounded-xl p-6 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <MetaLine
                                items={[spot.categories[0], spot.dietaryTags.join(', ')]}
                                className="text-xs text-[#858C86] mb-1"
                              />
                              <h3 className="font-serif text-2xl text-[#183B35]">{spot.name}</h3>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-mono text-base font-semibold tabular-nums text-[#183B35]">
                                ~₹{spot.pricePerPersonINR}
                              </p>
                              <p className="text-[11px] text-[#858C86]">per person</p>
                            </div>
                          </div>
                          <p className="text-xs font-medium text-[#A84F2D]">
                            Order this: {spot.signatureDish}
                          </p>
                          <p className="text-sm text-[#222A27]/85 leading-relaxed">
                            {spot.editorialNote}
                          </p>
                        </div>

                        <div className="pt-3.5 border-t border-[#E2DFD6] flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A635E]">
                          <span>
                            {spot.address} · {spot.hours}
                          </span>
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${spot.name} ${destination.name}`)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-[#183B35] hover:underline inline-flex items-center gap-1"
                          >
                            Map
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 4: STAY FINDER (Distinct Tier Showcase)                       */}
        {/* ================================================================= */}
        {activeTab === 'stays' && (
          <div className="space-y-8">
            {destination.stays.length === 0 ? (
              <div className="bg-white border border-[#E2DFD6] rounded-xl p-10 text-center max-w-2xl mx-auto">
                <Building2 className="w-6 h-6 text-[#858C86] mx-auto mb-2" />
                <h2 className="font-serif text-2xl text-[#183B35] mb-1">
                  Property benchmarks pending research
                </h2>
                <p className="text-sm text-[#5A635E] mb-5">
                  Individual stays are not yet catalogued for {destination.name}. Check live rates directly via Google Hotels or plan with regional bands.
                </p>
                <a
                  href={`https://www.google.com/travel/hotels/${encodeURIComponent(destination.name + ' India')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-medium bg-[#183B35] text-white rounded-lg hover:bg-[#112B26]"
                >
                  Check live rates on Google Hotels
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-white border border-[#E2DFD6] rounded-xl overflow-hidden">
                  <div className="lg:col-span-5 aspect-[4/3] lg:h-full bg-[#EFECE5]">
                    <DestinationPhoto
                      destination={destination}
                      className="w-full h-full"
                      imgClassName="w-full h-full object-cover"
                    />
                  </div>
                  <div className="lg:col-span-7 p-6 sm:p-8 space-y-4">
                    <p className="text-xs font-medium text-[#858C86]">Stay Finder</p>
                    <h2 className="font-serif text-3xl text-[#183B35]">
                      Where to stay in {destination.name}
                    </h2>
                    <p className="text-sm text-[#5A635E] leading-relaxed">
                      Compare hostels, homestays, mid-range hotels, and boutique resorts with realistic per-night benchmarks and direct links to verify live seasonal tariffs.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {AccommodationService.getAllCategories().map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setStayFilter(cat)}
                          className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                            stayFilter === cat
                              ? 'bg-[#183B35] text-white'
                              : 'bg-[#F7F6F2] text-[#222A27] border border-[#E2DFD6] hover:border-[#183B35]/35'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-[#E2DFD6] bg-white border border-[#E2DFD6] rounded-xl overflow-hidden">
                  {filteredStays.map((stay) => (
                    <article
                      key={stay.id}
                      className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center hover:bg-[#F7F6F2]/50 transition-colors"
                    >
                      <div className="lg:col-span-8 space-y-2">
                        <MetaLine
                          items={[stay.category, `${stay.recommendedStyle} tier`, stay.area]}
                          className="text-xs text-[#858C86]"
                        />
                        <h3 className="font-serif text-2xl text-[#183B35]">{stay.name}</h3>
                        <p className="text-sm text-[#222A27]/85 leading-relaxed">
                          {stay.editorialNote}
                        </p>
                        <MetaLine
                          items={stay.amenities}
                          className="text-xs text-[#5A635E] pt-1"
                        />
                      </div>

                      <div className="lg:col-span-4 lg:border-l lg:border-[#E2DFD6] lg:pl-6 flex sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3">
                        <div className="lg:text-right">
                          <p className="font-mono text-2xl font-semibold tabular-nums text-[#183B35]">
                            ~₹{stay.pricePerNightINR.toLocaleString('en-IN')}
                          </p>
                          <p className="text-xs text-[#858C86]">estimated / night</p>
                        </div>
                        <a
                          href={stay.externalSearchUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-4 py-2 bg-[#183B35] text-white text-xs font-medium rounded-lg hover:bg-[#112B26] inline-flex items-center gap-1.5 transition-colors"
                        >
                          Verify live rate
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 5: TRAVEL REALITY CHECK (Editorial Documentary Spread)        */}
        {/* ================================================================= */}
        {activeTab === 'reality' && (
          <div className="space-y-8">
            <DestinationVideoIntelligenceSection destination={destination} />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 space-y-7">
              {/* Documentary Field Video Dispatch */}
              {activeVideo ? (
                <section className="bg-white border border-[#E2DFD6] rounded-xl overflow-hidden">
                  <div className="relative aspect-[16/9] bg-[#183B35]">
                    <VerifiedPlaceImage
                      src={activeVideo.thumbnailUrl}
                      alt={activeVideo.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/15" />
                    <div className="absolute top-4 left-5 right-5 flex items-center justify-between text-xs text-white/90">
                      <span className="inline-flex items-center gap-1.5 font-mono">
                        <Film className="w-3.5 h-3.5" />
                        {activeVideo.durationLabel} · {activeVideo.recordedSeason}
                      </span>
                      <span className="text-white/80">
                        {INFORMATION_CLASSIFICATION_LABELS[activeVideo.classification]}
                      </span>
                    </div>
                    <div className="absolute bottom-5 left-5 right-5 text-white">
                      <p className="text-xs text-white/80 mb-1">{activeVideo.topic}</p>
                      <h2 className="font-serif text-2xl sm:text-3xl leading-snug">
                        {activeVideo.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-white/85 mt-1.5 max-w-xl">
                        {activeVideo.summary}
                      </p>
                    </div>
                  </div>
                  <div className="p-5 bg-[#F7F6F2] border-t border-[#E2DFD6]">
                    <p className="text-xs font-medium text-[#5A635E] mb-3">
                      Field dispatch chapters · {activeVideo.creatorCredit}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {activeVideo.chapters.map((ch, idx) => (
                        <button
                          key={ch.time}
                          type="button"
                          onClick={() => {
                            setActiveVideoId(activeVideo.id);
                            setActiveChapterIdx(idx);
                          }}
                          className={`p-3 text-left rounded-lg border transition-colors cursor-pointer ${
                            activeChapterIdx === idx
                              ? 'bg-[#183B35] text-white border-[#183B35]'
                              : 'bg-white text-[#222A27] border-[#E2DFD6] hover:border-[#183B35]/35'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 font-mono text-[11px] mb-1 opacity-85">
                            <Play className="w-3 h-3" />
                            <span>{ch.time}</span>
                          </div>
                          <p className="text-xs font-semibold">{ch.label}</p>
                          <p
                            className={`text-[11px] mt-1 leading-snug ${
                              activeChapterIdx === idx ? 'text-white/80' : 'text-[#5A635E]'
                            }`}
                          >
                            {ch.insight}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                </section>
              ) : (
                <div className="bg-white border border-[#E2DFD6] rounded-xl p-6">
                  <p className="text-xs font-medium text-[#858C86] mb-1">Field Dispatch Media</p>
                  <p className="text-sm text-[#5A635E]">
                    No verified field dispatch video is published yet for {destination.name}.
                  </p>
                </div>
              )}

              {/* Candid Pros vs Cons Editorial Reports */}
              {allReports.length === 0 ? (
                <div className="bg-white border border-[#E2DFD6] rounded-xl p-6">
                  <p className="text-sm text-[#5A635E]">
                    No verified field reports exist yet for {destination.name}. Share an honest visitor observation on the right.
                  </p>
                </div>
              ) : (
                allReports.map((rep) => (
                  <article
                    key={rep.id}
                    className="bg-white border border-[#E2DFD6] rounded-xl p-6 space-y-5"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-[#E2DFD6]">
                      <div>
                        <p className="text-base font-semibold text-[#183B35]">{rep.authorName}</p>
                        <MetaLine
                          items={[`Visited ${rep.visitDate}`, rep.sourceLabel]}
                          className="text-xs text-[#5A635E] mt-0.5"
                        />
                      </div>
                      <span
                        className={`text-xs font-medium ${
                          rep.verificationStatus === 'verified_visit'
                            ? 'text-[#183B35]'
                            : 'text-[#A84F2D]'
                        }`}
                      >
                        {INFORMATION_CLASSIFICATION_LABELS[rep.classification]}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      <div>
                        <p className="text-xs font-semibold text-[#183B35] mb-2.5">What works well</p>
                        <ul className="space-y-2 text-xs text-[#222A27]/90 leading-relaxed">
                          {rep.pros.map((p, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#183B35] shrink-0 mt-0.5" />
                              <span>{p}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="sm:border-l sm:border-[#E2DFD6] sm:pl-6">
                        <p className="text-xs font-semibold text-[#A84F2D] mb-2.5">
                          Honest trade-offs
                        </p>
                        <ul className="space-y-2 text-xs text-[#222A27]/90 leading-relaxed">
                          {rep.cons.map((c, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <AlertTriangle className="w-3.5 h-3.5 text-[#D77B55] shrink-0 mt-0.5" />
                              <span>{c}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[#E2DFD6] text-xs text-[#5A635E]">
                      <p>
                        <strong className="text-[#222A27]">Crowds:</strong> {rep.crowdNote}
                      </p>
                      <p>
                        <strong className="text-[#222A27]">Access &amp; transit:</strong>{' '}
                        {rep.accessibilityNote}
                      </p>
                    </div>

                    {rep.hiddenCosts.length > 0 && (
                      <div className="p-4 bg-[#F7F6F2] rounded-lg text-xs text-[#222A27]">
                        <strong className="text-[#183B35] block mb-1">
                          Hidden expenses to budget for
                        </strong>
                        {rep.hiddenCosts.join(' ')}
                      </div>
                    )}
                  </article>
                ))
              )}
            </div>

            {/* Community Reality Submission Column */}
            <aside className="lg:col-span-5">
              <form
                onSubmit={handleSubmitReality}
                className="bg-white border border-[#E2DFD6] rounded-xl p-6 space-y-4 sticky top-32"
              >
                <div>
                  <p className="text-xs font-medium text-[#858C86]">Community Notes</p>
                  <h3 className="font-serif text-2xl text-[#183B35] mt-0.5">
                    Share a travel reality note
                  </h3>
                  <p className="text-xs text-[#5A635E] mt-1 leading-relaxed">
                    Visitor notes are clearly labelled as unverified community submissions and kept separate from verified field dispatches.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#222A27] mb-1">
                      Your name (optional)
                    </label>
                    <input
                      type="text"
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      placeholder="e.g., Arjun K."
                      className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg focus:outline-none focus:border-[#183B35]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#222A27] mb-1">
                      Visit month
                    </label>
                    <input
                      type="text"
                      value={visitDate}
                      onChange={(e) => setVisitDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg focus:outline-none focus:border-[#183B35]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#222A27] mb-1">
                    What worked well? *
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={prosInput}
                    onChange={(e) => setProsInput(e.target.value)}
                    placeholder="e.g., Early 07:30 entry avoided tour buses..."
                    className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg focus:outline-none focus:border-[#183B35]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#222A27] mb-1">
                    Honest trade-offs or frustrations *
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={consInput}
                    onChange={(e) => setConsInput(e.target.value)}
                    placeholder="e.g., Auto union rates doubled after 19:00..."
                    className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg focus:outline-none focus:border-[#183B35]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#222A27] mb-1">
                    Hidden expenses observed (optional)
                  </label>
                  <input
                    type="text"
                    value={hiddenCostInput}
                    onChange={(e) => setHiddenCostInput(e.target.value)}
                    placeholder="e.g., Mandatory shuttle + permit ₹450"
                    className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg focus:outline-none focus:border-[#183B35]"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#183B35] text-[#F7F6F2] text-sm font-medium rounded-lg hover:bg-[#112B26] transition-colors cursor-pointer"
                >
                  Publish unverified note
                </button>

                {submitNotice && (
                  <p className="text-xs text-[#183B35] bg-[#EEF3EF] p-3 rounded-lg">
                    {submitNotice}
                  </p>
                )}
              </form>
            </aside>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 6: 5-STYLE BUDGET RECOMMENDATIONS                             */}
        {/* ================================================================= */}
        {activeTab === 'budget' && (
          <div className="bg-white border border-[#E2DFD6] rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-5 border-b border-[#E2DFD6]">
              <div>
                <p className="text-xs font-medium text-[#858C86] mb-1">
                  3 Days · 2 Travellers · Reference origin: Delhi
                </p>
                <h2 className="font-serif text-3xl text-[#183B35]">
                  5-style budget guide for {destination.name}
                </h2>
              </div>
              <span className="text-xs text-[#5A635E]">
                {destination.dataLevel >= 2
                  ? 'Defensible estimate · Estimated figures'
                  : 'Provisional estimate · Estimated figures'}
              </span>
            </div>

            <div className="space-y-4">
              {styleBudgetExamples.map((ex) => {
                const widthPct = Math.max(14, Math.round((ex.estimatedTotalINR / maxStyleTotal) * 100));
                return (
                  <div
                    key={ex.style}
                    className="p-5 bg-[#F7F6F2] border border-[#E2DFD6] rounded-xl grid grid-cols-1 md:grid-cols-12 gap-4 items-center"
                  >
                    <div className="md:col-span-3">
                      <p className="text-sm font-semibold text-[#183B35]">{ex.label}</p>
                      <p className="font-mono text-xs tabular-nums text-[#5A635E] mt-0.5">
                        ~₹{ex.perPersonPerDayINR.toLocaleString('en-IN')} / person / day
                      </p>
                    </div>
                    <div className="md:col-span-6 space-y-2">
                      <div className="w-full h-2.5 bg-[#E2DFD6] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#183B35] rounded-full transition-all duration-300 ease-settle"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                      <p className="text-xs text-[#5A635E] leading-relaxed">{ex.summary}</p>
                    </div>
                    <div className="md:col-span-3 md:text-right">
                      <p className="font-mono text-xl font-semibold tabular-nums text-[#183B35]">
                        ₹{ex.estimatedTotalINR.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-[#858C86]">est. total for 2</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-[#E2DFD6] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-xs text-[#5A635E] max-w-2xl leading-relaxed">
                Includes round-trip intercity travel, accommodation, meals, attraction entries, local transport, miscellaneous buffer, and an 8% emergency reserve. Adjust exact origin, days, and budget ceiling in the Trip Planner.
              </p>
              <button
                type="button"
                onClick={() => onPlanDestination(destination.id)}
                className="shrink-0 px-5 py-2.5 bg-[#183B35] text-white text-xs font-medium rounded-lg hover:bg-[#112B26] cursor-pointer"
              >
                Customize in Trip Planner
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

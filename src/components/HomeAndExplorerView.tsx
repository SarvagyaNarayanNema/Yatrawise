import {
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Compass,
  MapPin,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { INDIA_STATES, INDIA_UNION_TERRITORIES, ORIGIN_CITIES } from '../data/indiaRegionsAndStates';
import {
  ALL_TRAVEL_STYLES,
  TRAVEL_STYLE_META,
  discoverDestinationsForBudget,
} from '../services/budgetEngine';
import {
  CATALOGUE_CATEGORIES,
  CATALOGUE_REGIONS,
  getAllDestinations,
  getPilotDeepDestinations,
  searchCatalogue,
} from '../services/catalogueService';
import {
  DataLevel,
  DestinationCategory,
  IndiaRegion,
  TravelStyle,
} from '../types/travel';
import {
  CompletenessMeter,
  DestinationPhoto,
  EDITORIAL_PHOTOS,
  MetaLine,
  REGION_FEATURE_PHOTO,
  VerifiedPlaceImage,
} from './ui/EditorialPrimitives';

interface HomeAndExplorerViewProps {
  catalogueVersion: number;
  onOpenDestination: (destinationId: string) => void;
  onStartPlanner: (mode: 'destination' | 'budget', destinationId?: string, budgetHintINR?: number) => void;
  onOpenMap: (destinationId?: string) => void;
  onOpenEmergency: () => void;
}

const REGION_EDITORIAL_META: Record<
  IndiaRegion,
  { subtitle: string; countLabel: string; highlight: string }
> = {
  'North India': {
    subtitle: 'Himalayan valleys, royal forts & sacred river towns',
    countLabel: '6 states · 18 destinations',
    highlight: 'Jaipur, Manali, Rishikesh, Varanasi',
  },
  'South India': {
    subtitle: 'Backwaters, temple towns, coffee hills & stone ruins',
    countLabel: '5 states · 15 destinations',
    highlight: 'Hampi, Alappuzha, Munnar, Coorg',
  },
  'East India': {
    subtitle: 'Misty tea ridges, ancient universities & coastal heritage',
    countLabel: '4 states · 12 destinations',
    highlight: 'Darjeeling, Puri, Bodh Gaya, Kolkata',
  },
  'West India': {
    subtitle: 'Konkan coast, white salt deserts & basalt cave sanctuaries',
    countLabel: '3 states · 9 destinations',
    highlight: 'Panaji, Rann of Kutch, Ajanta–Ellora',
  },
  'Central India': {
    subtitle: 'Satpura plateaus, lakeside heritage & rock-shelter art',
    countLabel: '2 states · 6 destinations',
    highlight: 'Bhopal, Pachmarhi, Chitrakote Falls',
  },
  'Northeast India': {
    subtitle: 'Cloud forests, alpine monasteries & living river valleys',
    countLabel: '8 states · 24 destinations',
    highlight: 'Gangtok, Shillong, Tawang, Kaziranga',
  },
  'Union Territories': {
    subtitle: 'High-altitude deserts, coral islands & French quarters',
    countLabel: '8 UTs · 24 destinations',
    highlight: 'Leh, Srinagar, Swaraj Dweep, White Town',
  },
};

type SeasonTab = 'winter' | 'summer' | 'monsoon' | 'autumn';

const SEASONALITY_WINDOWS: Record<
  SeasonTab,
  {
    label: string;
    months: string;
    summary: string;
    picks: { id: string; name: string; state: string; reason: string }[];
  }
> = {
  winter: {
    label: 'Winter',
    months: 'Nov – Feb',
    summary: 'Crisp mornings across desert forts, coastal towns, heritage plains, and tropical backwaters.',
    picks: [
      { id: 'rj-jaipur', name: 'Jaipur', state: 'Rajasthan', reason: 'Clear skies for Amber & Nahargarh walks' },
      { id: 'rj-udaipur', name: 'Udaipur', state: 'Rajasthan', reason: 'Pleasant lakeside sunsets & heritage courtyards' },
      { id: 'ga-panaji', name: 'Panaji', state: 'Goa', reason: 'Dry sea breeze across Fontainhas & beaches' },
      { id: 'mp-bhopal', name: 'Bhopal', state: 'Madhya Pradesh', reason: 'Mild afternoons for Upper Lake & Bhimbetka' },
    ],
  },
  summer: {
    label: 'Spring & Summer',
    months: 'Mar – Jun',
    summary: 'High-altitude passes open up while Himalayan hill stations and forested plateaus stay cool.',
    picks: [
      { id: 'hp-manali', name: 'Manali', state: 'Himachal Pradesh', reason: 'Snow-fed Beas valley & Atal Tunnel access' },
      { id: 'sk-gangtok', name: 'Gangtok', state: 'Sikkim', reason: 'Rhododendron blooms & clear Kanchenjunga mornings' },
      { id: 'la-leh', name: 'Leh', state: 'Ladakh', reason: 'Highway passes reopen into high-altitude desert' },
      { id: 'mp-pachmarhi', name: 'Pachmarhi', state: 'Madhya Pradesh', reason: 'Shaded Satpura plateau cooler than central plains' },
    ],
  },
  monsoon: {
    label: 'Monsoon',
    months: 'Jul – Sep',
    summary: 'Emerald valleys, full waterfalls, dramatic mist, and calm off-season pricing across plateaus.',
    picks: [
      { id: 'mp-pachmarhi', name: 'Pachmarhi', state: 'Madhya Pradesh', reason: 'Bee Falls & Satpura cliffs turn deep green' },
      { id: 'ml-cherrapunji', name: 'Cherrapunji (Sohra)', state: 'Meghalaya', reason: 'Full rainforest cascades & cloud canyons' },
      { id: 'rj-udaipur', name: 'Udaipur', state: 'Rajasthan', reason: 'Aravalli hills & Pichola brim with rain' },
      { id: 'kl-alappuzha', name: 'Alappuzha', state: 'Kerala', reason: 'Quiet backwaters & emerald paddy channels' },
    ],
  },
  autumn: {
    label: 'Post-Monsoon',
    months: 'Oct',
    summary: 'Washed blue skies, lush post-rain hills, festive evenings, and shoulder-season hotel rates.',
    picks: [
      { id: 'uk-rishikesh', name: 'Rishikesh', state: 'Uttarakhand', reason: 'River rafting reopens under crisp foothill light' },
      { id: 'ka-hampi', name: 'Hampi', state: 'Karnataka', reason: 'Green banana groves frame warm granite boulders' },
      { id: 'mp-bhopal', name: 'Bhopal', state: 'Madhya Pradesh', reason: 'Full lakes & comfortable walking weather' },
      { id: 'wb-darjeeling', name: 'Darjeeling', state: 'West Bengal', reason: 'Sharp post-rain visibility of Himalayan peaks' },
    ],
  },
};

const BUDGET_PRESETS = [15000, 25000, 40000, 75000];

export default function HomeAndExplorerView({
  catalogueVersion,
  onOpenDestination,
  onStartPlanner,
  onOpenMap,
  onOpenEmergency,
}: HomeAndExplorerViewProps) {
  // Interactive Homepage Sections State
  const [selectedStyle, setSelectedStyle] = useState<TravelStyle>('balanced');
  const [quickBudgetINR, setQuickBudgetINR] = useState<number>(25000);
  const [quickOrigin, setQuickOrigin] = useState<string>('Delhi');
  const [activeSeason, setActiveSeason] = useState<SeasonTab>('winter');
  const [realityIdx, setRealityIdx] = useState<number>(0);

  // India Explorer Catalogue State
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<IndiaRegion | 'All'>('All');
  const [stateOrUtId, setStateOrUtId] = useState<string>('All');
  const [category, setCategory] = useState<DestinationCategory | 'All'>('All');
  const [dataLevel, setDataLevel] = useState<DataLevel | 'All'>('All');
  const [maxDailyBudget, setMaxDailyBudget] = useState<number | 'All'>('All');
  const [sortBy, setSortBy] = useState<'relevance' | 'name' | 'completeness' | 'budget_low'>('relevance');
  const [page, setPage] = useState(1);

  const allDestinations = useMemo(() => {
    void catalogueVersion;
    return getAllDestinations();
  }, [catalogueVersion]);

  const pilotDestinations = useMemo(() => {
    void catalogueVersion;
    return getPilotDeepDestinations();
  }, [catalogueVersion]);

  // Real budget-first preview matches for the homepage interactive widget
  const quickBudgetMatches = useMemo(() => {
    void catalogueVersion;
    return discoverDestinationsForBudget({
      originCity: quickOrigin,
      budgetTotalINR: quickBudgetINR,
      days: 3,
      travellers: 2,
      travelStyle: selectedStyle,
      interests: ['Heritage', 'Nature', 'Food'],
      enrichedOnly: false,
    }).slice(0, 4);
  }, [catalogueVersion, quickOrigin, quickBudgetINR, selectedStyle]);

  // Real culinary highlights sourced directly from Level 3 pilot destinations
  const culinaryHighlights = useMemo(() => {
    return pilotDestinations
      .flatMap((d) =>
        d.foodSpots.slice(0, 1).map((spot) => ({
          destinationId: d.id,
          destinationName: d.name,
          state: d.state,
          spot,
        }))
      )
      .slice(0, 4);
  }, [pilotDestinations]);

  // Real hidden gems sourced directly from Level 3 pilot destinations
  const hiddenGems = useMemo(() => {
    return pilotDestinations
      .flatMap((d) =>
        d.places
          .filter((p) => p.category === 'Hidden Gem' || p.category === 'Nature')
          .slice(0, 1)
          .map((place) => ({
            destinationId: d.id,
            destinationName: d.name,
            state: d.state,
            place,
          }))
      )
      .slice(0, 4);
  }, [pilotDestinations]);

  // Real field reality reports from Level 3 destinations
  const fieldDispatches = useMemo(() => {
    return pilotDestinations
      .filter((d) => d.realityReports.length > 0)
      .map((d) => ({
        destination: d,
        report: d.realityReports[0],
      }));
  }, [pilotDestinations]);

  const activeDispatch = fieldDispatches[realityIdx % Math.max(1, fieldDispatches.length)];

  // Entities available for state/UT picker based on chosen region
  const stateOrUtOptions = useMemo(() => {
    if (region === 'Union Territories') {
      return INDIA_UNION_TERRITORIES.map((u) => ({
        id: u.utId,
        name: u.utName,
        overview: u.overview,
        type: 'Union Territory' as const,
      }));
    }
    if (region === 'All') {
      return [
        ...INDIA_STATES.map((s) => ({
          id: s.stateId,
          name: s.stateName,
          overview: s.overview,
          type: 'State' as const,
        })),
        ...INDIA_UNION_TERRITORIES.map((u) => ({
          id: u.utId,
          name: `${u.utName} (UT)`,
          overview: u.overview,
          type: 'Union Territory' as const,
        })),
      ];
    }
    return INDIA_STATES.filter((s) => s.region === region).map((s) => ({
      id: s.stateId,
      name: s.stateName,
      overview: s.overview,
      type: 'State' as const,
    }));
  }, [region]);

  const selectedEntityInfo = useMemo(() => {
    if (stateOrUtId === 'All') return null;
    const st = INDIA_STATES.find((s) => s.stateId === stateOrUtId);
    if (st) return { name: st.stateName, overview: st.overview, label: `${st.region} · State` };
    const ut = INDIA_UNION_TERRITORIES.find((u) => u.utId === stateOrUtId);
    if (ut) return { name: ut.utName, overview: ut.overview, label: `${ut.geographicRegion} · Union Territory` };
    return null;
  }, [stateOrUtId]);

  const searchResult = useMemo(() => {
    void catalogueVersion;
    return searchCatalogue({
      query,
      region,
      stateOrUtId,
      category,
      dataLevel,
      maxDailyBudgetINR: maxDailyBudget === 'All' ? undefined : maxDailyBudget,
      sortBy,
      page,
      pageSize: 15,
    });
  }, [catalogueVersion, query, region, stateOrUtId, category, dataLevel, maxDailyBudget, sortBy, page]);

  const jumpToRegion = (nextRegion: IndiaRegion) => {
    setRegion(nextRegion);
    setStateOrUtId('All');
    setPage(1);
    document.getElementById('india-explorer')?.scrollIntoView({ behavior: 'smooth' });
  };

  const resetAllFilters = () => {
    setQuery('');
    setRegion('All');
    setStateOrUtId('All');
    setCategory('All');
    setDataLevel('All');
    setMaxDailyBudget('All');
    setSortBy('relevance');
    setPage(1);
  };

  const hasActiveFilters =
    query.trim().length > 0 ||
    region !== 'All' ||
    stateOrUtId !== 'All' ||
    category !== 'All' ||
    dataLevel !== 'All' ||
    maxDailyBudget !== 'All';

  const leadPilot = pilotDestinations[2] ?? pilotDestinations[0]; // Jaipur lead
  const secondaryPilots = pilotDestinations.filter((d) => d.id !== leadPilot?.id);

  return (
    <div>
      {/* ===================================================================== */}
      {/* 1. BALANCED EDITORIAL SPLIT HERO (Warm Ivory Canvas + Vivid Photo)    */}
      {/* ===================================================================== */}
      <section className="bg-[#F7F6F2] border-b border-[#E2DFD6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-10 lg:pt-12 lg:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            {/* Editorial Copy Column */}
            <div className="lg:col-span-6 flex flex-col justify-between py-1 lg:py-3">
              <div>
                <div className="inline-flex items-center gap-3 mb-5">
                  <img
                    src="/assets/aistudio/yatra-wise-app-icon_754260be.png"
                    alt="Yatra Wise"
                    className="w-8 h-8 rounded-lg shrink-0 shadow-2xs"
                  />
                  <span className="text-xs sm:text-sm font-medium text-[#5A635E]">
                    Yatra Wise · Indian Travel Intelligence
                  </span>
                </div>

                <h1 className="font-serif text-[2.5rem] sm:text-[3.1rem] lg:text-[3.55rem] leading-[1.06] tracking-[-0.02em] text-[#183B35] mb-5 max-w-xl">
                  India is waiting. Let&apos;s plan your journey.
                </h1>

                <p className="text-base sm:text-lg text-[#5A635E] leading-relaxed max-w-lg mb-8">
                  Discover authentic places, build smarter itineraries and travel within your budget.
                </p>

                {/* Primary & Secondary CTAs — Clean Hierarchy */}
                <div className="flex flex-wrap items-center gap-3 mb-7">
                  <button
                    type="button"
                    onClick={() => onStartPlanner('destination', 'mp-bhopal')}
                    className="px-6 py-3.5 bg-[#183B35] text-[#F7F6F2] text-sm font-medium rounded-lg hover:bg-[#112B26] transition-colors duration-150 ease-settle inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>Plan my trip</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <a
                    href="#india-explorer"
                    className="px-6 py-3.5 bg-white text-[#183B35] border border-[#183B35]/20 text-sm font-medium rounded-lg hover:border-[#183B35]/45 hover:bg-[#EEF3EF]/40 transition-colors duration-150 ease-settle inline-flex items-center gap-2"
                  >
                    <span>Explore destinations</span>
                  </a>
                </div>

                {/* Quiet Auxiliary Discovery & Emergency Paths */}
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#5A635E]">
                  <button
                    type="button"
                    onClick={() => onStartPlanner('budget')}
                    className="inline-flex items-center gap-1.5 font-medium text-[#183B35] hover:text-[#D77B55] transition-colors cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Or discover destinations for your budget</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenEmergency}
                    className="inline-flex items-center gap-1.5 text-[#A84F2D] hover:underline transition-colors cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Emergency 112 assistance</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Vivid Cropped Destination Photograph */}
            <div className="lg:col-span-6">
              <div className="relative rounded-xl overflow-hidden aspect-[4/3] lg:aspect-auto lg:h-full lg:min-h-[390px] bg-[#EFECE5]">
                <VerifiedPlaceImage
                  src={EDITORIAL_PHOTOS.heroUdaipur}
                  alt="Evening view of City Palace over Lake Pichola in Udaipur, Rajasthan"
                  priority
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-4 text-white">
                  <div>
                    <p className="text-xs text-white/80">Featured Destination</p>
                    <p className="font-serif text-xl leading-snug">Udaipur, Rajasthan</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenDestination('rj-udaipur')}
                    className="text-xs font-medium text-white/95 hover:text-white inline-flex items-center gap-1 underline underline-offset-4 cursor-pointer shrink-0"
                  >
                    Read guide
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Real-Data Editorial Metrics Bar (Full Width Below Hero Split) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mt-10 pt-8 border-t border-[#E2DFD6]">
            <div>
              <p className="font-serif text-3xl text-[#183B35] tabular-nums">28</p>
              <p className="text-xs text-[#5A635E] mt-0.5">Indian States covered</p>
            </div>
            <div>
              <p className="font-serif text-3xl text-[#183B35] tabular-nums">8</p>
              <p className="text-xs text-[#5A635E] mt-0.5">Union Territories included</p>
            </div>
            <div>
              <p className="font-serif text-3xl text-[#183B35] tabular-nums">
                {allDestinations.length}
              </p>
              <p className="text-xs text-[#5A635E] mt-0.5">Searchable Destinations</p>
            </div>
            <div>
              <p className="font-serif text-3xl text-[#183B35] tabular-nums">
                {pilotDestinations.length}
              </p>
              <p className="text-xs text-[#5A635E] mt-0.5">Deeply Researched Destinations</p>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 2. DISCOVER INDIA BY REGION (Clean White Editorial Band)              */}
      {/* ===================================================================== */}
      <section className="bg-white border-b border-[#E2DFD6] py-14 lg:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-medium text-[#858C86] mb-1.5">Geography &amp; Regions</p>
              <h2 className="font-serif text-3xl sm:text-4xl text-[#183B35] tracking-[-0.015em]">
                Discover India by region
              </h2>
            </div>
            <p className="text-sm text-[#5A635E] max-w-md">
              From Ladakh&apos;s alpine lakes to Kerala&apos;s backwaters, explore every state and Union Territory in one structured directory.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {CATALOGUE_REGIONS.map((reg, index) => {
              const meta = REGION_EDITORIAL_META[reg];
              const isWide = index === 0;
              return (
                <button
                  key={reg}
                  type="button"
                  onClick={() => jumpToRegion(reg)}
                  className={`group text-left rounded-xl overflow-hidden border border-[#E2DFD6] bg-[#F7F6F2] hover:border-[#183B35]/40 transition-colors duration-150 ease-settle flex flex-col cursor-pointer ${
                    isWide ? 'sm:col-span-2' : ''
                  }`}
                >
                  <div
                    className={`relative w-full overflow-hidden bg-[#EFECE5] ${
                      isWide ? 'aspect-[21/9]' : 'aspect-[16/10]'
                    }`}
                  >
                    <VerifiedPlaceImage
                      src={REGION_FEATURE_PHOTO[reg]}
                      alt={`${reg} landscape`}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-settle"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/65 to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between text-white">
                      <h3 className="font-serif text-2xl leading-tight">{reg}</h3>
                      <ArrowUpRight className="w-4 h-4 opacity-80 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                    </div>
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-2 bg-white">
                    <p className="text-xs text-[#222A27]/85 leading-relaxed">{meta.subtitle}</p>
                    <MetaLine
                      items={[meta.countLabel, meta.highlight.split(',')[0]]}
                      className="text-[11px] font-mono text-[#5A635E]"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 3. POPULAR DESTINATIONS (Asymmetric Magazine Feature Grid)            */}
      {/* ===================================================================== */}
      <section className="bg-[#F7F6F2] border-b border-[#E2DFD6] py-14 lg:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-9">
            <div>
              <p className="text-xs font-medium text-[#858C86] mb-1.5">
                Curated Field Guides · Deep Research
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl text-[#183B35] tracking-[-0.015em]">
                Popular destinations
              </h2>
            </div>
            <p className="text-sm text-[#5A635E] max-w-md">
              Six deeply researched destinations complete with field-checked attractions, local dining benchmarks, stay tiers, and candid travel reality notes.
            </p>
          </div>

          {/* Tier 1: Lead Editorial Spread + 2 Stacked Features */}
          {leadPilot && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
              {/* Dominant Lead Feature */}
              <article className="lg:col-span-7 bg-white border border-[#E2DFD6] rounded-xl overflow-hidden flex flex-col group">
                <button
                  type="button"
                  onClick={() => onOpenDestination(leadPilot.id)}
                  className="relative aspect-[16/10] w-full overflow-hidden cursor-pointer text-left"
                >
                  <DestinationPhoto
                    destination={leadPilot}
                    className="w-full h-full"
                    imgClassName="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-settle"
                  />
                  <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
                  <div className="absolute bottom-4 left-5 right-5 text-white">
                    <MetaLine
                      items={[leadPilot.state, leadPilot.category, `${leadPilot.completeness.percentage}% verified`]}
                      className="text-xs text-white/85 mb-1"
                    />
                    <h3 className="font-serif text-3xl leading-tight">{leadPilot.name}</h3>
                  </div>
                </button>
                <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                  <div className="space-y-2.5">
                    <p className="text-sm sm:text-base text-[#222A27]/90 leading-relaxed">
                      {leadPilot.tagline}
                    </p>
                    <MetaLine
                      items={[
                        `${leadPilot.places.length} curated places`,
                        `${leadPilot.foodSpots.length} local food spots`,
                        `${leadPilot.stays.length} stay tiers`,
                        `₹${leadPilot.estimatedDailySpendRangeINR[0].toLocaleString('en-IN')}–₹${leadPilot.estimatedDailySpendRangeINR[1].toLocaleString('en-IN')}/day`,
                      ]}
                      className="text-xs font-mono tabular-nums text-[#5A635E]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#E2DFD6]">
                    <button
                      type="button"
                      onClick={() => onOpenDestination(leadPilot.id)}
                      className="px-4 py-2 text-xs font-medium text-[#183B35] border border-[#183B35]/25 rounded-lg hover:bg-[#EEF3EF] transition-colors cursor-pointer"
                    >
                      Read editorial guide
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartPlanner('destination', leadPilot.id)}
                      className="px-4 py-2 text-xs font-medium bg-[#183B35] text-white rounded-lg hover:bg-[#112B26] transition-colors cursor-pointer"
                    >
                      Plan {leadPilot.name} trip
                    </button>
                  </div>
                </div>
              </article>

              {/* Right Column: 2 Horizontal Editorial Cards */}
              <div className="lg:col-span-5 flex flex-col gap-6">
                {secondaryPilots.slice(0, 2).map((dest) => (
                  <article
                    key={dest.id}
                    className="flex-1 bg-white border border-[#E2DFD6] rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12 group"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenDestination(dest.id)}
                      className="sm:col-span-5 relative aspect-[4/3] sm:aspect-auto overflow-hidden cursor-pointer text-left"
                    >
                      <DestinationPhoto
                        destination={dest}
                        className="w-full h-full"
                        imgClassName="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-settle"
                      />
                    </button>
                    <div className="sm:col-span-7 p-5 flex flex-col justify-between gap-3">
                      <div>
                        <MetaLine
                          items={[dest.state, dest.category]}
                          className="text-[11px] text-[#858C86] mb-1"
                        />
                        <button
                          type="button"
                          onClick={() => onOpenDestination(dest.id)}
                          className="font-serif text-2xl text-[#183B35] hover:underline text-left cursor-pointer"
                        >
                          {dest.name}
                        </button>
                        <p className="text-xs text-[#5A635E] leading-relaxed line-clamp-2 mt-1.5">
                          {dest.tagline}
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-3 border-t border-[#E2DFD6] text-xs">
                        <span className="font-mono tabular-nums text-[#5A635E]">
                          ₹{dest.estimatedDailySpendRangeINR[0].toLocaleString('en-IN')}+/day
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => onOpenDestination(dest.id)}
                            className="font-medium text-[#183B35] hover:underline cursor-pointer"
                          >
                            Guide
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartPlanner('destination', dest.id)}
                            className="font-medium text-[#D77B55] hover:underline cursor-pointer"
                          >
                            Plan →
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}

          {/* Tier 2: Remaining 3 Deep-Researched Pilots */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {secondaryPilots.slice(2).map((dest) => (
              <article
                key={dest.id}
                className="bg-white border border-[#E2DFD6] rounded-xl overflow-hidden flex flex-col group"
              >
                <button
                  type="button"
                  onClick={() => onOpenDestination(dest.id)}
                  className="relative aspect-[16/10] w-full overflow-hidden text-left cursor-pointer"
                >
                  <DestinationPhoto
                    destination={dest}
                    className="w-full h-full"
                    imgClassName="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-settle"
                  />
                </button>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <MetaLine
                      items={[dest.state, `${dest.places.length} places`, `${dest.completeness.percentage}% verified`]}
                      className="text-[11px] text-[#858C86] mb-1"
                    />
                    <button
                      type="button"
                      onClick={() => onOpenDestination(dest.id)}
                      className="font-serif text-2xl text-[#183B35] hover:underline text-left cursor-pointer"
                    >
                      {dest.name}
                    </button>
                    <p className="text-xs text-[#5A635E] leading-relaxed line-clamp-2 mt-1.5">
                      {dest.tagline}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-[#E2DFD6] text-xs">
                    <span className="font-mono tabular-nums text-[#5A635E]">
                      ₹{dest.estimatedDailySpendRangeINR[0].toLocaleString('en-IN')}–₹
                      {dest.estimatedDailySpendRangeINR[1].toLocaleString('en-IN')}/day
                    </span>
                    <button
                      type="button"
                      onClick={() => onStartPlanner('destination', dest.id)}
                      className="font-medium text-[#183B35] hover:text-[#D77B55] transition-colors cursor-pointer"
                    >
                      Plan trip →
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 4. TRAVEL STYLE & BUDGET-FIRST INTERACTIVE PREVIEW (White Surface)    */}
      {/* ===================================================================== */}
      <section className="bg-white border-b border-[#E2DFD6] py-14 lg:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Left 5 Cols: Explore by Travel Style */}
            <div className="lg:col-span-5 space-y-6">
              <div>
                <p className="text-xs font-medium text-[#858C86] mb-1.5">Five Ways to Travel</p>
                <h2 className="font-serif text-3xl sm:text-4xl text-[#183B35] tracking-[-0.015em] mb-3">
                  Explore by travel style
                </h2>
                <p className="text-sm text-[#5A635E] leading-relaxed">
                  Every traveller defines value differently. Select your preferred comfort level to preview realistic 3-day trips for two travellers.
                </p>
              </div>

              <div className="divide-y divide-[#E2DFD6] border-y border-[#E2DFD6]">
                {ALL_TRAVEL_STYLES.map((style) => {
                  const meta = TRAVEL_STYLE_META[style];
                  const active = selectedStyle === style;
                  return (
                    <button
                      key={style}
                      type="button"
                      onClick={() => setSelectedStyle(style)}
                      className={`w-full py-3.5 px-3 text-left flex items-center justify-between gap-4 transition-colors duration-150 cursor-pointer ${
                        active ? 'bg-[#EEF3EF]' : 'hover:bg-[#F7F6F2]'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#183B35]">{meta.label}</p>
                        <p className="text-xs text-[#5A635E] mt-0.5">{meta.summary}</p>
                      </div>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          active ? 'text-[#183B35]' : 'text-[#858C86]'
                        }`}
                      >
                        {active ? 'Selected' : 'Preview'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right 7 Cols: Travel Within Your Budget Interactive Preview */}
            <div className="lg:col-span-7 bg-[#F7F6F2] border border-[#E2DFD6] rounded-xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[#A84F2D] mb-1">
                    Budget-First Discovery
                  </p>
                  <h3 className="font-serif text-2xl sm:text-3xl text-[#183B35]">
                    Travel within your budget
                  </h3>
                </div>
                <select
                  value={quickOrigin}
                  onChange={(e) => setQuickOrigin(e.target.value)}
                  aria-label="Departure city for budget preview"
                  className="px-3 py-2 text-xs font-medium bg-white border border-[#E2DFD6] rounded-lg text-[#222A27] focus:border-[#183B35]"
                >
                  {ORIGIN_CITIES.map((c) => (
                    <option key={c.name} value={c.name}>
                      From {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Budget Preset Selector */}
              <div className="flex flex-wrap items-center gap-2">
                {BUDGET_PRESETS.map((amt) => {
                  const active = quickBudgetINR === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setQuickBudgetINR(amt)}
                      className={`px-4 py-2 text-xs font-mono font-medium tabular-nums rounded-lg transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#183B35] text-white'
                          : 'bg-white text-[#222A27] border border-[#E2DFD6] hover:border-[#183B35]/40'
                      }`}
                    >
                      ₹{amt.toLocaleString('en-IN')}
                    </button>
                  );
                })}
                <span className="text-xs text-[#5A635E] ml-1">
                  3 days · 2 travellers · {TRAVEL_STYLE_META[selectedStyle].label}
                </span>
              </div>

              {/* Live Calculated Matches */}
              <div className="divide-y divide-[#E2DFD6] bg-white border border-[#E2DFD6] rounded-lg overflow-hidden">
                {quickBudgetMatches.map((m) => {
                  const remaining = quickBudgetINR - m.budgetResult.estimatedTotalINR;
                  return (
                    <div
                      key={m.destination.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F7F6F2]/60 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenDestination(m.destination.id)}
                            className="font-serif text-lg text-[#183B35] hover:underline cursor-pointer"
                          >
                            {m.destination.name}
                          </button>
                          <span className="text-xs text-[#858C86]">{m.destination.state}</span>
                        </div>
                        <MetaLine
                          items={[
                            `${m.budgetResult.distanceFromOriginKm} km from ${quickOrigin}`,
                            `Best by ${m.recommendedTransport}`,
                            m.budgetResult.estimateConfidence === 'defensible'
                              ? 'Defensible estimate'
                              : 'Provisional estimate',
                          ]}
                          className="text-xs text-[#5A635E] mt-0.5"
                        />
                      </div>
                      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                        <div className="text-left sm:text-right">
                          <p className="font-mono text-sm font-semibold tabular-nums text-[#183B35]">
                            ~₹{m.budgetResult.estimatedTotalINR.toLocaleString('en-IN')}
                          </p>
                          <p
                            className={`text-[11px] font-mono tabular-nums ${
                              remaining >= 0 ? 'text-[#183B35]' : 'text-[#A84F2D]'
                            }`}
                          >
                            {remaining >= 0
                              ? `₹${remaining.toLocaleString('en-IN')} remaining`
                              : `₹${Math.abs(remaining).toLocaleString('en-IN')} over ceiling`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onStartPlanner('destination', m.destination.id, quickBudgetINR)
                          }
                          className="px-3.5 py-2 text-xs font-medium bg-[#183B35] text-white rounded-lg hover:bg-[#112B26] cursor-pointer whitespace-nowrap"
                        >
                          Plan
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <p className="text-xs text-[#5A635E]">
                  Figures are transparent estimates including transport, stay, meals, local transit &amp; 8% reserve.
                </p>
                <button
                  type="button"
                  onClick={() => onStartPlanner('budget', undefined, quickBudgetINR)}
                  className="px-4 py-2.5 bg-[#D77B55] text-white text-xs font-medium rounded-lg hover:bg-[#C06844] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <span>Compare all {allDestinations.length} destinations</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 5. AUTHENTIC EXPERIENCES & DESTINATION SEASONALITY (Ivory Spread)     */}
      {/* ===================================================================== */}
      <section className="bg-[#F7F6F2] border-b border-[#E2DFD6] py-14 lg:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            {/* Left 6 Cols: Authentic Traveller Experiences (Real Field Dispatches) */}
            <div className="lg:col-span-6 space-y-5">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#858C86] mb-1.5">Travel Reality Check</p>
                  <h2 className="font-serif text-3xl text-[#183B35]">
                    Authentic traveller experiences
                  </h2>
                </div>
                {fieldDispatches.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setRealityIdx((i) => (i + 1) % fieldDispatches.length)}
                    className="text-xs font-medium text-[#183B35] hover:text-[#D77B55] underline underline-offset-4 cursor-pointer shrink-0"
                  >
                    Next dispatch →
                  </button>
                )}
              </div>

              {activeDispatch && (
                <article className="bg-white border border-[#E2DFD6] rounded-xl p-6 sm:p-7 space-y-5">
                  <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#E2DFD6]">
                    <div>
                      <button
                        type="button"
                        onClick={() => onOpenDestination(activeDispatch.destination.id)}
                        className="font-serif text-2xl text-[#183B35] hover:underline cursor-pointer"
                      >
                        {activeDispatch.destination.name}, {activeDispatch.destination.state}
                      </button>
                      <MetaLine
                        items={[
                          activeDispatch.report.authorName,
                          `Visited ${activeDispatch.report.visitDate}`,
                          activeDispatch.report.sourceLabel,
                        ]}
                        className="text-xs text-[#5A635E] mt-0.5"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div>
                      <p className="text-xs font-semibold text-[#183B35] mb-2.5">What works well</p>
                      <ul className="space-y-2 text-xs text-[#222A27]/85 leading-relaxed">
                        {activeDispatch.report.pros.slice(0, 2).map((p, i) => (
                          <li key={i}>— {p}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#A84F2D] mb-2.5">Honest trade-offs</p>
                      <ul className="space-y-2 text-xs text-[#222A27]/85 leading-relaxed">
                        {activeDispatch.report.cons.slice(0, 2).map((c, i) => (
                          <li key={i}>— {c}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {activeDispatch.report.hiddenCosts.length > 0 && (
                    <div className="pt-4 border-t border-[#E2DFD6] flex items-center justify-between gap-4 text-xs">
                      <p className="text-[#5A635E]">
                        <strong className="text-[#222A27]">Hidden cost note:</strong>{' '}
                        {activeDispatch.report.hiddenCosts[0]}
                      </p>
                      <button
                        type="button"
                        onClick={() => onOpenDestination(activeDispatch.destination.id)}
                        className="font-medium text-[#183B35] hover:underline shrink-0 cursor-pointer"
                      >
                        Full reality report
                      </button>
                    </div>
                  )}
                </article>
              )}
            </div>

            {/* Right 6 Cols: Destination Seasonality */}
            <div className="lg:col-span-6 space-y-5">
              <div>
                <p className="text-xs font-medium text-[#858C86] mb-1.5">When to Travel</p>
                <h2 className="font-serif text-3xl text-[#183B35]">
                  Destination seasonality
                </h2>
              </div>

              <div className="bg-white border border-[#E2DFD6] rounded-xl p-6 space-y-5">
                <div className="flex items-center gap-1 p-1 bg-[#F7F6F2] rounded-lg overflow-x-auto no-scrollbar">
                  {(Object.keys(SEASONALITY_WINDOWS) as SeasonTab[]).map((key) => {
                    const win = SEASONALITY_WINDOWS[key];
                    const active = activeSeason === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setActiveSeason(key)}
                        className={`flex-1 px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-[#183B35] shadow-xs'
                            : 'text-[#5A635E] hover:text-[#183B35]'
                        }`}
                      >
                        {win.label}
                      </button>
                    );
                  })}
                </div>

                <div>
                  <div className="flex items-center gap-2 text-xs font-mono text-[#A84F2D] mb-1">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{SEASONALITY_WINDOWS[activeSeason].months}</span>
                  </div>
                  <p className="text-sm text-[#5A635E] leading-relaxed">
                    {SEASONALITY_WINDOWS[activeSeason].summary}
                  </p>
                </div>

                <div className="divide-y divide-[#E2DFD6] border-t border-[#E2DFD6]">
                  {SEASONALITY_WINDOWS[activeSeason].picks.map((pick) => (
                    <button
                      key={pick.id}
                      type="button"
                      onClick={() => onOpenDestination(pick.id)}
                      className="w-full py-3 flex items-center justify-between gap-4 text-left hover:bg-[#F7F6F2]/70 px-2 -mx-2 rounded-md transition-colors cursor-pointer"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#183B35]">
                          {pick.name}{' '}
                          <span className="font-normal text-[#858C86]">· {pick.state}</span>
                        </p>
                        <p className="text-xs text-[#5A635E] mt-0.5">{pick.reason}</p>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-[#5A635E] shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 6. FAMOUS LOCAL FOOD & HIDDEN GEMS (Editorial Photographic Dual Band) */}
      {/* ===================================================================== */}
      <section className="bg-white border-b border-[#E2DFD6] py-14 lg:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          {/* Famous Local Food */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-5">
              <div className="rounded-xl overflow-hidden aspect-[4/3] bg-[#EFECE5]">
                <VerifiedPlaceImage
                  src={EDITORIAL_PHOTOS.foodThali}
                  alt="Traditional regional Indian thali served with curries, breads, chutneys and sweets"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-7 space-y-5">
              <div>
                <p className="text-xs font-medium text-[#A84F2D] mb-1.5 inline-flex items-center gap-1.5">
                  <Utensils className="w-3.5 h-3.5" />
                  Culinary Discovery
                </p>
                <h2 className="font-serif text-3xl sm:text-4xl text-[#183B35] mb-2">
                  Famous local food across India
                </h2>
                <p className="text-sm text-[#5A635E] max-w-xl leading-relaxed">
                  Verified regional meals and realistic per-person price benchmarks—from dawn poha-jalebi lanes in Old Bhopal to coastal Goan fish curry thalis.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {culinaryHighlights.map(({ destinationId, destinationName, spot }) => (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => onOpenDestination(destinationId)}
                    className="p-4 bg-[#F7F6F2] rounded-lg border border-[#E2DFD6] hover:border-[#183B35]/35 text-left transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-[#183B35]">{spot.signatureDish}</p>
                      <span className="font-mono text-xs tabular-nums text-[#A84F2D] shrink-0">
                        ~₹{spot.pricePerPersonINR}
                      </span>
                    </div>
                    <p className="text-xs text-[#222A27]/80">
                      {spot.name} · {destinationName}
                    </p>
                    <p className="text-xs text-[#5A635E] line-clamp-2">{spot.editorialNote}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Hidden Gems */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center pt-10 border-t border-[#E2DFD6]">
            <div className="lg:col-span-7 order-2 lg:order-1 space-y-5">
              <div>
                <p className="text-xs font-medium text-[#858C86] mb-1.5">Beyond the Obvious</p>
                <h2 className="font-serif text-3xl sm:text-4xl text-[#183B35] mb-2">
                  Quiet hidden gems worth the detour
                </h2>
                <p className="text-sm text-[#5A635E] max-w-xl leading-relaxed">
                  Stepwells, sandstone rock shelters, mist-wrapped valleys, and historic lanes curated directly into our day-wise schedules and Plan B alternatives.
                </p>
              </div>

              <div className="divide-y divide-[#E2DFD6] border-y border-[#E2DFD6]">
                {hiddenGems.map(({ destinationId, destinationName, state, place }) => (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() => onOpenDestination(destinationId)}
                    className="w-full py-3.5 px-2 -mx-2 rounded-md flex items-start justify-between gap-4 text-left hover:bg-[#F7F6F2] transition-colors cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#183B35]">
                        {place.name}{' '}
                        <span className="font-normal text-[#858C86]">
                          · {destinationName}, {state}
                        </span>
                      </p>
                      <p className="text-xs text-[#5A635E] mt-0.5 line-clamp-1">
                        {place.description}
                      </p>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-[#5A635E] shrink-0">
                      {place.entryFeeINR === 0 ? 'Free' : `~₹${place.entryFeeINR}`}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 order-1 lg:order-2">
              <div className="rounded-xl overflow-hidden aspect-[4/3] bg-[#EFECE5] relative">
                <VerifiedPlaceImage
                  src={EDITORIAL_PHOTOS.meghalayaHills}
                  alt="Living root bridge amid misty rainforest hills in Nongriat, Meghalaya"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/65 to-transparent" />
                <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between text-white">
                  <div>
                    <p className="text-[11px] text-white/80">Northeast India</p>
                    <p className="font-serif text-lg">Dawki &amp; Sohra, Meghalaya</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenDestination('ml-dawki')}
                    className="text-xs underline underline-offset-4 cursor-pointer"
                  >
                    Explore
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 7. HOW YATRA WISE WORKS (Quiet Soft-Sage Architectural Band)          */}
      {/* ===================================================================== */}
      <section className="bg-[#EEF3EF] border-b border-[#E2DFD6] py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-xl mb-10">
            <p className="text-xs font-medium text-[#5A635E] mb-1.5">How Yatra Wise Works</p>
            <h2 className="font-serif text-3xl sm:text-4xl text-[#183B35]">
              Built for honest Indian travel planning
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="pt-5 border-t border-[#183B35]/20 space-y-2">
              <p className="font-mono text-xs text-[#A84F2D]">01</p>
              <h3 className="font-serif text-2xl text-[#183B35]">Discover without guesswork</h3>
              <p className="text-sm text-[#222A27]/80 leading-relaxed">
                Browse all 28 states and 8 Union Territories with clear data-completeness transparency, searchable former names, and candid field pros &amp; cons.
              </p>
            </div>
            <div className="pt-5 border-t border-[#183B35]/20 space-y-2">
              <p className="font-mono text-xs text-[#A84F2D]">02</p>
              <h3 className="font-serif text-2xl text-[#183B35]">Plan within a real budget</h3>
              <p className="text-sm text-[#222A27]/80 leading-relaxed">
                Start with a destination or a rupee ceiling. Our deterministic Budget Reality Engine models intercity travel, stays, food, and an 8% emergency reserve—locking your budget ceiling.
              </p>
            </div>
            <div className="pt-5 border-t border-[#183B35]/20 space-y-2">
              <p className="font-mono text-xs text-[#A84F2D]">03</p>
              <h3 className="font-serif text-2xl text-[#183B35]">Navigate with Plan B &amp; 112</h3>
              <p className="text-sm text-[#222A27]/80 leading-relaxed">
                View day-wise routes on Google Maps, swap stops explicitly with nearby Plan B options, split group bills, and reach live hospitals or India&apos;s 112 helpline anytime.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 8. COMPLETE NATIONWIDE INDIA EXPLORER (All 108+ Destinations)         */}
      {/* ===================================================================== */}
      <section id="india-explorer" className="bg-[#F7F6F2] py-14 lg:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-7">
            <div>
              <p className="text-xs font-medium text-[#858C86] mb-1.5">
                Nationwide India Directory
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl text-[#183B35]">
                Explore all {allDestinations.length} destinations
              </h2>
              <p className="text-sm text-[#5A635E] mt-1">
                Search by destination, state, Union Territory, or former name—try &ldquo;Port Blair&rdquo;, &ldquo;Sohra&rdquo;, &ldquo;Pondicherry&rdquo;, or &ldquo;Goa&rdquo;.
              </p>
            </div>
            <div className="font-mono text-xs tabular-nums text-[#5A635E]">
              Showing <span className="text-[#183B35] font-semibold">{searchResult.totalCount}</span>{' '}
              of {allDestinations.length} destinations
            </div>
          </div>

          {/* Regional Segmented Filter Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-4 mb-4 border-b border-[#E2DFD6]">
            <button
              type="button"
              onClick={() => {
                setRegion('All');
                setStateOrUtId('All');
                setPage(1);
              }}
              className={`px-4 py-2 text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                region === 'All'
                  ? 'bg-[#183B35] text-[#F7F6F2]'
                  : 'bg-white text-[#222A27] border border-[#E2DFD6] hover:border-[#183B35]/35'
              }`}
            >
              All India ({allDestinations.length})
            </button>
            {CATALOGUE_REGIONS.map((reg) => (
              <button
                key={reg}
                type="button"
                onClick={() => {
                  setRegion(reg);
                  setStateOrUtId('All');
                  setPage(1);
                }}
                className={`px-4 py-2 text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                  region === reg
                    ? 'bg-[#183B35] text-[#F7F6F2]'
                    : 'bg-white text-[#222A27] border border-[#E2DFD6] hover:border-[#183B35]/35'
                }`}
              >
                {reg}
              </button>
            ))}
          </div>

          {/* Structured Filter Toolbar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 mb-5">
            <div className="lg:col-span-4 relative">
              <Search
                className="w-4 h-4 text-[#858C86] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search city, state, UT, or alias…"
                aria-label="Search destinations"
                className="w-full pl-10 pr-8 py-2.5 text-sm bg-white border border-[#E2DFD6] rounded-lg text-[#222A27] placeholder:text-[#858C86] focus:outline-none focus:border-[#183B35]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#858C86] hover:text-[#183B35] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="lg:col-span-2">
              <select
                value={stateOrUtId}
                onChange={(e) => {
                  setStateOrUtId(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by State or Union Territory"
                className="w-full px-3 py-2.5 text-sm bg-white border border-[#E2DFD6] rounded-lg text-[#222A27] focus:outline-none focus:border-[#183B35]"
              >
                <option value="All">
                  All {region === 'Union Territories' ? 'Union Territories' : 'States & UTs'}
                </option>
                {stateOrUtOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as DestinationCategory | 'All');
                  setPage(1);
                }}
                aria-label="Filter by Category"
                className="w-full px-3 py-2.5 text-sm bg-white border border-[#E2DFD6] rounded-lg text-[#222A27] focus:outline-none focus:border-[#183B35]"
              >
                <option value="All">All Categories</option>
                {CATALOGUE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <select
                value={String(maxDailyBudget)}
                onChange={(e) => {
                  const val = e.target.value;
                  setMaxDailyBudget(val === 'All' ? 'All' : Number(val));
                  setPage(1);
                }}
                aria-label="Filter by daily budget"
                className="w-full px-3 py-2.5 text-sm bg-white border border-[#E2DFD6] rounded-lg text-[#222A27] focus:outline-none focus:border-[#183B35]"
              >
                <option value="All">Any Daily Cost</option>
                <option value="2500">Under ₹2,500 / day</option>
                <option value="4000">Under ₹4,000 / day</option>
                <option value="6000">Under ₹6,000 / day</option>
              </select>
            </div>

            <div className="lg:col-span-2 flex gap-2">
              <select
                value={String(dataLevel)}
                onChange={(e) => {
                  const val = e.target.value;
                  setDataLevel(val === 'All' ? 'All' : (Number(val) as DataLevel));
                  setPage(1);
                }}
                aria-label="Filter by Research Depth"
                className="flex-1 px-2.5 py-2.5 text-sm bg-white border border-[#E2DFD6] rounded-lg text-[#222A27] focus:outline-none focus:border-[#183B35]"
              >
                <option value="All">All Depth</option>
                <option value="3">Deep (L3)</option>
                <option value="2">Partial (L2)</option>
                <option value="1">Catalogued</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                aria-label="Sort destinations"
                className="flex-1 px-2.5 py-2.5 text-sm bg-white border border-[#E2DFD6] rounded-lg text-[#222A27] focus:outline-none focus:border-[#183B35]"
              >
                <option value="relevance">Relevance</option>
                <option value="name">A–Z</option>
                <option value="completeness">Depth</option>
                <option value="budget_low">Lowest Cost</option>
              </select>
            </div>
          </div>

          {/* Selected State / UT Context Banner */}
          {selectedEntityInfo && (
            <div className="mb-6 p-5 bg-white border border-[#183B35]/20 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#A84F2D]">{selectedEntityInfo.label}</p>
                <h3 className="font-serif text-2xl text-[#183B35]">{selectedEntityInfo.name}</h3>
                <p className="text-sm text-[#5A635E] mt-1 max-w-2xl">{selectedEntityInfo.overview}</p>
              </div>
              <button
                type="button"
                onClick={() => setStateOrUtId('All')}
                className="text-xs font-medium text-[#183B35] underline underline-offset-4 shrink-0 cursor-pointer"
              >
                Show all states
              </button>
            </div>
          )}

          {hasActiveFilters && (
            <div className="mb-5 flex items-center justify-between text-xs text-[#5A635E]">
              <span className="inline-flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Filtered view active
              </span>
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-[#183B35] font-medium hover:underline cursor-pointer"
              >
                Reset all filters
              </button>
            </div>
          )}

          {/* Destination Catalogue Grid */}
          {searchResult.items.length === 0 ? (
            <div className="py-16 text-center bg-white border border-[#E2DFD6] rounded-xl">
              <p className="font-serif text-2xl text-[#183B35] mb-1">
                No destinations match your filters
              </p>
              <p className="text-sm text-[#5A635E] mb-5">
                Try clearing a filter or searching by state name (for example, Assam, Ladakh, or Kerala).
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="px-5 py-2.5 text-xs font-medium bg-[#183B35] text-[#F7F6F2] rounded-lg cursor-pointer"
              >
                Reset Explorer
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {searchResult.items.map((dest) => (
                <article
                  key={dest.id}
                  className="bg-white border border-[#E2DFD6] rounded-xl overflow-hidden hover:border-[#183B35]/35 transition-colors duration-150 ease-settle flex flex-col group"
                >
                  <button
                    type="button"
                    onClick={() => onOpenDestination(dest.id)}
                    className="w-full text-left cursor-pointer"
                  >
                    <DestinationPhoto
                      destination={dest}
                      className="aspect-[16/9] w-full"
                      imgClassName="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-settle"
                    />
                  </button>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div>
                        <MetaLine
                          items={[
                            dest.state,
                            dest.isUnionTerritory ? 'Union Territory' : dest.region,
                            dest.category,
                          ]}
                          className="text-[11px] text-[#858C86] mb-1"
                        />
                        <button
                          type="button"
                          onClick={() => onOpenDestination(dest.id)}
                          className="font-serif text-2xl text-[#183B35] hover:underline text-left cursor-pointer leading-snug"
                        >
                          {dest.name}
                        </button>
                      </div>

                      <p className="text-xs text-[#5A635E] leading-relaxed line-clamp-2">
                        {dest.shortDescription}
                      </p>

                      <CompletenessMeter destination={dest} compact />
                    </div>

                    <div className="pt-3 border-t border-[#E2DFD6] flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono tabular-nums text-[#5A635E]">
                        ~₹{dest.estimatedDailySpendRangeINR[0].toLocaleString('en-IN')}/day+
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenMap(dest.id)}
                          className="p-1.5 text-[#5A635E] hover:text-[#183B35] rounded-md cursor-pointer"
                          title={`View ${dest.name} on map`}
                          aria-label={`View ${dest.name} on map`}
                        >
                          <MapPin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenDestination(dest.id)}
                          className="px-2.5 py-1.5 text-xs font-medium text-[#183B35] hover:bg-[#EEF3EF] rounded-md transition-colors cursor-pointer"
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartPlanner('destination', dest.id)}
                          className="px-3 py-1.5 text-xs font-medium bg-[#183B35] text-[#F7F6F2] rounded-md hover:bg-[#112B26] transition-colors cursor-pointer"
                        >
                          Plan
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Pagination */}
          {searchResult.totalPages > 1 && (
            <div className="mt-8 pt-5 border-t border-[#E2DFD6] flex items-center justify-between">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-4 py-2 text-xs font-medium bg-white border border-[#E2DFD6] rounded-lg text-[#183B35] disabled:opacity-40 hover:border-[#183B35]/40 cursor-pointer disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span className="font-mono text-xs tabular-nums text-[#5A635E]">
                Page {searchResult.page} of {searchResult.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= searchResult.totalPages}
                onClick={() => setPage((p) => Math.min(searchResult.totalPages, p + 1))}
                className="px-4 py-2 text-xs font-medium bg-white border border-[#E2DFD6] rounded-lg text-[#183B35] disabled:opacity-40 hover:border-[#183B35]/40 cursor-pointer disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 9. FINAL EDITORIAL TRIP-PLANNING CTA BAND                             */}
      {/* ===================================================================== */}
      <section className="relative bg-[#183B35] text-[#F7F6F2] overflow-hidden">
        <VerifiedPlaceImage
          src={EDITORIAL_PHOTOS.ladakhValley}
          alt="Pangong Tso turquoise alpine lake and Himalayan ridges in Ladakh, India"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#112B26]/95 via-[#183B35]/80 to-[#183B35]/50" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-xl space-y-3">
            <p className="text-xs font-medium text-[#D8E4DC]">Your Journey, Intelligently Planned</p>
            <h2 className="font-serif text-3xl sm:text-4xl text-white leading-tight">
              Ready to plan your next Indian journey with clarity?
            </h2>
            <p className="text-sm sm:text-base text-[#F7F6F2]/85 leading-relaxed">
              Build a realistic day-by-day itinerary with locked budget transparency or discover which of India&apos;s {allDestinations.length} destinations fit your exact budget.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onStartPlanner('destination', 'mp-bhopal')}
              className="px-6 py-3.5 bg-[#D77B55] text-white text-sm font-medium rounded-lg hover:bg-[#C06844] transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              <span>Start planning my trip</span>
            </button>
            <button
              type="button"
              onClick={() => onStartPlanner('budget')}
              className="px-5 py-3.5 bg-white/10 text-white border border-white/25 text-sm font-medium rounded-lg hover:bg-white/20 transition-colors cursor-pointer"
            >
              Discover by budget
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

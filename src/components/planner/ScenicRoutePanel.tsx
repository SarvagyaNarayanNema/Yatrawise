import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Compass,
  ExternalLink,
  Lock,
  MapPin,
  Plus,
  Route,
} from 'lucide-react';
import {
  ExtendedTransportMode,
  RouteAlternativeOption,
  RouteStylePreference,
} from '../../types/travel';
import {
  ALL_ROUTE_STYLES,
  ROUTE_STYLE_META,
  calculateRouteDetourImpact,
} from '../../services/routeAlternativeService';
import { TRANSPORT_MODE_LABELS } from '../../services/transportComparisonService';

interface ScenicRoutePanelProps {
  originCity: string;
  destinationName: string;
  transportMode: ExtendedTransportMode;
  travellers: number;
  routePreference: RouteStylePreference;
  onChangePreference: (pref: RouteStylePreference) => void;
  routes: RouteAlternativeOption[];
  selectedRouteId: string;
  selectedStopIds: string[];
  onRequestSelectRoute: (route: RouteAlternativeOption, stopIds: string[]) => void;
  onRequestToggleStop: (route: RouteAlternativeOption, stopId: string) => void;
  onOpenInteractiveMap: () => void;
  checkRouteExceedsBudget: (
    route: RouteAlternativeOption,
    stopIds: string[]
  ) => { exceeds: boolean; overrunINR: number };
}

export default function ScenicRoutePanel({
  originCity,
  destinationName,
  transportMode,
  travellers,
  routePreference,
  onChangePreference,
  routes,
  selectedRouteId,
  selectedStopIds,
  onRequestSelectRoute,
  onRequestToggleStop,
  onOpenInteractiveMap,
  checkRouteExceedsBudget,
}: ScenicRoutePanelProps) {
  return (
    <section className="bg-white border border-[#E2DFD6] rounded-xl p-5 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E2DFD6]">
        <div>
          <p className="text-xs font-medium text-[#858C86]">
            Module C · Journey Your Way · Optional Scenic &amp; Adventure Routes
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl text-[#183B35] mt-0.5">
            {originCity} → {destinationName} corridors
          </h2>
          <p className="text-xs text-[#5A635E] mt-1">
            Enhances your chosen <strong>{TRANSPORT_MODE_LABELS[transportMode]}</strong> journey with verified en-route heritage or nature stops. Never overrides your selected transport mode or invents roads.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenInteractiveMap}
          className="px-3.5 py-2 border border-[#E2DFD6] bg-[#F7F6F2] text-[#183B35] text-xs font-medium rounded-lg hover:border-[#183B35]/40 inline-flex items-center gap-1.5 self-start md:self-auto cursor-pointer"
        >
          <MapPin className="w-3.5 h-3.5" />
          Open Interactive Map
        </button>
      </div>

      {/* 7 Route Style Preferences */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-[#5A635E]">Journey style preference</p>
        <div className="flex flex-wrap gap-1.5">
          {ALL_ROUTE_STYLES.map((style) => {
            const active = routePreference === style;
            return (
              <button
                key={style}
                type="button"
                onClick={() => onChangePreference(style)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#183B35] text-white border-[#183B35]'
                    : 'bg-[#F7F6F2] text-[#222A27] border-[#E2DFD6] hover:border-[#183B35]/35'
                }`}
              >
                {ROUTE_STYLE_META[style].label}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-[#858C86]">{ROUTE_STYLE_META[routePreference].shortNote}</p>
      </div>

      {/* Route Alternatives Cards */}
      <div className="space-y-4">
        {routes.map((route) => {
          const isSelected = route.id === selectedRouteId;
          const activeStopsForRoute = isSelected
            ? selectedStopIds
            : route.stops.map((s) => s.id);
          const impact = calculateRouteDetourImpact({
            route,
            selectedStopIds: activeStopsForRoute,
            travellers,
          });
          const budgetCheck = checkRouteExceedsBudget(route, activeStopsForRoute);

          return (
            <div
              key={route.id}
              className={`rounded-xl border p-5 space-y-4 transition-colors ${
                isSelected
                  ? 'border-[#183B35] bg-[#EEF3EF]/40'
                  : 'border-[#E2DFD6] bg-white hover:border-[#183B35]/35'
              }`}
            >
              {/* Route Title & Metrics */}
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#858C86]">
                    <span className="inline-flex items-center gap-1 text-[#183B35]">
                      <Route className="w-3.5 h-3.5" />
                      {route.isDirect ? 'Direct Corridor' : ROUTE_STYLE_META[route.style].label}
                    </span>
                    <span>·</span>
                    <span>{route.sourceNote}</span>
                  </div>
                  <h3 className="font-serif text-xl sm:text-2xl text-[#183B35]">{route.title}</h3>
                  <p className="text-xs text-[#222A27] leading-relaxed">{route.corridorSummary}</p>
                  <p className="text-[11px] font-mono text-[#5A635E]">{route.highwayOrPathNote}</p>
                </div>

                <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-2.5 shrink-0">
                  <div className="grid grid-cols-3 gap-3 bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg px-3.5 py-2 text-center font-mono tabular-nums">
                    <div>
                      <p className="text-[10px] font-sans text-[#858C86]">Extra km</p>
                      <p className="text-xs font-semibold text-[#183B35]">
                        +{impact.extraDistanceKm} km
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-[#858C86]">Extra time</p>
                      <p className="text-xs font-semibold text-[#183B35]">
                        +{impact.extraTimeHours}h
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-[#858C86]">Extra cost</p>
                      <p className="text-xs font-semibold text-[#183B35]">
                        +₹{impact.extraGroupCostINR.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={route.mapsDirectionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 text-xs font-medium text-[#183B35] border border-[#E2DFD6] bg-white rounded-lg hover:bg-[#F7F6F2] inline-flex items-center gap-1"
                    >
                      Google Maps Route
                      <ExternalLink className="w-3 h-3" />
                    </a>

                    <button
                      type="button"
                      onClick={() => onRequestSelectRoute(route, activeStopsForRoute)}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${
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
                          Selected Route
                        </>
                      ) : budgetCheck.exceeds ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          Over Budget (+₹{budgetCheck.overrunINR.toLocaleString('en-IN')})
                        </>
                      ) : (
                        <>
                          <Compass className="w-3.5 h-3.5" />
                          Use This Route
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Visual Corridor Flow Strip + Addable/Removable Stops */}
              {route.stops.length > 0 && (
                <div className="pt-4 border-t border-[#E2DFD6] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-[#183B35]">
                      Verified en-route &amp; detour stops ({route.stops.length}) — toggle to recalculate cost &amp; time live
                    </p>
                  </div>

                  {/* Corridor schematic strip */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 text-[11px] font-mono text-[#5A635E]">
                    <span className="px-2.5 py-1 bg-[#183B35] text-white rounded-md shrink-0">
                      {originCity}
                    </span>
                    {route.stops.map((st) => {
                      const enabled = isSelected && selectedStopIds.includes(st.id);
                      return (
                        <div key={st.id} className="flex items-center gap-2 shrink-0">
                          <span className="text-[#858C86]">→</span>
                          <span
                            className={`px-2.5 py-1 rounded-md border ${
                              enabled
                                ? 'bg-[#EEF3EF] border-[#183B35] text-[#183B35] font-semibold'
                                : 'bg-[#F7F6F2] border-[#E2DFD6] text-[#858C86]'
                            }`}
                          >
                            {st.name}
                          </span>
                        </div>
                      );
                    })}
                    <span className="text-[#858C86]">→</span>
                    <span className="px-2.5 py-1 bg-[#D77B55] text-white rounded-md shrink-0">
                      {destinationName}
                    </span>
                  </div>

                  {/* Individual Stop Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {route.stops.map((stop) => {
                      const isIncluded = isSelected && selectedStopIds.includes(stop.id);
                      const stopGroupCost = stop.estimatedEntryAndStopCostPerPersonINR * travellers;

                      return (
                        <div
                          key={stop.id}
                          className={`p-3.5 rounded-lg border flex flex-col justify-between gap-3 ${
                            isIncluded
                              ? 'bg-white border-[#183B35]/45'
                              : 'bg-[#F7F6F2] border-[#E2DFD6]'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-medium text-[#183B35]">
                                {stop.stopType === 'on_route' ? 'On-Route Stop' : 'Short Detour'} ·{' '}
                                {stop.category}
                              </span>
                              <span className="font-mono tabular-nums text-[#5A635E]">
                                +{stop.extraDistanceKm} km · +{stop.extraTimeMinutes}m
                              </span>
                            </div>
                            <h4 className="font-semibold text-sm text-[#183B35]">{stop.name}</h4>
                            <p className="text-xs text-[#222A27]/85 leading-relaxed">
                              {stop.highlight}
                            </p>
                            <p className="text-[11px] text-[#5A635E]">
                              Access: {stop.accessibilityNote} · Source: {stop.verifiedSource}
                            </p>
                            {stop.permitOrSafetyNote && (
                              <p className="text-[11px] text-[#8C531E]">{stop.permitOrSafetyNote}</p>
                            )}
                          </div>

                          <div className="pt-2.5 border-t border-[#E2DFD6] flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono tabular-nums text-[#183B35]">
                              {stopGroupCost === 0
                                ? 'Free entry'
                                : `~₹${stopGroupCost.toLocaleString('en-IN')} (${travellers} pax)`}
                            </span>

                            <button
                              type="button"
                              onClick={() => onRequestToggleStop(route, stop.id)}
                              className={`px-3 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                isIncluded
                                  ? 'bg-[#183B35] text-white hover:bg-[#112B26]'
                                  : 'bg-white border border-[#E2DFD6] text-[#183B35] hover:border-[#183B35]/40'
                              }`}
                            >
                              {isIncluded ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  Added (Remove)
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" />
                                  Add Stop
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Safety / Permit Notes */}
              <div className="pt-3 border-t border-[#E2DFD6] flex flex-col gap-1.5 text-[11px] text-[#5A635E]">
                <p>
                  <strong>Suitability:</strong> {route.suitabilityNote}
                </p>
                {route.permitAndSafetyNotes.map((note, idx) => (
                  <p key={idx} className="flex items-start gap-1.5 text-[#8C531E]">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{note}</span>
                  </p>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

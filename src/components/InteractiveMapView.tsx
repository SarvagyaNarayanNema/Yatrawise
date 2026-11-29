import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  InfoWindow,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Compass,
  ExternalLink,
  MapPin,
  Navigation,
  Route as RouteIcon,
  ShieldAlert,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getAllDestinations, getDestinationById } from '../services/catalogueService';
import { generateIntelligentItinerary } from '../services/itineraryEngine';
import { Coordinates, Destination, GeneratedItinerary } from '../types/travel';
import { MetaLine } from './ui/EditorialPrimitives';

interface InteractiveMapViewProps {
  catalogueVersion: number;
  selectedDestinationId: string;
  activeItinerary: GeneratedItinerary | null;
  quotaExceeded: boolean;
  onSelectDestination: (destinationId: string) => void;
  onOpenDestination: (destinationId: string) => void;
  onPlanDestination: (destinationId: string) => void;
  onOpenEmergency: (destinationId: string) => void;
}

interface MapPinItem {
  id: string;
  title: string;
  subtitle: string;
  coordinates: Coordinates;
  kind: 'attraction' | 'meal' | 'hub';
  notes: string;
}

interface MapPolylineLike {
  setMap: (map: unknown | null) => void;
}

function DayRouteOverlay({
  stops,
  onRouteSummary,
}: {
  stops: MapPinItem[];
  onRouteSummary: (summary: string) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<MapPolylineLike[]>([]);

  useEffect(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    if (!map || !routesLib || stops.length < 2) {
      onRouteSummary('');
      return;
    }

    let cancelled = false;
    const RouteClass = (
      routesLib as unknown as {
        Route?: {
          computeRoutes: (req: unknown) => Promise<{
            routes?: Array<{
              distanceMeters?: number;
              durationMillis?: number;
              createPolylines?: (opts?: unknown) => MapPolylineLike[];
            }>;
          }>;
        };
      }
    ).Route;

    if (!RouteClass || typeof RouteClass.computeRoutes !== 'function') {
      onRouteSummary('');
      return;
    }

    const origin = stops[0].coordinates;
    const destination = stops[stops.length - 1].coordinates;
    const intermediates = stops.slice(1, -1).map((s) => ({ location: s.coordinates }));

    RouteClass.computeRoutes({
      origin,
      destination,
      intermediates: intermediates.length > 0 ? intermediates : undefined,
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis'],
    })
      .then((res) => {
        if (cancelled) return;
        const route = res.routes?.[0];
        if (!route) {
          onRouteSummary('');
          return;
        }
        if (typeof route.createPolylines === 'function') {
          const lines = route.createPolylines({
            polylineOptions: {
              strokeColor: '#183B35',
              strokeOpacity: 0.88,
              strokeWeight: 4,
            },
          });
          lines.forEach((line) => line.setMap(map));
          polylinesRef.current = lines;
        }
        const km = route.distanceMeters ? (route.distanceMeters / 1000).toFixed(1) : null;
        const mins = route.durationMillis ? Math.round(route.durationMillis / 60000) : null;
        if (km && mins) {
          onRouteSummary(`${km} km · ~${mins} min driving across ${stops.length} stops`);
        }
      })
      .catch(() => {
        if (!cancelled) onRouteSummary('');
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [map, routesLib, stops, onRouteSummary]);

  return null;
}

function isUsableMapsKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length > 10 && trimmed !== 'MY_GOOGLE_MAPS_API_KEY';
}

function MapsLoadingMonitor({ onAuthOrLoadFailure }: { onAuthOrLoadFailure: () => void }) {
  const status = useApiLoadingStatus();

  useEffect(() => {
    if (status === APILoadingStatus.AUTH_FAILURE || status === APILoadingStatus.FAILED) {
      onAuthOrLoadFailure();
    }
  }, [status, onAuthOrLoadFailure]);

  return null;
}

export default function InteractiveMapView({
  catalogueVersion,
  selectedDestinationId,
  activeItinerary,
  quotaExceeded,
  onSelectDestination,
  onOpenDestination,
  onPlanDestination,
  onOpenEmergency,
}: InteractiveMapViewProps) {
  const buildMapsKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const initialMapsKey = isUsableMapsKey(buildMapsKey) ? buildMapsKey.trim() : null;
  const [resolvedMapsKey, setResolvedMapsKey] = useState<string | null>(initialMapsKey);
  const [loadingRuntimeKey, setLoadingRuntimeKey] = useState<boolean>(initialMapsKey === null);
  const [sdkLoadFailed, setSdkLoadFailed] = useState<boolean>(false);
  const [selectedDayNum, setSelectedDayNum] = useState<number>(1);
  const [pinFilter, setPinFilter] = useState<'all' | 'attraction' | 'meal'>('all');
  const [selectedPin, setSelectedPin] = useState<MapPinItem | null>(null);
  const [routeSummary, setRouteSummary] = useState('');

  useEffect(() => {
    if (initialMapsKey !== null) {
      setResolvedMapsKey(initialMapsKey);
      setLoadingRuntimeKey(false);
      return;
    }

    let cancelled = false;
    fetch('/api/client-config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { googleMapsApiKey?: unknown } | null) => {
        if (cancelled) return;
        if (data && isUsableMapsKey(data.googleMapsApiKey)) {
          setResolvedMapsKey(data.googleMapsApiKey.trim());
        }
      })
      .catch(() => {
        // Safe fallback to coordinate sidebar state if config endpoint is unreachable
      })
      .finally(() => {
        if (!cancelled) setLoadingRuntimeKey(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialMapsKey]);

  const allDestinations = useMemo(() => {
    void catalogueVersion;
    return getAllDestinations();
  }, [catalogueVersion]);

  const destination: Destination = useMemo(() => {
    void catalogueVersion;
    return getDestinationById(selectedDestinationId) ?? allDestinations[0];
  }, [catalogueVersion, selectedDestinationId, allDestinations]);

  const itinerary = useMemo(() => {
    if (activeItinerary && activeItinerary.destinationId === destination.id) {
      return activeItinerary;
    }
    return generateIntelligentItinerary({
      destination,
      days: 3,
      travellers: 2,
      interests: ['Heritage', 'Nature'],
      travelStyle: 'balanced',
    });
  }, [activeItinerary, destination]);

  const safeDayNum = Math.min(selectedDayNum, itinerary.days.length);
  const currentDay = itinerary.days.find((d) => d.dayNumber === safeDayNum) ?? itinerary.days[0];

  const allPins: MapPinItem[] = useMemo(() => {
    if (!currentDay || itinerary.isProvisionalOutline) {
      return [
        {
          id: destination.id,
          title: destination.name,
          subtitle: `${destination.state} · ${destination.category}`,
          coordinates: destination.coordinates,
          kind: 'hub',
          notes: destination.shortDescription,
        },
      ];
    }
    return currentDay.stops.map((s) => ({
      id: s.id,
      title: s.title,
      subtitle: `${s.startTime}–${s.endTime} · ${s.category}`,
      coordinates: s.coordinates,
      kind: s.type === 'meal' ? 'meal' : 'attraction',
      notes: s.notes,
    }));
  }, [currentDay, itinerary.isProvisionalOutline, destination]);

  const visiblePins = useMemo(() => {
    if (pinFilter === 'all') return allPins;
    return allPins.filter((p) => p.kind === pinFilter || p.kind === 'hub');
  }, [allPins, pinFilter]);

  const hasValidMapsKey = Boolean(resolvedMapsKey && !quotaExceeded && !sdkLoadFailed);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20">
      {/* Compact Navigation Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[#E2DFD6] mb-6">
        <div>
          <p className="text-xs font-medium text-[#858C86] mb-1">
            Spatial Navigation · All {allDestinations.length} Indian Destinations
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#183B35]">
            Map &amp; day-wise routes
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={destination.id}
            onChange={(e) => {
              onSelectDestination(e.target.value);
              setSelectedDayNum(1);
              setPinFilter('all');
              setSelectedPin(null);
            }}
            aria-label="Choose destination on map"
            className="px-3.5 py-2.5 text-sm bg-white border border-[#E2DFD6] rounded-lg text-[#222A27] focus:border-[#183B35]"
          >
            {allDestinations.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}, {d.state}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onPlanDestination(destination.id)}
            className="px-4 py-2.5 bg-[#183B35] text-white text-xs font-medium rounded-lg hover:bg-[#112B26] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5" />
            Plan trip
          </button>
          <button
            type="button"
            onClick={() => onOpenEmergency(destination.id)}
            className="px-3.5 py-2.5 border border-[#D77B55]/35 text-[#A84F2D] bg-white text-xs font-medium rounded-lg hover:bg-[#FDF6F3] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Nearby 112
          </button>
        </div>
      </div>

      {/* Balanced Spatial Map Layout: Map-Dominant Canvas + Crisp Itinerary Stop Rail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Rail: Day Selector, Category Filter & Stop List */}
        <aside className="lg:col-span-4 flex flex-col bg-white border border-[#E2DFD6] rounded-xl overflow-hidden">
          <div className="p-5 border-b border-[#E2DFD6] space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <MetaLine
                  items={[destination.state, destination.category]}
                  className="text-xs text-[#858C86]"
                />
                <h2 className="font-serif text-2xl text-[#183B35] mt-0.5">{destination.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => onOpenDestination(destination.id)}
                className="text-xs font-medium text-[#183B35] hover:underline underline-offset-4 cursor-pointer shrink-0"
              >
                Read guide
              </button>
            </div>

            {!itinerary.isProvisionalOutline && itinerary.days.length > 1 && (
              <div className="flex items-center gap-1 p-1 bg-[#F7F6F2] rounded-lg overflow-x-auto no-scrollbar">
                {itinerary.days.map((d) => (
                  <button
                    key={d.dayNumber}
                    type="button"
                    onClick={() => {
                      setSelectedDayNum(d.dayNumber);
                      setSelectedPin(null);
                    }}
                    className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                      safeDayNum === d.dayNumber
                        ? 'bg-[#183B35] text-white'
                        : 'text-[#5A635E] hover:text-[#183B35]'
                    }`}
                  >
                    Day {d.dayNumber}
                  </button>
                ))}
              </div>
            )}

            {!itinerary.isProvisionalOutline && (
              <div className="flex items-center gap-1.5 text-xs">
                {(
                  [
                    { id: 'all', label: 'All stops' },
                    { id: 'attraction', label: 'Attractions' },
                    { id: 'meal', label: 'Dining' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPinFilter(f.id)}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      pinFilter === f.id
                        ? 'bg-[#EEF3EF] text-[#183B35] font-medium'
                        : 'text-[#5A635E] hover:text-[#183B35]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            {routeSummary && (
              <div className="p-3 bg-[#EEF3EF] rounded-lg text-xs text-[#183B35] flex items-center gap-2">
                <RouteIcon className="w-3.5 h-3.5 shrink-0" />
                <span className="font-mono text-[11px] tabular-nums">{routeSummary}</span>
              </div>
            )}
          </div>

          {/* Scrollable Stop List */}
          <div className="p-4 flex-1 overflow-y-auto max-h-[440px] divide-y divide-[#E2DFD6]">
            {visiblePins.map((pin, idx) => {
              const active = selectedPin?.id === pin.id;
              return (
                <button
                  key={pin.id}
                  type="button"
                  onClick={() => setSelectedPin(pin)}
                  className={`w-full text-left py-3.5 px-3 rounded-lg transition-colors cursor-pointer ${
                    active ? 'bg-[#EEF3EF]' : 'hover:bg-[#F7F6F2]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`w-6 h-6 rounded-md font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 text-white ${
                        pin.kind === 'meal' ? 'bg-[#D77B55]' : 'bg-[#183B35]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#183B35]">{pin.title}</p>
                      <p className="text-xs text-[#5A635E] mt-0.5">{pin.subtitle}</p>
                      <p className="font-mono text-[11px] text-[#858C86] mt-1 tabular-nums">
                        {pin.coordinates.lat.toFixed(4)}°N, {pin.coordinates.lng.toFixed(4)}°E
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="p-4 border-t border-[#E2DFD6] bg-[#F7F6F2]/60">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${destination.coordinates.lat},${destination.coordinates.lng}`}
              target="_blank"
              rel="noreferrer"
              className="w-full py-2.5 text-xs font-medium text-[#183B35] bg-white border border-[#E2DFD6] rounded-lg hover:border-[#183B35]/35 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Navigation className="w-3.5 h-3.5" />
              Open in Google Maps
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </aside>

        {/* Right Primary Map Canvas */}
        <div className="lg:col-span-8">
          <div className="bg-white border border-[#E2DFD6] rounded-xl overflow-hidden h-[540px] lg:h-[640px] relative">
            {loadingRuntimeKey ? (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-[#F7F6F2]">
                <MapPin className="w-7 h-7 text-[#183B35]/70 mb-3 animate-pulse" />
                <p className="text-sm text-[#5A635E]">Loading interactive map for {destination.name}…</p>
              </div>
            ) : hasValidMapsKey && resolvedMapsKey ? (
              <APIProvider apiKey={resolvedMapsKey} language="en" region="IN">
                <MapsLoadingMonitor onAuthOrLoadFailure={() => setSdkLoadFailed(true)} />
                <GoogleMap
                  key={`${destination.id}-${safeDayNum}`}
                  defaultCenter={destination.coordinates}
                  defaultZoom={itinerary.isProvisionalOutline ? 11 : 12}
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  gestureHandling="greedy"
                  disableDefaultUI={false}
                  className="w-full h-full"
                >
                  {visiblePins.map((pin, idx) => (
                    <AdvancedMarker
                      key={pin.id}
                      position={pin.coordinates}
                      title={pin.title}
                      onClick={() => setSelectedPin(pin)}
                    >
                      <div
                        className={`w-7 h-7 rounded-lg font-mono text-xs font-semibold shadow-md border-2 border-white flex items-center justify-center ${
                          pin.kind === 'meal'
                            ? 'bg-[#D77B55] text-white'
                            : 'bg-[#183B35] text-white'
                        }`}
                      >
                        {idx + 1}
                      </div>
                    </AdvancedMarker>
                  ))}

                  {selectedPin && (
                    <InfoWindow
                      position={selectedPin.coordinates}
                      onCloseClick={() => setSelectedPin(null)}
                    >
                      <div className="max-w-[240px] p-1 text-[#222A27]">
                        <p className="font-serif text-base text-[#183B35] font-semibold">
                          {selectedPin.title}
                        </p>
                        <p className="text-[11px] text-[#5A635E] mb-1.5">{selectedPin.subtitle}</p>
                        <p className="text-xs leading-relaxed text-[#222A27]/85">
                          {selectedPin.notes}
                        </p>
                      </div>
                    </InfoWindow>
                  )}

                  {!itinerary.isProvisionalOutline && (
                    <DayRouteOverlay stops={allPins} onRouteSummary={setRouteSummary} />
                  )}
                </GoogleMap>
              </APIProvider>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-[#F7F6F2]">
                <MapPin className="w-8 h-8 text-[#183B35] mb-3" />
                <h3 className="font-serif text-2xl text-[#183B35] mb-2">
                  Interactive map temporarily paused
                </h3>
                <p className="text-sm text-[#5A635E] max-w-md mb-5 leading-relaxed">
                  {quotaExceeded || sdkLoadFailed
                    ? 'Google Maps demo key quota or domain authorization limit was reached for this session. Verified coordinates and direct Google Maps links remain available in the stop list.'
                    : 'Google Maps API key is not configured in this preview environment. All verified coordinates remain accessible in the sidebar.'}
                </p>
                <a
                  href={`https://www.google.com/maps/@${destination.coordinates.lat},${destination.coordinates.lng},12z`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-5 py-2.5 bg-[#183B35] text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5"
                >
                  Open {destination.name} in Google Maps
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

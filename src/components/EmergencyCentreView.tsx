import {
  Crosshair,
  ExternalLink,
  Hospital,
  MapPin,
  PhoneCall,
  Pill,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getAllDestinations, getDestinationById } from '../services/catalogueService';
import {
  INDIA_OFFICIAL_HELPLINES,
  buildExternalMapsSearchUrl,
  fetchNearbyEmergencyFacilities,
} from '../services/safetyService';
import {
  Coordinates,
  EmergencyFacility,
  INFORMATION_CLASSIFICATION_LABELS,
} from '../types/travel';
import { MetaLine } from './ui/EditorialPrimitives';

interface EmergencyCentreViewProps {
  catalogueVersion: number;
  initialDestinationId: string;
}

type FacilityTab = 'Hospital' | 'Police Station' | 'Pharmacy';

export default function EmergencyCentreView({
  catalogueVersion,
  initialDestinationId,
}: EmergencyCentreViewProps) {
  const allDestinations = useMemo(() => {
    void catalogueVersion;
    return getAllDestinations();
  }, [catalogueVersion]);

  const [selectedDestinationId, setSelectedDestinationId] = useState(
    initialDestinationId || 'mp-bhopal'
  );
  const [gpsCoords, setGpsCoords] = useState<Coordinates | null>(null);
  const [gpsStatus, setGpsStatus] = useState('');
  const [facilityTab, setFacilityTab] = useState<FacilityTab>('Hospital');

  const [loading, setLoading] = useState(false);
  const [facilities, setFacilities] = useState<EmergencyFacility[]>([]);

  const selectedDestination = useMemo(
    () => getDestinationById(selectedDestinationId) ?? allDestinations[0],
    [selectedDestinationId, allDestinations]
  );

  const activeCoords = gpsCoords ?? selectedDestination.coordinates;
  const activeLocationLabel = gpsCoords
    ? `Live Device GPS (${gpsCoords.lat.toFixed(4)}°N, ${gpsCoords.lng.toFixed(4)}°E)`
    : `${selectedDestination.name}, ${selectedDestination.state}`;

  const runNearbyLookup = useCallback(
    async (coords: Coordinates, type: FacilityTab) => {
      setLoading(true);
      try {
        const res = await fetchNearbyEmergencyFacilities({
          coordinates: coords,
          facilityType: type,
        });
        setFacilities(res.facilities);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void runNearbyLookup(activeCoords, facilityTab);
  }, [activeCoords.lat, activeCoords.lng, facilityTab, runNearbyLookup]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported by this browser. Select any Indian destination below.');
      return;
    }
    setGpsStatus('Requesting device coordinates…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsStatus('Using live device GPS coordinates.');
      },
      () => {
        setGpsStatus('Location permission declined. Showing selected destination coordinates instead.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20">
      {/* High-Clarity Pan-India Emergency 112 Header */}
      <section className="bg-[#94391D] text-white rounded-xl p-6 sm:p-8 mb-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-medium text-white/80">
              Always accessible without sign-in · Pan-India emergency dispatch
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl text-white leading-tight">
              Emergency assistance across India
            </h1>
            <p className="text-sm text-white/90 leading-relaxed">
              Dial <strong>112</strong> anywhere in India for immediate police, ambulance, or fire dispatch. Find nearby hospitals, police stations, and 24-hour pharmacies with direct directions below.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <a
              href="tel:112"
              className="px-7 py-4 bg-white text-[#94391D] font-semibold text-base rounded-lg hover:bg-[#F7F6F2] transition-colors inline-flex items-center justify-center gap-2.5 min-h-[52px]"
            >
              <PhoneCall className="w-5 h-5" />
              Call 112 Now
            </a>
            <a
              href="tel:108"
              className="px-5 py-4 border border-white/40 text-white font-medium text-sm rounded-lg hover:bg-white/10 transition-colors inline-flex items-center justify-center gap-2 min-h-[52px]"
            >
              <PhoneCall className="w-4 h-4" />
              Ambulance 108
            </a>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Official Helplines Directory */}
        <aside className="lg:col-span-4 space-y-6">
          <section className="bg-white border border-[#E2DFD6] rounded-xl p-6">
            <div className="flex items-baseline justify-between mb-4">
              <h2 className="font-serif text-2xl text-[#183B35]">Official helplines</h2>
              <span className="text-xs text-[#858C86]">Verified numbers</span>
            </div>

            <div className="divide-y divide-[#E2DFD6]">
              {INDIA_OFFICIAL_HELPLINES.map((hl) => (
                <div key={hl.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#183B35]">{hl.label}</p>
                    <p className="text-xs text-[#858C86]">{hl.scope}</p>
                    <p className="text-xs text-[#5A635E] mt-1 leading-relaxed">{hl.description}</p>
                  </div>
                  <a
                    href={`tel:${hl.number}`}
                    className="shrink-0 px-3.5 py-2 bg-[#183B35] text-white font-mono text-xs font-semibold rounded-lg hover:bg-[#112B26] tabular-nums min-h-[36px] inline-flex items-center"
                  >
                    {hl.number}
                  </a>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-[#EEF3EF] border border-[#183B35]/15 rounded-xl p-6 space-y-2">
            <p className="text-xs font-semibold text-[#183B35] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Destination advisory · {selectedDestination.name}
            </p>
            <p className="text-xs text-[#222A27]/85 leading-relaxed">
              {selectedDestination.emergencyNote}
            </p>
          </section>
        </aside>

        {/* Right: Live Nearby Hospitals, Police & Pharmacies */}
        <div className="lg:col-span-8">
          <section className="bg-white border border-[#E2DFD6] rounded-xl p-6 sm:p-7">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E2DFD6] mb-5">
              <div>
                <p className="text-xs text-[#858C86] mb-1">
                  Active area · {activeLocationLabel}
                </p>
                <h2 className="font-serif text-3xl text-[#183B35]">
                  Nearby hospitals, police &amp; pharmacies
                </h2>
              </div>
              <button
                type="button"
                onClick={handleUseMyLocation}
                className="px-4 py-2.5 border border-[#E2DFD6] bg-[#F7F6F2] text-[#183B35] text-xs font-medium rounded-lg hover:border-[#183B35]/40 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Use my GPS
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
              <div>
                <label className="block text-xs font-medium text-[#5A635E] mb-1.5">
                  Or choose any Indian destination ({allDestinations.length})
                </label>
                <select
                  value={selectedDestination.id}
                  onChange={(e) => {
                    setGpsCoords(null);
                    setGpsStatus('');
                    setSelectedDestinationId(e.target.value);
                  }}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F7F6F2] border border-[#E2DFD6] rounded-lg text-[#222A27] focus:border-[#183B35]"
                >
                  {allDestinations.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}, {d.state}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end gap-2">
                {(
                  [
                    { id: 'Hospital', icon: Hospital, label: 'Hospitals' },
                    { id: 'Police Station', icon: ShieldAlert, label: 'Police' },
                    { id: 'Pharmacy', icon: Pill, label: 'Pharmacies' },
                  ] as const
                ).map(({ id, icon: Icon, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFacilityTab(id)}
                    className={`flex-1 py-2.5 px-2.5 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      facilityTab === id
                        ? 'bg-[#183B35] text-white border-[#183B35]'
                        : 'bg-[#F7F6F2] text-[#222A27] border-[#E2DFD6] hover:border-[#183B35]/35'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {gpsStatus && <p className="text-xs text-[#5A635E] mb-4">{gpsStatus}</p>}

            {loading ? (
              <div className="space-y-3 py-4">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-20 bg-[#F7F6F2] rounded-lg animate-pulse"
                    aria-hidden="true"
                  />
                ))}
                <p className="text-xs text-center text-[#5A635E]">
                  Finding nearby facilities near {activeLocationLabel}…
                </p>
              </div>
            ) : facilities.length > 0 ? (
              <div className="divide-y divide-[#E2DFD6] border-t border-[#E2DFD6]">
                {facilities.map((fac) => (
                  <div
                    key={fac.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <h3 className="text-base font-semibold text-[#183B35]">{fac.name}</h3>
                      <p className="text-xs text-[#5A635E]">{fac.address}</p>
                      <MetaLine
                        items={[
                          typeof fac.distanceKm === 'number' ? `${fac.distanceKm} km away` : null,
                          fac.openNow === true ? 'Open now' : null,
                          INFORMATION_CLASSIFICATION_LABELS[fac.classification],
                        ]}
                        className="text-xs font-mono tabular-nums text-[#858C86]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {fac.phone && (
                        <a
                          href={`tel:${fac.phone.replace(/\s+/g, '')}`}
                          className="px-3.5 py-2 bg-[#183B35] text-white text-xs font-mono rounded-lg hover:bg-[#112B26] inline-flex items-center gap-1.5 min-h-[38px]"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          {fac.phone}
                        </a>
                      )}
                      {fac.googleMapsUri && (
                        <a
                          href={fac.googleMapsUri}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3.5 py-2 border border-[#E2DFD6] text-[#183B35] text-xs font-medium rounded-lg hover:bg-[#EEF3EF] inline-flex items-center gap-1.5 min-h-[38px]"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          Directions
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 border border-dashed border-[#E2DFD6] rounded-xl text-center space-y-3">
                <p className="text-base font-serif text-[#183B35]">
                  Direct Google Maps emergency search
                </p>
                <p className="text-xs text-[#5A635E] max-w-md mx-auto">
                  Open verified nearby {facilityTab.toLowerCase()} locations directly in Google Maps around {activeLocationLabel}.
                </p>
                <a
                  href={buildExternalMapsSearchUrl(facilityTab, activeCoords)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#183B35] text-white text-xs font-medium rounded-lg hover:bg-[#112B26]"
                >
                  Search {facilityTab} near {selectedDestination.name} on Google Maps
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

import type { User } from 'firebase/auth';
import { AlertTriangle, X } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode, useEffect, useMemo, useState } from 'react';
import DestinationDetailView from './components/DestinationDetailView';
import EmergencyCentreView from './components/EmergencyCentreView';
import HomeAndExplorerView from './components/HomeAndExplorerView';
import InteractiveMapView from './components/InteractiveMapView';
import MyTripsAndAdminView from './components/MyTripsAndAdminView';
import Navbar, { type AppView, YatraWiseAppIcon, YatraWiseWordmark } from './components/Navbar';
import TripPlannerView from './components/TripPlannerView';
import { AuthProfileModal } from './components/ui/EditorialPrimitives';
import { getAllDestinations, getDestinationById } from './services/catalogueService';
import {
  deleteTripRecord,
  fetchUserTrips,
  loadLocalTrips,
  saveTripRecord,
  signInWithGoogle,
  signOutUser,
  subscribeToAuth,
} from './services/firebaseService';
import { GeneratedItinerary, SavedTripRecord } from './types/travel';

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Yatra Wise ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center p-6">
          <div className="max-w-md bg-white border border-[#E2DFD6] rounded-xl p-8 text-center space-y-4">
            <YatraWiseAppIcon className="w-12 h-12 rounded-xl mx-auto" />
            <h1 className="font-serif text-2xl text-[#183B35]">Yatra Wise Recovery</h1>
            <p className="text-sm text-[#5A635E] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#183B35] text-white text-sm font-medium rounded-lg hover:bg-[#112B26] cursor-pointer"
            >
              Reload Yatra Wise
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('explore');
  const [selectedDestinationId, setSelectedDestinationId] = useState<string>('mp-bhopal');
  const [plannerInitialMode, setPlannerInitialMode] = useState<'destination' | 'budget'>('destination');
  const [plannerInitialBudget, setPlannerInitialBudget] = useState<number | undefined>(undefined);
  const [editingTrip, setEditingTrip] = useState<SavedTripRecord | null>(null);
  const [mapItinerary, setMapItinerary] = useState<GeneratedItinerary | null>(null);
  const [catalogueVersion, setCatalogueVersion] = useState(0);

  // Auth, Profile Modal & Saved Trips
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [savedTrips, setSavedTrips] = useState<SavedTripRecord[]>(() => loadLocalTrips());

  // Google Maps Two-Tier Demo Key Quota Banner State
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [quotaBannerDismissed, setQuotaBannerDismissed] = useState(false);

  useEffect(() => {
    const onQuota = () => {
      setMapsQuotaExceeded(true);
      setQuotaBannerDismissed(false);
    };
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    const unsub = subscribeToAuth((firebaseUser) => {
      setUser(firebaseUser);
      void fetchUserTrips(firebaseUser).then((trips) => setSavedTrips(trips));
    });
    return () => unsub();
  }, []);

  const selectedDestination = useMemo(() => {
    void catalogueVersion;
    return getDestinationById(selectedDestinationId) ?? getAllDestinations()[0];
  }, [selectedDestinationId, catalogueVersion]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.warn('Google sign-in dismissed or unavailable:', err);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
  };

  const navigateTop = (view: AppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenDestination = (destId: string) => {
    setSelectedDestinationId(destId);
    navigateTop('destination');
  };

  const handleStartPlanner = (
    mode: 'destination' | 'budget',
    destId?: string,
    budgetHintINR?: number
  ) => {
    setPlannerInitialMode(mode);
    setPlannerInitialBudget(budgetHintINR);
    setEditingTrip(null);
    if (destId) setSelectedDestinationId(destId);
    navigateTop('planner');
  };

  const handleOpenMap = (destId?: string) => {
    if (destId) setSelectedDestinationId(destId);
    navigateTop('map');
  };

  const handleOpenMapWithItinerary = (destId: string, itinerary: GeneratedItinerary) => {
    setSelectedDestinationId(destId);
    setMapItinerary(itinerary);
    navigateTop('map');
  };

  const handleOpenEmergency = (destId?: string) => {
    if (destId) setSelectedDestinationId(destId);
    navigateTop('emergency');
  };

  const handleSaveTrip = async (trip: SavedTripRecord) => {
    const saved = await saveTripRecord(trip, user);
    setSavedTrips((prev) => [saved, ...prev.filter((t) => t.tripId !== saved.tripId)]);
  };

  const handleDeleteTrip = async (tripId: string) => {
    await deleteTripRecord(tripId, user);
    setSavedTrips((prev) => prev.filter((t) => t.tripId !== tripId));
  };

  const handleEditTrip = (trip: SavedTripRecord) => {
    setEditingTrip(trip);
    setSelectedDestinationId(trip.destinationId);
    setPlannerInitialMode('destination');
    setPlannerInitialBudget(trip.budgetTotal);
    navigateTop('planner');
  };

  return (
    <AppErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#F7F6F2] text-[#222A27] font-sans antialiased">
        {/* Sticky Google Maps Demo Key Quota Banner */}
        {mapsQuotaExceeded && !quotaBannerDismissed && (
          <div className="sticky top-0 z-50 bg-[#FDF4F0] border-b border-[#D77B55]/35 px-4 py-2.5 text-xs text-[#7C2E14]">
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-[#A84F2D]" />
                <span>
                  <strong>Google Maps demo key quota reached.</strong> Interactive map tiles or live Places queries are paused for this session; all 108 Indian destinations, deterministic budgets, itineraries, and direct Google Maps links remain fully usable.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setQuotaBannerDismissed(true)}
                aria-label="Dismiss quota notice"
                className="p-1 text-[#7C2E14] hover:opacity-75 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <Navbar
          activeView={activeView}
          onNavigate={navigateTop}
          user={user}
          authLoading={authLoading}
          onOpenAuthModal={() => setAuthModalOpen(true)}
          savedTripsCount={savedTrips.length}
        />

        <main className="flex-1">
          <div
            key={`${activeView}-${activeView === 'destination' ? selectedDestinationId : 'root'}`}
            className="animate-view-enter"
          >
              {activeView === 'explore' && (
                <HomeAndExplorerView
                  catalogueVersion={catalogueVersion}
                  onOpenDestination={handleOpenDestination}
                  onStartPlanner={handleStartPlanner}
                  onOpenMap={handleOpenMap}
                  onOpenEmergency={() => handleOpenEmergency()}
                />
              )}

              {activeView === 'destination' && selectedDestination && (
                <DestinationDetailView
                  destination={selectedDestination}
                  onBack={() => navigateTop('explore')}
                  onPlanDestination={(id) => handleStartPlanner('destination', id)}
                  onViewOnMap={(id) => handleOpenMap(id)}
                  onOpenEmergency={(id) => handleOpenEmergency(id)}
                />
              )}

              {activeView === 'planner' && (
                <TripPlannerView
                  catalogueVersion={catalogueVersion}
                  initialMode={plannerInitialMode}
                  initialDestinationId={selectedDestinationId}
                  initialBudgetINR={plannerInitialBudget}
                  editingTrip={editingTrip}
                  onSaveTrip={handleSaveTrip}
                  onOpenDestination={handleOpenDestination}
                  onOpenMapWithItinerary={handleOpenMapWithItinerary}
                />
              )}

              {activeView === 'map' && (
                <InteractiveMapView
                  catalogueVersion={catalogueVersion}
                  selectedDestinationId={selectedDestinationId}
                  activeItinerary={mapItinerary}
                  quotaExceeded={mapsQuotaExceeded}
                  onSelectDestination={(id) => setSelectedDestinationId(id)}
                  onOpenDestination={handleOpenDestination}
                  onPlanDestination={(id) => handleStartPlanner('destination', id)}
                  onOpenEmergency={(id) => handleOpenEmergency(id)}
                />
              )}

              {activeView === 'emergency' && (
                <EmergencyCentreView
                  catalogueVersion={catalogueVersion}
                  initialDestinationId={selectedDestinationId}
                />
              )}

              {activeView === 'trips' && (
                <MyTripsAndAdminView
                  user={user}
                  savedTrips={savedTrips}
                  onOpenAuthModal={() => setAuthModalOpen(true)}
                  onEditTrip={handleEditTrip}
                  onDeleteTrip={handleDeleteTrip}
                  onUpdateTrip={handleSaveTrip}
                  onOpenDestination={handleOpenDestination}
                  onStartPlanner={() => handleStartPlanner('destination')}
                  onCatalogueChanged={() => setCatalogueVersion((v) => v + 1)}
                />
              )}
          </div>
        </main>

        {/* Quiet Editorial Footer */}
        <footer className="border-t border-[#E2DFD6] bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-[#E2DFD6]">
              <div className="md:col-span-6 space-y-4">
                <YatraWiseWordmark size="lg" />
                <p className="text-sm text-[#5A635E] max-w-md leading-relaxed">
                  Your journey, intelligently planned. Authentic destination discovery, transparent budget engineering, and route guidance across every Indian state and Union Territory.
                </p>
              </div>
              <div className="md:col-span-3 space-y-2.5 text-sm">
                <p className="text-xs font-medium text-[#858C86]">Platform</p>
                <div className="flex flex-col items-start gap-2 text-[#222A27]">
                  <button
                    type="button"
                    onClick={() => navigateTop('explore')}
                    className="hover:text-[#183B35] transition-colors cursor-pointer"
                  >
                    Explore India
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartPlanner('destination')}
                    className="hover:text-[#183B35] transition-colors cursor-pointer"
                  >
                    Trip Planner
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartPlanner('budget')}
                    className="hover:text-[#183B35] transition-colors cursor-pointer"
                  >
                    Budget-First Finder
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenMap()}
                    className="hover:text-[#183B35] transition-colors cursor-pointer"
                  >
                    Interactive Map &amp; Routes
                  </button>
                </div>
              </div>
              <div className="md:col-span-3 space-y-2.5 text-sm">
                <p className="text-xs font-medium text-[#858C86]">Traveller Support</p>
                <div className="flex flex-col items-start gap-2 text-[#222A27]">
                  <button
                    type="button"
                    onClick={() => handleOpenEmergency()}
                    className="text-[#A84F2D] font-medium hover:underline cursor-pointer"
                  >
                    Emergency 112 Centre
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTop('trips')}
                    className="hover:text-[#183B35] transition-colors cursor-pointer"
                  >
                    My Saved Trips
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="hover:text-[#183B35] transition-colors cursor-pointer"
                  >
                    {user ? 'Traveller Profile' : 'Sign In with Google'}
                  </button>
                </div>
              </div>
            </div>
            <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#858C86]">
              <p>© {new Date().getFullYear()} Yatra Wise · 28 Indian States &amp; 8 Union Territories</p>
              <p>Maps &amp; Places data © Google · Transparently distinguishing verified data from estimates</p>
            </div>
          </div>
        </footer>

        <AuthProfileModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          user={user}
          authLoading={authLoading}
          savedTripsCount={savedTrips.length}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
          onOpenTrips={() => navigateTop('trips')}
        />
      </div>
    </AppErrorBoundary>
  );
}

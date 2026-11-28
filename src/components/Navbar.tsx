import type { User } from 'firebase/auth';
import { Menu, Settings, ShieldAlert, User as UserIcon, X } from 'lucide-react';
import { useState } from 'react';

export type AppView =
  | 'explore'
  | 'destination'
  | 'planner'
  | 'map'
  | 'emergency'
  | 'trips';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  user: User | null;
  authLoading: boolean;
  onOpenAuthModal: () => void;
  savedTripsCount: number;
}

export const YATRA_WISE_PRIMARY_LOGO_SRC =
  '/assets/aistudio/yatra-wise-primary-transparent_62c97ba4.png';
export const YATRA_WISE_APP_ICON_SRC =
  '/assets/aistudio/yatra-wise-app-icon_754260be.png';

export function YatraWiseWordmark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const iconBoxCls =
    size === 'sm'
      ? 'w-[34px] h-[37px] sm:w-[36px] sm:h-[39px]'
      : size === 'lg'
        ? 'w-[44px] h-[48px] sm:w-[58px] sm:h-[63px]'
        : 'w-[32px] h-[35px] sm:w-[46px] sm:h-[50px]';

  const titleCls =
    size === 'sm'
      ? 'text-[18px] sm:text-[21px]'
      : size === 'lg'
        ? 'text-[25px] sm:text-[31px]'
        : 'text-[19px] sm:text-[26px]';

  const taglineCls =
    size === 'sm'
      ? 'text-[10px] sm:text-[10.5px]'
      : size === 'lg'
        ? 'text-[11px] sm:text-[13.5px] tracking-[-0.005em] sm:tracking-[0.005em]'
        : 'text-[9px] min-[410px]:text-[10px] sm:text-[12px] tracking-[-0.015em] sm:tracking-[0.005em]';

  const gapCls = size === 'lg' ? 'gap-3 sm:gap-3.5' : 'gap-2 sm:gap-3';

  return (
    <span className={`inline-flex items-center ${gapCls} select-none min-w-0 max-w-full text-left`}>
      <span className={`relative overflow-hidden shrink-0 ${iconBoxCls}`}>
        <img
          src={YATRA_WISE_PRIMARY_LOGO_SRC}
          alt=""
          aria-hidden="true"
          className="absolute max-w-none w-[491.23%] h-[121.46%] -left-[17.54%] -top-[12.15%] pointer-events-none"
        />
      </span>
      <span className="flex flex-col justify-center min-w-0">
        <span
          className={`font-sans font-bold tracking-[-0.03em] leading-none text-[#183B35] whitespace-nowrap ${titleCls}`}
        >
          Yatra Wise
        </span>
        <span
          className={`font-sans font-medium leading-tight text-[#435952] whitespace-nowrap truncate mt-0.5 sm:mt-1 ${taglineCls}`}
        >
          Travel smarter. Spend wiser. Experience more.
        </span>
      </span>
    </span>
  );
}

export function YatraWiseAppIcon({ className = 'w-9 h-9 rounded-lg' }: { className?: string }) {
  return (
    <img
      src={YATRA_WISE_APP_ICON_SRC}
      alt="Yatra Wise"
      className={`${className} object-contain shrink-0 block`}
    />
  );
}

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'explore', label: 'Explore India' },
  { id: 'planner', label: 'Trip Planner' },
  { id: 'map', label: 'Map & Routes' },
  { id: 'emergency', label: 'Emergency' },
  { id: 'trips', label: 'My Trips' },
];

export default function Navbar({
  activeView,
  onNavigate,
  user,
  authLoading,
  onOpenAuthModal,
  savedTripsCount,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (view: AppView) => {
    onNavigate(view);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#F7F6F2]/95 backdrop-blur-md border-b border-[#E2DFD6]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[76px] sm:h-[82px] flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
        {/* Zone 1: Official Yatra Wise Logo */}
        <button
          type="button"
          onClick={() => handleSelect('explore')}
          className="cursor-pointer focus-visible:outline-2 focus-visible:outline-[#183B35] rounded-md min-w-0 shrink sm:shrink-0 py-1 inline-flex items-center"
          aria-label="Yatra Wise home"
        >
          <YatraWiseWordmark size="md" />
        </button>

        {/* Zone 2: 5 Clean Single-Line Editorial Navigation Links */}
        <nav
          className="hidden md:flex items-center gap-6 lg:gap-8 h-full"
          aria-label="Main navigation"
        >
          {NAV_ITEMS.map((item) => {
            const isActive =
              activeView === item.id ||
              (item.id === 'explore' && activeView === 'destination');
            const isEmergency = item.id === 'emergency';

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`relative h-full inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ease-settle cursor-pointer ${
                  isActive
                    ? isEmergency
                      ? 'text-[#A84F2D]'
                      : 'text-[#183B35]'
                    : isEmergency
                      ? 'text-[#A84F2D]/90 hover:text-[#A84F2D]'
                      : 'text-[#5A635E] hover:text-[#183B35]'
                }`}
              >
                {isEmergency && (
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{item.label}</span>
                {item.id === 'trips' && savedTripsCount > 0 && (
                  <span className="font-mono text-[11px] tabular-nums text-[#858C86]">
                    ({savedTripsCount})
                  </span>
                )}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 bottom-0 h-[2px] transition-opacity duration-150 ${
                    isActive
                      ? isEmergency
                        ? 'bg-[#D77B55] opacity-100'
                        : 'bg-[#183B35] opacity-100'
                      : 'opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Settings & Primary Account Action */}
        <div className="hidden md:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenAuthModal}
            aria-label="Open user settings"
            data-testid="navbar-user-settings-btn"
            title="User settings & audio preferences"
            className="p-2 rounded-lg border border-[#E2DFD6] bg-white text-[#5A635E] hover:text-[#183B35] hover:border-[#183B35]/35 transition-colors duration-150 cursor-pointer shrink-0"
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
          </button>

          {user ? (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#E2DFD6] bg-white hover:border-[#183B35]/35 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
              aria-label="Open traveller profile and settings"
            >
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account'}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full object-cover"
                />
              ) : (
                <UserIcon className="w-4 h-4 text-[#183B35]" />
              )}
              <span className="text-sm font-medium text-[#222A27] max-w-[110px] truncate">
                {user.displayName?.split(' ')[0] || 'Account'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuthModal}
              disabled={authLoading}
              className="px-4 py-2 text-sm font-medium bg-[#183B35] text-[#F7F6F2] rounded-lg hover:bg-[#112B26] transition-colors duration-150 ease-settle disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            >
              {authLoading ? 'Connecting…' : 'Sign In'}
            </button>
          )}
        </div>

        {/* Mobile Menu Trigger */}
        <div className="flex md:hidden items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('emergency')}
            className="px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-[#A84F2D] border border-[#D77B55]/35 rounded-md inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            aria-label="Open Emergency 112"
          >
            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            112
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="p-2 text-[#183B35] rounded-md hover:bg-[#183B35]/6 cursor-pointer min-w-[40px] min-h-[40px] flex items-center justify-center"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#E2DFD6] bg-white px-4 py-3 space-y-1 shadow-lg">
          {NAV_ITEMS.map((item) => {
            const isActive =
              activeView === item.id ||
              (item.id === 'explore' && activeView === 'destination');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full text-left px-3.5 py-3 rounded-lg text-sm font-medium flex items-center justify-between transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#EEF3EF] text-[#183B35]'
                    : item.id === 'emergency'
                      ? 'text-[#A84F2D] hover:bg-[#FDF6F3]'
                      : 'text-[#222A27] hover:bg-[#F7F6F2]'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {item.id === 'emergency' && <ShieldAlert className="w-4 h-4" aria-hidden="true" />}
                  {item.label}
                </span>
                {item.id === 'trips' && savedTripsCount > 0 && (
                  <span className="font-mono text-xs tabular-nums text-[#5A635E]">
                    {savedTripsCount}
                  </span>
                )}
              </button>
            );
          })}
          <div className="pt-2.5 mt-2 border-t border-[#E2DFD6]">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenAuthModal();
              }}
              className="w-full py-3 text-sm font-medium bg-[#183B35] text-[#F7F6F2] rounded-lg cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
              {user
                ? `Profile & Settings · ${user.displayName?.split(' ')[0] || 'Account'}`
                : 'Sign In & User Settings'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Camera,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/library', label: 'Workout Library', icon: Dumbbell },
  { to: '/coach/squats', label: 'Live AI Coach', icon: Camera },
  { to: '/analytics', label: 'Progress Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, profile, isSupabaseReady, signOut } = useAuth();
  const navigate = useNavigate();

  const displayName =
    profile?.username ??
    (user?.user_metadata?.username as string | undefined) ??
    user?.email?.split('@')[0] ??
    'Local Athlete';

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen bg-bg text-text">
      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Primary Navigation"
        className={`hidden md:flex md:flex-col md:border-r md:border-border md:bg-surface-subtle transition-all duration-200 ${
          collapsed ? 'md:w-20' : 'md:w-64'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-4">
          <NavLink
            to="/dashboard"
            className="flex items-center gap-2.5 overflow-hidden focus-visible:rounded-control"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary text-bg">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <span className="block text-base font-bold tracking-tight text-text">
                  AURA<span className="text-primary">.FIT</span>
                </span>
                <span className="block truncate text-[10px] font-medium uppercase tracking-widest text-muted">
                  Form Intelligence
                </span>
              </div>
            )}
          </NavLink>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-control p-1.5 text-muted transition-colors hover:bg-surface-elevated hover:text-text"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-primary-muted text-primary border border-primary/25'
                      : 'text-muted hover:bg-surface-elevated hover:text-text border border-transparent'
                  } ${collapsed ? 'justify-center px-2' : ''}`
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-border p-3 space-y-2.5">
          {!collapsed && (
            <div className="flex items-center gap-2 rounded-control border border-border bg-surface px-3 py-2 text-xs text-muted">
              <ShieldCheck className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
              <span className="truncate">On-device webcam AI</span>
            </div>
          )}

          <div
            className={`flex items-center gap-2.5 rounded-control border border-border bg-surface p-2.5 ${
              collapsed ? 'justify-center' : 'justify-between'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-elevated text-xs font-semibold text-primary border border-border-strong">
                {displayName.slice(0, 2).toUpperCase()}
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-text">{displayName}</p>
                  <p className="truncate text-[11px] text-muted">
                    {user ? 'Cloud synced' : isSupabaseReady ? 'Not signed in' : 'Local browser mode'}
                  </p>
                </div>
              )}
            </div>

            {!collapsed &&
              (user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                  title="Sign out"
                  className="rounded-control p-1.5 text-muted hover:bg-surface-elevated hover:text-text"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              ) : (
                <NavLink
                  to="/login"
                  aria-label="Sign in"
                  title="Sign in"
                  className="rounded-control p-1.5 text-muted hover:bg-surface-elevated hover:text-primary"
                >
                  <LogIn className="h-4 w-4" />
                </NavLink>
              ))}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        <header className="flex h-14 items-center justify-between border-b border-border bg-surface-subtle px-4 md:hidden">
          <NavLink to="/dashboard" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-control bg-primary text-bg">
              <Activity className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="text-sm font-bold tracking-tight">
              AURA<span className="text-primary">.FIT</span>
            </span>
          </NavLink>

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="rounded-control p-2 text-text hover:bg-surface-elevated"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </header>

        {mobileOpen && (
          <nav
            aria-label="Mobile Navigation"
            className="border-b border-border bg-surface p-3 md:hidden space-y-1"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-medium ${
                      isActive
                        ? 'bg-primary-muted text-primary'
                        : 'text-muted hover:bg-surface-elevated hover:text-text'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        )}

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

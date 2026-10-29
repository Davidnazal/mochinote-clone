import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { Bot, Radio, LayoutDashboard, Menu, X } from 'lucide-react';
import { DeviceStatusBadge } from '../ui/Badge';
import type { DeviceState } from '../../types/database';

export interface NavbarProps {
  deviceState?: DeviceState;
  isOnline?: boolean;
}

export function Navbar({ deviceState = 'idle', isOnline = true }: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    {
      to: '/',
      label: 'Dashboard',
      icon: <LayoutDashboard className="w-4 h-4 mr-2" aria-hidden="true" />,
    },
    {
      to: '/meeting/live',
      label: 'Live Standup',
      icon: <Radio className="w-4 h-4 mr-2" aria-hidden="true" />,
    },
  ];

  return (
    <header className="sticky top-0 z-40 bg-card/90 backdrop-blur-md border-b border-border shadow-warm-sm">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Brand */}
          <Link
            to="/"
            className="flex items-center gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md p-1"
          >
            <div className="w-10 h-10 rounded-lg bg-accent-light flex items-center justify-center text-accent transition-transform group-hover:scale-105">
              <Bot className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <span className="text-base font-bold text-primary tracking-tight">
                Mochi
              </span>
              <span className="hidden sm:inline-block text-xs text-secondary ml-2 font-normal">
                Ambient Assistant
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Navigasi Utama">
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                className={({ isActive }) =>
                  `inline-flex items-center px-3.5 py-2 rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    isActive
                      ? 'bg-accent-light text-accent font-semibold'
                      : 'text-secondary hover:text-primary hover:bg-card-hover'
                  }`
                }
              >
                {link.icon}
                <span>{link.label}</span>
              </NavLink>
            ))}
          </nav>

          {/* Device Status Badge & Mobile Menu Button */}
          <div className="flex items-center gap-3">
            <DeviceStatusBadge state={deviceState} isOnline={isOnline} />

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden inline-flex items-center justify-center p-2 rounded-md text-secondary hover:text-primary hover:bg-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent min-h-[44px] min-w-[44px]"
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Tutup navigasi' : 'Buka navigasi'}
            >
              {mobileMenuOpen ? (
                <X className="w-6 h-6" aria-hidden="true" />
              ) : (
                <Menu className="w-6 h-6" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-border bg-card p-4 space-y-2 animate-in slide-in-from-top-2 duration-150">
          <nav className="flex flex-col gap-1" aria-label="Navigasi Mobile">
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center px-4 py-3 rounded-md text-sm font-medium min-h-[44px] ${
                    isActive
                      ? 'bg-accent-light text-accent font-semibold'
                      : 'text-secondary hover:text-primary hover:bg-card-hover'
                  }`
                }
              >
                {link.icon}
                <span>{link.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}

import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Mic, MicOff, Loader2, Circle, WifiOff } from 'lucide-react';
import type { DeviceState, UrgencyLevel } from '../../types/database';

export interface DeviceStatusBadgeProps {
  state: DeviceState | 'disconnected';
  className?: string;
  isOnline?: boolean;
}

export function DeviceStatusBadge({ state, className, isOnline = true }: DeviceStatusBadgeProps) {
  const effectiveState = !isOnline ? 'disconnected' : state;

  const config = {
    listening: {
      label: 'Listening',
      icon: <Mic className="w-3.5 h-3.5 animate-pulse text-blue-600" aria-hidden="true" />,
      dotClass: 'bg-blue-600 animate-ping',
      containerClass: 'bg-blue-50 text-blue-800 border-blue-200',
    },
    muted: {
      label: 'Muted',
      icon: <MicOff className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />,
      dotClass: 'bg-red-600',
      containerClass: 'bg-red-50 text-red-800 border-red-200',
    },
    processing: {
      label: 'Processing',
      icon: <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" aria-hidden="true" />,
      dotClass: 'bg-amber-600',
      containerClass: 'bg-amber-50 text-amber-900 border-amber-200',
    },
    idle: {
      label: 'Idle',
      icon: <Circle className="w-3 h-3 fill-emerald-600 text-emerald-600" aria-hidden="true" />,
      dotClass: 'bg-emerald-600',
      containerClass: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    },
    disconnected: {
      label: 'Disconnected',
      icon: <WifiOff className="w-3.5 h-3.5 text-gray-600" aria-hidden="true" />,
      dotClass: 'bg-gray-500',
      containerClass: 'bg-gray-100 text-gray-800 border-gray-300',
    },
  }[effectiveState];

  return (
    <div
      role="status"
      aria-label={`Status Perangkat: ${config.label}`}
      className={twMerge(
        clsx(
          'inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-medium transition-all shadow-sm',
          config.containerClass,
          className
        )
      )}
    >
      <span className="relative flex h-2 w-2">
        {effectiveState === 'listening' && (
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
        )}
        <span className={twMerge(clsx('relative inline-flex rounded-full h-2 w-2', config.dotClass))}></span>
      </span>
      {config.icon}
      <span>{config.label}</span>
    </div>
  );
}

export interface SentimentBadgeProps {
  sentiment: string | null;
  className?: string;
}

export function SentimentBadge({ sentiment, className }: SentimentBadgeProps) {
  if (!sentiment) return null;

  const normalized = sentiment.toLowerCase();
  let colorStyles = 'bg-accent-light text-accent border-accent/20';

  if (normalized.includes('produktif') || normalized.includes('lancar')) {
    colorStyles = 'bg-emerald-50 text-emerald-800 border-emerald-200';
  } else if (normalized.includes('urgent') || normalized.includes('kritis')) {
    colorStyles = 'bg-red-50 text-red-800 border-red-200';
  } else if (normalized.includes('panjang') || normalized.includes('diskusi')) {
    colorStyles = 'bg-amber-50 text-amber-900 border-amber-200';
  }

  return (
    <span
      className={twMerge(
        clsx(
          'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border',
          colorStyles,
          className
        )
      )}
    >
      {sentiment}
    </span>
  );
}

export interface UrgencyBadgeProps {
  urgency: UrgencyLevel;
  className?: string;
}

export function UrgencyBadge({ urgency, className }: UrgencyBadgeProps) {
  const styles = {
    Low: 'bg-gray-100 text-gray-800 border-gray-200',
    Normal: 'bg-blue-50 text-blue-800 border-blue-200',
    Urgent: 'bg-red-50 text-red-800 border-red-200 font-semibold',
  }[urgency];

  return (
    <span
      className={twMerge(
        clsx(
          'inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border',
          styles,
          className
        )
      )}
    >
      {urgency}
    </span>
  );
}

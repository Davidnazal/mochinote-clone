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
      icon: <Mic className="w-3.5 h-3.5 animate-pulse text-secondary" aria-hidden="true" />,
      dotClass: 'bg-secondary animate-ping',
      containerClass: 'bg-secondary/15 text-secondary shadow-[0_0_12px_rgba(173,198,255,0.2)]',
    },
    muted: {
      label: 'Muted',
      icon: <MicOff className="w-3.5 h-3.5 text-error" aria-hidden="true" />,
      dotClass: 'bg-error',
      containerClass: 'bg-error/15 text-error',
    },
    processing: {
      label: 'Processing AI',
      icon: <Loader2 className="w-3.5 h-3.5 animate-spin text-tertiary" aria-hidden="true" />,
      dotClass: 'bg-tertiary',
      containerClass: 'bg-tertiary/15 text-tertiary',
    },
    idle: {
      label: 'Siap Merekam',
      icon: <Circle className="w-3 h-3 fill-emerald-400 text-emerald-400" aria-hidden="true" />,
      dotClass: 'bg-emerald-400',
      containerClass: 'bg-surface-container-highest text-emerald-300',
    },
    disconnected: {
      label: 'Disconnected',
      icon: <WifiOff className="w-3.5 h-3.5 text-outline" aria-hidden="true" />,
      dotClass: 'bg-outline',
      containerClass: 'bg-surface-container text-outline',
    },
  }[effectiveState];

  return (
    <div
      role="status"
      aria-label={`Status Perangkat: ${config.label}`}
      className={twMerge(
        clsx(
          'inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-caption-mono font-medium transition-all',
          config.containerClass,
          className
        )
      )}
    >
      <span className="relative flex h-2 w-2">
        <span
          className={twMerge('absolute inline-flex h-full w-full rounded-full opacity-75', config.dotClass)}
        />
        <span className={twMerge('relative inline-flex rounded-full h-2 w-2', config.dotClass.replace(' animate-ping', ''))} />
      </span>
      <span>{config.label}</span>
      {config.icon}
    </div>
  );
}

export interface SentimentBadgeProps {
  sentiment: string | null;
  className?: string;
}

export function SentimentBadge({ sentiment, className }: SentimentBadgeProps) {
  if (!sentiment) return null;

  const getStyle = () => {
    const s = sentiment.toLowerCase();
    if (s.includes('produktif') || s.includes('positive') || s.includes('lancar')) {
      return {
        container: 'bg-surface-container-high text-emerald-300 border border-emerald-500/30',
        dot: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]',
      };
    }
    if (s.includes('urgent') || s.includes('kritis') || s.includes('follow-up') || s.includes('kendala')) {
      return {
        container: 'bg-surface-container-high text-amber-300 border border-amber-500/30',
        dot: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]',
      };
    }
    return {
      container: 'bg-surface-container-high text-secondary border border-secondary/30',
      dot: 'bg-secondary shadow-[0_0_8px_rgba(173,198,255,0.6)]',
    };
  };

  const style = getStyle();

  return (
    <span
      className={twMerge(
        clsx(
          'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label-sm text-[12px] font-medium tracking-wide',
          style.container,
          className
        )
      )}
    >
      <span className={twMerge('w-1.5 h-1.5 rounded-full', style.dot)} />
      {sentiment}
    </span>
  );
}

export interface UrgencyBadgeProps {
  urgency: UrgencyLevel;
  className?: string;
}

export function UrgencyBadge({ urgency, className }: UrgencyBadgeProps) {
  const getStyle = () => {
    switch (urgency) {
      case 'Urgent':
        return 'bg-error/20 text-error border-error/40';
      case 'Normal':
        return 'bg-secondary/15 text-secondary border-secondary/30';
      case 'Low':
      default:
        return 'bg-surface-container-highest text-on-surface-variant border-surface-container-highest';
    }
  };

  return (
    <span
      className={twMerge(
        clsx(
          'inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-caption-mono font-medium uppercase tracking-wider',
          getStyle(),
          className
        )
      )}
    >
      {urgency}
    </span>
  );
}

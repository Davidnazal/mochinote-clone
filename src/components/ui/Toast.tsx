import { useEffect } from 'react';

export interface ToastProps {
  message: string | null;
  type?: 'success' | 'error' | 'info';
  onClose: () => void;
  duration?: number;
}

export function Toast({ message, type = 'success', onClose, duration = 3000 }: ToastProps) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => {
      onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [message, duration, onClose]);

  if (!message) return null;

  const iconName = {
    success: 'check_circle',
    error: 'error',
    info: 'info',
  }[type];

  const iconColor = {
    success: 'text-secondary',
    error: 'text-error',
    info: 'text-primary',
  }[type];

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-bottom-3 duration-200"
    >
      <div className="flex items-center gap-space-sm px-space-md py-space-sm rounded-xl bg-surface-container-high text-on-surface shadow-ambient-lg border border-surface-container-highest text-sm max-w-md">
        <span className={`material-symbols-outlined text-[20px] ${iconColor}`}>{iconName}</span>
        <span className="flex-1 font-body-semibold text-body-semibold">{message}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup notifikasi"
          className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
        >
          <span className="material-symbols-outlined text-[16px]">close</span>
        </button>
      </div>
    </div>
  );
}

import { useDevice } from '../../context/DeviceContext';
import type { DeviceState } from '../../types/database';

export function DemoBar() {
  const {
    isDemoMode,
    setDemoMode,
    deviceState,
    isOnline,
    simulateStateChange,
    simulateDisconnect,
    simulateHeartbeat,
  } = useDevice();

  if (!isDemoMode) {
    return (
      <div className="fixed bottom-4 right-4 z-40">
        <button
          type="button"
          onClick={() => setDemoMode(true)}
          className="bg-surface-container-high hover:bg-surface-bright shadow-lg text-on-surface px-4 py-2 rounded-full text-xs font-caption-mono transition-all flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary min-h-[38px]"
          aria-label="Aktifkan Simulator Hardware Demo"
        >
          <span className="w-2 h-2 rounded-full bg-tertiary animate-ping" />
          <span>Buka Demo Simulator</span>
        </button>
      </div>
    );
  }

  const states: { label: string; state: DeviceState; activeClass: string }[] = [
    { label: 'Idle', state: 'idle', activeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
    { label: 'Listening', state: 'listening', activeClass: 'bg-secondary/20 text-secondary border-secondary/40' },
    { label: 'Muted', state: 'muted', activeClass: 'bg-error/20 text-error border-error/40' },
    { label: 'Processing', state: 'processing', activeClass: 'bg-tertiary/20 text-tertiary border-tertiary/40' },
  ];

  return (
    <aside
      role="region"
      aria-label="Kontrol Simulator Hardware ESP32 Mochi"
      className="bg-surface-container-high/95 backdrop-blur-md border-b border-surface-container-highest shadow-md px-4 py-2 sticky top-16 z-30"
    >
      <div className="max-w-[1520px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs font-caption-mono">
        {/* Beacon Badge */}
        <div className="flex items-center gap-2 font-medium">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-tertiary opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-tertiary"></span>
          </span>
          <span className="font-semibold text-tertiary tracking-wider">DEMO MODE SIMULATOR</span>
          <span className="text-on-surface-variant hidden sm:inline">
            (PjBL Showcase • Tekan 'D' toggle mode, 'R' reset)
          </span>
        </div>

        {/* State Simulator Buttons */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-on-surface-variant mr-1 hidden md:inline">Simulasi State:</span>
          {states.map((s) => {
            const isActive = isOnline && deviceState === s.state;
            return (
              <button
                key={s.state}
                type="button"
                onClick={() => simulateStateChange(s.state)}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-all ${
                  isActive
                    ? `${s.activeClass} font-bold shadow-sm`
                    : 'border-surface-container-highest bg-surface-container text-on-surface-variant hover:text-on-surface hover:bg-surface-bright'
                }`}
              >
                {s.label}
              </button>
            );
          })}

          <div className="h-4 w-px bg-surface-container-highest mx-1 hidden sm:block"></div>

          {/* Simulate Disconnect / Offline Toggle */}
          <button
            type="button"
            onClick={simulateDisconnect}
            className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-all ${
              !isOnline
                ? 'bg-error/20 text-error border-error/50 font-bold'
                : 'border-surface-container-highest bg-surface-container text-on-surface-variant hover:text-on-surface hover:bg-surface-bright'
            }`}
          >
            {isOnline ? 'Simulasi Drop WiFi' : 'Hubungkan Kembali'}
          </button>

          {/* Heartbeat pulse trigger */}
          <button
            type="button"
            onClick={simulateHeartbeat}
            title="Kirim 1 heartbeat ping ke Supabase"
            className="p-1 rounded-md border border-surface-container-highest bg-surface-container text-on-surface-variant hover:text-primary transition-all ml-1"
          >
            <span className="material-symbols-outlined text-[16px]">favorite</span>
          </button>
        </div>

        {/* Close Button */}
        <button
          type="button"
          onClick={() => setDemoMode(false)}
          className="p-1 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
          aria-label="Tutup Simulator Demo"
        >
          <span className="material-symbols-outlined text-[16px]">close</span>
        </button>
      </div>
    </aside>
  );
}

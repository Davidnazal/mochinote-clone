import { X, WifiOff, Heart } from 'lucide-react';
import { useDevice } from '../../context/DeviceContext';
import { Button } from '../ui/Button';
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
          className="bg-card border border-border shadow-warm-md hover:border-accent text-secondary hover:text-accent px-3 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent min-h-[38px]"
          aria-label="Aktifkan Simulator Hardware Demo"
        >
          <span className="w-2 h-2 rounded-full bg-accent animate-ping" />
          <span>Buka Demo Simulator</span>
        </button>
      </div>
    );
  }

  const states: { label: string; state: DeviceState; color: string }[] = [
    { label: 'Idle', state: 'idle', color: 'hover:bg-emerald-50 text-emerald-800' },
    { label: 'Listening', state: 'listening', color: 'hover:bg-blue-50 text-blue-800' },
    { label: 'Muted', state: 'muted', color: 'hover:bg-red-50 text-red-800' },
    { label: 'Processing', state: 'processing', color: 'hover:bg-amber-50 text-amber-900' },
  ];

  return (
    <aside
      role="region"
      aria-label="Kontrol Simulator Hardware ESP32 Mochi"
      className="bg-card/95 backdrop-blur-md border-b border-border shadow-warm-sm px-4 py-2.5 sticky top-16 z-30 animate-in slide-in-from-top-2 duration-150"
    >
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
        {/* Beacon Badge */}
        <div className="flex items-center gap-2 font-medium">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-accent"></span>
          </span>
          <span className="font-semibold text-primary">DEMO SIMULATOR AKTIF</span>
          <span className="text-secondary hidden sm:inline">
            (Uji Realtime &amp; Skenario AC-001/AC-002)
          </span>
        </div>

        {/* State Simulator Buttons */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-tertiary mr-1 hidden md:inline">Ubah State:</span>
          {states.map((item) => (
            <button
              key={item.state}
              type="button"
              onClick={() => simulateStateChange(item.state)}
              className={`px-2.5 py-1 rounded border text-xs font-medium transition-all ${
                isOnline && deviceState === item.state
                  ? 'bg-primary text-white border-primary shadow-xs'
                  : 'bg-card border-border ' + item.color
              }`}
            >
              {item.label}
            </button>
          ))}

          <Button
            variant="outline"
            size="sm"
            onClick={simulateDisconnect}
            leftIcon={<WifiOff className="w-3 h-3 text-gray-500" />}
            className="text-xs h-7 min-h-[30px] px-2 text-gray-700"
            title="Simulasikan heartbeat > 30 detik untuk menguji status Disconnected"
          >
            Offline (&gt;30s)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={simulateHeartbeat}
            leftIcon={<Heart className="w-3 h-3 text-red-500 animate-pulse" />}
            className="text-xs h-7 min-h-[30px] px-2 text-primary"
            title="Kirim heartbeat baru untuk menghubungkan kembali"
          >
            Heartbeat
          </Button>

          <button
            type="button"
            onClick={() => setDemoMode(false)}
            aria-label="Tutup Toolbar Simulator Demo"
            className="p-1 rounded text-secondary hover:text-primary hover:bg-card-hover ml-2"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}

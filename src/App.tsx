import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Navbar } from './components/layout/Navbar';
import { DashboardView } from './views/DashboardView';
import { LiveMeetingView } from './views/LiveMeetingView';
import { MeetingDetailView } from './views/MeetingDetailView';
import { supabase } from './lib/supabase';
import type { DeviceStatus, DeviceState } from './types/database';

export default function App() {
  const [deviceState, setDeviceState] = useState<DeviceState>('idle');
  const [isOnline, setIsOnline] = useState<boolean>(true);

  useEffect(() => {
    // 1. Initial Device Status Fetch
    async function initDevice() {
      const { data, error } = await supabase
        .from('device_status')
        .select('*')
        .eq('id', 'mochi-01')
        .single();

      if (data && !error) {
        setDeviceState(data.state);
        setIsOnline(data.is_online);
      }
    }
    initDevice();

    // 2. Realtime Subscription (WebSocket CDC)
    const channel = supabase
      .channel('device_status_changes')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'device_status',
          filter: 'id=eq.mochi-01',
        },
        (payload) => {
          const updated = payload.new as DeviceStatus;
          if (updated) {
            setDeviceState(updated.state);
            setIsOnline(updated.is_online);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return (
    <BrowserRouter>
      <div className="min-h-screen bg-base text-primary font-sans flex flex-col">
        {/* Sticky Header Navigation */}
        <Navbar deviceState={deviceState} isOnline={isOnline} />

        {/* Main Routed Content */}
        <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 lg:p-8">
          <Routes>
            <Route path="/" element={<DashboardView />} />
            <Route path="/meeting/live" element={<LiveMeetingView />} />
            <Route path="/meeting/:id" element={<MeetingDetailView />} />
          </Routes>
        </main>

        {/* Accessible Minimal Footer */}
        <footer className="border-t border-border/80 bg-card/60 py-6 text-center text-xs text-secondary">
          <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>Mochi: Ambient Meeting and Standup Assistant</span>
            <span className="text-tertiary">ESP32-S3 and Groq LLaMA 3 Architecture</span>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  );
}

import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import type { DeviceStatus, DeviceState } from '../types/database';

interface DeviceContextType {
  deviceStatus: DeviceStatus | null;
  deviceState: DeviceState;
  isOnline: boolean;
  isDemoMode: boolean;
  setDemoMode: (val: boolean) => void;
  simulateStateChange: (newState: DeviceState) => Promise<void>;
  simulateHeartbeat: () => Promise<void>;
  simulateDisconnect: () => Promise<void>;
}

const DeviceContext = createContext<DeviceContextType | undefined>(undefined);

export function DeviceProvider({ children }: { children: ReactNode }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const isDemoUrl = searchParams.get('demo') === 'true';

  const [isDemoMode, setIsDemoMode] = useState<boolean>(isDemoUrl);
  const [deviceStatus, setDeviceStatus] = useState<DeviceStatus | null>(() => ({
    id: 'mochi-01',
    is_online: true,
    state: 'idle',
    wifi_rssi: -58,
    active_meeting_id: null,
    updated_at: new Date().toISOString(),
  }));
  const [isHeartbeatFresh, setIsHeartbeatFresh] = useState<boolean>(true);

  // Synchronize Demo Mode with URL params
  const setDemoMode = useCallback((val: boolean) => {
    setIsDemoMode(val);
    setSearchParams((prev) => {
      const newParams = new URLSearchParams(prev);
      if (val) {
        newParams.set('demo', 'true');
      } else {
        newParams.delete('demo');
      }
      return newParams;
    }, { replace: true });
  }, [setSearchParams]);

  // Keyboard shortcut Ctrl+Shift+D per AC-061
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'D' || e.key === 'd')) {
        e.preventDefault();
        setDemoMode(!isDemoMode);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDemoMode, setDemoMode]);

  // 1. Fetch initial status from Supabase
  useEffect(() => {
    async function fetchInitialStatus() {
      try {
        const { data, error } = await supabase
          .from('device_status')
          .select('*')
          .eq('id', 'mochi-01')
          .single();

        if (data && !error) {
          setDeviceStatus(data);
          // Check heartbeat on load
          const age = Date.now() - new Date(data.updated_at).getTime();
          setIsHeartbeatFresh(age <= 30000);
        }
      } catch (err) {
        console.error('Failed to fetch device status:', err);
      }
    }

    fetchInitialStatus();
  }, []);

  // 2. Supabase Realtime Subscription (WebSocket CDC)
  useEffect(() => {
    const channel = supabase
      .channel('device_status_channel')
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
            setDeviceStatus(updated);
            setIsHeartbeatFresh(true);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // 3. Heartbeat check interval (every 10 seconds per FR-4.1.2 & AC-002)
  useEffect(() => {
    const interval = setInterval(() => {
      if (deviceStatus?.updated_at) {
        const age = Date.now() - new Date(deviceStatus.updated_at).getTime();
        // Disconnected if older than 30 seconds
        setIsHeartbeatFresh(age <= 30000);
      }
    }, 10000);

    return () => clearInterval(interval);
  }, [deviceStatus?.updated_at]);

  // Simulation helpers for Demo Mode & Acceptance Criteria Testing
  async function simulateStateChange(newState: DeviceState) {
    const nowIso = new Date().toISOString();
    setDeviceStatus((prev) =>
      prev
        ? { ...prev, state: newState, is_online: true, updated_at: nowIso }
        : null
    );
    setIsHeartbeatFresh(true);

    try {
      await supabase
        .from('device_status')
        .update({
          state: newState,
          is_online: true,
          updated_at: nowIso,
        })
        .eq('id', 'mochi-01');
    } catch (err) {
      console.warn('Simulation DB update fallback:', err);
    }
  }

  async function simulateHeartbeat() {
    const nowIso = new Date().toISOString();
    setDeviceStatus((prev) =>
      prev ? { ...prev, is_online: true, updated_at: nowIso } : null
    );
    setIsHeartbeatFresh(true);

    try {
      await supabase
        .from('device_status')
        .update({ is_online: true, updated_at: nowIso })
        .eq('id', 'mochi-01');
    } catch (err) {
      console.warn('Heartbeat DB update fallback:', err);
    }
  }

  async function simulateDisconnect() {
    // 35 seconds ago (triggers > 30s threshold)
    const oldIso = new Date(Date.now() - 35000).toISOString();
    setDeviceStatus((prev) =>
      prev ? { ...prev, updated_at: oldIso, is_online: false } : null
    );
    setIsHeartbeatFresh(false);

    try {
      await supabase
        .from('device_status')
        .update({ is_online: false, updated_at: oldIso })
        .eq('id', 'mochi-01');
    } catch (err) {
      console.warn('Disconnect DB update fallback:', err);
    }
  }

  const isOnline = isHeartbeatFresh && (deviceStatus?.is_online ?? false);
  const deviceState: DeviceState = deviceStatus?.state || 'idle';

  return (
    <DeviceContext.Provider
      value={{
        deviceStatus,
        deviceState,
        isOnline,
        isDemoMode,
        setDemoMode,
        simulateStateChange,
        simulateHeartbeat,
        simulateDisconnect,
      }}
    >
      {children}
    </DeviceContext.Provider>
  );
}

export function useDevice() {
  const context = useContext(DeviceContext);
  if (!context) {
    throw new Error('useDevice must be used within a DeviceProvider');
  }
  return context;
}

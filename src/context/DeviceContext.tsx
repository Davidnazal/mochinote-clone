import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import type { DeviceStatus, DeviceState } from '../types/database';

interface DeviceContextType {
  deviceStatus: DeviceStatus | null;
  deviceState: DeviceState;
  isOnline: boolean;
  isDemoMode: boolean;
  elapsedMeetingSeconds: number;
  resetMeetingTimer: () => void;
  stopAndResetMeetingTimer: () => void;
  ensureMeetingTimerRunning: () => void;
  startNewMeetingFromDashboard: (title?: string) => Promise<string | null>;
  setDemoMode: (val: boolean) => void;
  simulateStateChange: (newState: DeviceState) => Promise<void>;
  simulateHeartbeat: () => Promise<void>;
  simulateDisconnect: () => Promise<void>;
}

const DeviceContext = createContext<DeviceContextType | undefined>(undefined);

const STORAGE_START_KEY = 'mochi_active_meeting_start_ms';
const STORAGE_STATE_KEY = 'mochi_last_known_device_state';

export function DeviceProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const isDemoUrl = searchParams.get('demo') === 'true';

  const [isDemoMode, setIsDemoMode] = useState<boolean>(isDemoUrl);
  const [deviceStatus, setDeviceStatus] = useState<DeviceStatus | null>(() => {
    const savedState = (localStorage.getItem(STORAGE_STATE_KEY) as DeviceState) || 'idle';
    return {
      id: 'mochi-01',
      is_online: false,
      state: savedState,
      wifi_rssi: -58,
      active_meeting_id: null,
      updated_at: new Date().toISOString(),
    };
  });
  const [isHeartbeatFresh, setIsHeartbeatFresh] = useState<boolean>(false);

  // Persistent meeting start timestamp in localStorage:
  // - Survives switching menus (Beranda <-> Rapat Berlangsung) AND browser refresh (F5)!
  // - Only resets when "Selesaikan Rapat" is clicked or ESP32 returns to IDLE (touch hold 2s).
  const [meetingStartMs, setMeetingStartMs] = useState<number | null>(() => {
    const saved = localStorage.getItem(STORAGE_START_KEY);
    if (saved) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed > 0) return parsed;
    }
    return null;
  });

  const [elapsedMeetingSeconds, setElapsedMeetingSeconds] = useState<number>(() => {
    const savedState = (localStorage.getItem(STORAGE_STATE_KEY) as DeviceState) || 'idle';
    const savedStart = localStorage.getItem(STORAGE_START_KEY);
    if ((savedState === 'listening' || savedState === 'muted') && savedStart) {
      const parsed = parseInt(savedStart, 10);
      if (!isNaN(parsed) && parsed > 0) {
        return Math.max(0, Math.floor((Date.now() - parsed) / 1000));
      }
    }
    return 0;
  });

  const resetMeetingTimer = useCallback(() => {
    const now = Date.now();
    localStorage.setItem(STORAGE_START_KEY, String(now));
    setMeetingStartMs(now);
    setElapsedMeetingSeconds(0);
  }, []);

  const stopAndResetMeetingTimer = useCallback(() => {
    localStorage.removeItem(STORAGE_START_KEY);
    localStorage.setItem(STORAGE_STATE_KEY, 'idle');
    setMeetingStartMs(null);
    setElapsedMeetingSeconds(0);
  }, []);

  const ensureMeetingTimerRunning = useCallback(() => {
    if (meetingStartMs === null) {
      resetMeetingTimer();
    }
  }, [meetingStartMs, resetMeetingTimer]);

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

  const fetchDeviceAndActiveMeeting = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('device_status')
        .select('*')
        .eq('id', 'mochi-01')
        .single();

      if (data && !error) {
        localStorage.setItem(STORAGE_STATE_KEY, data.state);
        if (data.state === 'idle') {
          stopAndResetMeetingTimer();
        } else if (
          (data.state === 'listening' || data.state === 'muted') &&
          !localStorage.getItem(STORAGE_START_KEY)
        ) {
          if (data.active_meeting_id) {
            const { data: activeM } = await supabase
              .from('meetings')
              .select('started_at')
              .eq('id', data.active_meeting_id)
              .maybeSingle();
            if (activeM?.started_at) {
              const startMs = new Date(activeM.started_at).getTime();
              if (!isNaN(startMs) && startMs > 0) {
                localStorage.setItem(STORAGE_START_KEY, String(startMs));
                setMeetingStartMs(startMs);
                setElapsedMeetingSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
              } else {
                resetMeetingTimer();
              }
            } else {
              resetMeetingTimer();
            }
          } else {
            resetMeetingTimer();
          }
        }
        setDeviceStatus(data);
        const age = Math.abs(Date.now() - new Date(data.updated_at).getTime());
        setIsHeartbeatFresh(age <= 35000);
      }
    } catch (err) {
      console.error('Failed to fetch device status:', err);
    }
  }, [resetMeetingTimer, stopAndResetMeetingTimer]);

  // Defer initial device polling by 1500ms when authenticated so unauthenticated routes never send 401 requests
  useEffect(() => {
    if (!user) {
      setIsHeartbeatFresh(false);
    }
    if (authLoading || !user) {
      return;
    }

    let pollInterval: ReturnType<typeof setInterval> | undefined;
    const startTimer = setTimeout(() => {
      fetchDeviceAndActiveMeeting();
      pollInterval = setInterval(fetchDeviceAndActiveMeeting, 3000);
    }, 1500);

    return () => {
      clearTimeout(startTimer);
      if (pollInterval !== undefined) {
        clearInterval(pollInterval);
      }
    };
  }, [authLoading, user, fetchDeviceAndActiveMeeting]);

  // Defer realtime device_status subscription by 1500ms when authenticated
  useEffect(() => {
    if (authLoading || !user) {
      return;
    }

    let channel: ReturnType<typeof supabase.channel> | null = null;
    const subscribeTimer = setTimeout(() => {
      channel = supabase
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
              const age = Math.abs(Date.now() - new Date(updated.updated_at).getTime());
              setIsHeartbeatFresh(age <= 35000);
            }
          }
        )
        .subscribe();
    }, 1500);

    return () => {
      clearTimeout(subscribeTimer);
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [authLoading, user]);

  // Forward stopwatch tick every 1s:
  // - STOPPED at 00:00 when device is 'idle'
  // - RUNNING when device is 'listening' or 'muted' (persists across route navigation!)
  useEffect(() => {
    const currentState = deviceStatus?.state || 'idle';
    const isMeetingRunning = currentState === 'listening' || currentState === 'muted' || currentState === 'processing';

    if (!isMeetingRunning || meetingStartMs === null) {
      setElapsedMeetingSeconds(0);
      return;
    }

    const tick = () => {
      const secs = Math.max(0, Math.floor((Date.now() - meetingStartMs) / 1000));
      setElapsedMeetingSeconds(secs);
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [meetingStartMs, deviceStatus?.state]);

  // Start a new meeting from the Web Dashboard & command ESP32 to switch to LISTENING
  const startNewMeetingFromDashboard = useCallback(async (title = 'Daily Standup Tim'): Promise<string | null> => {
    const nowIso = new Date().toISOString();
    localStorage.setItem(STORAGE_STATE_KEY, 'listening');
    resetMeetingTimer();

    let createdMeetingId: string | null = null;
    try {
      // 1. Try Edge Function start-meeting first (pass source: 'web' so it never fakes ESP32 heartbeat)
      const { data: fnData, error: fnErr } = await supabase.functions.invoke('start-meeting', {
        body: { title, source: 'web' },
      });

      if (!fnErr && fnData?.meeting_id) {
        createdMeetingId = fnData.meeting_id;
      } else {
        // Fallback: direct table insert + device_status update
        const { data: mData } = await supabase
          .from('meetings')
          .insert({
            title,
            started_at: nowIso,
            status: 'recording',
          })
          .select('id')
          .single();

        if (mData?.id) {
          createdMeetingId = mData.id;
        }
      }

      // 2. Ensure device_status is set to 'listening' so ESP32 immediately reacts without faking is_online
      const updatePayload: Record<string, unknown> = {
        state: 'listening',
        active_meeting_id: createdMeetingId,
      };
      if (isDemoMode) {
        updatePayload.is_online = true;
        updatePayload.updated_at = nowIso;
      }
      await supabase
        .from('device_status')
        .update(updatePayload)
        .eq('id', 'mochi-01');
    } catch (err) {
      console.warn('startNewMeetingFromDashboard fallback:', err);
    }

    setDeviceStatus((prev) =>
      prev
        ? {
            ...prev,
            state: 'listening',
            is_online: isDemoMode ? true : prev.is_online,
            active_meeting_id: createdMeetingId ?? prev.active_meeting_id,
            updated_at: isDemoMode ? nowIso : prev.updated_at,
          }
        : null
    );
    if (isDemoMode) {
      setIsHeartbeatFresh(true);
    }
    return createdMeetingId;
  }, [resetMeetingTimer, isDemoMode]);

  // Simulation helpers for Demo Mode & Acceptance Criteria Testing
  async function simulateStateChange(newState: DeviceState) {
    const nowIso = new Date().toISOString();
    localStorage.setItem(STORAGE_STATE_KEY, newState);
    if (newState === 'listening') {
      // Only reset timer if transitioning from idle (if unmuting from 'muted' -> 'listening', keep timer running!)
      if (deviceStatus?.state === 'idle' || !localStorage.getItem(STORAGE_START_KEY)) {
        resetMeetingTimer();
      }
    } else if (newState === 'idle') {
      stopAndResetMeetingTimer();
    } else if (newState === 'muted') {
      // Keep timer running while muted; if no start time existed yet, initialize it
      if (!localStorage.getItem(STORAGE_START_KEY)) {
        resetMeetingTimer();
      }
    }
    setDeviceStatus((prev) =>
      prev
        ? {
            ...prev,
            state: newState,
            is_online: isDemoMode ? true : prev.is_online,
            updated_at: isDemoMode ? nowIso : prev.updated_at,
          }
        : null
    );
    if (isDemoMode) {
      setIsHeartbeatFresh(true);
    }

    try {
      const updatePayload: Record<string, unknown> = { state: newState };
      if (isDemoMode) {
        updatePayload.is_online = true;
        updatePayload.updated_at = nowIso;
      }
      await supabase
        .from('device_status')
        .update(updatePayload)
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
    const oldIso = new Date(Date.now() - 40000).toISOString();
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
        elapsedMeetingSeconds,
        resetMeetingTimer,
        stopAndResetMeetingTimer,
        ensureMeetingTimerRunning,
        startNewMeetingFromDashboard,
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

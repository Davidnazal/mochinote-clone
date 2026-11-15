import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Modal } from '../components/ui/Modal';
import { Toast } from '../components/ui/Toast';
import { useDevice } from '../context/DeviceContext';
import { supabase } from '../lib/supabase';
import {
  LiveMicRecorder,
  listAudioInputDevices,
  type AudioInputDeviceOption,
} from '../lib/liveMicRecorder';
import type { Meeting } from '../types/database';

interface TranscriptItem {
  id: string;
  speaker: string;
  role: string;
  time: string;
  text: string;
}

type RecordingSource = 'mic' | 'esp32';

export function LiveMeetingView() {
  const navigate = useNavigate();
  const {
    simulateStateChange,
    elapsedMeetingSeconds,
    deviceState,
    isOnline,
    isDemoMode,
    stopAndResetMeetingTimer,
    startNewMeetingFromDashboard,
  } = useDevice();

  const isEspAvailable = isOnline || isDemoMode;

  const [meetingTitle, setMeetingTitle] = useState<string>('Rapat Evaluasi Mingguan Tim');
  const [recordingSource, setRecordingSource] = useState<RecordingSource>(() =>
    isOnline || isDemoMode ? 'esp32' : 'mic'
  );
  const [audioDevices, setAudioDevices] = useState<AudioInputDeviceOption[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>('');

  const [isWebMicRecording, setIsWebMicRecording] = useState<boolean>(false);
  const [isStarting, setIsStarting] = useState<boolean>(false);
  const [webMicStartMs, setWebMicStartMs] = useState<number | null>(null);
  const [webMicSeconds, setWebMicSeconds] = useState<number>(0);

  const [activeMeeting, setActiveMeeting] = useState<Meeting | null>(null);
  const [showEndModal, setShowEndModal] = useState<boolean>(false);
  const [isEnding, setIsEnding] = useState<boolean>(false);
  const [isMicMuted, setIsMicMuted] = useState<boolean>(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);

  const [barHeights, setBarHeights] = useState<number[]>(Array(22).fill(8));
  const [liveChunks, setLiveChunks] = useState<TranscriptItem[]>([]);

  const transcriptScrollContainerRef = useRef<HTMLDivElement>(null);
  const recorderRef = useRef<LiveMicRecorder | null>(null);

  const isEspSessionActive =
    deviceState === 'listening' || deviceState === 'muted' || deviceState === 'processing';
  const isSessionActive = isWebMicRecording || isEspSessionActive;
  const currentElapsedSeconds = isWebMicRecording ? webMicSeconds : elapsedMeetingSeconds;

  // Sync default recording source if ESP32 comes online while still idle
  useEffect(() => {
    if (!isSessionActive && !isEspAvailable && recordingSource === 'esp32') {
      setRecordingSource('mic');
    }
  }, [isEspAvailable, isSessionActive, recordingSource]);

  // Enumerate available audio input devices (internal & external microphones)
  const refreshAudioDevices = useCallback(async () => {
    const list = await listAudioInputDevices();
    setAudioDevices(list);
    if (list.length > 0 && !selectedMicId) {
      setSelectedMicId(list[0].deviceId);
    }
  }, [selectedMicId]);

  useEffect(() => {
    refreshAudioDevices();
    const mediaDevices = navigator.mediaDevices;
    if (mediaDevices?.addEventListener) {
      mediaDevices.addEventListener('devicechange', refreshAudioDevices);
      return () => mediaDevices.removeEventListener('devicechange', refreshAudioDevices);
    }
  }, [refreshAudioDevices]);

  // Clean up web mic stream on unmount
  useEffect(() => {
    return () => {
      if (recorderRef.current) {
        recorderRef.current.cleanup();
        recorderRef.current = null;
      }
    };
  }, []);

  // Sync mute state with ESP32 when running in ESP32 mode
  useEffect(() => {
    if (!isWebMicRecording) {
      setIsMicMuted(deviceState === 'muted');
    }
  }, [deviceState, isWebMicRecording]);

  // Stopwatch for Web Microphone recording
  useEffect(() => {
    if (!isWebMicRecording || webMicStartMs === null) {
      setWebMicSeconds(0);
      return;
    }
    const tick = () => {
      setWebMicSeconds(Math.max(0, Math.floor((Date.now() - webMicStartMs) / 1000)));
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [isWebMicRecording, webMicStartMs]);

  // Fetch active recording meeting & parse 30s transcript chunks
  const fetchActiveMeeting = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('meetings')
        .select('*')
        .eq('status', 'recording')
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      setActiveMeeting(data);

      if (data?.transcript) {
        const lines = data.transcript
          .split('\n')
          .map((l: string) => l.trim())
          .filter(Boolean);
        const parsed: TranscriptItem[] = lines.map((line: string, i: number) => ({
          id: `chunk-${i + 1}`,
          speaker: `Bagian #${i + 1}`,
          role: 'Transkrip 30 Detik',
          time: `${String(Math.floor(((i + 1) * 30) / 60)).padStart(2, '0')}:${String(((i + 1) * 30) % 60).padStart(2, '0')}`,
          text: line,
        }));
        setLiveChunks(parsed);
      } else {
        setLiveChunks([]);
      }
    } catch (err) {
      console.warn('Failed to fetch active meeting:', err);
    }
  }, []);

  useEffect(() => {
    fetchActiveMeeting();
    const poll = setInterval(fetchActiveMeeting, 4000);

    const channel = supabase
      .channel('live_meeting_channel')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'meetings' },
        () => fetchActiveMeeting()
      )
      .subscribe();

    return () => {
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [fetchActiveMeeting]);

  // Waveform animation loop: real AnalyserNode frequency data for Web Mic, simulated pulse for ESP32
  useEffect(() => {
    if (isWebMicRecording) {
      const interval = setInterval(() => {
        if (recorderRef.current && !isMicMuted) {
          setBarHeights(recorderRef.current.getWaveformBars(22));
        } else {
          setBarHeights(Array(22).fill(8));
        }
      }, 120);
      return () => clearInterval(interval);
    }

    const interval = setInterval(() => {
      if (deviceState === 'listening' && !isMicMuted) {
        setBarHeights((prev) => prev.map(() => Math.floor(Math.random() * 75) + 20));
      } else {
        setBarHeights((prev) => prev.map(() => 8));
      }
    }, 800);

    return () => clearInterval(interval);
  }, [isWebMicRecording, isMicMuted, deviceState]);

  // Auto-scroll transcript container when new chunks arrive
  useEffect(() => {
    if (autoScroll && transcriptScrollContainerRef.current) {
      transcriptScrollContainerRef.current.scrollTop =
        transcriptScrollContainerRef.current.scrollHeight;
    }
  }, [liveChunks, autoScroll]);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Start Recording (either Browser Microphone or ESP32 Hardware)
  const handleStartMeeting = async () => {
    const cleanTitle = meetingTitle.trim() || 'Rapat Evaluasi Mingguan Tim';
    setIsStarting(true);

    try {
      if (recordingSource === 'mic') {
        const nowIso = new Date().toISOString();
        const { data: createdMeeting, error: createErr } = await supabase
          .from('meetings')
          .insert({
            title: cleanTitle,
            started_at: nowIso,
            status: 'recording',
            transcript: '',
          })
          .select('*')
          .single();

        if (createErr || !createdMeeting) {
          throw new Error('Gagal membuat sesi rapat baru.');
        }

        const recorder = new LiveMicRecorder(createdMeeting.id, () => {
          fetchActiveMeeting();
        });

        try {
          await recorder.start(selectedMicId || undefined);
        } catch (micErr) {
          // Clean up orphan meeting row if microphone permission was denied
          await supabase.from('meetings').delete().eq('id', createdMeeting.id);
          throw new Error(
            'Izin mikrofon ditolak atau perangkat tidak ditemukan. Periksa pengaturan izin suara di browser Anda.'
          );
        }

        recorderRef.current = recorder;
        setActiveMeeting(createdMeeting);
        setLiveChunks([]);
        setIsMicMuted(false);
        setWebMicStartMs(Date.now());
        setWebMicSeconds(0);
        setIsWebMicRecording(true);
        await refreshAudioDevices();
        setToastMessage('Perekaman mikrofon dimulai.');
      } else {
        if (!isEspAvailable) {
          setToastMessage('Alat Mochi sedang offline. Gunakan Mikrofon Perangkat atau nyalakan alat.');
          return;
        }
        await startNewMeetingFromDashboard(cleanTitle);
        await fetchActiveMeeting();
        setToastMessage('Rapat dimulai melalui Alat Mochi.');
      }
    } catch (err: any) {
      setToastMessage(err?.message || 'Gagal memulai rapat.');
    } finally {
      setIsStarting(false);
    }
  };

  // Toggle Microphone Mute
  const handleToggleMic = () => {
    const nextMuted = !isMicMuted;
    setIsMicMuted(nextMuted);

    if (isWebMicRecording && recorderRef.current) {
      recorderRef.current.setMuted(nextMuted);
    } else {
      simulateStateChange(nextMuted ? 'muted' : 'listening');
    }
    setToastMessage(nextMuted ? 'Mikrofon dijeda' : 'Mikrofon kembali aktif');
  };

  // Copy Transcript
  const handleCopyTranscript = () => {
    if (liveChunks.length === 0) {
      setToastMessage('Belum ada transkrip untuk disalin.');
      return;
    }
    const text = liveChunks.map((t) => `[${t.time}] ${t.speaker}: ${t.text}`).join('\n');
    navigator.clipboard.writeText(text);
    setToastMessage('Transkrip berhasil disalin.');
  };

  // End Meeting Workflow (supports both Browser Mic and ESP32)
  async function handleEndMeeting() {
    setIsEnding(true);
    try {
      const nowIso = new Date().toISOString();
      const finalDuration = Math.max(1, currentElapsedSeconds);
      const targetMeetingId = activeMeeting?.id;

      if (isWebMicRecording && recorderRef.current) {
        const recorder = recorderRef.current;
        recorderRef.current = null;
        await recorder.stopAndFinalize(finalDuration);
        setIsWebMicRecording(false);
        setWebMicStartMs(null);
        setWebMicSeconds(0);
      } else {
        stopAndResetMeetingTimer();
        await simulateStateChange('idle');
        await supabase
          .from('device_status')
          .update({
            state: 'idle',
            active_meeting_id: null,
          })
          .eq('id', 'mochi-01');

        if (targetMeetingId) {
          await supabase.functions.invoke('end-meeting', {
            body: { meeting_id: targetMeetingId },
          });
          await supabase.functions.invoke('ingest-audio', {
            body: { meeting_id: targetMeetingId, duration_seconds: finalDuration },
          });
        }
      }

      if (targetMeetingId) {
        await supabase
          .from('meetings')
          .update({
            status: 'completed',
            ended_at: nowIso,
            duration_seconds: finalDuration,
          })
          .eq('id', targetMeetingId);
      }

      // Close any leftover recording sessions in DB
      await supabase
        .from('meetings')
        .update({
          status: 'completed',
          ended_at: nowIso,
        })
        .eq('status', 'recording');

      setToastMessage('Rapat selesai. Membuka ringkasan rapat...');
      setShowEndModal(false);

      setTimeout(() => {
        if (targetMeetingId) {
          navigate(`/meeting/${targetMeetingId}`);
        } else {
          navigate('/');
        }
      }, 800);
    } catch (err) {
      console.error('Error ending meeting:', err);
      navigate('/');
    } finally {
      setIsEnding(false);
    }
  }

  // SVG ring progress calculations (fills smoothly every 60 seconds cycle)
  const progressRatio = (currentElapsedSeconds % 60) / 60;
  const circumference = 2 * Math.PI * 108;
  const strokeDashoffset = circumference * (1 - progressRatio);

  return (
    <div className="flex flex-col w-full pb-16">
      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />

      <div className="w-full max-w-[1520px] mx-auto px-margin md:px-margin-lg lg:px-gutter-lg py-space-lg">
        <div className="glass-shell rounded-[28px] p-4 sm:p-6 lg:p-8 flex flex-col gap-6">
          {/* Sub-Nav & Session Command Bar */}
          <div className="w-full flex flex-wrap items-center justify-between gap-space-md glass-card rounded-[22px] p-space-md">
            <div className="flex items-center gap-space-md min-w-0">
              <Link
                to="/"
                className="flex items-center gap-space-xs text-on-surface-variant hover:text-primary transition-colors text-body-semibold font-body-semibold px-space-sm py-2 min-h-[44px] rounded-xl glass-subtle hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                <span>Kembali</span>
              </Link>
              <div className="h-4 w-px bg-surface-container-highest hidden sm:block"></div>
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-space-xs">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isSessionActive
                        ? 'bg-secondary animate-pulse'
                        : 'bg-outline/40'
                    }`}
                  ></span>
                  <span className="text-xs text-secondary font-semibold">
                    {isWebMicRecording
                      ? 'Merekam via Mikrofon Perangkat'
                      : deviceState === 'listening'
                      ? 'Merekam via Alat Mochi'
                      : deviceState === 'processing'
                      ? 'Menyusun Ringkasan Rapat'
                      : 'Siap Memulai Rapat'}
                  </span>
                </div>
                <h1 className="font-headline-sm text-headline-sm text-on-surface truncate">
                  {isSessionActive && activeMeeting
                    ? activeMeeting.title
                    : meetingTitle || 'Ruang Rekaman Rapat'}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-space-sm flex-wrap">
              {!isSessionActive ? (
                <button
                  type="button"
                  onClick={handleStartMeeting}
                  disabled={isStarting}
                  className="flex items-center gap-space-xs px-space-md py-2.5 min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 transition-all shadow-sm font-body-semibold cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {isStarting ? 'progress_activity' : 'play_circle'}
                  </span>
                  <span>{isStarting ? 'Memulai...' : 'Mulai Rapat'}</span>
                </button>
              ) : (
                <>
                  {/* Mic Mute Toggle */}
                  <button
                    type="button"
                    onClick={handleToggleMic}
                    className="flex items-center gap-space-xs px-space-md py-2.5 min-h-[44px] rounded-xl glass-panel hover:scale-[1.02] text-on-surface transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span
                      className={`material-symbols-outlined text-[18px] ${
                        isMicMuted ? 'text-error' : 'text-secondary'
                      }`}
                    >
                      {isMicMuted ? 'mic_off' : 'mic'}
                    </span>
                    <span className="font-body-semibold text-body-semibold">
                      {isMicMuted ? 'Lanjutkan Suara' : 'Jeda Suara'}
                    </span>
                  </button>

                  {/* End Session Primary CTA */}
                  <button
                    type="button"
                    onClick={() => setShowEndModal(true)}
                    className="flex items-center gap-space-xs px-space-md py-2.5 min-h-[44px] rounded-xl bg-error hover:bg-error-container text-on-error transition-all shadow-sm font-body-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
                  >
                    <span className="material-symbols-outlined text-[18px]">stop_circle</span>
                    <span>Selesaikan Rapat</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Setup Card: Shown before recording starts so user can pick Mic vs ESP32 and set Title */}
          {!isSessionActive && (
            <div className="glass-card rounded-[22px] p-5 sm:p-6 flex flex-col gap-5 border border-primary/15">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Meeting Title Input */}
                <div className="lg:col-span-5 flex flex-col gap-2">
                  <label
                    htmlFor="live-meeting-title"
                    className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant"
                  >
                    Judul Rapat
                  </label>
                  <input
                    id="live-meeting-title"
                    type="text"
                    value={meetingTitle}
                    onChange={(e) => setMeetingTitle(e.target.value)}
                    placeholder="Contoh: Evaluasi Produk Mingguan"
                    className="w-full glass-panel px-4 py-3 min-h-[44px] rounded-xl text-sm text-on-surface placeholder:text-outline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                  <p className="text-xs text-on-surface-variant">
                    Anda juga dapat langsung menekan tombol sentuh pada alat Mochi tanpa membuka halaman ini.
                  </p>
                </div>

                {/* Audio Source Selector */}
                <div className="lg:col-span-7 flex flex-col gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    Pilih Sumber Perekam Suara
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Option 1: Computer / External Microphone */}
                    <button
                      type="button"
                      onClick={() => setRecordingSource('mic')}
                      className={`p-3.5 min-h-[64px] rounded-xl text-left transition-all flex items-start gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        recordingSource === 'mic'
                          ? 'glass-panel border-2 border-amber-500 shadow-sm'
                          : 'glass-subtle border border-transparent hover:bg-white/40 dark:hover:bg-white/5'
                      }`}
                    >
                      <span className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="material-symbols-outlined text-[20px]">mic</span>
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-on-surface">
                            Mikrofon Perangkat
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                            Siap
                          </span>
                        </div>
                        <p className="text-xs text-on-surface-variant mt-0.5">
                          Gunakan mikrofon bawaan laptop atau mikrofon eksternal (USB/Headset).
                        </p>
                      </div>
                    </button>

                    {/* Option 2: ESP32 Hardware */}
                    <button
                      type="button"
                      onClick={() => {
                        if (isEspAvailable) {
                          setRecordingSource('esp32');
                        } else {
                          setToastMessage(
                            'Alat Mochi belum menyala. Nyalakan alat terlebih dahulu atau gunakan Mikrofon Perangkat.'
                          );
                        }
                      }}
                      className={`p-3.5 min-h-[64px] rounded-xl text-left transition-all flex items-start gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        recordingSource === 'esp32'
                          ? 'glass-panel border-2 border-amber-500 shadow-sm'
                          : 'glass-subtle border border-transparent hover:bg-white/40 dark:hover:bg-white/5'
                      } ${!isEspAvailable ? 'opacity-65' : ''}`}
                    >
                      <span className="w-9 h-9 rounded-lg bg-primary/15 text-primary flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="material-symbols-outlined text-[20px]">memory</span>
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-on-surface">
                            Alat Mochi (ESP32)
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              isEspAvailable
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-surface-container-highest text-on-surface-variant'
                            }`}
                          >
                            {isEspAvailable ? 'Terhubung' : 'Offline'}
                          </span>
                        </div>
                        <p className="text-xs text-on-surface-variant mt-0.5">
                          {isEspAvailable
                            ? 'Rekam suara ruangan melalui mikrofon alat Mochi di meja rapat.'
                            : 'Alat sedang mati. Nyalakan alat Mochi untuk memilih opsi ini.'}
                        </p>
                      </div>
                    </button>
                  </div>

                  {/* Microphone Device Dropdown when 'mic' is selected */}
                  {recordingSource === 'mic' && audioDevices.length > 0 && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 mt-1">
                      <label
                        htmlFor="mic-device-select"
                        className="text-xs text-on-surface-variant font-medium whitespace-nowrap"
                      >
                        Input Mikrofon:
                      </label>
                      <select
                        id="mic-device-select"
                        value={selectedMicId}
                        onChange={(e) => setSelectedMicId(e.target.value)}
                        className="flex-1 glass-panel px-3 py-2 min-h-[44px] rounded-xl text-xs text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        {audioDevices.map((dev, index) => (
                          <option
                            key={dev.deviceId || index}
                            value={dev.deviceId}
                            className="bg-neutral-900 text-white"
                          >
                            {dev.label || `Mikrofon ${index + 1}`}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Main Live Workspace Grid */}
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-space-lg">
            {/* Left Column: Timer & Audio Activity (5 cols on lg) */}
            <div className="lg:col-span-5 flex flex-col gap-space-lg">
              {/* Timer Card */}
              <div className="glass-card rounded-2xl p-space-lg flex flex-col items-center justify-center relative overflow-hidden">
                <div className="w-full flex items-center justify-between mb-space-md">
                  <div className="flex items-center gap-space-xs">
                    <span className="material-symbols-outlined text-primary text-[18px]">timer</span>
                    <span className="font-label-sm text-label-sm text-on-surface-variant font-semibold">
                      Durasi Rapat Berjalan
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full glass-subtle text-on-surface-variant text-xs font-medium">
                    {isWebMicRecording
                      ? 'Mikrofon Perangkat'
                      : isEspSessionActive
                      ? 'Alat Mochi'
                      : 'Siaga'}
                  </span>
                </div>

                {/* Circular Timer */}
                <div className="relative w-60 h-60 md:w-64 md:h-64 rounded-full glass-subtle flex items-center justify-center my-space-xs shadow-inner">
                  <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 240 240">
                    <circle
                      className="text-surface-container-highest/60"
                      cx="120"
                      cy="120"
                      fill="none"
                      r="108"
                      stroke="currentColor"
                      strokeWidth="6"
                    ></circle>
                    <circle
                      className="text-primary transition-all duration-1000"
                      cx="120"
                      cy="120"
                      fill="none"
                      r="108"
                      stroke="currentColor"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      strokeLinecap="round"
                      strokeWidth="7"
                    ></circle>
                  </svg>

                  <div className="flex flex-col items-center text-center px-space-md z-10">
                    <span className="text-xs text-on-surface-variant font-medium mb-1">
                      Lama Rapat
                    </span>
                    <div className="font-display-hero text-[44px] leading-tight text-on-surface font-bold tracking-tight">
                      {formatTimer(currentElapsedSeconds)}
                    </div>
                    <div className="mt-2 px-3 py-1 rounded-full glass-panel text-xs font-medium text-secondary">
                      {!isSessionActive
                        ? 'Menunggu Rapat Dimulai'
                        : isMicMuted
                        ? 'Suara Dijeda'
                        : 'Sedang Mencatat...'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Audio Waveform Card */}
              <div className="glass-card rounded-2xl p-space-md flex flex-col gap-space-md">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-space-xs">
                    <span className="material-symbols-outlined text-secondary text-[20px]">graphic_eq</span>
                    <h2 className="font-title-md text-title-md text-on-surface font-semibold">
                      Indikator Suara
                    </h2>
                  </div>
                  <span className="text-xs text-on-surface-variant">
                    {!isSessionActive
                      ? 'Siaga'
                      : isMicMuted
                      ? 'Mikrofon Dijeda'
                      : 'Merekam Aktif (16 kHz)'}
                  </span>
                </div>

                {/* Dynamic Waveform Visualizer Bars */}
                <div className="w-full glass-subtle rounded-xl p-space-md flex items-end justify-between h-24 gap-1.5 overflow-hidden">
                  {barHeights.map((height, idx) => (
                    <div
                      key={idx}
                      className={`flex-1 rounded-full transition-all duration-150 ${
                        idx % 3 === 0 ? 'bg-primary' : 'bg-secondary'
                      }`}
                      style={{ height: `${height}%` }}
                    ></div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column: Live Streaming Transcript Container (7 cols on lg) */}
            <div className="lg:col-span-7 flex flex-col gap-space-lg">
              {/* Live Transcript Card */}
              <div className="glass-card rounded-2xl flex flex-col h-full min-h-[520px] overflow-hidden">
                {/* Transcript Header */}
                <div className="p-space-md glass-panel flex flex-wrap items-center justify-between gap-space-sm border-b border-white/40 dark:border-white/10">
                  <div className="flex items-center gap-space-sm">
                    <div className="w-8 h-8 rounded-lg glass-subtle flex items-center justify-center">
                      <span className="material-symbols-outlined text-primary text-[18px]">
                        record_voice_over
                      </span>
                    </div>
                    <div>
                      <h2 className="font-title-md text-title-md text-on-surface font-semibold">
                        Catatan Percakapan Langsung
                      </h2>
                      <p className="text-xs text-on-surface-variant">
                        Teks bertambah otomatis setiap 30 detik selama rapat berlangsung
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-space-xs">
                    {/* Auto Scroll Switch */}
                    <button
                      type="button"
                      onClick={() => setAutoScroll(!autoScroll)}
                      className="flex items-center gap-space-xs px-space-sm py-2 min-h-[40px] rounded-xl glass-subtle text-on-surface hover:scale-105 text-label-sm font-label-sm transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <span className="material-symbols-outlined text-[16px] text-primary">
                        vertical_align_bottom
                      </span>
                      <span>Gulir Otomatis: {autoScroll ? 'Aktif' : 'Mati'}</span>
                    </button>

                    {/* Copy Transcript Button */}
                    <button
                      type="button"
                      onClick={handleCopyTranscript}
                      className="flex items-center gap-space-xs px-space-sm py-2 min-h-[40px] rounded-xl glass-subtle text-on-surface hover:scale-105 text-label-sm font-label-sm transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <span className="material-symbols-outlined text-[16px]">content_copy</span>
                      <span>Salin Teks</span>
                    </button>
                  </div>
                </div>

                {/* Transcript Scrollable Body */}
                <div
                  ref={transcriptScrollContainerRef}
                  className="p-space-lg flex-1 overflow-y-auto flex flex-col gap-space-md max-h-[460px]"
                >
                  {liveChunks.length === 0 ? (
                    <div className="flex flex-col items-center justify-center p-8 text-center text-on-surface-variant/70 gap-2 my-auto">
                      <span className="material-symbols-outlined text-4xl opacity-40">graphic_eq</span>
                      <p className="font-semibold text-sm text-on-surface">
                        Belum ada transkrip percakapan
                      </p>
                      <p className="text-xs max-w-xs text-on-surface-variant">
                        {isSessionActive
                          ? 'Sedang mendengarkan percakapan. Bagian transkrip pertama akan muncul setelah 30 detik.'
                          : 'Pilih sumber suara di atas lalu klik "Mulai Rapat" untuk mulai merekam.'}
                      </p>
                    </div>
                  ) : (
                    liveChunks.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col gap-1 glass-subtle p-space-md rounded-xl transition-all hover:scale-[1.005]"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-space-xs">
                            <span className="px-2 py-0.5 rounded bg-primary/15 text-primary text-xs font-semibold">
                              {item.speaker}
                            </span>
                            <span className="font-label-sm text-label-sm text-outline">
                              {item.role}
                            </span>
                          </div>
                          <span className="text-xs text-on-surface-variant">{item.time}</span>
                        </div>
                        <p className="font-body-md text-body-md text-on-surface mt-1 leading-relaxed">
                          {item.text}
                        </p>
                      </div>
                    ))
                  )}

                  {/* Live stream indicator */}
                  {isSessionActive && !isMicMuted && (
                    <div className="p-space-md rounded-xl glass-subtle border border-dashed border-primary/40 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-secondary animate-ping"></span>
                      <span className="text-sm text-primary font-medium">
                        Mendengarkan percakapan rapat...
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal to End Session */}
      <Modal
        isOpen={showEndModal}
        onClose={() => setShowEndModal(false)}
        title="Selesaikan Rapat Sekarang?"
        description="Seluruh percakapan akan disimpan dan diringkas otomatis menjadi poin keputusan serta daftar tugas."
      >
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-surface-container text-xs text-on-surface-variant space-y-1">
            <p>
              • Durasi rapat berjalan:{' '}
              <strong className="text-on-surface">{formatTimer(currentElapsedSeconds)}</strong>
            </p>
            <p>
              • Ringkasan, keputusan penting, dan daftar tugas akan langsung tersedia setelah rapat ditutup.
            </p>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowEndModal(false)}
              disabled={isEnding}
              className="px-4 py-2.5 min-h-[44px] rounded-xl bg-surface-container-high text-on-surface font-body-semibold text-sm hover:bg-surface-bright cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Kembali ke Rapat
            </button>
            <button
              type="button"
              onClick={handleEndMeeting}
              disabled={isEnding}
              className="px-4 py-2.5 min-h-[44px] rounded-xl bg-error text-on-error font-body-semibold text-sm hover:bg-error-container shadow-sm flex items-center gap-2 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
            >
              {isEnding ? (
                <>
                  <span className="material-symbols-outlined text-[18px] animate-spin">refresh</span>
                  <span>Menyusun Ringkasan...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[18px]">check_circle</span>
                  <span>Ya, Selesaikan Rapat</span>
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

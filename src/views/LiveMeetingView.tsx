import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Modal } from '../components/ui/Modal';
import { Toast } from '../components/ui/Toast';
import { useDevice } from '../context/DeviceContext';
import { supabase } from '../lib/supabase';
import type { Meeting } from '../types/database';

const DEFAULT_STANDUP_DURATION_SEC = 900; // 15 menit

interface TranscriptItem {
  id: string;
  speaker: string;
  role: string;
  time: string;
  text: string;
}

export function LiveMeetingView() {
  const navigate = useNavigate();
  const { simulateStateChange } = useDevice();

  const [activeMeeting, setActiveMeeting] = useState<Meeting | null>(null);
  const [showEndModal, setShowEndModal] = useState<boolean>(false);
  const [isEnding, setIsEnding] = useState<boolean>(false);
  const [isMicMuted, setIsMicMuted] = useState<boolean>(false);

  // Timer state
  const [remainingSeconds, setRemainingSeconds] = useState<number>(DEFAULT_STANDUP_DURATION_SEC);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);

  // Dynamic waveform bars
  const [barHeights, setBarHeights] = useState<number[]>([
    40, 64, 96, 56, 32, 80, 96, 48, 24, 80, 96, 64, 40, 56, 96, 64, 32, 48, 80, 40, 56, 96
  ]);

  // Dynamic live transcript stream
  const [transcripts] = useState<TranscriptItem[]>([
    {
      id: '1',
      speaker: 'Andi',
      role: 'Ketua Tim',
      time: '00:23',
      text: 'Pagi semuanya, kita mulai evaluasi mingguan ya. Fokus hari ini memastikan fitur laporan bulanan siap rilis Jumat ini.',
    },
    {
      id: '2',
      speaker: 'Budi',
      role: 'Tim Produk',
      time: '01:05',
      text: 'Bagian halaman ringkasan dan ekspor laporan ke PDF sudah selesai diuji coba, tinggal merapikan tampilan di layar HP.',
    },
    {
      id: '3',
      speaker: 'Citra',
      role: 'Tim Operasional',
      time: '02:40',
      text: 'Untuk jadwal sosialisasi ke tim cabang sudah disepakati hari Senin depan pukul 10 pagi.',
    },
    {
      id: '4',
      speaker: 'Dedi',
      role: 'Tim Kualitas',
      time: '04:15',
      text: 'Semua pengujian utama sudah berjalan lancar. Catatan perbaikan kecil sudah saya masukkan ke daftar tugas.',
    },
  ]);

  const transcriptScrollContainerRef = useRef<HTMLDivElement>(null);

  // 1. Fetch current active recording meeting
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
    } catch (err) {
      console.warn('Failed to fetch active meeting, using local mock session:', err);
    }
  }, []);

  useEffect(() => {
    fetchActiveMeeting();

    const channel = supabase
      .channel('live_meeting_channel')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'meetings' },
        () => fetchActiveMeeting()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchActiveMeeting]);

  // 2. Countdown Timer Loop
  useEffect(() => {
    const interval = setInterval(() => {
      setRemainingSeconds((prev) => Math.max(0, prev - 1));
      setElapsedSeconds((prev) => prev + 1);

      // Animate waveform bars slightly
      if (!isMicMuted) {
        setBarHeights((prev) =>
          prev.map(() => Math.floor(Math.random() * 75) + 20)
        );
      } else {
        setBarHeights((prev) => prev.map(() => 8));
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isMicMuted]);

  // Auto scroll transcript
  useEffect(() => {
    if (autoScroll && transcriptScrollContainerRef.current) {
      transcriptScrollContainerRef.current.scrollTop =
        transcriptScrollContainerRef.current.scrollHeight;
    }
  }, [transcripts, autoScroll]);

  // Format time helpers
  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Toggle Mic
  const handleToggleMic = () => {
    const nextMuted = !isMicMuted;
    setIsMicMuted(nextMuted);
    simulateStateChange(nextMuted ? 'muted' : 'listening');
    setToastMessage(nextMuted ? 'Mikrofon dinonaktifkan (Muted)' : 'Mikrofon aktif (Listening)');
  };

  // Copy Partial Transcript
  const handleCopyTranscript = () => {
    const text = transcripts.map((t) => `[${t.time}] ${t.speaker}: ${t.text}`).join('\n');
    navigator.clipboard.writeText(text);
    setToastMessage('Transkrip parsial disalin ke clipboard!');
  };

  // End Meeting Workflow
  async function handleEndMeeting() {
    setIsEnding(true);
    try {
      if (activeMeeting) {
        const { error } = await supabase
          .from('meetings')
          .update({
            status: 'completed',
            ended_at: new Date().toISOString(),
            duration_seconds: elapsedSeconds,
          })
          .eq('id', activeMeeting.id);

        if (error) console.warn('Supabase meeting update error:', error);
      }

      setToastMessage('Sesi rapat berhasil diakhiri. Mengarahkan ke notulen AI...');
      setShowEndModal(false);

      setTimeout(() => {
        if (activeMeeting) {
          navigate(`/meeting/${activeMeeting.id}`);
        } else {
          navigate('/meeting/00000000-0000-0000-0000-000000000001');
        }
      }, 1000);
    } catch (err: any) {
      console.error('Error ending meeting:', err);
      navigate('/');
    } finally {
      setIsEnding(false);
    }
  }

  // SVG ring progress calculations
  const totalDuration = DEFAULT_STANDUP_DURATION_SEC;
  const progressRatio = Math.max(0, remainingSeconds / totalDuration);
  const circumference = 2 * Math.PI * 108; // r = 108
  const strokeDashoffset = circumference * (1 - progressRatio);

  return (
    <div className="flex flex-col w-full pb-16">
      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />

      <div className="w-full max-w-[1520px] mx-auto px-margin md:px-margin-lg lg:px-gutter-lg py-space-md flex flex-col gap-space-lg">
        {/* Sub-Nav & Session Command Bar */}
        <div className="w-full flex flex-wrap items-center justify-between gap-space-md bg-surface-container rounded-xl p-space-md shadow-sm border border-surface-container-highest/40">
          <div className="flex items-center gap-space-md min-w-0">
            <Link
              to="/"
              className="flex items-center gap-space-xs text-on-surface-variant hover:text-primary transition-colors text-body-semibold font-body-semibold px-space-sm py-1.5 rounded-lg hover:bg-surface-container-high"
            >
              <span className="material-symbols-outlined text-[18px]">arrow_back</span>
              <span>Kembali</span>
            </Link>
            <div className="h-4 w-px bg-surface-container-highest hidden sm:block"></div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-space-xs">
                <span className="w-2 h-2 rounded-full bg-secondary animate-pulse"></span>
                <span className="text-xs text-secondary font-semibold">
                  Rapat Sedang Berlangsung
                </span>
              </div>
              <h1 className="font-headline-sm text-headline-sm text-on-surface truncate">
                {activeMeeting ? activeMeeting.title : 'Rapat Evaluasi Mingguan Tim'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-space-sm flex-wrap">
            {/* Mic Mute Toggle */}
            <button
              type="button"
              onClick={handleToggleMic}
              className="flex items-center gap-space-xs px-space-md py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface transition-all"
            >
              <span className={`material-symbols-outlined text-[18px] ${isMicMuted ? 'text-error' : 'text-secondary'}`}>
                {isMicMuted ? 'mic_off' : 'mic'}
              </span>
              <span className="font-body-semibold text-body-semibold">
                {isMicMuted ? 'Mikrofon Mati' : 'Mikrofon Aktif'}
              </span>
            </button>

            {/* End Session Primary CTA */}
            <button
              type="button"
              onClick={() => setShowEndModal(true)}
              className="flex items-center gap-space-xs px-space-md py-2 rounded-lg bg-error hover:bg-error-container text-on-error transition-all shadow-sm font-body-semibold"
            >
              <span className="material-symbols-outlined text-[18px]">stop_circle</span>
              <span>Selesaikan Rapat</span>
            </button>
          </div>
        </div>

        {/* Main Live Workspace Grid */}
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-space-lg">
          {/* Left Column: Timer & Audio Activity (5 cols on lg) */}
          <div className="lg:col-span-5 flex flex-col gap-space-lg">
            {/* Timer Card */}
            <div className="bg-surface-container rounded-xl p-space-lg flex flex-col items-center justify-center relative overflow-hidden shadow-sm border border-surface-container-highest/40">
              <div className="w-full flex items-center justify-between mb-space-md">
                <div className="flex items-center gap-space-xs">
                  <span className="material-symbols-outlined text-primary text-[18px]">timer</span>
                  <span className="font-label-sm text-label-sm text-on-surface-variant font-semibold">
                    Pengatur Waktu Rapat
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant text-xs font-medium">
                  Target 15 Menit
                </span>
              </div>

              {/* Circular Timer */}
              <div className="relative w-60 h-60 md:w-64 md:h-64 rounded-full bg-surface-container-lowest flex items-center justify-center my-space-xs">
                <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 240 240">
                  <circle
                    className="text-surface-container-highest"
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
                    Sisa Waktu
                  </span>
                  <div className="font-display-hero text-[44px] leading-tight text-on-surface font-bold tracking-tight">
                    {formatTimer(remainingSeconds)}
                  </div>
                  <div className="mt-2 px-3 py-1 rounded-full bg-surface-container-high text-xs font-medium text-secondary">
                    {isMicMuted ? 'Rekaman Dijeda' : 'Sedang Mencatat...'}
                  </div>
                </div>
              </div>

              {/* Quick Summary Under Timer */}
              <div className="w-full grid grid-cols-2 gap-space-sm mt-space-md pt-space-sm">
                <div className="bg-surface-container-low rounded-lg p-space-sm text-center">
                  <span className="text-xs text-on-surface-variant block">
                    Waktu Berjalan
                  </span>
                  <span className="font-title-md text-title-md text-on-surface font-semibold">
                    {formatTimer(elapsedSeconds)}
                  </span>
                </div>
                <div className="bg-surface-container-low rounded-lg p-space-sm text-center">
                  <span className="text-xs text-on-surface-variant block">
                    Peserta Terdeteksi
                  </span>
                  <span className="font-title-md text-title-md text-primary font-semibold">
                    4 Orang
                  </span>
                </div>
              </div>
            </div>

            {/* Audio Waveform Card */}
            <div className="bg-surface-container rounded-xl p-space-md flex flex-col gap-space-md shadow-sm border border-surface-container-highest/40">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-space-xs">
                  <span className="material-symbols-outlined text-secondary text-[20px]">graphic_eq</span>
                  <h2 className="font-title-md text-title-md text-on-surface font-semibold">
                    Indikator Suara
                  </h2>
                </div>
                <span className="text-xs text-on-surface-variant">
                  {isMicMuted ? 'Mikrofon Nonaktif' : 'Suara Jernih'}
                </span>
              </div>

              {/* Dynamic Waveform Visualizer Bars */}
              <div className="w-full bg-surface-container-lowest rounded-lg p-space-md flex items-end justify-between h-24 gap-1.5 overflow-hidden">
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
            <div className="bg-surface-container rounded-xl flex flex-col h-full min-h-[520px] shadow-sm border border-surface-container-highest/40 overflow-hidden">
              {/* Transcript Header */}
              <div className="p-space-md bg-surface-container-high flex flex-wrap items-center justify-between gap-space-sm border-b border-surface-container-highest/40">
                <div className="flex items-center gap-space-sm">
                  <div className="w-8 h-8 rounded-lg bg-surface-container-highest flex items-center justify-center">
                    <span className="material-symbols-outlined text-primary text-[18px]">record_voice_over</span>
                  </div>
                  <div>
                    <h2 className="font-title-md text-title-md text-on-surface font-semibold">
                      Catatan Percakapan Langsung
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                      Teks otomatis muncul saat peserta berbicara
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-space-xs">
                  {/* Auto Scroll Switch */}
                  <button
                    type="button"
                    onClick={() => setAutoScroll(!autoScroll)}
                    className="flex items-center gap-space-xs px-space-sm py-1.5 rounded-lg bg-surface-container text-on-surface hover:bg-surface-container-lowest text-label-sm font-label-sm transition-colors"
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
                    className="flex items-center gap-space-xs px-space-sm py-1.5 rounded-lg bg-surface-container text-on-surface hover:bg-surface-container-lowest text-label-sm font-label-sm transition-colors"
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
                {transcripts.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-1 bg-surface-container-low p-space-md rounded-xl transition-all hover:bg-surface-container-high"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-space-xs">
                        <span className="px-2 py-0.5 rounded bg-primary/15 text-primary text-xs font-semibold">
                          {item.speaker}
                        </span>
                        <span className="font-label-sm text-label-sm text-outline">{item.role}</span>
                      </div>
                      <span className="text-xs text-on-surface-variant">
                        {item.time}
                      </span>
                    </div>
                    <p className="font-body-md text-body-md text-on-surface mt-1 leading-relaxed">
                      {item.text}
                    </p>
                  </div>
                ))}

                {/* Live stream indicator */}
                <div className="p-space-md rounded-xl bg-surface-container-lowest border border-dashed border-primary/40 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-secondary animate-ping"></span>
                  <span className="text-sm text-primary font-medium">
                    Mendengarkan percakapan rapat...
                  </span>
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
        description="Mochi akan menyimpan seluruh percakapan dan otomatis membuat ringkasan rapat serta daftar tugas."
      >
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-surface-container text-xs text-on-surface-variant space-y-1">
            <p>• Durasi rapat berjalan: <strong className="text-on-surface">{formatTimer(elapsedSeconds)}</strong></p>
            <p>• Ringkasan, keputusan penting, dan daftar tugas akan langsung tersedia setelah rapat ditutup.</p>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowEndModal(false)}
              className="px-4 py-2 rounded-xl bg-surface-container-high text-on-surface font-body-semibold text-sm hover:bg-surface-bright"
            >
              Kembali ke Rapat
            </button>
            <button
              type="button"
              onClick={handleEndMeeting}
              disabled={isEnding}
              className="px-4 py-2 rounded-xl bg-error text-on-error font-body-semibold text-sm hover:bg-error-container shadow-sm flex items-center gap-2 disabled:opacity-50"
            >
              {isEnding ? (
                <>
                  <span className="material-symbols-outlined text-[18px] animate-spin">refresh</span>
                  <span>Menyimpan Catatan...</span>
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

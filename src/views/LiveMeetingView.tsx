import { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Mic,
  StopCircle,
  Volume2,
  ArrowLeft,
  Clock,
  FileText,
  AlertTriangle,
  Play,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Toast } from '../components/ui/Toast';
import { useDevice } from '../context/DeviceContext';
import { supabase } from '../lib/supabase';
import type { Meeting } from '../types/database';

const DEFAULT_STANDUP_DURATION_SEC = 900; // 15 menit (FR-4.3.1)

export function LiveMeetingView() {
  const navigate = useNavigate();
  const { deviceState, isOnline, simulateStateChange } = useDevice();

  const [activeMeeting, setActiveMeeting] = useState<Meeting | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [showEndModal, setShowEndModal] = useState<boolean>(false);
  const [isEnding, setIsEnding] = useState<boolean>(false);
  const [isStarting, setIsStarting] = useState<boolean>(false);

  // Timer state
  const [remainingSeconds, setRemainingSeconds] = useState<number>(DEFAULT_STANDUP_DURATION_SEC);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Transcript auto-scroll
  const transcriptContainerRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef<boolean>(true);

  // 1. Fetch current active recording meeting (AC-020 & AC-024)
  async function fetchActiveMeeting() {
    try {
      setIsLoading(true);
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
      console.error('Failed to fetch active meeting:', err);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    fetchActiveMeeting();
  }, []);

  // 2. Realtime Subscription on active meeting updates (AC-022, AC-023)
  useEffect(() => {
    if (!activeMeeting?.id) return;

    const channel = supabase
      .channel(`active_meeting_${activeMeeting.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'meetings',
          filter: `id=eq.${activeMeeting.id}`,
        },
        (payload) => {
          const updated = payload.new as Meeting;
          if (updated) {
            setActiveMeeting(updated);

            // AC-023: If status changed to completed, auto navigate to meeting detail
            if (updated.status === 'completed') {
              setToastMessage('Pemrosesan AI selesai! Membuka notulen...');
              setTimeout(() => {
                navigate(`/meeting/${updated.id}`);
              }, 1200);
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeMeeting?.id, navigate]);

  // 3. Countdown Timer tick (AC-020 & FR-4.3.1)
  useEffect(() => {
    if (!activeMeeting?.started_at) return;

    function updateRemaining() {
      const startedAtMs = new Date(activeMeeting!.started_at).getTime();
      const nowMs = Date.now();
      const elapsedSec = Math.floor((nowMs - startedAtMs) / 1000);
      const rem = DEFAULT_STANDUP_DURATION_SEC - elapsedSec;
      setRemainingSeconds(rem);
    }

    updateRemaining();
    const interval = setInterval(updateRemaining, 1000);

    return () => clearInterval(interval);
  }, [activeMeeting?.started_at]);

  // 4. Handle user scroll detection for auto-scroll lock (AC-022)
  function handleTranscriptScroll() {
    const el = transcriptContainerRef.current;
    if (!el) return;
    const isAtBottom = el.scrollHeight - el.scrollTop <= el.clientHeight + 40;
    shouldAutoScrollRef.current = isAtBottom;
  }

  // Auto-scroll when transcript changes (if locked to bottom)
  useEffect(() => {
    if (shouldAutoScrollRef.current && transcriptContainerRef.current) {
      transcriptContainerRef.current.scrollTop = transcriptContainerRef.current.scrollHeight;
    }
  }, [activeMeeting?.transcript]);

  // Calculate timer display parameters
  const isOvertime = remainingSeconds <= 0;
  const isWarning = remainingSeconds <= 120 && remainingSeconds > 0;
  const absRemaining = Math.abs(remainingSeconds);
  const displayMins = Math.floor(absRemaining / 60);
  const displaySecs = absRemaining % 60;
  const timeFormatted = `${String(displayMins).padStart(2, '0')}:${String(displaySecs).padStart(2, '0')}`;

  // SVG circular dial progress
  const progressRatio = Math.max(0, Math.min(1, remainingSeconds / DEFAULT_STANDUP_DURATION_SEC));
  const strokeDashoffset = 276 * (1 - progressRatio);

  // Action: Start New Standup Session (AC-024)
  async function handleStartMeeting() {
    try {
      setIsStarting(true);
      const nowIso = new Date().toISOString();
      const dateFormatted = new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });

      const { data, error } = await supabase
        .from('meetings')
        .insert({
          title: `Daily Standup Tim: ${dateFormatted}`,
          status: 'recording',
          started_at: nowIso,
          transcript: '[00:01] Sesi standup dimulai. Mochi aktif merekam percakapan.\n',
        })
        .select()
        .single();

      if (error) throw error;

      setActiveMeeting(data);
      await simulateStateChange('listening');
      setToastMessage('Sesi standup baru berhasil dimulai!');
    } catch (err) {
      console.error('Failed to start meeting:', err);
      setToastMessage('Gagal memulai sesi baru. Periksa koneksi.');
    } finally {
      setIsStarting(false);
    }
  }

  // Action: End Meeting with AI processing pipeline simulation (AC-023)
  async function handleConfirmEnd() {
    if (!activeMeeting) return;
    try {
      setIsEnding(true);

      const elapsed = Math.max(1, DEFAULT_STANDUP_DURATION_SEC - remainingSeconds);
      const nowIso = new Date().toISOString();

      // 1. Update meetings to 'processing'
      await supabase
        .from('meetings')
        .update({
          status: 'processing',
          ended_at: nowIso,
          duration_seconds: elapsed,
        })
        .eq('id', activeMeeting.id);

      // 2. Update device status state to 'processing'
      await simulateStateChange('processing');

      // 3. Complete processing: Write summary and decisions for demo
      setTimeout(async () => {
        const sampleSummary =
          'Rapat standup membahas sinkronisasi modul live streaming dan antarmuka Warm Minimalism. Tim mengonfirmasi kesiapan integrasi perangkat mikrokontroler ESP32-S3 dan audio visualizer.';

        await supabase
          .from('meetings')
          .update({
            status: 'completed',
            summary: sampleSummary,
            sentiment: 'Produktif',
            urgency: 'Normal',
          })
          .eq('id', activeMeeting.id);

        // Add decisions if not present
        await supabase.from('decisions').insert([
          {
            meeting_id: activeMeeting.id,
            content: 'Gunakan interval 10 detik untuk heartbeat dan batas toleransi offline 30 detik.',
          },
          {
            meeting_id: activeMeeting.id,
            content: 'Pastikan transkrip dan notulen dapat diunduh dalam format Markdown dan PDF.',
          },
        ]);

        // Add action item
        await supabase.from('action_items').insert([
          {
            meeting_id: activeMeeting.id,
            task: 'Lakukan uji coba demonstrasi skenario AC-020 hingga AC-024.',
            assignee: 'Tim Pengembang',
            is_completed: false,
          },
        ]);

        await simulateStateChange('idle');
        setIsEnding(false);
        setShowEndModal(false);
        navigate(`/meeting/${activeMeeting.id}`);
      }, 1500);
    } catch (err) {
      console.error('Failed to end meeting:', err);
      setIsEnding(false);
      setToastMessage('Gagal mengakhiri rapat.');
    }
  }

  // Audio Equalizer Bar Heights
  const isListening = isOnline && deviceState === 'listening';
  const barHeights = [45, 80, 60, 95, 70, 90, 50, 100, 65, 85, 55, 75];

  return (
    <div className="space-y-6 max-w-4xl mx-auto animate-in fade-in duration-200">
      <Toast
        message={toastMessage}
        type="info"
        onClose={() => setToastMessage(null)}
      />

      {/* Top Header Controls */}
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/')}
          leftIcon={<ArrowLeft className="w-4 h-4" />}
        >
          Kembali ke Dashboard
        </Button>

        {activeMeeting && (
          <Button
            variant="danger"
            size="md"
            leftIcon={<StopCircle className="w-4 h-4" />}
            onClick={() => setShowEndModal(true)}
          >
            Akhiri Rapat
          </Button>
        )}
      </div>

      {isLoading ? (
        <Card className="p-8 text-center space-y-4">
          <Clock className="w-8 h-8 text-accent animate-pulse mx-auto" />
          <p className="text-sm text-secondary">Memeriksa status sesi standup aktif...</p>
        </Card>
      ) : !activeMeeting ? (
        /* Empty State (AC-024) */
        <Card className="p-8 md:p-12 text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-full bg-accent-light flex items-center justify-center text-accent">
            <Clock className="w-8 h-8" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h1 className="text-xl font-bold text-primary">Tidak Ada Rapat Aktif</h1>
            <p className="text-xs text-secondary leading-relaxed">
              Tidak ada rapat aktif. Mulai rapat dari perangkat Mochi atau tekan tombol di bawah untuk memulai sesi standup baru.
            </p>
          </div>
          <div className="pt-2 flex items-center justify-center gap-3">
            <Button
              variant="primary"
              size="md"
              onClick={handleStartMeeting}
              isLoading={isStarting}
              leftIcon={<Play className="w-4 h-4" />}
            >
              Mulai Sesi Standup Baru
            </Button>
            <Link to="/">
              <Button variant="secondary" size="md">
                Buka Riwayat Rapat
              </Button>
            </Link>
          </div>
        </Card>
      ) : (
        /* Active Standup Session Screen (AC-020, AC-021, AC-022, AC-023) */
        <>
          <Card className="p-8 text-center space-y-6">
            <div className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-accent">
                Sesi Standup Sedang Berlangsung
              </span>
              <h1 className="text-2xl font-bold text-primary tracking-tight">
                {activeMeeting.title}
              </h1>
              <p className="text-xs text-secondary">
                Sinkronisasi real-time dengan layar bulat GC9A01 robot Mochi
              </p>
            </div>

            {/* Circular Hardware Dial Session Timer (AC-020) */}
            <div className="relative w-52 h-52 mx-auto flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  className="stroke-border"
                  strokeWidth="5.5"
                  fill="transparent"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  className={`transition-all duration-500 ${
                    isOvertime
                      ? 'stroke-red-500'
                      : isWarning
                      ? 'stroke-amber-500'
                      : 'stroke-accent'
                  }`}
                  strokeWidth="5.5"
                  strokeDasharray="276"
                  strokeDashoffset={isOvertime ? 0 : strokeDashoffset}
                  strokeLinecap="round"
                  fill="transparent"
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <Clock
                  className={`w-5 h-5 mb-1 ${
                    isOvertime
                      ? 'text-red-500'
                      : isWarning
                      ? 'text-amber-500 animate-bounce'
                      : 'text-secondary'
                  }`}
                  aria-hidden="true"
                />
                <span
                  className={`text-4xl font-mono font-bold tracking-tight tabular-nums ${
                    isOvertime
                      ? 'text-red-600'
                      : isWarning
                      ? 'text-amber-600 animate-pulse'
                      : 'text-primary'
                  }`}
                >
                  {isOvertime ? `+${timeFormatted}` : timeFormatted}
                </span>
                <span
                  className={`text-[11px] font-semibold mt-1 uppercase tracking-wider ${
                    isOvertime
                      ? 'text-red-600'
                      : isWarning
                      ? 'text-amber-600'
                      : 'text-tertiary'
                  }`}
                >
                  {isOvertime ? 'OVERTIME' : isWarning ? 'WAKTU MENIPIS' : 'SISA WAKTU'}
                </span>
              </div>
            </div>

            {/* Warning Alert if <= 2 min */}
            {isWarning && (
              <div
                role="status"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 text-xs font-medium animate-pulse"
              >
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Peringatan: Sisa waktu standup kurang dari 2 menit.</span>
              </div>
            )}

            {/* Acoustic Equalizer Waveform Visualizer (AC-021) */}
            <div className="space-y-2 pt-2">
              <div
                className="flex items-center justify-center gap-2 h-12"
                aria-label={isListening ? 'Mikrofon mendeteksi audio' : 'Mikrofon tidak aktif'}
              >
                {barHeights.map((height, i) => (
                  <span
                    key={i}
                    className={`w-2 rounded-full transition-all duration-200 ${
                      isListening
                        ? 'bg-accent animate-pulse'
                        : 'bg-secondary/25 h-1.5'
                    }`}
                    style={
                      isListening
                        ? {
                            height: `${height}%`,
                            animationDelay: `${i * 70}ms`,
                          }
                        : { height: '6px' }
                    }
                  />
                ))}
              </div>

              <div className="flex items-center justify-center gap-2 text-xs text-secondary">
                <Volume2
                  className={`w-3.5 h-3.5 ${isListening ? 'text-accent' : 'text-tertiary'}`}
                  aria-hidden="true"
                />
                <span>
                  {isListening
                    ? 'Mikrofon Mochi aktif merekam suara peserta standup'
                    : 'Mikrofon dalam kondisi senyap / tidak merekam'}
                </span>
              </div>
            </div>
          </Card>

          {/* Live Transcript Streaming Container (AC-022) */}
          <Card>
            <div className="p-5 border-b border-border/60 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-accent" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-primary">Live Transkrip Streaming</h2>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-ping" />
                <span>Auto-Sync Realtime</span>
              </span>
            </div>

            <div
              ref={transcriptContainerRef}
              onScroll={handleTranscriptScroll}
              className="p-5 font-mono text-xs leading-relaxed text-secondary bg-card-hover/40 rounded-b-lg max-h-60 overflow-y-auto space-y-2 select-text"
              aria-live="polite"
              aria-label="Aliran transkrip percakapan"
            >
              {activeMeeting.transcript ? (
                activeMeeting.transcript.split('\n').filter(Boolean).map((line, idx) => (
                  <p key={idx} className="hover:text-primary transition-colors">
                    {line}
                  </p>
                ))
              ) : (
                <p className="italic text-tertiary">Belum ada audio yang diproses.</p>
              )}

              {isListening && (
                <div className="flex items-center gap-1.5 text-accent animate-pulse font-sans text-xs pt-1">
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mendengarkan percakapan masuk...</span>
                </div>
              )}
            </div>
          </Card>

          {/* End Meeting Confirmation Modal (AC-023) */}
          <Modal
            isOpen={showEndModal}
            onClose={() => !isEnding && setShowEndModal(false)}
            title="Akhiri Sesi Rapat?"
            description="Audio percakapan akan diproses oleh pipeline AI Groq Whisper dan LLaMA 3 untuk menghasilkan ringkasan eksekutif, keputusan, dan tugas."
          >
            <div className="space-y-4">
              <p className="text-xs text-secondary leading-relaxed">
                Setelah dikonfirmasi, sistem akan menghentikan rekaman perangkat dan mengarahkan Anda ke notulen resmi setelah analisis selesai.
              </p>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  variant="outline"
                  size="md"
                  onClick={() => setShowEndModal(false)}
                  disabled={isEnding}
                >
                  Batal
                </Button>
                <Button
                  variant="danger"
                  size="md"
                  onClick={handleConfirmEnd}
                  isLoading={isEnding}
                >
                  {isEnding ? 'Memproses Notulen...' : 'Konfirmasi Akhiri'}
                </Button>
              </div>
            </div>
          </Modal>
        </>
      )}
    </div>
  );
}

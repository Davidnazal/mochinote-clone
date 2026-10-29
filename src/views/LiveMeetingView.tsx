import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, StopCircle, Volume2, ArrowLeft, Clock, FileText } from 'lucide-react';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { supabase } from '../lib/supabase';
import type { DeviceStatus } from '../types/database';

export function LiveMeetingView() {
  const navigate = useNavigate();
  const [deviceStatus, setDeviceStatus] = useState<DeviceStatus | null>(null);
  const [showEndModal, setShowEndModal] = useState<boolean>(false);
  const [isEnding, setIsEnding] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(145); // simulated active timer

  useEffect(() => {
    // Initial fetch of device status
    async function fetchDevice() {
      const { data } = await supabase
        .from('device_status')
        .select('*')
        .eq('id', 'mochi-01')
        .single();
      if (data) setDeviceStatus(data);
    }
    fetchDevice();

    // Timer tick
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const totalLimit = 15 * 60; // 15 mins
  const remaining = Math.max(0, totalLimit - elapsedSeconds);
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const isOvertime = remaining === 0;

  async function handleConfirmEnd() {
    try {
      setIsEnding(true);
      // Update device state to processing
      await supabase
        .from('device_status')
        .update({ state: 'processing', updated_at: new Date().toISOString() })
        .eq('id', 'mochi-01');

      // Brief delay to simulate Edge Function triggering AI summarization
      setTimeout(() => {
        setIsEnding(false);
        setShowEndModal(false);
        navigate('/');
      }, 1000);
    } catch (err) {
      console.error('Error ending meeting:', err);
      setIsEnding(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto animate-in fade-in duration-200">
      {/* Back button & Title */}
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/')}
          leftIcon={<ArrowLeft className="w-4 h-4" />}
        >
          Kembali ke Dashboard
        </Button>

        <div className="flex items-center gap-2">
          <Button
            variant="danger"
            size="md"
            leftIcon={<StopCircle className="w-4 h-4" />}
            onClick={() => setShowEndModal(true)}
          >
            Akhiri Rapat
          </Button>
        </div>
      </div>

      {/* Main Standup Dial & Audio Visualizer Card */}
      <Card className="p-8 text-center space-y-6">
        <div className="space-y-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-accent">
            Live Standup Monitor
          </span>
          <h1 className="text-2xl font-bold text-primary">
            Sesi Standup Tim Sedang Berlangsung
          </h1>
          <p className="text-xs text-secondary">
            Sinkronisasi real-time dengan layar bulat GC9A01 robot Mochi
          </p>
        </div>

        {/* Circular Display Representation */}
        <div className="relative w-48 h-48 mx-auto flex items-center justify-center">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
            <circle
              cx="50"
              cy="50"
              r="44"
              className="stroke-border"
              strokeWidth="6"
              fill="transparent"
            />
            <circle
              cx="50"
              cy="50"
              r="44"
              className={isOvertime ? 'stroke-red-500' : 'stroke-accent'}
              strokeWidth="6"
              strokeDasharray="276"
              strokeDashoffset={276 * (1 - remaining / totalLimit)}
              strokeLinecap="round"
              fill="transparent"
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <Clock className="w-5 h-5 text-secondary mb-1" aria-hidden="true" />
            <span className="text-3xl font-mono font-bold text-primary tracking-tight">
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </span>
            <span className="text-[11px] text-tertiary mt-0.5">
              {isOvertime ? 'WAKTU HABIS' : 'SISA WAKTU'}
            </span>
          </div>
        </div>

        {/* Acoustic Waveform Indicator */}
        <div className="space-y-2">
          <div className="flex items-center justify-center gap-1.5 h-10">
            {[40, 75, 55, 90, 60, 85, 45, 95, 65, 80, 50, 70].map((height, i) => (
              <span
                key={i}
                className="w-1.5 rounded-full bg-blue-500 transition-all duration-200 animate-pulse"
                style={{
                  height: `${height}%`,
                  animationDelay: `${i * 80}ms`,
                }}
              />
            ))}
          </div>
          <div className="flex items-center justify-center gap-2 text-xs text-secondary">
            <Volume2 className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
            <span>Mikrofon INMP441 aktif mendeteksi audio percakapan</span>
            {deviceStatus && (
              <span className="text-tertiary">| Sinyal WiFi: {deviceStatus.wifi_rssi} dBm</span>
            )}
          </div>
        </div>
      </Card>

      {/* Streaming Transcript Preview Container */}
      <Card>
        <div className="p-5 border-b border-border/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-accent" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-primary">Live Transkrip Sementara</h2>
          </div>
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-blue-50 text-blue-700">
            Streaming via Groq
          </span>
        </div>
        <CardContent className="space-y-3 font-mono text-xs leading-relaxed text-secondary bg-card-hover/40 rounded-b-lg p-5">
          <p>[00:05] Budi: Halo tim, agenda standup hari ini adalah integrasi modul UI.</p>
          <p>[00:25] Siti: Dari sisi backend, publikasi Supabase Realtime sudah aktif.</p>
          <p>[01:10] Andi: Saya sedang memverifikasi responsivitas pada layar mobile dan desktop.</p>
          <div className="flex items-center gap-1.5 text-accent animate-pulse font-sans text-xs">
            <Mic className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mendengarkan ucapan selanjutnya...</span>
          </div>
        </CardContent>
      </Card>

      {/* End Meeting Confirmation Modal */}
      <Modal
        isOpen={showEndModal}
        onClose={() => setShowEndModal(false)}
        title="Akhiri Sesi Rapat?"
        description="Audio percakapan akan dikirimkan ke Groq LLaMA 3 untuk diringkas dan diekstrak menjadi notulen resmi."
      >
        <div className="space-y-4">
          <p className="text-xs text-secondary leading-relaxed">
            Pastikan seluruh peserta telah menyampaikan pembaruan status sebelum mengakhiri sesi.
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
              Ya, Akhiri Sekarang
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

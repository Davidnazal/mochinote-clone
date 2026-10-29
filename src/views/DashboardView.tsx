import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, CheckCircle2, Calendar, Radio, ArrowRight, AlertCircle, RefreshCw } from 'lucide-react';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { SentimentBadge, UrgencyBadge } from '../components/ui/Badge';
import { MetricCardSkeleton, Skeleton } from '../components/ui/Skeleton';
import { supabase } from '../lib/supabase';
import type { Meeting } from '../types/database';

export function DashboardView() {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [pendingTasksCount, setPendingTasksCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function loadDashboardData() {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      // Fetch meetings
      const { data: meetingsData, error: meetingsError } = await supabase
        .from('meetings')
        .select('*')
        .order('started_at', { ascending: false });

      if (meetingsError) throw meetingsError;
      setMeetings(meetingsData || []);

      // Fetch pending action items count
      const { count, error: tasksError } = await supabase
        .from('action_items')
        .select('*', { count: 'exact', head: true })
        .eq('is_completed', false);

      if (!tasksError && count !== null) {
        setPendingTasksCount(count);
      }
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
      setErrorMessage('Gagal memuat data dari database. Silakan periksa koneksi.');
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadDashboardData();
  }, []);

  const totalMeetings = meetings.length;
  const avgDurationMinutes =
    totalMeetings > 0
      ? Math.round(
          meetings.reduce((acc, curr) => acc + (curr.duration_seconds || 0), 0) /
            totalMeetings /
            60
        )
      : 0;

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Hero Greeting & Quick Action */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card rounded-lg p-6 md:p-8 border border-border shadow-warm-sm">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-accent-light text-accent text-xs font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-accent"></span>
            <span>Ambient Standup Assistant</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-primary tracking-tight">
            Selamat Datang di Mochi Dashboard
          </h1>
          <p className="text-secondary text-sm max-w-xl leading-relaxed">
            Pantau status perangkat ESP32, rekaman rapat standup real-time, dan rangkuman tugas otomatis dari AI.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link to="/meeting/live">
            <Button
              variant="primary"
              size="lg"
              leftIcon={<Radio className="w-4 h-4 animate-pulse" />}
            >
              Pantau Standup Live
            </Button>
          </Link>
        </div>
      </section>

      {/* Error State Banner */}
      {errorMessage && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-800 rounded-lg p-4 flex items-center justify-between text-sm"
        >
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={loadDashboardData}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Coba Lagi
          </Button>
        </div>
      )}

      {/* Metric Cards Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5" aria-label="Ringkasan Metrik">
        {isLoading ? (
          <>
            <MetricCardSkeleton />
            <MetricCardSkeleton />
            <MetricCardSkeleton />
          </>
        ) : (
          <>
            <Card className="hover:border-accent/40">
              <CardContent className="space-y-2">
                <div className="flex items-center justify-between text-secondary">
                  <span className="text-xs font-medium uppercase tracking-wider">Total Pertemuan</span>
                  <Calendar className="w-4 h-4 text-accent" aria-hidden="true" />
                </div>
                <div className="text-3xl font-bold text-primary tracking-tight">
                  {totalMeetings}
                </div>
                <p className="text-xs text-tertiary">Sesi rapat terekam di sistem</p>
              </CardContent>
            </Card>

            <Card className="hover:border-accent/40">
              <CardContent className="space-y-2">
                <div className="flex items-center justify-between text-secondary">
                  <span className="text-xs font-medium uppercase tracking-wider">Tugas Menunggu</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                </div>
                <div className="text-3xl font-bold text-primary tracking-tight">
                  {pendingTasksCount}
                </div>
                <p className="text-xs text-tertiary">Action items aktif untuk tim</p>
              </CardContent>
            </Card>

            <Card className="hover:border-accent/40">
              <CardContent className="space-y-2">
                <div className="flex items-center justify-between text-secondary">
                  <span className="text-xs font-medium uppercase tracking-wider">Rata-rata Durasi</span>
                  <Clock className="w-4 h-4 text-accent" aria-hidden="true" />
                </div>
                <div className="text-3xl font-bold text-primary tracking-tight">
                  {avgDurationMinutes > 0 ? `${avgDurationMinutes} mnt` : '15 mnt'}
                </div>
                <p className="text-xs text-tertiary">Batas target standup 15 menit</p>
              </CardContent>
            </Card>
          </>
        )}
      </section>

      {/* Recent Meetings Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-primary">Riwayat Rapat Terbaru</h2>
            <p className="text-xs text-secondary">Hasil notulen dan daftar tugas yang diekstrak AI</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={loadDashboardData}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Segarkan
          </Button>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-20 w-full rounded-lg" />
            <Skeleton className="h-20 w-full rounded-lg" />
          </div>
        ) : meetings.length === 0 ? (
          /* Empty State per Antislop R-27 */
          <Card className="p-8 text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-full bg-accent-light flex items-center justify-center text-accent">
              <Calendar className="w-6 h-6" aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-primary">Belum Ada Sesi Rapat</h3>
            <p className="text-xs text-secondary max-w-sm mx-auto">
              Ketika robot Mochi mulai merekam sesi standup, rangkuman dan daftar tugas akan muncul secara otomatis di sini.
            </p>
            <div className="pt-2">
              <Link to="/meeting/live">
                <Button variant="primary" size="sm">
                  Buka Ruang Standup Live
                </Button>
              </Link>
            </div>
          </Card>
        ) : (
          <div className="space-y-3">
            {meetings.map((meeting) => (
              <Card
                key={meeting.id}
                className="hover:border-accent/40 hover:shadow-warm-md transition-all group"
              >
                <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-semibold text-primary group-hover:text-accent transition-colors">
                        {meeting.title}
                      </h3>
                      <SentimentBadge sentiment={meeting.sentiment} />
                      <UrgencyBadge urgency={meeting.urgency} />
                    </div>
                    <p className="text-xs text-secondary line-clamp-1 max-w-2xl">
                      {meeting.summary || 'Transkrip sedang diproses oleh LLaMA 3'}
                    </p>
                    <div className="flex items-center gap-4 text-xs text-tertiary">
                      <span>{new Date(meeting.started_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                      <span>Durasi: {Math.round(meeting.duration_seconds / 60)} menit</span>
                      <span className="capitalize">Status: {meeting.status}</span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    <Link to={`/meeting/${meeting.id}`}>
                      <Button
                        variant="secondary"
                        size="sm"
                        rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                      >
                        Buka Detail
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

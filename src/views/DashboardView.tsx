import { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Clock,
  CheckCircle2,
  Calendar,
  Radio,
  ArrowRight,
  AlertCircle,
  RefreshCw,
  Search,
  Filter,
  CheckSquare,
  Share2,
} from 'lucide-react';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { SentimentBadge, UrgencyBadge } from '../components/ui/Badge';
import { MetricCardSkeleton, Skeleton } from '../components/ui/Skeleton';
import { useDevice } from '../context/DeviceContext';
import demoMeetingsData from '../data/demo-meetings.json';
import { supabase } from '../lib/supabase';
import type { MeetingWithCounts } from '../types/database';

export function DashboardView() {
  const { isDemoMode } = useDevice();
  const [meetings, setMeetings] = useState<MeetingWithCounts[]>([]);
  const [pendingTasksCount, setPendingTasksCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [selectedSentiment, setSelectedSentiment] = useState<string>('Semua');

  // Debounce search input by 300ms per FR-4.2.3 & AC-012
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);

    return () => clearTimeout(handler);
  }, [searchQuery]);

  async function loadDashboardData() {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      // 1. Fetch meetings with counts (FR-4.2.2)
      const { data: meetingsData, error: mError } = await supabase
        .from('meetings')
        .select(`
          *,
          action_items (id, is_completed),
          decisions (id)
        `)
        .order('started_at', { ascending: false });

      if (mError) throw mError;

      // Map relational counts to MeetingWithCounts
      const mapped: MeetingWithCounts[] = (meetingsData || []).map((m: any) => {
        const actionItemsList = m.action_items || [];
        const decisionsList = m.decisions || [];
        return {
          id: m.id,
          title: m.title,
          started_at: m.started_at,
          ended_at: m.ended_at,
          duration_seconds: m.duration_seconds || 0,
          status: m.status,
          summary: m.summary,
          sentiment: m.sentiment,
          urgency: m.urgency,
          transcript: m.transcript,
          created_at: m.created_at,
          task_count: actionItemsList.length,
          completed_task_count: actionItemsList.filter((a: any) => a.is_completed).length,
          decision_count: decisionsList.length,
        };
      });

      setMeetings(mapped);

      // Fallback to static demo data if in demo mode and no DB meetings (AC-063)
      if (mapped.length === 0 && isDemoMode) {
        const demoMapped: MeetingWithCounts[] = (demoMeetingsData as any[]).map((d) => ({
          ...d,
          task_count: d.action_items?.length || 0,
          completed_task_count: d.action_items?.filter((a: any) => a.is_completed).length || 0,
          decision_count: d.decisions?.length || 0,
        }));
        setMeetings(demoMapped);
        setPendingTasksCount(
          demoMapped.reduce((acc, m) => acc + (m.task_count - m.completed_task_count), 0)
        );
      }

      // 2. Fetch pending tasks aggregate (FR-4.2.1)
      const { count, error: tasksError } = await supabase
        .from('action_items')
        .select('*', { count: 'exact', head: true })
        .eq('is_completed', false);

      if (!tasksError && count !== null) {
        setPendingTasksCount(count);
      }
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
      if (isDemoMode) {
        const demoMapped: MeetingWithCounts[] = (demoMeetingsData as any[]).map((d) => ({
          ...d,
          task_count: d.action_items?.length || 0,
          completed_task_count: d.action_items?.filter((a: any) => a.is_completed).length || 0,
          decision_count: d.decisions?.length || 0,
        }));
        setMeetings(demoMapped);
        setPendingTasksCount(
          demoMapped.reduce((acc, m) => acc + (m.task_count - m.completed_task_count), 0)
        );
      } else {
        setErrorMessage('Gagal memuat data dari database. Silakan periksa koneksi.');
      }
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadDashboardData();
  }, []);

  // Aggregated Metrics per FR-4.2.1 & AC-010
  const completedMeetings = useMemo(
    () => meetings.filter((m) => m.status === 'completed'),
    [meetings]
  );
  const totalCompletedMeetings = completedMeetings.length;
  const avgDurationMinutes = useMemo(() => {
    if (totalCompletedMeetings === 0) return 0;
    const totalSecs = completedMeetings.reduce(
      (acc, curr) => acc + (curr.duration_seconds || 0),
      0
    );
    return Math.round(totalSecs / totalCompletedMeetings / 60);
  }, [completedMeetings, totalCompletedMeetings]);

  // Filtered meetings by search query & sentiment filter (AC-012)
  const filteredMeetings = useMemo(() => {
    return meetings.filter((m) => {
      const query = debouncedQuery.toLowerCase().trim();
      const matchSearch =
        query === '' ||
        m.title.toLowerCase().includes(query) ||
        (m.summary && m.summary.toLowerCase().includes(query));

      const matchSentiment =
        selectedSentiment === 'Semua' ||
        (m.sentiment && m.sentiment.toLowerCase() === selectedSentiment.toLowerCase());

      return matchSearch && matchSentiment;
    });
  }, [meetings, debouncedQuery, selectedSentiment]);

  const sentimentFilters = ['Semua', 'Produktif', 'Urgent', 'Diskusi Panjang'];

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Hero Greeting Card */}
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

      {/* Error State Alert */}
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

      {/* Metric Cards Row (FR-4.2.1 & AC-010) */}
      <section
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
        aria-label="Ringkasan Metrik Sesi Rapat"
      >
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
                  <span className="text-xs font-medium uppercase tracking-wider">
                    Total Pertemuan Selesai
                  </span>
                  <Calendar className="w-4 h-4 text-accent" aria-hidden="true" />
                </div>
                <div className="text-3xl font-bold text-primary tracking-tight">
                  {totalCompletedMeetings}
                </div>
                <p className="text-xs text-tertiary">
                  Dari total {meetings.length} sesi terdaftar
                </p>
              </CardContent>
            </Card>

            <Card className="hover:border-accent/40">
              <CardContent className="space-y-2">
                <div className="flex items-center justify-between text-secondary">
                  <span className="text-xs font-medium uppercase tracking-wider">
                    Tugas Menunggu
                  </span>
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
                  <span className="text-xs font-medium uppercase tracking-wider">
                    Rata-rata Durasi
                  </span>
                  <Clock className="w-4 h-4 text-accent" aria-hidden="true" />
                </div>
                <div className="text-3xl font-bold text-primary tracking-tight">
                  {avgDurationMinutes > 0 ? `${avgDurationMinutes} min` : '15 min'}
                </div>
                <p className="text-xs text-tertiary">Batas target standup 15 menit</p>
              </CardContent>
            </Card>
          </>
        )}
      </section>

      {/* Meeting History Section with Search & Sentiment Filter (FR-4.2.2 & FR-4.2.3) */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-primary">Riwayat Rapat</h2>
            <p className="text-xs text-secondary">
              Daftar sesi rapat dan hasil ekstraksi ringkasan AI
            </p>
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={loadDashboardData}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Segarkan Data
          </Button>
        </div>

        {/* Search Input & Sentiment Filter Tags */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari berdasarkan judul atau isi ringkasan..."
              className="w-full pl-10 pr-4 py-2 bg-card rounded-md border border-border text-xs md:text-sm text-primary placeholder:text-tertiary focus:outline-none focus:ring-2 focus:ring-accent min-h-[44px]"
              aria-label="Pencarian daftar rapat"
            />
          </div>

          {/* Sentiment Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0" role="group" aria-label="Filter Sentimen">
            <Filter className="w-3.5 h-3.5 text-secondary shrink-0 hidden sm:inline-block ml-1 mr-1" aria-hidden="true" />
            {sentimentFilters.map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setSelectedSentiment(filter)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors shrink-0 min-h-[38px] ${
                  selectedSentiment === filter
                    ? 'bg-accent text-white shadow-xs'
                    : 'bg-card text-secondary hover:text-primary border border-border hover:bg-card-hover'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        {/* Meetings List View */}
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
        ) : filteredMeetings.length === 0 ? (
          /* Empty State */
          <Card className="p-8 text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-full bg-accent-light flex items-center justify-center text-accent">
              <Calendar className="w-6 h-6" aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-primary">
              {searchQuery || selectedSentiment !== 'Semua'
                ? 'Tidak Ada Rapat yang Cocok'
                : 'Belum Ada Sesi Rapat'}
            </h3>
            <p className="text-xs text-secondary max-w-sm mx-auto">
              {searchQuery || selectedSentiment !== 'Semua'
                ? 'Coba gunakan kata kunci pencarian lain atau pilih filter sentimen yang berbeda.'
                : 'Ketika robot Mochi mulai merekam sesi standup, rangkuman dan daftar tugas akan muncul secara otomatis di sini.'}
            </p>
            {searchQuery && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedSentiment('Semua');
                }}
              >
                Hapus Filter Pencarian
              </Button>
            )}
          </Card>
        ) : (
          <div className="space-y-3">
            {filteredMeetings.map((meeting) => (
              <Card
                key={meeting.id}
                className="hover:border-accent/40 hover:shadow-warm-md transition-all group"
              >
                <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-semibold text-primary group-hover:text-accent transition-colors">
                        {meeting.title}
                      </h3>
                      <SentimentBadge sentiment={meeting.sentiment} />
                      <UrgencyBadge urgency={meeting.urgency} />
                    </div>

                    <p className="text-xs text-secondary line-clamp-2 max-w-2xl leading-relaxed">
                      {meeting.summary || 'Transkrip sedang diproses oleh model AI.'}
                    </p>

                    {/* Metadata & Progress Indicators (AC-011) */}
                    <div className="flex items-center gap-4 text-xs text-secondary flex-wrap pt-1">
                      <span className="text-tertiary">
                        {new Date(meeting.started_at).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>

                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-tertiary" aria-hidden="true" />
                        <span>{Math.round(meeting.duration_seconds / 60)} min</span>
                      </span>

                      <span className="flex items-center gap-1">
                        <CheckSquare className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        <span>
                          {meeting.completed_task_count}/{meeting.task_count} tugas selesai
                        </span>
                      </span>

                      <span className="flex items-center gap-1">
                        <Share2 className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                        <span>{meeting.decision_count} keputusan</span>
                      </span>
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

import { useEffect, useState, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useDevice } from '../context/DeviceContext';
import demoMeetingsData from '../data/demo-meetings.json';
import { supabase } from '../lib/supabase';
import type { MeetingWithCounts } from '../types/database';
import { MetricCardSkeleton } from '../components/ui/Skeleton';

export function DashboardView() {
  const { isDemoMode } = useDevice();
  const [meetings, setMeetings] = useState<MeetingWithCounts[]>([]);
  const [pendingTasksCount, setPendingTasksCount] = useState<number>(0);
  const [totalTasksCount, setTotalTasksCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'week' | 'followup' | 'done'>('all');

  // Debounce search input by 300ms
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);

    return () => clearTimeout(handler);
  }, [searchQuery]);

  const loadDashboardData = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      // 1. Fetch meetings with counts
      const { data: meetingsData, error: mError } = await supabase
        .from('meetings')
        .select(`
          *,
          action_items (id, is_completed),
          decisions (id)
        `)
        .order('started_at', { ascending: false });

      if (mError) throw mError;

      // Transform counts
      const transformed: MeetingWithCounts[] = (meetingsData || []).map((m: any) => {
        const actionItems = m.action_items || [];
        const decisions = m.decisions || [];
        const completedCount = actionItems.filter((a: any) => a.is_completed).length;

        return {
          ...m,
          task_count: actionItems.length,
          completed_task_count: completedCount,
          decision_count: decisions.length,
        };
      });

      setMeetings(transformed);

      // 2. Fetch pending & total action items
      const { data: pendingData, error: pError } = await supabase
        .from('action_items')
        .select('id, is_completed');

      if (pError) throw pError;

      const totalItems = (pendingData || []).length;
      const pendingItems = (pendingData || []).filter((a: any) => !a.is_completed).length;
      setTotalTasksCount(totalItems);
      setPendingTasksCount(pendingItems);
    } catch (err: any) {
      console.warn('Supabase fetch failed, falling back to static dataset:', err.message);

      // Offline / Demo Fallback
      const transformed: MeetingWithCounts[] = (demoMeetingsData as any[]).map((m: any) => {
        const relatedTasks = m.action_items || [];
        const relatedDecisions = m.decisions || [];
        const completed = relatedTasks.filter((t: any) => t.is_completed).length;

        return {
          id: m.id,
          title: m.title,
          started_at: m.started_at,
          ended_at: m.ended_at,
          duration_seconds: m.duration_seconds,
          status: m.status,
          summary: m.summary,
          sentiment: m.sentiment,
          urgency: m.urgency,
          transcript: m.transcript,
          created_at: m.started_at,
          task_count: relatedTasks.length,
          completed_task_count: completed,
          decision_count: relatedDecisions.length,
        };
      });

      setMeetings(transformed);
      const allTasks = (demoMeetingsData as any[]).flatMap((m: any) => m.action_items || []);
      setTotalTasksCount(allTasks.length);
      setPendingTasksCount(allTasks.filter((a: any) => !a.is_completed).length);

      if (!isDemoMode) {
        setErrorMessage('Jaringan offline / data remote tidak terjangkau. Menampilkan dataset lokal.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [isDemoMode]);

  useEffect(() => {
    loadDashboardData();

    // Subscribe to realtime changes on meetings table
    const subscription = supabase
      .channel('public:meetings-dashboard')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meetings' }, () => {
        loadDashboardData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'action_items' }, () => {
        loadDashboardData();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, [loadDashboardData]);

  // Derived Metrics
  const totalCompletedMeetings = useMemo(() => {
    return meetings.filter((m) => m.status === 'completed').length;
  }, [meetings]);

  const avgDurationMinutes = useMemo(() => {
    const completed = meetings.filter((m) => m.status === 'completed' && m.duration_seconds > 0);
    if (completed.length === 0) return 0;
    const totalSeconds = completed.reduce((acc, curr) => acc + curr.duration_seconds, 0);
    return Math.round(totalSeconds / completed.length / 60);
  }, [meetings]);

  const taskCompletionRate = useMemo(() => {
    if (totalTasksCount === 0) return 100;
    const completed = totalTasksCount - pendingTasksCount;
    return Math.round((completed / totalTasksCount) * 100);
  }, [totalTasksCount, pendingTasksCount]);

  // Filtered Meetings
  const filteredMeetings = useMemo(() => {
    const nowTime = Date.now();
    return meetings.filter((m) => {
      // 1. Search Query
      const query = debouncedQuery.toLowerCase();
      const matchesSearch =
        !query ||
        m.title.toLowerCase().includes(query) ||
        (m.summary && m.summary.toLowerCase().includes(query));

      if (!matchesSearch) return false;

      // 2. Filter Category
      if (selectedFilter === 'all') return true;
      if (selectedFilter === 'week') {
        const meetingTime = new Date(m.started_at).getTime();
        const diffDays = (nowTime - meetingTime) / (1000 * 3600 * 24);
        return diffDays <= 7;
      }
      if (selectedFilter === 'followup') {
        const s = (m.sentiment || '').toLowerCase();
        const hasPendingTasks = m.task_count > m.completed_task_count;
        return hasPendingTasks || s.includes('urgent') || m.urgency === 'Urgent';
      }
      if (selectedFilter === 'done') {
        return m.status === 'completed' && m.completed_task_count === m.task_count;
      }

      return true;
    });
  }, [meetings, debouncedQuery, selectedFilter]);

  const formatDate = (isoString: string) => {
    const date = new Date(isoString);
    return date.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const formatTime = (isoString: string) => {
    const date = new Date(isoString);
    return date.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    }) + ' WIB';
  };

  return (
    <div className="flex flex-col w-full pb-16">
      <div className="w-full px-margin md:px-margin-lg lg:px-gutter-lg py-space-lg flex flex-col gap-space-lg max-w-[1520px] mx-auto">
        {/* Top Greeting & Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-md">
          <div className="flex flex-col gap-1">
            <h1 className="font-display-hero text-display-hero text-on-surface tracking-tight">
              Ringkasan &amp; Riwayat Rapat
            </h1>
            <p className="font-body-md text-body-md text-on-surface-variant max-w-2xl">
              Kelola catatan rapat, ringkasan poin penting, dan daftar tugas tim Anda.
            </p>
          </div>

          <div className="flex items-center">
            <Link
              to="/meeting/live"
              className="px-space-lg py-2.5 rounded-xl bg-primary text-on-primary font-body-semibold text-body-semibold shadow-sm hover:opacity-95 transition-all flex items-center gap-space-sm active:scale-95"
            >
              <span className="material-symbols-outlined text-[20px]">add</span>
              <span>Mulai Rapat Baru</span>
            </Link>
          </div>
        </div>

        {/* Offline Warning Banner */}
        {errorMessage && (
          <div className="p-4 rounded-xl bg-surface-container border border-tertiary/40 text-tertiary flex items-center gap-3">
            <span className="material-symbols-outlined text-[20px]">warning</span>
            <span className="font-body-md text-sm">{errorMessage}</span>
          </div>
        )}

        {/* Metric Summary Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md lg:gap-space-lg">
          {isLoading ? (
            <>
              <MetricCardSkeleton />
              <MetricCardSkeleton />
              <MetricCardSkeleton />
            </>
          ) : (
            <>
              {/* Metric 1: Total Pertemuan */}
              <div className="bg-surface-container rounded-xl p-space-lg relative overflow-hidden shadow-sm hover:shadow-md transition-shadow group">
                <div className="flex items-start justify-between">
                  <div className="flex flex-col">
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Total Pertemuan
                    </span>
                    <span className="font-display-hero text-[40px] leading-[48px] font-bold text-on-surface mt-space-xs">
                      {totalCompletedMeetings || meetings.length}
                    </span>
                  </div>
                  <div className="w-12 h-12 rounded-xl bg-surface-container-highest flex items-center justify-center text-primary group-hover:scale-105 transition-transform">
                    <span className="material-symbols-outlined text-[24px]">calendar_month</span>
                  </div>
                </div>
                <div className="mt-space-md pt-space-sm flex items-center gap-space-xs font-caption-mono text-caption-mono">
                  <div className="flex items-center gap-0.5 text-secondary font-bold">
                    <span className="material-symbols-outlined text-[16px]">trending_up</span>
                    <span>+3 minggu ini</span>
                  </div>
                  <span className="text-on-surface-variant">vs rata-rata siklus sprint</span>
                </div>
              </div>

              {/* Metric 2: Tugas Tertunda */}
              <div className="bg-surface-container rounded-xl p-space-lg relative overflow-hidden shadow-sm hover:shadow-md transition-shadow group">
                <div className="flex items-start justify-between">
                  <div className="flex flex-col">
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Tugas &amp; Tindak Lanjut Tertunda
                    </span>
                    <div className="flex items-baseline gap-space-xs mt-space-xs">
                      <span className="font-display-hero text-[40px] leading-[48px] font-bold text-tertiary">
                        {pendingTasksCount}
                      </span>
                      <span className="font-caption-mono text-caption-mono text-on-surface-variant">
                        / {totalTasksCount} total
                      </span>
                    </div>
                  </div>
                  <div className="w-12 h-12 rounded-xl bg-surface-container-highest flex items-center justify-center text-tertiary group-hover:scale-105 transition-transform">
                    <span className="material-symbols-outlined text-[24px]">checklist</span>
                  </div>
                </div>
                <div className="mt-space-md pt-space-sm flex flex-col gap-1.5">
                  <div className="w-full bg-surface-container-lowest h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-tertiary h-full rounded-full transition-all duration-700"
                      style={{ width: `${taskCompletionRate}%` }}
                    ></div>
                  </div>
                  <span className="font-caption-mono text-[11px] text-on-surface-variant">
                    {taskCompletionRate}% penyelesaian tugas tim
                  </span>
                </div>
              </div>

              {/* Metric 3: Rata-rata Durasi */}
              <div className="bg-surface-container rounded-xl p-space-lg relative overflow-hidden shadow-sm hover:shadow-md transition-shadow group">
                <div className="flex items-start justify-between">
                  <div className="flex flex-col">
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Rata-rata Durasi
                    </span>
                    <span className="font-display-hero text-[40px] leading-[48px] font-bold text-secondary mt-space-xs">
                      {avgDurationMinutes ? `${avgDurationMinutes} mnt` : '14 mnt'}
                    </span>
                  </div>
                  <div className="w-12 h-12 rounded-xl bg-surface-container-highest flex items-center justify-center text-secondary group-hover:scale-105 transition-transform">
                    <span className="material-symbols-outlined text-[24px]">timer</span>
                  </div>
                </div>
                <div className="mt-space-md pt-space-sm flex items-center gap-space-xs font-caption-mono text-caption-mono">
                  <span className="px-2 py-0.5 rounded bg-surface-container-highest text-secondary font-semibold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-secondary"></span> Efisien
                  </span>
                  <span className="text-on-surface-variant truncate">Standup ideal &lt; 15 mnt tercapai</span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Meetings History Section Layout */}
        <div className="flex flex-col gap-space-md">
          {/* Section Controls Bar (Search, Filter Tabs, Sorting) */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-space-sm bg-surface-container-low p-space-sm md:p-space-md rounded-xl">
            {/* Search Input */}
            <div className="relative flex-1 max-w-xl">
              <span className="material-symbols-outlined absolute left-space-md top-1/2 -translate-y-1/2 text-outline-variant text-[18px]">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul rapat, topik diskusi, atau ringkasan AI..."
                className="w-full bg-surface-container pl-10 pr-space-md py-2.5 rounded-lg text-on-surface font-body-md text-body-md placeholder:text-outline-variant focus:outline-none focus:ring-1 focus:ring-primary shadow-inner"
              />
            </div>

            {/* Filter Pill Tabs */}
            <div className="flex items-center gap-space-xs overflow-x-auto pb-1 md:pb-0 scrollbar-none">
              <button
                type="button"
                onClick={() => setSelectedFilter('all')}
                className={`px-space-md py-1.5 rounded-lg font-body-semibold text-body-semibold transition-all whitespace-nowrap ${
                  selectedFilter === 'all'
                    ? 'bg-surface-container-high text-on-surface shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                }`}
              >
                Semua Rapat ({meetings.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedFilter('week')}
                className={`px-space-md py-1.5 rounded-lg font-body-semibold text-body-semibold transition-all whitespace-nowrap ${
                  selectedFilter === 'week'
                    ? 'bg-surface-container-high text-on-surface shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                }`}
              >
                Minggu Ini
              </button>
              <button
                type="button"
                onClick={() => setSelectedFilter('followup')}
                className={`px-space-md py-1.5 rounded-lg font-body-semibold text-body-semibold transition-all whitespace-nowrap ${
                  selectedFilter === 'followup'
                    ? 'bg-surface-container-high text-on-surface shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                }`}
              >
                Perlu Tindak Lanjut
              </button>
              <button
                type="button"
                onClick={() => setSelectedFilter('done')}
                className={`px-space-md py-1.5 rounded-lg font-body-semibold text-body-semibold transition-all whitespace-nowrap ${
                  selectedFilter === 'done'
                    ? 'bg-surface-container-high text-on-surface shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                }`}
              >
                Selesai
              </button>
            </div>
          </div>

          {/* Meetings Card List Container */}
          <div className="flex flex-col gap-space-md" id="meetings-list">
            {isLoading ? (
              <div className="p-8 text-center text-on-surface-variant font-body-md">
                Memuat daftar riwayat rapat...
              </div>
            ) : filteredMeetings.length === 0 ? (
              <div className="bg-surface-container rounded-xl p-12 text-center text-on-surface-variant">
                <span className="material-symbols-outlined text-[48px] text-outline mb-2">
                  event_busy
                </span>
                <p className="font-headline-sm text-on-surface font-semibold">Tidak ada rapat ditemukan</p>
                <p className="font-body-md text-sm mt-1">Coba sesuaikan kata kunci pencarian atau filter yang dipilih.</p>
              </div>
            ) : (
              filteredMeetings.map((m, index) => {
                const durationMinutes = Math.max(1, Math.round(m.duration_seconds / 60));
                const isUrgent = m.urgency === 'Urgent' || (m.sentiment || '').toLowerCase().includes('urgent');

                return (
                  <div
                    key={m.id}
                    className="meeting-card bg-surface-container rounded-xl p-space-md md:p-space-lg shadow-sm hover:shadow-lg transition-all duration-200 flex flex-col lg:flex-row lg:items-center justify-between gap-space-md relative overflow-hidden"
                  >
                    {/* Accent side border */}
                    <div
                      className={`absolute left-0 top-0 bottom-0 w-1.5 ${
                        isUrgent ? 'bg-tertiary' : 'bg-secondary'
                      }`}
                    ></div>

                    <div className="flex flex-col gap-space-xs pl-space-xs max-w-3xl">
                      {/* Metadata line */}
                      <div className="flex flex-wrap items-center gap-space-sm font-caption-mono text-caption-mono text-on-surface-variant">
                        <span className="text-on-surface font-semibold">{formatDate(m.started_at)}</span>
                        <span>•</span>
                        <span>{formatTime(m.started_at)}</span>
                        <span>•</span>
                        <span className="flex items-center gap-1 text-primary">
                          <span className="material-symbols-outlined text-[14px]">schedule</span> {durationMinutes} mnt
                        </span>
                        {index === 0 && (
                          <>
                            <span>•</span>
                            <span className="px-2 py-0.5 rounded bg-surface-container-highest text-secondary text-[11px] font-bold">
                              TERBARU
                            </span>
                          </>
                        )}
                      </div>

                      {/* Title */}
                      <Link
                        to={`/meeting/${m.id}`}
                        className="font-title-md text-title-md md:text-headline-sm md:font-headline-sm text-on-surface hover:text-primary transition-colors cursor-pointer"
                      >
                        {m.title}
                      </Link>

                      {/* AI Summary Snippet */}
                      <p className="font-body-md text-body-md text-on-surface-variant line-clamp-2">
                        {m.summary || 'Ringkasan rapat sedang disiapkan...'}
                      </p>

                      {/* Badges Row */}
                      <div className="flex flex-wrap items-center gap-space-xs mt-space-xs pt-space-xs">
                        {/* Task badge */}
                        <span className="px-space-sm py-1 rounded-md bg-surface-container-highest text-on-surface font-caption-mono text-caption-mono flex items-center gap-1">
                          <span className={`material-symbols-outlined text-[15px] ${isUrgent ? 'text-tertiary' : 'text-secondary'}`}>
                            {m.completed_task_count === m.task_count ? 'task_alt' : 'pending_actions'}
                          </span>
                          {m.task_count} Tugas ({m.completed_task_count} selesai)
                        </span>

                        {/* Decision badge */}
                        <span className="px-space-sm py-1 rounded-md bg-surface-container-highest text-on-surface font-caption-mono text-caption-mono flex items-center gap-1">
                          <span className="material-symbols-outlined text-[15px] text-primary">gavel</span>
                          {m.decision_count} Keputusan
                        </span>

                        {/* Sentiment badge */}
                        {m.sentiment && (
                          <span
                            className={`px-space-sm py-1 rounded-md font-caption-mono text-caption-mono flex items-center gap-1 font-semibold ${
                              isUrgent
                                ? 'bg-tertiary/10 text-tertiary'
                                : 'bg-secondary/10 text-secondary'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${isUrgent ? 'bg-tertiary' : 'bg-secondary'}`}
                            ></span>
                            {m.sentiment}
                          </span>
                        )}

                        {/* Urgency badge */}
                        <span
                          className={`px-space-sm py-1 rounded-md font-caption-mono text-caption-mono ${
                            m.urgency === 'Urgent'
                              ? 'bg-error-container/20 text-error font-semibold'
                              : 'bg-surface-container-low text-on-surface-variant'
                          }`}
                        >
                          {m.urgency}
                        </span>
                      </div>
                    </div>

                    {/* Right Action CTA */}
                    <div className="flex items-center justify-end lg:flex-col lg:justify-center gap-space-sm pt-space-xs lg:pt-0 lg:pl-space-md">
                      <Link
                        to={`/meeting/${m.id}`}
                        className="w-full lg:w-auto px-space-md py-2.5 rounded-lg bg-surface-container-high hover:bg-surface-bright text-on-surface font-body-semibold text-body-semibold transition-all flex items-center justify-center gap-space-xs group shadow-sm"
                      >
                        <span>Lihat Detail Notulen</span>
                        <span className="material-symbols-outlined text-[18px] text-primary transition-transform group-hover:translate-x-1">
                          arrow_forward
                        </span>
                      </Link>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

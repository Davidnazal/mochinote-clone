import { useEffect, useState, useMemo, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import type { MeetingWithCounts } from '../types/database';
import { MetricCardSkeleton, MeetingListSkeleton } from '../components/ui/Skeleton';
import { AudioUploadModal } from '../components/ui/AudioUploadModal';
import { Modal } from '../components/ui/Modal';
import { Toast } from '../components/ui/Toast';

export function DashboardView() {
  const navigate = useNavigate();
  const [meetings, setMeetings] = useState<MeetingWithCounts[]>([]);
  const [pendingTasksCount, setPendingTasksCount] = useState<number>(0);
  const [totalTasksCount, setTotalTasksCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState<boolean>(false);
  const [meetingToDelete, setMeetingToDelete] = useState<MeetingWithCounts | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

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

  const loadDashboardData = useCallback(async (silent = false) => {
    try {
      if (!silent) setIsLoading(true);
      setErrorMessage(null);

      // Fetch meetings with counts and action items in parallel
      const [
        { data: meetingsData, error: mError },
        { data: pendingData, error: pError },
      ] = await Promise.all([
        supabase
          .from('meetings')
          .select(`
            *,
            action_items (id, is_completed),
            decisions (id)
          `)
          .order('started_at', { ascending: false }),
        supabase
          .from('action_items')
          .select('id, is_completed'),
      ]);

      if (mError) throw mError;
      if (pError) throw pError;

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

      const totalItems = (pendingData || []).length;
      const pendingItems = (pendingData || []).filter((a: any) => !a.is_completed).length;
      setTotalTasksCount(totalItems);
      setPendingTasksCount(pendingItems);
    } catch (err: any) {
      console.warn('Supabase fetch failed:', err.message);
      setMeetings([]);
      setTotalTasksCount(0);
      setPendingTasksCount(0);
      setErrorMessage('Tidak dapat terhubung ke remote database.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData(false);
    const poll = setInterval(() => loadDashboardData(true), 4000);

    // Subscribe to realtime changes on meetings table
    const subscription = supabase
      .channel('public:meetings-dashboard')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meetings' }, () => {
        loadDashboardData(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'action_items' }, () => {
        loadDashboardData(true);
      })
      .subscribe();

    return () => {
      clearInterval(poll);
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
    if (totalTasksCount === 0) return 0;
    const completed = totalTasksCount - pendingTasksCount;
    return Math.round((completed / totalTasksCount) * 100);
  }, [totalTasksCount, pendingTasksCount]);

  // Reference anchor timestamp from the latest meeting for pure 7-day window filtering
  const latestMeetingTimestamp = useMemo(() => {
    if (meetings.length === 0) return 0;
    return Math.max(...meetings.map((m) => new Date(m.started_at).getTime()));
  }, [meetings]);

  const meetingsThisWeekCount = useMemo(() => {
    if (meetings.length === 0) return 0;
    return meetings.filter((m) => {
      const diffDays = (latestMeetingTimestamp - new Date(m.started_at).getTime()) / (1000 * 3600 * 24);
      return diffDays <= 7;
    }).length;
  }, [meetings, latestMeetingTimestamp]);

  // Filtered Meetings
  const filteredMeetings = useMemo(() => {
    return meetings.filter((m) => {
      const query = debouncedQuery.toLowerCase();
      const matchesSearch =
        !query ||
        m.title.toLowerCase().includes(query) ||
        (m.summary && m.summary.toLowerCase().includes(query));

      if (!matchesSearch) return false;

      if (selectedFilter === 'all') return true;
      if (selectedFilter === 'week') {
        const meetingTime = new Date(m.started_at).getTime();
        const diffDays = (latestMeetingTimestamp - meetingTime) / (1000 * 3600 * 24);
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
  }, [meetings, debouncedQuery, selectedFilter, latestMeetingTimestamp]);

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

  async function handleConfirmDelete() {
    if (!meetingToDelete) return;
    setIsDeleting(true);
    try {
      const targetId = meetingToDelete.id;
      const { error } = await supabase
        .from('meetings')
        .delete()
        .eq('id', targetId);

      if (error) throw error;

      setMeetings((prev) => prev.filter((m) => m.id !== targetId));
      setMeetingToDelete(null);
      setToastMessage('Catatan rapat dan transkrip berhasil dihapus.');
      loadDashboardData(true);
    } catch (err) {
      console.error('Failed to delete meeting:', err);
      setToastMessage('Gagal menghapus catatan rapat.');
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="flex flex-col w-full pb-16">
      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />

      <div className="w-full px-margin md:px-margin-lg lg:px-gutter-lg py-space-lg max-w-[1520px] mx-auto">
        <div className="glass-shell rounded-[28px] p-4 sm:p-6 lg:p-8 flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-2xl">
              <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-outline text-[20px]">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul rapat, topik diskusi, atau ringkasan..."
                aria-label="Cari riwayat rapat"
                className="w-full glass-panel pl-12 pr-4 py-3 min-h-[44px] rounded-2xl text-on-surface font-body-md text-sm placeholder:text-outline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(true)}
                className="glass-panel px-4 py-2 min-h-[44px] rounded-2xl text-on-surface font-body-semibold text-sm hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all flex items-center gap-2.5 active:scale-95 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px] text-primary">
                  upload_file
                </span>
                <span>Unggah Audio</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/meeting/live')}
                className="glass-panel pl-4 pr-3 py-2 min-h-[44px] rounded-2xl text-on-surface font-body-semibold text-sm hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all flex items-center gap-3 active:scale-95 cursor-pointer"
              >
                <span>Mulai Rapat Baru</span>
                <span className="w-8 h-8 rounded-full bg-amber-500 text-neutral-950 flex items-center justify-center shadow-sm">
                  <span className="material-symbols-outlined text-[18px]">add</span>
                </span>
              </button>
            </div>
          </div>

          {/* Offline Warning Banner */}
          {errorMessage && (
            <div className="p-4 rounded-2xl glass-card border border-tertiary/40 text-tertiary flex items-center gap-3">
              <span className="material-symbols-outlined text-[20px]">warning</span>
              <span className="font-body-md text-sm">{errorMessage}</span>
            </div>
          )}

          {/* Top Row Cards: Greeting Card + 3 Sparkline Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-5">
            {isLoading ? (
              <>
                <div className="lg:col-span-3"><MetricCardSkeleton /></div>
                <div className="lg:col-span-3"><MetricCardSkeleton /></div>
                <div className="lg:col-span-3"><MetricCardSkeleton /></div>
                <div className="lg:col-span-3"><MetricCardSkeleton /></div>
              </>
            ) : (
              <>
                {/* Card 0: Greeting Card */}
                <div className="lg:col-span-3 glass-card rounded-[22px] p-5 flex flex-col justify-between min-h-[148px] hover:-translate-y-0.5 transition-all duration-200">
                  <div className="w-10 h-10 rounded-full bg-amber-500 text-neutral-950 font-bold text-xs flex items-center justify-center shadow-sm">
                    MC
                  </div>
                  <div className="mt-4">
                    <h1 className="font-headline-sm text-xl font-bold text-on-surface tracking-tight">
                      Halo, Tim Mochi
                    </h1>
                    <p className="text-xs text-on-surface-variant mt-1">
                      {pendingTasksCount > 0
                        ? `${pendingTasksCount} tindak lanjut rapat menunggu`
                        : 'Semua catatan rapat telah ditinjau'}
                    </p>
                  </div>
                </div>

                {/* Metric 1: Total Pertemuan */}
                <div className="lg:col-span-3 glass-card rounded-[22px] p-5 flex flex-col justify-between min-h-[148px] hover:-translate-y-0.5 transition-all duration-200">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] uppercase tracking-wider text-on-surface-variant/80 font-semibold">
                      TOTAL PERTEMUAN
                    </span>
                    <svg className="w-24 h-10 overflow-visible flex-shrink-0" viewBox="0 0 96 36" fill="none" aria-hidden="true">
                      <path
                        d="M2 28 C14 28, 18 18, 28 22 C38 26, 44 12, 56 16 C68 20, 74 6, 94 4"
                        stroke="#22c55e"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>

                  <div className="flex items-end justify-between mt-3">
                    <div>
                      <span className="text-3xl font-bold text-on-surface tracking-tight block leading-none">
                        {totalCompletedMeetings || meetings.length}
                      </span>
                      <span className="text-xs text-on-surface-variant mt-1.5 block">
                        Rapat tersimpan
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {meetingsThisWeekCount} minggu ini
                    </span>
                  </div>
                </div>

                {/* Metric 2: Tugas Tindak Lanjut */}
                <div className="lg:col-span-3 glass-card rounded-[22px] p-5 flex flex-col justify-between min-h-[148px] hover:-translate-y-0.5 transition-all duration-200">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] uppercase tracking-wider text-on-surface-variant/80 font-semibold">
                      TUGAS TERTUNDA
                    </span>
                    <svg className="w-24 h-10 overflow-visible flex-shrink-0" viewBox="0 0 96 36" fill="none" aria-hidden="true">
                      <path
                        d="M2 16 C14 22, 22 8, 34 18 C46 28, 56 6, 68 22 C78 32, 86 14, 94 20"
                        stroke="#ef4444"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>

                  <div className="flex items-end justify-between mt-3">
                    <div>
                      <span className="text-3xl font-bold text-on-surface tracking-tight block leading-none">
                        {pendingTasksCount}
                      </span>
                      <span className="text-xs text-on-surface-variant mt-1.5 block">
                        Dari {totalTasksCount} total tugas
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                      {taskCompletionRate}% selesai
                    </span>
                  </div>
                </div>

                {/* Metric 3: Rata-rata Durasi */}
                <div className="lg:col-span-3 glass-card rounded-[22px] p-5 flex flex-col justify-between min-h-[148px] hover:-translate-y-0.5 transition-all duration-200">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] uppercase tracking-wider text-on-surface-variant/80 font-semibold">
                      RATA-RATA DURASI
                    </span>
                    <svg className="w-24 h-10 overflow-visible flex-shrink-0" viewBox="0 0 96 36" fill="none" aria-hidden="true">
                      <path
                        d="M2 24 C18 20, 26 26, 42 14 C58 4, 68 18, 94 8"
                        stroke="#3b82f6"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>

                  <div className="flex items-end justify-between mt-3">
                    <div>
                      <span className="text-3xl font-bold text-on-surface tracking-tight block leading-none">
                        {meetings.length > 0 && avgDurationMinutes > 0 ? `${avgDurationMinutes}m` : '0m'}
                      </span>
                      <span className="text-xs text-on-surface-variant mt-1.5 block">
                        {meetings.length > 0 ? 'Efisiensi waktu rapat' : 'Belum ada data rapat'}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {meetings.length > 0 ? 'Ideal <15m' : '-'}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Meetings History Card */}
          <div className="glass-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4">
            {/* Card Header & Filter Pills */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-2 border-b border-black/[0.05] dark:border-white/[0.06]">
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-wider text-on-surface-variant/90 font-semibold">
                  DAFTAR RIWAYAT RAPAT ({filteredMeetings.length})
                </span>
              </div>

              {/* Filter Pill Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setSelectedFilter('all')}
                  className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    selectedFilter === 'all'
                      ? 'glass-panel text-on-surface shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-white/40 dark:hover:bg-white/5'
                  }`}
                >
                  Semua ({meetings.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedFilter('week')}
                  className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    selectedFilter === 'week'
                      ? 'glass-panel text-on-surface shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-white/40 dark:hover:bg-white/5'
                  }`}
                >
                  Minggu Ini
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedFilter('followup')}
                  className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    selectedFilter === 'followup'
                      ? 'glass-panel text-on-surface shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-white/40 dark:hover:bg-white/5'
                  }`}
                >
                  Perlu Tindak Lanjut
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedFilter('done')}
                  className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    selectedFilter === 'done'
                      ? 'glass-panel text-on-surface shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-white/40 dark:hover:bg-white/5'
                  }`}
                >
                  Selesai
                </button>
              </div>
            </div>

            {/* Desktop Table Column Labels */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-4 px-3 py-1 text-xs text-on-surface-variant/80 font-medium">
              <div className="col-span-5">Judul &amp; Ringkasan Rapat</div>
              <div className="col-span-3">Waktu &amp; Durasi</div>
              <div className="col-span-2">Status &amp; Sentimen</div>
              <div className="col-span-2 text-right">Hasil &amp; Detail</div>
            </div>

            <div role="status" aria-live="polite" className="sr-only">
              {isLoading ? 'Memuat data ringkasan dan daftar riwayat rapat...' : ''}
            </div>

            {/* Meetings Rows */}
            <div
              className="flex flex-col divide-y divide-black/[0.05] dark:divide-white/[0.06]"
              id="meetings-list"
              aria-busy={isLoading}
            >
              {isLoading ? (
                <MeetingListSkeleton rows={2} />
              ) : filteredMeetings.length === 0 ? (
                <div className="py-16 text-center text-on-surface-variant flex flex-col items-center justify-center">
                  <div className="w-14 h-14 rounded-2xl glass-subtle flex items-center justify-center mb-3">
                    <span className="material-symbols-outlined text-[32px] text-outline">
                      {meetings.length === 0 ? 'mic_none' : 'event_busy'}
                    </span>
                  </div>
                  <p className="font-headline-sm text-on-surface font-semibold text-base sm:text-lg">
                    {meetings.length === 0 ? 'Belum Ada Riwayat Rapat' : 'Tidak ada rapat ditemukan'}
                  </p>
                  <p className="font-body-md text-xs sm:text-sm text-on-surface-variant mt-1 max-w-md">
                    {meetings.length === 0
                      ? 'Mulai rapat baru melalui perangkat Mochi IoT atau gunakan tombol "Mulai Rapat Baru" untuk merekam rapat pertama Anda.'
                      : 'Coba sesuaikan kata kunci pencarian atau filter yang dipilih.'}
                  </p>
                </div>
              ) : (
                filteredMeetings.map((m, index) => {
                  const durationMinutes = Math.max(1, Math.round(m.duration_seconds / 60));
                  const isUrgent = m.urgency === 'Urgent' || (m.sentiment || '').toLowerCase().includes('urgent');

                  return (
                    <div
                      key={m.id}
                      className="meeting-card py-4 px-3 rounded-xl hover:bg-white/45 dark:hover:bg-white/[0.04] transition-colors grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
                    >
                      {/* Col 1: Status pill indicator + Title + Summary snippet */}
                      <div className="lg:col-span-5 flex items-start gap-3 min-w-0">
                        <span
                          className={`w-1.5 h-9 rounded-full flex-shrink-0 mt-0.5 ${
                            isUrgent ? 'bg-amber-500' : 'bg-emerald-500'
                          }`}
                          title={isUrgent ? 'Perlu perhatian segera' : 'Kondusif'}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <Link
                              to={`/meeting/${m.id}`}
                              className="text-sm sm:text-base font-bold text-black dark:text-white hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded transition-colors truncate block"
                            >
                              {m.title}
                            </Link>
                            {index === 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold flex-shrink-0">
                                BARU
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-on-surface-variant line-clamp-1 mt-0.5">
                            {m.summary || 'Ringkasan rapat sedang disiapkan...'}
                          </p>
                        </div>
                      </div>

                      {/* Col 2: Date, Time & Duration */}
                      <div className="lg:col-span-3 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                        <span>{formatDate(m.started_at)}</span>
                        <span>•</span>
                        <span>{formatTime(m.started_at)}</span>
                        <span className="px-2 py-0.5 rounded-full glass-subtle text-on-surface font-medium">
                          {durationMinutes} mnt
                        </span>
                      </div>

                      {/* Col 3: Priority / Sentiment Outlined Pill Badge */}
                      <div className="lg:col-span-2 flex items-center gap-2">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium border ${
                            isUrgent
                              ? 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                              : 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {m.sentiment || (isUrgent ? 'Penting' : 'Kondusif')}
                        </span>
                      </div>

                      {/* Col 4: Decisions Pill, Tasks Pill, Delete & Detail Link */}
                      <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-2.5">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="inline-flex items-center gap-1 text-xs text-on-surface-variant"
                            title="Jumlah Keputusan Penting"
                          >
                            <span className="material-symbols-outlined text-[15px] text-primary">gavel</span>
                            <span>{m.decision_count}</span>
                          </span>

                          <span
                            className="inline-flex items-center gap-1 text-xs text-on-surface-variant"
                            title="Tugas Tindak Lanjut Selesai"
                          >
                            <span
                              className={`material-symbols-outlined text-[15px] ${
                                m.task_count > 0 && m.completed_task_count === m.task_count
                                  ? 'text-emerald-500'
                                  : 'text-amber-500'
                              }`}
                            >
                              task_alt
                            </span>
                            <span>
                              {m.completed_task_count}/{m.task_count}
                            </span>
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <Link
                            to={`/meeting/${m.id}`}
                            className="px-3.5 py-2 min-h-[40px] rounded-xl glass-panel text-xs font-semibold text-on-surface hover:text-primary hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all inline-flex items-center gap-1 shadow-sm"
                          >
                            <span>Buka</span>
                            <span className="material-symbols-outlined text-[15px]">chevron_right</span>
                          </Link>

                          <button
                            type="button"
                            onClick={() => setMeetingToDelete(m)}
                            aria-label={`Hapus ${m.title}`}
                            title="Hapus hasil transkrip dan rapat"
                            className="w-10 h-10 min-h-[40px] min-w-[40px] rounded-xl glass-subtle text-on-surface-variant hover:text-error hover:bg-error/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error transition-all inline-flex items-center justify-center cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[18px]">delete</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      <Modal
        isOpen={Boolean(meetingToDelete)}
        onClose={() => !isDeleting && setMeetingToDelete(null)}
        title="Hapus Catatan Rapat?"
        description="Transkrip, ringkasan, keputusan penting, dan tugas dari rapat ini akan dihapus permanen."
      >
        <div className="space-y-4">
          {meetingToDelete && (
            <div className="p-3.5 rounded-xl bg-surface-container text-xs text-on-surface-variant space-y-1">
              <p className="font-semibold text-sm text-on-surface truncate">
                {meetingToDelete.title}
              </p>
              <p>
                Waktu: {formatDate(meetingToDelete.started_at)} • {formatTime(meetingToDelete.started_at)}
              </p>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => setMeetingToDelete(null)}
              disabled={isDeleting}
              className="px-4 py-2.5 min-h-[44px] rounded-xl bg-surface-container-high text-on-surface font-body-semibold text-sm hover:bg-surface-bright cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="px-4 py-2.5 min-h-[44px] rounded-xl bg-error text-on-error font-body-semibold text-sm hover:bg-error-container shadow-sm flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]">
                {isDeleting ? 'progress_activity' : 'delete'}
              </span>
              <span>{isDeleting ? 'Menghapus...' : 'Ya, Hapus'}</span>
            </button>
          </div>
        </div>
      </Modal>

      <AudioUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onSuccess={(createdMeetingId) => {
          setIsUploadModalOpen(false);
          setToastMessage('Konversi audio selesai! Mengarahkan ke catatan rapat...');
          loadDashboardData(true);
          navigate(`/meeting/${createdMeetingId}`);
        }}
      />
    </div>
  );
}

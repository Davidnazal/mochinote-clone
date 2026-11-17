import { useEffect, useState, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Modal } from '../components/ui/Modal';
import { Toast } from '../components/ui/Toast';
import { supabase } from '../lib/supabase';
import type { Meeting, Decision, ActionItem } from '../types/database';

export function MeetingDetailView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [transcriptExpanded, setTranscriptExpanded] = useState<boolean>(false);
  const [shareDropdownOpen, setShareDropdownOpen] = useState<boolean>(false);
  const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [isRegenerating, setIsRegenerating] = useState<boolean>(false);

  // Toast State
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success');

  function showToast(message: string, type: 'success' | 'error' | 'info' = 'success') {
    setToastMessage(message);
    setToastType(type);
  }

  const fetchMeetingDetail = useCallback(async () => {
    if (!id) return;

    try {
      setIsLoading(true);

      const { data: mData, error: mError } = await supabase
        .from('meetings')
        .select('*')
        .eq('id', id)
        .single();

      if (mError) throw mError;
      setMeeting(mData);

      const { data: dData, error: dError } = await supabase
        .from('decisions')
        .select('*')
        .eq('meeting_id', id)
        .order('created_at', { ascending: true });

      if (dError) throw dError;
      setDecisions(dData || []);

      const { data: aData, error: aError } = await supabase
        .from('action_items')
        .select('*')
        .eq('meeting_id', id)
        .order('created_at', { ascending: true });

      if (aError) throw aError;
      setActionItems(aData || []);
    } catch (err: any) {
      console.warn('Supabase fetch failed:', err.message);
      setMeeting(null);
      setDecisions([]);
      setActionItems([]);
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchMeetingDetail();

    if (!id) return;

    const channel = supabase
      .channel(`meeting_detail_${id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'decisions', filter: `meeting_id=eq.${id}` },
        () => fetchMeetingDetail()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'action_items', filter: `meeting_id=eq.${id}` },
        () => fetchMeetingDetail()
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'meetings', filter: `id=eq.${id}` },
        () => fetchMeetingDetail()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, fetchMeetingDetail]);

  async function handleToggleTask(item: ActionItem) {
    const nextCompleted = !item.is_completed;
    setActionItems((prev) =>
      prev.map((a) => (a.id === item.id ? { ...a, is_completed: nextCompleted } : a))
    );

    const { error } = await supabase
      .from('action_items')
      .update({ is_completed: nextCompleted })
      .eq('id', item.id);

    if (error) {
      setActionItems((prev) =>
        prev.map((a) => (a.id === item.id ? { ...a, is_completed: item.is_completed } : a))
      );
      showToast('Gagal memperbarui status tugas.', 'error');
      return;
    }

    showToast(
      nextCompleted ? 'Tugas ditandai selesai.' : 'Tugas dikembalikan ke daftar tunggu.',
      'info'
    );
  }

  async function handleRegenerateSummary() {
    if (!meeting || !meeting.transcript) {
      showToast('Transkrip belum tersedia untuk diringkas ulang.', 'error');
      return;
    }
    setIsRegenerating(true);
    try {
      const { error } = await supabase.functions.invoke('ingest-audio', {
        body: {
          meeting_id: meeting.id,
          is_chunk: false,
          skip_device_reset: true,
        },
      });
      if (error) throw error;
      await fetchMeetingDetail();
      showToast('Ringkasan rapat berhasil diperbarui secara mendalam.');
    } catch (err) {
      console.error('Failed to regenerate summary:', err);
      showToast('Gagal memperbarui ringkasan rapat.', 'error');
    } finally {
      setIsRegenerating(false);
    }
  }

  // Export functions
  function handleCopyClipboard() {
    if (!meeting) return;

    let text = `# ${meeting.title}\n`;
    text += `Waktu: ${new Date(meeting.started_at).toLocaleString('id-ID')}\n`;
    text += `Durasi: ${Math.round(meeting.duration_seconds / 60)} menit\n\n`;

    text += `## Ringkasan Rapat:\n${meeting.summary || '-'}\n\n`;

    text += `## Keputusan Penting:\n`;
    if (decisions.length === 0) {
      text += `- Belum ada keputusan tercatat.\n`;
    } else {
      decisions.forEach((d) => {
        text += `- ${d.content}\n`;
      });
    }

    text += `\n## Tugas Tindak Lanjut:\n`;
    if (actionItems.length === 0) {
      text += `- Tidak ada tugas tindak lanjut.\n`;
    } else {
      actionItems.forEach((a) => {
        text += `- [${a.is_completed ? 'x' : ' '}] ${a.task} (${a.assignee})\n`;
      });
    }

    navigator.clipboard
      .writeText(text)
      .then(() => showToast('Teks notulensi disalin ke clipboard!'))
      .catch(() => showToast('Gagal menyalin teks ke clipboard', 'error'));
  }

  function handleDownloadMarkdown() {
    if (!meeting) return;

    const md = `---
title: "${meeting.title}"
date: "${meeting.started_at}"
duration_minutes: ${Math.round(meeting.duration_seconds / 60)}
sentiment: "${meeting.sentiment || 'Neutral'}"
urgency: "${meeting.urgency || 'Normal'}"
---

# ${meeting.title}
**Waktu Pelaksanaan:** ${new Date(meeting.started_at).toLocaleString('id-ID')}
**Durasi:** ${Math.round(meeting.duration_seconds / 60)} Menit

## Ringkasan Rapat
${meeting.summary || 'Tidak ada ringkasan.'}

## Keputusan Penting
${decisions.map((d) => `* ${d.content}`).join('\n') || '* Tidak ada keputusan tercatat.'}

## Tugas Tindak Lanjut
${actionItems.map((a) => `* [${a.is_completed ? 'x' : ' '}] ${a.task} (${a.assignee})`).join('\n') || '* Tidak ada tugas tindak lanjut.'}

## Transkrip Lengkap
\`\`\`
${meeting.transcript || 'Transkrip tidak tersedia.'}
\`\`\`
`;

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Mochi-Notulen-${meeting.id.slice(0, 8)}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('File Markdown berhasil diunduh!');
  }

  function handlePrintPdf() {
    window.print();
  }

  function handleShareWhatsApp() {
    if (!meeting) return;
    const text = encodeURIComponent(
      `*Notulensi Rapat Mochi: ${meeting.title}*\n\nRingkasan:\n${meeting.summary || ''}\n\nSelengkapnya dapat dilihat pada Web Dashboard Mochi.`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
    setShareDropdownOpen(false);
  }

  function handleShareTelegram() {
    if (!meeting) return;
    const text = encodeURIComponent(
      `Notulensi Rapat Mochi: ${meeting.title}\n\nRingkasan:\n${meeting.summary || ''}`
    );
    window.open(`https://t.me/share/url?url=${window.location.href}&text=${text}`, '_blank');
    setShareDropdownOpen(false);
  }

  async function handleDeleteMeeting() {
    if (!meeting) return;
    setIsDeleting(true);
    try {
      const { error } = await supabase
        .from('meetings')
        .delete()
        .eq('id', meeting.id);

      if (error) throw error;

      setShowDeleteModal(false);
      navigate('/');
    } catch (err) {
      console.error('Failed to delete meeting:', err);
      showToast('Gagal menghapus catatan rapat.', 'error');
    } finally {
      setIsDeleting(false);
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-gutter-lg py-space-xl text-center font-body-md text-on-surface-variant">
        Memuat detail rapat...
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="max-w-7xl mx-auto px-gutter-lg py-space-xl text-center">
        <p className="font-headline-sm text-on-surface">Data pertemuan tidak ditemukan.</p>
        <Link to="/" className="inline-block mt-4 text-primary font-body-semibold">
          ← Kembali ke Dashboard
        </Link>
      </div>
    );
  }

  const durationMin = Math.max(1, Math.round(meeting.duration_seconds / 60));

  return (
    <div className="flex flex-col w-full pb-16">
      <Toast message={toastMessage} type={toastType} onClose={() => setToastMessage(null)} />

      <div className="w-full max-w-[1520px] mx-auto px-margin md:px-margin-lg lg:px-gutter-lg py-space-lg">
        <div className="glass-shell rounded-[28px] p-4 sm:p-6 lg:p-8 flex flex-col gap-6">
          {/* Top Navigation & Action Header */}
          <header className="flex flex-col gap-space-md">
            {/* Back Link */}
            <div>
              <Link
                to="/"
                className="inline-flex items-center gap-space-xs text-secondary hover:text-primary transition-colors font-body-semibold text-body-semibold group"
              >
                <span className="material-symbols-outlined text-[18px] transition-transform group-hover:-translate-x-1">
                  arrow_back
                </span>
                <span>Kembali ke Daftar Rapat</span>
              </Link>
            </div>

            {/* Title & Actions Row */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-space-lg">
              <div className="flex flex-col gap-space-xs">
                <div className="flex flex-wrap items-center gap-space-sm mb-1">
                  {/* Sentiment Outlined Pill Badge (like reference) */}
                  <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full border border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    {meeting.sentiment || 'Produktif'}
                  </span>
                </div>

                <h1 className="font-display-hero text-display-hero text-on-surface tracking-tight">
                  {meeting.title}
                </h1>

                <div className="flex flex-wrap items-center gap-x-space-md gap-y-1 text-on-surface-variant font-body-md text-body-md">
                  <span className="flex items-center gap-1">
                    <span className="material-symbols-outlined text-outline text-[16px]">calendar_today</span>
                    {new Date(meeting.started_at).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <span className="material-symbols-outlined text-outline text-[16px]">schedule</span>
                    {new Date(meeting.started_at).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    WIB
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1 text-primary font-medium">
                    <span className="material-symbols-outlined text-[16px]">timer</span>
                    Durasi {durationMin} Menit
                  </span>
                </div>
              </div>

              {/* 1-Click Export Toolbar */}
              <div className="flex flex-wrap items-center gap-space-xs glass-card p-1.5 rounded-2xl">
                <button
                  type="button"
                  onClick={handleCopyClipboard}
                  className="flex items-center gap-space-xs px-space-sm py-2 min-h-[40px] rounded-xl glass-panel hover:scale-[1.02] text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all font-body-semibold text-body-semibold"
                  title="Salin seluruh ringkasan & keputusan"
                >
                  <span className="material-symbols-outlined text-primary text-[18px]">content_copy</span>
                  <span className="hidden sm:inline">Salin Catatan</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="flex items-center gap-space-xs px-space-sm py-2 min-h-[40px] rounded-xl hover:bg-white/40 dark:hover:bg-white/5 text-on-surface-variant hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all font-body-semibold text-body-semibold"
                  title="Unduh file catatan"
                >
                  <span className="material-symbols-outlined text-secondary text-[18px]">download</span>
                  <span className="hidden sm:inline">Unduh (.md)</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="flex items-center gap-space-xs px-space-sm py-2 min-h-[40px] rounded-xl hover:bg-white/40 dark:hover:bg-white/5 text-on-surface-variant hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all font-body-semibold text-body-semibold cursor-pointer"
                  title="Cetak laporan PDF"
                >
                  <span className="material-symbols-outlined text-outline text-[18px]">print</span>
                  <span className="hidden sm:inline">Cetak PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowDeleteModal(true)}
                  className="flex items-center gap-space-xs px-space-sm py-2 min-h-[40px] rounded-xl hover:bg-error/10 text-on-surface-variant hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error transition-all font-body-semibold text-body-semibold cursor-pointer"
                  title="Hapus hasil transkrip dan rapat"
                >
                  <span className="material-symbols-outlined text-[18px]">delete</span>
                  <span className="hidden sm:inline">Hapus</span>
                </button>

                <div className="h-4 w-[1px] bg-surface-container-highest mx-0.5"></div>

                {/* Share Dropdown Wrapper */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShareDropdownOpen(!shareDropdownOpen)}
                    className="flex items-center gap-space-xs px-space-sm py-2 min-h-[40px] rounded-xl bg-amber-500 text-neutral-950 font-body-semibold text-body-semibold hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shadow-sm transition-all"
                  >
                    <span className="material-symbols-outlined text-[18px]">share</span>
                    <span>Bagikan</span>
                    <span className="material-symbols-outlined text-[16px]">expand_more</span>
                  </button>

                  {shareDropdownOpen && (
                    <div className="absolute right-0 mt-2 w-48 rounded-2xl glass-panel p-1.5 z-30 flex flex-col gap-0.5">
                      <button
                        type="button"
                        onClick={handleShareWhatsApp}
                        className="w-full text-left px-space-sm py-2 rounded-xl hover:bg-white/50 dark:hover:bg-white/10 flex items-center gap-2 text-on-surface font-body-md text-body-md transition-colors"
                      >
                        <span className="material-symbols-outlined text-secondary text-[18px]">chat</span>
                        WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={handleShareTelegram}
                        className="w-full text-left px-space-sm py-2 rounded-xl hover:bg-white/50 dark:hover:bg-white/10 flex items-center gap-2 text-on-surface font-body-md text-body-md transition-colors"
                      >
                        <span className="material-symbols-outlined text-primary text-[18px]">send</span>
                        Telegram
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </header>

          {/* Main Grid: Ringkasan Rapat (Left) + Keputusan Penting (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Column: Executive Summary (7 Cols) */}
            <div className="lg:col-span-7 flex flex-col gap-5">
              <article className="p-6 rounded-[24px] glass-card flex flex-col gap-4 relative overflow-hidden">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-black/[0.05] dark:border-white/[0.06]">
                  <span className="text-xs uppercase tracking-wider text-on-surface-variant/90 font-semibold">
                    RINGKASAN &amp; POIN PEMBAHASAN RAPAT
                  </span>
                  <div className="flex items-center gap-2">
                    {meeting.transcript && (
                      <button
                        type="button"
                        onClick={handleRegenerateSummary}
                        disabled={isRegenerating}
                        className="px-3 py-1.5 min-h-[36px] rounded-xl glass-subtle text-xs font-semibold text-on-surface hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        title="Buat ulang ringkasan mendalam dari transkrip"
                      >
                        <span
                          className={`material-symbols-outlined text-[15px] text-primary ${
                            isRegenerating ? 'animate-spin' : ''
                          }`}
                        >
                          autorenew
                        </span>
                        <span>{isRegenerating ? 'Menyusun...' : 'Perbarui Ringkasan'}</span>
                      </button>
                    )}
                    <div className="w-7 h-7 rounded-full bg-amber-500 text-neutral-950 flex items-center justify-center shadow-sm">
                      <span className="material-symbols-outlined text-[16px]">description</span>
                    </div>
                  </div>
                </div>

                {meeting.summary ? (
                  <div className="flex flex-col gap-2.5 text-on-surface font-body-md text-body-md leading-relaxed">
                    {meeting.summary.split('\n').map((rawLine, idx) => {
                      const line = rawLine.trim();
                      if (!line) return null;

                      const cleanedLine = line.replace(/^\*\*|\*\*$/g, '').replace(/^#{1,4}\s*/, '');
                      const isTopicHeading =
                        /^\d+\.\s+/.test(cleanedLine) ||
                        /^Ringkasan Utama:?$/i.test(cleanedLine) ||
                        (line.startsWith('**') && line.endsWith('**')) ||
                        line.startsWith('###');
                      const isBullet = /^[-•*]\s+/.test(line);

                      if (isTopicHeading) {
                        return (
                          <h3
                            key={idx}
                            className="font-bold text-sm sm:text-base text-on-surface mt-3 first:mt-0 pt-2 first:pt-0 border-t first:border-t-0 border-black/[0.05] dark:border-white/[0.06]"
                          >
                            {cleanedLine}
                          </h3>
                        );
                      }

                      if (isBullet) {
                        const bulletText = line.replace(/^[-•*]\s+/, '').replace(/\*\*(.*?)\*\*/g, '$1');
                        return (
                          <div key={idx} className="flex items-start gap-2.5 pl-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-2 flex-shrink-0" />
                            <p className="text-sm text-on-surface leading-relaxed flex-1">
                              {bulletText}
                            </p>
                          </div>
                        );
                      }

                      return (
                        <p key={idx} className="text-sm text-on-surface leading-relaxed">
                          {cleanedLine}
                        </p>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-on-surface-variant italic">
                    Belum ada ringkasan untuk rapat ini.
                  </p>
                )}
              </article>
            </div>

            {/* Right Column: Key Decisions & Action Items Cards (5 Cols) */}
            <div className="lg:col-span-5 flex flex-col gap-5">
              {/* Key Decisions Card */}
              <article className="p-6 rounded-[24px] glass-card flex flex-col gap-4">
                <div className="flex items-center justify-between pb-2 border-b border-black/[0.05] dark:border-white/[0.06]">
                  <span className="text-xs uppercase tracking-wider text-on-surface-variant/90 font-semibold">
                    KEPUTUSAN PENTING ({decisions.length})
                  </span>
                  <div className="w-7 h-7 rounded-full bg-amber-500 text-neutral-950 flex items-center justify-center shadow-sm">
                    <span className="material-symbols-outlined text-[16px]">gavel</span>
                  </div>
                </div>

                <div className="flex flex-col divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                  {decisions.length === 0 ? (
                    <p className="text-sm text-on-surface-variant italic py-2">Belum ada keputusan yang tercatat.</p>
                  ) : (
                    decisions.map((d, idx) => (
                      <div
                        key={d.id}
                        className="py-3.5 px-2 flex items-start gap-3 hover:bg-white/40 dark:hover:bg-white/[0.04] rounded-xl transition-colors"
                      >
                        <span className="w-6 h-6 rounded-full glass-subtle text-xs font-bold text-on-surface flex items-center justify-center flex-shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <p className="font-body-semibold text-sm text-on-surface leading-snug">
                          {d.content}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </article>

              {/* Action Items / Tugas Tindak Lanjut Card */}
              <article className="p-6 rounded-[24px] glass-card flex flex-col gap-4">
                <div className="flex items-center justify-between pb-2 border-b border-black/[0.05] dark:border-white/[0.06]">
                  <div className="flex items-center gap-2">
                    <span className="text-xs uppercase tracking-wider text-on-surface-variant/90 font-semibold">
                      TUGAS TINDAK LANJUT ({actionItems.filter((a) => a.is_completed).length}/{actionItems.length})
                    </span>
                  </div>
                  <div className="w-7 h-7 rounded-full bg-amber-500 text-neutral-950 flex items-center justify-center shadow-sm">
                    <span className="material-symbols-outlined text-[16px]">task_alt</span>
                  </div>
                </div>

                <div className="flex flex-col divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                  {actionItems.length === 0 ? (
                    <p className="text-sm text-on-surface-variant italic py-2">
                      Tidak ada tugas tindak lanjut untuk rapat ini.
                    </p>
                  ) : (
                    actionItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleToggleTask(item)}
                        className="w-full py-3.5 px-2.5 min-h-[48px] flex items-start gap-3 text-left hover:bg-white/40 dark:hover:bg-white/[0.04] rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary group"
                      >
                        <span
                          className={`material-symbols-outlined text-[20px] flex-shrink-0 mt-0.5 transition-colors ${
                            item.is_completed
                              ? 'text-emerald-500'
                              : 'text-outline group-hover:text-primary'
                          }`}
                        >
                          {item.is_completed ? 'check_box' : 'check_box_outline_blank'}
                        </span>

                        <div className="flex-1 min-w-0 flex flex-col gap-1">
                          <span
                            className={`text-sm leading-snug transition-colors ${
                              item.is_completed
                                ? 'line-through text-on-surface-variant'
                                : 'font-body-semibold text-on-surface'
                            }`}
                          >
                            {item.task}
                          </span>

                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md glass-subtle text-[11px] font-medium text-on-surface-variant">
                              <span className="material-symbols-outlined text-[13px] text-primary">
                                person
                              </span>
                              <span>{item.assignee || 'Tim'}</span>
                            </span>
                            {item.is_completed && (
                              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                Selesai
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </article>
            </div>
          </div>

          {/* Full Transcript Accordion */}
          <section className="rounded-[24px] glass-card overflow-hidden">
            {/* Accordion Header Button */}
            <button
              type="button"
              onClick={() => setTranscriptExpanded(!transcriptExpanded)}
              className="w-full px-6 py-4 flex items-center justify-between hover:bg-white/30 dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-full bg-amber-500 text-neutral-950 flex items-center justify-center shadow-sm">
                  <span className="material-symbols-outlined text-[16px]">transcribe</span>
                </div>
                <div className="flex flex-col">
                  <h2 className="text-xs uppercase tracking-wider text-on-surface font-semibold">
                    TRANSKRIP PERCAKAPAN LENGKAP
                  </h2>
                  <span className="font-body-md text-xs text-on-surface-variant mt-0.5">
                    Catatan percakapan rapat secara lengkap dan berurutan
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-space-sm">
                <span className="text-xs text-on-surface-variant font-medium hidden sm:inline">
                  {transcriptExpanded ? 'Tutup Transkrip' : 'Lihat Semua ›'}
                </span>
                <span className="material-symbols-outlined text-outline transition-transform duration-200">
                  {transcriptExpanded ? 'expand_less' : 'expand_more'}
                </span>
              </div>
            </button>

            {/* Accordion Content */}
            {transcriptExpanded && (
              <div className="px-6 py-4 border-t border-black/[0.05] dark:border-white/[0.06]">
                {meeting.transcript ? (
                  <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06] font-body-md text-sm text-on-surface leading-relaxed">
                    {meeting.transcript.split('\n').filter(Boolean).map((line, idx) => (
                      <div key={idx} className="py-3 px-2 hover:bg-white/35 dark:hover:bg-white/[0.03] rounded-lg">
                        <p>{line}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-on-surface-variant text-sm italic py-4 text-center">
                    Transkrip audio tidak tersedia untuk pertemuan ini.
                  </p>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      <Modal
        isOpen={showDeleteModal}
        onClose={() => !isDeleting && setShowDeleteModal(false)}
        title="Hapus Catatan Rapat?"
        description="Transkrip, ringkasan, keputusan penting, dan tugas dari rapat ini akan dihapus permanen."
      >
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-surface-container text-xs text-on-surface-variant space-y-1">
            <p className="font-semibold text-sm text-on-surface truncate">
              {meeting.title}
            </p>
            <p>
              Durasi: {durationMin} menit
            </p>
          </div>

          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => setShowDeleteModal(false)}
              disabled={isDeleting}
              className="px-4 py-2.5 min-h-[44px] rounded-xl bg-surface-container-high text-on-surface font-body-semibold text-sm hover:bg-surface-bright cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleDeleteMeeting}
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
    </div>
  );
}

import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Toast } from '../components/ui/Toast';
import demoMeetingsData from '../data/demo-meetings.json';
import { supabase } from '../lib/supabase';
import type { Meeting, Decision } from '../types/database';

export function MeetingDetailView() {
  const { id } = useParams<{ id: string }>();

  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [transcriptExpanded, setTranscriptExpanded] = useState<boolean>(false);
  const [shareDropdownOpen, setShareDropdownOpen] = useState<boolean>(false);

  // Toast State
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success');

  function showToast(message: string, type: 'success' | 'error' | 'info' = 'success') {
    setToastMessage(message);
    setToastType(type);
  }

  // 1. Initial Data Fetch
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
    } catch (err: any) {
      console.warn('Supabase fetch failed, looking up from offline demo dataset:', err.message);

      const mockMeeting = (demoMeetingsData as any[]).find((m: any) => m.id === id) || (demoMeetingsData as any[])[0];
      if (mockMeeting) {
        setMeeting({
          id: mockMeeting.id,
          title: mockMeeting.title,
          started_at: mockMeeting.started_at,
          ended_at: mockMeeting.ended_at,
          duration_seconds: mockMeeting.duration_seconds,
          status: mockMeeting.status,
          summary: mockMeeting.summary,
          sentiment: mockMeeting.sentiment,
          urgency: mockMeeting.urgency,
          transcript: mockMeeting.transcript,
          created_at: mockMeeting.started_at,
        });

        const mockDecisions: Decision[] = (mockMeeting.decisions || []).map((content: string, idx: number) => ({
          id: `dec-${mockMeeting.id}-${idx}`,
          meeting_id: mockMeeting.id,
          content,
          created_at: mockMeeting.started_at,
        }));
        setDecisions(mockDecisions);
      }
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
        { event: 'UPDATE', schema: 'public', table: 'meetings', filter: `id=eq.${id}` },
        () => fetchMeetingDetail()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, fetchMeetingDetail]);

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
${decisions.map((d) => `* [x] ${d.content}`).join('\n') || '* Tidak ada keputusan tercatat.'}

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

      <div className="w-full max-w-7xl mx-auto px-margin md:px-gutter-lg py-space-xl flex flex-col gap-space-xl">
        {/* Top Navigation & Action Header (US-5) */}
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
                {/* Sentiment Badge */}
                <span className="inline-flex items-center gap-1.5 px-space-sm py-0.5 rounded-full bg-surface-container-high text-secondary font-label-sm text-label-sm">
                  <span className="w-2 h-2 rounded-full bg-secondary"></span>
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
            <div className="flex flex-wrap items-center gap-space-xs bg-surface-container-low p-1.5 rounded-xl shadow-sm border border-surface-container-highest/40">
              <button
                type="button"
                onClick={handleCopyClipboard}
                className="flex items-center gap-space-xs px-space-sm py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-bright text-on-surface transition-all font-body-semibold text-body-semibold"
                title="Salin seluruh ringkasan & keputusan"
              >
                <span className="material-symbols-outlined text-primary text-[18px]">content_copy</span>
                <span className="hidden sm:inline">Salin Catatan</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="flex items-center gap-space-xs px-space-sm py-1.5 rounded-lg hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-all font-body-semibold text-body-semibold"
                title="Unduh file catatan"
              >
                <span className="material-symbols-outlined text-secondary text-[18px]">download</span>
                <span className="hidden sm:inline">Unduh (.md)</span>
              </button>

              <button
                type="button"
                onClick={handlePrintPdf}
                className="flex items-center gap-space-xs px-space-sm py-1.5 rounded-lg hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-all font-body-semibold text-body-semibold"
                title="Cetak laporan PDF"
              >
                <span className="material-symbols-outlined text-outline text-[18px]">print</span>
                <span className="hidden sm:inline">Cetak PDF</span>
              </button>

              <div className="h-4 w-[1px] bg-surface-container-highest mx-0.5"></div>

              {/* Share Dropdown Wrapper */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShareDropdownOpen(!shareDropdownOpen)}
                  className="flex items-center gap-space-xs px-space-sm py-1.5 rounded-lg bg-primary text-on-primary font-body-semibold text-body-semibold hover:opacity-95 shadow-sm transition-all"
                >
                  <span className="material-symbols-outlined text-[18px]">share</span>
                  <span>Bagikan</span>
                  <span className="material-symbols-outlined text-[16px]">expand_more</span>
                </button>

                {shareDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-48 rounded-xl bg-surface-container-high shadow-2xl p-1 z-30 flex flex-col gap-0.5">
                    <button
                      type="button"
                      onClick={handleShareWhatsApp}
                      className="w-full text-left px-space-sm py-2 rounded-lg hover:bg-surface-bright flex items-center gap-2 text-on-surface font-body-md text-body-md transition-colors"
                    >
                      <span className="material-symbols-outlined text-secondary text-[18px]">chat</span>
                      WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={handleShareTelegram}
                      className="w-full text-left px-space-sm py-2 rounded-lg hover:bg-surface-bright flex items-center gap-2 text-on-surface font-body-md text-body-md transition-colors"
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">
          {/* Left Column: Executive Summary (7 Cols) */}
          <div className="lg:col-span-7 flex flex-col gap-space-lg">
            <article className="p-space-lg rounded-2xl bg-surface-container-low shadow-sm border border-surface-container-highest/40 flex flex-col gap-space-md relative overflow-hidden">
              <div className="flex items-center gap-space-sm">
                <div className="w-8 h-8 rounded-lg bg-surface-container-high flex items-center justify-center text-primary">
                  <span className="material-symbols-outlined text-[20px]">description</span>
                </div>
                <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  Ringkasan Rapat
                </h2>
              </div>

              <div className="flex flex-col gap-space-sm text-on-surface-variant font-body-md text-body-md leading-relaxed whitespace-pre-line">
                {meeting.summary || 'Belum ada ringkasan untuk rapat ini.'}
              </div>
            </article>
          </div>

          {/* Right Column: Key Decisions Card (5 Cols) */}
          <div className="lg:col-span-5 flex flex-col gap-space-lg">
            <article className="p-space-lg rounded-2xl bg-surface-container-low shadow-sm border border-surface-container-highest/40 flex flex-col gap-space-md">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-space-sm">
                  <div className="w-8 h-8 rounded-lg bg-surface-container-high flex items-center justify-center text-secondary">
                    <span className="material-symbols-outlined text-[20px]">gavel</span>
                  </div>
                  <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                    Keputusan Penting
                  </h2>
                </div>
                <span className="px-space-sm py-0.5 rounded-full bg-surface-container-high text-secondary text-xs font-semibold">
                  {decisions.length} Keputusan
                </span>
              </div>

              <div className="flex flex-col gap-space-sm">
                {decisions.length === 0 ? (
                  <p className="text-sm text-on-surface-variant italic">Belum ada keputusan yang tercatat.</p>
                ) : (
                  decisions.map((d) => (
                    <div
                      key={d.id}
                      className="p-space-md rounded-xl bg-surface-container flex items-start gap-space-sm hover:bg-surface-container-high transition-colors"
                    >
                      <span className="material-symbols-outlined text-secondary text-[20px] flex-shrink-0 mt-0.5">
                        check_circle
                      </span>
                      <p className="font-body-semibold text-body-semibold text-on-surface">
                        {d.content}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </article>
          </div>
        </div>

        {/* Full Transcript Accordion */}
        <section className="rounded-2xl bg-surface-container-low shadow-sm overflow-hidden">
          {/* Accordion Header Button */}
          <button
            type="button"
            onClick={() => setTranscriptExpanded(!transcriptExpanded)}
            className="w-full px-space-lg py-space-md flex items-center justify-between bg-surface-container-low hover:bg-surface-container transition-colors text-left"
          >
            <div className="flex items-center gap-space-sm">
              <div className="w-8 h-8 rounded-lg bg-surface-container-high flex items-center justify-center text-primary">
                <span className="material-symbols-outlined text-[20px]">transcribe</span>
              </div>
              <div className="flex flex-col">
                <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  Transkrip Percakapan Lengkap
                </h2>
                <span className="font-body-md text-xs text-on-surface-variant">
                  Catatan percakapan rapat secara lengkap dan berurutan
                </span>
              </div>
            </div>

            <div className="flex items-center gap-space-sm">
              <span className="font-caption-mono text-caption-mono text-on-surface-variant hidden sm:inline">
                {transcriptExpanded ? 'Klik untuk Menutup' : 'Klik untuk Membuka'}
              </span>
              <span className="material-symbols-outlined text-outline transition-transform duration-200">
                {transcriptExpanded ? 'expand_less' : 'expand_more'}
              </span>
            </div>
          </button>

          {/* Accordion Content */}
          {transcriptExpanded && (
            <div className="px-space-lg py-space-md border-t border-surface-container-highest/40 bg-surface-container">
              {meeting.transcript ? (
                <div className="space-y-3 font-body-md text-sm text-on-surface leading-relaxed">
                  {meeting.transcript.split('\n').filter(Boolean).map((line, idx) => (
                    <div key={idx} className="p-3 rounded-lg bg-surface-container-low">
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
  );
}

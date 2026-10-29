import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Copy,
  Download,
  Printer,
  CheckSquare,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Plus,
  Edit2,
  Trash2,
  AlertCircle,
  Share2,
  CheckCircle2,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { SentimentBadge, UrgencyBadge } from '../components/ui/Badge';
import { Skeleton } from '../components/ui/Skeleton';
import { Toast } from '../components/ui/Toast';
import demoMeetingsData from '../data/demo-meetings.json';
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

  // Toast State
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success');

  // Inline Add Task Form State (FR-4.4.3c)
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [newTaskText, setNewTaskText] = useState<string>('');
  const [newAssignee, setNewAssignee] = useState<string>('Unassigned');
  const [isAddingTask, setIsAddingTask] = useState<boolean>(false);

  // Inline Edit Task State (FR-4.4.3d)
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editTaskText, setEditTaskText] = useState<string>('');
  const [editAssignee, setEditAssignee] = useState<string>('');

  const editInputRef = useRef<HTMLInputElement>(null);

  function showToast(message: string, type: 'success' | 'error' | 'info' = 'success') {
    setToastMessage(message);
    setToastType(type);
  }

  // 1. Initial Data Fetch
  useEffect(() => {
    async function loadMeetingDetails() {
      if (!id) return;
      try {
        setIsLoading(true);

        const { data: meetingData, error: mError } = await supabase
          .from('meetings')
          .select('*')
          .eq('id', id)
          .single();

        if (mError) {
          // Check static demo fallback (AC-063)
          const demoFound = (demoMeetingsData as any[]).find((d) => d.id === id);
          if (demoFound) {
            setMeeting(demoFound);
            setDecisions(
              (demoFound.decisions || []).map((content: string, idx: number) => ({
                id: `demo-dec-${idx}`,
                meeting_id: id,
                content,
                created_at: demoFound.started_at,
              }))
            );
            setActionItems(demoFound.action_items || []);
            return;
          }
          throw mError;
        }

        setMeeting(meetingData);

        const { data: decisionsData } = await supabase
          .from('decisions')
          .select('*')
          .eq('meeting_id', id)
          .order('created_at', { ascending: true });
        setDecisions(decisionsData || []);

        const { data: actionsData } = await supabase
          .from('action_items')
          .select('*')
          .eq('meeting_id', id)
          .order('created_at', { ascending: true });
        setActionItems(actionsData || []);
      } catch (err) {
        console.error('Error loading meeting details:', err);
        showToast('Gagal memuat detail rapat.', 'error');
      } finally {
        setIsLoading(false);
      }
    }

    loadMeetingDetails();
  }, [id]);

  // 2. Realtime Subscriptions (FR-4.4.1 & FR-4.4.3e)
  useEffect(() => {
    if (!id) return;

    // Listen to meeting updates (summary, status, etc.)
    const meetingChannel = supabase
      .channel(`meeting_detail_${id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'meetings',
          filter: `id=eq.${id}`,
        },
        (payload) => {
          const updated = payload.new as Meeting;
          if (updated) {
            setMeeting(updated);
          }
        }
      )
      .subscribe();

    // Listen to action items updates
    const actionsChannel = supabase
      .channel(`actions_${id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'action_items',
          filter: `meeting_id=eq.${id}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const newItem = payload.new as ActionItem;
            setActionItems((prev) => {
              if (prev.some((item) => item.id === newItem.id)) return prev;
              return [...prev, newItem];
            });
          } else if (payload.eventType === 'UPDATE') {
            const updatedItem = payload.new as ActionItem;
            setActionItems((prev) =>
              prev.map((item) => (item.id === updatedItem.id ? updatedItem : item))
            );
          } else if (payload.eventType === 'DELETE') {
            const oldId = payload.old.id;
            setActionItems((prev) => prev.filter((item) => item.id !== oldId));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(meetingChannel);
      supabase.removeChannel(actionsChannel);
    };
  }, [id]);

  // Focus input when inline editing starts
  useEffect(() => {
    if (editingItemId && editInputRef.current) {
      editInputRef.current.focus();
    }
  }, [editingItemId]);

  // Toggle Action Item with Optimistic Update (FR-4.4.3b)
  async function toggleActionItem(itemId: string, currentState: boolean) {
    const nextState = !currentState;
    setActionItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, is_completed: nextState } : item))
    );

    try {
      const { error } = await supabase
        .from('action_items')
        .update({ is_completed: nextState })
        .eq('id', itemId);

      if (error) throw error;
    } catch (err) {
      console.error('Failed to toggle action item:', err);
      // Rollback on failure
      setActionItems((prev) =>
        prev.map((item) => (item.id === itemId ? { ...item, is_completed: currentState } : item))
      );
      showToast('Gagal menyimpan status tugas. Perubahan dibatalkan.', 'error');
    }
  }

  // Add New Task (FR-4.4.3c)
  async function handleAddTask(e: React.FormEvent) {
    e.preventDefault();
    if (!id || newTaskText.trim().length < 3) {
      showToast('Deskripsi tugas minimal 3 karakter.', 'error');
      return;
    }

    try {
      setIsAddingTask(true);
      const { data, error } = await supabase
        .from('action_items')
        .insert({
          meeting_id: id,
          task: newTaskText.trim(),
          assignee: newAssignee.trim() || 'Unassigned',
          is_completed: false,
        })
        .select()
        .single();

      if (error) throw error;

      if (data) {
        setActionItems((prev) => [...prev, data]);
      }

      setNewTaskText('');
      setNewAssignee('Unassigned');
      setShowAddForm(false);
      showToast('Tugas baru berhasil ditambahkan.');
    } catch (err) {
      console.error('Failed to add task:', err);
      showToast('Gagal menambahkan tugas baru.', 'error');
    } finally {
      setIsAddingTask(false);
    }
  }

  // Start Inline Editing (FR-4.4.3d)
  function startInlineEdit(item: ActionItem) {
    setEditingItemId(item.id);
    setEditTaskText(item.task);
    setEditAssignee(item.assignee);
  }

  // Save Inline Edit (FR-4.4.3d)
  async function saveInlineEdit(itemId: string) {
    if (editTaskText.trim().length < 3) {
      showToast('Deskripsi tugas minimal 3 karakter.', 'error');
      setEditingItemId(null);
      return;
    }

    const previousItem = actionItems.find((i) => i.id === itemId);
    const updatedTask = editTaskText.trim();
    const updatedAssignee = editAssignee.trim() || 'Unassigned';

    // Optimistic update
    setActionItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, task: updatedTask, assignee: updatedAssignee }
          : item
      )
    );
    setEditingItemId(null);

    try {
      const { error } = await supabase
        .from('action_items')
        .update({
          task: updatedTask,
          assignee: updatedAssignee,
        })
        .eq('id', itemId);

      if (error) throw error;
      showToast('Perubahan tugas berhasil disimpan.');
    } catch (err) {
      console.error('Failed to update task:', err);
      if (previousItem) {
        setActionItems((prev) =>
          prev.map((item) => (item.id === itemId ? previousItem : item))
        );
      }
      showToast('Gagal memperbarui tugas.', 'error');
    }
  }

  // Delete Action Item
  async function handleDeleteTask(itemId: string) {
    const previous = [...actionItems];
    setActionItems((prev) => prev.filter((i) => i.id !== itemId));

    try {
      const { error } = await supabase
        .from('action_items')
        .delete()
        .eq('id', itemId);

      if (error) throw error;
      showToast('Tugas berhasil dihapus.');
    } catch (err) {
      console.error('Failed to delete task:', err);
      setActionItems(previous);
      showToast('Gagal menghapus tugas.', 'error');
    }
  }

  // Copy to Clipboard (FR-4.5.1)
  function handleCopySummary() {
    if (!meeting) return;

    const dateStr = new Date(meeting.started_at).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const durationMins = Math.round(meeting.duration_seconds / 60);

    const formattedText = `📋 MOCHI: Ringkasan Rapat
================================
${meeting.title}
${dateStr} · ${durationMins} menit

📝 Ringkasan
${meeting.summary || 'Sedang diproses AI.'}

✅ Keputusan
${decisions.length > 0 ? decisions.map((d, i) => `${i + 1}. ${d.content}`).join('\n') : '- Tidak ada keputusan khusus.'}

📌 Action Items
${actionItems.length > 0 ? actionItems.map((a) => `- [${a.is_completed ? 'x' : ' '}] ${a.task} (@${a.assignee})`).join('\n') : '- Tidak ada action item.'}`;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(formattedText).then(() => {
        showToast('Tersalin ke clipboard!');
      }).catch(() => {
        fallbackCopyText(formattedText);
      });
    } else {
      fallbackCopyText(formattedText);
    }
  }

  function fallbackCopyText(text: string) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    try {
      document.execCommand('copy');
      showToast('Tersalin ke clipboard!');
    } catch (e) {
      showToast('Gagal menyalin otomatis.', 'error');
    }
    document.body.removeChild(textarea);
  }

  // Export to Markdown (FR-4.5.2)
  function handleExportMarkdown() {
    if (!meeting) return;
    const dateFormatted = new Date(meeting.started_at).toISOString().split('T')[0];
    const slug = meeting.title.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');
    const filename = `mochi-${slug}-${dateFormatted}.md`;

    const mdContent = `# ${meeting.title}

- **Tanggal:** ${new Date(meeting.started_at).toLocaleString('id-ID')}
- **Durasi:** ${Math.round(meeting.duration_seconds / 60)} menit
- **Status:** ${meeting.status}
- **Sentimen:** ${meeting.sentiment || 'Normal'}

## Ringkasan Eksekutif
${meeting.summary || 'Sedang diproses AI'}

## Keputusan Kunci
${decisions.map((d) => `- ${d.content}`).join('\n') || '- Tidak ada keputusan khusus.'}

## Action Items
${actionItems.map((a) => `- [${a.is_completed ? 'x' : ' '}] ${a.task} (**@${a.assignee}**)`).join('\n') || '- Tidak ada tugas.'}

## Transkrip Lengkap
\`\`\`
${meeting.transcript || 'Transkrip tidak tersedia.'}
\`\`\`
`;

    const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast('File Markdown berhasil diunduh');
  }

  // Export PDF via Browser Print (FR-4.5.3)
  function handleExportPdf() {
    // Force expand transcript for printable view
    setTranscriptExpanded(true);
    setTimeout(() => {
      window.print();
    }, 150);
  }

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto animate-in fade-in">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-44 w-full rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Skeleton className="h-48 w-full rounded-lg" />
          <Skeleton className="h-48 w-full rounded-lg" />
        </div>
      </div>
    );
  }

  if (!meeting) {
    return (
      <Card className="p-8 text-center max-w-lg mx-auto space-y-4">
        <AlertCircle className="w-8 h-8 text-red-500 mx-auto" aria-hidden="true" />
        <h2 className="text-lg font-semibold text-primary">Data Rapat Tidak Ditemukan</h2>
        <p className="text-xs text-secondary">
          Identitas sesi rapat yang diminta tidak tersedia di database.
        </p>
        <Button variant="secondary" onClick={() => navigate('/')}>
          Kembali ke Beranda
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto animate-in fade-in duration-200">
      {/* Toast Feedback */}
      <Toast
        message={toastMessage}
        type={toastType}
        onClose={() => setToastMessage(null)}
      />

      {/* Top Header Navigation & Export Toolbar (FR-4.5) */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/')}
          leftIcon={<ArrowLeft className="w-4 h-4" />}
        >
          Kembali ke Dashboard
        </Button>

        <div className="flex items-center gap-2 flex-wrap" role="toolbar" aria-label="Aksi Ekspor Notulen">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleCopySummary}
            leftIcon={<Copy className="w-4 h-4" />}
          >
            Salin Notulen
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportMarkdown}
            leftIcon={<Download className="w-4 h-4" />}
          >
            Unduh Markdown
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportPdf}
            leftIcon={<Printer className="w-4 h-4" />}
          >
            Cetak PDF
          </Button>
        </div>
      </div>

      {/* Main Metadata & Executive Summary Card (FR-4.4.1) */}
      <Card className="p-6 md:p-8 space-y-4">
        <div className="flex items-center gap-2 flex-wrap">
          <SentimentBadge sentiment={meeting.sentiment} />
          <UrgencyBadge urgency={meeting.urgency} />
          <span className="text-xs text-secondary">
            {new Date(meeting.started_at).toLocaleDateString('id-ID', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </span>
          <span className="text-xs text-tertiary">
            Durasi: {Math.round(meeting.duration_seconds / 60)} menit
          </span>
          <span className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-700 capitalize font-medium">
            {meeting.status}
          </span>
        </div>

        <h1 className="text-2xl md:text-3xl font-bold text-primary tracking-tight">
          {meeting.title}
        </h1>

        <div className="pt-2 border-t border-border/60">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-accent mb-2 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Executive Summary</span>
          </h2>

          {meeting.summary ? (
            <p className="text-sm text-primary/90 leading-relaxed">
              {meeting.summary}
            </p>
          ) : (
            <div className="space-y-2 py-2">
              <div className="flex items-center gap-2 text-xs text-accent animate-pulse font-medium">
                <Sparkles className="w-4 h-4" />
                <span>AI sedang memproses ringkasan...</span>
              </div>
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          )}
        </div>
      </Card>

      {/* Two-Column Grid: Decisions & Action Items */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Key Decisions Card (FR-4.4.2) */}
        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Share2 className="w-4 h-4 text-accent" aria-hidden="true" />
              <span>Keputusan Kunci</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 flex-1">
            {decisions.length === 0 ? (
              <p className="text-xs text-secondary italic">
                Tidak ada keputusan yang terdeteksi.
              </p>
            ) : (
              decisions.map((decision, index) => (
                <div key={decision.id} className="flex gap-3 text-xs leading-relaxed">
                  <span className="w-5 h-5 rounded-full bg-accent-light text-accent flex items-center justify-center shrink-0 font-bold text-[11px]">
                    {index + 1}
                  </span>
                  <div className="flex items-start gap-1.5 text-primary/90">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{decision.content}</span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Action Items Card with Interactive CRUD (FR-4.4.3) */}
        <Card className="flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              <span>Tugas &amp; Tindak Lanjut</span>
            </CardTitle>

            {!showAddForm && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowAddForm(true)}
                leftIcon={<Plus className="w-3.5 h-3.5 text-accent" />}
                className="text-xs text-accent hover:text-accent-hover min-h-[36px]"
              >
                Tambah Tugas
              </Button>
            )}
          </CardHeader>

          <CardContent className="space-y-3 flex-1">
            {/* Inline Add Task Form (FR-4.4.3c) */}
            {showAddForm && (
              <form
                onSubmit={handleAddTask}
                className="p-3 rounded-lg border border-accent/30 bg-accent-light/30 space-y-3 animate-in fade-in"
              >
                <div className="space-y-2">
                  <input
                    type="text"
                    value={newTaskText}
                    onChange={(e) => setNewTaskText(e.target.value)}
                    placeholder="Tuliskan tugas (minimal 3 karakter)..."
                    required
                    autoFocus
                    className="w-full px-3 py-1.5 bg-card rounded-md border border-border text-xs text-primary placeholder:text-tertiary focus:outline-none focus:ring-2 focus:ring-accent min-h-[38px]"
                  />
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-secondary">PIC:</span>
                    <input
                      type="text"
                      value={newAssignee}
                      onChange={(e) => setNewAssignee(e.target.value)}
                      placeholder="Nama penanggung jawab..."
                      className="px-2.5 py-1 bg-card rounded-md border border-border text-xs text-primary placeholder:text-tertiary focus:outline-none focus:ring-2 focus:ring-accent flex-1 min-h-[34px]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setShowAddForm(false);
                      setNewTaskText('');
                    }}
                    disabled={isAddingTask}
                    className="text-xs min-h-[34px]"
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={isAddingTask}
                    className="text-xs min-h-[34px]"
                  >
                    Simpan Tugas
                  </Button>
                </div>
              </form>
            )}

            {/* Action Items List with Toggle & Inline Edit (FR-4.4.3a, b, d) */}
            {actionItems.length === 0 ? (
              <p className="text-xs text-secondary italic">
                Belum ada tugas tindak lanjut.
              </p>
            ) : (
              actionItems.map((item) => (
                <div
                  key={item.id}
                  className="group flex items-start gap-2.5 p-2 rounded-md hover:bg-card-hover border border-transparent hover:border-border/60 transition-all"
                >
                  {/* Checkbox (FR-4.4.3b) */}
                  <input
                    type="checkbox"
                    checked={item.is_completed}
                    onChange={() => toggleActionItem(item.id, item.is_completed)}
                    aria-label={`Tandai tugas ${item.task} sebagai selesai`}
                    className="mt-1 rounded border-border text-accent focus:ring-accent min-h-[18px] min-w-[18px] cursor-pointer"
                  />

                  {/* Inline Edit or Display Mode (FR-4.4.3d) */}
                  {editingItemId === item.id ? (
                    <div className="flex-1 space-y-2">
                      <input
                        ref={editInputRef}
                        type="text"
                        value={editTaskText}
                        onChange={(e) => setEditTaskText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveInlineEdit(item.id);
                          if (e.key === 'Escape') setEditingItemId(null);
                        }}
                        className="w-full px-2.5 py-1 bg-card rounded border border-accent text-xs text-primary focus:outline-none focus:ring-1 focus:ring-accent"
                      />
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editAssignee}
                          onChange={(e) => setEditAssignee(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveInlineEdit(item.id);
                            if (e.key === 'Escape') setEditingItemId(null);
                          }}
                          className="px-2 py-0.5 bg-card rounded border border-border text-[11px] text-primary"
                          placeholder="PIC"
                        />
                        <button
                          type="button"
                          onClick={() => saveInlineEdit(item.id)}
                          className="text-[11px] text-emerald-700 font-semibold hover:underline px-1"
                        >
                          Simpan (Enter)
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingItemId(null)}
                          className="text-[11px] text-secondary hover:underline px-1"
                        >
                          Batal (Esc)
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 space-y-1">
                      <span
                        onClick={() => startInlineEdit(item)}
                        className={`text-xs block cursor-pointer transition-colors hover:text-accent ${
                          item.is_completed
                            ? 'line-through text-tertiary opacity-60'
                            : 'text-primary'
                        }`}
                        title="Klik teks untuk mengedit tugas"
                      >
                        {item.task}
                      </span>

                      <div className="flex items-center gap-2">
                        <span
                          onClick={() => startInlineEdit(item)}
                          className="inline-block px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-[10px] font-medium cursor-pointer hover:bg-gray-200"
                          title="Klik untuk mengubah penanggung jawab"
                        >
                          PIC: {item.assignee}
                        </span>

                        <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startInlineEdit(item)}
                            aria-label="Edit tugas"
                            className="p-1 rounded text-secondary hover:text-primary hover:bg-black/5"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTask(item.id)}
                            aria-label="Hapus tugas"
                            className="p-1 rounded text-red-500 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Full Transcript Accordion (FR-4.4.4) */}
      <Card>
        <button
          type="button"
          onClick={() => setTranscriptExpanded(!transcriptExpanded)}
          className="w-full p-5 flex items-center justify-between text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg min-h-[44px]"
          aria-expanded={transcriptExpanded}
        >
          <div>
            <h2 className="text-sm font-semibold text-primary">Transkrip Percakapan Lengkap</h2>
            <p className="text-xs text-secondary mt-0.5">Teks percakapan hasil deteksi Groq Whisper</p>
          </div>
          {transcriptExpanded ? (
            <ChevronUp className="w-4 h-4 text-secondary" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-secondary" aria-hidden="true" />
          )}
        </button>

        {transcriptExpanded && (
          <div className="p-5 pt-0 border-t border-border/60 animate-in fade-in duration-150">
            <pre className="font-mono text-xs text-secondary bg-card-hover p-4 rounded-md overflow-x-auto whitespace-pre-wrap leading-relaxed mt-3">
              {meeting.transcript || 'Transkrip belum tersedia untuk sesi ini.'}
            </pre>
          </div>
        )}
      </Card>
    </div>
  );
}

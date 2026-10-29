import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Copy, Download, CheckSquare, Sparkles, ChevronDown, ChevronUp, Check, AlertCircle, Share2 } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { SentimentBadge, UrgencyBadge } from '../components/ui/Badge';
import { Skeleton } from '../components/ui/Skeleton';
import { supabase } from '../lib/supabase';
import type { Meeting, Decision, ActionItem } from '../types/database';

export function MeetingDetailView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [transcriptExpanded, setTranscriptExpanded] = useState<boolean>(false);

  useEffect(() => {
    async function loadMeetingDetails() {
      if (!id) return;
      try {
        setIsLoading(true);

        // Fetch Meeting
        const { data: meetingData, error: mError } = await supabase
          .from('meetings')
          .select('*')
          .eq('id', id)
          .single();

        if (mError) throw mError;
        setMeeting(meetingData);

        // Fetch Decisions
        const { data: decisionsData } = await supabase
          .from('decisions')
          .select('*')
          .eq('meeting_id', id);
        setDecisions(decisionsData || []);

        // Fetch Action Items
        const { data: actionsData } = await supabase
          .from('action_items')
          .select('*')
          .eq('meeting_id', id);
        setActionItems(actionsData || []);
      } catch (err) {
        console.error('Error loading meeting details:', err);
      } finally {
        setIsLoading(false);
      }
    }

    loadMeetingDetails();
  }, [id]);

  // Optimistic Toggle for Action Item
  async function toggleActionItem(itemId: string, currentState: boolean) {
    const nextState = !currentState;
    // Optimistic state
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
    }
  }

  // Copy Summary to Clipboard
  function handleCopySummary() {
    if (!meeting) return;
    const text = `*Notulen Rapat: ${meeting.title}*\nTanggal: ${new Date(meeting.started_at).toLocaleDateString('id-ID')}\nSentimen: ${meeting.sentiment || 'Normal'}\n\n*Ringkasan:*\n${meeting.summary || '-'}\n\n*Keputusan:*\n${decisions.map((d, i) => `${i + 1}. ${d.content}`).join('\n')}\n\n*Action Items:*\n${actionItems.map((a) => `[${a.is_completed ? 'x' : ' '}] ${a.task} (@${a.assignee})`).join('\n')}`;

    navigator.clipboard.writeText(text);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  }

  // Export to Markdown
  function handleExportMarkdown() {
    if (!meeting) return;
    const mdContent = `# ${meeting.title}\n\n- **Tanggal:** ${new Date(meeting.started_at).toLocaleString('id-ID')}\n- **Durasi:** ${Math.round(meeting.duration_seconds / 60)} menit\n- **Status:** ${meeting.status}\n\n## Ringkasan Eksekutif\n${meeting.summary || 'Tidak ada ringkasan'}\n\n## Keputusan Kunci\n${decisions.map((d) => `- ${d.content}`).join('\n')}\n\n## Action Items\n${actionItems.map((a) => `- [${a.is_completed ? 'x' : ' '}] ${a.task} (**${a.assignee}**)`).join('\n')}\n\n## Transkrip Lengkap\n\`\`\`\n${meeting.transcript || ''}\n\`\`\`\n`;

    const blob = new Blob([mdContent], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `notulen-${meeting.title.toLowerCase().replace(/[^a-z0-9]/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-40 w-full rounded-lg" />
        <Skeleton className="h-40 w-full rounded-lg" />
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
    <div id="meeting-detail-export" className="space-y-6 max-w-4xl mx-auto animate-in fade-in duration-200">
      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/')}
          leftIcon={<ArrowLeft className="w-4 h-4" />}
        >
          Kembali ke Dashboard
        </Button>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleCopySummary}
            leftIcon={isCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
          >
            {isCopied ? 'Tersalin!' : 'Salin Notulen'}
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportMarkdown}
            leftIcon={<Download className="w-4 h-4" />}
          >
            Unduh Markdown
          </Button>
        </div>
      </div>

      {/* Hero Title & Badges */}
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
        </div>

        <h1 className="text-2xl md:text-3xl font-bold text-primary tracking-tight">
          {meeting.title}
        </h1>

        <div className="pt-2 border-t border-border/60">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-accent mb-2 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Executive Summary</span>
          </h2>
          <p className="text-sm text-primary/90 leading-relaxed">
            {meeting.summary || 'Ringkasan belum tersedia.'}
          </p>
        </div>
      </Card>

      {/* Decisions & Action Items Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Decisions Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Share2 className="w-4 h-4 text-accent" aria-hidden="true" />
              <span>Keputusan Kunci</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {decisions.length === 0 ? (
              <p className="text-xs text-secondary">Tidak ada keputusan formal yang dicatat.</p>
            ) : (
              decisions.map((decision, index) => (
                <div key={decision.id} className="flex gap-3 text-xs leading-relaxed">
                  <span className="w-5 h-5 rounded-full bg-accent-light text-accent flex items-center justify-center shrink-0 font-bold">
                    {index + 1}
                  </span>
                  <span className="text-primary/90">{decision.content}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Action Items Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              <span>Tugas & Tindak Lanjut</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {actionItems.length === 0 ? (
              <p className="text-xs text-secondary">Tidak ada action item untuk sesi ini.</p>
            ) : (
              actionItems.map((item) => (
                <label
                  key={item.id}
                  className="flex items-start gap-3 p-2.5 rounded-md hover:bg-card-hover cursor-pointer transition-colors border border-transparent hover:border-border/60"
                >
                  <input
                    type="checkbox"
                    checked={item.is_completed}
                    onChange={() => toggleActionItem(item.id, item.is_completed)}
                    className="mt-0.5 rounded border-border text-accent focus:ring-accent min-h-[18px] min-w-[18px]"
                  />
                  <div className="space-y-1 flex-1">
                    <span
                      className={`text-xs block ${
                        item.is_completed ? 'line-through text-tertiary' : 'text-primary'
                      }`}
                    >
                      {item.task}
                    </span>
                    <span className="inline-block px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-[10px] font-medium">
                      PIC: {item.assignee}
                    </span>
                  </div>
                </label>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Full Transcript Accordion */}
      <Card>
        <button
          type="button"
          onClick={() => setTranscriptExpanded(!transcriptExpanded)}
          className="w-full p-5 flex items-center justify-between text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg"
          aria-expanded={transcriptExpanded}
        >
          <span className="text-sm font-semibold text-primary">Transkrip Percakapan Lengkap</span>
          {transcriptExpanded ? (
            <ChevronUp className="w-4 h-4 text-secondary" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-secondary" aria-hidden="true" />
          )}
        </button>

        {transcriptExpanded && (
          <div className="p-5 pt-0 border-t border-border/60 animate-in fade-in duration-150">
            <pre className="font-mono text-xs text-secondary bg-card-hover p-4 rounded-md overflow-x-auto whitespace-pre-wrap leading-relaxed mt-3">
              {meeting.transcript || 'Transkrip tidak tersedia.'}
            </pre>
          </div>
        )}
      </Card>
    </div>
  );
}

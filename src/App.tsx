import { Bot, Mic, CheckCircle2, Clock, Sparkles } from 'lucide-react';

export default function App() {
  return (
    <div className="min-h-screen bg-base p-6 md:p-10">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Navigation / Header */}
        <header className="flex items-center justify-between bg-card rounded-lg p-5 border border-border shadow-warm-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-accent-light flex items-center justify-center text-accent">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-primary">Mochi Web Dashboard</h1>
              <p className="text-xs text-secondary">Ambient Meeting & Standup Assistant</p>
            </div>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-50 text-status-listening border border-blue-200 text-xs font-medium">
            <Mic className="w-4 h-4 animate-pulse" />
            <span>Robot: Listening</span>
          </div>
        </header>

        {/* Hero Section */}
        <section className="bg-card rounded-lg p-8 border border-border shadow-warm-sm space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-light text-accent text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Fase 0 Berhasil Diimplementasikan</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-bold text-primary">
            Fondasi Antarmuka Mochi Siap Digunakan
          </h2>
          <p className="text-secondary max-w-2xl leading-relaxed text-sm">
            Setup scaffolding React 19 + TypeScript + Vite + Tailwind CSS dengan filosofi desain <em>Warm Minimalism</em> telah terkonfigurasi. Siap melangkah ke integrasi database Supabase dan modul dashboard real-time.
          </p>
        </section>

        {/* Metrics Grid Preview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-card rounded-lg p-6 border border-border shadow-warm-sm space-y-2">
            <div className="flex items-center justify-between text-secondary">
              <span className="text-xs font-medium">Total Meetings</span>
              <Clock className="w-4 h-4 text-accent" />
            </div>
            <div className="text-3xl font-bold text-primary">0</div>
            <p className="text-xs text-tertiary">Siap merekam pertemuan pertama</p>
          </div>

          <div className="bg-card rounded-lg p-6 border border-border shadow-warm-sm space-y-2">
            <div className="flex items-center justify-between text-secondary">
              <span className="text-xs font-medium">Pending Tasks</span>
              <CheckCircle2 className="w-4 h-4 text-accent" />
            </div>
            <div className="text-3xl font-bold text-primary">0</div>
            <p className="text-xs text-tertiary">Action items otomatis dari AI</p>
          </div>

          <div className="bg-card rounded-lg p-6 border border-border shadow-warm-sm space-y-2">
            <div className="flex items-center justify-between text-secondary">
              <span className="text-xs font-medium">Avg Standup Duration</span>
              <Clock className="w-4 h-4 text-accent" />
            </div>
            <div className="text-3xl font-bold text-primary">--</div>
            <p className="text-xs text-tertiary">Sinkron dengan timer GC9A01</p>
          </div>
        </div>
      </div>
    </div>
  );
}

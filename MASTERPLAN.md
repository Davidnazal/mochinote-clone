# Masterplan Implementasi: Mochi Web Dashboard
**Ambient Meeting & Standup Assistant**

Dokumen ini adalah rencana kerja bertahap (*phased roadmap*) untuk membangun **Mochi Web Dashboard** mulai dari tahap inisialisasi hingga siap didemonstrasikan dalam sidang PjBL. Setiap fase dirancang memiliki batasan yang jelas, deliverable terukur, serta korelasi langsung dengan [`PRD.md`](file:///home/aniiporangbaik/development/projects/IoT/PRD.md), [`SRS.md`](file:///home/aniiporangbaik/development/projects/IoT/SRS.md), [`DESIGN.md`](file:///home/aniiporangbaik/development/projects/IoT/DESIGN.md), dan [`ACCEPTANCE_CRITERIA.md`](file:///home/aniiporangbaik/development/projects/IoT/ACCEPTANCE_CRITERIA.md).

---

## Ringkasan Roadmap & Alur Eksekusi

```mermaid
flowchart TD
    F0["Fase 0: Environment & Scaffold"] --> F1["Fase 1: Database & Supabase Schema"]
    F1 --> F2["Fase 2: Warm Minimalism Design System"]
    F2 --> F3["Fase 3: Dashboard Overview & Device Monitoring"]
    F3 --> F4["Fase 4: Meeting Detail & Action Items"]
    F4 --> F5["Fase 5: Live Meeting & Realtime Sync"]
    F5 --> F6["Fase 6: Edge Functions & AI Pipeline (Groq)"]
    F6 --> F7["Fase 7: Verification (AC Testing) & Deployment"]
```

---

## Rincian Fase Implementasi

### Fase 0: Setup Repositori & Scaffolding Proyek
> **Fokus:** Menyiapkan fondasi kode, dependensi, dan environment kerja.

* **Task 0.1:** Inisialisasi Git repository lokal, konfigurasi `.gitignore`, dan initial commit.
* **Task 0.2:** Inisialisasi project React + TypeScript menggunakan Vite:
  ```bash
  npm create vite@latest . -- --template react-ts
  ```
* **Task 0.3:** Instalasi dependensi utama:
  * Styling & UI: `tailwindcss`, `postcss`, `autoprefixer`, `lucide-react`, `clsx`, `tailwind-merge`
  * Routing & State: `react-router-dom`
  * Supabase Client: `@supabase/supabase-js`
  * Export Tools: `html2pdf.js`
* **Task 0.4:** Konfigurasi template Tailwind CSS dengan token warna desain *Warm Minimalism* (`#F5F3EF`, coral `#E05A47`, dsb.) sesuai [`DESIGN.md`](file:///home/aniiporangbaik/development/projects/IoT/DESIGN.md).
* **Task 0.5:** Setup file konfigurasi environment (`.env.example` dan `.env.local`).

**Deliverables:**
- Proyek Vite berjalan di `localhost:5173` dengan Tailwind terkonfigurasi.
- Repositori git bersih dan terstruktur.

---

### Fase 1: Database Modeling & Supabase Setup
> **Fokus:** Menyiapkan layer data PostgreSQL dan konfigurasi Realtime di Supabase.

* **Task 1.1:** Migrasi skema database PostgreSQL (via Supabase MCP / Migration):
  * Tabel `device_status` (id, is_online, state, wifi_rssi, active_meeting_id, updated_at).
  * Tabel `meetings` (id, title, started_at, ended_at, duration_seconds, status, summary, sentiment, urgency, transcript, created_at).
  * Tabel `decisions` (id, meeting_id, content, created_at).
  * Tabel `action_items` (id, meeting_id, task, assignee, is_completed, created_at).
* **Task 1.2:** Konfigurasi Supabase Realtime publication untuk tabel `device_status`, `meetings`, dan `action_items`.
* **Task 1.3:** Setup Row Level Security (RLS) policies dan public read/update access sesuai kebutuhan demo.
* **Task 1.4:** Buat script seed dummy data (`seed.sql`) berisi sampel riwayat rapat, notulen Llama 3, dan action items untuk pengujian UI.
* **Task 1.5:** Generate TypeScript types otomatis dari database (`types/database.ts`).

**Deliverables:**
- Database Supabase aktif dengan skema lengkap dan seed data.
- Client Supabase terintegrasi di `src/lib/supabase.ts`.

---

### Fase 2: Design System & Shared Components (Warm Minimalism)
> **Fokus:** Membangun komponen UI dasar yang konsisten sebelum masuk ke halaman spesifik.

* **Task 2.1:** Setup layout utama aplikasi:
  * Top Navigation Bar / Header (Logo Mochi, Device Status Badge, Navigation Links).
  * Container responsif dengan background krem `#F5F3EF`.
* **Task 2.2:** Pembuatan komponen UI atomik & molekuler:
  * `Card` & `CardContent` (rounded 16px, background putih, shadow halus).
  * `Button` (varian primary coral, secondary, outline, ghost).
  * `Badge` (varian state perangkat: Listening, Muted, Processing, Idle; serta status rapat).
  * `Modal` / `Dialog` untuk konfirmasi aksi (End Meeting, Delete, dsb.).
  * `SkeletonLoader` untuk feedback saat fetching data.

**Deliverables:**
- Pustaka komponen reusable yang mematuhi standar rasio kontras WCAG AA dan token visual [`DESIGN.md`](file:///home/aniiporangbaik/development/projects/IoT/DESIGN.md).

---

### Fase 3: Dashboard Overview (`/`) & Device Status Tracking
> **Fokus:** Membangun halaman beranda utama (User Story US-1 & US-5).

* **Task 3.1:** **Hero & Metric Cards**:
  * Total Meetings, Pending Tasks, Average Standup Duration, dan Quick Greeting.
* **Task 3.2:** **Device Status Widget (Realtime)**:
  * Subscription ke perubahan tabel `device_status`.
  * Indikator visual real-time (🔵 Listening, 🔴 Muted, 🟡 Processing, 🟢 Idle).
  * Fallback status "Disconnected" jika heartbeat > 30 detik (memenuhi **AC-001** & **AC-002**).
* **Task 3.3:** **Meeting History List**:
  * Menampilkan daftar rapat dengan durasi, badge sentimen, dan jumlah action item.
  * Fitur pencarian (*search by title/keyword*) dan filter berdasarkan sentimen/status.
  * Empty state yang informatif dan ramah jika belum ada rapat.

**Deliverables:**
- Halaman beranda responsif (Desktop, Tablet, Mobile) terhubung langsung dengan data Supabase.

---

### Fase 4: Meeting Detail (`/meeting/:id`) & Action Items Management
> **Fokus:** Konsumsi hasil analisis AI pasca-rapat (User Story US-3 & US-4).

* **Task 4.1:** **Executive Summary & Metadata Card**:
  * Tampilan ringkasan AI 2–3 paragraf, badge sentimen ("Produktif", "Diskusi Panjang"), dan urgensi.
* **Task 4.2:** **Key Decisions Card**:
  * Daftar poin keputusan hasil ekstraksi rapat.
* **Task 4.3:** **Action Items Checklist (Interactive)**:
  * Checkbox toggle `is_completed` dengan pola **Optimistic Update** (UI responsif instan tanpa lag jaringan).
  * Badge assignee untuk tiap penanggung jawab tugas.
* **Task 4.4:** **Full Transcript Accordion**:
  * Transkrip percakapan lengkap yang dapat dibuka/tutup dengan timestamp.
* **Task 4.5:** **Export & Share Actions**:
  * Tombol 1-klik "Copy to Clipboard" (format ringkas untuk WhatsApp / Telegram).
  * Tombol "Export Markdown" (.md download).
  * Tombol "Export PDF" menggunakan `html2pdf.js`.

**Deliverables:**
- Halaman detail rapat lengkap dengan interaksi realtime dan ekspor laporan (memenuhi **AC-008** s.d. **AC-018**).

---

### Fase 5: Live Meeting Monitor (`/meeting/live`)
> **Fokus:** Pengalaman pemantauan rapat saat sedang berlangsung (User Story US-2).

* **Task 5.1:** Sinkronisasi countdown timer standup (menyamai tampilan layar bulat GC9A01 di robot Mochi).
* **Task 5.2:** Visualizer aktivitas audio sederhana (indikator gelombang/bar responsif).
* **Task 5.3:** Streaming transkrip real-time (fragmen teks yang masuk secara bertahap saat audio diproses).
* **Task 5.4:** Tombol kontrol "End Meeting" yang mengirim sinyal update status rapat ke backend.

**Deliverables:**
- Halaman live meeting yang dinamis dan reaktif (memenuhi **AC-004** s.d. **AC-007**).

---

### Fase 6: Edge Functions & AI Processing Pipeline (Groq)
> **Fokus:** Menghubungkan alur backend pemrosesan suara ke transkrip dan ringkasan cerdas.

* **Task 6.1:** Edge Function `update-device-status`: endpoint bagi ESP32-S3 untuk mengirim heartbeat status dan WiFi RSSI.
* **Task 6.2:** Edge Function `process-meeting-audio`:
  * Menerima payload audio atau fragmen suara.
  * Memanggil **Groq Whisper large-v3** untuk speech-to-text.
  * Memanggil **Groq LLaMA 3 (8B/70B)** untuk ekstraksi: Executive Summary, Key Decisions, Action Items (JSON structured output).
  * Menyimpan hasil ke tabel `meetings`, `decisions`, dan `action_items`.
* **Task 6.3:** Penanganan error, fallback, dan timeout.

**Deliverables:**
- Pipeline end-to-end otomatis: input audio → Supabase Edge Function → Groq AI → update database → muncul di dashboard secara real-time.

---

### Fase 7: Pengujian Kriteria Penerimaan (AC), Polish & Deployment
> **Fokus:** Verifikasi total sebelum demonstrasi sidang PjBL.

* **Task 7.1:** Verifikasi Acceptance Criteria Prioritas P0 & P1 (mengacu ke [`ACCEPTANCE_CRITERIA.md`](file:///home/aniiporangbaik/development/projects/IoT/ACCEPTANCE_CRITERIA.md)).
* **Task 7.2:** Audit responsivitas (Mobile < 640px, Tablet, Desktop) dan aksesibilitas keyboard (WCAG AA).
* **Task 7.3:** Build production (`npm run build`) dan konfigurasi deployment di Vercel atau Netlify.
* **Task 7.4:** Final rehearsal demo flow (Simulasi status robot → live meeting → hasil notulen muncul).

---

## Tabel Prioritas & Estimasi Milestone

| Fase | Target Utama | Dependensi | Prioritas |
|---|---|---|---|
| **Fase 0** | Git + Vite React + Tailwind Setup | - | **P0** (Blocker) |
| **Fase 1** | Supabase DB Schema & Seed Data | Fase 0 | **P0** (Blocker) |
| **Fase 2** | Design System & UI Components | Fase 0 | **P0** |
| **Fase 3** | Dashboard Overview (`/`) | Fase 1, 2 | **P0** |
| **Fase 4** | Meeting Detail (`/meeting/:id`) & Export | Fase 1, 2 | **P0** |
| **Fase 5** | Live Meeting (`/meeting/live`) | Fase 1, 3 | **P1** |
| **Fase 6** | Groq AI Edge Functions | Fase 1 | **P1** |
| **Fase 7** | Testing AC & Vercel Deploy | Fase 3, 4, 5, 6 | **P0** |

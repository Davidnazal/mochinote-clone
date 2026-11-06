# Software Requirements Specification (SRS)
# Mochi Web Dashboard

| Field | Value |
|---|---|
| **Project** | Ambient Meeting & Standup Assistant — "Mochi" |
| **Document Scope** | Web Dashboard (Frontend SPA + Supabase Backend) |
| **Related Document** | [PRD.md](file:///home/aniiporangbaik/development/projects/IoT/PRD.md) |
| **Version** | 1.0.0 |
| **Date** | 18 September 2026 |
| **Status** | Draft |

---

## 1. Introduction

### 1.1 Purpose
Dokumen ini mendefinisikan spesifikasi kebutuhan perangkat lunak (Software Requirements Specification) untuk **Mochi Web Dashboard** — aplikasi web Single Page Application (SPA) yang berfungsi sebagai antarmuka pengguna untuk menampilkan, mengelola, dan mengekspor hasil transkripsi dan analisis rapat yang diproses oleh pipeline AI (Groq Whisper + Llama 3). Dashboard ini merupakan bagian dari ekosistem robot asisten rapat Mochi (berbasis ESP32-S3).

Dokumen ini ditujukan sebagai acuan teknis bagi developer yang membangun sistem, mencakup spesifikasi fungsional, non-fungsional, antarmuka, model data, state machine, dan kriteria penerimaan.

### 1.2 Scope
Sistem yang didefinisikan dalam dokumen ini mencakup:
- **Frontend:** Aplikasi React SPA (Vite + Tailwind CSS) yang berjalan di browser pengguna.
- **Backend:** Supabase Platform (PostgreSQL database, Realtime subscriptions, Edge Functions).
- **External Integration:** Groq API untuk inferensi AI (dipanggil oleh Edge Functions, bukan frontend).

Sistem ini **tidak** mencakup:
- Firmware ESP32-S3 (didefinisikan di dokumen terpisah).
- Desain dan fabrikasi hardware robot Mochi.
- Infrastruktur jaringan (WiFi, router, dll).

### 1.3 Definitions & Abbreviations

| Term | Definition |
|---|---|
| **SPA** | Single Page Application — aplikasi web yang memuat satu halaman HTML dan merender konten secara dinamis via JavaScript. |
| **Supabase Realtime** | Fitur Supabase yang mem-broadcast perubahan data PostgreSQL ke client melalui WebSocket (Change Data Capture). |
| **Edge Function** | Serverless function yang berjalan pada Deno runtime di infrastruktur Supabase, dipanggil via HTTP. |
| **Groq** | Platform inferensi AI berbasis LPU (Language Processing Unit) yang menyediakan API untuk Whisper (STT) dan Llama 3 (LLM). |
| **STT** | Speech-to-Text — konversi audio ucapan menjadi teks tertulis. |
| **CDC** | Change Data Capture — mekanisme mendeteksi dan meneruskan perubahan data di database. |
| **Optimistic Update** | Pola UI di mana perubahan ditampilkan langsung sebelum server mengkonfirmasi, lalu di-rollback jika gagal. |
| **PjBL** | Project-based Learning — metode pembelajaran berbasis proyek. |

### 1.4 References
- [PRD — Mochi Web Dashboard v2.0.0](file:///home/aniiporangbaik/development/projects/IoT/PRD.md)
- [Supabase Documentation](https://supabase.com/docs)
- [Groq API Documentation](https://console.groq.com/docs)
- [Vite Documentation](https://vitejs.dev/guide/)
- [React Router v6 Documentation](https://reactrouter.com/en/main)

---

## 2. System Overview

### 2.1 System Context Diagram

```
┌────────────────┐         HTTP POST          ┌──────────────────────┐
│   ESP32-S3     │ ──────────────────────────▶ │  Supabase Edge       │
│   Mochi Robot  │   (audio + status update)   │  Functions (Deno)    │
│                │                             │                      │
│  - INMP441 Mic │                             │  - ingest-audio      │
│  - GC9A01 LCD  │                             │  - update-device     │
│  - NeoPixel    │                             │  - start-meeting     │
│  - MAX98357A   │                             │  - end-meeting       │
└────────────────┘                             └──────────┬───────────┘
                                                          │
                                                   SQL INSERT/UPDATE
                                                          │
                                                          ▼
┌────────────────┐      Supabase Realtime      ┌──────────────────────┐
│   Mochi Web    │ ◀──────────────────────────  │  Supabase PostgreSQL │
│   Dashboard    │        (WebSocket CDC)       │                      │
│                │                              │  - device_status     │
│  Vite + React  │  ────────────────────────▶   │  - meetings          │
│  SPA           │    supabase-js SDK calls     │  - action_items      │
│                │    (SELECT, UPDATE, INSERT)   │  - decisions         │
└────────────────┘                              └──────────────────────┘
        │
        │  Hosted on
        ▼
┌────────────────┐
│  Vercel /      │
│  Netlify       │
│  (Static CDN)  │
└────────────────┘
```

### 2.2 Technology Stack

| Component | Technology | Version |
|---|---|---|
| Build Tool | Vite | ^5.x |
| UI Framework | React | ^18.x |
| Language | TypeScript | ^5.x |
| Routing | React Router | ^6.x |
| Styling | Tailwind CSS | ^3.x |
| UI Components | shadcn/ui (Radix UI) | latest |
| Icons | Lucide React | latest |
| Database | Supabase (PostgreSQL 15) | managed |
| Realtime | Supabase Realtime | managed |
| Serverless Backend | Supabase Edge Functions (Deno) | managed |
| AI — Speech-to-Text | Groq Whisper large-v3 | API |
| AI — LLM | Groq Llama 3 (8B/70B) | API |
| PDF Export | html2pdf.js | ^0.10.x |
| Hosting | Vercel atau Netlify | Free Tier |

---

## 3. External Interface Requirements

### 3.1 User Interfaces

#### UI-01: Browser Compatibility
| Browser | Minimum Version |
|---|---|
| Google Chrome | 90+ |
| Mozilla Firefox | 90+ |
| Microsoft Edge | 90+ |
| Safari | 15+ |
| Mobile Chrome (Android) | 90+ |
| Mobile Safari (iOS) | 15+ |

#### UI-02: Responsive Breakpoints
| Breakpoint | Range | Layout Behavior |
|---|---|---|
| Mobile | < 640px | Single column. Metric cards stack vertikal. Navigasi menjadi bottom tab bar. |
| Tablet | 640px – 1024px | 2 kolom metric cards. Sidebar collapse ke hamburger menu. |
| Desktop | > 1024px | Full multi-column layout. Sidebar visible. |

#### UI-03: Accessibility
- Rasio kontras teks terhadap background minimal **4.5:1** (WCAG 2.1 Level AA).
- Semua elemen interaktif (tombol, checkbox, link) dapat dijangkau via navigasi **keyboard** (Tab, Enter, Space).
- Elemen interaktif memiliki atribut **`aria-label`** atau **`aria-describedby`** yang deskriptif.
- Status perubahan (toast notification, badge update) diumumkan ke screen reader via **`aria-live="polite"`**.

### 3.2 Hardware Interfaces

Dashboard tidak berkomunikasi langsung dengan hardware ESP32-S3. Semua interaksi dimediasi oleh Supabase (database dan Edge Functions). Tidak ada driver atau protocol hardware yang perlu diimplementasikan di sisi frontend.

### 3.3 Software Interfaces

#### SI-01: Supabase JavaScript SDK (`@supabase/supabase-js`)
- **Fungsi:** Membaca data dari PostgreSQL, menulis perubahan (action items), dan subscribe ke Realtime channel.
- **Konfigurasi:** Memerlukan `SUPABASE_URL` dan `SUPABASE_ANON_KEY` sebagai environment variable.
- **Protocol:** HTTPS untuk REST API, WSS untuk Realtime.

#### SI-02: Supabase Edge Functions
- **Fungsi:** Menerima request HTTP dari ESP32-S3 dan dashboard, menjalankan logika bisnis (panggil Groq API, tulis ke DB).
- **Runtime:** Deno.
- **Autentikasi:** Menggunakan Supabase Service Role Key (server-side only, tidak di-expose ke frontend).

#### SI-03: Groq API (External)
- **Fungsi:** Inferensi AI — Speech-to-Text (Whisper) dan LLM (Llama 3).
- **Dipanggil oleh:** Supabase Edge Functions (bukan frontend).
- **Autentikasi:** API Key via header `Authorization: Bearer <GROQ_API_KEY>`.
- **Rate Limit (Free Tier):** ~30 requests/menit untuk Whisper, ~30 requests/menit untuk Llama 3.

### 3.4 Communication Interfaces

| Channel | Protocol | Direction | Payload |
|---|---|---|---|
| Dashboard ↔ Supabase REST | HTTPS (port 443) | Bidirectional | JSON (SELECT, INSERT, UPDATE queries via PostgREST) |
| Dashboard ← Supabase Realtime | WSS (port 443) | Server → Client | JSON (CDC events: INSERT, UPDATE, DELETE on subscribed tables) |
| ESP32 → Edge Function | HTTPS (port 443) | Client → Server | JSON (`{ meeting_id, audio_base64 }` or `{ state, wifi_rssi }`) |
| Edge Function → Groq API | HTTPS (port 443) | Client → Server | Multipart/form-data (audio) or JSON (chat completion) |

---

## 4. Functional Requirements

### 4.1 Module: Device Status Monitoring

#### FR-4.1.1: Display Device State
- **Description:** Sistem harus menampilkan status terkini perangkat Mochi dalam bentuk badge visual.
- **Input:** Supabase Realtime subscription pada tabel `device_status`.
- **Processing:** Map field `state` ke representasi visual.
- **Output:**

| `device_status.state` | Badge Color | Icon | Label |
|---|---|---|---|
| `'idle'` | `#10B981` (green) | `Circle` | Idle |
| `'listening'` | `#3B82F6` (blue) | `Mic` | Listening |
| `'muted'` | `#EF4444` (red) | `MicOff` | Muted |
| `'processing'` | `#F59E0B` (yellow) | `Loader` (animated) | Processing |

- **Constraint:** Badge harus berubah dalam **< 2 detik** setelah row `device_status` di-UPDATE di database.

#### FR-4.1.2: Detect Device Offline
- **Description:** Jika field `updated_at` pada `device_status` lebih tua dari **30 detik** dibandingkan waktu client saat ini, sistem harus menampilkan status "Disconnected".
- **Processing:** Client menjalankan interval check setiap 10 detik: `if (now - device_status.updated_at > 30s) → show Disconnected`.
- **Output:** Badge berubah ke warna abu-abu (`#6B7280`) dengan label "Disconnected" dan ikon `WifiOff`.

---

### 4.2 Module: Meeting History & Overview

#### FR-4.2.1: Display Metric Cards
- **Description:** Halaman `/` menampilkan 3 kartu metrik agregat.
- **Metrics:**

| Card | Query Logic | Format |
|---|---|---|
| Total Meetings | `SELECT COUNT(*) FROM meetings WHERE status = 'completed'` | Integer |
| Pending Tasks | `SELECT COUNT(*) FROM action_items WHERE is_completed = FALSE` | Integer |
| Avg Duration | `SELECT AVG(duration_seconds) FROM meetings WHERE status = 'completed'` | `MM min` |

- **Update:** Data dimuat saat halaman pertama kali diakses. Diperbarui saat user navigasi kembali ke `/`.

#### FR-4.2.2: Display Meeting List
- **Description:** Menampilkan daftar semua meeting, diurutkan dari yang terbaru (`started_at DESC`).
- **Query:**
```sql
SELECT
    m.*,
    (SELECT COUNT(*) FROM action_items WHERE meeting_id = m.id) AS task_count,
    (SELECT COUNT(*) FROM action_items WHERE meeting_id = m.id AND is_completed = TRUE) AS completed_task_count,
    (SELECT COUNT(*) FROM decisions WHERE meeting_id = m.id) AS decision_count
FROM meetings m
ORDER BY m.started_at DESC;
```
- **Display per item:** Title, tanggal (`started_at` formatted), durasi (`duration_seconds` → `MM min`), task count (`completed/total`), decision count, sentiment badge.
- **Interaction:** Klik item → navigasi ke `/meeting/:id`.

#### FR-4.2.3: Search Meetings
- **Description:** Input pencarian yang memfilter daftar meeting berdasarkan teks.
- **Mechanism:** Client-side filter pada array meeting yang sudah dimuat.
- **Fields yang dicari:** `title`, `summary` (case-insensitive substring match).
- **Behavior:** Filter diterapkan setelah debounce **300ms** dari keystroke terakhir. Jika input kosong, tampilkan semua.

---

### 4.3 Module: Live Session Monitor

#### FR-4.3.1: Standup Countdown Timer
- **Description:** Menampilkan timer countdown untuk durasi standup yang telah ditentukan.
- **Input:** `meetings.started_at` dari meeting yang sedang berlangsung (`status = 'recording'`).
- **Configuration:** Durasi default standup = **900 detik (15 menit)**. Tersimpan sebagai konstanta frontend `DEFAULT_STANDUP_DURATION_SEC`.
- **Processing:**
  - `remaining = (started_at + DEFAULT_STANDUP_DURATION_SEC) - now()`
  - Jika `remaining > 0`: tampilkan format `MM:SS`, warna normal.
  - Jika `remaining <= 120 dan > 0`: teks berubah warna kuning (`#F59E0B`), timer berkedip halus.
  - Jika `remaining <= 0`: teks berubah merah (`#EF4444`), tampilkan label "OVERTIME +MM:SS".
- **Update:** Diperbarui setiap **1 detik** via `setInterval`.

#### FR-4.3.2: Audio Activity Indicator
- **Description:** Visualisasi sederhana yang menunjukkan bahwa ada audio masuk.
- **Mechanism:** Animasi CSS bar yang bergerak acak (bukan data audio asli, karena audio stream tidak melewati browser). Animasi aktif saat `device_status.state === 'listening'`, berhenti saat state lain.
- **Implementation:** 8–12 bar vertikal (`div`) dengan `height` yang diatur via CSS `@keyframes` random delay.

#### FR-4.3.3: Streaming Transcript Display
- **Description:** Menampilkan teks transkrip yang bertambah saat backend memproses potongan audio secara bertahap.
- **Input:** Supabase Realtime subscription pada `meetings.transcript` untuk meeting yang sedang `'recording'`.
- **Display:** Setiap baris transkrip ditampilkan dengan timestamp relatif `[MM:SS]` di depan.
- **Behavior:** Container auto-scroll ke bawah saat ada teks baru. Scroll manual oleh user menghentikan auto-scroll hingga user scroll kembali ke bawah.

#### FR-4.3.4: End Meeting Action
- **Description:** Tombol untuk mengakhiri sesi recording dari dashboard.
- **Interaction:**
  1. User klik tombol "End Meeting".
  2. Tampilkan dialog konfirmasi: *"Akhiri rapat ini? Audio akan diproses oleh AI."*
  3. Jika user konfirmasi: panggil Edge Function `end-meeting` dengan `meeting_id`.
  4. Edge Function mengubah `meetings.status` → `'processing'` dan `device_status.state` → `'processing'`.
  5. Tombol berubah menjadi disabled dengan label "Processing..." dan spinner.
  6. Setelah Realtime menerima update `meetings.status = 'completed'`, navigasi otomatis ke `/meeting/:id`.

---

### 4.4 Module: Meeting Detail & AI Results

#### FR-4.4.1: Display Executive Summary
- **Description:** Menampilkan field `meetings.summary` dalam card.
- **Behavior:** Jika `summary` masih `NULL` (AI belum selesai memproses), tampilkan skeleton placeholder dengan teks "AI sedang memproses ringkasan..." dan animasi pulse.
- **Realtime:** Subscribe ke perubahan pada `meetings` row ini. Saat `summary` berubah dari `NULL` ke teks, skeleton diganti dengan konten ringkasan secara smooth (fade transition 300ms).

#### FR-4.4.2: Display Key Decisions
- **Description:** Menampilkan daftar keputusan rapat dari tabel `decisions`.
- **Query:** `SELECT * FROM decisions WHERE meeting_id = :id ORDER BY created_at ASC`
- **Display:** Setiap decision ditampilkan sebagai item list dengan ikon `✅` di depan.
- **Empty state:** Jika tidak ada decisions, tampilkan pesan: *"Tidak ada keputusan yang terdeteksi."*

#### FR-4.4.3: Display & Manage Action Items
- **Description:** Menampilkan daftar tugas tindak lanjut dengan kemampuan CRUD interaktif.
- **Query:** `SELECT * FROM action_items WHERE meeting_id = :id ORDER BY created_at ASC`

**Sub-requirements:**

| ID | Capability | Detail |
|---|---|---|
| FR-4.4.3a | **Read** | Tampilkan setiap item: checkbox, task text, assignee chip. Item yang `is_completed = true` ditampilkan dengan teks `line-through` dan opacity 50%. |
| FR-4.4.3b | **Toggle Complete** | Klik checkbox → optimistic update UI → `UPDATE action_items SET is_completed = !is_completed WHERE id = :id`. Jika request gagal: rollback UI + tampilkan toast error. |
| FR-4.4.3c | **Add New Item** | Tombol "+ Add task" menampilkan inline form dengan 2 field: Task (text, required, min 3 chars) dan Assignee (text, default "Unassigned"). Submit → `INSERT INTO action_items`. Form di-reset setelah sukses. |
| FR-4.4.3d | **Inline Edit** | Klik teks task atau assignee → berubah menjadi `<input>` terisi nilai saat ini. Blur atau Enter → `UPDATE action_items SET task = :task, assignee = :assignee WHERE id = :id`. Escape → cancel edit. |
| FR-4.4.3e | **Realtime Sync** | Subscribe Realtime pada tabel `action_items` untuk `meeting_id` ini. Perubahan dari sumber lain (user lain, Edge Function lanjutan) langsung ter-reflect di UI. |

#### FR-4.4.4: Display Full Transcript
- **Description:** Menampilkan `meetings.transcript` dalam accordion yang bisa di-expand/collapse.
- **Default state:** Collapsed (hanya judul "Full Transcript" yang terlihat).
- **Expanded:** Teks transkrip ditampilkan dalam `<pre>` atau styled paragraph dengan font monospace opsional.

#### FR-4.4.5: Display Sentiment & Urgency Badges
- **Description:** Menampilkan badge dari field `meetings.sentiment` dan `meetings.urgency`.
- **Sentiment Badge Mapping:**

| sentiment | Color | Variant |
|---|---|---|
| `'Neutral'` | Gray | `outline` |
| `'Produktif'` | Green | `default` |
| `'Diskusi Panjang'` | Yellow | `default` |
| `'Urgent Follow-up'` | Red | `destructive` |
| Custom string | Blue | `secondary` |

- **Urgency Badge Mapping:**

| urgency | Color |
|---|---|
| `'Low'` | Gray |
| `'Normal'` | — (tidak ditampilkan) |
| `'Urgent'` | Red, dengan ikon `AlertTriangle` |

---

### 4.5 Module: Export & Sharing

#### FR-4.5.1: Copy to Clipboard
- **Description:** Menyalin ringkasan rapat ke clipboard dalam format plain text.
- **Format output:**
```
📋 MOCHI — Ringkasan Rapat
================================
{title}
{date} · {duration} menit

📝 Ringkasan
{summary}

✅ Keputusan
- {decision_1}
- {decision_2}

📌 Action Items
- [ ] {task_1} — {assignee_1}
- [x] {task_2} — {assignee_2}
```
- **API:** `navigator.clipboard.writeText(formattedText)`
- **Feedback:** Toast notification *"Tersalin ke clipboard!"* selama 3 detik.
- **Fallback:** Jika `navigator.clipboard` tidak tersedia (HTTP non-secure context), gunakan hidden `<textarea>` + `document.execCommand('copy')`.

#### FR-4.5.2: Export Markdown
- **Description:** Mengunduh file `.md` dengan format Markdown standar.
- **Filename:** `mochi-{title-slugified}-{YYYY-MM-DD}.md`
- **Content:** Format Markdown dengan heading `#`, `##`, bullet list `- [ ]`, dan metadata di bagian atas.
- **Mechanism:** Generate string → buat `Blob` (`type: 'text/markdown'`) → `URL.createObjectURL` → trigger click pada hidden `<a>` element → `URL.revokeObjectURL`.
- **Feedback:** Toast notification *"File Markdown berhasil diunduh"*.

#### FR-4.5.3: Export PDF
- **Description:** Menghasilkan file PDF dari halaman meeting detail.
- **Mechanism:** CSS `@media print` stylesheet yang:
  - Menyembunyikan: navigasi, sidebar, footer, export toolbar, accordion toggle.
  - Menampilkan: semua konten termasuk transcript (force expand).
  - Mengatur: margin cetak 20mm, font-size 12pt, warna hitam-putih.
- **Trigger:** `window.print()` dipanggil saat user klik tombol PDF.
- **Fallback (opsional):** Jika hasil `window.print()` kurang memuaskan secara layout, gunakan `html2pdf.js` untuk konversi DOM → Canvas → PDF dengan kontrol lebih presisi.

---

### 4.6 Module: Demo Mode

#### FR-4.6.1: Activate Demo Mode
- **Description:** Toggle mode demonstrasi yang menggunakan data statis.
- **Activation:** URL parameter `?demo=true` atau keyboard shortcut `Ctrl+Shift+D`.
- **Behavior saat aktif:**
  - Semua query ke Supabase di-bypass; data dimuat dari file JSON statis (`/src/data/demo-meetings.json`, `/src/data/demo-actions.json`, dll).
  - Badge "DEMO" berwarna kuning muncul fixed di pojok kiri bawah layar.
  - Halaman `/meeting/live` menjalankan simulasi:
    - Timer countdown berjalan dari durasi penuh.
    - Teks transkrip muncul satu per satu setiap 2–4 detik (menggunakan `setTimeout` bertahap).
    - Audio activity indicator aktif (animasi CSS).
  - Device status menampilkan "Listening" secara statis.
- **Deactivation:** Hapus parameter `?demo` dari URL atau tekan `Ctrl+Shift+D` lagi.

#### FR-4.6.2: Demo Seed Data
- **Description:** File JSON statis yang berisi minimal 3 meeting lengkap.
- **Setiap demo meeting harus memiliki:**
  - Title, started_at, ended_at, duration_seconds, sentiment, urgency.
  - Summary (2–3 paragraf Bahasa Indonesia).
  - 2–4 decisions.
  - 3–5 action items (campuran completed dan pending).
  - Transcript (minimal 20 baris dialog simulasi).

---

## 5. Non-Functional Requirements

### 5.1 Performance

| Metric | Target | Method |
|---|---|---|
| **First Contentful Paint (FCP)** | < 1.2 detik | Vite code splitting, lazy loading routes, optimized assets. |
| **Largest Contentful Paint (LCP)** | < 2.0 detik | Preload font Inter, minimal render-blocking resources. |
| **Cumulative Layout Shift (CLS)** | < 0.05 | Skeleton placeholders untuk async data, fixed-dimension cards. |
| **Time to Interactive (TTI)** | < 2.5 detik | Tree-shaking unused components, minimal bundle size. |
| **Realtime Latency** | < 2 detik | Supabase Realtime CDC (measured: database UPDATE → UI update). |
| **Client-side Filter (Search)** | < 100ms | In-memory array filter, di-debounce 300ms dari input. |

### 5.2 Reliability
- Dashboard harus tetap berfungsi (navigasi, lihat data cached) jika koneksi WebSocket Realtime terputus sementara.
- Supabase SDK secara otomatis reconnect WebSocket. Selama disconnected, UI menampilkan banner kecil: *"Koneksi terputus. Mencoba menyambung ulang..."*
- Semua mutasi (update action item, add task) yang gagal harus di-rollback di UI dengan pesan error yang informatif (toast notification merah).

### 5.3 Scalability
- Dashboard dirancang untuk skala **1 perangkat Mochi** dan **< 100 meeting records**.
- Tidak ada pagination yang diperlukan untuk jumlah ini (semua meeting dimuat sekaligus).
- Jika di masa depan jumlah meeting > 100, pagination bisa ditambahkan di tabel meeting list.

### 5.4 Security
- Tidak ada autentikasi pengguna (sesuai PRD scope).
- Supabase **Row Level Security (RLS)** dikonfigurasi untuk mengizinkan:
  - `SELECT` tanpa batasan pada semua tabel (public read).
  - `UPDATE` pada `action_items` (`is_completed`, `task`, `assignee` saja) tanpa batasan.
  - `INSERT` pada `action_items` tanpa batasan.
  - `INSERT`, `UPDATE` pada tabel lain **hanya melalui Edge Functions** menggunakan Service Role Key.
- **Groq API Key** dan **Supabase Service Role Key** disimpan sebagai **Supabase Secrets** (environment variables Edge Function), tidak pernah di-expose ke frontend.
- Frontend hanya menggunakan **Supabase Anon Key** (public, safe to expose).

### 5.5 Maintainability
- Kode TypeScript dengan **strict mode enabled** (`"strict": true` di `tsconfig.json`).
- Komponen React mengikuti pola **satu komponen per file**, dinamai dengan PascalCase.
- Direktori mengikuti struktur feature-based:
```
src/
├── components/         # Shared/reusable UI components
│   ├── ui/             # shadcn/ui components
│   ├── DeviceStatus.tsx
│   ├── MetricCard.tsx
│   ├── MeetingCard.tsx
│   ├── ActionItemRow.tsx
│   └── Toast.tsx
├── pages/              # Route-level page components
│   ├── Overview.tsx
│   ├── LiveSession.tsx
│   └── MeetingDetail.tsx
├── hooks/              # Custom React hooks
│   ├── useSupabase.ts
│   ├── useDeviceStatus.ts
│   ├── useMeetings.ts
│   └── useRealtimeSubscription.ts
├── lib/                # Utilities & config
│   ├── supabase.ts     # Supabase client initialization
│   ├── export.ts       # Export helpers (clipboard, markdown, pdf)
│   ├── format.ts       # Date, duration, text formatting
│   └── constants.ts    # App-wide constants
├── data/               # Demo mode static data
│   ├── demo-meetings.json
│   ├── demo-actions.json
│   └── demo-decisions.json
├── types/              # TypeScript type definitions
│   └── database.ts     # Types matching DB schema
├── App.tsx             # Root component with router
├── main.tsx            # Entry point
└── index.css           # Global styles + Tailwind directives
```

### 5.6 Deployment
- **Hosting:** Vercel atau Netlify (free tier).
- **CI/CD:** Auto-deploy from `main` branch pada GitHub repository.
- **Environment Variables (frontend):**
  - `VITE_SUPABASE_URL` — Supabase project URL.
  - `VITE_SUPABASE_ANON_KEY` — Supabase anonymous (public) API key.
- **Build Command:** `npm run build` (output: `dist/`).
- **Preview Command:** `npm run dev` (local development server, port 5173).

---

## 6. Data Model

### 6.1 Entity Relationship Diagram

```
┌──────────────────┐
│  device_status   │
│──────────────────│
│  id (PK)         │
│  is_online       │
│  state           │
│  wifi_rssi       │
│  active_meeting  │─ ─ ─ ─ ┐  (optional FK, not enforced)
│  updated_at      │         │
└──────────────────┘         │
                             │
┌──────────────────┐         │
│    meetings      │◀ ─ ─ ─ ─┘
│──────────────────│
│  id (PK)  (UUID) │
│  title           │
│  started_at      │
│  ended_at        │
│  duration_seconds│
│  status          │
│  summary         │
│  sentiment       │
│  urgency         │
│  transcript      │
│  created_at      │
└──────┬───────────┘
       │
       │ 1 : N
       │
       ├─────────────────────┐
       │                     │
       ▼                     ▼
┌──────────────────┐  ┌──────────────────┐
│  action_items    │  │   decisions      │
│──────────────────│  │──────────────────│
│  id (PK)  (UUID) │  │  id (PK)  (UUID) │
│  meeting_id (FK) │  │  meeting_id (FK) │
│  task            │  │  content         │
│  assignee        │  │  created_at      │
│  is_completed    │  └──────────────────┘
│  created_at      │
└──────────────────┘
```

### 6.2 TypeScript Type Definitions

```typescript
// types/database.ts

export type DeviceState = 'idle' | 'listening' | 'muted' | 'processing';
export type MeetingStatus = 'recording' | 'processing' | 'completed' | 'cancelled';
export type UrgencyLevel = 'Low' | 'Normal' | 'Urgent';

export interface DeviceStatus {
  id: string;
  is_online: boolean;
  state: DeviceState;
  wifi_rssi: number;
  active_meeting_id: string | null;
  updated_at: string; // ISO 8601
}

export interface Meeting {
  id: string;
  title: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  status: MeetingStatus;
  summary: string | null;
  sentiment: string | null;
  urgency: UrgencyLevel;
  transcript: string | null;
  created_at: string;
}

export interface MeetingWithCounts extends Meeting {
  task_count: number;
  completed_task_count: number;
  decision_count: number;
}

export interface ActionItem {
  id: string;
  meeting_id: string;
  task: string;
  assignee: string;
  is_completed: boolean;
  created_at: string;
}

export interface Decision {
  id: string;
  meeting_id: string;
  content: string;
  created_at: string;
}
```

---

## 7. State Machine: Meeting Lifecycle

```
                 ESP32 mulai rekam
                       │
                       ▼
              ┌────────────────┐
              │   RECORDING    │
              │                │
              │  - Audio stream│
              │  - Timer aktif │
              └───────┬────────┘
                      │
          User klik "End Meeting"
          atau timer habis
                      │
                      ▼
              ┌────────────────┐
              │  PROCESSING    │
              │                │
              │  - Whisper STT │
              │  - Llama 3 LLM │
              │  - Write to DB │
              └───────┬────────┘
                      │
              ┌───────┴───────┐
              │               │
          Success           Error
              │               │
              ▼               ▼
    ┌────────────────┐  ┌────────────┐
    │   COMPLETED    │  │ CANCELLED  │
    │                │  │            │
    │ - Summary ada  │  │ - Fallback │
    │ - Actions ada  │  │   message  │
    │ - Transcript   │  │ - Retry?   │
    └────────────────┘  └────────────┘
```

**State transitions disimpan di `meetings.status`:**

| From | To | Trigger | Actor |
|---|---|---|---|
| *(new row)* | `recording` | ESP32 memulai sesi | Edge Function `start-meeting` |
| `recording` | `processing` | User klik "End Meeting" atau timer habis | Edge Function `end-meeting` |
| `processing` | `completed` | Groq pipeline selesai, data ditulis ke DB | Edge Function `ingest-audio` |
| `processing` | `cancelled` | Groq API error, timeout, atau audio kosong | Edge Function `ingest-audio` (error handler) |
| `recording` | `cancelled` | User cancel sebelum rapat selesai | Edge Function `end-meeting` (cancel mode) |

---

## 8. Edge Function Specifications

### 8.1 `start-meeting`

| Attribute | Value |
|---|---|
| **Method** | POST |
| **Path** | `/functions/v1/start-meeting` |
| **Auth** | Supabase Anon Key (header) |

**Request Body:**
```json
{
  "title": "Daily Standup"  // optional, default "Standup Meeting"
}
```

**Processing:**
1. `INSERT INTO meetings (title, status) VALUES (:title, 'recording') RETURNING id`
2. `UPDATE device_status SET state = 'listening', active_meeting_id = :id, is_online = true, updated_at = NOW()`

**Response (200):**
```json
{
  "meeting_id": "uuid-here",
  "status": "recording"
}
```

---

### 8.2 `end-meeting`

| Attribute | Value |
|---|---|
| **Method** | POST |
| **Path** | `/functions/v1/end-meeting` |
| **Auth** | Supabase Anon Key (header) |

**Request Body:**
```json
{
  "meeting_id": "uuid-here"
}
```

**Processing:**
1. `UPDATE meetings SET status = 'processing', ended_at = NOW(), duration_seconds = EXTRACT(EPOCH FROM NOW() - started_at) WHERE id = :meeting_id`
2. `UPDATE device_status SET state = 'processing', updated_at = NOW()`

**Response (200):**
```json
{
  "meeting_id": "uuid-here",
  "status": "processing",
  "duration_seconds": 842
}
```

---

### 8.3 `ingest-audio`

| Attribute | Value |
|---|---|
| **Method** | POST |
| **Path** | `/functions/v1/ingest-audio` |
| **Auth** | Supabase Service Role Key (header) |
| **Timeout** | 120 detik (Supabase Edge Function max) |

**Request Body:**
```json
{
  "meeting_id": "uuid-here",
  "audio_base64": "UklGRi..."  // WAV/PCM 16kHz 16-bit mono, base64-encoded
}
```

**Processing:**
1. Decode `audio_base64` ke binary buffer.
2. Panggil Groq Whisper API:
   - Endpoint: `POST https://api.groq.com/openai/v1/audio/transcriptions`
   - Model: `whisper-large-v3`
   - Body: form-data dengan file audio, `language: 'id'`, `response_format: 'text'`
   - Response: transcript string.
3. Panggil Groq Llama 3 API:
   - Endpoint: `POST https://api.groq.com/openai/v1/chat/completions`
   - Model: `llama3-70b-8192` (atau `llama3-8b-8192` sebagai fallback)
   - Prompt:
   ```
   Kamu adalah asisten notulensi rapat. Analisis transkrip rapat berikut dan hasilkan output JSON dengan format:
   {
     "summary": "ringkasan 2-3 paragraf dalam Bahasa Indonesia",
     "sentiment": "Produktif" | "Diskusi Panjang" | "Urgent Follow-up" | "Neutral",
     "urgency": "Low" | "Normal" | "Urgent",
     "decisions": ["keputusan 1", "keputusan 2"],
     "action_items": [
       { "task": "deskripsi tugas", "assignee": "nama orang" }
     ]
   }

   Transkrip:
   {transcript}
   ```
   - Response: JSON string.
4. Parse JSON response.
5. Database writes (dalam transaction):
   ```sql
   UPDATE meetings SET
     summary = :summary,
     transcript = :transcript,
     sentiment = :sentiment,
     urgency = :urgency,
     status = 'completed'
   WHERE id = :meeting_id;

   INSERT INTO action_items (meeting_id, task, assignee)
   VALUES (:meeting_id, :task, :assignee)
   -- per item dari response

   INSERT INTO decisions (meeting_id, content)
   VALUES (:meeting_id, :content)
   -- per item dari response
   ```
6. `UPDATE device_status SET state = 'idle', active_meeting_id = NULL, updated_at = NOW()`

**Error Handling:**
- Jika Groq API timeout atau error: set `meetings.status = 'cancelled'`, `meetings.summary = 'Pemrosesan AI gagal: {error_message}. Silakan coba lagi.'`.
- Jika audio kosong atau terlalu pendek (< 1 detik): set status `'cancelled'`, summary = `'Audio terlalu pendek untuk diproses.'`.

**Response (200):**
```json
{
  "meeting_id": "uuid-here",
  "status": "completed",
  "action_items_count": 3,
  "decisions_count": 2
}
```

---

### 8.4 `update-device-status`

| Attribute | Value |
|---|---|
| **Method** | POST |
| **Path** | `/functions/v1/update-device-status` |
| **Auth** | Supabase Anon Key (header) |

**Request Body:**
```json
{
  "state": "listening",
  "wifi_rssi": -45
}
```

**Processing:**
```sql
UPDATE device_status SET
  state = :state,
  wifi_rssi = :wifi_rssi,
  is_online = TRUE,
  updated_at = NOW()
WHERE id = 'mochi-01';
```

**Response (200):**
```json
{
  "status": "ok"
}
```

---

## 9. Supabase Row Level Security (RLS) Policies

```sql
-- Enable RLS on all tables
ALTER TABLE device_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE action_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE decisions ENABLE ROW LEVEL SECURITY;

-- device_status: public read, no public write
CREATE POLICY "Allow public read" ON device_status
  FOR SELECT USING (true);

-- meetings: public read, no public write
CREATE POLICY "Allow public read" ON meetings
  FOR SELECT USING (true);

-- action_items: public read, public insert, public update (restricted columns)
CREATE POLICY "Allow public read" ON action_items
  FOR SELECT USING (true);

CREATE POLICY "Allow public insert" ON action_items
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Allow public update" ON action_items
  FOR UPDATE USING (true)
  WITH CHECK (true);

-- decisions: public read, no public write
CREATE POLICY "Allow public read" ON decisions
  FOR SELECT USING (true);
```

> **Note:** Write operations pada `meetings`, `device_status`, dan `decisions` dilakukan oleh Edge Functions menggunakan **Service Role Key** yang mem-bypass RLS.

---

## 10. Error Handling Strategy

### 10.1 Frontend Error Categories

| Category | Example | Handling |
|---|---|---|
| **Network Error** | Supabase unreachable, timeout | Toast merah: *"Gagal terhubung ke server. Periksa koneksi internet."* Retry button. |
| **Mutation Failure** | UPDATE action item gagal | Rollback optimistic update. Toast merah: *"Gagal menyimpan perubahan. Coba lagi."* |
| **Realtime Disconnect** | WebSocket putus | Banner kuning atas layar: *"Koneksi terputus. Mencoba menyambung ulang..."* Auto-reconnect oleh SDK. |
| **Empty State** | Belum ada meeting | Tampilkan ilustrasi/ikon + pesan: *"Belum ada rapat yang direkam. Mulai rapat dari perangkat Mochi."* |
| **AI Processing Error** | Meeting status `cancelled` | Tampilkan banner merah di meeting detail: *"Pemrosesan AI gagal: {summary/error message}."* |
| **Clipboard Error** | Browser tidak support | Fallback ke textarea + execCommand. Jika gagal: toast *"Tidak dapat menyalin. Silakan salin manual."* |

### 10.2 Edge Function Error Handling
- Semua Edge Functions mengembalikan response JSON konsisten:
  - Success: `{ "status": "ok", ... }`
  - Error: `{ "status": "error", "message": "..." }` dengan HTTP status 400/500.
- Semua error di-log ke Supabase Edge Function logs untuk debugging.
- Groq API call dibungkus dengan try-catch dan timeout 60 detik per call.

---

## 11. Testing Requirements

### 11.1 Unit Tests
- Framework: **Vitest** (terintegrasi dengan Vite).
- Target: utility functions (`lib/export.ts`, `lib/format.ts`), custom hooks (dengan mock Supabase client).
- Minimum coverage: **70%** untuk file di `lib/` dan `hooks/`.

### 11.2 Component Tests
- Framework: **Vitest + React Testing Library**.
- Target: komponen interaktif (`ActionItemRow`, `MeetingCard`, `DeviceStatus`).
- Skenario: render default state, handle click events, display empty/error/loading states.

### 11.3 Integration Tests (Manual)
Checklist pengujian manual end-to-end:

| # | Test Case | Expected Result |
|---|---|---|
| 1 | Buka `/` saat belum ada meeting | Tampilkan empty state dengan pesan yang sesuai. |
| 2 | ESP32 mulai merekam → buka `/meeting/live` | Timer berjalan, status badge menunjukkan "Listening" biru, audio indicator aktif. |
| 3 | Klik "End Meeting" di live session | Dialog konfirmasi muncul. Setelah konfirmasi, status berubah ke "Processing". |
| 4 | AI selesai memproses → buka `/meeting/:id` | Summary, decisions, dan action items muncul secara lengkap. |
| 5 | Centang action item di meeting detail | Checkbox tercentang, teks dicoret. Refresh halaman → status tetap. |
| 6 | Tambah action item baru | Form muncul, submit berhasil, item baru muncul di list. |
| 7 | Edit teks action item inline | Klik teks → input muncul → edit → blur → perubahan tersimpan. |
| 8 | Klik "Copy to Clipboard" | Toast *"Tersalin ke clipboard!"*. Paste di text editor → format rapi. |
| 9 | Klik "Export Markdown" | File `.md` terdownload. Buka → konten terformat benar. |
| 10 | Klik "Export PDF" | Dialog print browser muncul. Preview menunjukkan layout bersih tanpa navigasi. |
| 11 | Buka `/?demo=true` | Badge "DEMO" muncul. Data simulasi terlihat. Live session simulasi berjalan. |
| 12 | Resize browser ke mobile (< 640px) | Layout berubah ke single column, bottom navigation muncul. |
| 13 | Putuskan koneksi internet | Banner reconnect muncul. Data yang sudah dimuat tetap terlihat. |

---

## 12. Acceptance Criteria

Sistem dinyatakan **diterima (accepted)** jika seluruh kondisi berikut terpenuhi:

| # | Criteria | Verification |
|---|---|---|
| AC-1 | Device status badge berubah dalam < 2 detik setelah `device_status` di-UPDATE. | Test Case #2: ukur waktu dari UPDATE hingga badge berubah di browser. |
| AC-2 | Meeting detail menampilkan summary, decisions, dan action items yang lengkap setelah AI selesai memproses. | Test Case #4: verifikasi semua section terisi, bukan NULL/kosong. |
| AC-3 | Action items dapat di-toggle complete, ditambah, dan diedit — perubahan persisten setelah refresh halaman. | Test Case #5, #6, #7: lakukan aksi → refresh → verifikasi data konsisten. |
| AC-4 | Export ke clipboard menghasilkan teks terformat rapi. Export Markdown menghasilkan file `.md` valid. Export PDF menghasilkan halaman cetak bersih. | Test Case #8, #9, #10: verifikasi output masing-masing. |
| AC-5 | Demo Mode dapat diaktifkan via `?demo=true` dan menampilkan simulasi lengkap tanpa koneksi ke Supabase/hardware. | Test Case #11: matikan WiFi → buka dengan `?demo=true` → semua fitur demo berfungsi. |
| AC-6 | Dashboard responsive pada viewport 375px (mobile), 768px (tablet), dan 1440px (desktop). | Test Case #12: resize ke tiap breakpoint → layout sesuai spesifikasi. |
| AC-7 | Tidak ada error di browser console dalam skenario normal (navigasi antar halaman, interaksi standar). | Inspeksi DevTools console selama menjalankan seluruh test case. |
| AC-8 | Seluruh sistem berjalan pada free tier tanpa biaya (Vercel/Netlify + Supabase Free + Groq Free). | Verifikasi billing dashboard: $0 charges. |

---

## 13. Appendix

### A. Environment Variables Summary

| Variable | Context | Example Value | Sensitive? |
|---|---|---|---|
| `VITE_SUPABASE_URL` | Frontend | `https://xxxx.supabase.co` | No |
| `VITE_SUPABASE_ANON_KEY` | Frontend | `eyJhbG...` | No (public key) |
| `SUPABASE_URL` | Edge Functions | `https://xxxx.supabase.co` | No |
| `SUPABASE_SERVICE_ROLE_KEY` | Edge Functions | `eyJhbG...` | **Yes** |
| `GROQ_API_KEY` | Edge Functions | `gsk_...` | **Yes** |

### B. Supabase Realtime Subscription Patterns

```typescript
// Pattern: Subscribe to device status changes
const channel = supabase
  .channel('device-status')
  .on(
    'postgres_changes',
    { event: 'UPDATE', schema: 'public', table: 'device_status', filter: 'id=eq.mochi-01' },
    (payload) => setDeviceStatus(payload.new as DeviceStatus)
  )
  .subscribe();

// Pattern: Subscribe to meeting changes (specific meeting)
const channel = supabase
  .channel(`meeting-${meetingId}`)
  .on(
    'postgres_changes',
    { event: 'UPDATE', schema: 'public', table: 'meetings', filter: `id=eq.${meetingId}` },
    (payload) => setMeeting(payload.new as Meeting)
  )
  .on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'action_items', filter: `meeting_id=eq.${meetingId}` },
    (payload) => handleActionItemChange(payload)
  )
  .subscribe();

// Cleanup on unmount
return () => { supabase.removeChannel(channel); };
```

### C. LLM Prompt Template (for Edge Function)

```
Kamu adalah asisten notulensi rapat profesional. Analisis transkrip rapat berikut dan hasilkan output dalam format JSON yang valid.

Aturan:
1. Ringkasan harus dalam Bahasa Indonesia, 2-3 paragraf, padat dan informatif.
2. Keputusan adalah poin-poin yang disepakati bersama oleh peserta rapat.
3. Action items harus spesifik dan actionable. Assignee adalah nama orang yang bertanggung jawab (jika disebutkan dalam percakapan). Jika tidak jelas siapa, tulis "Unassigned".
4. Sentiment menggambarkan suasana keseluruhan rapat.
5. Urgency menggambarkan apakah ada hal mendesak yang harus segera ditindaklanjuti.

Output format (JSON only, no markdown):
{
  "summary": "...",
  "sentiment": "Produktif" | "Diskusi Panjang" | "Urgent Follow-up" | "Neutral",
  "urgency": "Low" | "Normal" | "Urgent",
  "decisions": ["...", "..."],
  "action_items": [
    { "task": "...", "assignee": "..." }
  ]
}

Transkrip:
---
{transcript}
---
```

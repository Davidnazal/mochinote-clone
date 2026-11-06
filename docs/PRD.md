# Product Requirements Document (PRD)
# Mochi Web Dashboard

| Field | Value |
|---|---|
| **Project** | Ambient Meeting & Standup Assistant — "Mochi" |
| **Document Scope** | Web Dashboard (Frontend + Supabase Backend) |
| **Version** | 2.0.0 |
| **Date** | 18 September 2026 |
| **Status** | Draft |

---

## 1. Problem Statement

Notulensi rapat di lingkungan tim kecil (3–5 orang) hampir selalu dilakukan secara manual — seseorang mencatat di notepad sambil setengah mendengarkan, hasilnya sering tidak lengkap, dan daftar tugas yang disepakati hilang begitu rapat selesai. Tidak ada catatan yang bisa dipertanggungjawabkan.

Robot **Mochi** (ESP32-S3) menyelesaikan sisi *capture* — merekam audio rapat dan mengirimnya ke pipeline AI (Groq Whisper + Llama 3) untuk menghasilkan transkrip, ringkasan, dan daftar tugas secara otomatis.

**Mochi Web Dashboard** menyelesaikan sisi *consumption* — menampilkan semua output AI tersebut dalam antarmuka web yang bisa diakses peserta rapat kapan saja, dari perangkat apa saja, untuk meninjau hasil, menandai tugas selesai, dan mengekspor laporan.

---

## 2. Product Goals

1. **Transparansi saat rapat berlangsung** — peserta bisa melihat status perangkat Mochi (merekam / mute / idle) dan timer standup secara real-time di browser.
2. **Akses instan pasca-rapat** — dalam hitungan detik setelah rapat selesai, ringkasan AI, keputusan, dan daftar tugas langsung tersedia tanpa menunggu seseorang mengetik notulen.
3. **Akuntabilitas tindak lanjut** — setiap tugas punya penanggung jawab dan checkbox yang bisa ditandai selesai, sehingga progres terlihat jelas.
4. **Ekspor tanpa friksi** — hasil rapat bisa disalin ke clipboard (siap tempel ke WhatsApp/Telegram) atau diunduh sebagai file Markdown/PDF dalam 1 klik.
5. **Zero cost infrastructure** — seluruh stack berjalan di free tier (Vercel/Netlify + Supabase Free).

---

## 3. Target Users

### 3.1 Primary: Tim Peserta Rapat (3–5 orang)
Anggota tim yang mengikuti rapat standup atau diskusi rutin. Mereka ingin:
- Tahu apakah Mochi sedang merekam atau tidak.
- Melihat hasil ringkasan setelah rapat tanpa harus bertanya "siapa yang catat?"
- Mengetahui tugas apa yang ditugaskan ke mereka dan menandainya selesai.

### 3.2 Secondary: Pemimpin Rapat / Scrum Master
Orang yang memfasilitasi rapat. Mereka ingin:
- Memantau timer standup agar rapat tidak melebihi batas waktu.
- Meninjau dan mengoreksi hasil AI jika ada kesalahan deteksi.
- Mengekspor laporan rapat untuk didistribusikan ke stakeholder.

### 3.3 Tertiary: Dosen Penguji PjBL
Evaluator yang menilai proyek saat sidang/pameran. Mereka ingin:
- Melihat demo end-to-end: robot merekam → AI memproses → dashboard menampilkan hasil secara real-time.

---

## 4. User Stories

### US-1: Memantau Status Perangkat Mochi
> **Sebagai** peserta rapat,  
> **saya ingin** melihat status perangkat Mochi (online/offline, merekam/mute) di dashboard,  
> **agar** saya yakin bahwa percakapan sedang terekam dan tidak perlu bertanya "ini sudah nyala belum?"

**Detail:**
- Widget status menampilkan ikon dan label: 🔴 Muted, 🔵 Listening, 🟡 Processing, 🟢 Idle.
- Status berubah otomatis tanpa refresh halaman (Supabase Realtime subscription).
- Jika perangkat offline lebih dari 30 detik, tampilkan indikator "Disconnected" berwarna abu-abu.

---

### US-2: Memonitor Rapat secara Live
> **Sebagai** pemimpin rapat,  
> **saya ingin** melihat timer countdown standup dan preview transkrip yang sedang berjalan di browser,  
> **agar** saya bisa menjaga durasi rapat dan memastikan pembicara tercatat.

**Detail:**
- Halaman `/meeting/live` menampilkan:
  - **Timer countdown** yang sinkron dengan timer di layar bulat GC9A01 robot.
  - **Streaming transcript** — teks muncul per kalimat/fragmen saat backend selesai memproses potongan audio.
  - **Audio activity indicator** — animasi visual sederhana (bar/waveform) yang menunjukkan ada aktivitas suara masuk.
- Tombol "End Meeting" untuk mengakhiri sesi dari browser.

---

### US-3: Meninjau Ringkasan AI setelah Rapat
> **Sebagai** peserta rapat,  
> **saya ingin** membuka halaman detail rapat dan langsung melihat ringkasan, keputusan, dan daftar tugas yang dihasilkan AI,  
> **agar** saya tidak perlu membaca ulang seluruh transkrip untuk memahami hasil rapat.

**Detail:**
- Halaman `/meeting/:id` menampilkan:
  - **Executive Summary** — 2–3 paragraf ringkasan inti dari Llama 3.
  - **Key Decisions** — daftar poin keputusan yang disepakati.
  - **Action Items** — checklist tugas dengan nama assignee.
  - **Sentiment badge** — label seperti "Produktif", "Urgent Follow-up", atau "Diskusi Panjang".
  - **Full Transcript** — teks percakapan lengkap dalam accordion yang bisa di-expand, dilengkapi timestamp.
- Semua data muncul secara reaktif begitu backend selesai menulis ke database (Supabase Realtime).

---

### US-4: Mengelola Action Items
> **Sebagai** anggota tim,  
> **saya ingin** menandai tugas yang ditugaskan ke saya sebagai selesai langsung dari dashboard,  
> **agar** progres tindak lanjut rapat terlihat oleh semua orang.

**Detail:**
- Setiap action item menampilkan: deskripsi tugas, nama assignee, dan checkbox.
- Klik checkbox → status `is_completed` di-update ke Supabase → UI langsung berubah (optimistic update, teks dicoret halus).
- Pengguna bisa menambah action item baru secara manual (input field + tombol "Add").
- Pengguna bisa mengedit teks tugas dan nama assignee secara inline.

---

### US-5: Mengekspor Hasil Rapat
> **Sebagai** pemimpin rapat,  
> **saya ingin** mengekspor ringkasan rapat dalam 1 klik ke format yang mudah dibagikan,  
> **agar** saya bisa langsung mengirimnya ke grup WhatsApp atau menyimpannya di repositori proyek.

**Detail:**
- **Copy to Clipboard** — menyalin ringkasan + keputusan + action items dalam format teks rapi (plain text, bukan HTML).
- **Export Markdown** — mengunduh file `.md` yang terformat standar.
- **Export PDF** — menghasilkan PDF langsung di browser (CSS `@media print` + `window.print()` atau library client-side `html2pdf.js`). Tidak menggunakan Puppeteer/Headless Chrome di server.
- Toast notification muncul setelah ekspor berhasil.

---

### US-6: Melihat Riwayat Rapat
> **Sebagai** anggota tim,  
> **saya ingin** melihat daftar semua rapat yang pernah direkam Mochi,  
> **agar** saya bisa kembali ke rapat sebelumnya untuk mengecek keputusan atau tugas yang tertunda.

**Detail:**
- Halaman utama `/` menampilkan daftar rapat dalam bentuk kartu atau tabel.
- Setiap entri menampilkan: judul, tanggal, durasi, jumlah action items (total/selesai), sentiment badge.
- Search box untuk pencarian berdasarkan judul atau teks ringkasan.
- Klik kartu → navigasi ke `/meeting/:id`.

---

### US-7: Demo Mode untuk Presentasi PjBL
> **Sebagai** mahasiswa yang mempresentasikan proyek,  
> **saya ingin** mengaktifkan mode demo yang memuat data simulasi rapat,  
> **agar** demo tetap berjalan lancar meskipun jaringan WiFi kampus bermasalah atau hardware mengalami kendala.

**Detail:**
- Toggle tersembunyi (shortcut keyboard atau URL parameter `?demo=true`) mengaktifkan Demo Mode.
- Demo Mode memuat seed data rapat lengkap (ringkasan, keputusan, action items, transkrip) dari file JSON statis.
- Simulasi live session: transkrip muncul bertahap seolah-olah sedang di-stream, timer berjalan mundur.
- Indikator kecil "DEMO" muncul di sudut layar agar evaluator tahu ini mode simulasi.

---

## 5. Tech Stack

| Layer | Technology | Rationale |
|---|---|---|
| **Build Tool** | **Vite** | Build cepat (HMR instan), konfigurasi minimal, ekosistem plugin luas. |
| **UI Library** | **React 18** | Komponen deklaratif, ekosistem besar, integrasi Supabase SDK langsung. |
| **Routing** | **React Router v6** | Client-side routing ringan, cocok untuk SPA 3 halaman. |
| **Styling** | **Tailwind CSS v3** | Utility-first, rapid prototyping, dark mode built-in. |
| **UI Components** | **shadcn/ui** | Komponen aksesibel (Radix primitives), copy-paste ke project, tanpa dependency bloat. |
| **Icons** | **Lucide React** | Ikon konsisten, tree-shakeable, ringan. |
| **Backend & Database** | **Supabase** | PostgreSQL managed, Realtime subscriptions, Edge Functions, Auth — semua dalam satu platform gratis. |
| **Realtime** | **Supabase Realtime** | WebSocket subscription ke perubahan tabel PostgreSQL, tanpa setup tambahan. |
| **Serverless Logic** | **Supabase Edge Functions (Deno)** | Menjalankan logika backend (menerima audio dari ESP32, memanggil Groq API) tanpa server terpisah. |
| **AI Inference** | **Groq API** (Whisper large-v3 + Llama 3) | Kecepatan inferensi tinggi (LPU), free tier cukup untuk demo PjBL. |
| **Hosting** | **Vercel** atau **Netlify** | Free tier, auto-deploy dari GitHub, cocok untuk SPA Vite. |
| **PDF Export** | **`html2pdf.js`** (client-side) | Konversi DOM ke PDF langsung di browser, tanpa beban server. |

### 5.1 Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        SUPABASE PLATFORM                        │
│                                                                 │
│  ┌──────────────────┐    ┌──────────────────────────────────┐   │
│  │  Edge Functions   │    │     PostgreSQL Database           │   │
│  │  (Deno Runtime)   │    │                                  │   │
│  │                   │    │  ┌────────────┐ ┌─────────────┐  │   │
│  │  POST /ingest     │───▶│  │  meetings   │ │ action_items│  │   │
│  │  - Terima audio   │    │  └────────────┘ └─────────────┘  │   │
│  │  - Panggil Groq   │    │  ┌────────────┐ ┌─────────────┐  │   │
│  │    Whisper + LLM   │    │  │  decisions  │ │device_status│  │   │
│  │  - Tulis ke DB    │    │  └────────────┘ └─────────────┘  │   │
│  └──────────────────┘    │                                  │   │
│                           │         │ Realtime CDC           │   │
│                           └─────────┼────────────────────────┘   │
│                                     │                            │
└─────────────────────────────────────┼────────────────────────────┘
                                      │ WebSocket
           ┌──────────────────────────┼──────────────────┐
           │                          ▼                  │
           │     Vite + React SPA (Mochi Dashboard)      │
           │     Hosted on Vercel / Netlify              │
           │                                              │
           │  [/]  Overview & History                     │
           │  [/meeting/live]  Live Session Monitor       │
           │  [/meeting/:id]  Detail & AI Summary         │
           └──────────────────────────────────────────────┘
                          ▲
                          │ WebSocket Audio Stream
                ┌─────────┴─────────┐
                │   ESP32-S3 Mochi   │
                │   Robot Hardware   │
                └────────────────────┘
```

**Alur data utama:**
1. ESP32-S3 merekam audio via INMP441, stream ke Supabase Edge Function melalui WebSocket/HTTP.
2. Edge Function menerima audio, memanggil Groq Whisper (transkripsi) lalu Groq Llama 3 (ringkasan + ekstraksi).
3. Edge Function menulis hasil ke tabel PostgreSQL (`meetings`, `action_items`, `decisions`).
4. Supabase Realtime mendeteksi perubahan dan push ke semua browser client yang sedang subscribe.
5. React dashboard menerima update dan merender ulang komponen yang relevan secara reaktif.

---

## 6. Database Schema

```sql
-- 1. Device Status
-- Menyimpan status terkini perangkat Mochi.
-- Hanya ada 1 row (singleton) yang di-UPDATE, bukan di-INSERT.
CREATE TABLE device_status (
    id TEXT PRIMARY KEY DEFAULT 'mochi-01',
    is_online BOOLEAN NOT NULL DEFAULT FALSE,
    state TEXT NOT NULL DEFAULT 'idle'
        CHECK (state IN ('idle', 'listening', 'muted', 'processing')),
    wifi_rssi INTEGER DEFAULT -50,
    active_meeting_id UUID,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed row awal
INSERT INTO device_status (id) VALUES ('mochi-01');

-- 2. Meetings
-- Setiap sesi rapat yang direkam oleh Mochi.
CREATE TABLE meetings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL DEFAULT 'Standup Meeting',
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ,
    duration_seconds INTEGER DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'recording'
        CHECK (status IN ('recording', 'processing', 'completed', 'cancelled')),
    summary TEXT,
    sentiment TEXT DEFAULT 'Neutral',
    urgency TEXT DEFAULT 'Normal'
        CHECK (urgency IN ('Low', 'Normal', 'Urgent')),
    transcript TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Action Items
-- Tugas tindak lanjut yang diekstrak AI atau ditambahkan manual.
CREATE TABLE action_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meeting_id UUID NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
    task TEXT NOT NULL,
    assignee TEXT NOT NULL DEFAULT 'Unassigned',
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Decisions
-- Poin keputusan rapat yang diekstrak AI.
CREATE TABLE decisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meeting_id UUID NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index untuk query by meeting
CREATE INDEX idx_action_items_meeting ON action_items(meeting_id);
CREATE INDEX idx_decisions_meeting ON decisions(meeting_id);

-- Enable Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE device_status;
ALTER PUBLICATION supabase_realtime ADD TABLE meetings;
ALTER PUBLICATION supabase_realtime ADD TABLE action_items;
ALTER PUBLICATION supabase_realtime ADD TABLE decisions;
```

---

## 7. Page Specifications

### 7.1 Overview & History (`/`)

**Tujuan:** Landing page utama. Menampilkan status perangkat, statistik ringkas, dan daftar riwayat rapat.

**Layout:**
```
┌──────────────────────────────────────────────────────────┐
│  [Mochi Logo]   Dashboard              [Device Status]   │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐               │
│  │Total     │  │Pending   │  │Avg       │               │
│  │Meetings  │  │Tasks     │  │Duration  │               │
│  │    12    │  │    5     │  │  14 min  │               │
│  └──────────┘  └──────────┘  └──────────┘               │
│                                                          │
│  ┌──────────────────────────────────────────────────┐    │
│  │ 🔍 Search meetings...                            │    │
│  ├──────────────────────────────────────────────────┤    │
│  │ 📋 Sprint Planning Review        Sep 17 · 23min │    │
│  │    3 tasks · 2 decisions · Produktif             │    │
│  ├──────────────────────────────────────────────────┤    │
│  │ 📋 Daily Standup #42             Sep 16 · 12min │    │
│  │    5 tasks · 1 decision · Urgent Follow-up       │    │
│  ├──────────────────────────────────────────────────┤    │
│  │ 📋 Retrospective Q3             Sep 15 · 31min  │    │
│  │    2 tasks · 4 decisions · Diskusi Panjang       │    │
│  └──────────────────────────────────────────────────┘    │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

**Data yang dibutuhkan:**
- `SELECT * FROM device_status WHERE id = 'mochi-01'` — status perangkat.
- `SELECT *, (SELECT COUNT(*) FROM action_items WHERE meeting_id = m.id) as task_count, (SELECT COUNT(*) FROM decisions WHERE meeting_id = m.id) as decision_count FROM meetings m ORDER BY started_at DESC` — daftar rapat + jumlah tugas dan keputusan.
- Agregasi: total meetings, total pending action items (`is_completed = false`), rata-rata durasi.

**Interaksi:**
- Klik kartu rapat → navigasi ke `/meeting/:id`.
- Search box → filter client-side berdasarkan `title` dan `summary`.
- Device Status widget → Supabase Realtime subscription pada tabel `device_status`.

---

### 7.2 Live Session (`/meeting/live`)

**Tujuan:** Monitor real-time saat Mochi sedang merekam rapat.

**Layout:**
```
┌──────────────────────────────────────────────────────────┐
│  ← Back to Dashboard            [🔵 LISTENING]          │
├──────────────────────────────────────────────────────────┤
│                                                          │
│              ┌────────────────────┐                      │
│              │                    │                      │
│              │     ⏱ 12:34       │                      │
│              │   time remaining   │                      │
│              │                    │                      │
│              └────────────────────┘                      │
│                                                          │
│  ┌──────────────────────────────────────────────────┐    │
│  │  ░░▓▓░▓▓▓░░▓░▓▓░░░▓▓▓▓░░▓░  Audio Activity     │    │
│  └──────────────────────────────────────────────────┘    │
│                                                          │
│  Live Transcript                                         │
│  ┌──────────────────────────────────────────────────┐    │
│  │ [00:23] "Oke, jadi kemarin API-nya sudah..."     │    │
│  │ [00:45] "Sip, berarti tinggal integrasi..."      │    │
│  │ [01:02] "Untuk deadline-nya gimana?"              │    │
│  │ █  (listening...)                                 │    │
│  └──────────────────────────────────────────────────┘    │
│                                                          │
│              [ 🛑 End Meeting ]                          │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

**Data yang dibutuhkan:**
- Realtime subscription pada `device_status` → menampilkan state dan sisa timer.
- Realtime subscription pada `meetings` WHERE `status = 'recording'` → menampilkan transkrip parsial yang di-append oleh Edge Function.

**Interaksi:**
- Timer countdown berjalan di client berdasarkan `started_at` + durasi target (default 15 menit standup).
- Transkrip di-scroll otomatis ke bawah saat ada teks baru.
- Tombol "End Meeting" → memanggil Supabase Edge Function atau update `meetings.status` ke `'processing'`.

---

### 7.3 Meeting Detail (`/meeting/:id`)

**Tujuan:** Menampilkan semua output AI untuk satu sesi rapat.

**Layout:**
```
┌──────────────────────────────────────────────────────────┐
│  ← Back    Sprint Planning Review   [📋][⬇ MD][📄 PDF]  │
│            Sep 17, 2026 · 23 min · Produktif             │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  Summary                                                 │
│  ┌──────────────────────────────────────────────────┐    │
│  │ Tim membahas progres integrasi API pembayaran.   │    │
│  │ Backend sudah selesai, tinggal frontend. Target  │    │
│  │ deployment hari Jumat disepakati bersama.        │    │
│  └──────────────────────────────────────────────────┘    │
│                                                          │
│  Key Decisions                                           │
│  ┌──────────────────────────────────────────────────┐    │
│  │ ✅ Deployment ke staging hari Kamis              │    │
│  │ ✅ Gunakan Stripe untuk payment gateway          │    │
│  └──────────────────────────────────────────────────┘    │
│                                                          │
│  Action Items                                            │
│  ┌──────────────────────────────────────────────────┐    │
│  │ ☐ Integrasi Stripe checkout — Andi              │    │
│  │ ☐ Update API docs — Budi                         │    │
│  │ ☑ Setup staging server — Citra (done)            │    │
│  │                                                  │    │
│  │ [ + Add task ]                                    │    │
│  └──────────────────────────────────────────────────┘    │
│                                                          │
│  ▸ Full Transcript (expand)                              │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

**Data yang dibutuhkan:**
- `SELECT * FROM meetings WHERE id = :id`
- `SELECT * FROM action_items WHERE meeting_id = :id ORDER BY created_at`
- `SELECT * FROM decisions WHERE meeting_id = :id ORDER BY created_at`
- Realtime subscription pada `meetings` dan `action_items` untuk update yang datang terlambat (misal AI masih memproses saat user sudah membuka halaman).

**Interaksi:**
- Klik checkbox action item → `UPDATE action_items SET is_completed = !is_completed WHERE id = :id`.
- Klik "+ Add task" → tampilkan inline form (input task + assignee), submit → `INSERT INTO action_items`.
- Klik teks task/assignee → inline edit, blur/enter → `UPDATE action_items`.
- Copy → format plain text ke clipboard via `navigator.clipboard.writeText()`.
- Export MD → generate string Markdown, buat blob, trigger download.
- Export PDF → `window.print()` dengan CSS `@media print` yang menyembunyikan navigasi.
- Expand transcript → toggle accordion untuk menampilkan `meetings.transcript`.

---

## 8. Design Guidelines

### 8.1 Color Palette

Palet warna mengikuti warna LED NeoPixel pada robot Mochi agar ada konsistensi visual antara hardware dan software.

| Token | Hex | Usage |
|---|---|---|
| `--bg-primary` | `#0B0F17` | Background utama (dark mode) |
| `--bg-card` | `#111827` | Surface kartu dan panel |
| `--bg-card-hover` | `#1F2937` | Hover state kartu |
| `--text-primary` | `#F9FAFB` | Teks utama |
| `--text-secondary` | `#9CA3AF` | Teks pendukung, label, timestamp |
| `--border` | `#1F2937` | Border kartu dan separator |
| `--accent` | `#6366F1` | Brand accent (indigo), tombol utama, link |
| `--status-muted` | `#EF4444` | LED merah → mikrofon mute |
| `--status-listening` | `#3B82F6` | LED biru → sedang merekam |
| `--status-processing` | `#F59E0B` | LED kuning → AI sedang memproses |
| `--status-idle` | `#10B981` | LED hijau → siap / selesai |

### 8.2 Typography
- **Font:** Inter (Google Fonts) — clean, highly legible, modern sans-serif.
- **Scale:** 14px body, 16px card title, 24px page heading, 32px hero stat number.

### 8.3 Component Patterns
- **Status Badge:** Pill-shaped badge dengan dot berwarna + label teks. Warna dot sesuai tabel di atas.
- **Metric Card:** Rounded card dengan angka besar di tengah, label kecil di bawah, border halus.
- **Meeting Card:** Horizontal card dengan judul, metadata (tanggal, durasi, task count), dan sentiment badge di kanan.
- **Action Item Row:** Checkbox di kiri, teks task di tengah, assignee chip di kanan. Teks dicoret halus (`line-through` + opacity 50%) saat `is_completed = true`.
- **Toast Notification:** Muncul dari bawah kanan, auto-dismiss 3 detik, untuk konfirmasi aksi (copy, export, update).

### 8.4 Responsive Breakpoints
- **Mobile** (< 640px): Single column, metric cards stack vertikal, navigasi menjadi bottom bar.
- **Tablet** (640px – 1024px): 2 kolom metric cards, sidebar navigasi collapse.
- **Desktop** (> 1024px): Full layout seperti wireframe di atas.

---

## 9. Supabase Edge Function: Audio Ingestion Pipeline

Karena backend sepenuhnya menggunakan Supabase, logika pemrosesan audio ditangani oleh **Edge Function** (Deno runtime).

### 9.1 Function: `ingest-audio`

**Trigger:** HTTP POST dari ESP32-S3 setelah rapat selesai (mengirim file audio WAV/PCM).

**Flow:**
```
ESP32 POST /ingest-audio
  Body: { meeting_id, audio_base64 }
         │
         ▼
  1. Decode audio dari base64
  2. Kirim ke Groq Whisper API → dapat transcript
  3. Kirim transcript ke Groq Llama 3 API dengan prompt:
     "Ekstrak: ringkasan (2-3 paragraf), daftar keputusan, dan action items
      dengan assignee dari transkrip rapat berikut. Output JSON."
  4. Parse JSON response dari LLM
  5. UPDATE meetings SET summary, transcript, sentiment, status='completed'
  6. INSERT INTO action_items (batch)
  7. INSERT INTO decisions (batch)
  8. UPDATE device_status SET state='idle'
         │
         ▼
  Supabase Realtime otomatis push ke semua browser client
```

### 9.2 Function: `update-device-status`

**Trigger:** HTTP POST dari ESP32-S3 saat status berubah (tombol mute ditekan, mulai merekam, dll).

**Flow:**
```
ESP32 POST /update-device-status
  Body: { state: 'listening' | 'muted' | 'idle', wifi_rssi: -45 }
         │
         ▼
  UPDATE device_status SET state, wifi_rssi, updated_at = NOW()
```

---

## 10. Out of Scope

Fitur-fitur berikut **sengaja tidak dimasukkan** untuk menjaga fokus dan kelayakan timeline PjBL:

| Fitur | Alasan Dikecualikan |
|---|---|
| **User authentication / login** | Proyek demo PjBL dengan 1 perangkat, tidak perlu multi-user auth. Dashboard terbuka untuk siapa saja yang punya URL. |
| **Speaker diarization** (identifikasi siapa yang berbicara) | Memerlukan mic array atau model AI khusus yang di luar scope dan anggaran PjBL. Assignee diekstrak dari konteks percakapan oleh LLM. |
| **Audio playback di browser** | Menyimpan file audio membutuhkan storage (Supabase Storage free tier terbatas 1GB). Fokus pada transkrip teks. |
| **Notifikasi push / email** | Menambah kompleksitas yang tidak sebanding dengan nilai demo. |
| **Multi-device support** | Saat ini hanya 1 unit Mochi. Skema sudah mendukung multi-device jika diperlukan di masa depan. |
| **Editing AI summary** | Ringkasan AI bersifat read-only. Jika salah, peserta bisa merujuk transkrip lengkap. |
| **Internationalization (i18n)** | Dashboard hanya dalam Bahasa Indonesia. |

---

## 11. Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| **WiFi kampus gagal saat demo sidang** | Demo tidak berjalan, nilai terancam. | Demo Mode (US-7) dengan data simulasi. Backup: jalankan semua di localhost via mobile hotspot pribadi. |
| **Supabase Free Tier auto-pause** (inaktif 7 hari) | Database tidak bisa diakses saat demo. | Buat reminder untuk login ke Supabase dashboard dan "unpause" project H-3 sebelum presentasi. Alternatif: gunakan cron job gratis (cron-job.org) untuk ping endpoint setiap 6 hari. |
| **Groq API rate limit / downtime** | AI processing gagal, tidak ada ringkasan. | Simpan fallback response statis. Edge Function menangani error gracefully dan set `meetings.status = 'error'` dengan pesan yang informatif. |
| **Akurasi transkrip rendah** (noise, aksen, bahasa campur) | Ringkasan AI tidak akurat. | Tambahkan kapasitor decoupling pada hardware Mochi (lihat PRD Hardware). Gunakan prompt Whisper dengan `language: 'id'` untuk membantu akurasi Bahasa Indonesia. |
| **Layar proyektor saat sidang** | UI terlalu kecil atau tidak terbaca. | Pastikan font minimal 14px, kontras tinggi (dark mode), dan test di resolusi 1024x768 (resolusi umum proyektor kampus). |

---

## 12. Implementation Milestones

| # | Milestone | Duration | Deliverables |
|---|---|---|---|
| **M1** | Project Setup & Design System | 3 hari | Inisialisasi Vite + React + Tailwind + shadcn/ui. Setup Supabase project + migrasi schema. Konfigurasi design tokens (warna, typography, komponen dasar). |
| **M2** | Overview Page + Device Status | 4 hari | Halaman `/` dengan metric cards, meeting history list, search. Device status widget dengan Supabase Realtime subscription. |
| **M3** | Meeting Detail Page | 4 hari | Halaman `/meeting/:id` dengan summary, decisions, action items (CRUD), transcript accordion, export (copy, MD, PDF). |
| **M4** | Live Session Page | 4 hari | Halaman `/meeting/live` dengan timer countdown, audio activity indicator, streaming transcript, end meeting button. |
| **M5** | Supabase Edge Functions | 3 hari | `ingest-audio` (Groq Whisper + Llama 3 pipeline). `update-device-status`. Error handling dan fallback. |
| **M6** | Demo Mode & Integration Test | 3 hari | Demo Mode toggle dengan seed data. End-to-end test dengan ESP32-S3 hardware. Responsive testing. Polish animasi dan transisi. |
| | **Total** | **~3 minggu** | |

---

## 13. Success Criteria

Dashboard dianggap berhasil jika memenuhi semua kondisi berikut:

1. ✅ Status perangkat Mochi (listening/muted/idle) terlihat di dashboard dan berubah dalam < 2 detik setelah perubahan hardware.
2. ✅ Setelah rapat selesai, ringkasan AI, keputusan, dan action items muncul di halaman detail tanpa refresh manual.
3. ✅ Action items bisa dicentang selesai, ditambah, dan diedit — perubahan tersimpan ke database.
4. ✅ Hasil rapat bisa diekspor ke clipboard, Markdown, dan PDF dalam 1 klik.
5. ✅ Demo Mode bisa diaktifkan dan menampilkan simulasi rapat lengkap tanpa koneksi ke hardware atau internet.
6. ✅ Dashboard berjalan di Vercel/Netlify + Supabase Free Tier tanpa biaya.

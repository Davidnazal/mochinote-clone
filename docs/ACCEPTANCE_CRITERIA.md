# Acceptance Criteria
# Mochi Web Dashboard

| Field | Value |
|---|---|
| **Project** | Ambient Meeting & Standup Assistant — "Mochi" |
| **Document Scope** | Acceptance Criteria & Test Scenarios |
| **Related Documents** | [PRD.md](file:///home/aniiporangbaik/development/projects/IoT/PRD.md) · [SRS.md](file:///home/aniiporangbaik/development/projects/IoT/SRS.md) · [DESIGN.md](file:///home/aniiporangbaik/development/projects/IoT/DESIGN.md) |
| **Version** | 1.0.0 |
| **Date** | 18 September 2026 |

---

## 1. Panduan Penggunaan Dokumen

Dokumen ini berisi seluruh kriteria penerimaan (*acceptance criteria*) yang harus dipenuhi sebelum Mochi Web Dashboard dinyatakan **selesai dan siap didemonstrasikan** dalam sidang PjBL.

**Format per kriteria:**
- **ID** — Kode unik (AC-XXX) untuk rujukan.
- **User Story** — Merujuk ke User Story di PRD.
- **Scenario** — Kondisi pengujian spesifik (format Given/When/Then).
- **Priority** — `P0` (wajib, blocking), `P1` (penting), `P2` (nilai tambah).
- **Status** — `⬜ Untested` → `🔄 In Progress` → `✅ Pass` / `❌ Fail`.

---

## 2. Feature: Device Status Monitoring
**Ref:** US-1 (PRD) · FR-4.1 (SRS)

### AC-001: Status badge berubah real-time
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** dashboard terbuka di browser dan perangkat Mochi terhubung ke jaringan yang sama  
**When** status perangkat berubah (misal: dari `idle` ke `listening`) melalui Edge Function `update-device-status`  
**Then**
- [ ] Badge status di header dashboard berubah sesuai state baru dalam **< 2 detik**
- [ ] Warna badge sesuai mapping: 🔵 Listening, 🔴 Muted, 🟡 Processing, 🟢 Idle
- [ ] Ikon berubah sesuai state (Mic, MicOff, Loader animasi, Circle)
- [ ] Tidak ada refresh halaman manual yang diperlukan

---

### AC-002: Deteksi perangkat offline
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** perangkat Mochi terakhir mengirim heartbeat > 30 detik yang lalu  
**When** dashboard melakukan pengecekan interval (setiap 10 detik)  
**Then**
- [ ] Badge berubah ke abu-abu (#6B7280) dengan label "Disconnected"
- [ ] Ikon berubah ke `WifiOff`
- [ ] Saat perangkat kembali mengirim heartbeat, badge kembali ke status aktif

---

### AC-003: Status badge tampil di semua halaman
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** pengguna berada di halaman manapun (`/`, `/meeting/live`, `/meeting/:id`)  
**When** status perangkat berubah  
**Then**
- [ ] Badge status di header/navigation berubah sesuai, tidak peduli halaman mana yang aktif

---

## 3. Feature: Meeting History & Overview
**Ref:** US-6 (PRD) · FR-4.2 (SRS)

### AC-010: Metric cards menampilkan data akurat
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** terdapat N meeting dengan status `completed` di database  
**When** pengguna membuka halaman `/`  
**Then**
- [ ] Card "Total Meetings" menampilkan jumlah meeting `completed`
- [ ] Card "Pending Tasks" menampilkan jumlah action items yang `is_completed = false`
- [ ] Card "Avg Duration" menampilkan rata-rata `duration_seconds` dalam format `MM min`

---

### AC-011: Meeting list tampil terurut
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** terdapat beberapa meeting di database  
**When** pengguna membuka halaman `/`  
**Then**
- [ ] Meeting ditampilkan dalam bentuk kartu/list
- [ ] Diurutkan dari yang terbaru (`started_at DESC`)
- [ ] Setiap kartu menampilkan: judul, tanggal, durasi, jumlah task (completed/total), jumlah decision, sentiment badge
- [ ] Klik kartu meeting → navigasi ke `/meeting/:id` yang benar

---

### AC-012: Search meeting berfungsi
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** terdapat meeting dengan judul "Sprint Planning" dan "Retrospective Q3"  
**When** pengguna mengetik "sprint" di search box  
**Then**
- [ ] Hanya meeting dengan judul/ringkasan yang mengandung "sprint" yang ditampilkan (case-insensitive)
- [ ] Filter diterapkan setelah debounce 300ms
- [ ] Menghapus teks pencarian → semua meeting muncul kembali

---

### AC-013: Empty state saat belum ada meeting
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** database kosong (belum ada meeting)  
**When** pengguna membuka halaman `/`  
**Then**
- [ ] Metric cards menampilkan nilai 0 / "0 min"
- [ ] Area meeting list menampilkan pesan empty state: *"Belum ada rapat yang direkam. Mulai rapat dari perangkat Mochi."*
- [ ] Tidak ada error di console

---

## 4. Feature: Live Session Monitor
**Ref:** US-2 (PRD) · FR-4.3 (SRS)

### AC-020: Timer countdown berjalan
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** ada meeting aktif dengan status `recording` dan `started_at` diketahui  
**When** pengguna membuka `/meeting/live`  
**Then**
- [ ] Timer menampilkan sisa waktu dalam format `MM:SS`
- [ ] Timer berkurang setiap 1 detik
- [ ] Saat sisa waktu ≤ 2 menit: teks berubah warna kuning (`#F59E0B`) dan berkedip halus
- [ ] Saat sisa waktu ≤ 0: teks berubah merah (`#EF4444`), label "OVERTIME +MM:SS" muncul
- [ ] Angka menggunakan `tabular-nums` agar lebar stabil (tidak loncat-loncat)

---

### AC-021: Audio activity indicator aktif saat listening
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** `device_status.state = 'listening'`  
**When** pengguna melihat halaman `/meeting/live`  
**Then**
- [ ] Equalizer bar (12 bar vertikal coral) menampilkan animasi naik-turun
- [ ] Saat state berubah ke `muted` atau `processing`, animasi berhenti dan bar menyusut ke posisi minimum

---

### AC-022: Live transcript streaming
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** meeting sedang recording dan backend mengirim transkrip parsial  
**When** field `meetings.transcript` di-UPDATE di database  
**Then**
- [ ] Teks transkrip baru muncul di container transcript
- [ ] Setiap baris memiliki timestamp relatif `[MM:SS]`
- [ ] Container auto-scroll ke bawah saat ada teks baru
- [ ] Scroll manual oleh user menghentikan auto-scroll
- [ ] Scroll kembali ke bawah → auto-scroll aktif lagi

---

### AC-023: End Meeting button
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** meeting sedang recording  
**When** pengguna klik "End Meeting"  
**Then**
- [ ] Dialog konfirmasi muncul: *"Akhiri rapat ini? Audio akan diproses oleh AI."*
- [ ] Klik "Batal" → dialog ditutup, tidak ada perubahan
- [ ] Klik "Konfirmasi" → tombol berubah disabled dengan spinner + label "Processing..."
- [ ] `meetings.status` berubah ke `processing` dan `device_status.state` ke `processing`
- [ ] Setelah AI selesai dan status menjadi `completed`, navigasi otomatis ke `/meeting/:id`

---

### AC-024: Halaman live tanpa meeting aktif
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** tidak ada meeting dengan status `recording`  
**When** pengguna membuka `/meeting/live`  
**Then**
- [ ] Halaman menampilkan pesan: *"Tidak ada rapat aktif. Mulai rapat dari perangkat Mochi."*
- [ ] Timer tidak ditampilkan
- [ ] Tombol "End Meeting" tidak ditampilkan atau disabled

---

## 5. Feature: Meeting Detail & AI Results
**Ref:** US-3 (PRD) · FR-4.4 (SRS)

### AC-030: Summary, decisions, dan action items tampil lengkap
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** meeting dengan status `completed` memiliki summary, 2 decisions, dan 3 action items  
**When** pengguna membuka `/meeting/:id`  
**Then**
- [ ] Card "Summary" menampilkan teks ringkasan lengkap
- [ ] Card "Key Decisions" menampilkan 2 item dengan ikon ✅
- [ ] Card "Action Items" menampilkan 3 item dengan checkbox, teks tugas, dan assignee chip
- [ ] Sentiment badge tampil (misal: "Produktif" hijau)
- [ ] Urgency badge tampil jika `urgency = 'Urgent'`
- [ ] Metadata header menampilkan: judul, tanggal, durasi

---

### AC-031: Skeleton loading saat AI masih memproses
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** meeting dengan status `processing` (summary masih NULL)  
**When** pengguna membuka `/meeting/:id`  
**Then**
- [ ] Card "Summary" menampilkan skeleton placeholder (animasi shimmer) dengan teks *"AI sedang memproses ringkasan..."*
- [ ] Saat Realtime menerima update `summary` berubah dari NULL ke teks, skeleton diganti konten dengan fade transition (300ms)
- [ ] Decisions dan Action Items juga muncul secara reaktif tanpa refresh

---

### AC-032: Full transcript accordion
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** meeting memiliki field `transcript` yang terisi  
**When** pengguna melihat halaman meeting detail  
**Then**
- [ ] Section "Full Transcript" ditampilkan dalam keadaan **collapsed** (hanya judul terlihat)
- [ ] Klik judul → konten transkrip expand dengan animasi
- [ ] Klik lagi → collapse kembali
- [ ] Jika `transcript` NULL → section tidak ditampilkan

---

### AC-033: Meeting detail untuk status cancelled/error
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** meeting dengan status `cancelled` dan summary berisi pesan error  
**When** pengguna membuka `/meeting/:id`  
**Then**
- [ ] Banner merah muncul di atas konten: *"Pemrosesan AI gagal: {pesan error}"*
- [ ] Sections Summary, Decisions, Action Items tetap ditampilkan (kosong atau dengan pesan "Tidak tersedia")
- [ ] Halaman tidak crash atau menampilkan error tidak terstruktur

---

## 6. Feature: Action Items Management
**Ref:** US-4 (PRD) · FR-4.4.3 (SRS)

### AC-040: Toggle complete action item
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** meeting detail terbuka dengan action item "Integrasi Stripe — Andi" yang belum selesai  
**When** pengguna klik checkbox pada item tersebut  
**Then**
- [ ] Checkbox langsung tercentang (optimistic update, tidak menunggu server)
- [ ] Teks tugas mendapat `line-through` dan opacity berkurang
- [ ] Assignee chip berubah dari coral ke gray
- [ ] Database ter-update: `is_completed = true`
- [ ] Refresh halaman → status tetap tercentang (persisten)

---

### AC-041: Rollback jika toggle gagal
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** koneksi internet terputus saat pengguna di halaman meeting detail  
**When** pengguna klik checkbox action item  
**Then**
- [ ] Checkbox tercentang sesaat (optimistic)
- [ ] Setelah request timeout/gagal: checkbox kembali ke state semula (rollback)
- [ ] Toast merah muncul: *"Gagal menyimpan perubahan. Coba lagi."*

---

### AC-042: Tambah action item baru
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** pengguna berada di halaman meeting detail  
**When** klik tombol "+ Add task"  
**Then**
- [ ] Inline form muncul dengan 2 field: Task (text, required) dan Assignee (text, default "Unassigned")
- [ ] Field task memiliki focus otomatis
- [ ] Submit (Enter atau klik tombol) dengan task valid (min 3 karakter) → item baru muncul di list
- [ ] Form di-reset dan tetap terbuka untuk input berikutnya
- [ ] Submit dengan task kosong atau < 3 karakter → tampilkan validasi error inline
- [ ] Database ter-update: row baru di `action_items`

---

### AC-043: Edit action item inline
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** action item "Update API docs — Budi" tampil di list  
**When** pengguna klik teks "Update API docs"  
**Then**
- [ ] Teks berubah menjadi `<input>` berisi "Update API docs" dengan focus ring accent
- [ ] User mengetik perubahan → tekan Enter atau blur → teks tersimpan ke database
- [ ] Tekan Escape → perubahan dibatalkan, kembali ke teks awal
- [ ] Klik nama assignee → proses yang sama untuk edit assignee

---

### AC-044: Realtime sync action items
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** 2 browser tab membuka meeting detail yang sama  
**When** Tab A mencentang sebuah action item  
**Then**
- [ ] Tab B menampilkan perubahan yang sama tanpa refresh (via Supabase Realtime)
- [ ] Tidak ada duplikasi atau race condition yang terlihat

---

## 7. Feature: Export & Sharing
**Ref:** US-5 (PRD) · FR-4.5 (SRS)

### AC-050: Copy to Clipboard
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** meeting detail lengkap (summary, 2 decisions, 3 action items)  
**When** pengguna klik tombol Copy (ikon clipboard)  
**Then**
- [ ] Toast hijau muncul: *"Tersalin ke clipboard!"* selama 3 detik
- [ ] Paste di text editor → teks terformat rapi:
  ```
  📋 MOCHI — Ringkasan Rapat
  ================================
  {judul}
  {tanggal} · {durasi} menit

  📝 Ringkasan
  {summary}

  ✅ Keputusan
  - {decision_1}
  - {decision_2}

  📌 Action Items
  - [ ] {task_1} — {assignee_1}
  - [x] {task_2} — {assignee_2}
  ```
- [ ] Format plain text (bukan HTML)

---

### AC-051: Copy clipboard fallback
| Field | Value |
|---|---|
| **Priority** | P2 |
| **Status** | ⬜ Untested |

**Given** browser tidak mendukung `navigator.clipboard` (HTTP non-secure context)  
**When** pengguna klik tombol Copy  
**Then**
- [ ] Fallback menggunakan hidden `<textarea>` + `document.execCommand('copy')`
- [ ] Jika fallback juga gagal: toast *"Tidak dapat menyalin. Silakan salin manual."*

---

### AC-052: Export Markdown
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** meeting detail lengkap  
**When** pengguna klik tombol Export Markdown (ikon download)  
**Then**
- [ ] File `.md` terdownload otomatis
- [ ] Filename: `mochi-{title-slug}-{YYYY-MM-DD}.md`
- [ ] Konten berformat Markdown valid: `#` heading, `- [ ]` checklist, metadata di atas
- [ ] Toast muncul: *"File Markdown berhasil diunduh"*

---

### AC-053: Export PDF
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** meeting detail lengkap  
**When** pengguna klik tombol Export PDF (ikon dokumen)  
**Then**
- [ ] Dialog print browser muncul (`window.print()`)
- [ ] Preview cetak menunjukkan:
  - [ ] Navigasi, sidebar, footer, tombol export TERSEMBUNYI
  - [ ] Transcript accordion ter-expand otomatis
  - [ ] Warna dioptimalkan untuk cetak (hitam-putih friendly)
  - [ ] Margin 20mm, ukuran A4
- [ ] Tidak ada proses server-side (Puppeteer/Headless Chrome)

---

## 8. Feature: Demo Mode
**Ref:** US-7 (PRD) · FR-4.6 (SRS)

### AC-060: Aktivasi Demo Mode via URL
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** dashboard dalam kondisi normal  
**When** pengguna menambahkan `?demo=true` di URL dan reload  
**Then**
- [ ] Badge "DEMO" berwarna kuning muncul di pojok kiri bawah (fixed position)
- [ ] Data meeting simulasi muncul (minimal 3 meeting lengkap)
- [ ] Tidak ada request ke Supabase (semua data dari JSON statis)
- [ ] Metric cards menampilkan angka dari data demo

---

### AC-061: Aktivasi Demo Mode via keyboard
| Field | Value |
|---|---|
| **Priority** | P2 |
| **Status** | ⬜ Untested |

**Given** dashboard dalam kondisi normal  
**When** pengguna menekan `Ctrl+Shift+D`  
**Then**
- [ ] Demo Mode aktif (badge muncul, data berubah ke simulasi)
- [ ] Menekan `Ctrl+Shift+D` lagi → Demo Mode nonaktif, data kembali dari Supabase

---

### AC-062: Demo Mode live session simulasi
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** Demo Mode aktif  
**When** pengguna buka `/meeting/live`  
**Then**
- [ ] Timer countdown berjalan mundur dari durasi penuh
- [ ] Transkrip muncul satu per satu setiap 2–4 detik (simulasi streaming)
- [ ] Audio activity indicator aktif (animasi equalizer)
- [ ] Status badge menunjukkan "Listening" biru
- [ ] Tombol "End Meeting" berfungsi → simulasi transition ke "Processing" → "Completed"

---

### AC-063: Demo Mode berfungsi tanpa internet
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** koneksi internet dimatikan / WiFi diputus  
**When** pengguna membuka dashboard dengan `?demo=true`  
**Then**
- [ ] Semua halaman tetap berfungsi (data dari JSON statis bundled dalam app)
- [ ] Navigasi antar halaman lancar
- [ ] Tidak ada error di console terkait failed fetch/WebSocket
- [ ] Action item checkbox tetap bisa diklik (state lokal)

---

## 9. Feature: Responsive Design
**Ref:** UI-02 (SRS) · §6.4 (DESIGN.md)

### AC-070: Layout desktop (> 1024px)
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** browser window width ≥ 1024px  
**When** pengguna membuka halaman `/`  
**Then**
- [ ] Metric cards ditampilkan dalam 3 kolom sejajar
- [ ] Content cards ditampilkan dalam grid multi-kolom
- [ ] Navigation bar horizontal di atas
- [ ] Whitespace cukup, tidak ada elemen yang saling tabrakan

---

### AC-071: Layout tablet (640px – 1024px)
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** browser window width antara 640px – 1024px  
**When** pengguna membuka halaman `/`  
**Then**
- [ ] Metric cards ditampilkan dalam 2 kolom
- [ ] Content cards stack vertikal
- [ ] Navigasi tetap di atas (bisa collapse ke hamburger)

---

### AC-072: Layout mobile (< 640px)
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** browser window width < 640px (simulasi smartphone 375px)  
**When** pengguna membuka halaman manapun  
**Then**
- [ ] Semua elemen stack vertikal (single column)
- [ ] Metric cards full-width, stack vertikal
- [ ] Bottom navigation bar muncul (Home, Live, History) dengan touch target minimal 44px
- [ ] Top navigation disederhanakan (logo + search icon saja)
- [ ] Meeting cards full-width dengan padding cukup
- [ ] Tombol dan link cukup besar untuk tap jari (min 44×44px)

---

### AC-073: Live session responsive di mobile
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** browser di viewport 375px  
**When** pengguna membuka `/meeting/live`  
**Then**
- [ ] Timer tetap terbaca jelas (font size ≥ 36px)
- [ ] Equalizer bar dan transcript container full-width
- [ ] Tombol "End Meeting" full-width dan mudah dijangkau (di bawah layar)
- [ ] Tidak ada horizontal scroll

---

## 10. Feature: Visual & Design Compliance
**Ref:** §3–8 (DESIGN.md)

### AC-080: Color palette sesuai design tokens
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** dashboard terbuka  
**When** inspeksi visual dilakukan  
**Then**
- [ ] Background halaman menggunakan `#F5F3EF` (warm cream)
- [ ] Card surfaces menggunakan `#FFFFFF` (putih bersih)
- [ ] Aksen (tombol primer, link, badge aktif) menggunakan `#E8654A` (coral)
- [ ] Warna status badge konsisten dengan mapping di DESIGN.md §3.2

---

### AC-081: Typography sesuai spesifikasi
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** dashboard terbuka  
**When** inspeksi font dilakukan via DevTools  
**Then**
- [ ] Font yang terload adalah **Inter** (Google Fonts)
- [ ] Body text 14px, card title 16px, page heading 24px, hero stat 32px
- [ ] Tidak ada font default browser (Times New Roman, Arial) yang terlihat

---

### AC-082: Card styling konsisten
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** halaman `/` dan `/meeting/:id` terbuka  
**When** inspeksi visual dilakukan  
**Then**
- [ ] Semua card memiliki `border-radius: 16px`
- [ ] Semua card memiliki shadow halus (`0 1px 2px rgba(0,0,0,0.04)`)
- [ ] Hover state card: shadow meningkat + subtle translateY
- [ ] Padding internal card konsisten (24px desktop, 16px mobile)

---

### AC-083: Micro-interactions dan animasi
| Field | Value |
|---|---|
| **Priority** | P2 |
| **Status** | ⬜ Untested |

**Given** pengguna berinteraksi dengan dashboard  
**When** berbagai aksi dilakukan  
**Then**
- [ ] Hover card: shadow + translateY transition (200ms ease)
- [ ] Checkbox toggle: checkmark scale animasi (150ms)
- [ ] Task strikethrough: line grows dari kiri ke kanan (300ms)
- [ ] Toast: slide up + fade in (300ms), auto-dismiss 3 detik
- [ ] Status badge "Listening": dot pulse animation (2s loop)
- [ ] Page navigation: content fade in (200ms)

---

## 11. Feature: Performance
**Ref:** NFR §5.1 (SRS)

### AC-090: Core Web Vitals targets
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** dashboard di-deploy ke Vercel/Netlify  
**When** diukur menggunakan Lighthouse (Chrome DevTools) pada koneksi 4G  
**Then**
- [ ] **FCP** (First Contentful Paint) < 1.2 detik
- [ ] **LCP** (Largest Contentful Paint) < 2.0 detik
- [ ] **CLS** (Cumulative Layout Shift) < 0.05
- [ ] **TTI** (Time to Interactive) < 2.5 detik

---

### AC-091: Tidak ada error console dalam operasi normal
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** DevTools console terbuka  
**When** pengguna menjalankan seluruh flow: buka `/` → klik meeting → edit action item → export → buka live → kembali ke `/`  
**Then**
- [ ] **Nol** error merah di console
- [ ] Warning boleh ada (misal React strict mode double render), tapi tidak boleh ada unhandled promise rejection atau TypeError

---

## 12. Feature: Error Handling
**Ref:** §10 (SRS)

### AC-100: Realtime disconnect recovery
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** dashboard terbuka dan Realtime aktif  
**When** koneksi internet terputus sesaat (simulasi dengan DevTools Network offline toggle)  
**Then**
- [ ] Banner kuning muncul di atas layar: *"Koneksi terputus. Mencoba menyambung ulang..."*
- [ ] Data yang sudah dimuat tetap terlihat (tidak hilang)
- [ ] Saat koneksi kembali: banner menghilang, Realtime reconnect otomatis, data terbaru dimuat

---

### AC-101: Network error saat fetch data
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** Supabase tidak dapat dijangkau (timeout)  
**When** pengguna membuka halaman `/` atau `/meeting/:id`  
**Then**
- [ ] Toast merah muncul: *"Gagal terhubung ke server. Periksa koneksi internet."*
- [ ] Halaman menampilkan empty state atau data dari cache sebelumnya (jika ada)
- [ ] Tidak ada unhandled exception atau white screen of death

---

## 13. Feature: Edge Functions (Backend)
**Ref:** §8 (SRS)

### AC-110: Edge Function `ingest-audio` sukses
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** meeting dengan status `processing` ada di database  
**When** Edge Function `ingest-audio` dipanggil dengan audio valid (WAV 16kHz 16-bit mono, durasi > 5 detik)  
**Then**
- [ ] Groq Whisper menghasilkan transkrip teks
- [ ] Groq Llama 3 menghasilkan JSON dengan summary, sentiment, urgency, decisions, action_items
- [ ] `meetings.status` berubah ke `completed`
- [ ] `meetings.summary` terisi (bukan NULL, bukan kosong)
- [ ] `meetings.transcript` terisi
- [ ] `action_items` ter-insert sesuai jumlah yang diekstrak LLM
- [ ] `decisions` ter-insert sesuai jumlah yang diekstrak LLM
- [ ] `device_status.state` kembali ke `idle`
- [ ] Response HTTP 200 dengan `{ "status": "completed" }`

---

### AC-111: Edge Function `ingest-audio` error handling
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** Edge Function `ingest-audio` dipanggil  
**When** Groq API mengembalikan error (timeout, rate limit, 500)  
**Then**
- [ ] `meetings.status` diubah ke `cancelled`
- [ ] `meetings.summary` diisi pesan error deskriptif: *"Pemrosesan AI gagal: {error_message}."*
- [ ] `device_status.state` kembali ke `idle`
- [ ] Response HTTP 200 (graceful) dengan `{ "status": "error", "message": "..." }`
- [ ] Error di-log ke Supabase Edge Function logs

---

### AC-112: Edge Function `update-device-status`
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** perangkat Mochi mengirim POST ke `/functions/v1/update-device-status`  
**When** body berisi `{ "state": "listening", "wifi_rssi": -45 }`  
**Then**
- [ ] Row `device_status` ter-UPDATE: `state = 'listening'`, `wifi_rssi = -45`, `is_online = true`, `updated_at = NOW()`
- [ ] Supabase Realtime meneruskan perubahan ke semua browser client yang subscribe
- [ ] Response HTTP 200 dengan `{ "status": "ok" }`

---

## 14. Feature: Infrastructure & Cost
**Ref:** §5.4-5.6 (SRS) · §11 (PRD)

### AC-120: Zero cost deployment
| Field | Value |
|---|---|
| **Priority** | P0 |
| **Status** | ⬜ Untested |

**Given** seluruh sistem ter-deploy  
**When** digunakan untuk demo PjBL (< 50 meeting, < 5 concurrent users)  
**Then**
- [ ] Vercel/Netlify billing dashboard: **$0**
- [ ] Supabase billing dashboard: **$0** (dalam batas free tier)
- [ ] Groq API usage: **$0** (dalam batas free tier)

---

### AC-121: Supabase RLS policies berfungsi
| Field | Value |
|---|---|
| **Priority** | P1 |
| **Status** | ⬜ Untested |

**Given** RLS enabled pada semua tabel  
**When** frontend (dengan Anon Key) mencoba operasi berikut  
**Then**
- [ ] SELECT pada semua tabel: **ALLOWED**
- [ ] INSERT pada `action_items`: **ALLOWED**
- [ ] UPDATE pada `action_items`: **ALLOWED**
- [ ] INSERT/UPDATE pada `meetings`: **DENIED** (hanya via Edge Function Service Role)
- [ ] INSERT/UPDATE pada `device_status`: **DENIED** (hanya via Edge Function Service Role)
- [ ] INSERT pada `decisions`: **DENIED** (hanya via Edge Function Service Role)

---

## 15. Ringkasan Checklist per Prioritas

### P0 — Wajib Lulus (Blocking Release)

| ID | Kriteria | Status |
|---|---|---|
| AC-001 | Status badge berubah real-time (< 2 detik) | ⬜ |
| AC-010 | Metric cards menampilkan data akurat | ⬜ |
| AC-011 | Meeting list tampil terurut | ⬜ |
| AC-020 | Timer countdown berjalan (termasuk overtime) | ⬜ |
| AC-022 | Live transcript streaming | ⬜ |
| AC-023 | End Meeting button + konfirmasi + transition | ⬜ |
| AC-030 | Summary, decisions, action items tampil lengkap | ⬜ |
| AC-040 | Toggle complete action item (persisten) | ⬜ |
| AC-042 | Tambah action item baru | ⬜ |
| AC-050 | Copy to clipboard terformat rapi | ⬜ |
| AC-052 | Export Markdown | ⬜ |
| AC-053 | Export PDF via print | ⬜ |
| AC-060 | Demo Mode via URL parameter | ⬜ |
| AC-062 | Demo Mode live session simulasi | ⬜ |
| AC-063 | Demo Mode tanpa internet | ⬜ |
| AC-070 | Layout desktop | ⬜ |
| AC-072 | Layout mobile | ⬜ |
| AC-091 | Nol error console dalam operasi normal | ⬜ |
| AC-110 | Edge Function ingest-audio sukses | ⬜ |
| AC-112 | Edge Function update-device-status | ⬜ |
| AC-120 | Zero cost deployment | ⬜ |

**Total P0: 21 kriteria**

### P1 — Penting

| ID | Kriteria | Status |
|---|---|---|
| AC-002 | Deteksi device offline (30s timeout) | ⬜ |
| AC-003 | Status badge di semua halaman | ⬜ |
| AC-012 | Search meeting | ⬜ |
| AC-013 | Empty state | ⬜ |
| AC-021 | Audio activity indicator | ⬜ |
| AC-024 | Live tanpa meeting aktif | ⬜ |
| AC-031 | Skeleton loading saat AI processing | ⬜ |
| AC-032 | Transcript accordion | ⬜ |
| AC-033 | Meeting detail cancelled/error | ⬜ |
| AC-041 | Rollback jika toggle gagal | ⬜ |
| AC-043 | Edit action item inline | ⬜ |
| AC-044 | Realtime sync action items antar tab | ⬜ |
| AC-071 | Layout tablet | ⬜ |
| AC-073 | Live session mobile | ⬜ |
| AC-080 | Color palette sesuai design tokens | ⬜ |
| AC-081 | Typography Inter sesuai scale | ⬜ |
| AC-082 | Card styling konsisten | ⬜ |
| AC-090 | Core Web Vitals targets | ⬜ |
| AC-100 | Realtime disconnect recovery | ⬜ |
| AC-101 | Network error handling | ⬜ |
| AC-111 | Edge Function error handling | ⬜ |
| AC-121 | RLS policies berfungsi | ⬜ |

**Total P1: 22 kriteria**

### P2 — Nilai Tambah

| ID | Kriteria | Status |
|---|---|---|
| AC-051 | Copy clipboard fallback | ⬜ |
| AC-061 | Demo Mode via keyboard shortcut | ⬜ |
| AC-083 | Micro-interactions dan animasi | ⬜ |

**Total P2: 3 kriteria**

---

**Grand Total: 46 Acceptance Criteria**
- P0: 21 (wajib 100% lulus)
- P1: 22 (target 90%+ lulus)
- P2: 3 (bonus)

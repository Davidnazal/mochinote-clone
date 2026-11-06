# Design Document
# Mochi Web Dashboard — Visual Design Specification

| Field | Value |
|---|---|
| **Project** | Ambient Meeting & Standup Assistant — "Mochi" |
| **Document Scope** | Visual Design, Layout, Component Library, Interaction Patterns |
| **Related Documents** | [PRD.md](file:///home/aniiporangbaik/development/projects/IoT/PRD.md) · [SRS.md](file:///home/aniiporangbaik/development/projects/IoT/SRS.md) |
| **Version** | 1.0.0 |
| **Date** | 18 September 2026 |

---

## 1. Design Philosophy

Desain Mochi Dashboard mengadopsi sistem desain resmi Google Stitch: **"Ambient Hardware Companion"** (Project ID: `4998735605480099342`). Antarmuka bernuansa dark ambient modern (`#0d141d`) dengan perpaduan aksen indigo/periwinkle (`#c0c1ff`), aksen biru telemetry (`#adc6ff`), amber peringatan (`#ffb95f`), dan kartu-kartu kontras tinggi (`#192029` hingga `#2e353f`).

Filosofi ini dipilih karena:
- **Mochi adalah pendamping hardware fisik IoT (ESP32-S3)**: Nuansa gelap dengan aksen LED NeoPixel dan cermin display bulat GC9A01 memberikan pengalaman visual terintegrasi antara robot fisik di meja rapat dan layar monitor browser.
- **Hierarki Informasi Akurat**: Tipografi Inter yang tajam dipadukan dengan JetBrains Mono untuk metrik telemetri audio & timer.
- **Konsistensi Visual Antarmuka**: Seluruh layout disinkronkan secara 1:1 dari mockup desain Stitch (`stitch/01_overview.html`, `stitch/02_meeting_detail.html`, `stitch/03_live_session.html`).

---

## 2. Design Reference

Dashboard ini terinspirasi dari gaya *Financial Dashboard UI* berikut:

![Design Reference — Financial Dashboard yang menjadi inspirasi utama. Perhatikan: background krem hangat, kartu rounded, warna aksen coral/terracotta, tipografi bersih, layout grid card-based, dan penggunaan whitespace yang luas.](/home/aniiporangbaik/.gemini/antigravity-ide/brain/2f98a36a-bbe7-4a32-8f1e-6e7974d4cc42/design_reference.jpg)

**Elemen kunci yang diadopsi:**

| Elemen dari Referensi | Adaptasi untuk Mochi |
|---|---|
| Background krem hangat `#F5F3EF` | Dipertahankan — menjadi background utama seluruh dashboard |
| Aksen coral/terracotta pada tombol & chart | Digunakan untuk tombol primer, badge, chart sparkline, dan status indicator |
| Card-based layout dengan rounded corners 16px | Semua konten dibungkus dalam kartu putih bersih dengan shadow halus |
| Tanggal + greeting di area hero | Diadaptasi: tanggal hari ini + greeting + tombol "Show my Meetings" |
| Metric cards baris atas (balance, income) | Menjadi: Total Meetings, Pending Tasks, Avg Duration |
| Activity Manager dengan filter tags | Menjadi: Meeting History list dengan search + sentiment tags |
| Large stat numbers (typography hierarchy) | Angka metrik besar (32px) untuk hero stat di setiap card |

---

## 3. Color System

### 3.1 Core Palette

| Token | Hex | Preview | Usage |
|---|---|---|---|
| `--bg-base` | `#F5F3EF` | 🟫 | Background utama halaman |
| `--bg-card` | `#FFFFFF` | ⬜ | Surface kartu dan panel |
| `--bg-card-hover` | `#FAF8F5` | 🔲 | Hover state kartu meeting |
| `--text-primary` | `#1A1A1A` | ⬛ | Heading, angka metrik, body text |
| `--text-secondary` | `#6B7280` | 🔘 | Label, timestamp, meta info |
| `--text-tertiary` | `#9CA3AF` | ⚪ | Placeholder, disabled text |
| `--border` | `#E5E2DC` | 🔳 | Border kartu, separator garis |
| `--accent` | `#E8654A` | 🟠 | Tombol primer, badge aktif, sparkline chart, link |
| `--accent-hover` | `#D4553B` | 🟤 | Hover state tombol primer |
| `--accent-light` | `#FDEEE9` | 🟡 | Background pill badge sentiment |

### 3.2 Status Colors (Sinkron dengan LED NeoPixel Robot)

| Status | Hex | Dot | Usage |
|---|---|---|---|
| `--status-listening` | `#3B82F6` | 🔵 | Mikrofon aktif merekam |
| `--status-muted` | `#EF4444` | 🔴 | Mikrofon dimatikan via hardware |
| `--status-processing` | `#F59E0B` | 🟡 | AI sedang memproses transkripsi |
| `--status-idle` | `#10B981` | 🟢 | Perangkat siaga / rapat selesai |
| `--status-disconnected` | `#6B7280` | ⚫ | Perangkat tidak terjangkau |

### 3.3 Semantic Colors

| Token | Hex | Usage |
|---|---|---|
| `--success` | `#10B981` | Checkbox completed, toast sukses |
| `--warning` | `#F59E0B` | Timer warning (< 2 menit), banner reconnect |
| `--error` | `#EF4444` | Toast error, badge "Urgent", timer overtime |
| `--info` | `#3B82F6` | Link, info tooltip |

---

## 4. Typography

**Font Family:** [Inter](https://fonts.google.com/specimen/Inter) (Google Fonts)

```css
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
```

### 4.1 Type Scale

| Token | Size | Weight | Line Height | Usage |
|---|---|---|---|---|
| `--text-hero` | 32px | 700 (Bold) | 1.2 | Angka metrik besar di card (Total: **23**) |
| `--text-h1` | 24px | 700 (Bold) | 1.3 | Judul halaman ("Sprint Planning Review") |
| `--text-h2` | 18px | 600 (Semi) | 1.4 | Judul section dalam card ("Summary", "Action Items") |
| `--text-h3` | 16px | 600 (Semi) | 1.4 | Judul card, nama meeting di list |
| `--text-body` | 14px | 400 (Regular) | 1.6 | Body text, paragraph, transkrip |
| `--text-small` | 12px | 500 (Medium) | 1.5 | Timestamp, meta info, badge label |
| `--text-tiny` | 11px | 500 (Medium) | 1.4 | Badge kecil, caption, footer |

### 4.2 Typography Rules
- **Heading** selalu menggunakan `--text-primary` (#1A1A1A).
- **Body/paragraph** menggunakan `--text-primary` dengan opacity penuh.
- **Label dan metadata** (tanggal, durasi, "3 tasks · 2 decisions") menggunakan `--text-secondary`.
- **Placeholder dan disabled** menggunakan `--text-tertiary`.
- **Tidak ada** font kedua. Semua elemen menggunakan Inter.

---

## 5. Spacing & Layout

### 5.1 Spacing Scale (8px base grid)

| Token | Value | Usage |
|---|---|---|
| `--space-1` | 4px | Jarak antar ikon kecil, padding badge inline |
| `--space-2` | 8px | Jarak antar elemen dalam satu baris |
| `--space-3` | 12px | Gap antar item list |
| `--space-4` | 16px | Padding kartu mobile, gap antar section kecil |
| `--space-5` | 20px | Padding kartu tablet |
| `--space-6` | 24px | Padding kartu desktop, gap antar card baris |
| `--space-8` | 32px | Gap antar section besar (Summary → Decisions → Actions) |
| `--space-10` | 40px | Margin top halaman, jarak hero ke konten |

### 5.2 Border Radius

| Token | Value | Usage |
|---|---|---|
| `--radius-sm` | 8px | Badge, tag, input field |
| `--radius-md` | 12px | Tombol, small card |
| `--radius-lg` | 16px | Card utama (meeting card, metric card, section card) |
| `--radius-xl` | 24px | Pill button ("Show my Meetings →"), large badge |
| `--radius-full` | 9999px | Avatar bulat, dot indicator |

### 5.3 Shadow

| Token | Value | Usage |
|---|---|---|
| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.04)` | Card resting state |
| `--shadow-md` | `0 4px 12px rgba(0,0,0,0.06)` | Card hover state, dropdown |
| `--shadow-lg` | `0 8px 24px rgba(0,0,0,0.08)` | Modal, toast |

---

## 6. Page Mockups

### 6.1 Dashboard Overview (`/`)

![Dashboard Overview — Halaman utama menampilkan greeting, metric cards (Total Meetings, Pending Tasks, Avg Duration), status perangkat Mochi, meeting analytics, activity manager, dan pending tasks.](/home/aniiporangbaik/.gemini/antigravity-ide/brain/2f98a36a-bbe7-4a32-8f1e-6e7974d4cc42/mochi_dashboard_overview_1789706594045.jpg)

**Breakdown layout:**

```
┌─────────────────────────────────────────────────────────────┐
│  NAVIGATION BAR (sticky top)                                │
│  ☰  🤖 Mochi Dashboard              👤 User   🔍 Search    │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  HERO SECTION                                               │
│  ┌─────────────────────┐    ┌────────────────────────────┐  │
│  │ 📅 18 Sep 2026      │    │ Hey, Need help? 👋         │  │
│  │ Thu, September      │    │ Just ask me anything! 🎤   │  │
│  │ [Show my Meetings →]│    │                            │  │
│  └─────────────────────┘    └────────────────────────────┘  │
│                                                             │
│  METRIC CARDS ROW (3 kolom)                                 │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────────┐    │
│  │ Device Status │ │ Total        │ │ Activity         │    │
│  │ Mochi-01     │ │ Meetings     │ │ 13 Days          │    │
│  │ 🔵 Listening │ │ 23           │ │ 36% Growth       │    │
│  │ Connected    │ │ ~~sparkline~~│ │ ~~area chart~~   │    │
│  └──────────────┘ └──────────────┘ └──────────────────┘    │
│                                                             │
│  CONTENT ROW (3 kolom)                                      │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────────┐    │
│  │ Meeting      │ │ Activity     │ │ Pending          │    │
│  │ Analytics    │ │ Manager      │ │ Tasks            │    │
│  │ ~~circles~~ │ │ 🔍 Search    │ │ 20 completed     │    │
│  │ 14 meetings │ │ 12 Items     │ │ 40% rate         │    │
│  └──────────────┘ └──────────────┘ └──────────────────┘    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**Catatan implementasi:**
- Navigation bar `sticky` di atas (height: 64px), background `--bg-base` dengan border-bottom `--border`.
- Hero section menggunakan grid 2 kolom: kiri tanggal + CTA, kanan greeting.
- Metric cards menggunakan CSS Grid `grid-template-columns: repeat(3, 1fr)` dengan gap `--space-6`.
- Sparkline charts di metric card menggunakan SVG path sederhana atau library ringan (`recharts` mini).

---

### 6.2 Live Session (`/meeting/live`)

![Live Session — Halaman monitoring rapat aktif menampilkan timer countdown besar di tengah dengan ring coral, audio activity equalizer bars, live transcript streaming, dan tombol End Meeting.](/home/aniiporangbaik/.gemini/antigravity-ide/brain/2f98a36a-bbe7-4a32-8f1e-6e7974d4cc42/mochi_live_session_1789706620946.jpg)

**Breakdown layout:**

```
┌─────────────────────────────────────────────────────────────┐
│  ← Back to Dashboard                    🔵 LISTENING        │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│                 ┌─────────────────────┐                     │
│                 │    ╭──────────╮     │                     │
│                 │    │  12:34   │     │  ← Timer hero       │
│                 │    │remaining │     │     coral ring       │
│                 │    ╰──────────╯     │     around card      │
│                 └─────────────────────┘                     │
│                                                             │
│           ┌────────────────────────────────┐                │
│           │ ▌▌▌▐▌▌▐▐▐▌▌▐▌▐▐▌▌▌▐▐▐▐▌▌▐▌   │  ← Equalizer   │
│           │          Audio Activity        │    bars coral   │
│           └────────────────────────────────┘                │
│                                                             │
│           ┌────────────────────────────────┐                │
│           │ Live Transcript                │                │
│           │                                │                │
│           │ [00:23] Oke, jadi kemarin...   │                │
│           │ [00:45] Sip, berarti tinggal...│                │
│           │ [01:02] Untuk deadline-nya...  │                │
│           │ █ listening...                 │  ← Blinking    │
│           └────────────────────────────────┘    cursor      │
│                                                             │
│              ┌──────────────────────┐                       │
│              │   🛑 End Meeting     │  ← Coral button       │
│              └──────────────────────┘                       │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**Catatan implementasi:**
- Layout single-column centered (`max-width: 640px`, `margin: 0 auto`).
- Timer menggunakan font `--text-hero` diperbesar ke **48px** atau lebih, `font-variant-numeric: tabular-nums` agar lebar angka stabil.
- Ring coral di sekitar timer: menggunakan SVG `<circle>` dengan `stroke-dasharray` yang animasi sesuai progress waktu.
- Equalizer bars: 12 `<div>` vertikal, height random via CSS `@keyframes` dengan `animation-delay` berbeda per bar.
- Transcript container: `overflow-y: auto`, `max-height: 300px`, auto-scroll ke bawah.
- Tombol End Meeting: `background: --accent`, `color: white`, `border-radius: --radius-xl`, width 240px centered.

---

### 6.3 Meeting Detail (`/meeting/:id`)

![Meeting Detail — Halaman detail rapat menampilkan judul, metadata, badge sentiment, card Summary, Key Decisions, Action Items dengan checkbox interaktif dan assignee chip, tombol Add task, dan accordion Full Transcript.](/home/aniiporangbaik/.gemini/antigravity-ide/brain/2f98a36a-bbe7-4a32-8f1e-6e7974d4cc42/mochi_meeting_detail_1789706652770.jpg)

**Breakdown layout:**

```
┌─────────────────────────────────────────────────────────────┐
│  ← Back    Sprint Planning Review    📋 ⬇ 📄               │
│            Sep 17, 2026 · 23 min · (Produktif)              │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌───────────────────────────────────────────────────┐      │
│  │ Summary                                           │      │
│  │                                                   │      │
│  │ Tim membahas progres integrasi API pembayaran.    │      │
│  │ Backend sudah selesai, tinggal frontend. Target   │      │
│  │ deployment hari Jumat disepakati bersama.         │      │
│  └───────────────────────────────────────────────────┘      │
│                                                             │
│  ┌───────────────────────────────────────────────────┐      │
│  │ Key Decisions                                     │      │
│  │                                                   │      │
│  │ ✅ Deployment ke staging hari Kamis               │      │
│  │ ✅ Gunakan Stripe untuk payment gateway           │      │
│  └───────────────────────────────────────────────────┘      │
│                                                             │
│  ┌───────────────────────────────────────────────────┐      │
│  │ Action Items                                      │      │
│  │                                                   │      │
│  │ ☐ Integrasi Stripe checkout — [Andi]             │      │
│  │ ☐ Update API docs — [Budi]                       │      │
│  │ ☑̶ ̶S̶e̶t̶u̶p̶ ̶s̶t̶a̶g̶i̶n̶g̶ ̶s̶e̶r̶v̶e̶r̶ — Citra              │      │
│  │                                                   │      │
│  │ [ + Add task ]                                    │      │
│  └───────────────────────────────────────────────────┘      │
│                                                             │
│  ┌───────────────────────────────────────────────────┐      │
│  │ ▸ Full Transcript                                 │      │
│  └───────────────────────────────────────────────────┘      │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**Catatan implementasi:**
- Layout single-column centered (`max-width: 720px`).
- Export icons (📋 ⬇ 📄) menggunakan `IconButton` dari shadcn/ui, size 36px, rounded, background `--bg-card` dengan border.
- Sentiment badge ("Produktif"): `background: --accent-light`, `color: --accent`, `border-radius: --radius-sm`, font `--text-small`.
- Assignee chip: `background: --accent`, `color: white`, `border-radius: --radius-sm`, `padding: 2px 8px`, font `--text-small`.
- Completed action item: teks `text-decoration: line-through`, `opacity: 0.5`.
- "+ Add task" button: `border: 1px dashed --border`, `color: --text-secondary`, hover menjadi `border-color: --accent`.

---

### 6.4 Mobile Responsive View (< 640px)

![Mobile Responsive — Tampilan mobile single-column dengan metric cards stack vertikal, device status compact, meeting history cards full-width, dan bottom navigation bar (Home, Live, History).](/home/aniiporangbaik/.gemini/antigravity-ide/brain/2f98a36a-bbe7-4a32-8f1e-6e7974d4cc42/mochi_mobile_view_1789706681635.jpg)

**Adaptasi mobile:**

| Desktop Element | Mobile Adaptation |
|---|---|
| Sidebar/top navigation | Bottom tab bar (3 tabs: Home, Live, History) |
| 3-column metric cards | Stack vertikal, full-width per card |
| 3-column content row | Stack vertikal |
| Hero greeting kanan | Di atas metric cards, simplified |
| Search bar di navigation | Dipindah ke bawah greeting |
| Export icon buttons | Full-width button row di bawah header |
| Timer di Live Session | Tetap centered, ukuran timer font dikurangi ke 36px |

**Bottom Navigation Bar:**
```css
.bottom-nav {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  height: 56px;
  background: #FFFFFF;
  border-top: 1px solid var(--border);
  display: flex;
  justify-content: space-around;
  align-items: center;
  z-index: 50;
}
```

---

## 7. Component Library

### 7.1 Status Badge

```
┌─────────────────┐
│ ● Listening     │   ← dot (8px circle) + label text
└─────────────────┘
```

| Prop | Type | Values |
|---|---|---|
| `status` | enum | `'listening'`, `'muted'`, `'processing'`, `'idle'`, `'disconnected'` |
| `size` | enum | `'sm'` (24px height), `'md'` (28px height) |

**Styling:**
- Container: `display: inline-flex`, `align-items: center`, `gap: 6px`, `padding: 4px 12px`, `border-radius: 9999px`.
- Background: status color at 10% opacity.
- Dot: `width: 8px`, `height: 8px`, `border-radius: 50%`, background solid status color.
- Saat `status = 'listening'`: dot memiliki `animation: pulse 2s ease-in-out infinite`.
- Saat `status = 'processing'`: dot diganti ikon `Loader2` (Lucide) dengan `animation: spin 1s linear infinite`.

---

### 7.2 Metric Card

```
┌─────────────────────────┐
│ Total Meetings           │
│                          │
│       23        ~~📈~~  │   ← hero number + sparkline
│                          │
└─────────────────────────┘
```

| Prop | Type | Description |
|---|---|---|
| `label` | string | "Total Meetings", "Pending Tasks", "Avg Duration" |
| `value` | string | "23", "5", "14 min" |
| `icon` | ReactNode | Lucide icon opsional |
| `chart` | ReactNode | Sparkline SVG opsional |

**Styling:**
- Container: `background: --bg-card`, `border-radius: --radius-lg`, `box-shadow: --shadow-sm`, `padding: --space-6`.
- Label: font `--text-small`, color `--text-secondary`, `text-transform: uppercase`, `letter-spacing: 0.5px`.
- Value: font `--text-hero`, color `--text-primary`, `font-weight: 700`.

---

### 7.3 Meeting Card

```
┌────────────────────────────────────────────────┐
│ 📋 Sprint Planning Review        Sep 17 · 23min│
│    3 tasks · 2 decisions · (Produktif)          │
└────────────────────────────────────────────────┘
```

| Prop | Type | Description |
|---|---|---|
| `meeting` | `MeetingWithCounts` | Data meeting dari database |
| `onClick` | function | Navigasi ke `/meeting/:id` |

**Styling:**
- Container: `background: --bg-card`, `border-radius: --radius-lg`, `box-shadow: --shadow-sm`, `padding: --space-5`, `cursor: pointer`.
- Hover: `background: --bg-card-hover`, `box-shadow: --shadow-md`, `transition: all 200ms ease`.
- Title: font `--text-h3`, color `--text-primary`.
- Meta: font `--text-small`, color `--text-secondary`.
- Sentiment badge: lihat component Sentiment Badge di bawah.

---

### 7.4 Action Item Row

```
┌──────────────────────────────────────────────────┐
│ ☐  Integrasi Stripe checkout          [Andi]    │
└──────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────┐
│ ☑  S̶e̶t̶u̶p̶ ̶s̶t̶a̶g̶i̶n̶g̶ ̶s̶e̶r̶v̶e̶r̶               Citra    │   ← completed state
└──────────────────────────────────────────────────┘
```

| Prop | Type | Description |
|---|---|---|
| `item` | `ActionItem` | Data action item |
| `onToggle` | function | Callback saat checkbox diklik |
| `onEdit` | function | Callback saat teks diedit inline |

**States:**
- **Default:** Checkbox kosong, teks normal, assignee dalam chip coral.
- **Completed:** Checkbox terisi hijau, teks `line-through` + `opacity: 0.5`, assignee chip menjadi gray.
- **Editing:** Teks berubah menjadi `<input>` dengan border `--accent`, focus ring.
- **Hover:** Background row berubah ke `--bg-card-hover`, subtle transition.

---

### 7.5 Sentiment Badge

| Sentiment | Background | Text Color | Border |
|---|---|---|---|
| `'Produktif'` | `#D1FAE5` | `#065F46` | none |
| `'Diskusi Panjang'` | `#FEF3C7` | `#92400E` | none |
| `'Urgent Follow-up'` | `#FEE2E2` | `#991B1B` | none |
| `'Neutral'` | transparent | `--text-secondary` | `1px solid --border` |

**Sizing:** `padding: 2px 10px`, `border-radius: --radius-sm`, font `--text-small`, `font-weight: 500`.

---

### 7.6 Toast Notification

```
                              ┌───────────────────────────┐
                              │ ✅ Tersalin ke clipboard! │
                              └───────────────────────────┘
```

- Posisi: fixed bottom-right, `bottom: 24px`, `right: 24px`.
- Container: `background: --bg-card`, `box-shadow: --shadow-lg`, `border-radius: --radius-md`, `padding: 12px 20px`.
- Animasi masuk: `slide-up` + `fade-in` 300ms ease.
- Auto-dismiss: 3 detik, fade-out 200ms.
- Variants: `success` (green icon), `error` (red icon), `info` (blue icon).

---

## 8. Interaction & Animation Patterns

### 8.1 Micro-interactions

| Interaction | Animation | Duration | Easing |
|---|---|---|---|
| Card hover | `box-shadow` intensify + subtle `translateY(-1px)` | 200ms | `ease` |
| Checkbox toggle | Checkmark icon scale from 0 to 1 | 150ms | `ease-out` |
| Task strikethrough | Line grows from left to right | 300ms | `ease-in-out` |
| Toast appear | Slide up 20px + fade in | 300ms | `ease-out` |
| Toast dismiss | Fade out | 200ms | `ease-in` |
| Status badge pulse (Listening) | Dot opacity 1 → 0.4 → 1 | 2000ms | `ease-in-out`, infinite |
| Timer warning blink (< 2 min) | Text opacity 1 → 0.5 → 1, color shift ke `--warning` | 1000ms | `ease-in-out`, infinite |
| Skeleton loading | Background gradient shimmer left-to-right | 1500ms | `linear`, infinite |
| Page transition | Content fade in | 200ms | `ease` |

### 8.2 Equalizer Animation (Audio Activity)

```css
.equalizer-bar {
  width: 4px;
  border-radius: 2px;
  background: var(--accent);
  animation: equalize 1.2s ease-in-out infinite;
}

.equalizer-bar:nth-child(1) { animation-delay: 0s; }
.equalizer-bar:nth-child(2) { animation-delay: 0.1s; }
.equalizer-bar:nth-child(3) { animation-delay: 0.2s; }
/* ... satu delay per bar ... */

@keyframes equalize {
  0%, 100% { height: 8px; }
  50% { height: 32px; }
}
```

### 8.3 Timer Ring Progress (SVG)

Ring progress di halaman Live Session menggunakan SVG circle dengan `stroke-dasharray`:

```css
.timer-ring {
  transform: rotate(-90deg);
  transform-origin: center;
}

.timer-ring__progress {
  stroke: var(--accent);
  stroke-width: 4;
  stroke-linecap: round;
  fill: none;
  stroke-dasharray: 283; /* 2 * π * r, r=45 */
  stroke-dashoffset: 0;  /* animate dari 283 ke 0 */
  transition: stroke-dashoffset 1s linear;
}
```

---

## 9. Print & PDF Stylesheet

Saat user menekan tombol Export PDF (`window.print()`), stylesheet berikut diterapkan:

```css
@media print {
  /* Sembunyikan elemen non-konten */
  nav,
  .bottom-nav,
  .export-toolbar,
  .add-task-button,
  .toast-container,
  .device-status-widget,
  .search-bar {
    display: none !important;
  }

  /* Force expand transcript accordion */
  .transcript-accordion[data-state="closed"] .transcript-content {
    display: block !important;
    max-height: none !important;
  }

  /* Reset warna ke hitam-putih untuk printer */
  body {
    background: white !important;
    color: black !important;
    font-size: 12pt;
  }

  .card {
    box-shadow: none !important;
    border: 1px solid #ddd;
    break-inside: avoid;
  }

  /* Margin cetak */
  @page {
    margin: 20mm;
    size: A4;
  }

  /* Header cetak */
  .print-header {
    display: block !important;
    text-align: center;
    margin-bottom: 16pt;
    font-size: 10pt;
    color: #666;
    content: "Generated by Mochi Dashboard";
  }
}
```

---

## 10. Tailwind CSS Configuration

```javascript
// tailwind.config.js
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        base: '#F5F3EF',
        card: '#FFFFFF',
        'card-hover': '#FAF8F5',
        accent: {
          DEFAULT: '#E8654A',
          hover: '#D4553B',
          light: '#FDEEE9',
        },
        status: {
          listening: '#3B82F6',
          muted: '#EF4444',
          processing: '#F59E0B',
          idle: '#10B981',
          disconnected: '#6B7280',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        hero: ['32px', { lineHeight: '1.2', fontWeight: '700' }],
      },
      borderRadius: {
        card: '16px',
        pill: '9999px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(0,0,0,0.04)',
        'card-hover': '0 4px 12px rgba(0,0,0,0.06)',
        toast: '0 8px 24px rgba(0,0,0,0.08)',
      },
      animation: {
        pulse: 'pulse 2s ease-in-out infinite',
        equalize: 'equalize 1.2s ease-in-out infinite',
      },
      keyframes: {
        equalize: {
          '0%, 100%': { height: '8px' },
          '50%': { height: '32px' },
        },
      },
    },
  },
  plugins: [],
};
```

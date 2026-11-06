# Design Specification: Light & Dark Mode System for Mochi Dashboard

| Field | Value |
|---|---|
| **Project** | Mochi Ambient Desk Companion Dashboard |
| **Feature** | Dual Theme Support (Light Mode + Existing Dark Mode) |
| **Approach** | CSS Custom Properties Mapping with Tailwind Dynamic Variables |
| **Date** | 2026-11-06 |
| **Status** | Approved by User |

---

## 1. Executive Summary

Aplikasi Mochi Web Dashboard saat ini menggunakan palet bernuansa gelap (*Dark Mode*) dengan token Material Design 3 / Stitch (`#0D141D` background, `#192029` containers, `#C0C1FF` primary, dll.). 

Spesifikasi ini menambahkan dukungan **Light Mode ("Clean Tech Light")** dengan mempertahankan Dark Mode yang ada saat ini sebagai opsi gelap. Implementasi menggunakan arsitektur **CSS Variables Tokenization** yang terintegrasi langsung dengan Tailwind CSS, sehingga seluruh komponen halaman (`DashboardView`, `LiveMeetingView`, `MeetingDetailView`, `Navbar`, `DemoBar`, dan komponen UI dasar) beralih mode secara otomatis dan seragam tanpa perlu menulis ulang ratusan atribut `dark:` secara manual.

---

## 2. Architecture & Design Tokens

### 2.1 Mekanisme Pergantian Tema
1. **Root Class Toggle**:
   - Light mode aktif ketika elemen `<html class="">` (tanpa class `dark`).
   - Dark mode aktif ketika elemen `<html class="dark">`.
2. **CSS Variables Mapping**:
   - File `src/index.css` mendefinisikan variabel CSS pada selector `:root` (Light Mode) dan selector `.dark` (Dark Mode).
   - File `tailwind.config.js` memetakan warna tema ke variabel CSS tersebut menggunakan format `rgb(var(--token) / <alpha-value>)` atau `var(--token)`.
3. **State Management**:
   - `ThemeContext` (`src/context/ThemeContext.tsx`) mengelola state `theme` (`'light' | 'dark'`), menyimpannya di `localStorage`, dan menyinkronkan class pada `document.documentElement`.
   - Menginisialisasi tema default dengan mendeteksi `localStorage` atau preferensi sistem (`prefers-color-scheme: dark`).

---

### 2.2 Token Warna (Dark vs. Light MD3)

| Token Desain | CSS Variable | Dark Mode (Existing) | Light Mode (Clean Tech MD3) | Penggunaan |
|---|---|---|---|---|
| `background` / `surface` | `--surface` | `#0D141D` | `#F8F9FD` | Background viewport utama |
| `surface-dim` | `--surface-dim` | `#0D141D` | `#D8DAE0` | Surface dengan kontras lebih redup |
| `surface-bright` | `--surface-bright` | `#333A44` | `#F8F9FD` | Surface terang / hover highlight |
| `surface-container-lowest` | `--surface-container-lowest` | `#080F17` | `#FFFFFF` | Permukaan kartu paling depan / header |
| `surface-container-low` | `--surface-container-low` | `#151C25` | `#F2F4F9` | Kartu sekunder & hardware companion bar |
| `surface-container` | `--surface-container` | `#192029` | `#ECEEF4` | Kartu metrik standar & list wrapper |
| `surface-container-high` | `--surface-container-high` | `#232A34` | `#E6E8EE` | Hover state kartu & input fields |
| `surface-container-highest` | `--surface-container-highest`| `#2E353F` | `#E0E2E8` | Chip status neutral & borders halus |
| `surface-variant` | `--surface-variant` | `#2E353F` | `#E0E2EC` | Card headers & badge background |
| `on-surface` | `--on-surface` | `#DCE3F0` | `#191C20` | Teks utama, judul, angka metrik |
| `on-surface-variant` | `--on-surface-variant` | `#C7C4D7` | `#44474E` | Subtitle, metadata, caption, deskripsi |
| `on-background` | `--on-background` | `#DCE3F0` | `#191C20` | Teks dasar body |
| `outline` | `--outline` | `#908FA0` | `#74777F` | Ikon netral, garis border medium |
| `outline-variant` | `--outline-variant` | `#464554` | `#C4C6D0` | Garis divider dan kartu borders |
| `primary` | `--primary` | `#C0C1FF` | `#494BD6` | Tombol CTA utama, active indicator |
| `primary-container` | `--primary-container` | `#8083FF` | `#E1E0FF` | Pill badge aktif, highlight container |
| `primary-fixed` | `--primary-fixed` | `#E1E0FF` | `#E1E0FF` | Warna aksen kontras tetap |
| `primary-fixed-dim` | `--primary-fixed-dim` | `#C0C1FF` | `#C0C1FF` | Aksen sekunder tetap |
| `on-primary` | `--on-primary` | `#1000A9` | `#FFFFFF` | Teks di atas warna primary |
| `on-primary-container` | `--on-primary-container` | `#0D0096` | `#0D0096` | Teks di atas primary-container |
| `secondary` | `--secondary` | `#ADC6FF` | `#005CB9` | Telemetry link, status WiFi aktif |
| `secondary-container` | `--secondary-container` | `#0566D9` | `#D8E2FF` | Pill badge telemetry |
| `on-secondary` | `--on-secondary` | `#002E6A` | `#FFFFFF` | Teks di atas secondary |
| `on-secondary-container` | `--on-secondary-container` | `#E6ECFF` | `#001A42` | Teks di atas secondary-container |
| `tertiary` | `--tertiary` | `#FFB95F` | `#825500` | Demo mode indicator, simulasi chip |
| `tertiary-container` | `--tertiary-container` | `#CA8100` | `#FFDDB8` | Badge background demo |
| `on-tertiary` | `--on-tertiary` | `#472A00` | `#FFFFFF` | Teks di atas tertiary |
| `on-tertiary-container` | `--on-tertiary-container` | `#3E2400` | `#2A1700` | Teks di atas tertiary-container |
| `error` | `--error` | `#FFB4AB` | `#BA1A1A` | Status mic muted, alert overtime |
| `error-container` | `--error-container` | `#93000A` | `#FFDAD6` | Badge background mic muted |
| `on-error` | `--on-error` | `#690005` | `#FFFFFF` | Teks di atas error |
| `on-error-container` | `--on-error-container` | `#FFDAD6` | `#410002` | Teks di atas error-container |

---

## 3. Component Details & UX

### 3.1 `ThemeContext` & `useTheme`
- Berada di `src/context/ThemeContext.tsx`.
- Menyediakan interface:
  ```ts
  type Theme = 'light' | 'dark';
  interface ThemeContextType {
    theme: Theme;
    toggleTheme: () => void;
    setTheme: (theme: Theme) => void;
  }
  ```
- Menerapkan transisi warna halus pada body (`transition-colors duration-200`).

### 3.2 Theme Toggle Button di `Navbar.tsx`
- Diletakkan di area header kanan (sebelum avatar profil).
- Menggunakan ikon Material Symbols:
  - Jika aktif mode Dark: ikon `light_mode` (tombol untuk berganti ke Light).
  - Jika aktif mode Light: ikon `dark_mode` (tombol untuk berganti ke Dark).
- Styling konsisten dengan tombol navigasi yang ada: rounded pill/container dengan hover state halus.

### 3.3 Penyesuaian Komponen Khusus
- **Scrollbar**: Transparan/subtle di kedua mode.
- **Backdrop Blur & Shadow**: Menyesuaikan shadow header dan card agar tidak terlalu pekat saat di light mode (`shadow-sm` / `shadow-[0_1px_3px_rgba(0,0,0,0.06)]`).

---

## 4. Verification Plan

1. **Uji Pergantian Tema (Toggle Interaction)**:
   - Klik tombol toggle tema di Navbar, verifikasi class `dark` ditambahkan dan dihapus dari `<html>`.
   - Reload halaman, verifikasi preferensi tersimpan di `localStorage`.
2. **Uji Visual 3 Halaman Utama**:
   - `DashboardView`: Cek kartu ringkasan, hero header, hardware status, tabel rapat, dan modal simulasi.
   - `LiveMeetingView`: Cek visualizer audio waveform, mic state badge (Listening/Muted), transkrip feed, timer standup.
   - `MeetingDetailView`: Cek tab navigation, AI Summary container, Action Items checklist, dan Key Decisions list.
3. **Uji Kontras & Keterbacaan**:
   - Memastikan teks di Light Mode memiliki kontras tinggi (memenuhi WCAG AA: rasio kontras >= 4.5:1 untuk teks normal).

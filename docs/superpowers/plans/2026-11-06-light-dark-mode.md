# Light & Dark Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menambahkan dukungan Light Mode ("Clean Tech Light") lengkap dengan tombol toggle tema dan persistensi preferensi, tanpa merusak tampilan Dark Mode yang sudah ada.

**Architecture:** Memetakan seluruh token warna Tailwind ke CSS Custom Properties di `src/index.css` (selector `:root` untuk Light Mode dan selector `.dark` untuk Dark Mode). Mengelola state tema melalui `ThemeContext` yang menambahkan/menghapus class `dark` pada elemen `<html>` dan menyimpan preferensi ke `localStorage`.

**Tech Stack:** React 19, TypeScript, Tailwind CSS 3.4, Vite 8, Lucide React / Material Symbols.

## Global Constraints

- Semua warna tema di `tailwind.config.js` harus merujuk ke CSS variables: `var(--token)`.
- Mode default mengikuti preferensi sistem user (`prefers-color-scheme: dark`) atau `localStorage`.
- Komponen tidak boleh mengalami glitch kontras saat berpindah antara Light dan Dark mode.
- Transisi warna tema harus mulus (`transition-colors duration-200`).

---

### Task 1: CSS Variables Setup & Tailwind Tokenization

**Files:**
- Modify: `src/index.css`
- Modify: `tailwind.config.js`

**Interfaces:**
- Produces: CSS custom properties di `:root` (Light Mode) dan `.dark` (Dark Mode), diekspos melalui token warna Tailwind.

- [x] **Step 1: Definisikan CSS Variables di `src/index.css`**
  Definisikan variabel CSS untuk setiap token Material Design 3 di `:root` (Light Clean Tech) dan `.dark` (Dark existing):
  - `--surface`, `--surface-dim`, `--surface-bright`, `--surface-container-lowest`, `--surface-container-low`, `--surface-container`, `--surface-container-high`, `--surface-container-highest`, `--surface-variant`
  - `--on-surface`, `--on-surface-variant`, `--on-background`, `--outline`, `--outline-variant`
  - `--primary`, `--primary-container`, `--primary-fixed`, `--primary-fixed-dim`, `--on-primary`, `--on-primary-container`, `--on-primary-fixed`, `--on-primary-fixed-variant`, `--inverse-primary`
  - `--secondary`, `--secondary-container`, `--secondary-fixed`, `--secondary-fixed-dim`, `--on-secondary`, `--on-secondary-container`, `--on-secondary-fixed`, `--on-secondary-fixed-variant`
  - `--tertiary`, `--tertiary-container`, `--tertiary-fixed`, `--tertiary-fixed-dim`, `--on-tertiary`, `--on-tertiary-container`, `--on-tertiary-fixed`, `--on-tertiary-fixed-variant`
  - `--error`, `--error-container`, `--on-error`, `--on-error-container`

- [x] **Step 2: Update `tailwind.config.js` Colors**
  Ubah bagian `colors` di `tailwind.config.js` agar membaca `var(--...)`.
  Pastikan `darkMode: "class"` tetap aktif.

- [x] **Step 3: Jalankan verifikasi build**
  Jalankan `npm run build` untuk memastikan konfigurasi Tailwind dan sintaks CSS valid tanpa error.

---

### Task 2: ThemeContext & State Management

**Files:**
- Create: `src/context/ThemeContext.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Produces: `ThemeProvider`, `useTheme()` hook dengan type:
  ```ts
  type Theme = 'light' | 'dark';
  interface ThemeContextType {
    theme: Theme;
    toggleTheme: () => void;
    setTheme: (theme: Theme) => void;
  }
  ```
- Consumes: `localStorage`, `window.matchMedia('(prefers-color-scheme: dark)')`

- [x] **Step 1: Buat `src/context/ThemeContext.tsx`**
  Implementasikan:
  - Inisialisasi tema dari `localStorage.getItem('mochi-theme')` atau media query `prefers-color-scheme`.
  - Sinkronisasi class `dark` pada `document.documentElement` saat state `theme` berubah.
  - Simpan nilai ke `localStorage` saat diubah.
  - Sediakan hook `useTheme()`.

- [x] **Step 2: Pasang `ThemeProvider` di `src/App.tsx`**
  Bungkus hierarki aplikasi di dalam `ThemeProvider`.

- [x] **Step 3: Jalankan verifikasi build**
  Jalankan `npm run build` untuk memastikan tipe TypeScript dan import context berjalan sempurna.

---

### Task 3: Theme Toggle Integration di Navbar

**Files:**
- Modify: `src/components/layout/Navbar.tsx`

**Interfaces:**
- Consumes: `useTheme` dari `../../context/ThemeContext`
- Produces: Tombol toggle icon di header Navbar.

- [x] **Step 1: Tambahkan tombol toggle di `Navbar.tsx`**
  - Import `useTheme` dari `ThemeContext`.
  - Tambahkan tombol di area kanan navbar (sebelum avatar atau status pill).
  - Tampilkan icon `light_mode` saat sedang Dark Mode (klik untuk beralih ke Light).
  - Tampilkan icon `dark_mode` saat sedang Light Mode (klik untuk beralih ke Dark).
  - Tambahkan tooltip/title "Beralih ke Light Mode" / "Beralih ke Dark Mode".

- [x] **Step 2: Jalankan verifikasi build**
  Jalankan `npm run build`.

---

### Task 4: Fine-Tuning & Visual Verification

**Files:**
- Check & Adjust: `src/index.css` (body background & smooth transitions)
- Check & Adjust: `src/components/layout/Navbar.tsx` (shadow & blur di light mode)
- Check & Adjust: `src/views/DashboardView.tsx`, `LiveMeetingView.tsx`, `MeetingDetailView.tsx`

- [x] **Step 1: Pastikan background dan transisi body**
  Di `src/index.css`:
  - `html, body` menggunakan `bg-surface text-on-surface transition-colors duration-200`.
  - Hilangkan warna hardcoded `#0d141d` di `index.css`.

- [x] **Step 2: Verifikasi bayangan & border di Light Mode**
  Pastikan shadow navbar dan kartu tidak terlalu pekat saat di light mode.

- [x] **Step 3: Uji fungsionalitas end-to-end**
  Jalankan `npm run build` dan `npm run lint`.

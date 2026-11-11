# Authentication & Protected Routes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membangun fitur autentikasi lengkap (Sign In, Sign Up, Session Listener, Route Guard, dan Profil Navbar) menggunakan Supabase Auth pada Mochi Web Dashboard.

**Architecture:** Menggunakan context global `AuthContext` yang mendengarkan event sesi `supabase.auth.onAuthStateChange()`. Rute privat (`/`, `/meeting/live`, `/meeting/:id`) diproteksi menggunakan komponen `ProtectedRoute` yang mengalihkan pengunjung anonim ke `/login`. Antarmuka dibangun menggunakan komponen atomik bergaya Glassmorphism & Warm Minimalism.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind CSS, Supabase JS (`@supabase/supabase-js`), React Router DOM (`react-router-dom`), Lucide React.

## Global Constraints
- Jangan mengubah dependensi eksternal di `package.json` (gunakan `@supabase/supabase-js` yang sudah ada).
- Pertahankan kompatibilitas Dual Theme (Light Mode Warm Minimalism dan Dark Mode Glassmorphism).
- Patuhi standar aksesibilitas WCAG AA (rasio kontras teks, label form, dan navigasi keyboard).
- Pastikan `npm run build` dan `npm run lint` lulus tanpa error.

---

### Task 1: Buat Auth Context Global (`src/context/AuthContext.tsx`)

**Files:**
- Create: `src/context/AuthContext.tsx`
- Interface:
  - Consumes: `supabase` dari `src/lib/supabase.ts`
  - Produces: `AuthProvider`, hook `useAuth()` yang menyediakan `user`, `session`, `loading`, `signIn`, `signUp`, `signOut`

- [ ] **Step 1: Buat file `src/context/AuthContext.tsx` dengan tipe dan implementasi Supabase Auth**
- [ ] **Step 2: Pasang handler `onAuthStateChange` untuk sinkronisasi token otomatis**
- [ ] **Step 3: Tangani error Supabase ke pesan Bahasa Indonesia yang ramah**

---

### Task 2: Buat Komponen Route Guard (`src/components/layout/ProtectedRoute.tsx`)

**Files:**
- Create: `src/components/layout/ProtectedRoute.tsx`
- Interface:
  - Consumes: `useAuth()` dari `src/context/AuthContext.tsx`, `useLocation`, `Navigate` dari `react-router-dom`
  - Produces: Komponen `ProtectedRoute({ children })`

- [ ] **Step 1: Buat komponen `ProtectedRoute`**
- [ ] **Step 2: Tambahkan tampilan skeleton saat `loading === true`**
- [ ] **Step 3: Tambahkan redirect ke `/login` dengan `state: { from: location }` saat belum terotentikasi**

---

### Task 3: Buat Halaman Login & Sign Up (`src/views/LoginView.tsx`)

**Files:**
- Create: `src/views/LoginView.tsx`
- Interface:
  - Consumes: `useAuth()` dari `src/context/AuthContext.tsx`, `useNavigate`, `useLocation` dari `react-router-dom`
  - Produces: Komponen `LoginView`

- [ ] **Step 1: Buat struktur UI Glassmorphism card dengan header branding Mochi**
- [ ] **Step 2: Buat tab switcher interaktif ("Masuk" vs "Daftar Akun")**
- [ ] **Step 3: Implementasikan form input (Email, Password, Konfirmasi Password) dengan toggle visibility**
- [ ] **Step 4: Tambahkan banner feedback error dan sukses yang ramah pengguna**
- [ ] **Step 5: Integrasikan fungsi submit ke `signIn` dan `signUp` beserta loading spinner**

---

### Task 4: Perbarui Navbar dengan Status Akun & Logout (`src/components/layout/Navbar.tsx`)

**Files:**
- Modify: `src/components/layout/Navbar.tsx`
- Interface:
  - Consumes: `useAuth()` dari `src/context/AuthContext.tsx`

- [ ] **Step 1: Import `useAuth` di `Navbar.tsx`**
- [ ] **Step 2: Tambahkan avatar inisial dan email pengguna aktif di pojok kanan navbar**
- [ ] **Step 3: Tambahkan tombol Logout dengan pemanggilan `signOut()`**
- [ ] **Step 4: Sembunyikan navigasi menu dan indikator IoT saat berada di path `/login`**

---

### Task 5: Integrasikan Rute dan AuthProvider di `src/App.tsx`

**Files:**
- Modify: `src/App.tsx`
- Interface:
  - Consumes: `AuthProvider`, `ProtectedRoute`, `LoginView`

- [ ] **Step 1: Bungkus tree aplikasi dengan `<AuthProvider>`**
- [ ] **Step 2: Daftarkan route publik `<Route path="/login" element={<LoginView />} />`**
- [ ] **Step 3: Bungkus rute privat (`/`, `/meeting/live`, `/meeting/:id`) dengan `<ProtectedRoute>`**

---

### Task 6: Verifikasi Kualitas & Build Check

**Files:**
- Run: `npm run build`
- Run: `npm run lint`

- [ ] **Step 1: Jalankan `npm run build` dan verifikasi bundle kompilasi lulus**
- [ ] **Step 2: Jalankan `npm run lint` dan pastikan tidak ada error**
- [ ] **Step 3: Lakukan commit git untuk implementasi fitur autentikasi**

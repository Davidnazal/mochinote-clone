# Spesifikasi Desain: Fitur Autentikasi & Protected Routes Mochi

Dokumen ini mendefinisikan spesifikasi desain teknis untuk penambahan fitur login, registrasi mandiri, dan proteksi rute (*Protected Routes*) pada **Mochi Web Dashboard** menggunakan Supabase Authentication.

---

## 1. Latar Belakang & Tujuan

Saat ini, seluruh rute pada Mochi Web Dashboard (`/`, `/meeting/live`, `/meeting/:id`) dapat diakses secara publik tanpa otentikasi. Untuk menjamin privasi data rekaman dan notulensi rapat, sistem akan diproteksi dengan mekanisme autentikasi akun.

**Tujuan Spesifikasi:**
1. Mengamankan seluruh halaman operasional Mochi di balik sistem login berbasis Supabase Auth.
2. Menyediakan form autentikasi mandiri (Sign In dan Sign Up) dengan antarmuka bertema *Glassmorphism & Warm Minimalism*.
3. Menyediakan kontrol sesi akun pengguna pada bilah navigasi utama (`Navbar`), termasuk status profil aktif dan fungsi keluar (*Logout*).

---

## 2. Arsitektur Sistem & Data Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as Pengguna / Notulis
    participant Route as ProtectedRoute
    participant Login as LoginView (/login)
    participant Auth as AuthContext
    participant Supa as Supabase Auth (Cloud)
    participant Dashboard as DashboardView (/)

    User->>Route: Buka URL ("/")
    Route->>Auth: Cek status user & loading
    alt User belum terotentikasi
        Route-->>Login: Redirect ke /login (simpan state.from)
        User->>Login: Masukkan email & password -> Submit
        Login->>Auth: signIn(email, password)
        Auth->>Supa: supabase.auth.signInWithPassword()
        Supa-->>Auth: Session & JWT Token valid
        Auth-->>Login: Sukses (Update state user)
        Login-->>Dashboard: Redirect otomatis ke state.from ("/")
    else User sudah terotentikasi
        Route-->>Dashboard: Render tampilan privat
    end
```

---

## 3. Komponen & Modul yang Dibangun

### A. Context Autentikasi Global (`src/context/AuthContext.tsx`)
Menyediakan state dan method autentikasi di seluruh hierarki komponen React:
- **State:**
  - `user: User | null`: Data objek user dari Supabase (ID, email, user_metadata).
  - `session: Session | null`: Token sesi aktif.
  - `loading: boolean`: True saat sesi lokal sedang divalidasi pada inisialisasi aplikasi.
- **Methods:**
  - `signIn(email, password)`: Memanggil `supabase.auth.signInWithPassword({ email, password })`.
  - `signUp(email, password)`: Memanggil `supabase.auth.signUp({ email, password })`.
  - `signOut()`: Memanggil `supabase.auth.signOut()` dan membersihkan state.
- **Listener:**
  - `supabase.auth.onAuthStateChange((event, session) => ...)` untuk reaktivitas token refresh atau logout lintas tab.

### B. Route Guard (`src/components/layout/ProtectedRoute.tsx`)
- Membungkus rute privat (`/`, `/meeting/live`, `/meeting/:id`).
- Jika `loading`: Menampilkan layout skeleton pemuatan dengan transisi halus.
- Jika `!user`: Me-redirect pengguna ke `/login` via `react-router-dom` dengan membawa state lokasi asal (`state: { from: location }`).
- Jika `user`: Merender `children`.

### C. Halaman Login & Sign Up (`src/views/LoginView.tsx`)
- **Rute:** `/login` (Rute publik).
- **Struktur Antarmuka:**
  - Kontainer kartu Glassmorphism di tengah layar (`glass-card` / `backdrop-blur`).
  - Header branding: Ikon `graphic_eq`, judul "Mochi Web Dashboard", teks sambutan.
  - Switcher Tab: Tab "Masuk" (Sign In) dan "Daftar Akun" (Sign Up).
  - Input Form:
    - Email (tipe `email`, ikon `mail`, auto-focus).
    - Password (tipe `password`, ikon `lock`, tombol mata untuk toggle visibility).
    - Konfirmasi Password (khusus saat tab "Daftar Akun" aktif).
  - Tombol aksi utama dengan status disable & indikator pemuatan (*loading spinner*) saat pengiriman data ke server.
  - Banner Alert Responsif:
    - Pesan error dalam Bahasa Indonesia yang ramah (misal: "Email atau kata sandi tidak sesuai", "Format email tidak valid", "Kata sandi minimal 6 karakter").
    - Pesan sukses saat registrasi akun baru berhasil.
  - Redirect otomatis ke route asal jika user sudah dalam keadaan login.

### D. Bilah Navigasi (`src/components/layout/Navbar.tsx`)
- Menampilkan profil ringkas user di kanan navbar:
  - Avatar lingkaran inisial huruf depan email.
  - Label email pengguna.
  - Tombol **"Keluar"** berikon `logout` dengan tooltip dan konfirmasi.
- Khusus saat berada di rute `/login`:
  - Menyembunyikan tautan halaman privat dan badge status perangkat IoT agar fokus visual tetap terjaga.

### E. Integrasi Rute Utama (`src/App.tsx`)
- Membungkus pohon komponen dengan `<AuthProvider>`.
- Mendaftarkan rute publik `<Route path="/login" element={<LoginView />} />`.
- Melindungi rute lainnya menggunakan `<ProtectedRoute>`.

---

## 4. Penanganan Kasus Khusus & Error Handling

1. **Email / Password Salah:** Supabase mengembalikan pesan error yang ditangkap dan diformat menjadi pesan Bahasa Indonesia yang informatif.
2. **Validasi Password Lemah:** Supabase mewajibkan minimal 6 karakter; UI memvalidasi panjang karakter dan kesesuaian konfirmasi password sebelum mengirim request.
3. **Persistensi Sesi:** Supabase client secara otomatis menyimpan token sesi di `localStorage`, sehingga refresh halaman tidak akan me-logout user secara paksa.
4. **Offline Handling:** Jika koneksi Supabase terputus, ditampilkan notifikasi peringatan jaringan yang jelas.

---

## 5. Rencana Pengujian & Kriteria Keberhasilan

- [ ] Pengguna anonim yang membuka `/` langsung dialihkan ke `/login`.
- [ ] Pengguna dapat mendaftar akun baru dan menerima konfirmasi berhasil.
- [ ] Pengguna dapat login dengan email & password yang valid dan langsung masuk ke Dashboard.
- [ ] Navbar menampilkan avatar dan email user yang sesuai.
- [ ] Tombol Logout berfungsi mengakhiri sesi dan mengembalikan halaman ke `/login`.
- [ ] `npm run build` dan `npm run lint` lulus 100% tanpa error.

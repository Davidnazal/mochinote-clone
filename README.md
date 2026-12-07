# MochiNote Web Dashboard (Optimasi Performa)

Repositori ini berisi kode frontend MochiNote Web Dashboard beserta dokumentasi pengujian performanya. Aplikasi ini dibangun dengan React 19, TypeScript, Vite, dan Tailwind CSS, serta terhubung ke Supabase (Auth, database PostgreSQL, Realtime, dan Edge Functions) untuk menampilkan riwayat rapat, ringkasan otomatis, keputusan penting, tugas tindak lanjut, dan perekaman audio.

Fokus pekerjaan di repositori ini adalah mengoptimasi performa loading halaman web dan efisiensi request API di branch `optimized` tanpa mengubah tampilan, warna, tata letak, maupun fitur aplikasi dari kondisi awal di branch `baseline`.

## Pembagian Branch

| Branch | Keterangan |
|---|---|
| `baseline` | Kode awal sebelum optimasi. Branch ini dibiarkan tetap seperti semula sebagai pembanding saat menjalankan Google Lighthouse dan k6. |
| `optimized` | Branch yang berisi seluruh perbaikan performa (code splitting, optimasi aset, font non-blocking, paralelisasi query, penundaan polling, dan perbaikan skeleton CLS). |
| `main` | Branch kode pengembangan utama aplikasi sebelum pemecahan skenario pengujian. |

## Cakupan Luaran Proyek

1. Laporan optimasi performa (PDF) yang merangkum kondisi baseline, tindakan optimasi, hasil, serta visualisasi sebelum dan sesudah.
2. Repositori GitHub dengan branch `baseline` dan branch `optimized`, beserta dokumentasi `README.md`.
3. Hasil pengujian berupa laporan Google Lighthouse sebelum dan sesudah optimasi serta keluaran uji beban k6.

## Ringkasan Optimasi pada Branch `optimized`

Semua perubahan dilakukan di level kode dan aset tanpa mengubah desain UI:

1. Pemecahan bundel halaman (`src/App.tsx`): Halaman `/login`, `/meeting/live`, dan `/meeting/:id` dimuat secara lazy dengan `React.lazy()` dan `<Suspense fallback={null}>`, sedangkan `DashboardView` tetap di-import langsung agar halaman utama cepat terbuka.
2. Pemuatan Google Fonts non-blocking dan subset ikon (`index.html`): Tag `<link>` untuk `Inter`, `JetBrains Mono`, dan `Material Symbols Outlined` diubah menggunakan `rel="preload" as="style"` (dengan `<noscript>` fallback). Khusus `Material Symbols Outlined`, ditambahkan parameter `&icon_names=...` berisi 51 ikon yang dipakai di `src/` agar ukuran file font jauh lebih kecil.
3. Kompresi gambar background dan GPU compositing (`public/img/v996-012.jpg`, `src/App.tsx`): Ukuran background dikecilkan dari 5000x3333 piksel (1.471,7 KB) menjadi 1920x1280 piksel (85.139 byte), lalu class `bg-fixed` dihapus dari wrapper `fixed inset-0` supaya rendering layer tidak memicu repaint berulang.
4. Paralelisasi query Dashboard (`src/views/DashboardView.tsx`): Query `meetings` dan `action_items` di `loadDashboardData` dijalankan bersamaan memakai `Promise.all([...])`, bukan menunggu satu per satu.
5. Penundaan polling dan pengecekan login (`src/context/DeviceContext.tsx`): Polling awal `device_status` dan langganan Realtime ditunda 1500 ms setelah render pertama, serta dijaga dengan `useAuth()` agar hanya berjalan setelah user login. Langkah ini juga menghilangkan error `401 Unauthorized` yang sebelumnya muncul di halaman `/login`.
6. Penyesuaian skeleton loading (`src/components/ui/Skeleton.tsx`, `src/views/DashboardView.tsx`): Menyamakan tinggi `MetricCardSkeleton` (`min-h-[148px]`), menambahkan `MeetingRowSkeleton`, dan memakai `<MeetingListSkeleton rows={2} />` supaya tinggi placeholder mendekati daftar rapat yang tampil sehingga layout tidak bergeser (CLS turun).
7. Preconnect ke Supabase (`src/lib/supabase.ts`): Menambahkan tag `<link rel="preconnect" href={origin} crossorigin>` ke `<head>` saat inisialisasi client Supabase.

## Ringkasan Hasil Pengujian (Sebelum vs Sesudah)

Pengujian dilakukan pada production build lokal di port `5180` (`http://localhost:5180`).

### 1. Google Lighthouse (Navigation, Desktop)

| Pengujian | Baseline | Optimized |
|---|---|---|
| Dashboard Run 1 | 71 | 99 |
| Dashboard Run 2 | 58 | 98 |
| Dashboard Run 3 | 58 | 98 |
| Median Skor Dashboard | 58 | 98 |
| Halaman `/login` | - | Performance 99, Best Practices 100 |
| Error console 401 di `/login` | Muncul sebelum login | Hilang |

### 2. Uji Beban k6 (10 Virtual Users, 30 Detik)

| Metrik k6 | Baseline | Optimized |
|---|---|---|
| Total HTTP Request (`http_reqs`) | 721 (22,96 req/s) | 553 (17,54 req/s) |
| Total Iterasi (`iterations`) | 180 (5,73 iter/s) | 184 (5,84 iter/s) |
| Data Terkirim (`data_sent`) | 104 kB (103.950 byte) | 73,3 kB (73.337 byte) |
| `dashboard_api_duration` median | 391,5 ms | 205 ms (lebih cepat 47,6%) |
| `dashboard_api_duration` minimum | 341 ms | 112 ms |
| `dashboard_api_duration` rata-rata | 439,65 ms | 403,32 ms |
| `dashboard_api_duration` P95 | 713,24 ms | 1.569,5 ms |
| Tingkat error (`http_req_failed`) | 0% | 0% |

## Cara Menjalankan Proyek

### 1. Instalasi dan Setup Environment
1. Clone repositori ini dan pindah ke branch yang ingin dicoba (`baseline` atau `optimized`):
   ```bash
   git clone https://github.com/Davidnazal/mochinote-clone.git
   cd mochinote-clone
   git checkout optimized
   ```
2. Install package:
   ```bash
   npm install
   ```
3. Buat file `.env.local` dari `.env.example`, lalu isi dengan URL dan Anon Key project Supabase Anda:
   ```bash
   cp .env.example .env.local
   ```
   Isi variabelnya:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

### 2. Build dan Preview Produksi
Jalankan perintah berikut untuk mengecek kompilasi TypeScript, membuat production build, dan menayangkannya di port `5180`:
```bash
npm run build
npm run preview -- --port 5180
```
Atau jalankan server development jika hanya untuk cek lokal:
```bash
npm run dev
```

## Cara Mengulang Pengujian

### 1. Audit Lighthouse
1. Pastikan `npm run build` dan `npm run preview -- --port 5180` sedang berjalan.
2. Buka `http://localhost:5180` lewat Google Chrome mode Incognito agar ekstensi browser tidak mengganggu hasil.
3. Login ke akun uji untuk mengaudit `/` (atau buka `/login` untuk menguji halaman login).
4. Buka Chrome DevTools -> tab Lighthouse, pilih mode Navigation dan device Desktop, lalu jalankan 3 kali untuk mengambil nilai median.

### 2. Uji Beban k6
Pastikan server preview di port `5180` aktif dan `k6` sudah terpasang, lalu jalankan di PowerShell:
```powershell
$env:SUPABASE_URL="https://<project-ref>.supabase.co"
$env:SUPABASE_ANON_KEY="<supabase-anon-key>"
$env:TEST_EMAIL="<email-akun-uji>"
$env:TEST_PASSWORD="<password-akun-uji>"
$env:APP_URL="http://localhost:5180"
$env:MODE="optimized"

k6 run k6-perf/load-test.js
```
Untuk menguji kondisi sebelum optimasi, checkout ke branch `baseline`, build ulang dan jalankan preview di port `5180`, lalu jalankan perintah k6 di atas dengan `$env:MODE="baseline"`.

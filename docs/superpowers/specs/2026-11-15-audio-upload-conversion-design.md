# Design Specification: Ephemeral Audio File Upload & AI Conversion (Zero-Storage)

| Field | Value |
|---|---|
| **Project** | Mochi Dashboard |
| **Feature** | In-Memory Audio Upload, Auto-Chunking, STT & Summarization (0 Byte Storage) |
| **Date** | 2026-11-15 |
| **Status** | Approved by User |

---

## 1. Goal

Menyediakan fitur unggah file rekaman audio rapat (`.mp3`, `.wav`, `.m4a`, `.ogg`, `.webm`, `.flac`, `.aac`) langsung dari Web Dashboard untuk dikonversi menjadi transkrip penuh, ringkasan eksekutif, keputusan penting, dan daftar tugas menggunakan pipeline AI Groq (`whisper-large-v3` dan `llama-3.3-70b-versatile`) dengan **0 byte pemakaian Supabase Storage** (file audio hanya diproses di RAM dan langsung dibuang begitu hasil teks tersimpan di database PostgreSQL).

---

## 2. Architecture & Storage Efficiency

### 2.1 Zero-Storage Ephemeral Pipeline (`src/lib/audioUploader.ts`)
1. **In-Memory Decoding & Duration Extraction:**
   - File audio yang dipilih pengguna dibaca sebagai `ArrayBuffer` di memori browser dan di-decode menggunakan `AudioContext.decodeAudioData()`.
   - Durasi rapat (`duration_seconds`) diekstrak langsung dari `audioBuffer.duration`.
2. **16 kHz Mono Resampling:**
   - Menggunakan `OfflineAudioContext(1, totalSamples16k, 16000)` untuk mengubah audio menjadi **16 kHz Mono PCM**, menurunkan ukuran data secara signifikan sekaligus memenuhi spesifikasi akustik optimal Whisper.
3. **Smart 60-Second Auto-Chunking (Overlap 1 Detik):**
   - Sampel PCM 16 kHz dipotong menjadi segmen maksimal **60 detik** (~1,92 MB WAV per segmen) dengan *overlap* 1 detik agar tidak melebihi batas payload Supabase Edge Function dan menjaga keutuhan kalimat di perbatasan segmen.
   - Setiap segmen dikemas menjadi WAV 16-bit PCM di memori dan di-encode ke Base64 hanya saat akan dikirim, lalu langsung dibebaskan dari memori (`Garbage Collection`).
4. **Immediate Memory Cleanup:**
   - Pada blok `finally`, `AudioContext` ditutup dan referensi buffer dilepas. Tidak ada file audio yang pernah ditulis ke Supabase Storage Bucket maupun disk server.

### 2.2 Edge Function Updates (`supabase/functions/ingest-audio/index.ts`)
- Menerima parameter opsional:
  - `skip_device_reset: boolean` (ketika `true`, proses unggah file tidak mengubah status perangkat fisik ESP32 `mochi-01` di tabel `device_status`).
  - `duration_seconds: number` (menyimpan durasi asli file audio ke kolom `meetings.duration_seconds` saat finalisasi).
  - `audio_mime_type` & `audio_filename` (fallback jika file kecil dikirim langsung tanpa transcoding).

---

## 3. UI & Accessibility Specification (Antislop Mode 1)

- **Design Read:** `Dashboard modal workflow for team members, in Mochi Ambient Hardware Companion style, dial ENERGY 2 / RHYTHM 2 / MOTION 2.`
- **Entry Point (`DashboardView.tsx`):**
  - Tombol **"Unggah Audio"** (`upload_file`) di sebelah tombol **"Mulai Rapat Baru"** dengan tinggi minimal `44px`, fokus keyboard jelas, dan kontras sesuai WCAG AA.
- **Upload Modal (`src/components/ui/AudioUploadModal.tsx`):**
  - Input judul rapat (otomatis terisi dari nama file jika masih kosong).
  - Area pilih/tarik file audio dengan informasi ukuran file dan durasi terdeteksi.
  - 3 State UI lengkap:
    - **Idle/Ready:** Pilih file & input judul.
    - **Loading/Progress:** Tahapan proses nyata (Decode 16 kHz, Transkripsi Bagian X/Y, Penyusunan Ringkasan AI) + progress bar persentase.
    - **Error:** Pesan kesalahan spesifik jika format tidak valid atau jaringan gagal.
  - Tanpa karakter em dash pada seluruh teks UI (R-02).

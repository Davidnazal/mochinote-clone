# 📋 Dokumentasi Lengkap Perubahan Proyek IoT MochiNote (Sejak Awal Clone)

Dokumen ini merangkum seluruh perubahan, perbaikan *bug*, penambahan fitur, dan integrasi sistem *end-to-end* yang telah dilakukan sejak repositori **`mochinote`** (`https://github.com/Chanifg/mochinote`) di-*clone* ke dalam workspace **`d:\Users\Project\IOT`**.

---

## Ringkasan Statistik Perubahan (`git diff --stat`)

Pada repositori Web Dashboard (`d:\Users\Project\IOT\mochinote`):
- **5 file utama dimodifikasi** (`+374 baris ditambahkan`, `-118 baris dihapus`)
- **3 file konfigurasi/ambient baru ditambahkan** (`.env`, `supabase/functions/deno-ambient.d.ts`, `supabase/functions/tsconfig.json`)

Pada workspace Firmware & AI Server (`d:\Users\Project\IOT`):
- **Firmware Arduino IDE All-in-One:** `robot_notulensi/robot_notulensi.ino` & `sketch_sep17a/sketch_sep17a.ino`
- **Firmware PlatformIO Modular:** `include/config.h`, `src/main.cpp`, `src/display_manager.cpp`, `src/audio_manager.cpp`, `src/led_manager.cpp`, `src/network_manager.cpp`
- **Server AI Hybrid Cloud (Jurnal Dosen):** `MochiNote_Google_Colab_Server.ipynb`
- **Konfigurasi Editor (Bebas Garis Merah):** `.clangd`, `compile_commands.json`, `.vscode/settings.json`, `.vscode/c_cpp_properties.json`

---

## 1. Perubahan pada Web Dashboard (`mochinote`)

### A. `mochinote/.env` & `mochinote/vite.config.ts`
1. **Konfigurasi Kredensial Supabase (`.env`):**
   - Menambahkan `VITE_SUPABASE_URL="https://qpbarnvnapkfnntvbnjx.supabase.co"` dan `VITE_SUPABASE_ANON_KEY` sesuai kontrak `IOT_INTEGRATION_CONTRACT.md` agar aplikasi web terhubung langsung ke database *cloud* Supabase (bukan sekadar menampilkan data *dummy* statis).
2. **Pemindahan Port Server ke `5180` (`vite.config.ts`):**
   - Sebelumnya port default `5173` di browser pengguna tersangkut *cache Service Worker* dari proyek lama (*"Spinner Undian THR Warung"*).
   - Ditambahkan konfigurasi `server: { port: 5180, strictPort: false }` di `vite.config.ts` sehingga Dashboard MochiNote berjalan bersih di `http://localhost:5180/`.

---

### B. `mochinote/src/context/DeviceContext.tsx`
File ini mengalami pembaruan besar untuk menangani **Sinkronisasi 2 Arah (Web ↔ ESP32-S3)** dan **Stopwatch Waktu Rapat yang Persisten**:
1. **Perbaikan Toleransi Waktu Heartbeat (`Math.abs`):**
   - Mengubah pengecekan umur *heartbeat* perangkat menjadi `Math.abs(Date.now() - new Date(data.updated_at).getTime()) <= 35000` untuk mencegah perangkat dianggap *Offline* akibat selisih jam (*clock skew*) beberapa detik antara PC dan server Supabase.
2. **Polling Otomatis Status Perangkat Tiap 3 Detik:**
   - Menambahkan `setInterval(fetchDeviceAndActiveMeeting, 3000)` sebagai pendamping Supabase Realtime CDC agar perubahan mode dari ESP32 (`idle`, `listening`, `muted`, `processing`) selalu terdeteksi oleh Dashboard dalam waktu maksimal 3 detik meskipun koneksi WebSocket terputus.
3. **Perubahan Waktu Rapat dari Hitung Mundur (15 Menit) Menjadi Waktu Maju (`00:00`, `00:01`, ...):**
   - Memindahkan *state* waktu rapat (`elapsedMeetingSeconds`) dari komponen lokal ke `DeviceContext` dan menyimpannya di `localStorage` (`mochi_active_meeting_start_ms` & `mochi_last_known_device_state`).
   - **Perilaku Waktu Rapat Berdasarkan Mode Kerja:**
     - **Mode `idle`:** Waktu **berhenti di `00:00`** (membuka halaman *Rapat Berlangsung* saat *idle* tidak akan menjalankan waktu sebelum rapat benar-benar dimulai).
     - **Mode `listening` (Mulai Rapat):** Waktu otomatis berjalan maju mulai dari `00:00`.
     - **Mode `muted` (Mikrofon Mati Saat Rapat):** Waktu rapat **tetap lanjut berjalan** meskipun mikrofon dijeda, dan tidak mengulang saat mikrofon diaktifkan kembali (*unmute*).
     - **Pindah Menu (`Beranda` ↔ `Rapat Berlangsung`) & Refresh Browser (`F5`):** Waktu **tetap lanjut berjalan** dan tidak mengulang ke `00:00`.
     - **Reset ke `00:00`:** Hanya terjadi ketika tombol **"Selesaikan Rapat"** ditekan di web atau sensor sentuh ESP32 ditekan tahan 2 detik untuk kembali ke mode `idle`.
4. **Fungsi Baru `startNewMeetingFromDashboard()`:**
   - Saat pengguna menekan tombol mulai rapat di web, fungsi ini memanggil Edge Function `/functions/v1/start-meeting` (dengan *fallback* insert langsung ke tabel `meetings`) sekaligus mengubah `device_status.state = 'listening'` di Supabase agar ESP32 langsung menyala dan mulai merekam.

---

### C. `mochinote/src/views/DashboardView.tsx`
1. **Integrasi Tombol `"Mulai Rapat Baru"` dengan ESP32-S3:**
   - Sebelumnya tombol **"Mulai Rapat Baru"** hanya berupa `<Link to="/meeting/live">` biasa yang pindah halaman tanpa mengirim perintah apa pun ke database maupun ESP32.
   - Diubah menjadi tombol interaktif yang memanggil `await startNewMeetingFromDashboard('Rapat Evaluasi Mingguan Tim')` sebelum mengarahkan ke `/meeting/live`, sehingga ESP32-S3 otomatis berpindah dari mode `IDLE` ke `LISTENING`.
2. **Polling Data Beranda Tiap 4 Detik (`silent = true`):**
   - Menambahkan *polling* latar belakang tanpa *flicker* *skeleton* agar daftar riwayat rapat dan metrik langsung ter-update begitu rapat selesai diproses AI.

---

### D. `mochinote/src/views/LiveMeetingView.tsx`
1. **Sinkronisasi 2 Arah Tombol Kontrol Rapat:**
   - **Tombol `"Mulai Rapat"`:** Ditampilkan saat perangkat masih berstatus `idle` di halaman *Rapat Berlangsung*.
   - **Tombol `"Mikrofon Mati / Mikrofon Aktif"`:** Mengirim status `muted` / `listening` ke tabel `device_status` sehingga ESP32 langsung mengubah warna Ringlight menjadi merah (`MUTED`) atau biru (`LISTENING`).
   - **Tombol `"Selesaikan Rapat"` (`handleEndMeeting`):**
     - Menghentikan & me-reset timer ke `00:00` (`stopAndResetMeetingTimer()`).
     - Mengirim perintah `state: 'idle'` ke `device_status` agar ESP32 langsung berhenti merekam dan kembali ke mode siaga (`IDLE`).
     - Memanggil `/functions/v1/end-meeting` dan `/functions/v1/ingest-audio` serta menutup seluruh sesi rapat berstatus `recording` menjadi `completed` beserta total `duration_seconds` yang akurat.
2. **Pembersihan UI Timer & Indikator Suara (Anti-Redundan & Anti-Hardcode):**
   - Menghapus kotak kecil **"Waktu Berjalan"** di bawah lingkaran yang menduplikasi angka timer utama (`Lama Rapat`).
   - Menghapus kotak ***hardcode* `"Peserta Terdeteksi: 4 Orang"`** karena perangkat menggunakan 1 mikrofon mono INMP441 dan model ASR Whisper (bukan *speaker diarization*).
   - Mengubah keterangan ***hardcode* `"Suara Jernih"`** pada kartu Indikator Suara menjadi status dinamis yang akurat sesuai kondisi perangkat: **`Siaga (Idle)`**, **`Merekam Aktif (16 kHz)`**, atau **`Mikrofon Nonaktif`**.
   - Animasi gelombang suara (*waveform*) kini hanya bergerak saat `deviceState === 'listening'` dan diam saat `idle` maupun `muted`.
3. **Penampilan Transkrip Live Per Chunk 30 Detik (`liveChunks`):**
   - Membaca kolom `meetings.transcript` secara berkala selama rapat berlangsung dan menampilkan potongan transkrip 30 detik yang dikirim oleh ESP32 / Google Colab secara *real-time* di panel **"Catatan Percakapan Langsung"**.

---

### E. `mochinote/supabase/functions/ingest-audio/index.ts`
1. **Dukungan Pengiriman Audio Bertahap (*Smart Chunking 30 Detik*):**
   - Menambahkan penanganan parameter `is_chunk: true` dan `chunk_index`.
   - Jika `is_chunk === true` (potongan suara 30 detik saat rapat masih berjalan), fungsi akan menambahkan (*append*) teks transkrip potongan tersebut ke `meetings.transcript` **tanpa** mengubah status rapat menjadi `completed` dan **tanpa** mematikan ESP32 ke `idle`.
   - Jika `is_chunk === false` (potongan terakhir saat rapat ditutup), fungsi akan merangkum keseluruhan transkrip menjadi *Executive Summary*, *Decisions*, dan *Action Items*, lalu menutup rapat menjadi `completed`.

---

## 2. Perubahan pada Firmware ESP32-S3 (`robot_notulensi.ino` & `sketch_sep17a.ino`)

1. **Sinkronisasi 2 Arah dengan Dashboard (`cloudSyncTask` & `pollDashboardCommand`):**
   - Menambahkan *background task* di **Core 0** yang setiap **2 detik** membaca `GET /rest/v1/device_status?id=eq.mochi-01&select=state,active_meeting_id`.
   - Jika pengguna mengubah mode dari Dashboard Web (*Mulai Rapat*, *Mute/Unmute*, *Selesaikan Rapat*), ESP32 otomatis mengeksekusi perubahan tersebut lewat `applyRemoteCommand()`.
2. **Smart Audio Chunking 30 Detik + Overlap 2 Detik (`uploadAudioChunk30s`):**
   - Sesuai jurnal dosen (*"Optimisasi Whisper Speech-to-Text Bahasa Indonesia dengan Hybrid Cloud dan Multi-Engine"*, ELKOM Vol. 18 No. 1, Juli 2025), perekaman di PSRAM dipotong setiap **30 detik** (`CHUNK_DURATION_SEC = 30`) dengan menyisakan **overlap 2 detik** (`CHUNK_OVERLAP_SEC = 2`) menggunakan `memmove` agar kalimat di perbatasan potongan tidak terputus.
   - Terhubung langsung ke URL publik Ngrok Google Colab (`#define COLAB_NGROK_URL "https://armory-poker-unstamped.ngrok-free.dev"`) dengan header `ngrok-skip-browser-warning: true`.
3. **Perbaikan Hardware (Anti-Flicker LCD, Stopwatch Maju, & Suara Speaker):**
   - **Anti-Flicker LCD GC9A01:** Menghapus `fillScreen` berulang saat animasi mulut Mochi berbicara (`updateMochiMouthOnly`) dan memberi *debounce* 350ms pada mode teks.
   - **Stopwatch Maju di LCD:** Mengubah tampilan waktu di layar bulat saat mode `LISTENING` dari hitung mundur `15:00` menjadi hitung maju (`00:00`, `00:01`, dst.).
   - **Perbaikan Suara Speaker MAX98357A:** Mengganti pemanggilan `i2s_zero_dma_buffer` yang memotong gelombang suara terlalu cepat dengan dorongan 256 sampel hening (`0`) ke antrean DMA dan menaikkan amplitudo ke `14000` agar bunyi *beep* terdengar jelas tanpa dengung (*anti-buzzing*).
   - **Stabilitas Ringlight WS2812:** Membatasi pengiriman sinyal RMT NeoPixel hanya saat ganti warna pada mode statis (`IDLE` / `MUTED`) dan tiap 80ms pada mode animasi (`LISTENING` / `PROCESSING`).

---

## 3. Penambahan Server AI Google Colab (`MochiNote_Google_Colab_Server.ipynb`)

File Jupyter Notebook baru yang mengimplementasikan arsitektur dari jurnal dosen secara lengkap:
1. **4-Stage Audio Preprocessing Pipeline:**
   - *Audio Normalization* (`pydub.effects.normalize`)
   - Standarisasi `16 kHz` Mono
   - *Non-Stationary Noise Reduction* (`noisereduce`, `prop_decrease=0.80`)
   - *Silence Trimming* di bawah `-20 dB` (`librosa.effects.trim(top_db=20)`) + *Smart Chunking 30s (Overlap 2s)*.
2. **Multi-Engine Whisper (`OptimizedWhisperEngine`):**
   - Engine utama **`Faster-Whisper large-v3`** di GPU Tesla T4 (`float16`, `beam_size=5`, `best_of=5`, `temperature=0.0`, `vad_filter=True`, dan `initial_prompt` Bahasa Indonesia) dengan *fallback* otomatis ke OpenAI Whisper.
3. **5 Endpoint REST API Flask + Ngrok + Update Otomatis ke Supabase:**
   - `/health`, `/models`, `/switch_model`, `/transcribe`, dan `/transcribe_batch`.

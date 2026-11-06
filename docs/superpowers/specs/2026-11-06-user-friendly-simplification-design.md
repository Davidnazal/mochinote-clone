# Design Specification: User-Friendly UI Simplification & Jargon Removal

| Field | Value |
|---|---|
| **Project** | Mochi Dashboard |
| **Feature** | Simplification for Non-Technical Users (De-cluttering & Human Copywriting) |
| **Date** | 2026-11-06 |
| **Status** | Approved by User |

---

## 1. Goal

Menyederhanakan antarmuka Mochi Dashboard agar ramah bagi pengguna awam (non-teknis) dengan menghapus seluruh jargon rekayasa perangkat keras/AI (`ESP32-S3`, `SPI 40MHz`, `INMP441`, `Cap 100nF`, `Supabase CDC`, `dBm`, `Groq Whisper`) serta menghilangkan panel-panel telemetri yang membuat tampilan terasa penuh dan rumit.

---

## 2. Changes by Component

### 2.1 `Navbar.tsx` & `App.tsx`
- Hapus badge telemetri WiFi `-48 dBm` & `ESP32-S3` di navbar.
- Gunakan 1 indikator status perangkat yang ramah manusia:
  - `Siap Merekam` / `Sedang Merekam` / `Memproses Catatan` / `Mikrofon Mati` / `Alat Terputus`.
- Sederhanakan label menu menjadi **Beranda** dan **Rapat Berlangsung**.
- Sederhanakan footer menjadi **"Mochi — Asisten Catatan Rapat Otomatis"**.

### 2.2 `DashboardView.tsx`
- Hapus eyebrow `DASHBOARD AMBIENT • ESP32-S3 IoT NODE`.
- Hapus tombol `Simulasi Data [PjBL]` di header dan kartu `Demo Mode Siap (US-7) [SIDANG PJBL]` di bawah halaman.
- Hapus blok besar **Hardware Companion Bar** beserta 4 kartu indikator teknisnya (`USB-C PD 5.1V`, `WiFi -48 dBm`, `INMP441 I2S`, `Supabase CDC Live`).
- Fokuskan halaman pada:
  1. Header bersih + tombol **"+ Mulai Rapat Baru"**.
  2. 3 Kartu Ringkasan: **Total Rapat**, **Tugas Belum Selesai**, dan **Rata-rata Durasi**.
  3. Pencarian, Filter, dan Daftar Riwayat Rapat.

### 2.3 `LiveMeetingView.tsx`
- Hapus istilah `Companion Circular LCD (GC9A01 240x240)`, `SPI 40MHz`, `INMP441 I2S Buffer OK`, dan `Groq AI Latensi < 1.18s`.
- Hapus istilah `INMP441 Acoustic Level`, `Noise Floor: -42 dBFS`, dan `Kapasitor Decoupling Aktif (SNR 61 dBA)`.
- Hapus kartu `Mochi Hardware Companion Node (ESP32-S3-WROOM-1 · IP 192.168.1.144 · I2S 48kHz)`.
- Hapus badge `Groq Whisper v3 Large` dan subjudul `Streaming low-latency chunks via Supabase CDC`.
- Fokuskan halaman pada **Waktu Rapat (Timer)**, **Indikator Suara Mikrofon**, dan **Transkrip Percakapan Langsung**.

### 2.4 `MeetingDetailView.tsx`
- Hapus badge `Selesai Diproses oleh Llama 3 (0.8s)`, `ESP32-S3 Stream`, dan `Groq + Llama 3`.
- Hapus 4 kartu Bento teknis (`Transkripsi ASR 1.1s`, `Ringkasan LLM 840ms`, `Kualitas Sinyal Audio 48dB SNR Cap 100nF`).
- Fokuskan halaman langsung pada **Judul & Informasi Waktu Rapat**, **Tombol Ekspor/Bagikan**, **Ringkasan Rapat**, **Keputusan Penting**, **Daftar Tugas**, dan **Transkrip Lengkap**.

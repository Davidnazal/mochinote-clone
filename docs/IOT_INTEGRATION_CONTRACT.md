# Interface Control Document & IoT Integration Contract
## Mochi Hardware Companion (ESP32-S3) ↔ Cloud Backend (Supabase)

Dokumen ini adalah kontrak teknis resmi (*Integration Contract*) yang ditujukan bagi tim/developer firmware ESP32-S3. Dokumen ini mendefinisikan seluruh spesifikasi komunikasi, endpoint API, format payload audio, siklus state machine, dan contoh kode implementasi agar robot fisik Mochi dapat tersambung secara mulus ke ekosistem cloud dan Web Dashboard.

---

## 1. Topologi Sistem & Alur Komunikasi

```
┌─────────────────────────────────┐
│     Robot Fisik Mochi           │
│     (ESP32-S3 + INMP441)        │
└────────────────┬────────────────┘
                 │
                 │ 1. WiFi (WPA2/Personal)
                 │ 2. HTTPS POST (Port 443)
                 ▼
┌─────────────────────────────────┐
│     Supabase Edge Functions     │
│   - update-device-status        │
│   - start-meeting               │
│   - end-meeting                 │
│   - ingest-audio                │
└────────────────┬────────────────┘
                 │
                 ├──────────────────────────────┐
                 ▼                              ▼
┌─────────────────────────────────┐   ┌─────────────────────────────────┐
│   PostgreSQL Database           │   │   Groq AI Processing Pipeline   │
│   (Realtime WebSocket CDC)      │   │   - Whisper large-v3 (STT)      │
└────────────────┬────────────────┘   │   - LLaMA 3.3 70B (Summarizer)  │
                 │                    └─────────────────────────────────┘
                 ▼
┌─────────────────────────────────┐
│   Mochi Web Dashboard           │
│   (Browser Peserta / Dosen)     │
└─────────────────────────────────┘
```

> **Prinsip Utama:** Perangkat ESP32 **tidak** membuka koneksi socket langsung ke browser pengguna. Seluruh komunikasi bersifat *cloud-mediated* melalui HTTP POST ke Supabase Edge Functions. Dashboard browser menerima perubahan status secara reaktif via Supabase Realtime WebSocket (< 1 detik).

---

## 2. Kredensial & Konfigurasi Cloud

Developer firmware **wajib** menyematkan kredensial berikut ke dalam konfigurasi `config.h` atau environment firmware:

| Parameter | Nilai Resmi |
|---|---|
| **Base Endpoint URL** | `https://qpbarnvnapkfnntvbnjx.supabase.co` |
| **API Header Key** | `apikey` dan `Authorization: Bearer <ANON_KEY>` |
| **Supabase Anon Key** | `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFwYmFybnZuYXBrZm5udHZibmp4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQyMzMxNDIsImV4cCI6MjA5OTgwOTE0Mn0.uFjp1rEkufNSMxi835GhskftploqsoopJWRkOXwVCok` |
| **Device ID** | `"mochi-01"` *(hardcoded / default unit)* |

---

## 3. Spesifikasi Hardware & State Machine Indikator

Robot Mochi memiliki 4 state utama yang harus disinkronkan antara hardware (LED NeoPixel + Layar GC9A01) dan Web Dashboard:

| State String | Arti Kondisi | Indikator LED NeoPixel | Tampilan Layar GC9A01 | Tindakan ESP32 |
|---|---|---|---|---|
| `"idle"` | Siaga / Rapat Selesai | Hijau Stabil (`#10B981`) | Wajah ramah / Jam standby | Kirim heartbeat tiap 10 detik. Mikrofon standby. |
| `"listening"` | Sedang merekam rapat | Biru Pulsing (`#3B82F6`) | Countdown timer 15:00 & bar audio | Stream/buffer audio dari INMP441 ke PSRAM. |
| `"muted"` | Mikrofon dinonaktifkan | Merah Stabil (`#EF4444`) | Ikon mikrofon dicoret | Hentikan sementara penulisan buffer audio. |
| `"processing"` | AI sedang memproses | Kuning Berputar (`#F59E0B`)| Spinner / Animasi loading | Kirim payload audio ke cloud, tunggu notulen selesai. |

---

## 4. Kontrak Spesifikasi Endpoint API (Edge Functions)

Seluruh permintaan HTTP dari ESP32 **harus** menyertakan header wajib berikut:
```http
Content-Type: application/json
apikey: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFwYmFybnZuYXBrZm5udHZibmp4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQyMzMxNDIsImV4cCI6MjA5OTgwOTE0Mn0.uFjp1rEkufNSMxi835GhskftploqsoopJWRkOXwVCok
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFwYmFybnZuYXBrZm5udHZibmp4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQyMzMxNDIsImV4cCI6MjA5OTgwOTE0Mn0.uFjp1rEkufNSMxi835GhskftploqsoopJWRkOXwVCok
```

---

### Endpoint 1: Heartbeat & Status Telemetri Perangkat
Digunakan agar dashboard mendeteksi bahwa robot dalam kondisi aktif (*online*) dan menampilkan kekuatan sinyal WiFi.

* **Path:** `/functions/v1/update-device-status`
* **Method:** `POST`
* **Interval:** Setiap **5 hingga 10 detik** saat standby maupun merekam.
* **Request Body:**
  ```json
  {
    "state": "idle",       // Pilihan: "idle" | "listening" | "muted" | "processing"
    "wifi_rssi": -55       // Integer (dBm sinyal WiFi)
  }
  ```
* **Success Response (HTTP 200):**
  ```json
  {
    "status": "ok",
    "state": "idle",
    "wifi_rssi": -55
  }
  ```
* **SLA & Toleransi:** Jika dashboard tidak menerima heartbeat selama **> 30 detik**, status perangkat di antarmuka web otomatis ditandai sebagai **`Disconnected`** (abu-abu).

---

### Endpoint 2: Memulai Sesi Rapat Baru
Dipanggil saat pengguna menekan tombol fisik *"Start Meeting"* di badan robot Mochi.

* **Path:** `/functions/v1/start-meeting`
* **Method:** `POST`
* **Request Body:**
  ```json
  {
    "title": "Daily Standup Tim" // Opsional, default: "Daily Standup"
  }
  ```
* **Success Response (HTTP 200):**
  ```json
  {
    "meeting_id": "d3956464-0b7b-4dcc-b5aa-40bc5743ba91",
    "status": "recording"
  }
  ```
* **Tindakan Firmware:**
  1. Simpan string `meeting_id` ke dalam RAM ESP32.
  2. Alihkan NeoPixel ke warna Biru (`#3B82F6`).
  3. Nyalakan timer countdown di layar GC9A01 (15:00).
  4. Buka interface I2S dan simpan rekaman audio ke buffer PSRAM atau kartu SD lokal.

---

### Endpoint 3: Mengakhiri Sesi Rapat
Dipanggil saat pengguna menekan tombol *"Stop Meeting"* di badan robot atau saat timer standup 15 menit habis.

* **Path:** `/functions/v1/end-meeting`
* **Method:** `POST`
* **Request Body:**
  ```json
  {
    "meeting_id": "d3956464-0b7b-4dcc-b5aa-40bc5743ba91" // Wajib disertakan
  }
  ```
* **Success Response (HTTP 200):**
  ```json
  {
    "meeting_id": "d3956464-0b7b-4dcc-b5aa-40bc5743ba91",
    "status": "processing",
    "duration_seconds": 842
  }
  ```
* **Tindakan Firmware:** Hentikan perekaman audio dan segera kirim berkas suara ke Endpoint 4 (`ingest-audio`).

---

### Endpoint 4: Ingest Audio & Ekstraksi AI (Groq Pipeline)
Mengunggah rekaman suara untuk diproses oleh Speech-to-Text Whisper dan LLaMA 3.

* **Path:** `/functions/v1/ingest-audio`
* **Method:** `POST`
* **Spesifikasi Berkas Audio (Standar Emas Whisper):**
  * **Format:** WAV (Header RIFF standar)
  * **Sampling Rate:** `16000 Hz` (16 kHz) — *Wajib: Sesuai rekomendasi Fathony et al. (ELKOM 2025) untuk akurasi Whisper optimal.*
  * **Bit Depth:** `16-bit Signed Integer (PCM)`
  * **Channels:** `Mono (1 channel)` (L/R pin INMP441 dihubungkan ke GND untuk Left Channel)
  * **Encoding:** Base64 string
* **Request Body:**
  ```json
  {
    "meeting_id": "d3956464-0b7b-4dcc-b5aa-40bc5743ba91",
    "audio_base64": "UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA..."
  }
  ```
* **Success Response (HTTP 200):**
  ```json
  {
    "meeting_id": "d3956464-0b7b-4dcc-b5aa-40bc5743ba91",
    "status": "completed",
    "decisions_count": 2,
    "action_items_count": 3
  }
  ```
* **Tindakan Firmware:** Setelah response 200 diterima, kembalikan NeoPixel ke warna Hijau (`#10B981` / state `"idle"`).

---

### 4.1 Mitigasi Timeout & Batas Memori Audio (Pelajaran Jurnal ELKOM 2025)

> [!WARNING]
> **Pencegahan Kegagalan Jaringan & Crash Memori:**
> Pada eksperimen jurnal Fathony et al. (2025), pengiriman berkas suara besar (> 50 MB) secara utuh dalam format Base64 mengalami **kegagalan total (network timeout & SSL handshake drop)**. Selain itu, ESP32-S3 hanya memiliki SRAM internal ~512 KB, sehingga rekaman rapat 10–15 menit akan langsung memicu *Out of Memory (OOM) Panic* jika disimpan di SRAM internal.

**Aturan Wajib Firmware ESP32-S3:**
1. **Gunakan Eksternal PSRAM:** Alokasikan buffer perekaman audio menggunakan `ps_malloc()` di modul PSRAM 8 MB ESP32-S3, jangan gunakan `malloc()` biasa di SRAM internal.
2. **Batasi Ukuran Payload per Request:**
   - Jangan menumpuk rekaman rapat 30 menit ke dalam satu string Base64 tunggal (ukuran WAV uncompressed 16kHz 16-bit mono adalah ~1,92 MB per menit audio; Base64 menambah overhead 33% menjadi ~2,5 MB per menit).
   - **Rekomendasi Praktis:** Kirim rekaman dalam segmen 60–120 detik (payload base64 ~2,5–5 MB) atau gunakan microSD lokal sebagai temporary buffer sebelum transmisi.
3. **HTTP Client Timeout:** Berikan `http.setTimeout(60000)` (minimal 60 detik) untuk mengantisipasi jeda transmisi WiFi dan inferensi cloud.

---

### 4.2 Silence Gate & Deteksi Aktivitas Suara (VAD Sederhana)

> [!IMPORTANT]
> **Mencegah Fenomena Looping Hallucination (Kasus WER 645%):**
> Jurnal ELKOM 2025 mengungkap bahwa Whisper sangat rentan menghasilkan *insertion error* masif (mengulang-ulang kalimat acak tanpa henti) saat disajikan audio hening (*silence*) atau suara dengung mic berkepanjangan tanpa ada percakapan manusia.

**Implementasi Silence Gate di ESP32:**
Firmware harus menghitung energi amplitudo *Root Mean Square* (RMS) pada setiap buffer audio PCM 16-bit:
$$\text{RMS} = \sqrt{\frac{1}{N} \sum_{i=1}^{N} x[i]^2}$$
* **Threshold Hening:** Jika nilai $\text{RMS} < 250$ (ambang batas hening ruangan rapat), tandai sebagai audio kosong (*idle silence*).
* **Hemat Bandwidth & Akurasi:** Jika peserta rapat sedang istirahat atau diam selama > 10 detik, firmware tidak perlu mengonsumsi kuota pengiriman audio kosong ke cloud.

---

## 5. Referensi Kode C++ Firmware (Arduino IDE / PlatformIO)

Salin struktur pustaka berikut untuk integrasi cepat di ESP32-S3:

```cpp
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <driver/i2s.h>
#include <math.h>

// ==========================================
// KONFIGURASI JARINGAN & CLOUD SUPABASE
// ==========================================
const char* WIFI_SSID     = "NAMA_WIFI_ANDA";
const char* WIFI_PASSWORD = "PASSWORD_WIFI";

const char* SUPABASE_BASE_URL = "https://qpbarnvnapkfnntvbnjx.supabase.co";
const char* SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFwYmFybnZuYXBrZm5udHZibmp4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQyMzMxNDIsImV4cCI6MjA5OTgwOTE0Mn0.uFjp1rEkufNSMxi835GhskftploqsoopJWRkOXwVCok";

// ==========================================
// KONFIGURASI I2S MIKROFON INMP441 (16kHz 16-bit Mono)
// ==========================================
#define I2S_PORT         I2S_NUM_0
#define I2S_SCK_PIN      GPIO_NUM_14 // BCLK / Serial Clock
#define I2S_WS_PIN       GPIO_NUM_15 // WS / Word Select (LRC)
#define I2S_SD_PIN       GPIO_NUM_32 // SD / Serial Data IN
#define SAMPLE_RATE      16000       // 16 kHz (Standar Emas Whisper)
#define SILENCE_RMS_TH   250         // Ambang batas hening (VAD threshold)

String currentMeetingId = "";
unsigned long lastHeartbeatTime = 0;
const unsigned long HEARTBEAT_INTERVAL = 8000; // Kirim tiap 8 detik

// Helper untuk set header standar Supabase
void applyHeaders(HTTPClient &http) {
  http.addHeader("Content-Type", "application/json");
  http.addHeader("apikey", SUPABASE_ANON_KEY);
  http.addHeader("Authorization", String("Bearer ") + SUPABASE_ANON_KEY);
}

// 0. INISIALISASI I2S INMP441
void initI2S() {
  i2s_config_t i2s_config = {
    .mode = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_RX),
    .sample_rate = SAMPLE_RATE,
    .bits_per_sample = I2S_BITS_PER_SAMPLE_16BIT,
    .channel_format = I2S_CHANNEL_FMT_ONLY_LEFT, // INMP441 L/R pin dihubungkan ke GND
    .communication_format = I2S_COMM_FORMAT_STAND_I2S,
    .intr_alloc_flags = ESP_INTR_FLAG_LEVEL1,
    .dma_buf_count = 4,
    .dma_buf_len = 512,
    .use_apll = false
  };

  i2s_pin_config_t pin_config = {
    .bck_io_num = I2S_SCK_PIN,
    .ws_io_num = I2S_WS_PIN,
    .data_out_num = I2S_PIN_NO_CHANGE,
    .data_in_io_num = I2S_SD_PIN
  };

  i2s_driver_install(I2S_PORT, &i2s_config, 0, NULL);
  i2s_set_pin(I2S_PORT, &pin_config);
  Serial.println("[I2S] Driver terpasang pada 16kHz 16-bit Mono.");
}

// Helper kalkulasi RMS untuk Silence Gate (VAD)
float calculateRMS(int16_t* samples, int count) {
  int64_t sumSquare = 0;
  for (int i = 0; i < count; i++) {
    sumSquare += (int32_t)samples[i] * samples[i];
  }
  return sqrt(sumSquare / (float)count);
}

// 1. PENGIRIMAN HEARTBEAT
void sendHeartbeat(const char* state) {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  String url = String(SUPABASE_BASE_URL) + "/functions/v1/update-device-status";
  http.begin(url);
  applyHeaders(http);

  StaticJsonDocument<128> doc;
  doc["state"] = state;          // "idle", "listening", "muted", "processing"
  doc["wifi_rssi"] = WiFi.RSSI();

  String payload;
  serializeJson(doc, payload);

  int httpCode = http.POST(payload);
  if (httpCode > 0) {
    Serial.printf("[HEARTBEAT] Sukses (HTTP %d)\n", httpCode);
  } else {
    Serial.printf("[HEARTBEAT] Gagal: %s\n", http.errorToString(httpCode).c_str());
  }
  http.end();
}

// 2. MULAI RAPAT (START MEETING)
bool startMeeting(String title) {
  if (WiFi.status() != WL_CONNECTED) return false;

  HTTPClient http;
  String url = String(SUPABASE_BASE_URL) + "/functions/v1/start-meeting";
  http.begin(url);
  applyHeaders(http);

  StaticJsonDocument<128> doc;
  doc["title"] = title;

  String payload;
  serializeJson(doc, payload);

  int httpCode = http.POST(payload);
  if (httpCode == 200) {
    String response = http.getString();
    StaticJsonDocument<256> resDoc;
    deserializeJson(resDoc, response);
    currentMeetingId = resDoc["meeting_id"].as<String>();
    Serial.printf("[START] Rapat dimulai! ID: %s\n", currentMeetingId.c_str());
    http.end();
    return true;
  }
  http.end();
  return false;
}

// 3. AKHIRI RAPAT (END MEETING)
bool endMeeting() {
  if (WiFi.status() != WL_CONNECTED || currentMeetingId == "") return false;

  HTTPClient http;
  String url = String(SUPABASE_BASE_URL) + "/functions/v1/end-meeting";
  http.begin(url);
  applyHeaders(http);

  StaticJsonDocument<128> doc;
  doc["meeting_id"] = currentMeetingId;

  String payload;
  serializeJson(doc, payload);

  int httpCode = http.POST(payload);
  http.end();
  return (httpCode == 200);
}

// 4. INGEST REKAMAN AUDIO KE AI (BASE64 WAV DENGAN PSRAM & TIMEOUT GUARD)
bool ingestAudio(String base64WavData) {
  if (WiFi.status() != WL_CONNECTED || currentMeetingId == "") return false;

  HTTPClient http;
  String url = String(SUPABASE_BASE_URL) + "/functions/v1/ingest-audio";
  http.begin(url);
  applyHeaders(http);
  http.setTimeout(60000); // 60 detik timeout untuk transmisi & inferensi Groq LPU

  // Membangun payload JSON (gunakan PSRAM jika ukuran string besar)
  String payload = "{\"meeting_id\":\"" + currentMeetingId + "\",\"audio_base64\":\"" + base64WavData + "\"}";

  int httpCode = http.POST(payload);
  if (httpCode == 200) {
    Serial.println("[INGEST] Berhasil diproses AI dan tersimpan ke notulen.");
    currentMeetingId = ""; // Reset setelah sukses
    http.end();
    return true;
  } else {
    Serial.printf("[INGEST] Gagal HTTP %d: %s\n", httpCode, http.getString().c_str());
  }
  http.end();
  return false;
}

void setup() {
  Serial.begin(115200);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi terhubung!");

  // Inisialisasi mikrofon I2S
  initI2S();
}

void loop() {
  // Jalankan heartbeat berkala
  if (millis() - lastHeartbeatTime > HEARTBEAT_INTERVAL) {
    lastHeartbeatTime = millis();
    sendHeartbeat("idle");
  }

  // Tambahkan pembacaan tombol hardware di sini:
  // Jika tombol Start ditekan -> startMeeting("Daily Standup");
  // Jika tombol Stop ditekan  -> endMeeting(); ingestAudio(audioData);
}
```

---

## 6. Uji Mandiri Menggunakan Terminal (Bagi Tim IoT)

Tim hardware dapat memverifikasi bahwa endpoint bekerja tanpa perlu membuka antarmuka browser:

### Uji 1: Kirim Heartbeat
```bash
curl -i -X POST https://qpbarnvnapkfnntvbnjx.supabase.co/functions/v1/update-device-status \
  -H "Content-Type: application/json" \
  -H "apikey: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFwYmFybnZuYXBrZm5udHZibmp4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQyMzMxNDIsImV4cCI6MjA5OTgwOTE0Mn0.uFjp1rEkufNSMxi835GhskftploqsoopJWRkOXwVCok" \
  -d '{"state": "listening", "wifi_rssi": -48}'
```
*Hasil yang diharapkan: HTTP 200 OK dengan payload `{"status":"ok","state":"listening","wifi_rssi":-48}`.*

### Uji 2: Mulai Sesi Rapat
```bash
curl -i -X POST https://qpbarnvnapkfnntvbnjx.supabase.co/functions/v1/start-meeting \
  -H "Content-Type: application/json" \
  -H "apikey: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFwYmFybnZuYXBrZm5udHZibmp4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQyMzMxNDIsImV4cCI6MjA5OTgwOTE0Mn0.uFjp1rEkufNSMxi835GhskftploqsoopJWRkOXwVCok" \
  -d '{"title": "Test Rapat dari Hardware"}'
```
*Hasil yang diharapkan: HTTP 200 OK dengan `meeting_id` UUID baru.*

---

## 7. Checklist Kesiapan Integrasi

Sebelum robot Mochi diintegrasikan secara final, pastikan tim hardware telah mencentang seluruh poin berikut:
- [ ] ESP32 dapat terhubung ke WiFi kampus/lokal dengan stabil.
- [ ] ESP32 rutin mengirim heartbeat setiap ≤ 10 detik (verifikasi dashboard tidak pernah "Disconnected").
- [ ] Format audio I2S INMP441 dikonfigurasi pada **16 kHz 16-bit Mono (Left Channel)** sesuai standar input Whisper.
- [ ] Alokasi buffer audio menggunakan memori eksternal PSRAM (`ps_malloc`) untuk mencegah *Out-of-Memory panic* pada SRAM internal.
- [ ] Implementasi kalkulasi RMS / Silence Threshold untuk mencegah pengiriman suara hening berlama-lama yang memicu *looping hallucination* Whisper.
- [ ] Timeout HTTP client diatur minimal 60 detik (`http.setTimeout(60000)`).
- [ ] Header HTTP `apikey` dan `Authorization` disematkan pada setiap request.
- [ ] Respons HTTP 200 ditangani dengan benar pada state machine firmware.


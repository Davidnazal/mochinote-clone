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
* **Spesifikasi Berkas Audio:**
  * **Format:** WAV (Header RIFF standar)
  * **Sampling Rate:** `16000 Hz` (16 kHz)
  * **Bit Depth:** `16-bit Signed Integer (PCM)`
  * **Channels:** `Mono (1 channel)`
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

## 5. Referensi Kode C++ Firmware (Arduino IDE / PlatformIO)

Salin struktur pustaka berikut untuk integrasi cepat di ESP32:

```cpp
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

// ==========================================
// KONFIGURASI JARINGAN & CLOUD SUPABASE
// ==========================================
const char* WIFI_SSID     = "NAMA_WIFI_ANDA";
const char* WIFI_PASSWORD = "PASSWORD_WIFI";

const char* SUPABASE_BASE_URL = "https://qpbarnvnapkfnntvbnjx.supabase.co";
const char* SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFwYmFybnZuYXBrZm5udHZibmp4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQyMzMxNDIsImV4cCI6MjA5OTgwOTE0Mn0.uFjp1rEkufNSMxi835GhskftploqsoopJWRkOXwVCok";

String currentMeetingId = "";
unsigned long lastHeartbeatTime = 0;
const unsigned long HEARTBEAT_INTERVAL = 8000; // Kirim tiap 8 detik

// Helper untuk set header standar Supabase
void applyHeaders(HTTPClient &http) {
  http.addHeader("Content-Type", "application/json");
  http.addHeader("apikey", SUPABASE_ANON_KEY);
  http.addHeader("Authorization", String("Bearer ") + SUPABASE_ANON_KEY);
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

// 4. INGEST REKAMAN AUDIO KE AI (BASE64 WAV)
bool ingestAudio(String base64WavData) {
  if (WiFi.status() != WL_CONNECTED || currentMeetingId == "") return false;

  HTTPClient http;
  String url = String(SUPABASE_BASE_URL) + "/functions/v1/ingest-audio";
  http.begin(url);
  applyHeaders(http);
  http.setTimeout(45000); // Berikan toleransi timeout 45 detik untuk inferensi Groq

  // Catatan: Gunakan payload stream atau buffer PSRAM jika payload audio berukuran besar (> 500KB)
  String payload = "{\"meeting_id\":\"" + currentMeetingId + "\",\"audio_base64\":\"" + base64WavData + "\"}";

  int httpCode = http.POST(payload);
  if (httpCode == 200) {
    Serial.println("[INGEST] Berhasil diproses AI dan tersimpan ke notulen.");
    currentMeetingId = ""; // Reset setelah sukses
    http.end();
    return true;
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
- [ ] Format audio I2S INMP441 dikonfigurasi pada 16kHz 16-bit Mono.
- [ ] Header HTTP `apikey` dan `Authorization` disematkan pada setiap request.
- [ ] Respons HTTP 200 ditangani dengan benar pada state machine firmware.

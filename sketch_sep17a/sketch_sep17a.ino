// ============================================================================
// MOCHINOTE IOT - ESP32-S3 N16R8 FIRMWARE
// ============================================================================
// Hardware:
// - LCD Bulat GC9A01 1.28" 240x240 : CS=10, DC=9, RST=13, MOSI=11, SCLK=12
// - Microphone INMP441 (I2S_NUM_0) : WS=4, SCK=5, SD=6 (16 kHz, 16-bit Mono)
// - Push Button (Active-LOW)       : GPIO 7 -> GND (INPUT_PULLUP)
// - Ringlight RGB WS2812           : DI=14 (16 LED)
//
// Kontrol Tombol:
// - 1x Klik                : Ganti tampilan (Mochi -> Jam -> Teks)
// - 2x Klik di Mode Jam    : Ganti gaya jam (Digital -> Analog Bold -> Velg)
// - 2x Klik di Mode Teks   : Buka Captive Portal Setup Wi-Fi (192.168.4.1)
// - Tahan >= 2 detik       : Mulai / akhiri perekaman rapat (IDLE <-> LISTENING)
// - Tahan saat nyala/reset : Masuk langsung ke Setup Wi-Fi (MochiNote-Setup)
// ============================================================================

#include "driver/i2s.h"
#include "mbedtls/base64.h"
#include "watch_assets.h"
#include "wifi_portal_ui.h"
#include <Adafruit_NeoPixel.h>
#include <Arduino.h>
#include <Arduino_GFX_Library.h>
#include <DNSServer.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <SPI.h>
#include <WebServer.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <math.h>
#include <time.h>

// ================= 1. KONFIGURASI WIFI & SUPABASE =================
// Kosongkan WIFI_SSID/WIFI_PASSWORD agar perangkat baru membuka portal MochiNote-Setup (192.168.4.1)
#define WIFI_SSID ""
#define WIFI_PASSWORD ""
#define SUPABASE_BASE_URL "https://eadxlckhfalwmaqveriw.supabase.co"
#define SUPABASE_ANON_KEY                                                      \
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9."                                      \
  "eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVhZHhsY2toZmFsd21hcXZlcml3Iiwicm9sZSI6Im" \
  "Fub24iLCJpYXQiOjE3OTQzNzE1OTQsImV4cCI6MjEwOTk0NzU5NH0."                     \
  "xi8qCPPIGrz3W6x5z89TNbyzhecPBS7z2MpYHa6ciQw"
#define HEARTBEAT_INTERVAL_MS 8000UL

// Zona waktu NTP (WIB = UTC+7)
#define NTP_SERVER_1 "pool.ntp.org"
#define NTP_SERVER_2 "time.nist.gov"
#define GMT_OFFSET_SEC (7 * 3600)
#define DAYLIGHT_OFFSET_SEC 0

// Jam & tanggal awal saat offline (sebelum sinkronisasi NTP)
#define START_HOUR 11   // Jam (0 - 23)
#define START_MINUTE 18 // Menit (0 - 59)
#define START_DAY 6     // Tanggal (1 - 31)
#define START_MONTH 11  // Bulan (1 - 12)
#define START_WEEKDAY 5 // Hari: 0=SUN, 1=MON, 2=TUE, 3=WED, 4=THU, 5=FRI, 6=SAT

// ================= 2. KONFIGURASI PIN HARDWARE =================
// A. LCD GC9A01 (Hardware SPI)
#define TFT_CS 10
#define TFT_DC 9
#define TFT_RST 13
#define TFT_MOSI 11
#define TFT_SCLK 12

// B. Tactile Push Button (GPIO 7 -> GND, Active-LOW)
#define TOUCH_PIN 7
#define TOUCH_HOLD_MS 2000
#define TOUCH_TAP_MAX_MS 600
#define BUTTON_DEBOUNCE_MS 15
#define DOUBLE_CLICK_MS 500

// C. Microphone INMP441 (I2S_NUM_0)
#define MIC_WS 4
#define MIC_SCK 5
#define MIC_SD 6
#define MIC_SAMPLE_RATE 16000

// D. Speaker Amplifier MAX98357A (dinonaktifkan secara software)
#define SPK_LRC 10
#define SPK_BCLK 11
#define SPK_DOUT 3
#define SPK_SAMPLE_RATE 22050

// E. WS2812 RGB Ringlight
#define LED_PIN 14
#define NUM_LEDS 16
#define LED_BRIGHTNESS 80

// Buffer Rekaman PSRAM Ping-Pong & Smart Pause Chunking 22-30 Detik + VAD
// URL Opsional Ngrok (kosong = langsung pakai Supabase Edge Function + Groq Whisper)
#define COLAB_NGROK_URL ""
#define CHUNK_DURATION_SEC 30
#define CHUNK_MIN_MS 22000UL
#define CHUNK_INTERVAL_MS (CHUNK_DURATION_SEC * 1000UL)
#define MAX_RECORD_SECONDS 35
#define WAV_HEADER_SIZE 44
#define MAX_PCM_BYTES (MIC_SAMPLE_RATE * 2 * MAX_RECORD_SECONDS)
#define MAX_WAV_BYTES (WAV_HEADER_SIZE + MAX_PCM_BYTES)
#define VAD_QUIET_LEVEL 220
#define VAD_SPEECH_FRAME_LEVEL 260
#define VAD_QUIET_STREAK_MS 320

// ================= 3. ENUM MODE KERJA, TAMPILAN & EKSPRESI =================
enum WorkMode {
  MODE_IDLE = 0,      // State: "idle"       | NeoPixel: Hijau Stabil (#10B981)
  MODE_LISTENING = 1, // State: "listening"  | NeoPixel: Biru Pulsing (#3B82F6)
  MODE_MUTED = 2,     // State: "muted"      | NeoPixel: Merah Stabil (#EF4444)
  MODE_PROCESSING = 3 // State: "processing" | NeoPixel: Kuning Berputar (#F59E0B)
};

#define STANDUP_DURATION_SEC (15 * 60) // Countdown Timer 15:00 sesuai kontrak

enum DisplayMode {
  DISPLAY_MOCHI = 0, // Tampilan Wajah Dasai Mochi
  DISPLAY_CLOCK = 1, // Tampilan Jam (Digital 7-Seg / Analog Bold / Velg Mobil)
  DISPLAY_TEXT = 2   // Tampilan Status Teks (IDLE / WAITING / LISTENING / SPEAKING)
};

enum MochiFace {
  FACE_SMIRK = 0,         // Smirk / Playful
  FACE_ANGRY = 1,         // Marah: alis miring tajam + cemberut
  FACE_SLEEP_DROOL = 2,   // Tidur Mengiler
  FACE_LAUGH_SQUINT = 3,  // Tertawa (> o <)
  FACE_EXCITED_GREEN = 4, // Mata Hijau Neon Berbinar (Default Listening)
  FACE_NORMAL_HAPPY = 5,  // Mata Putih Kapsul Senyum (Default Idle)
  FACE_GLOW_HAPPY = 6,    // Senyum + Cahaya Samping (Processing)
  FACE_FLAT_BLINK = 7,    // Datar / Kedip (- _ -)
  FACE_BLUSH_KISS = 8,    // Pipi Pink Merona + Mulut '3'
  FACE_SLEEPY_O = 9,      // Mengantuk + Mulut 'o'
  FACE_SAD = 10,          // Sedih + air mata biru muda
  FACE_BORED = 11,        // Bosan: mata setengah tertutup datar
  FACE_HAPPY_ARC = 12,    // Senang Ceria (^ ^) + pipi pink + senyum lebar
  FACE_SHOCKED = 13       // Terkejut: mata lebar + mulut 'O'
};

// ================= 4. OBJEK DRIVER & VARIABEL GLOBAL =================
// Pakai Hardware SPI (16 MHz di begin()) agar cepat dan bebas glitch/hilang gambar
Arduino_DataBus *bus =
    new Arduino_ESP32SPI(TFT_DC, TFT_CS, TFT_SCLK, TFT_MOSI, GFX_NOT_DEFINED);
Arduino_GFX *gfx = new Arduino_GC9A01(bus, TFT_RST, 0, true);
Arduino_Canvas *clockCanvas = nullptr;
uint16_t *clockBgBuf = nullptr;
Adafruit_NeoPixel strip(NUM_LEDS, LED_PIN, NEO_GRB + NEO_KHZ800);

// Palet Warna RGB565
#define COL_BLACK 0x0000
#define COL_WHITE 0xFFFF
#define COL_GRAY 0x7BEF
#define COL_NEON_GREEN 0x9FF3 // #98FF98 Hijau Mochi
#define COL_MINT_GREEN 0x4EE9 // #4ADE80
#define COL_CYAN_GLOW 0x07BA  // #00F5D4 Angka Jam Utama
#define COL_SOFT_CYAN 0x6F5F  // #67E8F9 Angka Tanggal/Bulan
#define COL_AMBER_GOLD 0xFDE4 // #FBBF24 Hari (THU/FRI)
#define COL_CORAL_PINK 0xFB90 // #FB7185 Pipi Mochi & Label M/D
#define COL_MOUTH_RED 0xB0E4  // Merah gelap dalam mulut

WorkMode currentWorkMode = MODE_IDLE;
DisplayMode currentDisplayMode = DISPLAY_MOCHI;

// Variabel Sensor Sentuh / Push Button
bool touching = false;
bool longPressHandled = false;
unsigned long touchStartMs = 0;
bool pendingSingleTap = false;
bool secondTapDown = false;
unsigned long lastTapReleaseMs = 0;

// Variabel Audio (Double-Buffer Ping-Pong PSRAM + FreeRTOS Tasks)
#define BUFFER_SIZE 512
int32_t sBuffer[BUFFER_SIZE];
int smoothLevel = 0;
bool wasSpeaking = false;

uint8_t *psramWavBufs[2] = {nullptr, nullptr};
size_t slotPcmBytes[2] = {0, 0};
uint32_t slotSpeechFrames[2] = {0, 0};
int32_t slotMaxPeak[2] = {0, 0};
volatile bool slotUploading[2] = {false, false};
int activeRecSlot = 0;

volatile bool isRecordingActive = false;
volatile int latestMicVolume = 0;
volatile unsigned long quietStreakMs = 0;
volatile bool bufferFullWaiting = false;

SemaphoreHandle_t audioBufMutex = nullptr;
SemaphoreHandle_t netMutex = nullptr;
QueueHandle_t uploadQueue = nullptr;

enum AudioJobType {
  JOB_START_MEETING = 0,
  JOB_HEARTBEAT_LISTENING = 1,
  JOB_UPLOAD_CHUNK = 2
};

struct AudioUploadJob {
  AudioJobType type;
  int slot;
  size_t pcmBytes;
  uint32_t speechFrames;
  int32_t maxPeak;
  int seq;
  bool isFinal;
};

volatile bool finalProcessingComplete = false;
unsigned long processingStartedMs = 0;

// Variabel Cache UI (Supaya LCD tidak berkedip / flicker)
DisplayMode prevDisplayMode = (DisplayMode)(-1);
WorkMode prevWorkMode = (WorkMode)(-1);
String lastText = "";
uint16_t lastColor = 0;
uint16_t lastRingColor = 0;

MochiFace currentIdleFace = FACE_NORMAL_HAPPY;
MochiFace prevDrawnFace = (MochiFace)(-1);
int prevMouthBucket = -1;
unsigned long lastBlinkMs = 0;
unsigned long lastFaceSwitchMs = 0;
unsigned long tapReactionUntilMs = 0;
bool isBlinkingNow = false;

// Mode Jam: 0 = Digital 7-Seg, 1 = Analog Angka Besar, 2 = Velg Mobil + Angka
int clockStyle = 0;
int prevClockStyleRendered = -1;
bool clockStyleDirty = false;
int prevHr = -1, prevMn = -1, prevSec = -1, prevMo = -1, prevDy = -1, prevWday = -1;
bool prevColon = false;

// Mode Captive Portal Wi-Fi Setup & Multi-WiFi NVS (Preferences)
#define MAX_SAVED_WIFI 3
#define PORTAL_DNS_PORT 53
#define SETUP_AP_SSID "MochiNote-Setup"

struct WifiProfile {
  String ssid;
  String pass;
};

Preferences portalPrefs;
WifiProfile savedWifis[MAX_SAVED_WIFI];
int savedWifiCount = 0;
String runtimeNgrokUrl = String(COLAB_NGROK_URL);

DNSServer portalDns;
WebServer portalServer(80);
bool portalRoutesReady = false;
bool wifiSetupMode = false;
bool prevWifiSetupMode = false;
String setupConnectState = "idle"; // "idle" | "connecting" | "connected" | "failed"
String setupTargetSsid = "";
bool pendingStaConnect = false;
unsigned long pendingStaAtMs = 0;
unsigned long staAttemptStartMs = 0;
unsigned long setupAutoCloseAtMs = 0;
unsigned long pendingExitSetupAtMs = 0;
unsigned long lastStaRetryMs = 0;
int nextStaRetryIdx = 0;
bool setupScreenDirty = true;

void enterWifiSetupMode();
void exitWifiSetupMode();
void renderWifiSetupScreen(bool forceRedraw);

// ============================================================================
// BAGIAN AUDIO: MICROPHONE INMP441 & SPEAKER MAX98357A (ANTI-BUZZING)
// ============================================================================
void writeWavHeader(uint8_t *header, uint32_t pcmDataSize,
                    uint32_t sampleRate) {
  uint32_t fileSize = pcmDataSize + 36;
  uint32_t byteRate = sampleRate * 2;
  uint16_t blockAlign = 2;
  uint16_t bitsPerSample = 16;
  uint16_t audioFormat = 1;
  uint16_t numChannels = 1;
  uint32_t fmtChunkSize = 16;

  memcpy(header, "RIFF", 4);
  memcpy(header + 4, &fileSize, 4);
  memcpy(header + 8, "WAVEfmt ", 8);
  memcpy(header + 16, &fmtChunkSize, 4);
  memcpy(header + 20, &audioFormat, 2);
  memcpy(header + 22, &numChannels, 2);
  memcpy(header + 24, &sampleRate, 4);
  memcpy(header + 28, &byteRate, 4);
  memcpy(header + 32, &blockAlign, 2);
  memcpy(header + 34, &bitsPerSample, 2);
  memcpy(header + 36, "data", 4);
  memcpy(header + 40, &pcmDataSize, 4);
}

void setupMic() {
  // Buffer DMA 8 x 512 sampel (~256 ms pada 16 kHz) mencegah underrun saat SPI LCD aktif
  i2s_config_t config = {.mode = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_RX),
                         .sample_rate = MIC_SAMPLE_RATE,
                         .bits_per_sample = I2S_BITS_PER_SAMPLE_32BIT,
                         .channel_format = I2S_CHANNEL_FMT_ONLY_LEFT,
                         .communication_format = I2S_COMM_FORMAT_STAND_MSB,
                         .intr_alloc_flags = ESP_INTR_FLAG_LEVEL1,
                         .dma_buf_count = 8,
                         .dma_buf_len = 512,
                         .use_apll = false};

  i2s_pin_config_t pin_config = {.bck_io_num = MIC_SCK,
                                 .ws_io_num = MIC_WS,
                                 .data_out_num = -1,
                                 .data_in_num = MIC_SD};

  i2s_driver_install(I2S_NUM_0, &config, 0, NULL);
  i2s_set_pin(I2S_NUM_0, &pin_config);
}

void setupSpeaker() {
  // Alokasi Dual Ping-Pong PSRAM WAV Buffer & Kanvas Jam
  if (psramFound()) {
    psramWavBufs[0] = (uint8_t *)ps_malloc(MAX_WAV_BYTES);
    psramWavBufs[1] = (uint8_t *)ps_malloc(MAX_WAV_BYTES);
    Serial.printf("PSRAM 8MB Aktif: PingPong A=%p B=%p (%u bytes x2)\n",
                  psramWavBufs[0], psramWavBufs[1], (unsigned int)MAX_WAV_BYTES);

    clockBgBuf = (uint16_t *)ps_malloc(240 * 240 * sizeof(uint16_t));
    clockCanvas = new Arduino_Canvas(240, 240, gfx);
    if (!clockCanvas->begin(GFX_SKIP_OUTPUT_BEGIN)) {
      delete clockCanvas;
      clockCanvas = nullptr;
    }
  }
}

void playTone(int freq, int duration) {
  (void)freq;
  (void)duration;
}

void playModeVoiceOrBeep(WorkMode mode) {
  (void)mode;
}

// Task perekaman audio kontinyu (Core 1, Priority 2): tidak terblokir gambar LCD / HTTP TLS
void micRecordTask(void *param) {
  (void)param;
  for (;;) {
    size_t bytes_read = 0;
    esp_err_t err =
        i2s_read(I2S_NUM_0, sBuffer, sizeof(sBuffer), &bytes_read, pdMS_TO_TICKS(60));
    if (err != ESP_OK || bytes_read == 0) {
      vTaskDelay(pdMS_TO_TICKS(5));
      continue;
    }

    int count = bytes_read / sizeof(int32_t);
    if (count <= 0)
      continue;

    long sum = 0;
    int32_t framePeak = 0;
    for (int i = 0; i < count; i++) {
      int32_t val = sBuffer[i] >> 14;
      if (val > 32767)
        val = 32767;
      else if (val < -32768)
        val = -32768;
      int32_t av = abs(val);
      sum += av;
      if (av > framePeak)
        framePeak = av;
      sBuffer[i] = val;
    }

    int rawLevel = (int)(sum / count);
    int displayLevel = (rawLevel < 200) ? 0 : rawLevel;
    smoothLevel = (int)(smoothLevel * 0.7f + displayLevel * 0.3f);

    uint32_t frameMs =
        max(1U, (unsigned int)(((unsigned long)count * 1000UL) / MIC_SAMPLE_RATE));

    if (audioBufMutex &&
        xSemaphoreTake(audioBufMutex, pdMS_TO_TICKS(15)) == pdTRUE) {
      if (isRecordingActive) {
        latestMicVolume = smoothLevel;
        if (rawLevel < VAD_QUIET_LEVEL) {
          quietStreakMs += frameMs;
        } else {
          quietStreakMs = 0;
        }

        int slot = activeRecSlot;
        uint8_t *buf = psramWavBufs[slot];
        if (buf && !slotUploading[slot]) {
          if (rawLevel >= VAD_SPEECH_FRAME_LEVEL) {
            slotSpeechFrames[slot]++;
          }
          if (framePeak > slotMaxPeak[slot]) {
            slotMaxPeak[slot] = framePeak;
          }

          size_t availBytes = MAX_PCM_BYTES - slotPcmBytes[slot];
          size_t wantBytes = (size_t)count * sizeof(int16_t);
          size_t copyBytes = min(wantBytes, availBytes);
          if (copyBytes > 0) {
            int16_t *dst =
                (int16_t *)(buf + WAV_HEADER_SIZE + slotPcmBytes[slot]);
            size_t copySamples = copyBytes / sizeof(int16_t);
            for (size_t i = 0; i < copySamples; i++) {
              dst[i] = (int16_t)sBuffer[i];
            }
            slotPcmBytes[slot] += copyBytes;
          }
          if (slotPcmBytes[slot] >= MAX_PCM_BYTES) {
            bufferFullWaiting = true;
          }
        }
      } else {
        latestMicVolume = 0;
        quietStreakMs = 0;
      }
      xSemaphoreGive(audioBufMutex);
    }
  }
}

// ============================================================================
// BAGIAN WS2812 RGB RINGLIGHT (SESUAI BAGIAN 3 IOT_INTEGRATION_CONTRACT.md)
// ============================================================================
// - "idle"       : Hijau Stabil (#10B981 -> R:16, G:185, B:129)
// - "listening"  : Biru Pulsing (#3B82F6 -> R:59, G:130, B:246)
// - "muted"      : Merah Stabil (#EF4444 -> R:239, G:68, B:68)
// - "processing" : Kuning Berputar (#F59E0B -> R:245, G:158, B:11)
WorkMode prevLedMode = (WorkMode)(-1);
unsigned long lastLedUpdateMs = 0;

void updateLedRing(WorkMode mode, int volume) {
  (void)volume;
  unsigned long now = millis();

  // Untuk mode warna statis (IDLE / MUTED), hanya kirim sinyal RMT saat mode berubah
  if (mode == MODE_IDLE || mode == MODE_MUTED) {
    if (mode == prevLedMode)
      return;
    prevLedMode = mode;
    uint32_t col = (mode == MODE_IDLE) ? strip.Color(16, 185, 129)
                                       : strip.Color(239, 68, 68);
    for (int i = 0; i < NUM_LEDS; i++) {
      strip.setPixelColor(i, col);
    }
    strip.show();
    return;
  }

  // Untuk mode animasi (LISTENING / PROCESSING), batasi update tiap 80ms agar stabil
  if (now - lastLedUpdateMs < 80 && mode == prevLedMode)
    return;
  lastLedUpdateMs = now;
  prevLedMode = mode;

  if (mode == MODE_LISTENING) {
    // Biru Pulsing (#3B82F6)
    float pulse = (sinf(now / 350.0f) + 1.0f) * 0.5f;
    float factor = 0.25f + pulse * 0.75f;
    uint8_t r = (uint8_t)(59 * factor);
    uint8_t g = (uint8_t)(130 * factor);
    uint8_t b = (uint8_t)(246 * factor);
    for (int i = 0; i < NUM_LEDS; i++) {
      strip.setPixelColor(i, strip.Color(r, g, b));
    }
  } else {
    // Kuning Berputar (#F59E0B) saat "processing"
    strip.clear();
    int pos = (now / 80) % NUM_LEDS;
    strip.setPixelColor(pos, strip.Color(245, 158, 11));
  }
  strip.show();
}

// ============================================================================
// BAGIAN TAMPILAN LCD GC9A01 (1: TEKS, 2: 10 WAJAH MOCHI, 3: JAM DIGITAL RGB)
// ============================================================================
void drawThickSmile(int cx, int cy, int w, int h, uint16_t color,
                    int thickness) {
  for (int dx = -w; dx <= w; dx++) {
    float norm = (float)dx / (float)w;
    int yOffset = (int)(h * (1.0f - norm * norm));
    for (int t = 0; t < thickness; t++) {
      gfx->drawPixel(cx + dx, cy + yOffset + t, color);
    }
  }
}

// --- FONT PLUMP BITMAP ANTI-ALIASED 4-BIT ALPHA (PRESISI REFERENSI PLUMP) ---
void drawPlumpAssetText(const String &txt, int centerX, int centerY,
                        uint16_t fg) {
  const PlumpWordAsset *asset = nullptr;
  for (int i = 0; i < PLUMP_WORD_COUNT; i++) {
    if (txt.equals(PLUMP_WORDS[i].word)) {
      asset = &PLUMP_WORDS[i];
      break;
    }
  }
  if (!asset) {
    gfx->setTextSize(3);
    gfx->setTextColor(fg);
    int w = (int)txt.length() * 18;
    gfx->setCursor(centerX - w / 2, centerY - 11);
    gfx->print(txt);
    return;
  }

  uint8_t r8 = (fg >> 8) & 0xF8;
  r8 |= (r8 >> 5);
  uint8_t g8 = (fg >> 3) & 0xFC;
  g8 |= (g8 >> 6);
  uint8_t b8 = (fg << 3) & 0xF8;
  b8 |= (b8 >> 5);

  uint16_t lut[16];
  lut[0] = COL_BLACK;
  lut[15] = fg;
  for (int a = 1; a < 15; a++) {
    lut[a] =
        gfx->color565((r8 * a + 7) / 15, (g8 * a + 7) / 15, (b8 * a + 7) / 15);
  }

  const int w = asset->width;
  const int h = asset->height;
  const int x0 = centerX - w / 2;
  const int y0 = centerY - h / 2;
  uint16_t rowBuf[208];
  const uint8_t *rle = asset->rle;
  const uint16_t rleLen = asset->rleLen;
  int x = 0, y = 0;
  for (uint16_t pos = 0; pos < rleLen && y < h; pos++) {
    uint8_t code = pgm_read_byte(&rle[pos]);
    uint16_t col = lut[code >> 4];
    uint8_t cnt = (code & 0x0F) + 1;
    for (uint8_t k = 0; k < cnt && y < h; k++) {
      rowBuf[x++] = col;
      if (x == w) {
        gfx->draw16bitRGBBitmap(x0, y0 + y, rowBuf, w, 1);
        x = 0;
        y++;
      }
    }
  }
}

// --- TAMPILAN 1: MODE TEKS (FONT PLUMP) + DURASI RAPAT & BAR AUDIO ---
unsigned long meetingStartMs = 0;
int prevElapsedSec = -1;
int prevAudioBarW = -1;
unsigned long lastTextUpdateMs = 0;

void renderTextMode(WorkMode mode, int volume, bool forceRedraw) {
  unsigned long now = millis();
  if (forceRedraw) {
    gfx->fillScreen(COL_BLACK);
    lastText = "";
    lastRingColor = 0;
    prevElapsedSec = -1;
    prevAudioBarW = -1;
    if (mode == MODE_LISTENING || mode == MODE_MUTED) {
      gfx->drawRect(68, 160, 104, 10, COL_GRAY);
    }
  }

  String text = "IDLE";
  uint16_t color = gfx->color565(175, 180, 190);
  uint16_t ringCol =
      gfx->color565(16, 185, 129); // #10B981 Hijau Stabil saat Idle

  if (mode == MODE_LISTENING) {
    ringCol = gfx->color565(59, 130, 246); // #3B82F6 Biru Kontrak
    if (volume < 500) {
      text = "WAITING";
      color = gfx->color565(59, 130, 246);
    } else if (volume < 1200) {
      text = "LISTENING";
      color = gfx->color565(16, 185, 129);
    } else {
      text = "SPEAKING";
      color = gfx->color565(255, 65, 65);
      ringCol = color;
    }
  } else if (mode == MODE_MUTED) {
    text = "MUTED";
    color = gfx->color565(239, 68, 68);
    ringCol = color;
  } else if (mode == MODE_PROCESSING) {
    text = "PROCESSING";
    color = gfx->color565(245, 158, 11);
    ringCol = color;
  }

  // Debounce 350ms saat ganti status teks agar layar tidak berkedip-kedip
  bool allowTextChange = forceRedraw || (text == "SPEAKING") ||
                         (now - lastTextUpdateMs >= 350);

  if (allowTextChange && ringCol != lastRingColor) {
    gfx->drawCircle(120, 120, 108, ringCol);
    gfx->drawCircle(120, 120, 109, ringCol);
    lastRingColor = ringCol;
  }

  // Stopwatch Durasi Rapat (Waktu Maju: 00:00, 00:01, dst. sesuai lama rapat)
  if (mode == MODE_LISTENING || mode == MODE_MUTED) {
    long elapsedSec = (long)((now - meetingStartMs) / 1000UL);
    if (elapsedSec < 0)
      elapsedSec = 0;
    if ((int)elapsedSec != prevElapsedSec || forceRedraw) {
      prevElapsedSec = (int)elapsedSec;
      char timeBuf[16];
      snprintf(timeBuf, sizeof(timeBuf), "%02ld:%02ld", elapsedSec / 60,
               elapsedSec % 60);
      gfx->fillRect(84, 58, 72, 20, COL_BLACK);
      gfx->setTextSize(2);
      gfx->setTextColor(COL_CYAN_GLOW);
      gfx->setCursor(90, 60);
      gfx->print(timeBuf);
    }

    int barW = (mode == MODE_MUTED)
                   ? 0
                   : map(constrain(volume, 0, 2000), 0, 2000, 4, 100);
    if (abs(barW - prevAudioBarW) > 6 || forceRedraw) {
      prevAudioBarW = barW;
      if (barW > 0) {
        gfx->fillRect(70, 162, barW, 6, COL_MINT_GREEN);
      }
      if (barW < 100) {
        gfx->fillRect(70 + barW, 162, 100 - barW, 6, COL_BLACK);
      }
    }
  }

  if (allowTextChange && (text != lastText || color != lastColor)) {
    lastTextUpdateMs = now;
    gfx->fillRect(16, 90, 208, 56, COL_BLACK);
    drawPlumpAssetText(text, 120, 118, color);

    lastText = text;
    lastColor = color;
  }
}

// --- TAMPILAN 2: 10 EKSPRESI WAJAH DASAI MOCHI (BEBAS KEDIP) ---
// Fungsi khusus update mulut saja saat berbicara agar mata tidak berkedip
void updateMochiMouthOnly(MochiFace face, int mouthBucket) {
  if (face == FACE_EXCITED_GREEN) {
    gfx->fillRect(96, 146, 48, 22, COL_BLACK);
    int bounce = mouthBucket * 2;
    int mw = 14 + bounce;
    gfx->fillRoundRect(120 - mw, 148, mw * 2, 12 + bounce, 6, COL_NEON_GREEN);
  } else if (face == FACE_LAUGH_SQUINT) {
    gfx->fillRect(98, 108, 44, 38, COL_BLACK);
    int mouthH = 22 + mouthBucket * 4;
    gfx->fillRoundRect(102, 110, 36, mouthH, 12, COL_WHITE);
    gfx->fillRoundRect(108, 116, 24, mouthH - 8, 8, COL_MOUTH_RED);
  }
}

void drawMochiFaceShape(MochiFace face, int mouthBucket) {
  gfx->fillRect(26, 52, 188, 122, COL_BLACK);

  switch (face) {
  case FACE_NORMAL_HAPPY: // #6: Mata putih kapsul + senyum (Default Idle)
    gfx->fillRoundRect(42, 82, 46, 62, 18, COL_WHITE);
    gfx->fillRoundRect(152, 82, 46, 62, 18, COL_WHITE);
    drawThickSmile(120, 142, 20, 10, COL_WHITE, 6);
    break;

  case FACE_SMIRK: // #1: Smirk / Playful
    gfx->fillRoundRect(42, 92, 48, 52, 14, COL_WHITE);
    gfx->fillTriangle(40, 88, 92, 88, 92, 106, COL_BLACK);
    gfx->fillRoundRect(150, 76, 48, 62, 16, COL_WHITE);
    gfx->fillTriangle(148, 74, 198, 74, 148, 92, COL_BLACK);
    drawThickSmile(118, 138, 18, 8, COL_WHITE, 6);
    break;

  case FACE_ANGRY: // Marah: alis miring tajam ke dalam + cemberut
    gfx->fillRoundRect(42, 84, 46, 54, 18, COL_WHITE);
    gfx->fillRoundRect(152, 84, 46, 54, 18, COL_WHITE);
    gfx->fillTriangle(38, 80, 92, 80, 92, 108, COL_BLACK);
    gfx->fillTriangle(148, 80, 202, 80, 148, 108, COL_BLACK);
    for (int t = 0; t < 5; t++) {
      gfx->drawLine(40, 74 + t, 90, 96 + t, COL_CORAL_PINK);
      gfx->drawLine(200, 74 + t, 150, 96 + t, COL_CORAL_PINK);
    }
    drawThickSmile(120, 156, 18, -9, COL_WHITE, 5);
    break;

  case FACE_SAD: // Sedih: alis miring ke luar + air mata biru muda
    gfx->fillRoundRect(42, 88, 46, 52, 18, COL_WHITE);
    gfx->fillRoundRect(152, 88, 46, 52, 18, COL_WHITE);
    gfx->fillTriangle(38, 84, 92, 84, 38, 112, COL_BLACK);
    gfx->fillTriangle(148, 84, 202, 84, 202, 112, COL_BLACK);
    gfx->fillCircle(52, 150, 7, COL_SOFT_CYAN);
    gfx->fillTriangle(46, 148, 58, 148, 52, 136, COL_SOFT_CYAN);
    gfx->fillCircle(188, 150, 7, COL_SOFT_CYAN);
    gfx->fillTriangle(182, 148, 194, 148, 188, 136, COL_SOFT_CYAN);
    drawThickSmile(120, 156, 16, -7, COL_WHITE, 5);
    break;

  case FACE_BORED: // Bosan: mata setengah tertutup datar + mulut datar
    gfx->fillRoundRect(42, 90, 46, 48, 16, COL_WHITE);
    gfx->fillRoundRect(152, 90, 46, 48, 16, COL_WHITE);
    gfx->fillRect(40, 88, 50, 24, COL_BLACK);
    gfx->fillRect(150, 88, 50, 24, COL_BLACK);
    gfx->fillRoundRect(38, 108, 54, 7, 3, COL_WHITE);
    gfx->fillRoundRect(148, 108, 54, 7, 3, COL_WHITE);
    gfx->fillRoundRect(102, 144, 38, 7, 3, COL_WHITE);
    break;

  case FACE_HAPPY_ARC: // Senang Ceria (^ ^) + pipi pink + senyum lebar
    drawThickSmile(65, 116, 22, -16, COL_WHITE, 7);
    drawThickSmile(175, 116, 22, -16, COL_WHITE, 7);
    gfx->fillCircle(44, 136, 12, COL_CORAL_PINK);
    gfx->fillCircle(196, 136, 12, COL_CORAL_PINK);
    gfx->fillRoundRect(98, 132, 44, 24, 10, COL_WHITE);
    gfx->fillRoundRect(103, 137, 34, 15, 7, COL_MOUTH_RED);
    break;

  case FACE_SHOCKED: // Terkejut: mata besar + pupil + mulut 'O'
    gfx->fillRoundRect(38, 76, 54, 68, 26, COL_WHITE);
    gfx->fillRoundRect(148, 76, 54, 68, 26, COL_WHITE);
    gfx->fillCircle(65, 110, 9, COL_BLACK);
    gfx->fillCircle(175, 110, 9, COL_BLACK);
    gfx->fillRoundRect(106, 138, 28, 30, 14, COL_WHITE);
    gfx->fillRoundRect(112, 144, 16, 18, 8, COL_BLACK);
    break;

  case FACE_SLEEP_DROOL: // #3: Tidur mengiler
    drawThickSmile(64, 105, 28, -5, COL_WHITE, 4);
    drawThickSmile(176, 105, 28, -5, COL_WHITE, 4);
    gfx->fillRoundRect(96, 118, 44, 26, 10, COL_WHITE);
    gfx->fillRoundRect(100, 124, 36, 18, 8, COL_MOUTH_RED);
    gfx->fillCircle(132, 98, 9, gfx->color565(130, 165, 185));
    break;

  case FACE_LAUGH_SQUINT: { // #4: Tertawa (> o <)
    for (int t = 0; t < 5; t++) {
      gfx->drawLine(42, 95 + t, 86, 110 + t, COL_WHITE);
      gfx->drawLine(86, 110 + t, 42, 122 + t, COL_WHITE);
      gfx->drawLine(198, 95 + t, 154, 110 + t, COL_WHITE);
      gfx->drawLine(154, 110 + t, 198, 122 + t, COL_WHITE);
    }
    int mouthH = 22 + mouthBucket * 4;
    gfx->fillRoundRect(102, 110, 36, mouthH, 12, COL_WHITE);
    gfx->fillRoundRect(108, 116, 24, mouthH - 8, 8, COL_MOUTH_RED);
    break;
  }

  case FACE_EXCITED_GREEN: { // #5: Hijau Neon Excited (Default Listening!)
    int bounce = mouthBucket * 2;
    drawThickSmile(65, 62, 14, -6, COL_NEON_GREEN, 5);
    drawThickSmile(175, 62, 14, -6, COL_NEON_GREEN, 5);
    gfx->fillRoundRect(38, 78, 54, 70, 22, COL_NEON_GREEN);
    gfx->fillRoundRect(148, 78, 54, 70, 22, COL_NEON_GREEN);
    int mw = 14 + bounce;
    gfx->fillRoundRect(120 - mw, 148, mw * 2, 12 + bounce, 6, COL_NEON_GREEN);
    break;
  }

  case FACE_GLOW_HAPPY: // #7: Glowing Happy
    gfx->drawFastVLine(30, 75, 75, COL_GRAY);
    gfx->drawFastVLine(210, 75, 75, COL_GRAY);
    gfx->fillRoundRect(46, 82, 46, 62, 18, COL_WHITE);
    gfx->fillRoundRect(148, 82, 46, 62, 18, COL_WHITE);
    drawThickSmile(120, 142, 20, 10, COL_WHITE, 6);
    break;

  case FACE_FLAT_BLINK: // #8: Garis datar (- _ -)
    gfx->fillRoundRect(38, 112, 54, 9, 4, COL_WHITE);
    gfx->fillRoundRect(148, 112, 54, 9, 4, COL_WHITE);
    gfx->fillRoundRect(100, 134, 40, 7, 3, COL_WHITE);
    break;

  case FACE_BLUSH_KISS: // #9: Pipi Pink Merona + Mulut '3'
    for (int t = 0; t < 6; t++) {
      gfx->drawLine(40, 96 + t, 88, 108 + t, COL_WHITE);
      gfx->drawLine(152, 114 + t, 200, 128 + t, COL_WHITE);
    }
    gfx->fillCircle(46, 132, 15, COL_CORAL_PINK);
    gfx->fillCircle(194, 150, 15, COL_CORAL_PINK);
    gfx->drawCircle(118, 132, 9, COL_WHITE);
    gfx->drawCircle(116, 148, 10, COL_WHITE);
    gfx->fillRect(104, 122, 12, 38, COL_BLACK);
    break;

  case FACE_SLEEPY_O: // #10: Mengantuk + mulut 'o'
    gfx->fillRoundRect(42, 94, 48, 44, 18, COL_WHITE);
    gfx->fillRect(42, 94, 48, 14, COL_WHITE);
    gfx->fillRoundRect(150, 94, 48, 44, 18, COL_WHITE);
    gfx->fillRect(150, 94, 48, 14, COL_WHITE);
    gfx->fillCircle(120, 152, 10, COL_WHITE);
    break;
  }
}

unsigned long lastListenFaceHoldMs = 0;
MochiFace activeListenFace = FACE_EXCITED_GREEN;

void renderMochiMode(WorkMode mode, int volume, bool forceRedraw) {
  if (forceRedraw) {
    gfx->fillScreen(COL_BLACK);
    prevDrawnFace = (MochiFace)(-1);
    prevMouthBucket = -1;
  }

  unsigned long now = millis();
  MochiFace targetFace = currentIdleFace;
  int mouthBucket = 0;

  if (now < tapReactionUntilMs) {
    targetFace = FACE_BLUSH_KISS;
  } else if (mode == MODE_PROCESSING) {
    targetFace = FACE_GLOW_HAPPY;
  } else if (mode == MODE_LISTENING) {
    mouthBucket = constrain(volume / 450, 0, 3);
    MochiFace desired = (volume > 1300) ? FACE_LAUGH_SQUINT : FACE_EXCITED_GREEN;
    if (desired != activeListenFace && (now - lastListenFaceHoldMs > 600)) {
      activeListenFace = desired;
      lastListenFaceHoldMs = now;
    }
    targetFace = activeListenFace;
  } else {
    // Ganti ekspresi bergantian setiap 4 detik saat IDLE agar semua ekspresi tampil
    if (now - lastFaceSwitchMs > 4000) {
      lastFaceSwitchMs = now;
      static int idleIdx = 0;
      const MochiFace idlePool[] = {
          FACE_NORMAL_HAPPY, FACE_HAPPY_ARC,  FACE_SMIRK,     FACE_ANGRY,
          FACE_BLUSH_KISS,   FACE_BORED,      FACE_SAD,       FACE_SLEEPY_O,
          FACE_SHOCKED,      FACE_SLEEP_DROOL};
      idleIdx = (idleIdx + 1) % 10;
      currentIdleFace = idlePool[idleIdx];
    }

    // Berkedip alami setiap 3.5 detik
    if (currentIdleFace != FACE_SLEEP_DROOL &&
        currentIdleFace != FACE_HAPPY_ARC &&
        currentIdleFace != FACE_BORED) {
      if (!isBlinkingNow && (now - lastBlinkMs > 3500)) {
        isBlinkingNow = true;
        lastBlinkMs = now;
      } else if (isBlinkingNow && (now - lastBlinkMs > 220)) {
        isBlinkingNow = false;
        lastBlinkMs = now;
      }
    } else {
      isBlinkingNow = false;
    }

    targetFace = isBlinkingNow ? FACE_FLAT_BLINK : currentIdleFace;
  }

  if (targetFace != prevDrawnFace) {
    drawMochiFaceShape(targetFace, mouthBucket);
    prevDrawnFace = targetFace;
    prevMouthBucket = mouthBucket;
  } else if (mouthBucket != prevMouthBucket) {
    // Hanya gambar ulang bagian mulut, jangan hapus mata agar layar tidak berkedip!
    updateMochiMouthOnly(targetFace, mouthBucket);
    prevMouthBucket = mouthBucket;
  }
}

// --- TAMPILAN 3: JAM DIGITAL REALTIME RGB (7-SEGMENT) ---
const uint8_t SEG_MAP[10] = {
    0b1111110, // 0
    0b0110000, // 1
    0b1101101, // 2
    0b1111001, // 3
    0b0110011, // 4
    0b1011011, // 5
    0b1011111, // 6
    0b1110000, // 7
    0b1111111, // 8
    0b1111011  // 9
};

void draw7SegDigit(int x, int y, int w, int h, int t, int num, uint16_t col) {
  gfx->fillRect(x, y, w, h, COL_BLACK);
  if (num < 0 || num > 9)
    return;
  uint8_t mask = SEG_MAP[num];
  int halfH = h / 2;

  if (mask & 0b1000000)
    gfx->fillRoundRect(x + t, y, w - 2 * t, t, t / 2, col);
  if (mask & 0b0100000)
    gfx->fillRoundRect(x + w - t, y + t, t, halfH - t, t / 2, col);
  if (mask & 0b0010000)
    gfx->fillRoundRect(x + w - t, y + halfH, t, halfH - t, t / 2, col);
  if (mask & 0b0001000)
    gfx->fillRoundRect(x + t, y + h - t, w - 2 * t, t, t / 2, col);
  if (mask & 0b0000100)
    gfx->fillRoundRect(x, y + halfH, t, halfH - t, t / 2, col);
  if (mask & 0b0000010)
    gfx->fillRoundRect(x, y + t, t, halfH - t, t / 2, col);
  if (mask & 0b0000001)
    gfx->fillRoundRect(x + t, y + halfH - t / 2, w - 2 * t, t, t / 2, col);
}

// --- HELPER JAM ANALOG (GAYA 1: BOLD ANGKA BESAR, GAYA 2: VELG MOBIL + ANGKA) ---
void drawFilledQuad(Arduino_GFX *t, int x0, int y0, int x1, int y1, int x2,
                    int y2, int x3, int y3, uint16_t col) {
  t->fillTriangle(x0, y0, x1, y1, x2, y2, col);
  t->fillTriangle(x0, y0, x2, y2, x3, y3, col);
}

void drawThickAnalogHand(Arduino_GFX *t, int cx, int cy, float angleDeg,
                         int len, int tailLen, float halfW, uint16_t col,
                         bool hollow, uint16_t hollowCol) {
  float rad = (angleDeg - 90.0f) * PI / 180.0f;
  float dx = cosf(rad);
  float dy = sinf(rad);
  float px = -dy;
  float py = dx;

  int sx = cx - (int)roundf(dx * tailLen);
  int sy = cy - (int)roundf(dy * tailLen);
  int ex = cx + (int)roundf(dx * len);
  int ey = cy + (int)roundf(dy * len);

  drawFilledQuad(t, sx + (int)roundf(px * halfW), sy + (int)roundf(py * halfW),
                 ex + (int)roundf(px * halfW * 0.65f),
                 ey + (int)roundf(py * halfW * 0.65f),
                 ex - (int)roundf(px * halfW * 0.65f),
                 ey - (int)roundf(py * halfW * 0.65f),
                 sx - (int)roundf(px * halfW), sy - (int)roundf(py * halfW),
                 col);
  t->fillCircle(ex, ey, max(1, (int)roundf(halfW * 0.65f)), col);
  t->fillCircle(sx, sy, max(1, (int)roundf(halfW * 0.9f)), col);

  if (hollow && len > 20) {
    int hsx = cx + (int)roundf(dx * 10);
    int hsy = cy + (int)roundf(dy * 10);
    int hex = cx + (int)roundf(dx * (len - 8));
    int hey = cy + (int)roundf(dy * (len - 8));
    float hw = max(1.0f, halfW * 0.35f);
    drawFilledQuad(t, hsx + (int)roundf(px * hw), hsy + (int)roundf(py * hw),
                   hex + (int)roundf(px * hw * 0.6f),
                   hey + (int)roundf(py * hw * 0.6f),
                   hex - (int)roundf(px * hw * 0.6f),
                   hey - (int)roundf(py * hw * 0.6f),
                   hsx - (int)roundf(px * hw), hsy - (int)roundf(py * hw),
                   hollowCol);
  }
}

void drawPillBar(Arduino_GFX *t, int cx, int cy, float angleDeg, int rStart,
                 int rEnd, float halfW, uint16_t col) {
  float rad = (angleDeg - 90.0f) * PI / 180.0f;
  float dx = cosf(rad), dy = sinf(rad);
  float px = -dy * halfW, py = dx * halfW;
  int sx = cx + (int)roundf(dx * rStart);
  int sy = cy + (int)roundf(dy * rStart);
  int ex = cx + (int)roundf(dx * rEnd);
  int ey = cy + (int)roundf(dy * rEnd);
  drawFilledQuad(t, sx + (int)roundf(px), sy + (int)roundf(py),
                 ex + (int)roundf(px), ey + (int)roundf(py),
                 ex - (int)roundf(px), ey - (int)roundf(py),
                 sx - (int)roundf(px), sy - (int)roundf(py), col);
  int cap = max(1, (int)roundf(halfW));
  t->fillCircle(sx, sy, cap, col);
  t->fillCircle(ex, ey, cap, col);
}

void unpackWatchAsset(Arduino_GFX *t, uint16_t *dstBuf, const uint16_t *pal,
                      const uint8_t *rle, size_t rleLen) {
  uint16_t palRam[256];
  memcpy_P(palRam, pal, 256 * sizeof(uint16_t));
  if (dstBuf) {
    size_t pos = 0, outIdx = 0;
    const size_t total = 240UL * 240UL;
    while (pos < rleLen && outIdx < total) {
      uint8_t c = pgm_read_byte(&rle[pos++]);
      if (c < 128) {
        uint8_t n = c + 1;
        for (uint8_t k = 0; k < n && pos < rleLen && outIdx < total; k++) {
          dstBuf[outIdx++] = palRam[pgm_read_byte(&rle[pos++])];
        }
      } else {
        uint8_t n = c - 126;
        if (pos >= rleLen)
          break;
        uint16_t col = palRam[pgm_read_byte(&rle[pos++])];
        for (uint8_t k = 0; k < n && outIdx < total; k++) {
          dstBuf[outIdx++] = col;
        }
      }
    }
  } else {
    uint16_t rowBuf[240];
    size_t pos = 0;
    int y = 0, x = 0;
    while (pos < rleLen && y < 240) {
      uint8_t c = pgm_read_byte(&rle[pos++]);
      if (c < 128) {
        uint8_t n = c + 1;
        for (uint8_t k = 0; k < n && pos < rleLen && y < 240; k++) {
          rowBuf[x++] = palRam[pgm_read_byte(&rle[pos++])];
          if (x == 240) {
            t->draw16bitRGBBitmap(0, y++, rowBuf, 240, 1);
            x = 0;
          }
        }
      } else {
        uint8_t n = c - 126;
        if (pos >= rleLen)
          break;
        uint16_t col = palRam[pgm_read_byte(&rle[pos++])];
        for (uint8_t k = 0; k < n && y < 240; k++) {
          rowBuf[x++] = col;
          if (x == 240) {
            t->draw16bitRGBBitmap(0, y++, rowBuf, 240, 1);
            x = 0;
          }
        }
      }
    }
  }
}

// Jam Gaya 1: Analog Angka Besar Tebal (Asset anti-aliased presisi Smartwatch)
void drawBoldWatchBg(Arduino_GFX *t) {
  uint16_t *fb = (t == clockCanvas && clockCanvas) ? clockCanvas->getFramebuffer() : nullptr;
  unpackWatchAsset(t, fb, BOLD_WATCH_PAL, BOLD_WATCH_RLE, BOLD_WATCH_RLE_LEN);
}

void drawBoldWatchHands(Arduino_GFX *t, int hr, int mn, int sec,
                        WorkMode mode) {
  float secAng = sec * 6.0f;
  float minAng = mn * 6.0f + sec * 0.1f;
  float hrAng = (hr % 12) * 30.0f + mn * 0.5f;

  uint16_t handCol = (mode == MODE_LISTENING) ? COL_NEON_GREEN : COL_WHITE;
  uint16_t secCol = t->color565(168, 172, 178);

  // Jarum jam & menit kapsul dengan leher ramping persis referensi smartwatch
  drawPillBar(t, 120, 120, hrAng, 0, 22, 1.4f, handCol);
  drawPillBar(t, 120, 120, hrAng, 18, 60, 3.4f, handCol);

  drawPillBar(t, 120, 120, minAng, 0, 24, 1.4f, handCol);
  drawPillBar(t, 120, 120, minAng, 20, 90, 2.9f, handCol);

  // Jarum detik abu tipis + ekor imbang
  drawThickAnalogHand(t, 120, 120, secAng, 96, 22, 0.95f, secCol, false, 0);
  t->fillCircle(120, 120, 5, secCol);
  t->fillCircle(120, 120, 2, t->color565(45, 48, 52));
}

// Jam Gaya 2: Velg Mobil + Cakram Rem + Kaliper Merah + Angka Bezel Presisi
void drawWheelWatchBg(Arduino_GFX *t) {
  uint16_t *fb = (t == clockCanvas && clockCanvas) ? clockCanvas->getFramebuffer() : nullptr;
  unpackWatchAsset(t, fb, WHEEL_WATCH_PAL, WHEEL_WATCH_RLE, WHEEL_WATCH_RLE_LEN);
}

void drawWheelWatchHands(Arduino_GFX *t, int hr, int mn, int sec,
                         WorkMode mode) {
  float secAng = sec * 6.0f;
  float minAng = mn * 6.0f + sec * 0.1f;
  float hrAng = (hr % 12) * 30.0f + mn * 0.5f;

  uint16_t mainRed = (mode == MODE_LISTENING) ? COL_NEON_GREEN
                                              : t->color565(225, 28, 32);
  uint16_t secRed = t->color565(245, 55, 55);
  uint16_t holeCol = t->color565(22, 24, 28);

  drawThickAnalogHand(t, 120, 120, hrAng, 58, 10, 3.2f, mainRed, true, holeCol);
  drawThickAnalogHand(t, 120, 120, minAng, 84, 13, 2.6f, mainRed, true, holeCol);
  drawThickAnalogHand(t, 120, 120, secAng, 92, 18, 0.95f, secRed, false, 0);
  t->fillCircle(120, 120, 5, mainRed);
  t->fillCircle(120, 120, 2, holeCol);
}

void renderClockMode(WorkMode mode, bool wifiOk, bool forceRedraw) {
  struct tm timeinfo;
  int hr = START_HOUR, mn = START_MINUTE, sec = 0, mo = START_MONTH,
      dy = START_DAY, wday = START_WEEKDAY;
  if (wifiOk && getLocalTime(&timeinfo, 5)) {
    hr = timeinfo.tm_hour;
    mn = timeinfo.tm_min;
    sec = timeinfo.tm_sec;
    mo = timeinfo.tm_mon + 1;
    dy = timeinfo.tm_mday;
    wday = timeinfo.tm_wday;
  } else {
    unsigned long totalSec = millis() / 1000UL;
    unsigned long elapsedMin = totalSec / 60UL;
    unsigned long totalMin = (unsigned long)START_HOUR * 60UL +
                             (unsigned long)START_MINUTE + elapsedMin;
    hr = (totalMin / 60UL) % 24;
    mn = totalMin % 60UL;
    sec = totalSec % 60UL;
  }

  if (clockStyleDirty || clockStyle != prevClockStyleRendered) {
    forceRedraw = true;
    clockStyleDirty = false;
    prevClockStyleRendered = clockStyle;
  }

  // Gaya 1 & 2: Jam Analog (Double-click di mode Jam untuk berganti gaya)
  if (clockStyle == 1 || clockStyle == 2) {
    if (!forceRedraw && sec == prevSec)
      return;
    prevSec = sec;

    if (clockCanvas && clockBgBuf) {
      if (forceRedraw) {
        if (clockStyle == 1)
          drawBoldWatchBg(clockCanvas);
        else
          drawWheelWatchBg(clockCanvas);
        memcpy(clockBgBuf, clockCanvas->getFramebuffer(),
               240 * 240 * sizeof(uint16_t));
      } else {
        memcpy(clockCanvas->getFramebuffer(), clockBgBuf,
               240 * 240 * sizeof(uint16_t));
      }
      if (clockStyle == 1)
        drawBoldWatchHands(clockCanvas, hr, mn, sec, mode);
      else
        drawWheelWatchHands(clockCanvas, hr, mn, sec, mode);
      clockCanvas->flush(true);
    } else {
      // Fallback jika PSRAM belum aktif
      if (forceRedraw || mn != prevMn) {
        if (clockStyle == 1)
          drawBoldWatchBg(gfx);
        else
          drawWheelWatchBg(gfx);
        prevMn = mn;
      }
      if (clockStyle == 1)
        drawBoldWatchHands(gfx, hr, mn, sec, mode);
      else
        drawWheelWatchHands(gfx, hr, mn, sec, mode);
    }
    return;
  }

  // Gaya 0 (Default): Jam Digital 7-Segment RGB
  bool colonOn = ((millis() / 500) % 2 == 0);

  if (forceRedraw) {
    gfx->fillScreen(COL_BLACK);
    uint16_t ringCol =
        (mode == MODE_LISTENING) ? COL_MINT_GREEN : gfx->color565(70, 90, 115);
    gfx->drawCircle(120, 120, 118, ringCol);
    gfx->drawCircle(120, 120, 119, ringCol);

    // Label M (Month) & D (Day)
    gfx->setTextSize(1);
    gfx->setTextColor(COL_CORAL_PINK);
    gfx->setCursor(106, 175);
    gfx->print("M");
    gfx->fillRoundRect(105, 190, 12, 4, 2, COL_WHITE);
    gfx->setCursor(166, 175);
    gfx->print("D");

    prevHr = -1;
    prevMn = -1;
    prevMo = -1;
    prevDy = -1;
    prevWday = -1;
  }

  if (hr != prevHr) {
    draw7SegDigit(24, 68, 38, 72, 8, hr / 10, COL_CYAN_GLOW);
    draw7SegDigit(68, 68, 38, 72, 8, hr % 10, COL_CYAN_GLOW);
    prevHr = hr;
  }

  if (mn != prevMn) {
    draw7SegDigit(134, 68, 38, 72, 8, mn / 10, COL_CYAN_GLOW);
    draw7SegDigit(178, 68, 38, 72, 8, mn % 10, COL_CYAN_GLOW);
    prevMn = mn;
  }

  if (colonOn != prevColon || forceRedraw) {
    uint16_t cCol = colonOn ? COL_WHITE : COL_BLACK;
    gfx->fillRoundRect(116, 86, 8, 10, 2, cCol);
    gfx->fillRoundRect(116, 112, 8, 10, 2, cCol);
    prevColon = colonOn;
  }

  if (wday != prevWday) {
    gfx->fillRect(96, 148, 50, 18, COL_BLACK);
    const char *DAYS[7] = {"SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"};
    gfx->setTextSize(2);
    gfx->setTextColor(COL_AMBER_GOLD);
    gfx->setCursor(102, 150);
    gfx->print(DAYS[wday % 7]);
    prevWday = wday;
  }

  if (mo != prevMo) {
    draw7SegDigit(62, 174, 18, 34, 4, mo / 10, COL_SOFT_CYAN);
    draw7SegDigit(84, 174, 18, 34, 4, mo % 10, COL_SOFT_CYAN);
    prevMo = mo;
  }

  if (dy != prevDy) {
    draw7SegDigit(122, 174, 18, 34, 4, dy / 10, COL_SOFT_CYAN);
    draw7SegDigit(144, 174, 18, 34, 4, dy % 10, COL_SOFT_CYAN);
    prevDy = dy;
  }
}

void renderDisplay(WorkMode workMode, DisplayMode dispMode, int volume,
                   bool wifiOk) {
  if (wifiSetupMode) {
    bool enteringSetup = !prevWifiSetupMode;
    prevWifiSetupMode = true;
    renderWifiSetupScreen(enteringSetup || setupScreenDirty);
    setupScreenDirty = false;
    return;
  }

  bool forceRedraw = (prevWifiSetupMode) || (dispMode != prevDisplayMode) ||
                     (workMode != prevWorkMode);
  prevWifiSetupMode = false;
  prevDisplayMode = dispMode;
  prevWorkMode = workMode;

  if (dispMode == DISPLAY_MOCHI) {
    renderMochiMode(workMode, volume, forceRedraw);
  } else if (dispMode == DISPLAY_CLOCK) {
    renderClockMode(workMode, wifiOk, forceRedraw);
  } else {
    renderTextMode(workMode, volume, forceRedraw);
  }
}

// ============================================================================
// BAGIAN JARINGAN & INTEGRASI DASHBOARD MOCHINOTE (4 ENDPOINT SUPABASE)
// ============================================================================
String currentMeetingId = "";
unsigned long lastHeartbeatMs = 0;

// ---- Sinkronisasi 2 arah dengan Dashboard ----
// State terakhir yang DIKIRIM ESP ke Supabase. Kalau state di database berbeda
// dari ini, artinya state diubah dari Dashboard (perintah dari web).
volatile int lastReportedState = MODE_IDLE;
volatile unsigned long lastReportMs = 0;
// Perintah dari Dashboard yang menunggu dieksekusi di loop() (-1 = tidak ada)
volatile int pendingRemoteState = -1;
String remoteMeetingId = "";

void applySupabaseHeaders(HTTPClient &http) {
  http.addHeader("Content-Type", "application/json");
  http.addHeader("apikey", SUPABASE_ANON_KEY);
  http.addHeader("Authorization", String("Bearer ") + SUPABASE_ANON_KEY);
  http.addHeader("ngrok-skip-browser-warning", "true");
}

int stateStrToMode(const String &s) {
  if (s == "listening") return MODE_LISTENING;
  if (s == "muted") return MODE_MUTED;
  if (s == "processing") return MODE_PROCESSING;
  return MODE_IDLE;
}

bool sendHeartbeat(const char *stateStr) {
  if (WiFi.status() != WL_CONNECTED)
    return false;

  bool ok = false;
  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  String url = String(SUPABASE_BASE_URL) + "/functions/v1/update-device-status";
  if (http.begin(client, url)) {
    applySupabaseHeaders(http);
    http.setTimeout(8000);
    String payload = String("{\"state\":\"") + stateStr +
                     "\",\"wifi_rssi\":" + String(WiFi.RSSI()) + "}";
    int code = http.POST(payload);
    Serial.printf("[HEARTBEAT] state=%s -> HTTP %d\n", stateStr, code);
    ok = (code == 200);
    http.end();
  }
  if (ok) {
    lastReportedState = stateStrToMode(String(stateStr));
    lastReportMs = millis();
  }
  lastHeartbeatMs = millis();
  return ok;
}

// Baca state dari tabel device_status. Kalau berbeda dengan yang terakhir
// dikirim ESP, simpan sebagai perintah dari Dashboard.
void pollDashboardCommand() {
  if (WiFi.status() != WL_CONNECTED)
    return;
  // Abaikan sebentar setelah ESP sendiri mengirim state (hindari salah baca)
  if (millis() - lastReportMs < 1500)
    return;

  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  String url = String(SUPABASE_BASE_URL) +
               "/rest/v1/device_status?id=eq.mochi-01&select=state,active_meeting_id";
  if (!http.begin(client, url))
    return;
  applySupabaseHeaders(http);
  http.setTimeout(6000);
  int code = http.GET();
  if (code == 200) {
    String res = http.getString();
    int sIdx = res.indexOf("\"state\":\"");
    if (sIdx >= 0) {
      int sStart = sIdx + 9;
      int sEnd = res.indexOf('"', sStart);
      String dbState = res.substring(sStart, sEnd);
      int dbMode = stateStrToMode(dbState);

      String dbMeeting = "";
      int mIdx = res.indexOf("\"active_meeting_id\":\"");
      if (mIdx >= 0) {
        int mStart = mIdx + 21;
        int mEnd = res.indexOf('"', mStart);
        dbMeeting = res.substring(mStart, mEnd);
      }

      if (dbMode != lastReportedState && dbMode != MODE_PROCESSING) {
        Serial.printf("[DASHBOARD] Perintah dari web: %s\n", dbState.c_str());
        remoteMeetingId = dbMeeting;
        pendingRemoteState = dbMode;
        lastReportedState = dbMode; // anggap sudah diterima
      }
    }
  } else {
    Serial.printf("[DASHBOARD] Poll gagal HTTP %d\n", code);
  }
  http.end();
}

bool startMeetingOnCloud(const char *title) {
  if (WiFi.status() != WL_CONNECTED)
    return false;

  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  String url = String(SUPABASE_BASE_URL) + "/functions/v1/start-meeting";
  if (!http.begin(client, url))
    return false;

  applySupabaseHeaders(http);
  String payload = String("{\"title\":\"") + title + "\"}";
  int code = http.POST(payload);
  if (code == 200) {
    String res = http.getString();
    int idIdx = res.indexOf("\"meeting_id\"");
    if (idIdx >= 0) {
      int q1 = res.indexOf('"', idIdx + 12);
      int q2 = res.indexOf('"', q1 + 1);
      if (q1 >= 0 && q2 > q1) {
        currentMeetingId = res.substring(q1 + 1, q2);
        Serial.printf("[MOCHINOTE] Rapat dimulai! ID: %s\n",
                      currentMeetingId.c_str());
      }
    }
    http.end();
    lastReportedState = MODE_LISTENING;
    lastReportMs = millis();
    lastHeartbeatMs = millis();
    return true;
  }
  http.end();
  return false;
}

// ============================================================================
// BAGIAN WIFI PORTAL, MULTI-WIFI NVS & CAPTIVE PORTAL SETUP (192.168.4.1)
// ============================================================================
String jsonEscape(const String &src) {
  String out;
  out.reserve(src.length() + 8);
  for (size_t i = 0; i < src.length(); i++) {
    char c = src[i];
    if (c == '\\')
      out += "\\\\";
    else if (c == '"')
      out += "\\\"";
    else if (c == '\n')
      out += "\\n";
    else if (c == '\r')
      out += "\\r";
    else if (c == '\t')
      out += "\\t";
    else if ((uint8_t)c >= 0x20)
      out += c;
  }
  return out;
}

void writeWifiProfilesToNvs() {
  portalPrefs.begin("mochi_cfg", false);
  portalPrefs.putInt("wifi_cnt", savedWifiCount);
  for (int i = 0; i < MAX_SAVED_WIFI; i++) {
    char kSsid[4], kPass[4];
    snprintf(kSsid, sizeof(kSsid), "s%d", i);
    snprintf(kPass, sizeof(kPass), "p%d", i);
    if (i < savedWifiCount) {
      portalPrefs.putString(kSsid, savedWifis[i].ssid);
      portalPrefs.putString(kPass, savedWifis[i].pass);
    } else {
      portalPrefs.remove(kSsid);
      portalPrefs.remove(kPass);
    }
  }
  portalPrefs.end();
}

void loadPortalSettings() {
  portalPrefs.begin("mochi_cfg", false);
  bool seeded = portalPrefs.getBool("seeded", false);
  if (!seeded) {
    String defSsid = String(WIFI_SSID);
    String defPass = String(WIFI_PASSWORD);
    defSsid.trim();
    if (defSsid.length() > 0 && defSsid != "GANTI_NAMA_WIFI") {
      portalPrefs.putInt("wifi_cnt", 1);
      portalPrefs.putString("s0", defSsid);
      portalPrefs.putString("p0", defPass);
    } else {
      portalPrefs.putInt("wifi_cnt", 0);
    }
    String defNgrok = String(COLAB_NGROK_URL);
    defNgrok.trim();
    while (defNgrok.endsWith("/")) {
      defNgrok.remove(defNgrok.length() - 1);
    }
    portalPrefs.putString("ngrok", defNgrok);
    portalPrefs.putBool("seeded", true);
  }

  int rawCnt = portalPrefs.getInt("wifi_cnt", 0);
  rawCnt = constrain(rawCnt, 0, MAX_SAVED_WIFI);
  savedWifiCount = 0;
  for (int i = 0; i < rawCnt; i++) {
    char kSsid[4], kPass[4];
    snprintf(kSsid, sizeof(kSsid), "s%d", i);
    snprintf(kPass, sizeof(kPass), "p%d", i);
    String s = portalPrefs.getString(kSsid, "");
    String p = portalPrefs.getString(kPass, "");
    s.trim();
    if (s.length() > 0 && savedWifiCount < MAX_SAVED_WIFI) {
      savedWifis[savedWifiCount].ssid = s;
      savedWifis[savedWifiCount].pass = p;
      savedWifiCount++;
    }
  }
  runtimeNgrokUrl = portalPrefs.getString("ngrok", "");
  runtimeNgrokUrl.trim();
  while (runtimeNgrokUrl.endsWith("/")) {
    runtimeNgrokUrl.remove(runtimeNgrokUrl.length() - 1);
  }
  if (runtimeNgrokUrl == "https://armory-poker-unstamped.ngrok-free.dev") {
    runtimeNgrokUrl = "";
    portalPrefs.putString("ngrok", "");
  }
  portalPrefs.end();
}

void upsertSavedWifi(const String &ssid, const String &pass) {
  WifiProfile nextList[MAX_SAVED_WIFI];
  nextList[0].ssid = ssid;
  nextList[0].pass = pass;
  int nextCnt = 1;
  for (int i = 0; i < savedWifiCount && nextCnt < MAX_SAVED_WIFI; i++) {
    if (savedWifis[i].ssid != ssid) {
      nextList[nextCnt++] = savedWifis[i];
    }
  }
  savedWifiCount = nextCnt;
  for (int i = 0; i < savedWifiCount; i++) {
    savedWifis[i] = nextList[i];
  }
  writeWifiProfilesToNvs();
}

bool removeSavedWifi(int idx) {
  if (idx < 0 || idx >= savedWifiCount)
    return false;
  for (int i = idx; i < savedWifiCount - 1; i++) {
    savedWifis[i] = savedWifis[i + 1];
  }
  savedWifiCount--;
  savedWifis[savedWifiCount].ssid = "";
  savedWifis[savedWifiCount].pass = "";
  writeWifiProfilesToNvs();
  return true;
}

void saveNgrokUrlToNvs(String url) {
  url.trim();
  while (url.endsWith("/")) {
    url.remove(url.length() - 1);
  }
  runtimeNgrokUrl = url;
  portalPrefs.begin("mochi_cfg", false);
  portalPrefs.putString("ngrok", runtimeNgrokUrl);
  portalPrefs.end();
}

void connectToSavedSlot(int idx) {
  if (idx < 0 || idx >= savedWifiCount)
    return;
  WiFi.begin(savedWifis[idx].ssid.c_str(), savedWifis[idx].pass.c_str());
  Serial.printf("[WIFI] Menyambung ke slot %d: %s\n", idx,
                savedWifis[idx].ssid.c_str());
}

void drawCenteredSetupText(int y, const String &txt, uint8_t size,
                           uint16_t col) {
  int charW = 6 * size;
  int maxChars = max(4, 196 / charW);
  String shown = txt;
  if ((int)shown.length() > maxChars) {
    shown = shown.substring(0, maxChars - 3) + "...";
  }
  int x = (240 - ((int)shown.length() * charW)) / 2;
  gfx->setTextSize(size);
  gfx->setTextColor(col);
  gfx->setCursor(max(12, x), y);
  gfx->print(shown);
}

void renderWifiSetupScreen(bool forceRedraw) {
  if (!forceRedraw)
    return;

  gfx->fillScreen(COL_BLACK);
  uint16_t ringCol = COL_AMBER_GOLD;
  if (setupConnectState == "connected")
    ringCol = COL_MINT_GREEN;
  else if (setupConnectState == "failed")
    ringCol = COL_CORAL_PINK;

  gfx->drawCircle(120, 120, 118, ringCol);
  gfx->drawCircle(120, 120, 117, ringCol);

  gfx->fillRoundRect(58, 28, 124, 24, 12, ringCol);
  gfx->setTextSize(1);
  gfx->setTextColor(COL_BLACK);
  gfx->setCursor(86, 36);
  gfx->print("SETUP WIFI");

  if (setupConnectState == "connecting") {
    drawCenteredSetupText(76, "Menyambungkan...", 1, COL_WHITE);
    drawCenteredSetupText(98, setupTargetSsid, 2, COL_CYAN_GLOW);
    drawCenteredSetupText(132, "Mohon tunggu sebentar", 1, COL_SOFT_CYAN);
    drawCenteredSetupText(186, "1x Klik = Keluar", 1, COL_GRAY);
    return;
  }

  if (setupConnectState == "connected") {
    drawCenteredSetupText(72, "TERHUBUNG!", 2, COL_MINT_GREEN);
    drawCenteredSetupText(104, WiFi.SSID(), 1, COL_WHITE);
    drawCenteredSetupText(124, WiFi.localIP().toString(), 2, COL_CYAN_GLOW);
    drawCenteredSetupText(162, "Mode setup menutup...", 1, COL_SOFT_CYAN);
    drawCenteredSetupText(186, "1x Klik = Tutup Kini", 1, COL_GRAY);
    return;
  }

  if (setupConnectState == "failed") {
    drawCenteredSetupText(68, "GAGAL KONEK", 2, COL_CORAL_PINK);
    drawCenteredSetupText(98, setupTargetSsid, 1, COL_WHITE);
    drawCenteredSetupText(122, "Cek sandi lalu buka:", 1, COL_SOFT_CYAN);
    drawCenteredSetupText(144, "192.168.4.1", 2, COL_AMBER_GOLD);
    drawCenteredSetupText(186, "1x Klik = Keluar", 1, COL_GRAY);
    return;
  }

  drawCenteredSetupText(64, "1. Hubungkan HP ke Wi-Fi:", 1, COL_SOFT_CYAN);
  drawCenteredSetupText(82, SETUP_AP_SSID, 2, COL_MINT_GREEN);
  drawCenteredSetupText(118, "2. Buka browser ketik:", 1, COL_SOFT_CYAN);
  drawCenteredSetupText(138, "192.168.4.1", 2, COL_AMBER_GOLD);
  if (WiFi.status() == WL_CONNECTED) {
    drawCenteredSetupText(170, "Aktif: " + WiFi.SSID(), 1, COL_WHITE);
  } else {
    drawCenteredSetupText(170, "Status: Belum terkoneksi", 1, COL_GRAY);
  }
  drawCenteredSetupText(190, "1x Klik = Keluar", 1, COL_GRAY);
}

void sendPortalJson(int code, const String &json) {
  portalServer.sendHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  portalServer.send(code, "application/json", json);
}

void handlePortalStatus() {
  bool staOk = (WiFi.status() == WL_CONNECTED);
  String json = "{";
  json += "\"ok\":true,";
  json += "\"staConnected\":" + String(staOk ? "true" : "false") + ",";
  json += "\"staSsid\":\"" + jsonEscape(staOk ? WiFi.SSID() : "") + "\",";
  json += "\"staIp\":\"" + jsonEscape(staOk ? WiFi.localIP().toString() : "") + "\",";
  json += "\"ngrokUrl\":\"" + jsonEscape(runtimeNgrokUrl) + "\",";
  json += "\"connectState\":\"" + jsonEscape(setupConnectState) + "\",";
  json += "\"targetSsid\":\"" + jsonEscape(setupTargetSsid) + "\",";
  json += "\"saved\":[";
  for (int i = 0; i < savedWifiCount; i++) {
    if (i > 0)
      json += ",";
    json += "{\"index\":" + String(i) + ",";
    json += "\"ssid\":\"" + jsonEscape(savedWifis[i].ssid) + "\",";
    json += "\"hasPass\":" + String(savedWifis[i].pass.length() > 0 ? "true" : "false") + "}";
  }
  json += "]}";
  sendPortalJson(200, json);
}

void handlePortalScan() {
  int total = WiFi.scanNetworks(false, false);
  String json = "{\"ok\":true,\"networks\":[";
  if (total > 0) {
    int idxs[32];
    int count = min(total, 32);
    for (int i = 0; i < count; i++) {
      idxs[i] = i;
    }
    for (int i = 0; i < count - 1; i++) {
      for (int j = i + 1; j < count; j++) {
        if (WiFi.RSSI(idxs[j]) > WiFi.RSSI(idxs[i])) {
          int tmp = idxs[i];
          idxs[i] = idxs[j];
          idxs[j] = tmp;
        }
      }
    }
    String seen[20];
    int emitted = 0;
    for (int i = 0; i < count && emitted < 20; i++) {
      int k = idxs[i];
      String s = WiFi.SSID(k);
      s.trim();
      if (s.length() == 0)
        continue;
      bool dup = false;
      for (int u = 0; u < emitted; u++) {
        if (seen[u] == s) {
          dup = true;
          break;
        }
      }
      if (dup)
        continue;
      seen[emitted++] = s;
      if (emitted > 1)
        json += ",";
      bool isOpen = (WiFi.encryptionType(k) == WIFI_AUTH_OPEN);
      json += "{\"ssid\":\"" + jsonEscape(s) + "\",";
      json += "\"rssi\":" + String(WiFi.RSSI(k)) + ",";
      json += "\"open\":" + String(isOpen ? "true" : "false") + "}";
    }
  }
  WiFi.scanDelete();
  json += "]}";
  sendPortalJson(200, json);
}

void handlePortalSave() {
  String ssid = portalServer.arg("ssid");
  String pass = portalServer.arg("password");
  String ngrok = portalServer.arg("ngrok_url");
  String updNgrok = portalServer.arg("update_ngrok");
  ssid.trim();
  ngrok.trim();

  if (ssid.length() > 32) {
    sendPortalJson(400, "{\"ok\":false,\"error\":\"Nama Wi-Fi maksimal 32 karakter.\"}");
    return;
  }
  if (pass.length() > 64) {
    sendPortalJson(400, "{\"ok\":false,\"error\":\"Kata sandi maksimal 64 karakter.\"}");
    return;
  }
  if (ngrok.length() > 0 && !ngrok.startsWith("http://") &&
      !ngrok.startsWith("https://")) {
    sendPortalJson(400, "{\"ok\":false,\"error\":\"URL Ngrok harus diawali http:// atau https://\"}");
    return;
  }

  if (updNgrok == "1" || portalServer.hasArg("ngrok_url")) {
    saveNgrokUrlToNvs(ngrok);
  }

  if (ssid.length() > 0) {
    upsertSavedWifi(ssid, pass);
    setupTargetSsid = ssid;
    setupConnectState = "connecting";
    pendingStaConnect = true;
    pendingStaAtMs = millis() + 450;
    setupAutoCloseAtMs = 0;
    setupScreenDirty = true;
    sendPortalJson(200, "{\"ok\":true,\"connecting\":true}");
    return;
  }

  setupScreenDirty = true;
  sendPortalJson(200, "{\"ok\":true,\"connecting\":false}");
}

void handlePortalForget() {
  if (!portalServer.hasArg("index")) {
    sendPortalJson(400, "{\"ok\":false,\"error\":\"Indeks tidak ditemukan.\"}");
    return;
  }
  int idx = portalServer.arg("index").toInt();
  if (idx < 0 || idx >= savedWifiCount) {
    sendPortalJson(400, "{\"ok\":false,\"error\":\"Slot Wi-Fi tidak valid.\"}");
    return;
  }
  String removed = savedWifis[idx].ssid;
  removeSavedWifi(idx);
  if (WiFi.status() == WL_CONNECTED && WiFi.SSID() == removed) {
    WiFi.disconnect(false);
    setupConnectState = "idle";
  }
  setupScreenDirty = true;
  sendPortalJson(200, "{\"ok\":true}");
}

void handlePortalExit() {
  pendingExitSetupAtMs = millis() + 350;
  sendPortalJson(200, "{\"ok\":true}");
}

void handleCaptiveRedirect() {
  portalServer.sendHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  portalServer.sendHeader("Location", "http://192.168.4.1/", true);
  portalServer.send(302, "text/plain", "");
}

void registerPortalRoutes() {
  if (portalRoutesReady)
    return;
  portalRoutesReady = true;

  portalServer.on("/", HTTP_GET, []() {
    portalServer.sendHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    portalServer.send_P(200, "text/html", WIFI_PORTAL_HTML);
  });
  portalServer.on("/api/status", HTTP_GET, handlePortalStatus);
  portalServer.on("/api/scan", HTTP_GET, handlePortalScan);
  portalServer.on("/api/save", HTTP_POST, handlePortalSave);
  portalServer.on("/api/forget", HTTP_POST, handlePortalForget);
  portalServer.on("/api/exit", HTTP_POST, handlePortalExit);

  portalServer.on("/generate_204", HTTP_GET, handleCaptiveRedirect);
  portalServer.on("/gen_204", HTTP_GET, handleCaptiveRedirect);
  portalServer.on("/hotspot-detect.html", HTTP_GET, handleCaptiveRedirect);
  portalServer.on("/library/test/success.html", HTTP_GET, handleCaptiveRedirect);
  portalServer.on("/connecttest.txt", HTTP_GET, handleCaptiveRedirect);
  portalServer.on("/ncsi.txt", HTTP_GET, handleCaptiveRedirect);
  portalServer.on("/fwlink", HTTP_GET, handleCaptiveRedirect);
  portalServer.onNotFound(handleCaptiveRedirect);
}

void enterWifiSetupMode() {
  wifiSetupMode = true;
  setupScreenDirty = true;
  pendingStaConnect = false;
  pendingExitSetupAtMs = 0;
  setupAutoCloseAtMs = 0;
  setupTargetSsid = "";
  setupConnectState = (WiFi.status() == WL_CONNECTED) ? "connected" : "idle";

  if (WiFi.status() != WL_CONNECTED) {
    // Hentikan scan background STA sebelum memulai SoftAP + /api/scan
    WiFi.disconnect(false);
  }
  WiFi.mode(WIFI_AP_STA);
  IPAddress apIp(192, 168, 4, 1);
  IPAddress apMask(255, 255, 255, 0);
  WiFi.softAPConfig(apIp, apIp, apMask);
  WiFi.softAP(SETUP_AP_SSID);

  portalDns.setErrorReplyCode(DNSReplyCode::NoError);
  portalDns.start(PORTAL_DNS_PORT, "*", apIp);
  registerPortalRoutes();
  portalServer.begin();
  playTone(1500, 60);
  Serial.println("[PORTAL] Mode Setup Aktif -> Wi-Fi: MochiNote-Setup (192.168.4.1)");
}

void exitWifiSetupMode() {
  if (!wifiSetupMode)
    return;
  wifiSetupMode = false;
  pendingStaConnect = false;
  pendingExitSetupAtMs = 0;
  setupAutoCloseAtMs = 0;

  portalServer.stop();
  portalDns.stop();
  WiFi.softAPdisconnect(true);

  if (WiFi.status() == WL_CONNECTED) {
    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);
    configTime(GMT_OFFSET_SEC, DAYLIGHT_OFFSET_SEC, NTP_SERVER_1, NTP_SERVER_2);
  } else if (savedWifiCount > 0) {
    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);
    nextStaRetryIdx = 0;
    connectToSavedSlot(0);
    lastStaRetryMs = millis();
  } else {
    WiFi.disconnect(false);
    WiFi.mode(WIFI_OFF);
  }

  prevDrawnFace = (MochiFace)(-1);
  prevClockStyleRendered = -1;
  prevWifiSetupMode = true;
  playTone(1800, 50);
  Serial.println("[PORTAL] Keluar Mode Setup");
}

void handleWifiPortalTick() {
  unsigned long now = millis();
  if (wifiSetupMode) {
    portalDns.processNextRequest();
    portalServer.handleClient();

    if (pendingStaConnect && now >= pendingStaAtMs) {
      pendingStaConnect = false;
      WiFi.disconnect(false);
      delay(40);
      connectToSavedSlot(0);
      staAttemptStartMs = millis();
    }

    if (setupConnectState == "connecting" && !pendingStaConnect) {
      if (WiFi.status() == WL_CONNECTED) {
        setupConnectState = "connected";
        setupScreenDirty = true;
        configTime(GMT_OFFSET_SEC, DAYLIGHT_OFFSET_SEC, NTP_SERVER_1,
                   NTP_SERVER_2);
        setupAutoCloseAtMs = now + 4500;
        Serial.printf("[PORTAL] Berhasil konek! IP: %s\n",
                      WiFi.localIP().toString().c_str());
      } else if (now - staAttemptStartMs >= 12000) {
        WiFi.disconnect(false);
        setupConnectState = "failed";
        setupScreenDirty = true;
        Serial.println("[PORTAL] Gagal menyambung ke Wi-Fi target.");
      }
    }

    if (pendingExitSetupAtMs != 0 && now >= pendingExitSetupAtMs) {
      exitWifiSetupMode();
      return;
    }
    if (setupAutoCloseAtMs != 0 && now >= setupAutoCloseAtMs) {
      exitWifiSetupMode();
      return;
    }
    return;
  }

  // Rotasi multi-WiFi di luar Mode Setup jika sedang tidak terhubung
  if (savedWifiCount > 1 && currentWorkMode == MODE_IDLE &&
      WiFi.status() != WL_CONNECTED && (now - lastStaRetryMs >= 18000)) {
    lastStaRetryMs = now;
    nextStaRetryIdx = (nextStaRetryIdx + 1) % savedWifiCount;
    connectToSavedSlot(nextStaRetryIdx);
  }
}

void setupWiFiAndClock() {
  loadPortalSettings();
  configTime(GMT_OFFSET_SEC, DAYLIGHT_OFFSET_SEC, NTP_SERVER_1, NTP_SERVER_2);

  if (savedWifiCount == 0) {
    Serial.println("[WIFI] Belum ada Wi-Fi tersimpan -> Buka Mode Setup Captive Portal");
    enterWifiSetupMode();
    return;
  }

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  nextStaRetryIdx = 0;
  connectToSavedSlot(0);
  lastStaRetryMs = millis();
  Serial.println("[WIFI] Menghubungkan di background...");
}

int chunkSequence = 0;

bool enqueueCloudJob(AudioJobType jobType) {
  if (!uploadQueue)
    return false;
  AudioUploadJob job;
  memset(&job, 0, sizeof(job));
  job.type = jobType;
  job.slot = -1;
  return xQueueSend(uploadQueue, &job, pdMS_TO_TICKS(50)) == pdTRUE;
}

// Tukar buffer Ping-Pong PSRAM (< 1 ms) lalu antrekan ke background task upload
bool enqueueActiveChunk(bool isFinalChunk) {
  if (!audioBufMutex || !uploadQueue)
    return false;

  AudioUploadJob job;
  memset(&job, 0, sizeof(job));

  if (xSemaphoreTake(audioBufMutex, pdMS_TO_TICKS(100)) != pdTRUE)
    return false;

  int doneSlot = activeRecSlot;
  int nextSlot = 1 - activeRecSlot;

  // Untuk chunk tengah (non-final), tunggu jika slot kedua masih sibuk upload
  if (!isFinalChunk && slotUploading[nextSlot]) {
    xSemaphoreGive(audioBufMutex);
    return false;
  }

  job.type = JOB_UPLOAD_CHUNK;
  job.slot = doneSlot;
  job.pcmBytes = slotPcmBytes[doneSlot];
  job.speechFrames = slotSpeechFrames[doneSlot];
  job.maxPeak = slotMaxPeak[doneSlot];
  job.seq = ++chunkSequence;
  job.isFinal = isFinalChunk;

  if (!slotUploading[doneSlot] && job.pcmBytes > 0 && psramWavBufs[doneSlot]) {
    slotUploading[doneSlot] = true;
  } else {
    job.slot = -1;
    job.pcmBytes = 0;
  }

  if (isFinalChunk) {
    isRecordingActive = false;
    latestMicVolume = 0;
    quietStreakMs = 0;
    bufferFullWaiting = false;
    if (!slotUploading[nextSlot]) {
      activeRecSlot = nextSlot;
      slotPcmBytes[nextSlot] = 0;
      slotSpeechFrames[nextSlot] = 0;
      slotMaxPeak[nextSlot] = 0;
    }
  } else {
    activeRecSlot = nextSlot;
    slotPcmBytes[nextSlot] = 0;
    slotSpeechFrames[nextSlot] = 0;
    slotMaxPeak[nextSlot] = 0;
    quietStreakMs = 0;
    bufferFullWaiting = false;
  }
  xSemaphoreGive(audioBufMutex);

  // Silence Gate (VAD): skip chunk non-final hanya jika benar-benar hening total
  Serial.printf("[CHUNK] #%d siap: bytes=%u frames=%lu peak=%ld final=%d\n",
                job.seq, (unsigned int)job.pcmBytes,
                (unsigned long)job.speechFrames, (long)job.maxPeak,
                job.isFinal ? 1 : 0);
  if (!isFinalChunk && job.speechFrames < 3 && job.maxPeak < 280) {
    Serial.printf("[VAD] Chunk #%d hening total (frames=%lu peak=%ld) -> dilewati\n",
                  job.seq, (unsigned long)job.speechFrames, (long)job.maxPeak);
    if (job.slot >= 0 &&
        xSemaphoreTake(audioBufMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
      slotUploading[job.slot] = false;
      slotPcmBytes[job.slot] = 0;
      xSemaphoreGive(audioBufMutex);
    }
    return true;
  }

  if (xQueueSend(uploadQueue, &job, pdMS_TO_TICKS(100)) == pdTRUE) {
    return true;
  }

  if (job.slot >= 0 &&
      xSemaphoreTake(audioBufMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
    slotUploading[job.slot] = false;
    xSemaphoreGive(audioBufMutex);
  }
  return false;
}

void processAudioUploadJob(const AudioUploadJob &job) {
  if (job.type == JOB_START_MEETING) {
    if (WiFi.status() == WL_CONNECTED && netMutex &&
        xSemaphoreTake(netMutex, portMAX_DELAY) == pdTRUE) {
      if (currentMeetingId.length() == 0) {
        startMeetingOnCloud("Daily Standup Tim");
      }
      sendHeartbeat("listening");
      xSemaphoreGive(netMutex);
    }
    return;
  }

  if (job.type == JOB_HEARTBEAT_LISTENING) {
    if (WiFi.status() == WL_CONNECTED && netMutex &&
        xSemaphoreTake(netMutex, portMAX_DELAY) == pdTRUE) {
      sendHeartbeat("listening");
      xSemaphoreGive(netMutex);
    }
    return;
  }

  // JOB_UPLOAD_CHUNK
  bool hasValidAudio =
      (job.slot >= 0 && job.slot < 2 && psramWavBufs[job.slot] && job.pcmBytes > 0);
  uint8_t *wavBuf = hasValidAudio ? psramWavBufs[job.slot] : nullptr;

  if (WiFi.status() == WL_CONNECTED && netMutex &&
      xSemaphoreTake(netMutex, portMAX_DELAY) == pdTRUE) {
    if (currentMeetingId.length() == 0) {
      startMeetingOnCloud("Daily Standup Tim");
    }

    if (currentMeetingId.length() > 0) {
      // 1. Jika ini potongan terakhir saat rapat selesai, panggil end-meeting
      if (job.isFinal) {
        WiFiClientSecure clientEnd;
        clientEnd.setInsecure();
        HTTPClient httpEnd;
        String endUrl =
            String(SUPABASE_BASE_URL) + "/functions/v1/end-meeting";
        if (httpEnd.begin(clientEnd, endUrl)) {
          applySupabaseHeaders(httpEnd);
          httpEnd.setTimeout(15000);
          String endPayload =
              String("{\"meeting_id\":\"") + currentMeetingId + "\"}";
          int endCode = httpEnd.POST(endPayload);
          Serial.printf("[MOCHINOTE] end-meeting HTTP %d\n", endCode);
          httpEnd.end();
        }
      }

      if (!wavBuf) {
        if (job.isFinal) {
          WiFiClientSecure clientFb;
          clientFb.setInsecure();
          HTTPClient httpFb;
          String ingestUrl =
              String(SUPABASE_BASE_URL) + "/functions/v1/ingest-audio";
          if (httpFb.begin(clientFb, ingestUrl)) {
            applySupabaseHeaders(httpFb);
            httpFb.setTimeout(60000);
            String fallbackPayload =
                String("{\"meeting_id\":\"") + currentMeetingId + "\"}";
            int code = httpFb.POST(fallbackPayload);
            Serial.printf("[MOCHINOTE] ingest-audio (fallback) HTTP %d\n",
                          code);
            httpFb.end();
          }
        }
      } else {
        // 2. Bungkus PCM 16kHz 16-bit menjadi WAV & encode Base64 ke 1 buffer PSRAM
        writeWavHeader(wavBuf, job.pcmBytes, MIC_SAMPLE_RATE);
        size_t totalWavSize = WAV_HEADER_SIZE + job.pcmBytes;
        size_t b64MaxLen = ((totalWavSize + 2) / 3) * 4 + 4;

        bool useColab = (runtimeNgrokUrl.length() > 0);
        String targetUrl =
            useColab ? (runtimeNgrokUrl + "/transcribe")
                     : (String(SUPABASE_BASE_URL) + "/functions/v1/ingest-audio");
        String audioField = useColab ? "audio" : "audio_base64";
        String prefix = String("{\"meeting_id\":\"") + currentMeetingId +
                        "\",\"chunk_index\":" + String(job.seq) +
                        ",\"is_chunk\":" + String(job.isFinal ? "false" : "true") +
                        ",\"" + audioField + "\":\"";
        String suffix = "\"}";

        size_t maxTotalJsonLen =
            prefix.length() + b64MaxLen + suffix.length() + 1;
        uint8_t *jsonPayload = psramFound()
                                   ? (uint8_t *)ps_malloc(maxTotalJsonLen)
                                   : (uint8_t *)malloc(maxTotalJsonLen);

        if (!jsonPayload) {
          Serial.printf(
              "[ASYNC CHUNK] GAGAL malloc PSRAM %u bytes (FreePSRAM=%u FreeHeap=%u)\n",
              (unsigned int)maxTotalJsonLen, (unsigned int)ESP.getFreePsram(),
              (unsigned int)ESP.getFreeHeap());
        } else {
          size_t b64OutLen = 0;
          memcpy(jsonPayload, prefix.c_str(), prefix.length());
          mbedtls_base64_encode(jsonPayload + prefix.length(), b64MaxLen,
                                &b64OutLen, wavBuf, totalWavSize);
          memcpy(jsonPayload + prefix.length() + b64OutLen, suffix.c_str(),
                 suffix.length());
          size_t totalJsonLen = prefix.length() + b64OutLen + suffix.length();
          jsonPayload[totalJsonLen] = '\0';

          int code = -1;
          for (int attempt = 1; attempt <= 2; attempt++) {
            WiFiClientSecure clientUp;
            clientUp.setInsecure();
            HTTPClient httpUp;
            if (httpUp.begin(clientUp, targetUrl)) {
              applySupabaseHeaders(httpUp);
              httpUp.setTimeout(60000);
              Serial.printf(
                  "[ASYNC CHUNK] Kirim #%d percobaan %d (%u WAV, JSON %u, Heap=%u, PSRAM=%u)...\n",
                  job.seq, attempt, (unsigned int)totalWavSize,
                  (unsigned int)totalJsonLen, (unsigned int)ESP.getFreeHeap(),
                  (unsigned int)ESP.getFreePsram());
              code = httpUp.POST(jsonPayload, totalJsonLen);
              Serial.printf("[ASYNC CHUNK] #%d -> HTTP %d\n", job.seq, code);
              if (code != 200) {
                Serial.printf("[ASYNC ERR] %s\n", httpUp.getString().c_str());
              }
              httpUp.end();
              if (code > 0)
                break;
            } else {
              Serial.println("[ASYNC ERR] http.begin gagal");
            }
            vTaskDelay(pdMS_TO_TICKS(400));
          }
          free(jsonPayload);
        }
      }

      if (job.isFinal) {
        currentMeetingId = "";
        sendHeartbeat("idle");
      } else if (runtimeNgrokUrl.length() == 0) {
        sendHeartbeat("listening");
      }
    }
    xSemaphoreGive(netMutex);
  }

  if (job.slot >= 0 && job.slot < 2 && audioBufMutex &&
      xSemaphoreTake(audioBufMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
    slotUploading[job.slot] = false;
    slotPcmBytes[job.slot] = 0;
    slotSpeechFrames[job.slot] = 0;
    slotMaxPeak[job.slot] = 0;
    xSemaphoreGive(audioBufMutex);
  }

  if (job.isFinal) {
    currentMeetingId = "";
    finalProcessingComplete = true;
  }
}

void audioUploadTask(void *param) {
  (void)param;
  AudioUploadJob job;
  for (;;) {
    if (xQueueReceive(uploadQueue, &job, portMAX_DELAY) == pdTRUE) {
      processAudioUploadJob(job);
    }
  }
}

// ============================================================================
// BACKGROUND TASK SINKRONISASI DASHBOARD (CORE 0)
// - Kirim heartbeat state ESP tiap 8 detik
// - Cek perintah dari Dashboard tiap ~2 detik (mute, mulai/akhiri rapat)
// ============================================================================
void cloudSyncTask(void *param) {
  (void)param;
  unsigned long lastBeat = 0;
  bool hasSentInitialBeat = false;
  for (;;) {
    vTaskDelay(pdMS_TO_TICKS(2000));
    if (wifiSetupMode || WiFi.status() != WL_CONNECTED ||
        currentWorkMode == MODE_PROCESSING)
      continue;
    if (pendingRemoteState != -1)
      continue; // tunggu loop() mengeksekusi perintah dulu

    if (!netMutex || xSemaphoreTake(netMutex, pdMS_TO_TICKS(50)) != pdTRUE)
      continue; // upload async sedang memakai TLS, lewati siklus ini tanpa macet

    if (!hasSentInitialBeat) {
      const char *stInit = (currentWorkMode == MODE_LISTENING) ? "listening"
                           : (currentWorkMode == MODE_MUTED)   ? "muted"
                                                               : "idle";
      if (sendHeartbeat(stInit)) {
        hasSentInitialBeat = true;
        lastBeat = millis();
      }
      xSemaphoreGive(netMutex);
      continue;
    }

    pollDashboardCommand();

    if (pendingRemoteState == -1 && millis() - lastBeat >= HEARTBEAT_INTERVAL_MS) {
      lastBeat = millis();
      const char *st = (currentWorkMode == MODE_LISTENING) ? "listening"
                       : (currentWorkMode == MODE_MUTED)   ? "muted"
                                                           : "idle";
      sendHeartbeat(st);
    }
    xSemaphoreGive(netMutex);
  }
}

// Mulai rekam (non-blocking: langsung rekam ke PSRAM tanpa tunggu HTTP)
void beginListening(bool createMeetingOnCloud) {
  if (audioBufMutex &&
      xSemaphoreTake(audioBufMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
    if (slotUploading[0] && !slotUploading[1])
      activeRecSlot = 1;
    else
      activeRecSlot = 0;
    slotPcmBytes[activeRecSlot] = 0;
    slotSpeechFrames[activeRecSlot] = 0;
    slotMaxPeak[activeRecSlot] = 0;
    quietStreakMs = 0;
    bufferFullWaiting = false;
    latestMicVolume = 0;
    isRecordingActive = true;
    xSemaphoreGive(audioBufMutex);
  }

  currentWorkMode = MODE_LISTENING;
  meetingStartMs = millis();
  chunkSequence = 0;
  finalProcessingComplete = false;
  updateLedRing(currentWorkMode, 0);
  renderDisplay(currentWorkMode, currentDisplayMode, 0,
                WiFi.status() == WL_CONNECTED);
  playModeVoiceOrBeep(MODE_LISTENING);

  if (createMeetingOnCloud) {
    enqueueCloudJob(JOB_START_MEETING);
  } else {
    enqueueCloudJob(JOB_HEARTBEAT_LISTENING);
  }
}

// Akhiri rekam -> serahkan final chunk ke queue background tanpa freeze UI
void finishListeningAndUpload() {
  currentWorkMode = MODE_PROCESSING;
  processingStartedMs = millis();
  finalProcessingComplete = false;
  updateLedRing(currentWorkMode, 0);
  renderDisplay(currentWorkMode, currentDisplayMode, 0,
                WiFi.status() == WL_CONNECTED);
  if (!enqueueActiveChunk(true)) {
    finalProcessingComplete = true;
  }
}

// Jalankan perintah yang datang dari Dashboard
void applyRemoteCommand() {
  int cmd = pendingRemoteState;
  if (cmd == -1)
    return;
  pendingRemoteState = -1;

  if (cmd == MODE_LISTENING) {
    if (currentWorkMode == MODE_IDLE) {
      // Rapat dibuat dari Dashboard -> pakai meeting_id yang sudah ada
      if (remoteMeetingId.length() > 0) {
        currentMeetingId = remoteMeetingId;
        beginListening(false);
      } else {
        beginListening(true);
      }
    } else if (currentWorkMode == MODE_MUTED) {
      if (audioBufMutex &&
          xSemaphoreTake(audioBufMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
        isRecordingActive = true;
        xSemaphoreGive(audioBufMutex);
      }
      currentWorkMode = MODE_LISTENING; // lanjut rekam
      playTone(1400, 60);
    }
  } else if (cmd == MODE_MUTED) {
    if (currentWorkMode == MODE_LISTENING) {
      if (audioBufMutex &&
          xSemaphoreTake(audioBufMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
        isRecordingActive = false;
        latestMicVolume = 0;
        xSemaphoreGive(audioBufMutex);
      }
      currentWorkMode = MODE_MUTED; // jeda rekam, LED merah
      playTone(700, 80);
    }
  } else if (cmd == MODE_IDLE) {
    if (currentWorkMode == MODE_LISTENING || currentWorkMode == MODE_MUTED) {
      finishListeningAndUpload();
    }
  }
}

// ============================================================================
// SETUP & LOOP UTAMA ARDUINO
// ============================================================================
void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.printf("START ROBOT NOTULENSI IOT | ResetReason=%d | Heap=%u | PSRAM=%u\n",
                (int)esp_reset_reason(), (unsigned int)ESP.getFreeHeap(),
                (unsigned int)ESP.getFreePsram());

  pinMode(TOUCH_PIN, INPUT_PULLUP);
  bool bootSetupHold = (digitalRead(TOUCH_PIN) == LOW);

  strip.begin();
  strip.setBrightness(LED_BRIGHTNESS);
  updateLedRing(MODE_IDLE, 0);

  gfx->begin(16000000); // 16 MHz stabil untuk kabel jumper breadboard
  gfx->fillScreen(COL_BLACK);
  renderDisplay(MODE_IDLE, currentDisplayMode, 0, false);

  audioBufMutex = xSemaphoreCreateMutex();
  netMutex = xSemaphoreCreateMutex();
  uploadQueue = xQueueCreate(8, sizeof(AudioUploadJob));

  setupMic();
  setupSpeaker();
  playModeVoiceOrBeep(MODE_IDLE);

  setupWiFiAndClock();
  if (!wifiSetupMode && (bootSetupHold || digitalRead(TOUCH_PIN) == LOW)) {
    enterWifiSetupMode();
    touching = (digitalRead(TOUCH_PIN) == LOW);
    longPressHandled = touching;
  }
  if (wifiSetupMode) {
    renderDisplay(MODE_IDLE, currentDisplayMode, 0, false);
  }

  // Task Mic Kontinyu (Core 1, Prioritas 2), Async Upload & CloudSync (Core 0)
  xTaskCreatePinnedToCore(micRecordTask, "MicRec", 4096, NULL, 2, NULL, 1);
  xTaskCreatePinnedToCore(audioUploadTask, "AudioUp", 16384, NULL, 1, NULL, 0);
  xTaskCreatePinnedToCore(cloudSyncTask, "CloudSync", 12288, NULL, 1, NULL, 0);
}

void loop() {
  unsigned long now = millis();
  handleWifiPortalTick();

  // Push button is active-LOW and its contacts bounce, so only accept a new
  // level after it has stayed stable for BUTTON_DEBOUNCE_MS.
  static bool lastRawTouch = false;
  static bool touch = false;
  static unsigned long lastRawChangeMs = 0;
  bool rawTouch = (digitalRead(TOUCH_PIN) == LOW);
  if (rawTouch != lastRawTouch) {
    lastRawTouch = rawTouch;
    lastRawChangeMs = now;
  }
  if (now - lastRawChangeMs >= BUTTON_DEBOUNCE_MS) {
    touch = rawTouch;
  }

  // Saat Mode Setup Captive Portal aktif: 1x klik untuk keluar ke mode normal
  if (wifiSetupMode) {
    if (touch && !touching) {
      touching = true;
      longPressHandled = false;
      touchStartMs = now;
    }
    if (!touch && touching) {
      unsigned long dur = now - touchStartMs;
      if (!longPressHandled && dur >= 5 && dur < TOUCH_TAP_MAX_MS) {
        exitWifiSetupMode();
      }
      touching = false;
    }
    updateLedRing(currentWorkMode, 0);
    renderDisplay(currentWorkMode, currentDisplayMode, 0,
                  WiFi.status() == WL_CONNECTED);
    delay(8);
    return;
  }

  // 0. Eksekusi perintah dari Dashboard (jika ada)
  applyRemoteCommand();

  // 1. Deteksi Awal Sentuhan (deteksi klik ke-2 langsung saat tombol ditekan turun)
  if (touch && !touching) {
    touching = true;
    longPressHandled = false;
    touchStartMs = now;
    if (pendingSingleTap && (now - lastTapReleaseMs <= DOUBLE_CLICK_MS)) {
      secondTapDown = true;
      pendingSingleTap = false;
      Serial.printf("[BTN] Klik ke-2 ditekan (jeda %lu ms)\n",
                    now - lastTapReleaseMs);
    } else {
      secondTapDown = false;
      Serial.println("[BTN] Ditekan");
    }
  }

  // 2. Tekan & Tahan >= 2 Detik: Ganti Mode Kerja (IDLE <-> LISTENING)
  if (touch && touching && !longPressHandled &&
      (now - touchStartMs >= TOUCH_HOLD_MS)) {
    longPressHandled = true;
    pendingSingleTap = false;
    secondTapDown = false;
    Serial.println("[BTN] Tahan 2s -> Ganti Mode Kerja");
    if (currentWorkMode == MODE_IDLE) {
      beginListening(true);
    } else if (currentWorkMode == MODE_LISTENING ||
               currentWorkMode == MODE_MUTED) {
      finishListeningAndUpload();
    }
  }

  // 3. Lepas Sentuhan Cepat:
  // - Di mode Jam: 2x klik ganti tampilan jam (Digital -> Analog Bold -> Velg Mobil)
  // - Di mode Teks (saat Idle): 2x klik buka Setup Wi-Fi (Captive Portal)
  // - 1x klik ganti tampilan utama (Mochi -> Jam -> Teks)
  if (!touch && touching) {
    unsigned long dur = now - touchStartMs;
    if (!longPressHandled && dur >= 5 && dur < TOUCH_TAP_MAX_MS) {
      bool allowDoubleClick =
          (currentDisplayMode == DISPLAY_CLOCK) ||
          (currentDisplayMode == DISPLAY_TEXT && currentWorkMode == MODE_IDLE);
      if (allowDoubleClick) {
        if (secondTapDown ||
            (pendingSingleTap && (now - lastTapReleaseMs <= DOUBLE_CLICK_MS))) {
          secondTapDown = false;
          pendingSingleTap = false;
          if (currentDisplayMode == DISPLAY_CLOCK) {
            clockStyle = (clockStyle + 1) % 3;
            clockStyleDirty = true;
            prevClockStyleRendered = -1;
            prevSec = -1;
            Serial.printf("[BTN] Double Click -> ClockStyle %d\n", clockStyle);
          } else {
            Serial.println("[BTN] Double Click (Text) -> Buka Setup Wi-Fi");
            enterWifiSetupMode();
          }
        } else {
          pendingSingleTap = true;
          lastTapReleaseMs = now;
        }
      } else {
        secondTapDown = false;
        pendingSingleTap = false;
        currentDisplayMode = (DisplayMode)(((int)currentDisplayMode + 1) % 3);
        tapReactionUntilMs = now + 1800;
        prevDrawnFace = (MochiFace)(-1);
        playTone(1800, 50);
        Serial.printf("[BTN] Tap (%lu ms) -> DisplayMode %d\n", dur,
                      (int)currentDisplayMode);
      }
    } else {
      secondTapDown = false;
    }
    touching = false;
  }

  // Eksekusi 1x klik di mode Jam / Teks jika tidak ada klik ke-2 dalam 500ms
  if (pendingSingleTap && !touching && !secondTapDown &&
      (now - lastTapReleaseMs >= DOUBLE_CLICK_MS)) {
    pendingSingleTap = false;
    currentDisplayMode = (DisplayMode)(((int)currentDisplayMode + 1) % 3);
    tapReactionUntilMs = now + 1800;
    prevDrawnFace = (MochiFace)(-1);
    playTone(1800, 50);
    Serial.printf("[BTN] Single Click -> DisplayMode %d\n",
                  (int)currentDisplayMode);
  }

  // 4. Pantau Volume Mic & Tukar Buffer Ping-Pong Secara Non-Blocking
  int volume = 0;
  if (currentWorkMode == MODE_LISTENING) {
    volume = latestMicVolume;
    if (volume >= 1200 && !wasSpeaking) {
      playTone(1200, 45);
      wasSpeaking = true;
    } else if (volume < 700) {
      wasSpeaking = false;
    }

    size_t curBytes = 0;
    unsigned long qStreak = 0;
    bool bufFull = false;
    if (audioBufMutex &&
        xSemaphoreTake(audioBufMutex, pdMS_TO_TICKS(5)) == pdTRUE) {
      curBytes = slotPcmBytes[activeRecSlot];
      qStreak = quietStreakMs;
      bufFull = bufferFullWaiting;
      xSemaphoreGive(audioBufMutex);
    }

    // 16 kHz * 16-bit mono = 32.000 bytes/detik = 32 bytes/ms
    unsigned long recordedMs = (unsigned long)(curBytes / 32UL);
    bool pauseSplit =
        (recordedMs >= CHUNK_MIN_MS) && (qStreak >= VAD_QUIET_STREAK_MS);
    bool timeSplit = (recordedMs >= CHUNK_INTERVAL_MS) || bufFull;
    if (pauseSplit || timeSplit) {
      static unsigned long lastSwapAttemptLogMs = 0;
      if (enqueueActiveChunk(false)) {
        Serial.printf("[AUDIO] Swap PingPong (%lu ms, pause=%d) -> kirim async\n",
                      recordedMs, pauseSplit ? 1 : 0);
      } else if (now - lastSwapAttemptLogMs >= 3000) {
        lastSwapAttemptLogMs = now;
        Serial.printf("[AUDIO] Menunggu slot upload selesai (%lu ms)...\n",
                      recordedMs);
      }
    }
  } else if (currentWorkMode == MODE_PROCESSING) {
    if (finalProcessingComplete ||
        (processingStartedMs > 0 && now - processingStartedMs >= 75000UL)) {
      finalProcessingComplete = false;
      currentWorkMode = MODE_IDLE;
      updateLedRing(MODE_IDLE, 0);
      playModeVoiceOrBeep(MODE_IDLE);
      Serial.println("[MOCHINOTE] Pemrosesan akhir selesai -> IDLE");
    }
  }

  // 5. Update Ringlight WS2812 & Layar Bulat GC9A01
  updateLedRing(currentWorkMode, volume);
  renderDisplay(currentWorkMode, currentDisplayMode, volume,
                WiFi.status() == WL_CONNECTED);

  delay(8);
}

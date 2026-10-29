-- Mochi Web Dashboard — Sample Seed Data for Testing & Demo

-- 1. Initialize default Mochi device status
INSERT INTO public.device_status (id, is_online, state, wifi_rssi, updated_at)
VALUES ('mochi-01', true, 'idle', -58, NOW())
ON CONFLICT (id) DO UPDATE SET
  is_online = true,
  state = 'idle',
  wifi_rssi = -58,
  updated_at = NOW();

-- 2. Insert Sample Completed Meeting
WITH new_meeting AS (
  INSERT INTO public.meetings (
    title, started_at, ended_at, duration_seconds, status, summary, sentiment, urgency, transcript
  ) VALUES (
    'Sprint 12 Standup — Mochi IoT',
    NOW() - INTERVAL '2 hours',
    NOW() - INTERVAL '1 hour 45 minutes',
    900,
    'completed',
    'Tim mendiskusikan progres fabrikasi housing robot ESP32-S3 dan integrasi layar GC9A01. Pipeline Groq Whisper dan LLaMA 3 menunjukkan latensi inferensi di bawah 3 detik. Semua target sprint berada pada jalur yang tepat.',
    'Produktif',
    'Normal',
    '[00:01] Budi: Halo semua, mari kita mulai standup pagi ini.\n[00:15] Siti: Dari sisi firmware ESP32-S3, driver I2S mikrofon INMP441 sudah stabil.\n[01:02] Andi: Saya sudah selesai menghubungkan layar GC9A01 dan animasi mata Mochi.\n[02:30] Budi: Bagus, kita perlu memastikan dashboard web tersambung via Supabase Realtime hari ini.'
  ) RETURNING id
)
-- 3. Insert Decisions
INSERT INTO public.decisions (meeting_id, content)
SELECT id, 'Gunakan format audio 16kHz 16-bit mono untuk pengiriman ke Groq Whisper via Edge Function' FROM new_meeting
UNION ALL
SELECT id, 'Timer standup dibatasi maksimal 15 menit dengan warning visual di sisa 2 menit' FROM new_meeting;

-- 4. Insert Action Items
WITH meeting_ref AS (
  SELECT id FROM public.meetings WHERE title = 'Sprint 12 Standup — Mochi IoT' LIMIT 1
)
INSERT INTO public.action_items (meeting_id, task, assignee, is_completed)
SELECT id, 'Finalisasi integrasi real-time subscription di dashboard', 'Andi', false FROM meeting_ref
UNION ALL
SELECT id, 'Uji coba ketahanan koneksi WebSocket Mochi di jaringan kampus', 'Siti', true FROM meeting_ref
UNION ALL
SELECT id, 'Siapkan bahan presentasi dan dokumentasi Acceptance Criteria untuk sidang', 'Budi', false FROM meeting_ref;

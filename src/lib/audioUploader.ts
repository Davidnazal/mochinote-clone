import { supabase } from './supabase';

export interface UploadProgressState {
  stage: 'decoding' | 'transcribing' | 'summarizing' | 'done';
  message: string;
  percent: number;
  currentChunk?: number;
  totalChunks?: number;
}

const TARGET_SAMPLE_RATE = 16000;
// Match Whisper's native 30-second Mel spectrogram window & 2-second boundary overlap
const CHUNK_DURATION_SEC = 30;
const CHUNK_OVERLAP_SEC = 2;

function normalizePcmChunk(samples: Float32Array): Float32Array {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
  }

  // Only normalize if signal is above noise floor and below target 0.85 peak
  if (peak < 0.005 || peak >= 0.85) {
    return samples;
  }

  const gain = Math.min(5.0, 0.85 / peak);
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    out[i] = Math.max(-1, Math.min(1, samples[i] * gain));
  }
  return out;
}

function encodeWav16BitMonoBase64(samples: Float32Array, sampleRate: number): string {
  const normalized = normalizePcmChunk(samples);
  const numSamples = normalized.length;
  const dataByteLength = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  // Standard 44-byte RIFF/WAVE header for 16-bit Mono PCM
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, normalized[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export async function inspectAudioDurationSeconds(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';

    const cleanup = () => {
      URL.revokeObjectURL(url);
      audio.removeAttribute('src');
    };

    audio.onloadedmetadata = () => {
      const duration = Number.isFinite(audio.duration) && audio.duration > 0
        ? Math.max(1, Math.round(audio.duration))
        : null;
      cleanup();
      resolve(duration);
    };

    audio.onerror = () => {
      cleanup();
      resolve(null);
    };

    audio.src = url;
  });
}

export async function processAndConvertUploadedAudio(
  file: File,
  meetingTitle: string,
  onProgress: (state: UploadProgressState) => void
): Promise<string> {
  let audioCtx: AudioContext | null = null;
  let createdMeetingId: string | null = null;

  try {
    onProgress({
      stage: 'decoding',
      message: 'Menyiapkan audio...',
      percent: 8,
    });

    const rawBuffer = await file.arrayBuffer();
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AudioContextClass();

    let resampledPcm: Float32Array | null = null;
    let durationSeconds = 1;

    try {
      const decodedBuffer = await audioCtx.decodeAudioData(rawBuffer.slice(0));
      durationSeconds = Math.max(1, Math.round(decodedBuffer.duration));

      const targetLength = Math.max(1, Math.ceil(decodedBuffer.duration * TARGET_SAMPLE_RATE));
      const offlineCtx = new OfflineAudioContext(1, targetLength, TARGET_SAMPLE_RATE);
      const source = offlineCtx.createBufferSource();
      source.buffer = decodedBuffer;
      source.connect(offlineCtx.destination);
      source.start(0);

      const rendered = await offlineCtx.startRendering();
      resampledPcm = rendered.getChannelData(0);
    } catch {
      if (file.size > 4 * 1024 * 1024) {
        throw new Error(
          'Format audio ini tidak dapat dibaca langsung dan ukurannya melebihi 4 MB. Gunakan file MP3, WAV, M4A, atau OGG.'
        );
      }
      const fallbackDuration = await inspectAudioDurationSeconds(file);
      durationSeconds = fallbackDuration ?? 60;
    }

    const cleanTitle = meetingTitle.trim() || file.name.replace(/\.[^/.]+$/, '') || 'Rekaman Rapat';
    const nowIso = new Date().toISOString();

    const { data: meetingRow, error: createError } = await supabase
      .from('meetings')
      .insert({
        title: cleanTitle,
        started_at: nowIso,
        status: 'processing',
        duration_seconds: durationSeconds,
        transcript: '',
      })
      .select('id')
      .single();

    if (createError || !meetingRow?.id) {
      throw new Error(createError?.message || 'Gagal membuat catatan rapat baru.');
    }

    const meetingId: string = meetingRow.id;
    createdMeetingId = meetingId;

    if (!resampledPcm) {
      onProgress({
        stage: 'transcribing',
        message: 'Mencatat percakapan dan menyusun ringkasan...',
        percent: 55,
        currentChunk: 1,
        totalChunks: 1,
      });

      const base64Raw = arrayBufferToBase64(rawBuffer);
      const { error: fnError } = await supabase.functions.invoke('ingest-audio', {
        body: {
          meeting_id: meetingId,
          is_chunk: false,
          skip_device_reset: true,
          duration_seconds: durationSeconds,
          audio_base64: base64Raw,
          audio_mime_type: file.type || 'audio/mpeg',
          audio_filename: file.name || 'upload.mp3',
        },
      });

      if (fnError) {
        throw new Error(fnError.message || 'Gagal memproses file audio.');
      }

      onProgress({
        stage: 'done',
        message: 'Selesai!',
        percent: 100,
      });

      return meetingId;
    }

    const samplesPerChunk = CHUNK_DURATION_SEC * TARGET_SAMPLE_RATE;
    const overlapSamples = CHUNK_OVERLAP_SEC * TARGET_SAMPLE_RATE;
    const stepSamples = Math.max(1, samplesPerChunk - overlapSamples);

    const chunkRanges: Array<{ start: number; end: number }> = [];
    for (let start = 0; start < resampledPcm.length; start += stepSamples) {
      const end = Math.min(resampledPcm.length, start + samplesPerChunk);
      chunkRanges.push({ start, end });
      if (end >= resampledPcm.length) break;
    }

    const totalChunks = Math.max(1, chunkRanges.length);

    for (let i = 0; i < totalChunks; i++) {
      const { start, end } = chunkRanges[i];
      const isLastChunk = i === totalChunks - 1;
      const chunkNumber = i + 1;

      const slicePcm = resampledPcm.subarray(start, end);
      const wavBase64 = encodeWav16BitMonoBase64(slicePcm, TARGET_SAMPLE_RATE);

      if (!isLastChunk) {
        const progressPercent = Math.round(12 + (chunkNumber / totalChunks) * 72);
        onProgress({
          stage: 'transcribing',
          message: `Mencatat percakapan (Bagian ${chunkNumber}/${totalChunks})...`,
          percent: progressPercent,
          currentChunk: chunkNumber,
          totalChunks,
        });

        const { error: chunkErr } = await supabase.functions.invoke('ingest-audio', {
          body: {
            meeting_id: meetingId,
            is_chunk: true,
            chunk_index: chunkNumber,
            skip_device_reset: true,
            audio_base64: wavBase64,
            audio_mime_type: 'audio/wav',
            audio_filename: `chunk_${chunkNumber}.wav`,
          },
        });

        if (chunkErr) {
          throw new Error(chunkErr.message || `Gagal memproses bagian audio ke-${chunkNumber}.`);
        }
      } else {
        onProgress({
          stage: 'summarizing',
          message: 'Menyusun ringkasan dan daftar tugas...',
          percent: 90,
          currentChunk: chunkNumber,
          totalChunks,
        });

        const { error: finalErr } = await supabase.functions.invoke('ingest-audio', {
          body: {
            meeting_id: meetingId,
            is_chunk: false,
            chunk_index: chunkNumber,
            skip_device_reset: true,
            duration_seconds: durationSeconds,
            audio_base64: wavBase64,
            audio_mime_type: 'audio/wav',
            audio_filename: `chunk_${chunkNumber}.wav`,
          },
        });

        if (finalErr) {
          throw new Error(finalErr.message || 'Gagal menyusun ringkasan akhir rapat.');
        }
      }
    }

    resampledPcm.fill(0);
    resampledPcm = null;

    onProgress({
      stage: 'done',
      message: 'Selesai!',
      percent: 100,
      currentChunk: totalChunks,
      totalChunks,
    });

    return meetingId;
  } catch (err) {
    if (createdMeetingId) {
      await supabase
        .from('meetings')
        .update({
          status: 'cancelled',
          summary: 'Pemrosesan file audio terhenti sebelum selesai.',
          ended_at: new Date().toISOString(),
        })
        .eq('id', createdMeetingId);
    }
    throw err;
  } finally {
    if (audioCtx && audioCtx.state !== 'closed') {
      await audioCtx.close().catch(() => {});
    }
  }
}

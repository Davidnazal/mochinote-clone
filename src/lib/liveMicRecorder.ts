import { supabase } from './supabase';

const TARGET_SAMPLE_RATE = 16000;
const CHUNK_DURATION_SEC = 30;
const CHUNK_OVERLAP_SEC = 2;
const SAMPLES_PER_CHUNK = CHUNK_DURATION_SEC * TARGET_SAMPLE_RATE;
const OVERLAP_SAMPLES = CHUNK_OVERLAP_SEC * TARGET_SAMPLE_RATE;

function normalizePcmChunk(samples: Float32Array): Float32Array {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
  }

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

function calculateRms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    sumSq += samples[i] * samples[i];
  }
  return Math.sqrt(sumSq / samples.length);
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

function downsampleBuffer(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate: number
): Float32Array {
  if (inputSampleRate === targetSampleRate) {
    return new Float32Array(input);
  }
  const ratio = inputSampleRate / targetSampleRate;
  const newLength = Math.round(input.length / ratio);
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;

  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
      accum += input[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

export interface AudioInputDeviceOption {
  deviceId: string;
  label: string;
}

export async function listAudioInputDevices(): Promise<AudioInputDeviceOption[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audioinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Mikrofon ${idx + 1}`,
      }));
  } catch {
    return [];
  }
}

export class LiveMicRecorder {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;

  private pcmBuffer: Float32Array = new Float32Array(0);
  private chunkCounter = 0;
  private isMuted = false;
  private isStopping = false;
  private meetingId: string;
  private pendingUploads: Set<Promise<void>> = new Set();
  private onChunkTranscribed?: () => void;

  constructor(meetingId: string, onChunkTranscribed?: () => void) {
    this.meetingId = meetingId;
    this.onChunkTranscribed = onChunkTranscribed;
  }

  async start(deviceId?: string): Promise<void> {
    const constraints: MediaStreamConstraints = {
      audio: deviceId
        ? {
            deviceId: { exact: deviceId },
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          }
        : {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
    };

    this.stream = await navigator.mediaDevices.getUserMedia(constraints);
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new AudioContextClass();

    const inputSampleRate = this.audioCtx.sampleRate;
    this.sourceNode = this.audioCtx.createMediaStreamSource(this.stream);

    this.analyserNode = this.audioCtx.createAnalyser();
    this.analyserNode.fftSize = 64;
    this.analyserNode.smoothingTimeConstant = 0.75;

    this.processorNode = this.audioCtx.createScriptProcessor(4096, 1, 1);
    this.processorNode.onaudioprocess = (event: AudioProcessingEvent) => {
      if (this.isMuted || this.isStopping) return;
      const inputData = event.inputBuffer.getChannelData(0);
      const downsampled = downsampleBuffer(inputData, inputSampleRate, TARGET_SAMPLE_RATE);

      const combined = new Float32Array(this.pcmBuffer.length + downsampled.length);
      combined.set(this.pcmBuffer, 0);
      combined.set(downsampled, this.pcmBuffer.length);
      this.pcmBuffer = combined;

      if (this.pcmBuffer.length >= SAMPLES_PER_CHUNK) {
        const chunkSamples = this.pcmBuffer.slice(0, SAMPLES_PER_CHUNK);
        const remaining = this.pcmBuffer.slice(SAMPLES_PER_CHUNK - OVERLAP_SAMPLES);
        this.pcmBuffer = remaining;
        this.dispatchChunkUpload(chunkSamples, true);
      }
    };

    this.sourceNode.connect(this.analyserNode);
    this.analyserNode.connect(this.processorNode);
    this.processorNode.connect(this.audioCtx.destination);
  }

  setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.stream) {
      this.stream.getAudioTracks().forEach((track) => {
        track.enabled = !muted;
      });
    }
  }

  getWaveformBars(barCount = 22): number[] {
    if (!this.analyserNode || this.isMuted) {
      return Array(barCount).fill(8);
    }
    const freqData = new Uint8Array(this.analyserNode.frequencyBinCount);
    this.analyserNode.getByteFrequencyData(freqData);
    const bars: number[] = [];
    for (let i = 0; i < barCount; i++) {
      const binIdx = Math.min(freqData.length - 1, Math.floor((i / barCount) * (freqData.length * 0.75)));
      const val = freqData[binIdx] || 0;
      const pct = Math.max(8, Math.min(96, Math.round((val / 255) * 92) + 8));
      bars.push(pct);
    }
    return bars;
  }

  private dispatchChunkUpload(samples: Float32Array, isChunk: boolean, durationSeconds?: number): Promise<void> {
    const rms = calculateRms(samples);
    // Silence gate: skip sending pure silence on intermediate chunks
    if (isChunk && rms < 0.003) {
      return Promise.resolve();
    }

    this.chunkCounter += 1;
    const currentIdx = this.chunkCounter;
    const hasAudibleSpeech = rms >= 0.003;
    const wavBase64 = hasAudibleSpeech ? encodeWav16BitMonoBase64(samples, TARGET_SAMPLE_RATE) : undefined;

    const uploadPromise = (async () => {
      try {
        await supabase.functions.invoke('ingest-audio', {
          body: {
            meeting_id: this.meetingId,
            is_chunk: isChunk,
            chunk_index: currentIdx,
            skip_device_reset: true,
            duration_seconds: durationSeconds,
            ...(wavBase64
              ? {
                  audio_base64: wavBase64,
                  audio_mime_type: 'audio/wav',
                  audio_filename: `live_chunk_${currentIdx}.wav`,
                }
              : {}),
          },
        });
        if (isChunk && this.onChunkTranscribed) {
          this.onChunkTranscribed();
        }
      } catch (err) {
        console.warn('Live mic chunk upload warning:', err);
      } finally {
        samples.fill(0);
      }
    })();

    this.pendingUploads.add(uploadPromise);
    uploadPromise.finally(() => this.pendingUploads.delete(uploadPromise));
    return uploadPromise;
  }

  async stopAndFinalize(durationSeconds: number): Promise<void> {
    this.isStopping = true;

    if (this.processorNode) {
      this.processorNode.disconnect();
      this.processorNode.onaudioprocess = null;
      this.processorNode = null;
    }
    if (this.analyserNode) {
      this.analyserNode.disconnect();
      this.analyserNode = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      await this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }

    // Wait for any in-flight 30s chunk uploads to complete before final summarization
    if (this.pendingUploads.size > 0) {
      await Promise.allSettled(Array.from(this.pendingUploads));
    }

    const remainingSamples = this.pcmBuffer;
    this.pcmBuffer = new Float32Array(0);

    await this.dispatchChunkUpload(remainingSamples, false, Math.max(1, durationSeconds));
  }

  cleanup(): void {
    this.isStopping = true;
    if (this.processorNode) {
      this.processorNode.disconnect();
      this.processorNode.onaudioprocess = null;
      this.processorNode = null;
    }
    if (this.analyserNode) {
      this.analyserNode.disconnect();
      this.analyserNode = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.pcmBuffer = new Float32Array(0);
  }
}

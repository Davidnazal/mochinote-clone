import React, { useState, useRef, useId } from 'react';
import { Modal } from './Modal';
import {
  inspectAudioDurationSeconds,
  processAndConvertUploadedAudio,
  type UploadProgressState,
} from '../../lib/audioUploader';

interface AudioUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (meetingId: string) => void;
}

const ACCEPTED_AUDIO_EXTENSIONS = '.mp3,.wav,.m4a,.ogg,.webm,.flac,.aac';
const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB in-memory limit

export function AudioUploadModal({ isOpen, onClose, onSuccess }: AudioUploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const titleInputId = useId();
  const fileInputId = useId();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [detectedDurationSec, setDetectedDurationSec] = useState<number | null>(null);
  const [meetingTitle, setMeetingTitle] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<UploadProgressState | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const resetModalState = () => {
    setSelectedFile(null);
    setDetectedDurationSec(null);
    setMeetingTitle('');
    setIsDragging(false);
    setIsProcessing(false);
    setProgress(null);
    setErrorMessage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    if (isProcessing) return;
    resetModalState();
    onClose();
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const formatDuration = (seconds: number | null): string => {
    if (!seconds || seconds <= 0) return 'Durasi otomatis saat diproses';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins === 0) return `${secs} detik`;
    return `${mins} menit ${secs > 0 ? `${secs} detik` : ''}`.trim();
  };

  const handleSelectFile = async (file: File | undefined | null) => {
    if (!file) return;
    setErrorMessage(null);

    const isAudioMime = file.type.startsWith('audio/') || file.type === 'video/webm' || file.type === 'video/mp4';
    const hasAudioExt = /\.(mp3|wav|m4a|ogg|webm|flac|aac)$/i.test(file.name);

    if (!isAudioMime && !hasAudioExt) {
      setErrorMessage('Format berkas belum didukung. Pilih berkas audio berformat MP3, WAV, M4A, OGG, WEBM, atau FLAC.');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMessage('Ukuran berkas melebihi batas 100 MB. Gunakan berkas audio di bawah 100 MB.');
      return;
    }

    setSelectedFile(file);
    if (!meetingTitle.trim()) {
      const suggestedTitle = file.name
        .replace(/\.[^/.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .trim();
      setMeetingTitle(suggestedTitle || 'Rekaman Rapat');
    }

    const duration = await inspectAudioDurationSeconds(file);
    setDetectedDurationSec(duration);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isProcessing) return;
    const droppedFile = e.dataTransfer.files?.[0];
    await handleSelectFile(droppedFile);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || isProcessing) return;

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const createdMeetingId = await processAndConvertUploadedAudio(
        selectedFile,
        meetingTitle,
        (state) => setProgress(state)
      );
      resetModalState();
      onSuccess(createdMeetingId);
    } catch (err: any) {
      setIsProcessing(false);
      setProgress(null);
      setErrorMessage(err?.message || 'Terjadi kendala saat mengonversi berkas audio. Silakan coba lagi.');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Unggah & Konversi Rekaman Audio"
      description="Berkas audio diproses langsung di memori menjadi transkrip dan ringkasan rapat tanpa disimpan ke ruang penyimpanan."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {/* Title Input */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={titleInputId}
            className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider"
          >
            Judul Rapat
          </label>
          <input
            id={titleInputId}
            type="text"
            value={meetingTitle}
            onChange={(e) => setMeetingTitle(e.target.value)}
            disabled={isProcessing}
            placeholder="Contoh: Evaluasi Proyek Mingguan Tim"
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl glass-subtle border border-black/10 dark:border-white/10 text-on-surface text-sm placeholder:text-outline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
          />
        </div>

        {/* File Picker / Dropzone */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={fileInputId}
            className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider"
          >
            Berkas Rekaman Suara
          </label>

          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            accept={ACCEPTED_AUDIO_EXTENSIONS}
            onChange={(e) => handleSelectFile(e.target.files?.[0])}
            disabled={isProcessing}
            className="sr-only"
          />

          {!selectedFile ? (
            <div
              role="button"
              tabIndex={isProcessing ? -1 : 0}
              onClick={() => !isProcessing && fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (!isProcessing && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                if (!isProcessing) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary flex flex-col items-center justify-center gap-2 ${
                isDragging
                  ? 'border-primary bg-primary/10'
                  : 'border-black/15 dark:border-white/15 glass-subtle hover:border-primary/60'
              }`}
            >
              <div className="w-11 h-11 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                <span className="material-symbols-outlined text-[24px]">upload_file</span>
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-on-surface">
                  Klik untuk memilih berkas audio atau tarik ke area ini
                </p>
                <p className="text-xs text-on-surface-variant">
                  Mendukung MP3, WAV, M4A, OGG, WEBM, atau FLAC (otomatis dihapus setelah konversi)
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl glass-subtle border border-black/10 dark:border-white/10 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-500 text-neutral-950 flex items-center justify-center flex-shrink-0">
                  <span className="material-symbols-outlined text-[20px]">audio_file</span>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-on-surface truncate">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    {formatFileSize(selectedFile.size)} • {formatDuration(detectedDurationSec)}
                  </p>
                </div>
              </div>

              {!isProcessing && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    setDetectedDurationSec(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  aria-label="Hapus berkas terpilih"
                  className="min-h-[44px] min-w-[44px] rounded-xl text-on-surface-variant hover:text-error hover:bg-error/10 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors"
                >
                  <span className="material-symbols-outlined text-[20px]">delete</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Zero-Storage Efficiency Info */}
        <div className="rounded-xl glass-subtle px-3.5 py-2.5 border border-black/[0.06] dark:border-white/[0.08] flex items-start gap-2.5 text-xs text-on-surface-variant">
          <span className="material-symbols-outlined text-[18px] text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5">
            check_circle
          </span>
          <span>
            Mode Hemat Penyimpanan Aktif: Berkas suara hanya dibaca sementara di RAM untuk diubah menjadi teks, lalu langsung dibersihkan (0 byte audio disimpan di database).
          </span>
        </div>

        {/* Progress State */}
        {isProcessing && progress && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl glass-panel p-4 flex flex-col gap-2.5 border border-primary/30"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-on-surface">
              <span className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-primary animate-spin">
                  progress_activity
                </span>
                <span>{progress.message}</span>
              </span>
              <span>{progress.percent}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-surface-container-highest overflow-hidden">
              <div
                className="h-full bg-amber-500 transition-all duration-300 rounded-full"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </div>
        )}

        {/* Error State */}
        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl p-3.5 bg-error/10 border border-error/40 text-error text-xs font-medium flex items-start gap-2.5"
          >
            <span className="material-symbols-outlined text-[18px] flex-shrink-0">error</span>
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={handleClose}
            disabled={isProcessing}
            className="min-h-[44px] px-4 py-2 rounded-xl glass-subtle text-on-surface font-body-semibold text-sm hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={!selectedFile || isProcessing}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 text-neutral-950 font-body-semibold text-sm hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shadow-sm flex items-center gap-2 disabled:opacity-50 transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">
              {isProcessing ? 'hourglass_top' : 'transcribe'}
            </span>
            <span>{isProcessing ? 'Memproses Audio...' : 'Konversi ke Notulen'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}

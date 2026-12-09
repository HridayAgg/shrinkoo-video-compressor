import {
  CompressionCancelledError,
  VideoCompressor,
  type CompressProgress,
  type CompressResult,
} from '../ffmpeg/compressor';
import { checkBrowserSupport } from '../ffmpeg/support';
import { isSupportedVideoFile } from '../lib/file';
import { formatBytes, formatDuration, reductionPercent } from '../lib/format';
import {
  DEFAULT_TARGET_MB,
  clampTargetMb,
  type QualityId,
  type ResolutionId,
} from '../lib/presets';

function byId<T extends Element>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Shrinkoo is missing #${id}`);
  return element as unknown as T;
}

interface Elements {
  form: HTMLFormElement;
  dropzone: HTMLElement;
  fileInput: HTMLInputElement;
  fileError: HTMLElement;
  filePanel: HTMLElement;
  preview: HTMLVideoElement;
  previewNote: HTMLElement;
  fileName: HTMLElement;
  removeFile: HTMLButtonElement;
  metaSize: HTMLElement;
  metaDuration: HTMLElement;
  metaResolution: HTMLElement;
  metaCodec: HTMLElement;
  controls: HTMLFieldSetElement;
  targetSlider: HTMLInputElement;
  targetNumber: HTMLInputElement;
  targetChips: HTMLButtonElement[];
  qualityInputs: HTMLInputElement[];
  resolution: HTMLSelectElement;
  compressButton: HTMLButtonElement;
  cancelButton: HTMLButtonElement;
  sampleButton: HTMLButtonElement;
  progressPanel: HTMLElement;
  progressBar: HTMLProgressElement;
  progressLabel: HTMLElement;
  progressPercent: HTMLElement;
  progressDetail: HTMLElement;
  notice: HTMLElement;
  errorPanel: HTMLElement;
  errorMessage: HTMLElement;
  errorDetails: HTMLDetailsElement;
  errorLog: HTMLElement;
  errorDismiss: HTMLButtonElement;
  resultPanel: HTMLElement;
  resultBadge: HTMLElement;
  resultBefore: HTMLElement;
  resultAfter: HTMLElement;
  resultReduction: HTMLElement;
  resultMeta: HTMLElement;
  resultNote: HTMLElement;
  download: HTMLAnchorElement;
  reset: HTMLButtonElement;
}

export class CompressorUI {
  #elements: Elements;
  #compressor = new VideoCompressor();
  #file: File | null = null;
  #previewUrl: string | null = null;
  #downloadUrl: string | null = null;
  #duration = 0;
  #width = 0;
  #height = 0;
  #targetMb = DEFAULT_TARGET_MB;
  #busy = false;

  constructor() {
    this.#elements = {
      form: byId<HTMLFormElement>('compressor-form'),
      dropzone: byId<HTMLElement>('dropzone'),
      fileInput: byId<HTMLInputElement>('file-input'),
      fileError: byId<HTMLElement>('file-error'),
      filePanel: byId<HTMLElement>('file-panel'),
      preview: byId<HTMLVideoElement>('preview'),
      previewNote: byId<HTMLElement>('preview-note'),
      fileName: byId<HTMLElement>('file-name'),
      removeFile: byId<HTMLButtonElement>('remove-file'),
      metaSize: byId<HTMLElement>('meta-size'),
      metaDuration: byId<HTMLElement>('meta-duration'),
      metaResolution: byId<HTMLElement>('meta-resolution'),
      metaCodec: byId<HTMLElement>('meta-codec'),
      controls: byId<HTMLFieldSetElement>('controls'),
      targetSlider: byId<HTMLInputElement>('target-slider'),
      targetNumber: byId<HTMLInputElement>('target-number'),
      targetChips: Array.from(document.querySelectorAll<HTMLButtonElement>('[data-target-mb]')),
      qualityInputs: Array.from(document.querySelectorAll<HTMLInputElement>('input[name="quality"]')),
      resolution: byId<HTMLSelectElement>('resolution'),
      compressButton: byId<HTMLButtonElement>('compress-button'),
      cancelButton: byId<HTMLButtonElement>('cancel-button'),
      sampleButton: byId<HTMLButtonElement>('sample-button'),
      progressPanel: byId<HTMLElement>('progress-panel'),
      progressBar: byId<HTMLProgressElement>('progress-bar'),
      progressLabel: byId<HTMLElement>('progress-label'),
      progressPercent: byId<HTMLElement>('progress-percent'),
      progressDetail: byId<HTMLElement>('progress-detail'),
      notice: byId<HTMLElement>('notice'),
      errorPanel: byId<HTMLElement>('error-panel'),
      errorMessage: byId<HTMLElement>('error-message'),
      errorDetails: byId<HTMLDetailsElement>('error-details'),
      errorLog: byId<HTMLElement>('error-log'),
      errorDismiss: byId<HTMLButtonElement>('error-dismiss'),
      resultPanel: byId<HTMLElement>('result-panel'),
      resultBadge: byId<HTMLElement>('result-badge'),
      resultBefore: byId<HTMLElement>('result-before'),
      resultAfter: byId<HTMLElement>('result-after'),
      resultReduction: byId<HTMLElement>('result-reduction'),
      resultMeta: byId<HTMLElement>('result-meta'),
      resultNote: byId<HTMLElement>('result-note'),
      download: byId<HTMLAnchorElement>('download-button'),
      reset: byId<HTMLButtonElement>('reset-button'),
    };

    this.#bind();
    this.#setTarget(DEFAULT_TARGET_MB);
    this.#checkSupport();
  }

  #checkSupport(): void {
    const support = checkBrowserSupport();
    if (!support.ok) {
      this.#showError(support.message ?? 'This browser cannot run Shrinkoo.');
      this.#elements.dropzone.setAttribute('aria-disabled', 'true');
      this.#elements.fileInput.disabled = true;
    }
  }

  #bind(): void {
    const el = this.#elements;

    el.dropzone.addEventListener('click', (event) => {
      if (event.target === el.fileInput || this.#busy) return;
      el.fileInput.click();
    });

    el.dropzone.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (!this.#busy) el.fileInput.click();
      }
    });

    for (const type of ['dragenter', 'dragover']) {
      el.dropzone.addEventListener(type, (event) => {
        event.preventDefault();
        if (!this.#busy) el.dropzone.classList.add('is-dragging');
      });
    }
    for (const type of ['dragleave', 'dragend']) {
      el.dropzone.addEventListener(type, () => el.dropzone.classList.remove('is-dragging'));
    }
    el.dropzone.addEventListener('drop', (event) => {
      event.preventDefault();
      el.dropzone.classList.remove('is-dragging');
      if (this.#busy) return;
      const file = event.dataTransfer?.files?.[0];
      if (file) this.#acceptFile(file);
    });

    el.fileInput.addEventListener('change', () => {
      const file = el.fileInput.files?.[0];
      if (file) this.#acceptFile(file);
    });

    el.preview.addEventListener('loadedmetadata', () => {
      this.#duration = Number.isFinite(el.preview.duration) ? el.preview.duration : 0;
      this.#width = el.preview.videoWidth;
      this.#height = el.preview.videoHeight;
      el.previewNote.hidden = true;
      el.preview.hidden = false;
      this.#renderMeta();
    });
    el.preview.addEventListener('error', () => {
      if (!this.#file) return;
      el.preview.hidden = true;
      el.previewNote.hidden = false;
      this.#renderMeta();
    });

    el.removeFile.addEventListener('click', () => this.#resetAll());

    el.targetSlider.addEventListener('input', () => {
      this.#setTarget(Number(el.targetSlider.value));
    });
    el.targetNumber.addEventListener('change', () => {
      this.#setTarget(Number(el.targetNumber.value));
    });
    for (const chip of el.targetChips) {
      chip.addEventListener('click', () => {
        this.#setTarget(Number(chip.dataset.targetMb));
      });
    }

    el.form.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.#compress();
    });

    el.cancelButton.addEventListener('click', () => {
      if (!this.#busy) return;
      el.cancelButton.disabled = true;
      el.progressLabel.textContent = 'Cancelling…';
      this.#compressor.cancel();
    });

    el.errorDismiss.addEventListener('click', () => this.#hideError());
    el.reset.addEventListener('click', () => this.#resetAll());
    el.sampleButton.addEventListener('click', () => void this.#loadSample());

    for (const limit of document.querySelectorAll<HTMLButtonElement>('[data-set-target]')) {
      limit.addEventListener('click', () => {
        this.#setTarget(Number(limit.dataset.setTarget));
        document.getElementById('compressor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    window.addEventListener('pagehide', () => this.#revokeUrls());
  }

  #setTarget(value: number): void {
    const el = this.#elements;
    this.#targetMb = clampTargetMb(value);
    el.targetSlider.value = String(this.#targetMb);
    el.targetNumber.value = String(this.#targetMb);
    for (const chip of el.targetChips) {
      chip.setAttribute(
        'aria-pressed',
        String(Number(chip.dataset.targetMb) === this.#targetMb),
      );
    }
  }

  #renderMeta(codec?: string | null, fps?: number | null): void {
    const el = this.#elements;
    if (!this.#file) return;
    el.metaSize.textContent = formatBytes(this.#file.size);
    el.metaDuration.textContent = this.#duration
      ? formatDuration(this.#duration)
      : 'Read at compression';
    el.metaResolution.textContent =
      this.#width && this.#height ? `${this.#width} × ${this.#height}` : 'Read at compression';
    const codecBits = [
      fps ? `${fps} fps` : null,
      codec ?? null,
    ].filter(Boolean);
    el.metaCodec.textContent = codecBits.length ? codecBits.join(' · ') : 'Read at compression';
  }

  #acceptFile(file: File): void {
    const el = this.#elements;
    this.#hideError();
    this.#hideNotice();
    this.#hideResult();

    if (!isSupportedVideoFile(file)) {
      this.#showFileError(
        'That does not look like a video. Choose an MP4, WebM, MOV, MKV, AVI, M4V or OGV file.',
      );
      return;
    }
    if (file.size === 0) {
      this.#showFileError('That file is empty. Choose a different video.');
      return;
    }

    this.#revokePreview();
    this.#file = file;
    this.#duration = 0;
    this.#width = 0;
    this.#height = 0;
    this.#previewUrl = URL.createObjectURL(file);

    el.fileError.hidden = true;
    el.filePanel.hidden = false;
    el.fileName.textContent = file.name;
    el.preview.src = this.#previewUrl;
    el.preview.hidden = false;
    el.previewNote.hidden = true;
    el.controls.disabled = false;
    el.compressButton.disabled = false;
    el.metaDuration.textContent = 'Reading…';
    el.metaResolution.textContent = 'Reading…';
    el.metaCodec.textContent = 'Read at compression';
    this.#renderMeta();

    if (file.size > 1024 * 1024 * 1024) {
      this.#showNotice(
        'This is a large file. Keep the tab open and make sure the device has several GB of free memory.',
      );
    }
  }

  async #compress(): Promise<void> {
    const el = this.#elements;
    if (!this.#file || this.#busy) return;

    const support = checkBrowserSupport();
    if (!support.ok) {
      this.#showError(support.message ?? 'This browser cannot run Shrinkoo.');
      return;
    }

    const quality = (el.qualityInputs.find((input) => input.checked)?.value ??
      'balanced') as QualityId;
    const resolution = el.resolution.value as ResolutionId;

    this.#busy = true;
    this.#setBusy(true);
    this.#hideError();
    this.#hideNotice();
    this.#hideResult();
    el.progressPanel.hidden = false;
    el.progressBar.value = 0;
    el.progressPercent.textContent = '0%';
    el.progressLabel.textContent = 'Loading the compression engine…';
    el.progressDetail.textContent =
      'The FFmpeg engine is fetched once, then runs entirely on your device.';

    try {
      const result = await this.#compressor.compress(
        {
          file: this.#file,
          targetMb: this.#targetMb,
          quality,
          resolution,
          format: 'mp4',
          fallback: {
            durationSeconds: this.#duration,
            width: this.#width,
            height: this.#height,
          },
        },
        (progress) => this.#renderProgress(progress),
      );
      this.#showResult(result);
    } catch (error) {
      if (error instanceof CompressionCancelledError) {
        this.#showNotice('Compression cancelled. Your original file is untouched.');
      } else {
        this.#showError(error instanceof Error ? error.message : String(error));
      }
    } finally {
      this.#busy = false;
      this.#setBusy(false);
      el.progressPanel.hidden = true;
    }
  }

  #renderProgress(progress: CompressProgress): void {
    const el = this.#elements;
    const percent = Math.round(progress.ratio * 100);
    el.progressBar.value = percent;
    el.progressPercent.textContent = `${percent}%`;
    el.progressLabel.textContent = 'Compressing on your device…';
    el.progressDetail.textContent = progress.timeSeconds
      ? `Processed ${formatDuration(progress.timeSeconds)}${
          this.#duration ? ` of ${formatDuration(this.#duration)}` : ''
        }. Keep this tab open.`
      : 'Keep this tab open. Large videos can take a few minutes.';
  }

  #showResult(result: CompressResult): void {
    const el = this.#elements;
    if (!this.#file) return;

    this.#revokeDownload();
    this.#downloadUrl = URL.createObjectURL(result.blob);
    el.download.href = this.#downloadUrl;
    el.download.download = result.outputName;

    const saved = reductionPercent(this.#file.size, result.blob.size);
    el.resultBefore.textContent = formatBytes(this.#file.size);
    el.resultAfter.textContent = formatBytes(result.blob.size);
    el.resultReduction.textContent = `${saved}%`;
    el.resultBadge.textContent = saved > 0 ? `${saved}% smaller` : 'No size gain';
    el.resultBadge.classList.toggle('warn', saved === 0);

    const outputDuration = result.probe.durationSeconds ?? this.#duration;
    el.resultMeta.textContent = [
      `${result.plan.outputWidth} × ${result.plan.outputHeight}`,
      outputDuration ? formatDuration(outputDuration) : null,
      result.plan.audioKbps
        ? `${result.plan.videoKbps} kbps video + ${result.plan.audioKbps} kbps audio`
        : `${result.plan.videoKbps} kbps video`,
      result.outputName.split('.').pop()?.toUpperCase(),
    ]
      .filter(Boolean)
      .join(' · ');

    if (!result.plan.reachable) {
      el.resultNote.textContent = result.plan.reason ?? '';
    } else if (!result.targetReached) {
      el.resultNote.textContent =
        'The result is a little over your target. Try a lower resolution cap or the “Smallest” quality preset.';
    } else if (result.blob.size >= this.#file.size) {
      el.resultNote.textContent =
        'This video was already very compressed, so the new copy is not smaller. A lower target or resolution cap may help.';
    } else {
      el.resultNote.textContent = 'Under your target, with room to spare.';
    }

    this.#renderMeta(result.probe.videoCodec, result.probe.fps);
    el.resultPanel.hidden = false;
    el.download.focus();
  }

  #showFileError(message: string): void {
    const el = this.#elements;
    el.fileError.textContent = message;
    el.fileError.hidden = false;
  }

  #showError(message: string): void {
    const el = this.#elements;
    const [headline, ...rest] = message.split('\n\n');
    el.errorMessage.textContent = headline;
    el.errorLog.textContent = rest.join('\n\n');
    el.errorDetails.hidden = rest.length === 0;
    if (rest.length) el.errorDetails.open = false;
    el.errorPanel.hidden = false;
  }

  #hideError(): void {
    this.#elements.errorPanel.hidden = true;
  }

  #showNotice(message: string): void {
    const el = this.#elements;
    el.notice.textContent = message;
    el.notice.hidden = false;
  }

  #hideNotice(): void {
    this.#elements.notice.hidden = true;
  }

  #hideResult(): void {
    this.#elements.resultPanel.hidden = true;
    this.#revokeDownload();
  }

  #setBusy(busy: boolean): void {
    const el = this.#elements;
    el.controls.disabled = busy || !this.#file;
    el.compressButton.disabled = busy || !this.#file;
    el.cancelButton.hidden = !busy;
    el.cancelButton.disabled = false;
    el.sampleButton.disabled = busy;
    el.removeFile.disabled = busy;
    el.dropzone.classList.toggle('is-busy', busy);
    el.dropzone.setAttribute('aria-busy', String(busy));
  }

  #resetAll(): void {
    const el = this.#elements;
    if (this.#busy) return;
    this.#revokeUrls();
    this.#file = null;
    this.#duration = 0;
    this.#width = 0;
    this.#height = 0;
    el.fileInput.value = '';
    el.preview.removeAttribute('src');
    el.preview.load();
    el.filePanel.hidden = true;
    el.fileError.hidden = true;
    el.controls.disabled = true;
    el.compressButton.disabled = true;
    el.progressPanel.hidden = true;
    el.resultPanel.hidden = true;
    this.#hideError();
    this.#hideNotice();
    this.#setTarget(DEFAULT_TARGET_MB);
    const balanced = el.qualityInputs.find((input) => input.value === 'balanced');
    if (balanced) balanced.checked = true;
    el.resolution.value = 'original';
    el.dropzone.focus();
  }

  async #loadSample(): Promise<void> {
    const el = this.#elements;
    const label = el.sampleButton.textContent;
    el.sampleButton.disabled = true;
    el.sampleButton.textContent = 'Loading sample…';
    try {
      const response = await fetch(new URL('sample.mp4', document.baseURI));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      this.#acceptFile(
        new File([blob], 'shrinkoo-sample.mp4', { type: 'video/mp4' }),
      );
    } catch {
      this.#showError(
        'The sample video could not be loaded. You can still drop in your own file.',
      );
    } finally {
      el.sampleButton.textContent = label;
      el.sampleButton.disabled = this.#busy;
    }
  }

  #revokePreview(): void {
    if (this.#previewUrl) {
      URL.revokeObjectURL(this.#previewUrl);
      this.#previewUrl = null;
    }
  }

  #revokeDownload(): void {
    if (this.#downloadUrl) {
      URL.revokeObjectURL(this.#downloadUrl);
      this.#downloadUrl = null;
    }
  }

  #revokeUrls(): void {
    this.#revokePreview();
    this.#revokeDownload();
  }
}

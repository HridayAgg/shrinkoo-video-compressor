import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { estimateBitratePlan, type BitratePlan } from '../lib/bitrate';
import {
  buildEncodeArgs,
  buildFfprobeArgs,
  buildProbeArgs,
  type OutputFormat,
} from '../lib/ffmpeg-args';
import { inputFileNameFor, outputFileNameFor } from '../lib/file';
import {
  getResolutionCap,
  targetBytesFromMb,
  type QualityId,
  type ResolutionId,
} from '../lib/presets';
import {
  mergeProbe,
  parseFfmpegProbeLog,
  parseFfprobeJson,
  type MediaProbe,
} from '../lib/probe';
import { checkBrowserSupport } from './support';

export interface CompressRequest {
  file: File;
  targetMb: number;
  quality: QualityId;
  resolution: ResolutionId;
  format: OutputFormat;
  /** Metadata already read from the video element; used if probing fails. */
  fallback: { durationSeconds: number; width: number; height: number };
}

export interface CompressProgress {
  ratio: number;
  timeSeconds: number;
}

export interface CompressResult {
  blob: Blob;
  outputName: string;
  plan: BitratePlan;
  probe: MediaProbe;
  targetReached: boolean;
  elapsedMs: number;
}

export class CompressionCancelledError extends Error {
  constructor() {
    super('Compression cancelled.');
    this.name = 'CompressionCancelledError';
  }
}

type ProgressHandler = (progress: CompressProgress) => void;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Owns the FFmpeg WASM worker: lazy loading, probing, one encode at a time, and
 * cancellation. The core is only fetched when a compression actually starts.
 */
export class VideoCompressor {
  #ffmpeg: FFmpeg | null = null;
  #loading: Promise<FFmpeg> | null = null;
  #cancelled = false;
  #busy = false;
  #lastLogs: string[] = [];

  get isBusy(): boolean {
    return this.#busy;
  }

  async #load(): Promise<FFmpeg> {
    const support = checkBrowserSupport();
    if (!support.ok) throw new Error(support.message);

    if (this.#ffmpeg?.loaded) return this.#ffmpeg;
    if (this.#loading) return this.#loading;

    this.#loading = (async () => {
      const ffmpeg = new FFmpeg();
      ffmpeg.on('log', ({ message }) => {
        this.#lastLogs.push(message);
        if (this.#lastLogs.length > 80) this.#lastLogs.shift();
      });

      const [{ default: coreURL }, { default: wasmURL }] = await Promise.all([
        import('@ffmpeg/core?url'),
        import('@ffmpeg/core/wasm?url'),
      ]);

      await ffmpeg.load({
        coreURL: await toBlobURL(coreURL, 'text/javascript'),
        wasmURL: await toBlobURL(wasmURL, 'application/wasm'),
      });

      if (this.#cancelled) {
        ffmpeg.terminate();
        throw new CompressionCancelledError();
      }

      this.#ffmpeg = ffmpeg;
      return ffmpeg;
    })();

    try {
      return await this.#loading;
    } finally {
      this.#loading = null;
    }
  }

  async #probe(ffmpeg: FFmpeg, inputName: string): Promise<MediaProbe> {
    const probeFile = 'probe.json';
    try {
      await ffmpeg.ffprobe(buildFfprobeArgs(inputName, probeFile));
      const json = (await ffmpeg.readFile(probeFile, 'utf8')) as string;
      const parsed = parseFfprobeJson(json);
      if (parsed.durationSeconds || parsed.videoCodec) return parsed;
    } catch {
      // Some core builds ship without ffprobe; fall back to parsing -i output.
    } finally {
      await ffmpeg.deleteFile(probeFile).catch(() => undefined);
    }

    const before = this.#lastLogs.length;
    try {
      await ffmpeg.exec(buildProbeArgs(inputName));
    } catch {
      // `ffmpeg -i` exits non-zero on purpose; the log is the payload.
    }
    return parseFfmpegProbeLog(this.#lastLogs.slice(before).join('\n'));
  }

  async compress(
    request: CompressRequest,
    onProgress: ProgressHandler = () => undefined,
  ): Promise<CompressResult> {
    if (this.#busy) throw new Error('A compression is already running.');
    this.#busy = true;
    this.#cancelled = false;
    this.#lastLogs = [];
    const started = performance.now();
    const inputName = inputFileNameFor(request.file.name);
    const outputName = outputFileNameFor(request.format);
    let ffmpeg: FFmpeg | null = null;

    const progressHandler = ({ progress, time }: { progress: number; time: number }) => {
      onProgress({
        ratio: clamp(Number.isFinite(progress) ? progress : 0, 0, 1),
        timeSeconds: Number.isFinite(time) ? time / 1_000_000 : 0,
      });
    };

    try {
      ffmpeg = await this.#load();
      if (this.#cancelled) throw new CompressionCancelledError();

      await ffmpeg.writeFile(inputName, await fetchFile(request.file));
      if (this.#cancelled) throw new CompressionCancelledError();

      const probed = await this.#probe(ffmpeg, inputName);
      const probe = mergeProbe(probed, {
        durationSeconds: request.fallback.durationSeconds || null,
        width: request.fallback.width || null,
        height: request.fallback.height || null,
      });

      const duration = probe.durationSeconds ?? request.fallback.durationSeconds;
      if (!Number.isFinite(duration) || duration <= 0) {
        throw new Error(
          'Shrinkoo could not read this video. It may be damaged or use a codec this build does not support.',
        );
      }

      const width = probe.width ?? request.fallback.width;
      const height = probe.height ?? request.fallback.height;
      // A failed probe says nothing about audio; assume it exists so the
      // bitrate budget is conservative and the optional map keeps the stream.
      const probeWorked = probe.videoCodec !== null || probe.durationSeconds !== null;
      const hasAudio = probeWorked ? probe.hasAudio : true;
      const plan = estimateBitratePlan({
        targetBytes: targetBytesFromMb(request.targetMb),
        durationSeconds: duration,
        sourceBytes: request.file.size,
        sourceWidth: width,
        sourceHeight: height,
        resolutionCap: getResolutionCap(request.resolution),
        quality: request.quality,
        hasAudio,
      });

      const args = buildEncodeArgs({
        inputName,
        outputName,
        format: request.format,
        plan,
        hasAudio,
        quality: request.quality,
        sourceWidth: width,
        sourceHeight: height,
      });

      ffmpeg.on('progress', progressHandler);
      const exitCode = await ffmpeg.exec(args);
      if (this.#cancelled) throw new CompressionCancelledError();
      if (exitCode !== 0) {
        const tail = this.#lastLogs.slice(-6).join('\n');
        throw new Error(
          `FFmpeg could not compress this file.${
            tail ? `\n\n${tail}` : ''
          }`,
        );
      }

      const data = (await ffmpeg.readFile(outputName)) as Uint8Array;
      if (!data || data.length === 0) {
        throw new Error('FFmpeg produced an empty file. Try a different format or quality preset.');
      }
      const blob = new Blob([data as BlobPart], {
        type: request.format === 'mp4' ? 'video/mp4' : 'video/webm',
      });

      return {
        blob,
        outputName: request.file.name.replace(/\.[^.]+$/, '') + `-shrunk.${request.format}`,
        plan,
        probe,
        targetReached: blob.size <= targetBytesFromMb(request.targetMb),
        elapsedMs: performance.now() - started,
      };
    } catch (error) {
      if (this.#cancelled) throw new CompressionCancelledError();
      throw error;
    } finally {
      ffmpeg?.off('progress', progressHandler);
      if (ffmpeg) {
        await ffmpeg.deleteFile(inputName).catch(() => undefined);
        await ffmpeg.deleteFile(outputName).catch(() => undefined);
      }
      this.#busy = false;
    }
  }

  /** Hard-stop FFmpeg. The next compression reloads the core from scratch. */
  cancel(): void {
    this.#cancelled = true;
    if (this.#ffmpeg) {
      this.#ffmpeg.terminate();
      this.#ffmpeg = null;
    }
    this.#loading = null;
  }

  dispose(): void {
    this.cancel();
  }
}

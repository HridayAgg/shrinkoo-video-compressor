export interface MediaProbe {
  durationSeconds: number | null;
  videoCodec: string | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  audioCodec: string | null;
  audioChannels: number | null;
  hasAudio: boolean;
}

export function emptyProbe(): MediaProbe {
  return {
    durationSeconds: null,
    videoCodec: null,
    width: null,
    height: null,
    fps: null,
    audioCodec: null,
    audioChannels: null,
    hasAudio: false,
  };
}

export function parseFrameRate(value: string | number | undefined): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null;
  if (!value) return null;
  if (value.includes('/')) {
    const [num, den] = value.split('/').map(Number);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
    const fps = num / den;
    return fps > 0 ? Math.round(fps * 100) / 100 : null;
  }
  const fps = Number(value);
  return Number.isFinite(fps) && fps > 0 ? fps : null;
}

function parseChannels(line: string): number | null {
  const explicit = line.match(/(\d+)\s+channels?/i);
  if (explicit) return Number(explicit[1]);
  if (/\bstereo\b/i.test(line)) return 2;
  if (/\bmono\b/i.test(line)) return 1;
  if (/\b5\.1\b/.test(line)) return 6;
  if (/\b7\.1\b/.test(line)) return 8;
  return null;
}

/** Parse the metadata FFmpeg prints for `ffmpeg -i input`. */
export function parseFfmpegProbeLog(log: string): MediaProbe {
  const probe = emptyProbe();
  if (!log) return probe;

  const duration = log.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (duration) {
    probe.durationSeconds =
      Number(duration[1]) * 3600 + Number(duration[2]) * 60 + Number(duration[3]);
  }

  for (const line of log.split(/\r?\n/)) {
    if (/Stream #\d+:\d+.*Video:/.test(line)) {
      probe.videoCodec = line.match(/Video:\s*([a-zA-Z0-9_]+)/)?.[1] ?? null;
      const dims = line.match(/(\d{2,5})x(\d{2,5})/);
      if (dims) {
        probe.width = Number(dims[1]);
        probe.height = Number(dims[2]);
      }
      probe.fps = parseFrameRate(line.match(/([\d.]+)\s+fps/)?.[1]);
    } else if (/Stream #\d+:\d+.*Audio:/.test(line)) {
      probe.audioCodec = line.match(/Audio:\s*([a-zA-Z0-9_]+)/)?.[1] ?? null;
      probe.audioChannels = parseChannels(line);
      probe.hasAudio = true;
    }
  }

  return probe;
}

interface FfprobeStream {
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  r_frame_rate?: string;
  channels?: number;
}

interface FfprobeDocument {
  streams?: FfprobeStream[];
  format?: { duration?: string };
}

/** Parse `ffprobe -of json` output. Invalid JSON yields an empty probe. */
export function parseFfprobeJson(json: string): MediaProbe {
  const probe = emptyProbe();
  if (!json) return probe;
  let document: FfprobeDocument;
  try {
    document = JSON.parse(json) as FfprobeDocument;
  } catch {
    return probe;
  }

  const duration = Number(document.format?.duration);
  if (Number.isFinite(duration) && duration > 0) probe.durationSeconds = duration;

  for (const stream of document.streams ?? []) {
    if (stream.codec_type === 'video' && probe.videoCodec === null) {
      probe.videoCodec = stream.codec_name ?? null;
      probe.width = stream.width ?? null;
      probe.height = stream.height ?? null;
      probe.fps = parseFrameRate(stream.r_frame_rate);
    } else if (stream.codec_type === 'audio' && !probe.hasAudio) {
      probe.audioCodec = stream.codec_name ?? null;
      probe.audioChannels = stream.channels ?? null;
      probe.hasAudio = true;
    }
  }

  return probe;
}

/** Fill gaps in the primary probe from a weaker source (e.g. the video element). */
export function mergeProbe(primary: MediaProbe, fallback: Partial<MediaProbe>): MediaProbe {
  const merged = { ...primary };
  for (const key of Object.keys(fallback) as (keyof MediaProbe)[]) {
    if (merged[key] === null || (key === 'hasAudio' && !merged.hasAudio)) {
      // @ts-expect-error the key/value pair comes from the same interface
      merged[key] = fallback[key];
    }
  }
  return merged;
}

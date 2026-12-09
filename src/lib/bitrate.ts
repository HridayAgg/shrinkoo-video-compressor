import { MIB, computeOutputSize, getQuality, type QualityId } from './presets';

export interface BitrateInput {
  targetBytes: number;
  durationSeconds: number;
  sourceBytes: number;
  sourceWidth: number;
  sourceHeight: number;
  resolutionCap: number | null;
  quality: QualityId;
  hasAudio: boolean;
}

export interface BitratePlan {
  outputWidth: number;
  outputHeight: number;
  scaled: boolean;
  audioKbps: number;
  videoKbps: number;
  maxrateKbps: number;
  bufsizeKbps: number;
  totalKbps: number;
  crf: number;
  /** False when the target cannot fit at a defensible minimum quality. */
  reachable: boolean;
  reason?: string;
}

const MAX_VIDEO_KBPS = 25_000;
const CONTAINER_OVERHEAD = 0.97;

/**
 * Turn a target file size into video/audio bitrates.
 *
 * One pass, constrained quality: a CRF ceiling keeps easy scenes small while
 * `maxrate` keeps the average near the target. If the target is impossible at
 * the minimum defensible bitrate we clamp and flag it instead of producing
 * mush.
 */
export function estimateBitratePlan(input: BitrateInput): BitratePlan {
  const quality = getQuality(input.quality);
  const duration =
    Number.isFinite(input.durationSeconds) && input.durationSeconds > 0
      ? input.durationSeconds
      : 1;
  const targetBytes =
    Number.isFinite(input.targetBytes) && input.targetBytes > 0
      ? input.targetBytes
      : MIB;

  const { width, height, scaled } = computeOutputSize(
    input.sourceWidth,
    input.sourceHeight,
    input.resolutionCap,
  );

  const totalKbps = Math.max(1, (targetBytes * 8) / duration / 1000);
  const usableKbps = totalKbps * CONTAINER_OVERHEAD;

  // Never let audio eat more than 30% of a tight budget.
  const audioCeiling = Math.max(32, Math.min(160, usableKbps * 0.3));
  const audioKbps = input.hasAudio
    ? Math.round(Math.min(quality.audioKbps, audioCeiling))
    : 0;

  const pixels = width * height;
  const qualityFactor =
    quality.id === 'smallest' ? 0.6 : quality.id === 'smaller' ? 0.8 : 1;
  const minVideoKbps = Math.min(
    1200,
    Math.max(60, Math.round((pixels / 3000) * qualityFactor)),
  );

  const availableVideoKbps = usableKbps - audioKbps;
  const sourceKbps =
    input.sourceBytes > 0 ? (input.sourceBytes * 8) / duration / 1000 : Infinity;
  const sourceVideoCeiling = Math.max(
    minVideoKbps,
    sourceKbps * 0.98 - audioKbps,
  );

  const desiredVideoKbps = Math.max(
    minVideoKbps,
    Math.min(MAX_VIDEO_KBPS, Math.floor(availableVideoKbps)),
  );
  const videoKbps = Math.max(
    minVideoKbps,
    Math.min(desiredVideoKbps, Math.floor(sourceVideoCeiling)),
  );

  const reachable = availableVideoKbps >= minVideoKbps;

  return {
    outputWidth: width,
    outputHeight: height,
    scaled,
    audioKbps,
    videoKbps,
    maxrateKbps: videoKbps,
    bufsizeKbps: Math.max(videoKbps * 2, 200),
    totalKbps: Math.round(videoKbps + audioKbps),
    crf: quality.crf,
    reachable,
    reason: reachable
      ? undefined
      : 'That target is too small for this clip length. Shrinkoo will produce the smallest reasonable file instead.',
  };
}

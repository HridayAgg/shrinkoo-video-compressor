export const MIB = 1024 * 1024;

export interface SizePreset {
  id: string;
  label: string;
  note: string;
  mb: number;
}

/** Real-world upload limits people actually hit. */
export const SIZE_PRESETS: readonly SizePreset[] = [
  { id: 'whatsapp', label: 'WhatsApp', note: '16 MB', mb: 16 },
  { id: 'email', label: 'Email', note: '25 MB', mb: 25 },
  { id: 'discord', label: 'Discord', note: '25 MB', mb: 25 },
  { id: 'discord-nitro', label: 'Discord Nitro', note: '50 MB', mb: 50 },
] as const;

export const MIN_TARGET_MB = 1;
export const MAX_TARGET_MB = 500;
export const DEFAULT_TARGET_MB = 16;

/** Keep the target inside the slider range and to one decimal place. */
export function clampTargetMb(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_TARGET_MB;
  const rounded = Math.round(value * 10) / 10;
  return Math.min(MAX_TARGET_MB, Math.max(MIN_TARGET_MB, rounded));
}

export function targetBytesFromMb(mb: number): number {
  return Math.round(clampTargetMb(mb) * MIB);
}

export type QualityId = 'balanced' | 'smaller' | 'smallest';

export interface QualityPreset {
  id: QualityId;
  label: string;
  description: string;
  crf: number;
  audioKbps: number;
  x264Preset: string;
  vp9CpuUsed: number;
}

export const QUALITY_PRESETS: readonly QualityPreset[] = [
  {
    id: 'balanced',
    label: 'Best balance',
    description: 'Good quality at a sensible size',
    crf: 23,
    audioKbps: 128,
    x264Preset: 'medium',
    vp9CpuUsed: 4,
  },
  {
    id: 'smaller',
    label: 'Smaller',
    description: 'Noticeably smaller, still clear',
    crf: 27,
    audioKbps: 96,
    x264Preset: 'slow',
    vp9CpuUsed: 5,
  },
  {
    id: 'smallest',
    label: 'Smallest',
    description: 'Prioritise size over fine detail',
    crf: 31,
    audioKbps: 64,
    x264Preset: 'medium',
    vp9CpuUsed: 6,
  },
] as const;

export function getQuality(id: QualityId): QualityPreset {
  return QUALITY_PRESETS.find((preset) => preset.id === id) ?? QUALITY_PRESETS[0];
}

export type ResolutionId = 'original' | '1080p' | '720p' | '480p';

export interface ResolutionPreset {
  id: ResolutionId;
  label: string;
  /** Cap applied to the shorter edge, so portrait video is treated fairly. */
  shortEdge: number | null;
}

export const RESOLUTION_PRESETS: readonly ResolutionPreset[] = [
  { id: 'original', label: 'Original', shortEdge: null },
  { id: '1080p', label: '1080p', shortEdge: 1080 },
  { id: '720p', label: '720p', shortEdge: 720 },
  { id: '480p', label: '480p', shortEdge: 480 },
] as const;

export function getResolutionCap(id: ResolutionId): number | null {
  return RESOLUTION_PRESETS.find((preset) => preset.id === id)?.shortEdge ?? null;
}

export interface OutputSize {
  width: number;
  height: number;
  scaled: boolean;
}

function toEven(value: number): number {
  return Math.max(2, Math.round(value / 2) * 2);
}

/**
 * Scale so the shorter edge fits the cap while preserving aspect ratio.
 * Dimensions are rounded to even numbers, which H.264 4:2:0 requires.
 */
export function computeOutputSize(
  width: number,
  height: number,
  cap: number | null,
): OutputSize {
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 1280;
  const safeHeight = Number.isFinite(height) && height > 0 ? height : 720;
  const shortEdge = Math.min(safeWidth, safeHeight);
  if (cap === null || shortEdge <= cap) {
    return { width: toEven(safeWidth), height: toEven(safeHeight), scaled: false };
  }
  const scale = cap / shortEdge;
  return {
    width: toEven(safeWidth * scale),
    height: toEven(safeHeight * scale),
    scaled: true,
  };
}

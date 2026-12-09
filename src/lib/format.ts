const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/**
 * Format a byte count using binary units (1 MB = 1024 * 1024 bytes), which is
 * what video tooling and file pickers report.
 */
export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    UNITS.length - 1,
  );
  if (exponent === 0) return `${Math.round(bytes)} B`;
  const value = bytes / 1024 ** exponent;
  const digits = value >= 100 ? 0 : decimals;
  return `${value.toFixed(digits)} ${UNITS[exponent]}`;
}

/** Format seconds as m:ss, or h:mm:ss for clips of an hour or more. */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (value: number) => value.toString().padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${minutes}:${pad(secs)}`;
}

/** Percentage saved, clamped to a sane 0-100 range. */
export function reductionPercent(beforeBytes: number, afterBytes: number): number {
  if (!Number.isFinite(beforeBytes) || beforeBytes <= 0) return 0;
  if (!Number.isFinite(afterBytes) || afterBytes <= 0) return 0;
  const saved = ((beforeBytes - afterBytes) / beforeBytes) * 100;
  return Math.min(100, Math.max(0, Math.round(saved)));
}

/** Human-friendly MB value for a byte count (one decimal). */
export function bytesToMb(bytes: number): number {
  if (!Number.isFinite(bytes) || bytes <= 0) return 0;
  return Math.round((bytes / (1024 * 1024)) * 10) / 10;
}

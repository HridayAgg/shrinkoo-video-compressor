import { describe, expect, it } from 'vitest';
import { formatBytes, formatDuration, reductionPercent } from '../src/lib/format';

describe('formatBytes', () => {
  it('handles zero, negatives and non-numbers', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(-10)).toBe('0 B');
    expect(formatBytes(Number.NaN)).toBe('0 B');
    expect(formatBytes(Number.POSITIVE_INFINITY)).toBe('0 B');
  });

  it('keeps raw bytes below 1 KB', () => {
    expect(formatBytes(1)).toBe('1 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1023)).toBe('1023 B');
  });

  it('uses binary units', () => {
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(1024 * 1024)).toBe('1.0 MB');
    expect(formatBytes(1024 ** 3)).toBe('1.0 GB');
    expect(formatBytes(1024 ** 4)).toBe('1.0 TB');
  });

  it('drops decimals for large values', () => {
    expect(formatBytes(100 * 1024 * 1024)).toBe('100 MB');
    expect(formatBytes(999 * 1024 * 1024)).toBe('999 MB');
  });

  it('honours a custom decimal count', () => {
    expect(formatBytes(1536, 2)).toBe('1.50 KB');
  });
});

describe('formatDuration', () => {
  it('handles zero, negatives and non-numbers', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(-5)).toBe('0:00');
    expect(formatDuration(Number.NaN)).toBe('0:00');
  });

  it('formats minutes and hours', () => {
    expect(formatDuration(5)).toBe('0:05');
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3600)).toBe('1:00:00');
    expect(formatDuration(3661)).toBe('1:01:01');
  });

  it('rounds to the nearest second', () => {
    expect(formatDuration(59.6)).toBe('1:00');
    expect(formatDuration(0.4)).toBe('0:00');
  });
});

describe('reductionPercent', () => {
  it('computes the saved percentage', () => {
    expect(reductionPercent(100, 25)).toBe(75);
    expect(reductionPercent(16 * 1024 * 1024, 4 * 1024 * 1024)).toBe(75);
  });

  it('clamps and guards bad input', () => {
    expect(reductionPercent(0, 10)).toBe(0);
    expect(reductionPercent(100, 0)).toBe(0);
    expect(reductionPercent(100, 150)).toBe(0);
    expect(reductionPercent(Number.NaN, 10)).toBe(0);
  });
});

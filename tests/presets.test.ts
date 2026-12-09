import { describe, expect, it } from 'vitest';
import {
  MAX_TARGET_MB,
  MIB,
  MIN_TARGET_MB,
  clampTargetMb,
  computeOutputSize,
  getQuality,
  getResolutionCap,
  targetBytesFromMb,
} from '../src/lib/presets';

describe('target size presets', () => {
  it('clamps to the supported range', () => {
    expect(clampTargetMb(0)).toBe(MIN_TARGET_MB);
    expect(clampTargetMb(-50)).toBe(MIN_TARGET_MB);
    expect(clampTargetMb(501)).toBe(MAX_TARGET_MB);
    expect(clampTargetMb(Number.NaN)).toBe(16);
  });

  it('rounds to one decimal place', () => {
    expect(clampTargetMb(16.44)).toBe(16.4);
    expect(clampTargetMb(16.45)).toBe(16.5);
  });

  it('converts MB to bytes after clamping', () => {
    expect(targetBytesFromMb(16)).toBe(16 * MIB);
    expect(targetBytesFromMb(0)).toBe(MIN_TARGET_MB * MIB);
    expect(targetBytesFromMb(9999)).toBe(MAX_TARGET_MB * MIB);
  });
});

describe('quality presets', () => {
  it('exposes a preset for each quality id', () => {
    expect(getQuality('balanced').crf).toBe(23);
    expect(getQuality('smaller').crf).toBe(27);
    expect(getQuality('smallest').crf).toBe(31);
  });

  it('lowers the audio bitrate as quality drops', () => {
    expect(getQuality('balanced').audioKbps).toBeGreaterThan(
      getQuality('smallest').audioKbps,
    );
  });
});

describe('resolution caps', () => {
  it('maps ids to short-edge caps', () => {
    expect(getResolutionCap('original')).toBeNull();
    expect(getResolutionCap('1080p')).toBe(1080);
    expect(getResolutionCap('720p')).toBe(720);
    expect(getResolutionCap('480p')).toBe(480);
  });

  it('scales landscape video down to the cap', () => {
    expect(computeOutputSize(1920, 1080, 720)).toEqual({
      width: 1280,
      height: 720,
      scaled: true,
    });
    expect(computeOutputSize(3840, 2160, 1080)).toEqual({
      width: 1920,
      height: 1080,
      scaled: true,
    });
  });

  it('treats portrait video by its shorter edge', () => {
    expect(computeOutputSize(1080, 1920, 1080)).toEqual({
      width: 1080,
      height: 1920,
      scaled: false,
    });
    expect(computeOutputSize(720, 1280, 720)).toEqual({
      width: 720,
      height: 1280,
      scaled: false,
    });
  });

  it('leaves smaller video alone but forces even dimensions', () => {
    expect(computeOutputSize(1919, 1079, 1080)).toEqual({
      width: 1920,
      height: 1080,
      scaled: false,
    });
    expect(computeOutputSize(640, 360, null)).toEqual({
      width: 640,
      height: 360,
      scaled: false,
    });
  });

  it('handles nonsense dimensions with a safe default', () => {
    expect(computeOutputSize(0, 0, null)).toEqual({
      width: 1280,
      height: 720,
      scaled: false,
    });
  });
});

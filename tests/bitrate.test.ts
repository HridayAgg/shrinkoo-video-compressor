import { describe, expect, it } from 'vitest';
import { estimateBitratePlan, type BitrateInput } from '../src/lib/bitrate';
import { MIB } from '../src/lib/presets';

const base: BitrateInput = {
  targetBytes: 16 * MIB,
  durationSeconds: 10,
  sourceBytes: 50 * MIB,
  sourceWidth: 1280,
  sourceHeight: 720,
  resolutionCap: null,
  quality: 'balanced',
  hasAudio: true,
};

describe('estimateBitratePlan', () => {
  it('splits a healthy target between video and audio', () => {
    const plan = estimateBitratePlan(base);
    expect(plan.reachable).toBe(true);
    expect(plan.audioKbps).toBe(128);
    expect(plan.videoKbps).toBeGreaterThan(1000);
    expect(plan.maxrateKbps).toBe(plan.videoKbps);
    expect(plan.bufsizeKbps).toBeGreaterThanOrEqual(plan.maxrateKbps);
    expect(plan.scaled).toBe(false);
  });

  it('keeps audio at zero when the source has no audio', () => {
    const plan = estimateBitratePlan({ ...base, hasAudio: false });
    expect(plan.audioKbps).toBe(0);
  });

  it('caps audio on a tight budget', () => {
    const plan = estimateBitratePlan({
      ...base,
      targetBytes: 2 * MIB,
      durationSeconds: 60,
    });
    expect(plan.audioKbps).toBeLessThanOrEqual(128);
    expect(plan.audioKbps).toBeGreaterThanOrEqual(32);
  });

  it('flags an impossible target but still returns a usable minimum', () => {
    const plan = estimateBitratePlan({
      ...base,
      targetBytes: 1 * MIB,
      durationSeconds: 3600,
    });
    expect(plan.reachable).toBe(false);
    expect(plan.videoKbps).toBeGreaterThanOrEqual(60);
    expect(plan.reason).toMatch(/smallest reasonable file/i);
  });

  it('handles very short clips without absurd bitrates', () => {
    const plan = estimateBitratePlan({ ...base, durationSeconds: 0.2 });
    expect(plan.reachable).toBe(true);
    expect(plan.videoKbps).toBeLessThanOrEqual(25_000);
    expect(plan.videoKbps).toBeGreaterThan(1000);
  });

  it('handles very long clips', () => {
    const plan = estimateBitratePlan({
      ...base,
      durationSeconds: 3 * 3600,
      targetBytes: 500 * MIB,
      quality: 'smallest',
    });
    expect(Number.isFinite(plan.videoKbps)).toBe(true);
    expect(plan.videoKbps).toBeGreaterThanOrEqual(60);
    expect(plan.audioKbps).toBeGreaterThan(0);
  });

  it('guards zero or missing duration', () => {
    const plan = estimateBitratePlan({ ...base, durationSeconds: 0 });
    expect(Number.isFinite(plan.videoKbps)).toBe(true);
    expect(plan.videoKbps).toBeGreaterThan(0);
  });

  it('never plans more than the source bitrate', () => {
    const plan = estimateBitratePlan({
      ...base,
      targetBytes: 500 * MIB,
      sourceBytes: 2 * MIB,
      durationSeconds: 10,
    });
    const sourceKbps = (2 * MIB * 8) / 10 / 1000;
    expect(plan.videoKbps + plan.audioKbps).toBeLessThanOrEqual(sourceKbps);
  });

  it('respects the resolution cap in the plan', () => {
    const plan = estimateBitratePlan({
      ...base,
      sourceWidth: 3840,
      sourceHeight: 2160,
      resolutionCap: 720,
    });
    expect(plan.outputWidth).toBe(1280);
    expect(plan.outputHeight).toBe(720);
    expect(plan.scaled).toBe(true);
  });

  it('needs a higher minimum bitrate for 1080p than for 480p', () => {
    const tight = { ...base, targetBytes: 1 * MIB, durationSeconds: 600 };
    const hd = estimateBitratePlan({ ...tight, resolutionCap: null });
    const sd = estimateBitratePlan({ ...tight, resolutionCap: 480 });
    expect(hd.videoKbps).toBeGreaterThan(sd.videoKbps);
  });
});

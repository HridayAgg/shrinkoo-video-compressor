import { describe, expect, it } from 'vitest';
import {
  buildEncodeArgs,
  buildFfprobeArgs,
  buildProbeArgs,
  buildScaleFilter,
} from '../src/lib/ffmpeg-args';
import { estimateBitratePlan } from '../src/lib/bitrate';
import { MIB } from '../src/lib/presets';

const plan = estimateBitratePlan({
  targetBytes: 16 * MIB,
  durationSeconds: 30,
  sourceBytes: 100 * MIB,
  sourceWidth: 1920,
  sourceHeight: 1080,
  resolutionCap: 720,
  quality: 'balanced',
  hasAudio: true,
});

describe('buildScaleFilter', () => {
  it('normalises even dimensions when not scaling', () => {
    const even = { scaled: false, outputWidth: 640, outputHeight: 360 };
    expect(buildScaleFilter(even, 640, 360)).toBe('scale=trunc(iw/2)*2:trunc(ih/2)*2');
  });

  it('pins height for landscape and width for portrait', () => {
    expect(buildScaleFilter(plan, 1920, 1080)).toBe('scale=-2:720');
    expect(buildScaleFilter(plan, 1080, 1920)).toBe('scale=1280:-2');
  });
});

describe('buildEncodeArgs', () => {
  const base = {
    inputName: 'input.mp4',
    outputName: 'output.mp4',
    format: 'mp4' as const,
    plan,
    hasAudio: true,
    quality: 'balanced' as const,
    sourceWidth: 1920,
    sourceHeight: 1080,
  };

  it('builds an H.264/AAC MP4 command', () => {
    const args = buildEncodeArgs(base);
    expect(args).toContain('libx264');
    expect(args).toContain('aac');
    expect(args).toContain('-movflags');
    expect(args).toContain('+faststart');
    expect(args).toContain(`${plan.maxrateKbps}k`);
    expect(args).toContain('0:a?');
    expect(args.slice(-1)).toEqual(['output.mp4']);
    expect(args.join(' ')).not.toContain('-an');
  });

  it('drops audio cleanly for silent video', () => {
    const args = buildEncodeArgs({ ...base, hasAudio: false });
    expect(args).toContain('-an');
    expect(args).not.toContain('-c:a');
    expect(args).not.toContain('0:a?');
  });

  it('builds a VP9/Opus WebM command', () => {
    const args = buildEncodeArgs({
      ...base,
      format: 'webm',
      outputName: 'output.webm',
    });
    expect(args).toContain('libvpx-vp9');
    expect(args).toContain('libopus');
    expect(args).toContain('output.webm');
  });

  it('keeps the resolution filter in the command', () => {
    expect(buildEncodeArgs(base)).toContain('scale=-2:720');
  });
});

describe('probe args', () => {
  it('builds the metadata probe command', () => {
    expect(buildProbeArgs('input.mov')).toEqual(['-hide_banner', '-i', 'input.mov']);
  });

  it('writes ffprobe JSON to a file', () => {
    const args = buildFfprobeArgs('input.mp4', 'probe.json');
    expect(args).toContain('-of');
    expect(args).toContain('json');
    expect(args.slice(-2)).toEqual(['-o', 'probe.json']);
  });
});

import { describe, expect, it } from 'vitest';
import {
  emptyProbe,
  mergeProbe,
  parseFfmpegProbeLog,
  parseFfprobeJson,
  parseFrameRate,
} from '../src/lib/probe';

const LOG = `Input #0, mov,mp4,m4a,3gp,3g2,mj2, from 'input.mp4':
  Metadata:
    major_brand     : isom
  Duration: 00:00:12.34, start: 0.000000, bitrate: 1234 kb/s
  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(progressive), 1280x720, 1000 kb/s, 30 fps, 30 tbr, 15360 tbn (default)
  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706D), 44100 Hz, stereo, fltp, 128 kb/s (default)
At least one output file must be specified`;

describe('parseFrameRate', () => {
  it('parses fractions and plain numbers', () => {
    expect(parseFrameRate('30000/1001')).toBe(29.97);
    expect(parseFrameRate('25')).toBe(25);
    expect(parseFrameRate(24)).toBe(24);
  });

  it('rejects unusable values', () => {
    expect(parseFrameRate('0/0')).toBeNull();
    expect(parseFrameRate('0')).toBeNull();
    expect(parseFrameRate(undefined)).toBeNull();
    expect(parseFrameRate('abc')).toBeNull();
  });
});

describe('parseFfmpegProbeLog', () => {
  it('extracts duration, video and audio metadata', () => {
    const probe = parseFfmpegProbeLog(LOG);
    expect(probe.durationSeconds).toBeCloseTo(12.34);
    expect(probe.videoCodec).toBe('h264');
    expect(probe.width).toBe(1280);
    expect(probe.height).toBe(720);
    expect(probe.fps).toBe(30);
    expect(probe.audioCodec).toBe('aac');
    expect(probe.audioChannels).toBe(2);
    expect(probe.hasAudio).toBe(true);
  });

  it('marks silent video as having no audio', () => {
    const silent = LOG.split('\n')
      .filter((line) => !line.includes('Audio:'))
      .join('\n');
    const probe = parseFfmpegProbeLog(silent);
    expect(probe.hasAudio).toBe(false);
    expect(probe.audioCodec).toBeNull();
  });

  it('returns an empty probe for junk', () => {
    expect(parseFfmpegProbeLog('')).toEqual(emptyProbe());
    expect(parseFfmpegProbeLog('nothing useful here')).toEqual(emptyProbe());
  });
});

describe('parseFfprobeJson', () => {
  const json = JSON.stringify({
    streams: [
      {
        codec_type: 'video',
        codec_name: 'vp9',
        width: 1920,
        height: 1080,
        r_frame_rate: '30000/1001',
      },
      { codec_type: 'audio', codec_name: 'opus', channels: 2 },
    ],
    format: { duration: '42.5' },
  });

  it('extracts streams and duration', () => {
    const probe = parseFfprobeJson(json);
    expect(probe.durationSeconds).toBe(42.5);
    expect(probe.videoCodec).toBe('vp9');
    expect(probe.width).toBe(1920);
    expect(probe.height).toBe(1080);
    expect(probe.fps).toBe(29.97);
    expect(probe.audioCodec).toBe('opus');
    expect(probe.audioChannels).toBe(2);
    expect(probe.hasAudio).toBe(true);
  });

  it('survives invalid JSON', () => {
    expect(parseFfprobeJson('{not json')).toEqual(emptyProbe());
  });
});

describe('mergeProbe', () => {
  it('fills gaps from the fallback without overwriting good data', () => {
    const merged = mergeProbe(
      { ...emptyProbe(), videoCodec: 'h264', width: 640 },
      { durationSeconds: 9, width: 1920, hasAudio: true },
    );
    expect(merged.videoCodec).toBe('h264');
    expect(merged.width).toBe(640);
    expect(merged.durationSeconds).toBe(9);
    expect(merged.hasAudio).toBe(true);
  });
});

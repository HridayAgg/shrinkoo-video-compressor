import { describe, expect, it } from 'vitest';
import {
  displayBaseName,
  extensionOf,
  inputFileNameFor,
  isSupportedVideoFile,
  outputFileNameFor,
} from '../src/lib/file';

describe('extensionOf', () => {
  it('lowercases the extension', () => {
    expect(extensionOf('Holiday.MP4')).toBe('mp4');
    expect(extensionOf('clip.final.mov')).toBe('mov');
  });

  it('returns empty for names without one', () => {
    expect(extensionOf('video')).toBe('');
    expect(extensionOf('')).toBe('');
  });
});

describe('isSupportedVideoFile', () => {
  it('accepts known extensions regardless of MIME', () => {
    for (const name of ['a.mp4', 'b.webm', 'c.mov', 'd.mkv', 'e.avi', 'f.m4v']) {
      expect(isSupportedVideoFile({ name })).toBe(true);
    }
  });

  it('accepts video MIME types with unusual extensions', () => {
    expect(isSupportedVideoFile({ name: 'capture.bin', type: 'video/x-msvideo' })).toBe(true);
  });

  it('rejects non-video files', () => {
    expect(isSupportedVideoFile({ name: 'photo.png', type: 'image/png' })).toBe(false);
    expect(isSupportedVideoFile({ name: 'notes.txt', type: 'text/plain' })).toBe(false);
    expect(isSupportedVideoFile({ name: '' })).toBe(false);
  });
});

describe('ffmpeg file names', () => {
  it('keeps the input extension and falls back to bin', () => {
    expect(inputFileNameFor('Holiday.MP4')).toBe('input.mp4');
    expect(inputFileNameFor('capture')).toBe('input.bin');
  });

  it('names the output by format', () => {
    expect(outputFileNameFor('mp4')).toBe('output.mp4');
    expect(outputFileNameFor('webm')).toBe('output.webm');
  });
});

describe('displayBaseName', () => {
  it('drops only the last extension', () => {
    expect(displayBaseName('holiday.final.mp4')).toBe('holiday.final');
    expect(displayBaseName('clip')).toBe('clip');
  });
});

import type { BitratePlan } from './bitrate';
import { getQuality, type QualityId } from './presets';

export type OutputFormat = 'mp4' | 'webm';

export interface EncodeArgsInput {
  inputName: string;
  outputName: string;
  format: OutputFormat;
  plan: BitratePlan;
  hasAudio: boolean;
  quality: QualityId;
  sourceWidth: number;
  sourceHeight: number;
}

/**
 * Always normalise to even dimensions (H.264 4:2:0 needs them). When scaling,
 * pin the capped edge and let FFmpeg derive the other one so aspect ratio is
 * preserved exactly.
 */
export function buildScaleFilter(
  plan: Pick<BitratePlan, 'scaled' | 'outputWidth' | 'outputHeight'>,
  sourceWidth: number,
  sourceHeight: number,
): string {
  if (!plan.scaled) return 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
  return sourceWidth >= sourceHeight
    ? `scale=-2:${plan.outputHeight}`
    : `scale=${plan.outputWidth}:-2`;
}

export function buildProbeArgs(inputName: string): string[] {
  return ['-hide_banner', '-i', inputName];
}

export function buildFfprobeArgs(inputName: string, outputName: string): string[] {
  return [
    '-v',
    'error',
    '-show_entries',
    'stream=codec_type,codec_name,width,height,r_frame_rate,channels:format=duration',
    '-of',
    'json',
    inputName,
    '-o',
    outputName,
  ];
}

export function buildEncodeArgs(input: EncodeArgsInput): string[] {
  const quality = getQuality(input.quality);
  const { plan } = input;
  const args = [
    '-hide_banner',
    '-y',
    '-i',
    input.inputName,
    '-map',
    '0:v:0',
  ];

  // Optional audio map: safe even if audio detection was inconclusive.
  if (input.hasAudio) args.push('-map', '0:a?');

  args.push(
    '-vf',
    buildScaleFilter(plan, input.sourceWidth, input.sourceHeight),
  );

  if (input.format === 'mp4') {
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      quality.x264Preset,
      '-crf',
      String(plan.crf),
      '-maxrate',
      `${plan.maxrateKbps}k`,
      '-bufsize',
      `${plan.bufsizeKbps}k`,
      '-pix_fmt',
      'yuv420p',
      '-profile:v',
      'high',
      '-movflags',
      '+faststart',
    );
    if (input.hasAudio) {
      args.push('-c:a', 'aac', '-b:a', `${plan.audioKbps}k`, '-ac', '2');
    } else {
      args.push('-an');
    }
  } else {
    args.push(
      '-c:v',
      'libvpx-vp9',
      '-crf',
      String(plan.crf + 3),
      '-b:v',
      `${plan.videoKbps}k`,
      '-maxrate',
      `${plan.maxrateKbps}k`,
      '-bufsize',
      `${plan.bufsizeKbps}k`,
      '-deadline',
      'good',
      '-cpu-used',
      String(quality.vp9CpuUsed),
      '-pix_fmt',
      'yuv420p',
    );
    if (input.hasAudio) {
      args.push('-c:a', 'libopus', '-b:a', `${plan.audioKbps}k`, '-ac', '2');
    } else {
      args.push('-an');
    }
  }

  args.push(input.outputName);
  return args;
}

import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import ffmpegPath from 'ffmpeg-static';

const output = 'public/sample.mp4';
mkdirSync('public', { recursive: true });

/**
 * A deliberately busy little clip: the moving test pattern plus film grain
 * gives the compressor something to actually shrink. ~6 s, 640x360.
 */
execFileSync(
  ffmpegPath,
  [
    '-hide_banner',
    '-y',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=480x270:rate=24:duration=4',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:duration=4',
    '-vf',
    'noise=alls=14:allf=t+u',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '20',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '80k',
    '-shortest',
    '-movflags',
    '+faststart',
    output,
  ],
  { stdio: 'inherit' },
);

console.log(`wrote ${output}`);

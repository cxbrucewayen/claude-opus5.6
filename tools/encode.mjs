// PNG sequence + score → H.264 master.   node tools/encode.mjs frames score.wav out/seconds-in.mp4
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
const [frames, wav, out] = process.argv.slice(2);
mkdirSync(path.dirname(out), { recursive: true });
const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '60', '-i', path.join(frames, 'f%04d.png'), '-i', wav,
  '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', process.env.CRF || '17', '-maxrate', process.env.MAXRATE || '62M', '-bufsize', '62M', '-x264-params', 'deblock=-1,-1:aq-mode=3:bframes=3:keyint=60:ref=4',
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
  '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', '-t', '15', out], { stdio: 'inherit' });
process.exit(r.status ?? 1);

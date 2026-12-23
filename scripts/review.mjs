import { createCanvas, loadImage } from '@napi-rs/canvas';
import { execFileSync } from 'node:child_process';
import { writeFile, readFile, mkdir } from 'node:fs/promises';

await mkdir('.cache', { recursive: true });
const report = [];
const sheet = createCanvas(1440, 1475),
  context = sheet.getContext('2d');
context.fillStyle = '#050e20';
context.fillRect(0, 0, 1440, 1475);
for (const [row, screen] of ['crystal', 'frost', 'frost-window', 'winter', 'crystal3d'].entries()) {
  const metadata = JSON.parse(
    execFileSync(
      process.env.FFPROBE_PATH ?? 'ffprobe',
      [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=width,height,avg_frame_rate,nb_frames,codec_name:format=duration,size',
        '-of',
        'json',
        `docs/videos/${screen}.mp4`,
      ],
      { encoding: 'utf8' },
    ),
  );
  const video = metadata.streams[0];
  if (
    video.width !== 1920 ||
    video.height !== 1080 ||
    video.avg_frame_rate !== '30/1' ||
    Number(video.nb_frames) !== 300 ||
    Math.abs(Number(metadata.format.duration) - 10) > 0.01
  ) {
    throw new Error(`Invalid video: ${screen} ${JSON.stringify(metadata)}`);
  }
  report.push({ screen, ...video, ...metadata.format });
  // Review the encoded movie so fine frost branches are checked after compression too.
  execFileSync(process.env.FFMPEG_PATH ?? 'ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-i',
    `docs/videos/${screen}.mp4`,
    '-vf',
    'select=eq(n\\,0)+eq(n\\,149)+eq(n\\,299)',
    '-fps_mode',
    'vfr',
    '-frames:v',
    '3',
    '-start_number',
    '0',
    `.cache/review-${screen}-%03d.png`,
  ]);
  for (const [column, frame] of [0, 149, 299].entries()) {
    const framePath = `docs/images/validation/film-${screen}-${String(frame).padStart(3, '0')}.png`;
    await writeFile(
      framePath,
      await readFile(`.cache/review-${screen}-${String(column).padStart(3, '0')}.png`),
    );
    const image = await loadImage(
      `docs/images/validation/film-${screen}-${String(frame).padStart(3, '0')}.png`,
    );
    context.drawImage(image, column * 480, row * 295 + 25, 480, 270);
    context.fillStyle = '#b9d8ec';
    context.font = '16px sans-serif';
    context.fillText(`${screen} / frame ${frame}`, column * 480 + 12, row * 295 + 19);
  }
}
await writeFile('docs/images/validation/video-contact-sheet.png', sheet.toBuffer('image/png'));
await writeFile('docs/validation/video-validation.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));

const growth = createCanvas(1440, 295),
  growthContext = growth.getContext('2d');
growthContext.fillStyle = '#050e20';
growthContext.fillRect(0, 0, 1440, 295);
for (const [column, step] of [6000, 12000, 18000].entries()) {
  const image = await loadImage(`docs/images/validation/frost-window-${step}.png`);
  growthContext.drawImage(image, column * 480, 25, 480, 270);
  growthContext.fillStyle = '#b9d8ec';
  growthContext.font = '16px sans-serif';
  growthContext.fillText(`Window frost / ${step} steps`, column * 480 + 12, 19);
}
await writeFile('docs/images/validation/frost-window-growth.png', growth.toBuffer('image/png'));

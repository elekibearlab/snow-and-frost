import { createCanvas, loadImage } from '@napi-rs/canvas';
import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';

const report = [];
const sheet = createCanvas(1440, 885),
  context = sheet.getContext('2d');
context.fillStyle = '#050e20';
context.fillRect(0, 0, 1440, 885);
for (const [row, screen] of ['crystal', 'frost', 'winter'].entries()) {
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
  for (const [column, frame] of [0, 149, 299].entries()) {
    const image = await loadImage(
      `docs/images/film-${screen}-${String(frame).padStart(3, '0')}.png`,
    );
    context.drawImage(image, column * 480, row * 295 + 25, 480, 270);
    context.fillStyle = '#b9d8ec';
    context.font = '16px sans-serif';
    context.fillText(`${screen} / frame ${frame}`, column * 480 + 12, row * 295 + 19);
  }
}
await writeFile('docs/images/video-contact-sheet.png', sheet.toBuffer('image/png'));
await writeFile('docs/video-validation.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));

import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const [baseline, ...screens] = process.argv.slice(2);
if (!baseline) {
  throw new Error('Pass the Git revision with the baseline screenshots');
}

for (const [id, before, after] of [
  ['crystal2d', 'crystal-contact-sheet.png', 'validation/crystal-contact-sheet.png'],
  ['crystal3d', 'crystal3d-contact-sheet.png', 'validation/crystal3d-contact-sheet.png'],
  ['frost', 'frost-window.png', 'frost-window.png'],
  ['winter', 'winter.png', 'winter.png'],
]) {
  if (screens.length && !screens.includes(id)) {
    continue;
  }
  const images = [
    await loadImage(
      execFileSync('git', ['show', `${baseline}:docs/images/${before}`], {
        maxBuffer: 32 * 1024 ** 2,
      }),
    ),
    await loadImage(`docs/images/${after}`),
  ];
  const columnWidth = 900;
  const imageHeight = Math.max(
    ...images.map(({ width, height }) => Math.ceil((height * columnWidth) / width)),
  );
  const canvas = createCanvas(columnWidth * 2, imageHeight + 36);
  const context = canvas.getContext('2d');
  context.fillStyle = '#091223';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#dceffa';
  context.font = '18px sans-serif';
  for (const [index, image] of images.entries()) {
    const left = index * columnWidth;
    context.fillText(index === 0 ? 'Before' : 'After', left + 18, 25);
    context.drawImage(image, left, 36, columnWidth, (image.height * columnWidth) / image.width);
  }
  await writeFile(`docs/images/validation/before-after-${id}.png`, canvas.toBuffer('image/png'));
}

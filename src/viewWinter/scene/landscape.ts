import { sampleNoise } from '../../core/crystal';
export type CrystalSprite = { id: string; cells: number[][]; radius: number };
export type WinterLayers = { landscape: boolean; snow: boolean; frost: boolean };

/**
 * Draws the night view outside the window: sky, stars, moon, snowy hills, fir trees and a cabin.
 * The view does not move, so it is drawn once with Canvas2D (smooth anti-aliased shapes)
 * and the renderer uploads it to a WebGPU texture. Only snow and frost are drawn every frame on the GPU.
 *
 * @param context Canvas to draw into
 * @param width   Width in pixels
 * @param height  Height in pixels
 */
export function drawLandscape(
  context: OffscreenCanvasRenderingContext2D,
  width: number,
  height: number,
) {
  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#06122d');
  sky.addColorStop(0.7, '#254c72');
  sky.addColorStop(1, '#9cbccf');
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);
  for (let index = 0; index < 140; index++) {
    const x = sampleNoise(index, 4) * width,
      y = sampleNoise(index, 5) * height * 0.62;
    context.fillStyle = `rgba(198,223,255,${0.15 + sampleNoise(index, 6) * 0.6})`;
    context.beginPath();
    context.arc(x, y, 0.5 + sampleNoise(index, 7), 0, Math.PI * 2);
    context.fill();
  }
  const moon = context.createRadialGradient(
    width * 0.61,
    height * 0.32,
    8,
    width * 0.61,
    height * 0.32,
    height * 0.14,
  );
  moon.addColorStop(0, '#f1f4dc');
  moon.addColorStop(0.2, '#d4e8ea');
  moon.addColorStop(0.26, '#94bdce44');
  moon.addColorStop(1, '#9accdd00');
  context.fillStyle = moon;
  context.fillRect(0, 0, width, height);
  for (let layer = 0; layer < 3; layer++) {
    const base = height * (0.65 + layer * 0.12);
    context.beginPath();
    context.moveTo(0, height);
    for (let x = 0; x <= width; x += 8) {
      context.lineTo(
        x,
        base +
          Math.sin((x / width) * 5 + layer) * height * 0.045 +
          Math.cos((x / width) * 9 + layer) * height * 0.025,
      );
    }
    context.lineTo(width, height);
    context.closePath();
    context.fillStyle = ['#7192b3', '#a5bfd0', '#d1e0e6'][layer];
    context.fill();
    for (let index = 0; index < 20 - layer * 4; index++) {
      const x = sampleNoise(index + layer * 30, 21) * width;
      const bottom =
        base +
        Math.sin((x / width) * 5 + layer) * height * 0.045 +
        Math.cos((x / width) * 9 + layer) * height * 0.025;
      const treeHeight =
        height * (0.05 + sampleNoise(index, layer + 31) * 0.12) * (1 + layer * 0.2);
      context.fillStyle = ['#274663', '#17364e', '#102b40'][layer];
      context.fillRect(x - 2, bottom - treeHeight, 4, treeHeight);
      for (let tier = 0; tier < 5; tier++) {
        const y = bottom - treeHeight + tier * treeHeight * 0.17;
        const halfWidth = treeHeight * (0.12 + tier * 0.055);
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x - halfWidth, y + treeHeight * 0.36);
        context.lineTo(x + halfWidth, y + treeHeight * 0.36);
        context.closePath();
        context.fill();
        context.fillStyle = '#c5dae244';
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x - halfWidth * 0.16, y + treeHeight * 0.055);
        context.lineTo(x + halfWidth * 0.12, y + treeHeight * 0.045);
        context.closePath();
        context.fill();
        context.fillStyle = ['#274663', '#17364e', '#102b40'][layer];
      }
    }
  }
  // Distant cabin lights provide a small warm counterpoint to the cold foreground.
  const cabinX = width * 0.61,
    cabinY = height * 0.73;
  context.fillStyle = '#172c42';
  context.fillRect(cabinX, cabinY, width * 0.047, height * 0.037);
  context.beginPath();
  context.moveTo(cabinX - width * 0.006, cabinY);
  context.lineTo(cabinX + width * 0.023, cabinY - height * 0.026);
  context.lineTo(cabinX + width * 0.053, cabinY);
  context.closePath();
  context.fill();
  context.fillStyle = '#f8ca83';
  context.shadowColor = '#ffd289';
  context.shadowBlur = 14;
  context.fillRect(cabinX + width * 0.009, cabinY + height * 0.008, width * 0.009, height * 0.011);
  context.fillRect(cabinX + width * 0.029, cabinY + height * 0.008, width * 0.009, height * 0.011);
  context.shadowBlur = 0;
}

import { sampleNoise } from '../core/Crystal';
export type CrystalSprite = { id: string; cells: number[][]; radius: number };
export type WinterLayers = { landscape: boolean; snow: boolean; frost: boolean };

export function createSprites(data: CrystalSprite[]) {
  return data.map((crystal) => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext('2d')!;
    const scale = 220 / crystal.radius;
    for (const [column, row, mass] of crystal.cells) {
      const brightness = Math.min(1, 0.25 + Math.log1p(mass) * 0.2);
      context.fillStyle = `rgb(${Math.round(92 + 155 * brightness)} ${Math.round(155 + 98 * brightness)} 255)`;
      context.beginPath();
      for (let corner = 0; corner < 6; corner++) {
        const angle = Math.PI / 6 + (corner * Math.PI) / 3;
        const x = 256 + (column + row / 2) * scale + (scale / Math.sqrt(3)) * Math.cos(angle);
        const y =
          256 + ((row * Math.sqrt(3)) / 2) * scale + (scale / Math.sqrt(3)) * Math.sin(angle);
        if (corner === 0) {
          context.moveTo(x, y);
        } else {
          context.lineTo(x, y);
        }
      }
      context.closePath();
      context.fill();
    }
    return canvas;
  });
}

export function drawWinter(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  sprites: HTMLCanvasElement[],
  frost: HTMLCanvasElement,
  layers: WinterLayers,
) {
  context.fillStyle = '#040b17';
  context.fillRect(0, 0, width, height);
  if (layers.landscape) {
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
    context.fillRect(
      cabinX + width * 0.009,
      cabinY + height * 0.008,
      width * 0.009,
      height * 0.011,
    );
    context.fillRect(
      cabinX + width * 0.029,
      cabinY + height * 0.008,
      width * 0.009,
      height * 0.011,
    );
    context.shadowBlur = 0;
  }
  if (layers.snow && sprites.length) {
    for (let index = 0; index < 130; index++) {
      const depth = sampleNoise(index, 48),
        size =
          index < 6
            ? height * (0.11 + 0.045 * sampleNoise(index, 57))
            : 6 + depth ** 3 * height * 0.075;
      const x =
        ((sampleNoise(index, 42) * width +
          Math.sin(time * 0.12 + index) * 30 +
          time * (5 + depth * 8)) %
          (width + 100)) -
        50;
      const y =
        ((sampleNoise(index, 43) * height + time * (10 + depth * 35)) % (height + 130)) - 65;
      context.save();
      context.translate(x, y);
      context.rotate(time * (0.025 + depth * 0.08) + index);
      context.globalAlpha = index < 6 ? 0.9 : 0.25 + depth * 0.65;
      // Large sprites retain their outline even when their depth would blur a distant flake.
      context.filter = size < height * 0.035 && index >= 6 && depth < 0.3 ? 'blur(0.6px)' : 'none';
      context.drawImage(sprites[index % sprites.length], -size / 2, -size / 2, size, size);
      context.restore();
    }
  }
  if (layers.frost) {
    context.save();
    context.globalAlpha = 0.92;
    context.drawImage(frost, 0, 0, width, height);
    context.restore();
    const edge = context.createLinearGradient(0, 0, width, 0);
    edge.addColorStop(0, '#112439');
    edge.addColorStop(0.015, '#405b6c');
    edge.addColorStop(0.025, '#102235');
    edge.addColorStop(0.975, '#102235');
    edge.addColorStop(0.985, '#405b6c');
    edge.addColorStop(1, '#112439');
    context.strokeStyle = edge;
    context.lineWidth = width * 0.035;
    context.strokeRect(0, 0, width, height);
    context.fillStyle = '#112333';
    context.fillRect(width * 0.496, 0, width * 0.008, height);
    context.fillRect(0, height * 0.48, width, height * 0.011);
    context.fillStyle = '#9c845b55';
    context.fillRect(width * 0.496, height * 0.48, width * 0.003, height * 0.52);
    const warmth = context.createLinearGradient(0, height * 0.88, 0, height);
    warmth.addColorStop(0, '#edb76a00');
    warmth.addColorStop(1, '#edb76a28');
    context.fillStyle = warmth;
    context.fillRect(0, height * 0.88, width, height * 0.12);
    context.fillStyle = '#bd895b66';
    context.fillRect(0, height * 0.984, width, height * 0.006);
    const vignette = context.createRadialGradient(
      width / 2,
      height / 2,
      height * 0.2,
      width / 2,
      height / 2,
      width * 0.68,
    );
    vignette.addColorStop(0, '#00000000');
    vignette.addColorStop(1, '#020711a0');
    context.fillStyle = vignette;
    context.fillRect(0, 0, width, height);
  }
}

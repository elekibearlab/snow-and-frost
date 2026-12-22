import type { Crystal } from '../core/Crystal';

export function drawCrystal(
  context: CanvasRenderingContext2D,
  crystal: Crystal,
  width: number,
  height: number,
  vaporView = false,
  enlarged = false,
  transparent = false,
) {
  if (!transparent) {
    context.fillStyle = '#050e20';
    context.fillRect(0, 0, width, height);
  }
  const center = Math.floor(crystal.size / 2);
  const zoomRadius = Math.min(24, Math.max(8, Math.round(crystal.radius * 0.25)));
  const cropColumn = enlarged ? Math.max(0, crystal.radius - zoomRadius) : 0;
  const scale = enlarged
    ? Math.min(width, height) / (2 * zoomRadius + 3)
    : Math.min(width, height) / (crystal.size * 0.92);
  // A continuous inverse lattice sample avoids antialiased hexagon seams in the scalar field.
  let vaporMinimum = crystal.parameters.rho;
  for (let index = 0; index < crystal.vapor.length; index++) {
    if (!crystal.attached[index] && crystal.vapor[index] > 0.001) {
      vaporMinimum = Math.min(vaporMinimum, crystal.vapor[index]);
    }
  }
  const vaporAmount = (value: number) =>
    Math.pow(
      Math.max(
        0,
        Math.min(
          1,
          (value - vaporMinimum) / Math.max(0.000001, crystal.parameters.rho - vaporMinimum),
        ),
      ),
      0.65,
    );
  if (vaporView && !enlarged) {
    const image = context.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const row = center + (y - height / 2) / ((scale * Math.sqrt(3)) / 2);
        const column = center + (x - width / 2) / scale - (row - center) / 2;
        const columnBase = Math.floor(column),
          rowBase = Math.floor(row);
        const sample = (q: number, r: number) =>
          crystal.vapor[
            Math.max(0, Math.min(crystal.size - 1, r)) * crystal.size +
              Math.max(0, Math.min(crystal.size - 1, q))
          ];
        const fractionX = column - columnBase,
          fractionY = row - rowBase;
        const amount = vaporAmount(
          (sample(columnBase, rowBase) * (1 - fractionX) +
            sample(columnBase + 1, rowBase) * fractionX) *
            (1 - fractionY) +
            (sample(columnBase, rowBase + 1) * (1 - fractionX) +
              sample(columnBase + 1, rowBase + 1) * fractionX) *
              fractionY,
        );
        const offset = (y * width + x) * 4;
        image.data[offset] = 6 + 27 * amount;
        image.data[offset + 1] = 15 + 135 * amount;
        image.data[offset + 2] = 35 + 173 * amount;
        image.data[offset + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
  }
  const radius = (scale / Math.sqrt(3)) * 1.03;
  for (let row = 0; row < crystal.size; row++) {
    for (let column = 0; column < crystal.size; column++) {
      const axialColumn = column - center - cropColumn,
        axialRow = row - center;
      if (
        Math.max(Math.abs(axialColumn), Math.abs(axialRow), Math.abs(axialColumn + axialRow)) >=
        center
      ) {
        continue;
      }
      if (
        enlarged &&
        Math.max(Math.abs(axialColumn), Math.abs(axialRow), Math.abs(axialColumn + axialRow)) >
          zoomRadius
      ) {
        continue;
      }
      const index = row * crystal.size + column;
      const frozen = crystal.attached[index] === 1;
      const x = width / 2 + (axialColumn + axialRow / 2) * scale,
        y = height / 2 + ((axialRow * Math.sqrt(3)) / 2) * scale;
      if (x < -radius || x > width + radius || y < -radius || y > height + radius) {
        continue;
      }
      let fill = '';
      if (frozen) {
        const intensity = Math.min(1, 0.25 + Math.log1p(crystal.iceMass[index]) * 0.2);
        fill = `rgb(${Math.round(92 + 155 * intensity)} ${Math.round(155 + 98 * intensity)} 255)`;
      } else if (enlarged) {
        const boundary = [
          -1,
          1,
          -crystal.size,
          crystal.size,
          1 - crystal.size,
          crystal.size - 1,
        ].some((offset) => crystal.attached[index + offset]);
        const amount = vaporAmount(crystal.vapor[index]);
        fill = boundary
          ? '#e0ad59'
          : `rgb(${Math.round(9 + 23 * amount)} ${Math.round(27 + 93 * amount)} ${Math.round(50 + 118 * amount)})`;
      } else {
        continue;
      }
      context.beginPath();
      for (let corner = 0; corner < 6; corner++) {
        const angle = Math.PI / 6 + (corner * Math.PI) / 3;
        const pointX = x + radius * Math.cos(angle),
          pointY = y + radius * Math.sin(angle);
        if (corner === 0) {
          context.moveTo(pointX, pointY);
        } else {
          context.lineTo(pointX, pointY);
        }
      }
      context.closePath();
      context.fillStyle = fill;
      context.fill();
      if (enlarged) {
        context.strokeStyle = '#050e20';
        context.lineWidth = 1;
        context.stroke();
      }
    }
  }
}

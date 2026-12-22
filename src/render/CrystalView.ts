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
  const scale = enlarged
    ? Math.min(width, height) / 19
    : Math.min(width, height) / (crystal.size * 0.92);
  const radius = (scale / Math.sqrt(3)) * 1.03;
  for (let row = 0; row < crystal.size; row++) {
    for (let column = 0; column < crystal.size; column++) {
      const axialColumn = column - center,
        axialRow = row - center;
      if (
        Math.max(Math.abs(axialColumn), Math.abs(axialRow), Math.abs(axialColumn + axialRow)) >=
        center
      ) {
        continue;
      }
      if (enlarged && (Math.abs(axialColumn) > 8 || Math.abs(axialRow) > 8)) {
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
        const intensity = Math.min(1, 0.25 + Math.log1p(crystal.iceMass[index]) * 0.43);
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
        fill = boundary ? '#daac62' : '#102744';
      } else if (vaporView) {
        const amount = Math.min(1, crystal.vapor[index] / crystal.parameters.rho);
        fill = `rgb(${Math.round(8 + 15 * amount)} ${Math.round(22 + 110 * amount)} ${Math.round(48 + 120 * amount)})`;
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

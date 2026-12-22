/** The chequered cloth the cards lie on. */
export function drawCloth(ctx, width, height) {
  ctx.fillStyle = '#2a1c4d';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#33235c';
  for (let y = 0; y < height; y += 8) {
    for (let x = ((y / 8) % 2) * 8; x < width; x += 16) ctx.fillRect(x, y, 8, 8);
  }
}

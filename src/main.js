const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d');
const W = 400;
canvas.width = W;
canvas.height = W;
canvas.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);image-rendering:pixelated';
document.body.appendChild(canvas);

const PI = Math.PI;
let t = 0;

const imageData = ctx.createImageData(W, W);
const data = imageData.data;

// Pre-built background: RGB(9,9,9) fully opaque — reset each frame
const bg = new Uint8Array(W * W * 4);
for (let j = 0; j < bg.length; j += 4) {
  bg[j] = bg[j + 1] = bg[j + 2] = 9;
  bg[j + 3] = 255;
}

// Original: stroke(400 /*white*/, 96 /*alpha*/) — white at 96/255 opacity
const SRC_A   = 96 / 255;
const INV_A   = 1 - SRC_A;
const SRC_RGB = 255 * SRC_A;

function draw() {
  requestAnimationFrame(draw);

  data.set(bg);
  t += PI / 80;

  for (let i = 10000; i--;) {
    const y = i / 235;
    const k = (4 + Math.cos(i / 9 - t * 2)) * Math.cos(i / 35);
    const e = y / 7 - 13;
    const d = Math.sqrt(k * k + e * e) + Math.sin(e / 9 + t / 2) - 4;
    const q = 2 * Math.sin(k * 3) - y / 35 * k * (9 + k * Math.sin(Math.cos(e) * 9 - d * 2 + t));
    const c = d - t;

    const px = (q + 40 * Math.cos(c) + 200) | 0;
    const py = (q * Math.sin(c) + d * 35) | 0;

    if (px >= 0 && px < W && py >= 0 && py < W) {
      const idx = (py * W + px) << 2;
      data[idx]     = (SRC_RGB + INV_A * data[idx])     | 0;
      data[idx + 1] = (SRC_RGB + INV_A * data[idx + 1]) | 0;
      data[idx + 2] = (SRC_RGB + INV_A * data[idx + 2]) | 0;
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

draw();

const sharp = require("sharp");
const fs = require("fs");
const names = ["idle","happy","curious","thinking","uneasy","wave"];
(async () => {
  let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
  for (const n of names) {
    const { data, info } = await sharp(`out/${n}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
  }
  const pad = 14; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const w = x1 - x0, h = y1 - y0, side = Math.max(w, h);
  const left = Math.max(0, Math.round(x0 - (side - w) / 2)), top = Math.max(0, Math.round(y0 - (side - h) / 2));
  const ext = Math.min(side, 900 - left, 900 - top);
  console.log({ left, top, side: ext });
  fs.mkdirSync("../../public/dino", { recursive: true });
  for (const n of names) {
    await sharp(`out/${n}.png`).extract({ left, top, width: ext, height: ext }).resize(520, 520).webp({ quality: 88, alphaQuality: 92 }).toFile(`../../public/dino/${n}.webp`);
  }
})();

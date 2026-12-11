# Dex sprite generator

Dex, the guide, is a 3D character built in code and rendered to the six WebP sprites in `public/dino/`.
No image model and no third-party artwork were used.

- `dino.html` builds the dinosaur in three.js: a smooth body from a metaball field (torso, head, legs, a curved tail),
  clearcoat skin, a cream belly, gold back plates, and a face that changes per pose (eyes, brows, mouth, sweat drop).
- `render.mjs` serves the page, renders each pose to a transparent 900x900 PNG with headless Chrome and writes `out/<pose>.png`.
- `pack.cjs` crops all poses to one shared frame and writes `../../public/dino/<pose>.webp` (520x520, about 23 KB each).

```powershell
cd tools/dino
npm init -y; npm i three playwright-core
node render.mjs      # all six poses (idle, happy, curious, thinking, uneasy, wave)
node pack.cjs
```

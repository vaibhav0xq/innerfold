// Exports phone screens for the 3D scene.

import fs from 'node:fs';
import sharp from 'sharp';
for (const name of ['red', 'finger']) {
  const file = `../web/public/table/${name}.webp`;
  const { width, height } = await sharp(fs.readFileSync(file)).metadata();
  fs.writeFileSync(
    file,
    await sharp(`public/faces/${name}.png`)
      .resize(width, height)
      .removeAlpha()
      .webp({ quality: 88 })
      .toBuffer(),
  );
}

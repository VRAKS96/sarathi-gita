import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const icons = [
  { svg: 'public/icons/icon-192.svg', png: 'public/icons/icon-192.png', size: 192 },
  { svg: 'public/icons/icon-512.svg', png: 'public/icons/icon-512.png', size: 512 },
];

for (const item of icons) {
  const svgContent = readFileSync(resolve(item.svg), 'utf8');
  const resvg = new Resvg(svgContent, {
    fitTo: {
      mode: 'width',
      value: item.size,
    },
  });
  const rendered = resvg.render();
  const pngBuffer = rendered.asPng();
  writeFileSync(resolve(item.png), pngBuffer);
  console.log(`Generated ${item.png} (${rendered.width}x${rendered.height}, ${pngBuffer.length} bytes)`);
}

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const layout = readFileSync('src/app/layout.tsx', 'utf8');
const approvedAsset = readFileSync('public/sheiqpro-logo.png');
const expectedUrl = '/sheiqpro-logo.png?v=official-2';
const expectedAssetSha256 = '41eed76f4cbff26ae982749c56edc53503d36b11653a543d77e23d98f1c441aa';

const iconsBlock = layout.match(/icons:\s*{([\s\S]*?)\n\s*},/)?.[1];
if (!iconsBlock) {
  throw new Error('Root metadata must explicitly define the SHEiQpro browser and Apple icons.');
}
if (/firebase/i.test(iconsBlock)) {
  throw new Error('Firebase branding is not allowed in browser icon metadata.');
}
if (!iconsBlock.includes(expectedUrl) || !iconsBlock.includes(`apple: '${expectedUrl}'`)) {
  throw new Error(`Browser and Apple icons must use the cache-busted approved asset: ${expectedUrl}`);
}
const actualAssetSha256 = createHash('sha256').update(approvedAsset).digest('hex');
if (actualAssetSha256 !== expectedAssetSha256) {
  throw new Error('public/sheiqpro-logo.png differs from the approved SHEiQpro icon.');
}

if (!iconsBlock.includes("url: '/favicon.ico'")) {
  throw new Error('Root metadata must reference the conventional /favicon.ico URL.');
}
const favicon = readFileSync('public/favicon.ico');
if (favicon.readUInt16LE(0) !== 0 || favicon.readUInt16LE(2) !== 1 || favicon.readUInt16LE(4) !== 4) {
  throw new Error('public/favicon.ico must be an ICO with four image sizes.');
}
for (const [index, size] of [16, 32, 48, 128].entries()) {
  const entry = 6 + index * 16;
  const length = favicon.readUInt32LE(entry + 8);
  const offset = favicon.readUInt32LE(entry + 12);
  if (favicon[entry] !== size || favicon[entry + 1] !== size || offset + length > favicon.length ||
      favicon.subarray(offset, offset + 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error(`public/favicon.ico is missing its valid ${size}x${size} PNG image.`);
  }
}

console.log('Approved SHEiQpro favicon metadata and image verified.');

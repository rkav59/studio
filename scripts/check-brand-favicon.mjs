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

console.log('Approved SHEiQpro favicon metadata and image verified.');

const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

function resizeAreaAverage(srcPng, targetWidth, targetHeight) {
  const dstPng = new PNG({ width: targetWidth, height: targetHeight });
  const srcWidth = srcPng.width;
  const srcHeight = srcPng.height;
  const srcData = srcPng.data;
  const dstData = dstPng.data;

  const scaleX = srcWidth / targetWidth;
  const scaleY = srcHeight / targetHeight;

  for (let y = 0; y < targetHeight; y++) {
    const srcYStart = y * scaleY;
    const srcYEnd = (y + 1) * scaleY;

    for (let x = 0; x < targetWidth; x++) {
      const srcXStart = x * scaleX;
      const srcXEnd = (x + 1) * scaleX;

      let sumR = 0, sumG = 0, sumB = 0, sumA = 0;
      let totalWeight = 0;

      const yStartFloor = Math.floor(srcYStart);
      const yEndCeil = Math.min(srcHeight, Math.ceil(srcYEnd));
      const xStartFloor = Math.floor(srcXStart);
      const xEndCeil = Math.min(srcWidth, Math.ceil(srcXEnd));

      for (let sy = yStartFloor; sy < yEndCeil; sy++) {
        const yWeight = Math.min(sy + 1, srcYEnd) - Math.max(sy, srcYStart);
        for (let sx = xStartFloor; sx < xEndCeil; sx++) {
          const xWeight = Math.min(sx + 1, srcXEnd) - Math.max(sx, srcXStart);
          const weight = yWeight * xWeight;

          const idx = (sy * srcWidth + sx) * 4;
          const a = srcData[idx + 3] / 255;
          sumR += srcData[idx] * a * weight;
          sumG += srcData[idx + 1] * a * weight;
          sumB += srcData[idx + 2] * a * weight;
          sumA += srcData[idx + 3] * weight;
          totalWeight += weight;
        }
      }

      const dstIdx = (y * targetWidth + x) * 4;
      if (totalWeight > 0 && sumA > 0) {
        const finalA = sumA / totalWeight;
        const norm = sumA / 255;
        dstData[dstIdx] = Math.round(sumR / norm);
        dstData[dstIdx + 1] = Math.round(sumG / norm);
        dstData[dstIdx + 2] = Math.round(sumB / norm);
        dstData[dstIdx + 3] = Math.round(finalA);
      } else {
        dstData[dstIdx] = 0;
        dstData[dstIdx + 1] = 0;
        dstData[dstIdx + 2] = 0;
        dstData[dstIdx + 3] = 0;
      }
    }
  }

  return dstPng;
}

function createIcoFromPngs(pngBuffers, sizes) {
  const count = pngBuffers.length;
  const headerSize = 6;
  const entrySize = 16;
  let offset = headerSize + count * entrySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // ICO Type
  header.writeUInt16LE(count, 4); // Count of images

  const entries = [];
  for (let i = 0; i < count; i++) {
    const size = sizes[i];
    const buf = pngBuffers[i];
    const entry = Buffer.alloc(entrySize);
    entry.writeUInt8(size >= 256 ? 0 : size, 0); // Width
    entry.writeUInt8(size >= 256 ? 0 : size, 1); // Height
    entry.writeUInt8(0, 2); // Color palette
    entry.writeUInt8(0, 3); // Reserved
    entry.writeUInt16LE(1, 4); // Color planes
    entry.writeUInt16LE(32, 6); // Bits per pixel
    entry.writeUInt32LE(buf.length, 8); // Image size
    entry.writeUInt32LE(offset, 12); // Image offset
    entries.push(entry);
    offset += buf.length;
  }

  return Buffer.concat([header, ...entries, ...pngBuffers]);
}

function generateIco() {
  const inputPngPath = path.join(__dirname, '..', 'src', 'assets', 'timeflow-icon-dark.png');
  const outputIcoPath = path.join(__dirname, '..', 'src', 'assets', 'timeflow.ico');

  console.log('Reading input PNG from:', inputPngPath);
  const srcPng = PNG.sync.read(fs.readFileSync(inputPngPath));

  const targetSizes = [16, 24, 32, 48, 64, 128, 256];
  const pngBuffers = [];

  for (const size of targetSizes) {
    console.log(`Generating ${size}x${size} variant...`);
    const resized = resizeAreaAverage(srcPng, size, size);
    const pngBuf = PNG.sync.write(resized);
    pngBuffers.push(pngBuf);
  }

  console.log('Packaging all variants into Windows ICO format...');
  const icoBuf = createIcoFromPngs(pngBuffers, targetSizes);
  fs.writeFileSync(outputIcoPath, icoBuf);

  console.log(`✓ Successfully generated multi-resolution icon at ${outputIcoPath} (${icoBuf.length} bytes, ${targetSizes.length} resolutions).`);
}

generateIco();

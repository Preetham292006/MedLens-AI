const fs = require('fs');
const zlib = require('zlib');
const buf = fs.readFileSync('public/samples/ECG-Sample-Report.pdf');

// 1. Extract all streams
let idx = 0;
let streams = [];
while ((idx = buf.indexOf(Buffer.from('stream'), idx)) !== -1) {
  let end = buf.indexOf(Buffer.from('endstream'), idx);
  if (end === -1) break;
  let sStart = idx + 6;
  if (buf[sStart] === 0x0d && buf[sStart+1] === 0x0a) sStart += 2;
  else if (buf[sStart] === 0x0a || buf[sStart] === 0x0d) sStart += 1;
  const chunk = buf.subarray(sStart, end);
  try {
    const uncompressed = zlib.inflateSync(chunk);
    streams.push({ index: streams.length, data: uncompressed, raw: chunk });
  } catch (e) {
    streams.push({ index: streams.length, data: chunk, raw: chunk, uncompressed: false });
  }
  idx = end + 9;
}

// 2. Parse CMaps
const charMaps = new Map(); // hex -> unicode char

for (const s of streams) {
  const str = s.data.toString('latin1');
  if (str.includes('beginbfchar')) {
    const bfcharMatches = str.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g);
    for (const match of bfcharMatches) {
      const srcHex = match[1].toUpperCase();
      const dstHex = match[2];
      const charCode = parseInt(dstHex, 16);
      charMaps.set(srcHex, String.fromCharCode(charCode));
      if (srcHex.length === 2) {
        charMaps.set('00' + srcHex, String.fromCharCode(charCode));
      } else if (srcHex.startsWith('00') && srcHex.length === 4) {
        charMaps.set(srcHex.slice(2), String.fromCharCode(charCode));
      }
    }
  }
  if (str.includes('beginbfrange')) {
    const bfrangeMatches = str.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g);
    for (const match of bfrangeMatches) {
      const start = parseInt(match[1], 16);
      const end = parseInt(match[2], 16);
      let dst = parseInt(match[3], 16);
      for (let c = start; c <= end; c++) {
        const hex = c.toString(16).toUpperCase().padStart(match[1].length, '0');
        charMaps.set(hex, String.fromCharCode(dst));
        if (hex.length === 2) charMaps.set('00' + hex, String.fromCharCode(dst));
        else if (hex.startsWith('00') && hex.length === 4) charMaps.set(hex.slice(2), String.fromCharCode(dst));
        dst++;
      }
    }
  }
}

console.log('Total CMap entries parsed:', charMaps.size);

// 3. Extract text from text blocks
let fullExtractedText = [];

for (const s of streams) {
  const str = s.data.toString('latin1');
  if (str.includes('BT') && str.includes('ET')) {
    const tjMatches = str.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g);
    let line = '';
    for (const m of tjMatches) {
      const hex = m[1];
      let decoded = '';
      if (hex.length % 4 === 0) {
        for (let i = 0; i < hex.length; i += 4) {
          const chunk = hex.substr(i, 4).toUpperCase();
          if (charMaps.has(chunk)) {
            decoded += charMaps.get(chunk);
          } else {
            decoded += '?';
          }
        }
      } else if (hex.length % 2 === 0) {
        for (let i = 0; i < hex.length; i += 2) {
          const chunk = hex.substr(i, 2).toUpperCase();
          if (charMaps.has(chunk)) {
            decoded += charMaps.get(chunk);
          } else {
            decoded += '?';
          }
        }
      }
      line += decoded + ' ';
    }
    if (line.trim()) {
      fullExtractedText.push(line.trim());
    }

    const strTj = str.matchAll(/\(([^()]+)\)\s*Tj/g);
    for (const m of strTj) {
      fullExtractedText.push(m[1]);
    }
  }
}

console.log('--- Extracted Text from PDF ---');
console.log(fullExtractedText.join('\n'));

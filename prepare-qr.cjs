'use strict';

const fs = require('node:fs');
const path = require('node:path');

const dist = path.join(__dirname, 'node_modules', 'zxing-wasm', 'dist');
const output = path.join(__dirname, 'qr-assets');
const reader = fs.readFileSync(path.join(dist, 'iife', 'reader', 'index.js'), 'utf8');
const binary = fs.readFileSync(path.join(dist, 'reader', 'zxing_reader.wasm')).toString('base64');

// A bundled binary lets the reader load from index.html without fetching a file URL.
const prepare = `(() => {
  const encoded = ${JSON.stringify(binary)};
  const wasmBinary = typeof Uint8Array.fromBase64 === 'function'
    ? Uint8Array.fromBase64(encoded)
    : Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
  ZXingWASM.prepareZXingModule({ overrides: { wasmBinary } });
})();`;

fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'reader.js'), reader + '\n' + prepare + '\n');

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const modules = path.join(__dirname, 'node_modules');
const models = path.join(modules, '@arcships', 'light-ocr-model-ppocrv6-small', 'bundle');
const ort = path.join(modules, 'onnxruntime-web', 'dist');
const output = path.join(__dirname, 'ocr-assets');
const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');
const encode = (...parts) => fs.readFileSync(path.join(...parts)).toString('base64');

fs.mkdirSync(output, { recursive: true });
function writeAsset(filename, variable, data) {
  fs.writeFileSync(path.join(output, filename), 'globalThis.' + variable + ' = ' + JSON.stringify(data) + ';\n');
}

// Use classic script assets to load modules and weights directly from a file URL.
writeAsset('paddle-runtime.js', 'toolboxPaddleRuntime', {
  worker: read(__dirname, 'ocr-worker.js'),
  paddle: read(modules, 'paddleocr', 'dist', 'index.mjs'),
  ort: read(ort, 'ort.wasm.min.mjs'),
  binding: read(ort, 'ort-wasm-simd-threaded.mjs'),
  wasm: encode(ort, 'ort-wasm-simd-threaded.wasm'),
});
writeAsset('paddle-models.js', 'toolboxPaddleModels', {
  detection: encode(models, 'det', 'inference.onnx'),
  recognition: encode(models, 'rec', 'inference.onnx'),
  dictionary: JSON.parse(read(models, 'rec', 'dictionary.json')).characters,
});

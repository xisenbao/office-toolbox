'use strict';

const fs = require('node:fs');
const path = require('node:path');
const pdf = path.join(__dirname, 'node_modules', 'pdfjs-dist');
const output = path.join(__dirname, 'converter-assets');

const modules = {
  main: fs.readFileSync(path.join(pdf, 'build', 'pdf.min.mjs'), 'utf8'),
  worker: fs.readFileSync(path.join(pdf, 'build', 'pdf.worker.min.mjs'), 'utf8'),
};

const resources = {};
for (const [kind, folder, extension] of [
  ['cMapUrl', 'cmaps', '.bcmap'],
  ['standardFontDataUrl', 'standard_fonts', /\.(ttf|pfb)$/],
  ['wasmUrl', 'wasm', '.wasm'],
]) {
  const directory = path.join(pdf, folder);
  resources[kind] = Object.fromEntries(fs.readdirSync(directory)
    .filter(filename => typeof extension === 'string' ? filename.endsWith(extension) : extension.test(filename))
    .map(filename => [filename, fs.readFileSync(path.join(directory, filename)).toString('base64')]));
}

// Package PDF.js as local data so its ESM modules can load from a file URL.
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'pdf-modules.js'), 'globalThis.toolboxPdfModules = ' + JSON.stringify(modules) + ';\n');
fs.writeFileSync(path.join(output, 'pdf-resources.js'), 'globalThis.toolboxPdfResources = ' + JSON.stringify(resources) + ';\n');

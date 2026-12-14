'use strict';

let engine;

async function importSource(source) {
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  try {
    return await import(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

self.onmessage = async ({ data }) => {
  try {
    if (data.runtime) {
      const [ort, paddle] = await Promise.all([importSource(data.runtime.ort), importSource(data.runtime.paddle)]);
      ort.env.wasm.numThreads = 1;
      const mjs = URL.createObjectURL(new Blob([data.runtime.binding], { type: 'text/javascript' }));
      const wasm = URL.createObjectURL(new Blob([data.wasm], { type: 'application/wasm' }));
      ort.env.wasm.wasmPaths = { mjs, wasm };
      try {
        engine = await paddle.PaddleOcrService.createInstance({
          ort,
          modelPreset: 'PP-OCRv6_small',
          detection: { modelBuffer: data.detection, limitType: 'max', maxSideLength: 1920 },
          recognition: { modelBuffer: data.recognition, charactersDictionary: data.dictionary },
        });
      } finally {
        URL.revokeObjectURL(mjs);
        URL.revokeObjectURL(wasm);
      }
      self.postMessage({ ready: true });
      return;
    }

    const recognized = await engine.recognize(data.image, {
      onProgress(event) {
        if (event.type === 'rec' && event.stage === 'start') self.postMessage({ stage: 'reading' });
      },
    });
    const processed = engine.processRecognition(recognized);
    const lines = processed.lines.map(line => ({
      text: line.map(part => part.text).join(' ').trim(),
      confidence: Math.round(line.reduce((sum, part) => sum + part.confidence, 0) / line.length * 100),
    })).filter(line => line.text);
    self.postMessage({
      result: {
        text: lines.map(line => line.text).join('\n'),
        confidence: Math.round(processed.confidence * 100),
        lines,
      },
    });
  } catch (error) {
    self.postMessage({ error: error.message || String(error) });
  }
};

'use strict';

(() => {
  const byId = id => document.getElementById(id);
  const panel = byId('ocr-panel');
  const workspace = byId('ocr-workspace');
  const preview = byId('ocr-preview');
  const result = byId('ocr-json');
  const copy = byId('ocr-copy');
  const plainOutput = byId('ocr-plain-output');
  const plainText = byId('ocr-plain-text');
  const copyPlain = byId('ocr-copy-plain');
  const retry = byId('ocr-retry');
  const progress = byId('ocr-progress');
  const setStatus = imageStatusFor(panel);
  let source, busy, worker;

  const picker = attachImagePicker(panel, image => {
    source = image;
    setPreviewSize(preview, image);
    preview.getContext('2d').drawImage(image, 0, 0, preview.width, preview.height);
    byId('ocr-dimensions').textContent = image.naturalWidth + ' × ' + image.naturalHeight + ' px';
    workspace.hidden = false;
    recognize();
  }, () => busy);

  function updateControls() {
    picker.refresh();
    retry.disabled = busy || !source;
    copy.disabled = busy || !result.value;
    copyPlain.disabled = busy || !plainText.value;
    workspace.setAttribute('aria-busy', String(Boolean(busy)));
    progress.hidden = !busy;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = () => { script.remove(); resolve(); };
      script.onerror = () => { script.remove(); reject(new Error('无法加载本地 OCR 组件。')); };
      document.head.append(script);
    });
  }

  function decodeBinary(text) {
    return typeof Uint8Array.fromBase64 === 'function'
      ? Uint8Array.fromBase64(text)
      : Uint8Array.from(atob(text), character => character.charCodeAt(0));
  }

  function callWorker(message, transfer = []) {
    return new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => {
        if (data.stage === 'reading') {
          setStatus('正在识别文字…');
          return;
        }
        if (data.error) reject(new Error(data.error));
        else resolve(data);
      };
      worker.onerror = event => reject(new Error(event.message || 'OCR 进程出错。'));
      worker.onmessageerror = () => reject(new Error('无法读取 OCR 结果。'));
      worker.postMessage(message, transfer);
    });
  }

  async function prepareWorker() {
    if (worker) return;
    setStatus('正在加载 PaddleOCR 模型…');
    try {
      await Promise.all([
        loadScript('ocr-assets/paddle-runtime.js'),
        loadScript('ocr-assets/paddle-models.js'),
      ]);
      const { worker: sourceCode, ort, paddle, binding, wasm } = globalThis.toolboxPaddleRuntime;
      const models = globalThis.toolboxPaddleModels;
      const binary = decodeBinary(wasm);
      const detection = decodeBinary(models.detection);
      const recognition = decodeBinary(models.recognition);
      const workerUrl = URL.createObjectURL(new Blob([sourceCode], { type: 'text/javascript' }));
      try {
        worker = new Worker(workerUrl);
        await callWorker({
          runtime: { ort, paddle, binding }, wasm: binary,
          detection: detection.buffer, recognition: recognition.buffer, dictionary: models.dictionary,
        }, [binary.buffer, detection.buffer, recognition.buffer]);
      } finally {
        URL.revokeObjectURL(workerUrl);
      }
    } finally {
      delete globalThis.toolboxPaddleRuntime;
      delete globalThis.toolboxPaddleModels;
    }
  }

  async function recognize() {
    if (!source || busy) return;
    busy = true;
    result.value = plainText.value = '';
    plainOutput.hidden = true;
    setStatus('正在准备 OCR…');
    updateControls();
    const canvas = document.createElement('canvas');
    try {
      const width = source.naturalWidth;
      const height = source.naturalHeight;
      const scale = Math.min(1, 6000 / Math.max(width, height), Math.sqrt(24000000 / (width * height)));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      const image = { width: canvas.width, height: canvas.height, data: new Uint8Array(data.buffer) };
      await prepareWorker();
      setStatus('正在定位图片中的文字…');
      const response = await callWorker({ image }, [image.data.buffer]);
      const output = response.result;
      result.value = JSON.stringify(output, null, 2);
      plainText.value = output.text;
      setStatus(output.text ? '已识别 ' + output.lines.length + ' 行文字。' : '未检测到文字。');
    } catch (error) {
      worker?.terminate();
      worker = undefined;
      console.error('PaddleOCR', error);
      setStatus('OCR 识别失败。可以重新识别，或换一张图片。', true);
    } finally {
      busy = false;
      canvas.width = canvas.height = 0;
      updateControls();
    }
  }

  retry.addEventListener('click', recognize);
  copyPlain.addEventListener('click', async () => {
    const copied = await copyTextField(plainText, copyPlain, plainOutput);
    if (copied !== undefined) setStatus(copied ? '识别原文已复制到剪贴板。' : '已选中识别原文，可按 Ctrl+C 复制。');
  });
  copy.addEventListener('click', async () => {
    const copied = await copyTextField(result, copy);
    if (copied !== undefined) setStatus(copied ? 'JSON 已复制到剪贴板。' : '已选中 JSON，可按 Ctrl+C 复制。');
  });
  updateControls();
})();

'use strict';

(() => {
  const panel = document.getElementById('qr-panel');
  const workspace = document.getElementById('qr-workspace');
  const preview = document.getElementById('qr-preview');
  const results = document.getElementById('qr-results');
  const resultTemplate = document.getElementById('qr-result');
  const setStatus = imageStatusFor(panel);
  let busy = false;
  let reader;

  function loadReader() {
    reader ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'qr-assets/reader.js';
      script.onload = () => {
        script.remove();
        if (window.ZXingWASM?.readBarcodes) resolve(window.ZXingWASM);
        else reject(new Error('二维码组件加载失败。'));
      };
      script.onerror = () => {
        script.remove();
        reject(new Error('二维码组件加载失败。'));
      };
      document.head.append(script);
    }).catch(error => {
      reader = undefined;
      throw error;
    });
    return reader;
  }

  function webUrl(text) {
    try {
      const url = new URL(text.trim());
      return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
    } catch {
      return null;
    }
  }

  function renderResult(text, index, count) {
    const item = resultTemplate.content.firstElementChild.cloneNode(true);
    const field = item.querySelector('textarea');
    const label = item.querySelector('label');
    const copy = item.querySelector('button');
    const link = item.querySelector('a');
    const url = webUrl(text);

    field.id = 'qr-value-' + index;
    field.value = text;
    label.htmlFor = field.id;
    const title = url ? '链接' : '二维码内容';
    label.textContent = count > 1 ? title + ' ' + (index + 1) : title;
    copy.textContent = url ? '复制链接' : '复制内容';
    if (url) {
      link.href = url;
      link.hidden = false;
    }
    copy.addEventListener('click', async () => {
      const copied = await copyTextField(field, copy);
      if (copied === undefined || !item.isConnected) return;
      setStatus(copied ? '已复制到剪贴板。' : '已选中内容，可按 Ctrl+C 复制。');
    });

    return item;
  }

  async function scan(image) {
    busy = true;
    results.replaceChildren();
    workspace.setAttribute('aria-busy', 'true');
    setStatus('正在识别二维码…');
    picker.refresh();
    const canvas = document.createElement('canvas');
    try {
      const { naturalWidth: width, naturalHeight: height } = image;
      const scale = Math.min(1, 6000 / Math.max(width, height), Math.sqrt(18000000 / (width * height)));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const { readBarcodes } = await loadReader();
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const codes = await readBarcodes(pixels, { formats: ['QRCode'], textMode: 'Plain' });
      const texts = [...new Set(codes.map(code => code.text).filter(Boolean))];
      results.replaceChildren(...texts.map((text, index) => renderResult(text, index, texts.length)));
      if (texts.length) {
        setStatus('已识别 ' + texts.length + ' 项二维码内容。');
      } else {
        setStatus('未识别到二维码。请试试包含完整二维码的清晰图片。');
      }
    } catch {
      setStatus('二维码识别失败，请重新选择图片后再试。', true);
    } finally {
      canvas.width = canvas.height = 0;
      busy = false;
      workspace.setAttribute('aria-busy', 'false');
      picker.refresh();
    }
  }

  const picker = attachImagePicker(panel, image => {
    setPreviewSize(preview, image);
    preview.getContext('2d').drawImage(image, 0, 0, preview.width, preview.height);
    document.getElementById('qr-dimensions').textContent = image.naturalWidth + ' × ' + image.naturalHeight + ' px';
    workspace.hidden = false;
    scan(image);
  }, () => busy);
})();

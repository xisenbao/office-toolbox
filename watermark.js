'use strict';

(() => {
  const byId = id => document.getElementById(id);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  function initRangeOutputs(panel) {
    for (const output of panel.querySelectorAll('output[data-unit]')) {
      const input = byId(output.htmlFor.value);
      const update = () => { output.value = input.value + output.dataset.unit; };
      input.addEventListener('input', update);
      update();
    }
  }

  async function savePng(canvas, name, suffix) {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('无法导出这张图片。');
    downloadFile(blob, name.replace(/\.[^.]+$/, '') + suffix + '.png');
  }


  function getWatermark(context, settings, shortEdge) {
    const size = shortEdge * settings.size;
    if (settings.image) {
      const { width, height } = settings.image;
      const scale = size / Math.max(width, height);
      return { width: width * scale, height: height * scale };
    }
    const family = settings.font === 'serif'
      ? '"Noto Serif CJK SC", "SimSun", "Songti SC", serif'
      : '"Microsoft YaHei UI", "PingFang SC", sans-serif';
    const weight = settings.font === 'bold' ? 700 : 400;
    const font = size => weight + ' ' + size + 'px ' + family;
    const lines = settings.text.split('\n');
    const lineHeight = 122;
    context.font = font(100);
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    const metrics = lines.map(line => context.measureText(line));
    const width = Math.max(...metrics.map(line => line.width));
    const ascent = metrics[0].actualBoundingBoxAscent;
    const descent = metrics.at(-1).actualBoundingBoxDescent;
    const height = (lines.length - 1) * lineHeight + ascent + descent;
    const scale = size / Math.max(1, width, height);
    context.font = font(100 * scale);
    context.fillStyle = settings.color;
    return {
      width: width * scale,
      height: height * scale,
      baseline: (ascent - height / 2) * scale,
      lineHeight: lineHeight * scale,
      lines,
    };
  }

  function renderWatermark(canvas, source, settings) {
    const { width, height } = source;
    const context = canvas.getContext('2d');
    context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    context.clearRect(0, 0, width, height);
    context.drawImage(source, 0, 0);
    if (!settings.image && !settings.text) return null;

    const shortEdge = Math.min(width, height);
    const mark = getWatermark(context, settings, shortEdge);
    const cos = Math.abs(Math.cos(settings.angle));
    const sin = Math.abs(Math.sin(settings.angle));
    const extentX = mark.width * cos + mark.height * sin;
    const extentY = mark.width * sin + mark.height * cos;
    const edgeX = Math.min(extentX, width) / 2;
    const edgeY = Math.min(extentY, height) / 2;

    function stamp(x, y) {
      context.save();
      context.translate(x, y);
      context.rotate(settings.angle);
      context.globalAlpha = settings.opacity;
      if (settings.image) {
        context.drawImage(settings.image, -mark.width / 2, -mark.height / 2, mark.width, mark.height);
      } else {
        mark.lines.forEach((line, index) => context.fillText(line, 0, mark.baseline + index * mark.lineHeight));
      }
      context.restore();
    }

    if (settings.tile) {
      const gap = settings.gap * shortEdge;
      // Keep even very small marks and unusually tall or wide images responsive.
      const stepX = Math.max(extentX + gap, shortEdge * 0.06, width / 100);
      const stepY = Math.max(extentY + gap, shortEdge * 0.06, height / 100);
      let row = 0;
      for (let y = (settings.y - 1.5) * stepY; y < height + edgeY; y += stepY, row++) {
        const offset = row % 2 * stepX / 2;
        for (let x = (settings.x - 2) * stepX + offset; x < width + edgeX; x += stepX) stamp(x, y);
      }
    } else {
      stamp(edgeX + (width - 2 * edgeX) * settings.x, edgeY + (height - 2 * edgeY) * settings.y);
    }

    return { x: edgeX / width, y: edgeY / height };
  }

  function initAdd() {
    const panel = byId('watermark-add-panel');
    const stage = byId('wm-add-stage');
    const preview = byId('wm-add-preview');
    const setStatus = imageStatusFor(panel);
    const download = byId('wm-add-download');
    const textType = panel.querySelector('[name="wm-type"][value="text"]');
    const mode = byId('wm-mode');
    const stickerInput = byId('wm-sticker');
    const stickerName = byId('wm-sticker-name');
    const stickerButton = byId('wm-sticker-select');
    const stickerThumb = byId('wm-sticker-thumb');
    const textCount = byId('wm-text-count');
    const colorValue = byId('wm-color-value');
    const text = byId('wm-text');
    const color = byId('wm-color');
    const position = { x: byId('wm-x'), y: byId('wm-y') };
    let source, name, sticker, edges, dragging, frame, exporting;
    let stickerVersion = 0;

    initRangeOutputs(panel);
    attachImagePicker(panel, (image, filename) => {
      source = image;
      name = filename;
      setPreviewSize(preview, image);
      byId('wm-add-meta').textContent = image.width + ' × ' + image.height + ' px';
      stage.hidden = false;
      refresh();
    });

    function settings() {
      const number = id => byId('wm-' + id).valueAsNumber;
      return {
        image: textType.checked ? null : sticker,
        text: textType.checked ? text.value.trim() : '',
        color: color.value,
        font: byId('wm-font').value,
        tile: mode.value === 'tile',
        opacity: number('opacity') / 100,
        size: number('size') / 100,
        angle: number('angle') * Math.PI / 180,
        gap: number('gap') / 100,
        x: number('x') / 100,
        y: number('y') / 100,
      };
    }

    function refresh() {
      const config = settings();
      const ready = Boolean(config.text || config.image);
      byId('wm-text-fields').hidden = !textType.checked;
      byId('wm-sticker-fields').hidden = textType.checked;
      textCount.textContent = text.value.length + ' / ' + text.maxLength;
      colorValue.textContent = color.value.toUpperCase();
      byId('wm-gap-field').hidden = !config.tile;
      byId('wm-position-hint').hidden = !source || !ready;
      byId('wm-position-hint').textContent = config.tile ? '点击或拖动预览可移动平铺图案。' : '点击或拖动预览可定位水印。';
      preview.classList.toggle('wm-positionable', ready);
      download.disabled = !source || !ready || Boolean(exporting);
      const missing = textType.checked ? '请输入水印文字。' : '请选择一张贴纸图片。';
      setStatus(source && !ready ? missing : '');
      cancelAnimationFrame(frame);
      if (source) frame = requestAnimationFrame(() => { edges = renderWatermark(preview, source, config); });
    }

    panel.querySelector('.wm-add-layout').addEventListener('input', event => {
      if (event.target !== stickerInput && event.target.closest('.wm-settings')) refresh();
    });
    stickerButton.addEventListener('click', () => stickerInput.click());
    stickerInput.addEventListener('change', async () => {
      const file = stickerInput.files[0];
      if (!file) return;
      const version = ++stickerVersion;
      stickerInput.value = '';
      try {
        const image = await openLocalImage(file);
        if (version !== stickerVersion) return;
        sticker = image;
        stickerName.textContent = stickerName.title = file.name;
        stickerButton.textContent = '更换图片';
        byId('wm-sticker-hint').hidden = false;
        byId('wm-sticker-hint').textContent = image.width + ' × ' + image.height + ' px';
        const context = stickerThumb.getContext('2d');
        const scale = stickerThumb.width / Math.max(image.width, image.height);
        const width = image.width * scale;
        const height = image.height * scale;
        context.clearRect(0, 0, stickerThumb.width, stickerThumb.height);
        context.drawImage(image, (stickerThumb.width - width) / 2, (stickerThumb.height - height) / 2, width, height);
        stickerThumb.hidden = false;
        refresh();
      } catch (error) {
        if (version === stickerVersion) setStatus(error.message, true);
      }
    });

    function moveWatermark(event) {
      const bounds = preview.getBoundingClientRect();
      const tile = mode.value === 'tile';
      const point = { x: (event.clientX - bounds.left) / bounds.width, y: (event.clientY - bounds.top) / bounds.height };
      for (const axis of ['x', 'y']) {
        const edge = tile ? 0 : edges[axis];
        const span = 1 - 2 * edge;
        if (!span) continue;
        position[axis].value = Math.round(clamp((point[axis] - edge) / span, 0, 1) * 100);
        position[axis].dispatchEvent(new Event('input'));
      }
      refresh();
    }

    preview.addEventListener('pointerdown', event => {
      if (event.button !== 0 || dragging != null || !edges || !preview.classList.contains('wm-positionable')) return;
      dragging = event.pointerId;
      preview.setPointerCapture(dragging);
      moveWatermark(event);
    });
    preview.addEventListener('pointermove', event => { if (event.pointerId === dragging) moveWatermark(event); });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      preview.addEventListener(type, event => { if (event.pointerId === dragging) dragging = null; });
    }

    download.addEventListener('click', async () => {
      const canvas = document.createElement('canvas');
      canvas.width = source.width;
      canvas.height = source.height;
      exporting = true;
      refresh();
      try {
        renderWatermark(canvas, source, settings());
        await savePng(canvas, name, '-带水印');
        setStatus('已生成带水印的 PNG。');
      } catch (error) {
        setStatus(error.message || '导出失败。', true);
      } finally {
        exporting = false;
        const config = settings();
        download.disabled = !config.text && !config.image;
        canvas.width = canvas.height = 0;
      }
    });
  }


  function drawStroke(context, diameter, point, previous) {
    context.strokeStyle = context.fillStyle = '#eb3e70';
    context.lineWidth = diameter;
    context.lineCap = 'round';
    context.beginPath();
    if (previous) {
      context.moveTo(previous.x, previous.y);
      context.lineTo(point.x, point.y);
      context.stroke();
    } else {
      context.arc(point.x, point.y, diameter / 2, 0, 2 * Math.PI);
      context.fill();
    }
  }

  function initRemove() {
    const panel = byId('watermark-remove-panel');
    const workspace = byId('wm-remove-workspace');
    const preview = byId('wm-repair-preview');
    const stack = byId('wm-repair-stack');
    const mask = byId('wm-repair-mask');
    const context = mask.getContext('2d', { willReadFrequently: true });
    const modes = byId('wm-repair-modes');
    const autoMode = modes.querySelector('[value="auto"]');
    const autoControls = byId('wm-auto-controls');
    const brushControls = byId('wm-brush-controls');
    const resultControls = byId('wm-repair-result');
    const brushSize = byId('wm-brush-size');
    const auto = byId('wm-auto');
    const repair = byId('wm-repair');
    const undo = byId('wm-undo');
    const clear = byId('wm-clear');
    const compare = byId('wm-compare');
    const continueButton = byId('wm-continue');
    const restore = byId('wm-restore');
    const download = byId('wm-remove-download');
    const setStatus = imageStatusFor(panel);
    const strokes = [];
    let source, name, current, result, pointer, comparing, working, exporting;

    initRangeOutputs(panel);
    const picker = attachImagePicker(panel, (image, filename) => {
      source = current = image;
      name = filename;
      result = pointer = undefined;
      comparing = false;
      strokes.length = 0;
      mask.width = image.width;
      mask.height = image.height;
      setPreviewSize(preview, image);
      stack.style.width = preview.style.getPropertyValue('--preview-width');
      byId('wm-remove-meta').textContent = image.width + ' × ' + image.height + ' px';
      workspace.hidden = false;
      setStatus('');
      renderPreview();
      refresh();
    }, () => Boolean(working || exporting || pointer != null));

    function renderPreview() {
      const image = result && !comparing ? result : current;
      const context = preview.getContext('2d');
      context.clearRect(0, 0, preview.width, preview.height);
      context.drawImage(image, 0, 0, preview.width, preview.height);
      byId('wm-repair-view').textContent = image === source ? '原图' : comparing ? '修复前' : '修复结果';
    }

    function refresh() {
      const painting = pointer != null;
      const blocked = Boolean(working || exporting || painting);
      const showAuto = !result && autoMode.checked;
      const showBrush = !result && !autoMode.checked;
      workspace.setAttribute('aria-busy', String(Boolean(working)));
      picker.refresh();
      modes.hidden = Boolean(result);
      modes.disabled = blocked;
      autoControls.hidden = !showAuto;
      brushControls.hidden = !showBrush;
      resultControls.hidden = !result;
      auto.disabled = blocked || !source || !showAuto;
      repair.disabled = blocked || !showBrush || !strokes.length;
      undo.disabled = clear.disabled = repair.disabled;
      brushSize.disabled = blocked || !showBrush;
      mask.hidden = !showBrush;
      mask.classList.toggle('wm-mask-disabled', Boolean(working || exporting));
      compare.textContent = comparing ? '查看修复结果' : '对照修复前';
      restore.hidden = !result && current === source;
      compare.disabled = continueButton.disabled = restore.disabled = blocked;
      download.disabled = blocked || (!result && current === source);
    }

    function redrawMask() {
      context.clearRect(0, 0, mask.width, mask.height);
      for (const { diameter, points } of strokes) {
        points.forEach((point, index) => drawStroke(context, diameter, point, points[index - 1]));
      }
      refresh();
    }

    function maskPoint(event, bounds) {
      return {
        x: clamp((event.clientX - bounds.left) * mask.width / bounds.width, 0, mask.width),
        y: clamp((event.clientY - bounds.top) * mask.height / bounds.height, 0, mask.height),
      };
    }

    mask.addEventListener('pointerdown', event => {
      if (event.button !== 0 || pointer != null || autoMode.checked || working || picker.loading) return;
      const bounds = mask.getBoundingClientRect();
      const point = maskPoint(event, bounds);
      const diameter = brushSize.valueAsNumber * mask.width / bounds.width;
      strokes.push({ diameter, points: [point] });
      pointer = event.pointerId;
      mask.setPointerCapture(pointer);
      drawStroke(context, diameter, point);
      setStatus('');
      refresh();
    });
    mask.addEventListener('pointermove', event => {
      if (event.pointerId !== pointer) return;
      const { diameter, points } = strokes.at(-1);
      const point = maskPoint(event, mask.getBoundingClientRect());
      drawStroke(context, diameter, point, points.at(-1));
      points.push(point);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      mask.addEventListener(type, event => {
        if (event.pointerId !== pointer) return;
        pointer = undefined;
        refresh();
      });
    }

    modes.addEventListener('change', () => { setStatus(''); refresh(); });
    undo.addEventListener('click', () => { strokes.pop(); setStatus(''); redrawMask(); });
    clear.addEventListener('click', () => { strokes.length = 0; setStatus(''); redrawMask(); });

    async function runRepair(automatic) {
      if (picker.loading) return;
      working = true;
      setStatus(automatic ? '正在识别右下角水印…' : '正在读取画笔选区…');
      refresh();
      await new Promise(resolve => setTimeout(resolve, 35));
      try {
        const { repairWatermarkCorner, repairSelection } = watermarkRepair;
        result = automatic
          ? await repairWatermarkCorner(current, setStatus)
          : await repairSelection(current, mask, Math.max(3, Math.ceil(Math.min(mask.width, mask.height) / 200)), setStatus);
        comparing = false;
        renderPreview();
        setStatus('修复完成，可以对照修复前或下载。');
      } catch (error) {
        const fallback = automatic ? '修复失败，可以切换到画笔去水印。' : '修复失败，请调整涂抹范围后重试。';
        setStatus(error.message || fallback, true);
      } finally {
        working = false;
        refresh();
      }
    }

    auto.addEventListener('click', () => runRepair(true));
    repair.addEventListener('click', () => runRepair(false));
    compare.addEventListener('click', () => {
      comparing = !comparing;
      renderPreview();
      refresh();
    });

    function resetEdits(image) {
      current = image;
      result = undefined;
      comparing = false;
      strokes.length = 0;
      renderPreview();
      redrawMask();
    }

    continueButton.addEventListener('click', () => {
      resetEdits(result);
      setStatus('请选择一种方式继续修复。');
      modes.querySelector(':checked').focus();
    });
    restore.addEventListener('click', () => {
      resetEdits(source);
      setStatus('已恢复原图。');
    });

    download.addEventListener('click', async () => {
      if (picker.loading) return;
      exporting = true;
      refresh();
      try {
        await savePng(result || current, name, '-已去水印');
        setStatus('已生成去水印的 PNG。');
      } catch (error) {
        setStatus(error.message || '导出失败。', true);
      } finally {
        exporting = false;
        refresh();
      }
    });
    refresh();
  }

  initAdd();
  initRemove();
})();

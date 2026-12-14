'use strict';

const watermarkRepair = (() => {
  const doubaoWatermark = 'data:image/png;base64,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';

  function watermarkContrast(values, stride, index, step = 1) {
    return values[index] - (values[index - 5 * step] + values[index + 5 * step] +
      values[index - 5 * stride] + values[index + 5 * stride]) / 4;
  }

  function findDoubaoWatermark(region, template) {
    const { width, height, data } = region;
    const gray = new Float32Array(width * height);
    for (let index = 0; index < gray.length; index++) {
      const pixel = index * 4;
      gray[index] = data[pixel] * .25 + data[pixel + 1] * .5 + data[pixel + 2] * .25;
    }
    const contrast = gray.map((value, index) => watermarkContrast(gray, width, index));
    const samples = [];
    for (let y = 5; y < template.height - 5; y += 2) {
      for (let x = 5; x < template.width - 5; x += 2) {
        const index = (y * template.width + x) * 4;
        const channelContrast = channel => watermarkContrast(template.data, template.width * 4, index + channel, 4);
        const black = -channelContrast(0);
        const white = channelContrast(1);
        const outline = -channelContrast(2);
        if (Math.max(Math.abs(black), Math.abs(white), Math.abs(outline)) > 5) {
          samples.push({ x, y, black, white, outline });
        }
      }
    }

    let best;
    // Allow for rounding during import and small differences in watermark size.
    for (const scale of [.97, 1, 1.03]) {
      for (let dy = -7; dy <= 7; dy++) {
        for (let dx = -9; dx <= 9; dx++) {
          const left = 76 + dx + (1 - scale) * template.width / 2;
          const top = 51 + dy + (1 - scale) * template.height / 2;
          let darkSum = 0, lightSum = 0, darkNorm = 0, lightNorm = 0, imageNorm = 0;
          for (const { x, y, black, white, outline } of samples) {
            const index = Math.round(top + y * scale) * width + Math.round(left + x * scale);
            const value = contrast[index];
            const background = Math.max(70, Math.min(240, gray[index] - value));
            const dark = black * background / 255;
            const light = white * (255 - background) / 255 + outline * background / 255;
            darkSum += value * dark;
            lightSum += value * light;
            darkNorm += dark * dark;
            lightNorm += light * light;
            imageNorm += value * value;
          }
          if (!imageNorm) continue;
          const darkScore = darkSum / Math.sqrt(imageNorm * darkNorm);
          const lightScore = lightSum / Math.sqrt(imageNorm * lightNorm);
          const dark = darkScore > lightScore;
          const score = dark ? darkScore : lightScore;
          if (!best || score > best.score) best = { left, top, scale, dark, score };
        }
      }
    }
    return best?.score >= .48 ? best : null;
  }

  function imageCanvas(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  // A distance transform defines the repair area and the blend on its outer edge.
  function maskDistance(mask, width, height, target) {
    const distances = Float32Array.from(mask, value => value === target ? 0 : Infinity);
    for (const direction of [1, -1]) {
      let index = direction === 1 ? 0 : mask.length - 1;
      for (let row = 0; row < height; row++) {
        for (let column = 0; column < width; column++, index += direction) {
          let distance = distances[index];
          if (column) distance = Math.min(distance, distances[index - direction] + 1);
          if (row) {
            const previous = index - width * direction;
            distance = Math.min(distance, distances[previous] + 1);
            if (column) distance = Math.min(distance, distances[previous - direction] + Math.SQRT2);
            if (column < width - 1) distance = Math.min(distance, distances[previous + direction] + Math.SQRT2);
          }
          distances[index] = distance;
        }
      }
    }
    return distances;
  }

  let lamaWorkerPromise;

  function requestLama(worker, message, transfer = []) {
    return new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data);
      worker.onerror = event => reject(new Error(event.message || '浏览器无法运行修复模型。'));
      worker.postMessage(message, transfer);
    });
  }

  function loadRepairScript(name) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'ai-repair/' + name;
      script.onload = () => { script.remove(); resolve(); };
      script.onerror = () => {
        script.remove();
        reject(new Error('找不到 AI 修复组件。请确认工具箱里的 ai-repair 文件夹完整。'));
      };
      document.head.append(script);
    });
  }

  function loadLama() {
    if (!lamaWorkerPromise) {
      lamaWorkerPromise = (async () => {
        await loadRepairScript('runtime.js');
        const { runtime, factory, workerCode, wasm, modelSize, partCount } = window.lamaRuntime;
        delete window.lamaRuntime;
        const model = new Uint8Array(modelSize);
        window.writeLamaWeights = (offset, base64) => {
          const bytes = typeof Uint8Array.fromBase64 === 'function'
            ? Uint8Array.fromBase64(base64)
            : Uint8Array.from(atob(base64), character => character.charCodeAt(0));
          model.set(bytes, offset);
        };
        try {
          for (let part = 0; part < partCount; part++) {
            await loadRepairScript('weights-' + part + '.js');
          }
        } finally {
          delete window.writeLamaWeights;
        }
        const workerUrl = URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' }));
        const worker = new Worker(workerUrl);
        try {
          await requestLama(worker, { runtime, factory, wasm, model }, [wasm.buffer, model.buffer]);
        } catch (error) {
          worker.terminate();
          throw error;
        } finally {
          URL.revokeObjectURL(workerUrl);
        }
        return worker;
      })().catch(error => {
        lamaWorkerPromise = undefined;
        throw error;
      });
    }
    return lamaWorkerPromise;
  }

  async function repairSelection(source, selection, padding, updateStatus) {
    const { width, height } = selection;
    const pixels = selection.getContext('2d').getImageData(0, 0, width, height).data;
    let left = width, top = height, right = 0, bottom = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!pixels[(y * width + x) * 4 + 3]) continue;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x + 1);
        bottom = Math.max(bottom, y + 1);
      }
    }
    if (right <= left) throw new Error('请先涂抹水印区域。');

    // Include surrounding artwork, while keeping small marks near their original scale.
    const edge = Math.min(Math.max(width, height), Math.max(384, Math.max(right - left, bottom - top) + 156));
    const cropLeft = Math.max(0, Math.min(width - edge, Math.floor((left + right - edge) / 2)));
    const cropTop = Math.max(0, Math.min(height - edge, Math.floor((top + bottom - edge) / 2)));
    const cropWidth = Math.min(edge, width - cropLeft);
    const cropHeight = Math.min(edge, height - cropTop);
    const selectionMask = new Uint8Array(cropWidth * cropHeight);
    for (let y = 0; y < cropHeight; y++) {
      for (let x = 0; x < cropWidth; x++) {
        selectionMask[y * cropWidth + x] = Number(pixels[((cropTop + y) * width + cropLeft + x) * 4 + 3] > 0);
      }
    }
    const distance = maskDistance(selectionMask, cropWidth, cropHeight, 1);
    const mask = Uint8Array.from(distance, value => Number(value <= padding));
    if (mask.every(Boolean)) throw new Error('请缩小选区，给模型留出周围背景。');

    const inputEdge = 512;
    const scaledWidth = Math.max(1, Math.round(cropWidth * inputEdge / edge));
    const scaledHeight = Math.max(1, Math.round(cropHeight * inputEdge / edge));
    const input = imageCanvas(inputEdge, inputEdge);
    const inputContext = input.getContext('2d', { willReadFrequently: true });
    inputContext.drawImage(source, cropLeft, cropTop, cropWidth, cropHeight, 0, 0, scaledWidth, scaledHeight);
    // Extend the edge colors to avoid feeding a black border to shorter images.
    if (scaledWidth < inputEdge) inputContext.drawImage(input, scaledWidth - 1, 0, 1, scaledHeight, scaledWidth, 0, inputEdge - scaledWidth, scaledHeight);
    if (scaledHeight < inputEdge) inputContext.drawImage(input, 0, scaledHeight - 1, inputEdge, 1, 0, scaledHeight, inputEdge, inputEdge - scaledHeight);
    const inputPixels = inputContext.getImageData(0, 0, inputEdge, inputEdge);
    const inputMask = new Uint8Array(inputEdge * inputEdge);
    for (let y = 0; y < inputEdge; y++) {
      const originalY = Math.min(cropHeight - 1, Math.floor(y * cropHeight / scaledHeight));
      for (let x = 0; x < inputEdge; x++) {
        const originalX = Math.min(cropWidth - 1, Math.floor(x * cropWidth / scaledWidth));
        inputMask[y * inputEdge + x] = mask[originalY * cropWidth + originalX];
      }
    }

    if (!lamaWorkerPromise) updateStatus('首次加载本地 AI 修复模型…');
    const worker = await loadLama();
    updateStatus('AI 正在重建选区背景…');
    const { rgba } = await requestLama(worker,
      { rgba: inputPixels.data, mask: inputMask, edge: inputEdge }, [inputPixels.data.buffer, inputMask.buffer]);
    inputContext.putImageData(new ImageData(rgba, inputEdge, inputEdge), 0, 0);

    const scaled = imageCanvas(cropWidth, cropHeight);
    const scaledContext = scaled.getContext('2d', { willReadFrequently: true });
    scaledContext.drawImage(input, 0, 0, scaledWidth, scaledHeight, 0, 0, cropWidth, cropHeight);
    const repaired = scaledContext.getImageData(0, 0, cropWidth, cropHeight).data;
    const canvas = imageCanvas(width, height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(source, 0, 0);
    const output = context.getImageData(cropLeft, cropTop, cropWidth, cropHeight);
    const feather = Math.min(4, padding);
    for (let index = 0; index < mask.length; index++) {
      if (!mask[index]) continue;
      const blend = Math.min(1, (padding + 1 - distance[index]) / feather);
      const offset = index * 4;
      for (let channel = 0; channel < 3; channel++) {
        const pixel = offset + channel;
        output.data[pixel] += (repaired[pixel] - output.data[pixel]) * blend;
      }
    }
    context.putImageData(output, cropLeft, cropTop);
    return canvas;
  }


  async function repairWatermarkCorner(source, updateStatus) {
    const model = new Image();
    model.src = doubaoWatermark;
    await model.decode();
    const { width, height } = source;
    if (width < 144 || height < 135) throw new Error('图片太小，无法自动识别水印。可使用“画笔去水印”。');

    const reference = document.createElement('canvas');
    reference.width = 320;
    reference.height = 130;
    const search = reference.getContext('2d', { willReadFrequently: true });
    search.drawImage(model, 0, 0);
    const template = search.getImageData(0, 0, model.width, model.height);
    search.clearRect(0, 0, reference.width, reference.height);
    const scaleX = width / 1440;
    const scaleY = height / 1350;
    search.drawImage(source, 1120 * scaleX, 1220 * scaleY, 320 * scaleX, 130 * scaleY, 0, 0, 320, 130);
    const match = findDoubaoWatermark(search.getImageData(0, 0, 320, 130), template);
    if (!match) throw new Error('右下角未识别到“豆包 AI 生成”水印。可使用“画笔去水印”。');

    const selection = imageCanvas(width, height);
    const context = selection.getContext('2d', { willReadFrequently: true });
    // Use the glyph footprint to select the text and its outline for reconstruction.
    for (let offset = 0; offset < template.data.length; offset += 4) {
      template.data[offset + 3] = Math.max(template.data[offset], template.data[offset + 1],
        template.data[offset + 2]) > 5 ? 255 : 0;
    }
    search.clearRect(0, 0, reference.width, reference.height);
    search.putImageData(template, 0, 0);
    const x = (1120 + match.left) * scaleX;
    const y = (1220 + match.top) * scaleY;
    context.drawImage(reference, 0, 0, template.width, template.height, x, y,
      template.width * match.scale * scaleX, template.height * match.scale * scaleY);
    return repairSelection(source, selection, Math.max(3, Math.ceil(8 * Math.max(scaleX, scaleY))), updateStatus);
  }

  return { repairSelection, repairWatermarkCorner };
})();

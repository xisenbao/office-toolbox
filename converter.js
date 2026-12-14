'use strict';

const formatConverter = (() => {
  const scripts = new Map();
  const png = 'image/png';
  const jpeg = 'image/jpeg';
  const pdfType = 'application/pdf';
  const docxType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const pptxType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  let pdfJs, wordWriter, wordReader;

  function loadScript(path) {
    if (!scripts.has(path)) {
      scripts.set(path, new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = path;
        script.onload = () => { script.remove(); resolve(); };
        script.onerror = () => {
          script.remove();
          scripts.delete(path);
          reject(new Error('转换组件加载失败，请检查工具箱文件是否完整。'));
        };
        document.head.append(script);
      }));
    }
    return scripts.get(path);
  }

  function moduleUrl(source) {
    return URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  }

  function openPdf(file) {
    pdfJs ??= (async () => {
      await loadScript('converter-assets/pdf-modules.js');
      const { main, worker } = globalThis.toolboxPdfModules;
      const url = moduleUrl(main);
      try {
        const library = await import(url);
        library.GlobalWorkerOptions.workerSrc = moduleUrl(worker);
        delete globalThis.toolboxPdfModules;
        return library;
      } finally {
        URL.revokeObjectURL(url);
      }
    })().catch(error => {
      scripts.delete('converter-assets/pdf-modules.js');
      pdfJs = undefined;
      throw error;
    });

    class LocalPdfResources {
      async fetch({ kind, filename }) {
        await loadScript('converter-assets/pdf-resources.js');
        const data = globalThis.toolboxPdfResources[kind]?.[filename];
        if (!data) throw new Error('缺少 PDF 资源文件。');
        return typeof Uint8Array.fromBase64 === 'function'
          ? Uint8Array.fromBase64(data)
          : Uint8Array.from(atob(data), character => character.charCodeAt(0));
      }
    }

    return Promise.all([pdfJs, file.arrayBuffer()]).then(([library, data]) => library.getDocument({
      data,
      BinaryDataFactory: LocalPdfResources,
      useWorkerFetch: false,
      useSystemFonts: true,
      cMapPacked: true,
    }));
  }

  function newCanvas(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(width));
    canvas.height = Math.max(1, Math.floor(height));
    return canvas;
  }

  function encode(canvas, mime) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('无法编码图像。请降低输出清晰度。')), mime, 0.92);
    });
  }

  const maxEdge = 16384;
  const maxPixels = 32000000;
  const fitScale = (width, height, scale) => Math.min(scale, maxEdge / width, maxEdge / height, Math.sqrt(maxPixels / (width * height)));

  async function renderPage(page, scale) {
    const original = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: fitScale(original.width, original.height, scale) });
    const canvas = newCanvas(viewport.width, viewport.height);
    await page.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport, background: '#ffffff' }).promise;
    return canvas;
  }

  async function withPage(pdf, index, action) {
    const page = await pdf.getPage(index);
    try { return await action(page); } finally { page.cleanup(); }
  }

  async function exportImages(pdf, name, settings, report) {
    const mime = settings.imageFormat === 'jpg' ? jpeg : png;
    const extension = '.' + settings.imageFormat;
    const requestedScale = settings.dpi / 72;
    if (settings.imageLayout === 'long') {
      const dimensions = [];
      for (let index = 1; index <= pdf.numPages; index++) {
        dimensions.push(await withPage(pdf, index, page => page.getViewport({ scale: 1 })));
      }
      const width = dimensions.reduce((max, page) => Math.max(max, page.width), 0);
      const height = dimensions.reduce((sum, page) => sum + page.height, 0);
      const scale = fitScale(width, height, requestedScale);
      const canvas = newCanvas(width * scale, Math.max(pdf.numPages, height * scale));
      const context = canvas.getContext('2d', { alpha: false });
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      let y = 0;
      try {
        for (let index = 1; index <= pdf.numPages; index++) {
          report('正在拼接第 ' + index + ' / ' + pdf.numPages + ' 页…');
          const pageCanvas = await withPage(pdf, index, page => renderPage(page, scale));
          try {
            context.drawImage(pageCanvas, Math.floor((canvas.width - pageCanvas.width) / 2), y);
            y += pageCanvas.height;
          } finally {
            pageCanvas.width = pageCanvas.height = 0;
          }
        }
        const message = scale < requestedScale ? '长图已生成。为适配图片尺寸上限，已自动降低清晰度。' : '长图已生成。';
        return { blob: await encode(canvas, mime), filename: name + '-长图' + extension, message };
      } finally {
        canvas.width = canvas.height = 0;
      }
    }

    const separate = pdf.numPages > 1;
    if (separate) await loadScript('node_modules/jszip/dist/jszip.min.js');
    const zip = separate ? new window.JSZip() : null;
    for (let index = 1; index <= pdf.numPages; index++) {
      report('正在转换第 ' + index + ' / ' + pdf.numPages + ' 页…');
      const canvas = await withPage(pdf, index, page => renderPage(page, requestedScale));
      try {
        const blob = await encode(canvas, mime);
        if (!zip) return { blob, filename: name + extension };
        zip.file('第-' + String(index).padStart(String(pdf.numPages).length, '0') + '-页' + extension, await blob.arrayBuffer());
      } finally {
        canvas.width = canvas.height = 0;
      }
    }
    report('正在打包图片…');
    return { blob: await zip.generateAsync({ type: 'blob' }), filename: name + '-逐页图片.zip' };
  }

  function textParagraphs(items, docx) {
    const paragraphs = [];
    let line = '';
    let previous;
    for (const item of items) {
      if (typeof item.str !== 'string') continue;
      const height = Math.max(item.height, previous?.height || 0);
      if (previous && Math.abs(previous.transform[5] - item.transform[5]) > Math.max(2, height * .45)) {
        paragraphs.push(new docx.Paragraph({ text: line.trim() }));
        line = '';
        previous = undefined;
      }
      if (previous && item.transform[4] - (previous.transform[4] + previous.width) > Math.max(2, height * .2)) line += ' ';
      line += item.str;
      previous = item;
      if (item.hasEOL) {
        paragraphs.push(new docx.Paragraph({ text: line.trim() }));
        line = '';
        previous = undefined;
      }
    }
    if (line.trim()) paragraphs.push(new docx.Paragraph({ text: line.trim() }));
    return paragraphs;
  }

  async function exportDocx(pdf, name, settings, report) {
    wordWriter ??= loadScript('node_modules/docx/dist/index.iife.js').then(() => window.docx);
    const docx = await wordWriter;
    const sections = [];
    let imagePages = 0;
    for (let index = 1; index <= pdf.numPages; index++) {
      report('正在转换第 ' + index + ' / ' + pdf.numPages + ' 页…');
      sections.push(await withPage(pdf, index, async page => {
        const viewport = page.getViewport({ scale: 1 });
        const size = { width: Math.round(viewport.width * 20), height: Math.round(viewport.height * 20) };
        if (settings.wordMode === 'text') {
          const { items } = await page.getTextContent();
          if (items.some(item => item.str?.trim())) {
            return { properties: { page: { size, margin: { top: 660, bottom: 660, left: 660, right: 660 } } }, children: textParagraphs(items, docx) };
          }
        }
        imagePages++;
        const canvas = await renderPage(page, 1.75);
        try {
          const margin = 360;
          const ratio = Math.min(1, (size.width - 2 * margin) / size.width, (size.height - 2 * margin - 60) / size.height);
          const image = new docx.ImageRun({
            data: new Uint8Array(await (await encode(canvas, jpeg)).arrayBuffer()),
            type: 'jpg',
            transformation: { width: Math.max(1, viewport.width * ratio * 4 / 3), height: Math.max(1, viewport.height * ratio * 4 / 3) },
          });
          const paragraph = new docx.Paragraph({ children: [image], alignment: docx.AlignmentType.CENTER });
          return { properties: { page: { size, margin: { top: margin, bottom: margin, left: margin, right: margin } } }, children: [paragraph] };
        } finally {
          canvas.width = canvas.height = 0;
        }
      }));
    }
    const message = settings.wordMode === 'text' && imagePages ? '已生成 Word。' + imagePages + ' 页无文本层，已作为整页图片插入。' : undefined;
    return {
      blob: new Blob([await docx.Packer.toArrayBuffer(new docx.Document({ sections }))], { type: docxType }),
      filename: name + '.docx',
      message,
    };
  }

  async function exportSlides(pdf, name, report) {
    await loadScript('node_modules/pptxgenjs/dist/pptxgen.bundle.js');
    const presentation = new window.PptxGenJS();
    const first = await withPage(pdf, 1, page => page.getViewport({ scale: 1 }));
    const factor = 10 / Math.max(first.width, first.height);
    const width = Math.max(1, first.width * factor);
    const height = Math.max(1, first.height * factor);
    presentation.defineLayout({ name: 'PDF', width, height });
    presentation.layout = 'PDF';
    for (let index = 1; index <= pdf.numPages; index++) {
      report('正在转换第 ' + index + ' / ' + pdf.numPages + ' 页…');
      const canvas = await withPage(pdf, index, page => renderPage(page, 2));
      try {
        const scale = Math.min(width / canvas.width, height / canvas.height);
        const w = canvas.width * scale;
        const h = canvas.height * scale;
        presentation.addSlide().addImage({ data: canvas.toDataURL(jpeg, 0.92), x: (width - w) / 2, y: (height - h) / 2, w, h });
      } finally {
        canvas.width = canvas.height = 0;
      }
    }
    return {
      blob: new Blob([await presentation.write({ outputType: 'arraybuffer', compression: true })], { type: pptxType }),
      filename: name + '.pptx',
    };
  }

  async function convertPdf(file, name, settings, report) {
    const task = await openPdf(file);
    try {
      const pdf = await task.promise;
      if (!pdf.numPages) throw new Error('PDF 中没有页面。');
      if (settings.target === 'images') return await exportImages(pdf, name, settings, report);
      if (settings.target === 'docx') return await exportDocx(pdf, name, settings, report);
      return await exportSlides(pdf, name, report);
    } catch (error) {
      if (error.name === 'PasswordException') throw new Error('请先解除 PDF 的密码保护。');
      if (error.name === 'InvalidPDFException') throw new Error('无法读取 PDF，请检查文件是否完整。');
      throw error;
    } finally {
      await task.destroy();
    }
  }

  async function exportWordPdf(file, name, report) {
    if (!window.PDFLib) throw new Error('PDF 组件加载失败，请重新打开页面。');
    wordReader ??= loadScript('node_modules/jszip/dist/jszip.min.js')
      .then(() => loadScript('node_modules/docx-preview/dist/docx-preview.min.js'))
      .then(() => window.docx);
    const [reader] = await Promise.all([wordReader, loadScript('node_modules/html2canvas/dist/html2canvas.min.js')]);
    report('正在解析 Word 排版…');
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-same-origin');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.className = 'conversion-frame';
    frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data: blob:; frame-src 'self' about:">
      <style>html,body{margin:0;padding:0;background:white;overflow-x:visible}section.docx{box-shadow:none!important;margin:0}</style>
      </head><body><main></main></body></html>`;
    const loaded = new Promise(resolve => frame.addEventListener('load', resolve, { once: true }));
    document.body.append(frame);
    try {
      await loaded;
      const document = frame.contentDocument;
      const main = document.querySelector('main');
      try {
        await reader.renderAsync(await file.arrayBuffer(), main, document.head, {
          breakPages: true,
          useBase64URL: true,
          inWrapper: false,
          renderAltChunks: false,
        });
      } catch {
        throw new Error('无法读取 Word 文件。请选择未加密的 .docx 文档。');
      }
      await document.fonts.ready;
      await Promise.all([...main.querySelectorAll('img')].map(image => image.decode().catch(() => {})));
      const sheets = [...main.querySelectorAll('section.docx')];
      if (!sheets.length) throw new Error('Word 文档没有可转换的页面。');

      const output = await window.PDFLib.PDFDocument.create();
      let pages = 0;
      for (const sheet of sheets) {
        const bounds = sheet.getBoundingClientRect();
        const pageWidth = Math.ceil(bounds.width);
        const pageHeight = Math.round(Number.parseFloat(getComputedStyle(sheet).minHeight)) || Math.ceil(bounds.height);
        if (pageWidth <= 0 || pageHeight <= 0) continue;
        const contentHeight = Math.max(pageHeight, Math.ceil(bounds.height), sheet.scrollHeight);
        for (let top = 0; top < contentHeight - 1; top += pageHeight) {
          report('正在生成第 ' + (++pages) + ' 页 PDF…');
          const height = Math.min(pageHeight, contentHeight - top);
          const canvas = await window.html2canvas(sheet, {
            x: 0, y: top, width: pageWidth, height,
            scale: fitScale(pageWidth, height, 1.6),
            backgroundColor: '#ffffff',
            logging: false,
          });
          try {
            const image = await output.embedJpg(await (await encode(canvas, jpeg)).arrayBuffer());
            const page = output.addPage([pageWidth * .75, pageHeight * .75]);
            page.drawImage(image, { x: 0, y: (pageHeight - height) * .75, width: pageWidth * .75, height: height * .75 });
          } finally {
            canvas.width = canvas.height = 0;
          }
        }
      }
      if (!pages) throw new Error('Word 文档没有可转换的页面。');
      return { blob: new Blob([await output.save()], { type: pdfType }), filename: name + '.pdf' };
    } finally {
      frame.remove();
    }
  }

  async function convert(files, settings, report) {
    const name = files[0].name.replace(/\.[^.]+$/, '');
    if (settings.source === 'pdf') return convertPdf(files[0], name, settings, report);
    if (settings.source === 'docx') return exportWordPdf(files[0], name, report);
    if (!window.PDFLib) throw new Error('PDF 组件加载失败，请重新打开页面。');
    const output = await window.PDFLib.PDFDocument.create();
    for (const [index, file] of files.entries()) {
      report('正在转换第 ' + (index + 1) + ' / ' + files.length + ' 张图片…');
      await appendImage(output, file);
    }
    return { blob: new Blob([await output.save()], { type: pdfType }), filename: files.length > 1 ? '图片文档.pdf' : name + '.pdf' };
  }

  return { convert };
})();

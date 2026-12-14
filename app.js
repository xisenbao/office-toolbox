'use strict';

const categoryLinks = [...document.querySelectorAll('.category-nav a')];
const catalog = document.getElementById('tool-catalog');
const categories = [...catalog.querySelectorAll('[data-category]')];
const toolCards = [...catalog.querySelectorAll('[data-tool]')];
const pageTitle = document.getElementById('page-title');
const categoryBack = document.getElementById('category-back');

function openRoute() {
  const hash = location.hash === '#images-to-pdf' ? '#convert-formats' : location.hash;
  const tool = toolCards.find(card => card.hash === hash);
  const category = tool ? '#' + tool.closest('[data-category]').dataset.category : hash;
  const categoryLink = categoryLinks.find(link => link.hash === category) ?? categoryLinks[0];
  const all = categoryLink === categoryLinks[0];
  const categoryName = categoryLink.lastChild.textContent.trim();
  const title = tool ? tool.querySelector('strong').textContent : categoryName;

  for (const link of categoryLinks) {
    if (link === categoryLink) link.setAttribute('aria-current', tool ? 'location' : 'page');
    else link.removeAttribute('aria-current');
  }
  for (const section of categories) {
    section.hidden = !all && '#' + section.dataset.category !== categoryLink.hash;
  }
  for (const card of toolCards) {
    document.getElementById(card.dataset.tool).hidden = card !== tool;
  }
  catalog.hidden = Boolean(tool);
  categoryBack.hidden = !tool;
  categoryBack.href = categoryLink.hash;
  categoryBack.lastElementChild.textContent = categoryName;
  pageTitle.textContent = title;
  document.title = tool || !all ? title + ' · 案头工具箱' : '案头工具箱';
}

window.addEventListener('hashchange', () => {
  openRoute();
  window.scrollTo(0, 0);
  pageTitle.focus({ preventScroll: true });
});
openRoute();

function cleanText(text, trimLines, collapseSpaces, blankLines) {
  const lines = text.replace(/\r\n?|\u2028|\u2029/g, '\n').split('\n').map((line) => {
    if (trimLines) line = line.trim();
    if (collapseSpaces) line = line.replace(/[\t\p{Zs}]{2,}/gu, ' ');
    return line;
  });

  if (blankLines === 'keep') return lines.join('\n');
  if (blankLines === 'remove') return lines.filter((line) => line.trim()).join('\n');

  const paragraphs = [];
  let paragraph = [];
  for (const line of lines) {
    if (line.trim()) {
      paragraph.push(line);
    } else if (paragraph.length) {
      paragraphs.push(paragraph.join('\n'));
      paragraph = [];
    }
  }
  if (paragraph.length) paragraphs.push(paragraph.join('\n'));
  return paragraphs.join('\n\n');
}

const source = document.getElementById('source-text');
const result = document.getElementById('result-text');
const trimLines = document.getElementById('trim-lines');
const collapseSpaces = document.getElementById('collapse-spaces');
const blankLines = document.getElementById('blank-lines');
const copyText = document.getElementById('copy-text');
const clearText = document.getElementById('clear-text');
const textStatus = document.getElementById('text-status');

function refreshText() {
  result.value = cleanText(source.value, trimLines.checked, collapseSpaces.checked, blankLines.value);
  clearText.disabled = !source.value;
  copyText.disabled = !result.value;
  textStatus.textContent = source.value && !result.value ? '没有可复制的文字' : '';
}

source.addEventListener('input', refreshText);
document.querySelector('.options').addEventListener('change', refreshText);
clearText.addEventListener('click', () => {
  source.value = '';
  refreshText();
  source.focus();
});
async function copyTextField(field, button, fallbackPanel) {
  const value = field.value;
  try {
    await navigator.clipboard.writeText(value);
    return field.value === value ? true : undefined;
  } catch {
    if (field.value !== value) return undefined;
    if (fallbackPanel) fallbackPanel.hidden = false;
    field.focus();
    field.select();
    try {
      if (!document.execCommand('copy')) return false;
      button.focus();
      if (fallbackPanel) fallbackPanel.hidden = true;
      return true;
    } catch {
      return false;
    }
  }
}

copyText.addEventListener('click', async () => {
  const copied = await copyTextField(result, copyText);
  if (copied !== undefined) textStatus.textContent = copied ? '已复制' : '已选中结果，可按 Ctrl+C 复制';
});
refreshText();

const imageStatusFor = panel => (message, error = false) => {
  const status = panel.querySelector('.image-status');
  status.textContent = message;
  status.classList.toggle('error', error);
};

async function openLocalImage(file) {
  if (!/\.(png|jpe?g|webp|bmp)$/i.test(file.name)) throw new Error('请选择 JPG、PNG、WebP 或 BMP 图片。');
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    return image;
  } catch {
    throw new Error('无法读取这张图片。');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function attachImagePicker(panel, onImage, unavailable = () => false) {
  const setStatus = imageStatusFor(panel);
  const slot = panel.querySelector('.wm-picker');
  slot.append(document.getElementById('wm-image-picker').content.cloneNode(true));
  const upload = slot.querySelector('.upload');
  const input = slot.querySelector('input');
  const button = slot.querySelector('button');
  let loading = false;

  function refresh() {
    button.disabled = loading || unavailable();
  }

  async function choose(files) {
    if (loading || unavailable() || !files.length) return;
    if (files.length !== 1) {
      setStatus('请一次选择一张图片。', true);
      return;
    }
    const file = files[0];
    loading = true;
    refresh();
    try {
      const image = await openLocalImage(file);
      onImage(image, file.name);
      upload.classList.add('wm-upload-loaded');
      upload.querySelector('.upload-prompt').textContent = file.name;
      button.textContent = '更换图片';
    } catch (error) {
      setStatus(error.message, true);
    } finally {
      loading = false;
      refresh();
    }
  }

  button.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    choose(input.files);
    input.value = '';
  });
  upload.addEventListener('dragover', event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = button.disabled ? 'none' : 'copy';
    upload.classList.toggle('drag-over', !button.disabled);
  });
  upload.addEventListener('dragleave', event => {
    if (!upload.contains(event.relatedTarget)) upload.classList.remove('drag-over');
  });
  upload.addEventListener('drop', event => {
    event.preventDefault();
    upload.classList.remove('drag-over');
    choose(event.dataTransfer.files);
  });
  return { refresh, get loading() { return loading; } };
}

function setPreviewSize(canvas, image) {
  const scale = Math.min(1, 1100 / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.style.setProperty('--preview-width', Math.max(1, Math.min(image.width, 470 * image.width / image.height)) + 'px');
}

async function appendPdf(output, file) {
  const { PDFDocument, EncryptedPDFError } = window.PDFLib;
  try {
    const document = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
    if (!document.getPageCount()) throw new Error('Empty PDF');
    const pages = await output.copyPages(document, document.getPageIndices());
    for (const page of pages) output.addPage(page);
  } catch (error) {
    const reason = error instanceof EncryptedPDFError ? '需要先解除 PDF 密码保护' : '无法读取 PDF';
    throw new Error(file.name + '：' + reason);
  }
}

async function appendImage(output, file) {
  const url = URL.createObjectURL(file);
  const canvas = document.createElement('canvas');
  try {
    const image = new Image();
    image.src = url;
    await image.decode();

    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext('2d').drawImage(image, 0, 0);
    const jpeg = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name);
    const encoded = await new Promise((resolve) => canvas.toBlob(resolve, jpeg ? 'image/jpeg' : 'image/png', 0.96));
    if (!encoded) throw new Error('Image encoding failed');
    const bytes = await encoded.arrayBuffer();
    const embedded = jpeg ? await output.embedJpg(bytes) : await output.embedPng(bytes);

    const portrait = window.PDFLib.PageSizes.A4;
    const page = output.addPage(embedded.width > embedded.height ? [...portrait].reverse() : portrait);
    const margin = 24;
    const { width, height } = embedded.scaleToFit(page.getWidth() - margin * 2, page.getHeight() - margin * 2);
    page.drawImage(embedded, {
      x: (page.getWidth() - width) / 2,
      y: (page.getHeight() - height) / 2,
      width,
      height,
    });
  } catch {
    throw new Error(file.name + '：无法读取或转换图片');
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    URL.revokeObjectURL(url);
  }
}

function downloadFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function formatSize(bytes) {
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  if (bytes >= 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return bytes + ' B';
}

function initFileTool(id, config) {
  const panel = document.getElementById(id);
  panel.append(document.getElementById('file-tool').content.cloneNode(true));
  const upload = panel.querySelector('.upload');
  const input = panel.querySelector('.file-input');
  const select = panel.querySelector('.add-files');
  const list = panel.querySelector('.file-list');
  const status = panel.querySelector('.file-status');
  const clear = panel.querySelector('.clear-files');
  const exportButton = panel.querySelector('.export');
  if (config.options) panel.querySelector('.panel-footer').before(config.options);
  const files = [];
  let busy = false;

  panel.querySelector('.upload-prompt').textContent = config.prompt;
  panel.querySelector('.upload-formats').textContent = config.formats;
  input.accept = config.accept;
  exportButton.textContent = config.action;

  function setStatus(message, error = false) {
    status.textContent = message;
    status.classList.toggle('error', error);
  }

  function update() {
    list.hidden = !files.length;
    select.disabled = busy;
    clear.disabled = busy || !files.length;
    exportButton.disabled = busy || files.length < config.minimum;
    config.update?.(files, busy);
    list.replaceChildren(...files.map((file, index) => {
      const row = document.createElement('li');
      const label = document.createElement('div');
      const name = document.createElement('span');
      const size = document.createElement('small');
      const buttons = document.createElement('div');
      label.className = 'file-label';
      name.textContent = file.name;
      size.textContent = formatSize(file.size);
      label.append(name, size);
      buttons.className = 'file-actions';

      for (const [action, title, symbol, disabled] of [
        ['up', '上移', '↑', index === 0],
        ['down', '下移', '↓', index === files.length - 1],
        ['remove', '移除', '×', false],
      ]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = symbol;
        button.title = title;
        button.setAttribute('aria-label', title + ' ' + file.name);
        button.dataset.action = action;
        button.dataset.index = index;
        button.disabled = busy || disabled;
        buttons.append(button);
      }

      row.append(label, buttons);
      return row;
    }));
  }

  function showFileCount() {
    if (files.length && files.length < config.minimum) {
      setStatus('请至少选择 ' + config.minimum + ' 个文件');
    } else {
      setStatus(files.length ? '已选 ' + files.length + ' 个文件' : '');
    }
  }

  function addFiles(selected) {
    if (busy || !selected.length) return;
    const rejected = [];
    let selectionError = '';
    for (const file of selected) {
      if (!config.extension.test(file.name)) {
        rejected.push(file.name);
        continue;
      }
      const reason = config.validate?.(file, files);
      if (reason) selectionError = reason;
      else files.push(file);
    }
    update();
    if (selectionError) {
      setStatus(selectionError, true);
    } else if (rejected.length) {
      setStatus('不支持的文件：' + rejected.join('、'), true);
    } else {
      showFileCount();
    }
  }

  select.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    addFiles(input.files);
    input.value = '';
  });

  panel.addEventListener('dragover', (event) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
    if (!busy) upload.classList.add('drag-over');
  });
  panel.addEventListener('dragleave', (event) => {
    if (!panel.contains(event.relatedTarget)) upload.classList.remove('drag-over');
  });
  panel.addEventListener('drop', (event) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    upload.classList.remove('drag-over');
    addFiles(event.dataTransfer.files);
  });

  list.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || busy) return;
    const { action, index } = button.dataset;
    let focusIndex = Number(index);
    if (action === 'remove') {
      files.splice(focusIndex, 1);
      focusIndex = Math.min(focusIndex, files.length - 1);
    } else {
      const other = focusIndex + (action === 'up' ? -1 : 1);
      [files[focusIndex], files[other]] = [files[other], files[focusIndex]];
      focusIndex = other;
    }
    update();
    showFileCount();
    const row = list.children[focusIndex];
    const next = row?.querySelector('[data-action="' + action + '"]:enabled') || row?.querySelector('button:enabled') || select;
    next.focus();
  });

  clear.addEventListener('click', () => {
    files.length = 0;
    update();
    showFileCount();
    select.focus();
  });

  exportButton.addEventListener('click', async () => {
    if (busy || files.length < config.minimum) return;
    if (!window.PDFLib && !config.convert) {
      setStatus('PDF 组件加载失败，请重新打开页面', true);
      return;
    }
    busy = true;
    update();
    try {
      if (config.convert) {
        const result = await config.convert(files, setStatus);
        downloadFile(result.blob, result.filename);
        setStatus(result.message || '转换完成。');
        return;
      }
      const output = await window.PDFLib.PDFDocument.create();
      for (const [index, file] of files.entries()) {
        setStatus('正在处理 ' + (index + 1) + ' / ' + files.length);
        await config.append(output, file);
      }
      setStatus('正在生成 PDF…');
      downloadFile(new Blob([await output.save()], { type: 'application/pdf' }), config.filename);
      setStatus('已生成 ' + output.getPageCount() + ' 页 PDF');
    } catch (error) {
      setStatus(error.message || '转换失败。', true);
    } finally {
      busy = false;
      update();
    }
  });
  update();
}

initFileTool('merge-panel', {
  prompt: '把 PDF 拖到这里',
  formats: '至少选择两份 PDF，可在添加后调整顺序',
  accept: '.pdf,application/pdf',
  extension: /\.pdf$/i,
  minimum: 2,
  action: '合并并下载',
  filename: '合并文档.pdf',
  append: appendPdf,
});

window.addEventListener('dragover', (event) => {
  if (event.dataTransfer.types.includes('Files')) event.preventDefault();
});
window.addEventListener('drop', (event) => {
  if (event.dataTransfer.types.includes('Files')) event.preventDefault();
});

  function fileKind(file) {
    if (!file) return '';
    if (/\.pdf$/i.test(file.name)) return 'pdf';
    if (/\.docx$/i.test(file.name)) return 'docx';
    if (/\.(jpe?g|png|webp|bmp)$/i.test(file.name)) return 'image';
    return '';
  }

  function initConverter() {
    const options = document.getElementById('conversion-options').content.firstElementChild.cloneNode(true);
    const target = options.querySelector('#conversion-target');
    const sourceLabel = options.querySelector('#conversion-source');
    const imageOptions = options.querySelector('#conversion-image-options');
    const docxOptions = options.querySelector('#conversion-docx-options');
    const hint = options.querySelector('#conversion-hint');
    const targets = {
      pdf: [['images', '图片（PNG / JPG）'], ['docx', 'Word（.docx）'], ['pptx', 'PowerPoint（.pptx）']],
      image: [['pdf', 'PDF']],
      docx: [['pdf', 'PDF']],
    };
    const sourceNames = { pdf: 'PDF', image: '图片', docx: 'Word（.docx）' };
    let source = '';

    function updateOptions() {
      imageOptions.hidden = target.value !== 'images';
      docxOptions.hidden = target.value !== 'docx';
      const notes = {
        images: '逐页导出时，多页图片会打包成 ZIP。',
        docx: '可提取文字供编辑，或用整页图片保留版面。',
        pptx: '每个 PDF 页面生成一张幻灯片，页面内容作为图片插入。',
        pdf: source === 'docx' ? '按 Word 页面渲染为 PDF，页面内容作为图片保留。' : '每张图片占一页 A4，可调整图片顺序。',
      };
      hint.textContent = notes[target.value] || '';
    }

    initFileTool('converter-panel', {
      prompt: '把要转换的文件拖到这里',
      formats: '支持 PDF、Word（.docx）和 JPG、PNG、WebP、BMP 图片',
      accept: '.pdf,.docx,.jpg,.jpeg,.png,.webp,.bmp',
      extension: /\.(pdf|docx|jpe?g|png|webp|bmp)$/i,
      minimum: 1,
      action: '转换并下载',
      options,
      validate(file, files) {
        const next = fileKind(file);
        if (!files.length || (next === 'image' && fileKind(files[0]) === 'image')) return '';
        return '一次可转换一份 PDF、一份 Word 或多张图片。请先清空当前文件。';
      },
      update(files, busy) {
        const next = fileKind(files[0]);
        options.hidden = !next;
        options.disabled = busy;
        if (source !== next) {
          source = next;
          sourceLabel.textContent = sourceNames[source] || '';
          target.replaceChildren(...(targets[source] || []).map(([value, label]) => new Option(label, value)));
        }
        updateOptions();
      },
      convert(files, report) {
        const read = id => options.querySelector('#conversion-' + id).value;
        return formatConverter.convert(files, {
          source,
          target: target.value,
          imageLayout: read('image-layout'),
          imageFormat: read('image-format'),
          dpi: Number(read('dpi')),
          wordMode: read('word-mode'),
        }, report);
      },
    });

    target.addEventListener('change', updateOptions);
  }

  initConverter();

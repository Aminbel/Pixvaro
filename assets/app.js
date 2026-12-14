(() => {
  const $ = s => document.querySelector(s);

  const INPUT_FORMATS = {
    any:  { label: 'ANY',  mime: null,            exts: ['jpg','jpeg','png','webp','gif','avif','bmp','svg','ico'], accept: 'image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp,image/svg+xml,image/x-icon,image/vnd.microsoft.icon,.jpg,.jpeg,.png,.webp,.gif,.avif,.bmp,.svg,.ico' },
    jpeg: { label: 'JPG',  mime: 'image/jpeg',    exts: ['jpg','jpeg'], accept: 'image/jpeg,.jpg,.jpeg' },
    png:  { label: 'PNG',  mime: 'image/png',     exts: ['png'],        accept: 'image/png,.png' },
    webp: { label: 'WebP', mime: 'image/webp',    exts: ['webp'],       accept: 'image/webp,.webp' },
    gif:  { label: 'GIF',  mime: 'image/gif',     exts: ['gif'],        accept: 'image/gif,.gif' },
    avif: { label: 'AVIF', mime: 'image/avif',    exts: ['avif'],       accept: 'image/avif,.avif' },
    bmp:  { label: 'BMP',  mime: 'image/bmp',     exts: ['bmp'],        accept: 'image/bmp,.bmp' },
    svg:  { label: 'SVG',  mime: 'image/svg+xml', exts: ['svg'],        accept: 'image/svg+xml,.svg' },
    ico:  { label: 'ICO',  mime: 'image/x-icon',  exts: ['ico'],        accept: 'image/x-icon,image/vnd.microsoft.icon,.ico' }
  };

  const OUTPUT_FORMATS = {
    png:  { label: 'PNG',  mime: 'image/png',     ext: 'png',  lossy: false, opaque: false, icon: false, title: 'Every detail, preserved.',       desc: 'Lossless PNG encoding retains crisp image detail and full transparency.' },
    jpeg: { label: 'JPG',  mime: 'image/jpeg',    ext: 'jpg',  lossy: true,  opaque: true,  icon: false, title: 'Lightweight & universal.',       desc: 'High-quality JPG output shrinks file size for fast sharing and web uploads.' },
    webp: { label: 'WebP', mime: 'image/webp',    ext: 'webp', lossy: true,  opaque: false, icon: false, title: 'Modern web compression.',        desc: 'Smaller files than PNG and JPG while keeping transparency and sharp detail.' },
    bmp:  { label: 'BMP',  mime: 'image/bmp',     ext: 'bmp',  lossy: false, opaque: true,  icon: false, title: 'Uncompressed 24-bit bitmap.',    desc: 'Standards-compliant Windows BMP with zero compression artifacts.' },
    ico:  { label: 'ICO',  mime: 'image/x-icon',  ext: 'ico',  lossy: false, opaque: false, icon: true,  title: 'Ready-to-use favicon & icon.',   desc: 'Crisp square ICO with transparency preserved, scaled cleanly to your chosen size.' }
  };

  const MIME_TO_KEY = {
    'image/jpeg': 'jpeg',
    'image/jpg': 'jpeg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/avif': 'avif',
    'image/bmp': 'bmp',
    'image/x-ms-bmp': 'bmp',
    'image/svg+xml': 'svg',
    'image/x-icon': 'ico',
    'image/vnd.microsoft.icon': 'ico'
  };

  const EXT_TO_KEY = {
    jpg: 'jpeg', jpeg: 'jpeg', png: 'png', webp: 'webp',
    gif: 'gif', avif: 'avif', bmp: 'bmp', svg: 'svg', ico: 'ico'
  };

  const sourceSelect = $('#source-format');
  const targetSelect = $('#target-format');
  if (!sourceSelect || !targetSelect) return;

  let items = [];
  let sourceFormat = sourceSelect.value || 'any';
  let format = targetSelect.value || 'png';
  let quality = 0.92;
  let fillColor = '#ffffff';
  let icoSize = 256;
  let busy = false;

  const urls = new Set();
  const objectURL = b => { const u = URL.createObjectURL(b); urls.add(u); return u; };
  const revoke = u => { if (u) { URL.revokeObjectURL(u); urls.delete(u); } };
  const size = n => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`;

  function detectFileKey(file) {
    if (file.type && MIME_TO_KEY[file.type.toLowerCase()]) return MIME_TO_KEY[file.type.toLowerCase()];
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    return EXT_TO_KEY[ext] || null;
  }

  function downloadBlob(blob, name) {
    const url = objectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.style.display = 'none';
    document.body.append(link);
    link.click();
    setTimeout(() => { link.remove(); revoke(url); }, 60000);
  }

  function resetResults() {
    for (const x of items) {
      revoke(x.resultURL);
      x.resultURL = null;
      x.downloadURL = null;
      x.blob = null;
      x.error = null;
    }
    render();
  }

  function syncOptionPanels() {
    const out = OUTPUT_FORMATS[format] || OUTPUT_FORMATS.png;
    const infoEl = $('#format-info');
    if (infoEl) {
      const strong = infoEl.querySelector('strong');
      const p = infoEl.querySelector('p');
      if (strong) strong.textContent = out.title;
      if (p) p.textContent = out.desc;
    }

    const qWrap = $('#quality-control');
    if (qWrap) qWrap.hidden = !out.lossy;

    const bgWrap = $('#bg-control');
    if (bgWrap) bgWrap.hidden = !out.opaque;

    const icoWrap = $('#ico-control');
    if (icoWrap) icoWrap.hidden = !out.icon;

    const dimEl = $('#dimensions-value');
    if (dimEl) {
      dimEl.innerHTML = out.icon ? `${icoSize} × ${icoSize} px <span>✓</span>` : 'Keep original <span>✓</span>';
    }

    const inputEl = $('#input');
    if (inputEl) {
      inputEl.accept = (INPUT_FORMATS[sourceFormat] || INPUT_FORMATS.any).accept;
    }

    const swapBtn = $('#swap-formats');
    if (swapBtn) {
      const canSwap = sourceFormat === 'any' || Boolean(OUTPUT_FORMATS[sourceFormat]);
      swapBtn.classList.toggle('one-way', !canSwap);
      const srcLabel = (INPUT_FORMATS[sourceFormat] || INPUT_FORMATS.any).label;
      const dstLabel = (OUTPUT_FORMATS[format] || OUTPUT_FORMATS.png).label;
      swapBtn.title = canSwap
        ? (sourceFormat === 'any' ? `Switch to ${dstLabel} → ${format === 'png' ? 'JPG' : 'PNG'}` : `Swap ${srcLabel} ↔ ${dstLabel}`)
        : `${srcLabel} is input-only (cannot export to ${srcLabel})`;
      swapBtn.setAttribute('aria-label', swapBtn.title);
    }
  }

  function showSwapHint(text) {
    const el = $('#swap-hint');
    if (el) el.textContent = text || '';
  }

  function render() {
    $('.conversion-route').classList.toggle('processing', busy);
    $('#count').textContent = items.length;
    $('#clear').hidden = !items.length;
    $('#clear').disabled = busy;
    $('#convert').disabled = !items.length || busy;
    const outLabel = (OUTPUT_FORMATS[format] || OUTPUT_FORMATS.png).label;
    $('#convert').innerHTML = busy
      ? 'Converting…'
      : `Convert ${items.length === 1 ? 'image' : 'images'} to ${outLabel} <span>→</span>`;
    $('#dropzone').classList.toggle('compact', items.length > 0);
    $('#download-all').hidden = items.filter(x => x.blob).length < 2;
    $('#download-all').disabled = busy;

    const list = $('#file-list');
    list.replaceChildren();
    for (const x of items) {
      const row = document.createElement('div');
      row.className = 'file-row';

      const img = document.createElement('img');
      img.onerror = async () => {
        img.onerror = null;
        try { img.src = await readImageData(x.file); } catch { img.alt = 'Preview unavailable'; }
      };
      img.src = x.preview;
      img.alt = '';
      img.className = 'thumbnail';

      const detail = document.createElement('div');
      detail.className = 'file-detail';

      const name = document.createElement('span');
      name.className = 'file-name';
      name.textContent = x.file.name;
      name.title = x.file.name;

      const meta = document.createElement('span');
      meta.className = 'file-meta';
      meta.textContent = x.error || `${size(x.file.size)}${x.width ? ` · ${x.width} × ${x.height}` : ''}${x.blob ? ` → ${size(x.blob.size)} · ${outLabel} ready` : ''}`;
      detail.append(name, meta);
      row.append(img, detail);

      if (x.blob) {
        const link = document.createElement('a');
        link.className = 'row-button';
        link.textContent = 'Download ↓';
        link.setAttribute('aria-label', `Download ${x.name}`);
        link.href = x.downloadURL;
        link.download = x.name;
        row.append(link);
      }

      const remove = document.createElement('button');
      remove.className = 'remove';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `Remove ${x.file.name}`);
      remove.disabled = busy;
      remove.onclick = () => {
        items = items.filter(i => i !== x);
        revoke(x.preview);
        revoke(x.resultURL);
        render();
      };
      row.append(remove);
      list.append(row);
    }
  }

  function animateSwap() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    document.querySelectorAll('.route-card').forEach((card, i) =>
      card.animate(
        [
          { transform: 'translateX(0) scale(1)', opacity: 1 },
          { transform: `translateX(${i ? -14 : 14}px) scale(0.97)`, opacity: 0.55 },
          { transform: 'translateX(0) scale(1)', opacity: 1 }
        ],
        { duration: 320, easing: 'cubic-bezier(.22,.8,.3,1)' }
      )
    );
    const swapSvg = $('#swap-formats svg');
    if (swapSvg) {
      swapSvg.animate(
        [
          { transform: 'scaleX(1)' },
          { transform: 'scaleX(-1)' },
          { transform: 'scaleX(1)' }
        ],
        { duration: 320, easing: 'ease-in-out' }
      );
    }
  }

  function setSource(nextSource, allowAutoTarget = true) {
    if (busy) return;
    if (nextSource !== 'any' && items.some(x => x.key !== nextSource)) {
      $('#message').textContent = 'Switch source to "Any" or clear current images to filter by one format.';
      sourceSelect.value = sourceFormat;
      return;
    }
    const changed = nextSource !== sourceFormat;
    sourceFormat = nextSource;
    if (allowAutoTarget && sourceFormat === format) {
      format = sourceFormat === 'png' ? 'jpeg' : 'png';
    }
    if (changed) animateSwap();
    sourceSelect.value = sourceFormat;
    targetSelect.value = format;
    syncOptionPanels();
    showSwapHint('');
    $('#message').textContent = '';
    resetResults();
  }

  function setTarget(nextTarget) {
    if (busy) return;
    const changed = nextTarget !== format;
    format = nextTarget;
    if (sourceFormat === format) {
      if (items.length) {
        sourceFormat = 'any';
      } else {
        sourceFormat = format === 'png' ? 'jpeg' : 'png';
      }
    }
    if (changed) animateSwap();
    sourceSelect.value = sourceFormat;
    targetSelect.value = format;
    syncOptionPanels();
    showSwapHint('');
    $('#message').textContent = '';
    resetResults();
  }

  function swapFormats() {
    if (busy) return;
    if (items.length) {
      showSwapHint('Clear your loaded images first to swap direction.');
      return;
    }
    if (sourceFormat === 'any') {
      const prevTarget = format;
      sourceFormat = prevTarget;
      format = prevTarget === 'png' ? 'jpeg' : 'png';
      animateSwap();
      sourceSelect.value = sourceFormat;
      targetSelect.value = format;
      syncOptionPanels();
      showSwapHint('');
      $('#message').textContent = '';
      resetResults();
      return;
    }
    if (!OUTPUT_FORMATS[sourceFormat]) {
      const srcLabel = INPUT_FORMATS[sourceFormat].label;
      showSwapHint(`${srcLabel} is input-only and cannot be set as the output format.`);
      const btn = $('#swap-formats');
      if (btn && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        btn.animate(
          [{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }],
          { duration: 240 }
        );
      }
      return;
    }
    const prevSource = sourceFormat;
    const prevTarget = format;
    sourceFormat = prevTarget;
    format = prevSource;
    animateSwap();
    sourceSelect.value = sourceFormat;
    targetSelect.value = format;
    syncOptionPanels();
    showSwapHint('');
    $('#message').textContent = '';
    resetResults();
  }

  function addFiles(files) {
    if (busy) return;
    const errors = [];
    for (const file of files) {
      const key = detectFileKey(file);
      if (!key) {
        errors.push(`${file.name}: supported formats are JPG, PNG, WebP, GIF, AVIF, BMP, SVG, and ICO.`);
        continue;
      }
      if (!items.length && sourceFormat !== 'any' && key !== sourceFormat) {
        sourceFormat = key;
        if (sourceFormat === format) format = sourceFormat === 'png' ? 'jpeg' : 'png';
        sourceSelect.value = sourceFormat;
        targetSelect.value = format;
        syncOptionPanels();
      } else if (items.length && sourceFormat !== 'any' && key !== sourceFormat) {
        sourceFormat = 'any';
        sourceSelect.value = 'any';
        syncOptionPanels();
      }
      if (file.size > 25 * 1024 * 1024) {
        errors.push(`${file.name}: exceeds the 25 MB limit.`);
        continue;
      }
      if (items.length >= 50) {
        errors.push('Choose up to 50 images in one batch.');
        break;
      }
      if (items.some(x => x.file.name === file.name && x.file.size === file.size && x.file.lastModified === file.lastModified)) continue;
      items.push({ file, key, preview: objectURL(file) });
    }
    $('#message').textContent = errors.join(' ');
    render();
  }

  function readImageData(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('The browser could not read this file. Please select it again.'));
      reader.onabort = () => reject(new Error('Reading the file was interrupted.'));
      reader.readAsDataURL(file);
    });
  }

  async function decodeSVG(file) {
    let text = await file.text();
    const parser = new DOMParser();
    const doc = parser.parseFromString(text, 'image/svg+xml');
    const svgEl = doc.documentElement;
    if (!svgEl || svgEl.nodeName.toLowerCase() !== 'svg') {
      throw new Error('Could not parse this SVG file.');
    }
    let w = parseFloat(svgEl.getAttribute('width')) || 0;
    let h = parseFloat(svgEl.getAttribute('height')) || 0;
    const vb = (svgEl.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
    if ((!w || !h) && vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
      w = vb[2];
      h = vb[3];
    }
    if (!w || !h) { w = 1024; h = 1024; }
    // Ensure small vector icons export cleanly at high resolution (min 512px longest side)
    const longest = Math.max(w, h);
    if (longest < 512) {
      const factor = 512 / longest;
      w = Math.round(w * factor);
      h = Math.round(h * factor);
    }
    svgEl.setAttribute('width', String(Math.round(w)));
    svgEl.setAttribute('height', String(Math.round(h)));
    const serialized = new XMLSerializer().serializeToString(svgEl);
    const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        img.onload = img.onerror = null;
        resolve({ image: img, width: Math.round(w), height: Math.round(h), release: () => { img.src = ''; URL.revokeObjectURL(url); } });
      };
      img.onerror = () => {
        img.onload = img.onerror = null;
        URL.revokeObjectURL(url);
        reject(new Error('Your browser could not render this SVG file.'));
      };
      img.src = url;
    });
  }

  async function decode(file, key) {
    if (!file.size) throw new Error('This file is empty. Please choose a valid image.');
    if (key === 'svg') return decodeSVG(file);
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file);
        return { image: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
      } catch {}
    }
    const data = await readImageData(file);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        img.onload = img.onerror = null;
        resolve({ image: img, width: img.naturalWidth, height: img.naturalHeight, release: () => { img.src = ''; } });
      };
      img.onerror = () => {
        img.onload = img.onerror = null;
        reject(new Error('Your browser could not decode this image file.'));
      };
      img.src = data;
    });
  }

  // Standards-compliant 24-bit uncompressed Windows BMP encoder
  function encodeBMP(canvas) {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d');
    const rgba = ctx.getImageData(0, 0, w, h).data;
    const rowStride = (w * 3 + 3) & ~3;
    const pixelDataSize = rowStride * h;
    const fileSize = 54 + pixelDataSize;
    const buf = new ArrayBuffer(fileSize);
    const view = new DataView(buf);
    const bytes = new Uint8Array(buf);

    // BITMAPFILEHEADER
    view.setUint8(0, 0x42); view.setUint8(1, 0x4D); // 'BM'
    view.setUint32(2, fileSize, true);
    view.setUint32(10, 54, true);
    // BITMAPINFOHEADER
    view.setUint32(14, 40, true);
    view.setInt32(18, w, true);
    view.setInt32(22, h, true); // positive = bottom-up
    view.setUint16(26, 1, true);
    view.setUint16(28, 24, true);
    view.setUint32(34, pixelDataSize, true);
    view.setInt32(38, 2835, true);
    view.setInt32(42, 2835, true);

    for (let y = 0; y < h; y++) {
      const srcY = h - 1 - y;
      let dst = 54 + y * rowStride;
      let src = srcY * w * 4;
      for (let x = 0; x < w; x++) {
        bytes[dst++] = rgba[src + 2]; // B
        bytes[dst++] = rgba[src + 1]; // G
        bytes[dst++] = rgba[src];     // R
        src += 4;
      }
    }
    return new Blob([buf], { type: 'image/bmp' });
  }

  // Standards-compliant PNG-wrapped ICO encoder (supports up to 256x256 with transparency)
  async function encodeICO(image, srcW, srcH, targetSize) {
    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is unavailable in this browser.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const scale = Math.min(targetSize / srcW, targetSize / srcH);
    const dw = Math.max(1, Math.round(srcW * scale));
    const dh = Math.max(1, Math.round(srcH * scale));
    const dx = Math.floor((targetSize - dw) / 2);
    const dy = Math.floor((targetSize - dh) / 2);
    ctx.drawImage(image, dx, dy, dw, dh);

    const pngBlob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    canvas.width = canvas.height = 1;
    if (!pngBlob) throw new Error('Failed to encode ICO icon.');
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

    const icoBuf = new ArrayBuffer(22 + pngBytes.length);
    const view = new DataView(icoBuf);
    const out = new Uint8Array(icoBuf);
    // ICONDIR
    view.setUint16(0, 0, true);
    view.setUint16(2, 1, true); // 1 = ICO
    view.setUint16(4, 1, true); // 1 image
    // ICONDIRENTRY
    const dimByte = targetSize >= 256 ? 0 : targetSize;
    view.setUint8(6, dimByte);
    view.setUint8(7, dimByte);
    view.setUint8(8, 0);
    view.setUint8(9, 0);
    view.setUint16(10, 1, true);
    view.setUint16(12, 32, true);
    view.setUint32(14, pngBytes.length, true);
    view.setUint32(18, 22, true);
    out.set(pngBytes, 22);
    return new Blob([icoBuf], { type: 'image/x-icon' });
  }

  async function convertDecoded(decoded, targetFmt = format) {
    const outSpec = OUTPUT_FORMATS[targetFmt];
    if (targetFmt === 'ico') {
      return encodeICO(decoded.image, decoded.width, decoded.height, icoSize);
    }
    const canvas = document.createElement('canvas');
    canvas.width = decoded.width;
    canvas.height = decoded.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is unavailable in this browser.');
    if (outSpec.opaque) {
      ctx.fillStyle = fillColor || '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(decoded.image, 0, 0);

    let blob;
    if (targetFmt === 'bmp') {
      blob = encodeBMP(canvas);
    } else {
      blob = await new Promise(resolve => canvas.toBlob(resolve, outSpec.mime, outSpec.lossy ? quality : undefined));
    }
    canvas.width = canvas.height = 1;

    if (!blob || (targetFmt !== 'bmp' && blob.type !== outSpec.mime)) {
      throw new Error(`Your browser could not encode ${outSpec.label}. Try PNG or JPG.`);
    }
    return blob;
  }

  // Standards-compliant uncompressed ZIP archiver
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = (n & 1) ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  function crc32(bytes) {
    let c = 0xffffffff;
    for (const b of bytes) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  async function makeZip(entries) {
    const parts = [], central = [];
    let offset = 0;
    const encoder = new TextEncoder();
    for (const entry of entries) {
      const data = new Uint8Array(await entry.blob.arrayBuffer());
      const name = encoder.encode(entry.name);
      const crc = crc32(data);
      const local = new Uint8Array(30 + name.length);
      const v = new DataView(local.buffer);
      v.setUint32(0, 0x04034b50, true);
      v.setUint16(4, 20, true);
      v.setUint16(6, 0x800, true);
      v.setUint32(14, crc, true);
      v.setUint32(18, data.length, true);
      v.setUint32(22, data.length, true);
      v.setUint16(26, name.length, true);
      local.set(name, 30);

      const c = new Uint8Array(46 + name.length);
      const d = new DataView(c.buffer);
      d.setUint32(0, 0x02014b50, true);
      d.setUint16(4, 20, true);
      d.setUint16(6, 20, true);
      d.setUint16(8, 0x800, true);
      d.setUint32(16, crc, true);
      d.setUint32(20, data.length, true);
      d.setUint32(24, data.length, true);
      d.setUint16(28, name.length, true);
      d.setUint32(42, offset, true);
      c.set(name, 46);

      parts.push(local, data);
      central.push(c);
      offset += local.length + data.length;
    }
    const centralSize = central.reduce((n, c) => n + c.length, 0);
    const end = new Uint8Array(22);
    const view = new DataView(end.buffer);
    view.setUint32(0, 0x06054b50, true);
    view.setUint16(8, entries.length, true);
    view.setUint16(10, entries.length, true);
    view.setUint32(12, centralSize, true);
    view.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }

  // Event bindings
  $('#browse').onclick = () => $('#input').click();
  $('#input').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
  $('#clear').onclick = () => {
    items.forEach(x => { revoke(x.preview); revoke(x.resultURL); });
    items = [];
    $('#message').textContent = '';
    render();
  };

  for (const event of ['dragenter', 'dragover']) {
    $('#dropzone').addEventListener(event, e => { e.preventDefault(); $('#dropzone').classList.add('drag'); });
  }
  for (const event of ['dragleave', 'drop']) {
    $('#dropzone').addEventListener(event, e => { e.preventDefault(); $('#dropzone').classList.remove('drag'); });
  }
  $('#dropzone').addEventListener('drop', e => addFiles(e.dataTransfer.files));
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => e.preventDefault());

  sourceSelect.onchange = e => setSource(e.target.value);
  targetSelect.onchange = e => setTarget(e.target.value);
  $('#swap-formats').onclick = swapFormats;

  const qInput = $('#quality-range');
  const qVal = $('#quality-value');
  if (qInput) {
    qInput.oninput = e => {
      const pct = Number(e.target.value) || 92;
      quality = Math.min(1, Math.max(0.5, pct / 100));
      if (qVal) qVal.textContent = `${pct}%`;
    };
    qInput.onchange = () => resetResults();
  }

  const bgInput = $('#bg-color');
  const bgHex = $('#bg-hex');
  if (bgInput) {
    bgInput.oninput = e => {
      fillColor = e.target.value || '#ffffff';
      if (bgHex) bgHex.textContent = fillColor.toUpperCase();
    };
    bgInput.onchange = () => resetResults();
  }

  const icoSelect = $('#ico-size');
  if (icoSelect) {
    icoSelect.onchange = e => {
      icoSize = Number(e.target.value) || 256;
      syncOptionPanels();
      resetResults();
    };
  }

  $('#convert').onclick = async () => {
    if (busy) return;
    busy = true;
    $('#message').textContent = '';
    document.querySelectorAll('#source-format,#target-format,#swap-formats,#browse,#quality-range,#bg-color,#ico-size').forEach(el => { el.disabled = true; });
    render();
    let done = 0;
    const names = new Set();
    const outExt = (OUTPUT_FORMATS[format] || OUTPUT_FORMATS.png).ext;
    try {
      for (const x of items) {
        let decoded;
        try {
          decoded = await decode(x.file, x.key);
          x.width = decoded.width;
          x.height = decoded.height;
          if (x.width * x.height > 40000000 || x.width > 16384 || x.height > 16384) {
            throw new Error('Image too large to process safely (max 40 MP and 16,384 px per side).');
          }
          const blob = await convertDecoded(decoded);
          revoke(x.resultURL);
          x.blob = blob;
          x.resultURL = objectURL(blob);
          x.downloadURL = await readImageData(blob);
          const stem = x.file.name.replace(/\.[^.]+$/, '') || 'image';
          let name = `${stem}.${outExt}`;
          let index = 2;
          while (names.has(name)) name = `${stem}-${index++}.${outExt}`;
          names.add(name);
          x.name = name;
          x.error = null;
          done++;
        } catch (e) {
          x.error = e.message;
          x.blob = null;
          x.downloadURL = null;
          revoke(x.resultURL);
          x.resultURL = null;
        } finally {
          decoded?.release();
        }
        render();
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      $('#message').textContent = done === items.length
        ? `${done} ${done === 1 ? 'image is' : 'images are'} ready to download.`
        : `${done} of ${items.length} images converted. Check the messages below.`;
    } finally {
      busy = false;
      document.querySelectorAll('#source-format,#target-format,#swap-formats,#browse,#quality-range,#bg-color,#ico-size').forEach(el => { el.disabled = false; });
      render();
    }
  };

  $('#download-all').onclick = async () => {
    const entries = items.filter(x => x.blob);
    if (entries.length < 2) return;
    const button = $('#download-all');
    button.disabled = true;
    button.textContent = 'Preparing ZIP…';
    try {
      const blob = await makeZip(entries);
      downloadBlob(blob, 'pixvaro-images.zip');
    } catch {
      $('#message').textContent = 'Could not prepare the ZIP. Download images individually.';
    } finally {
      button.disabled = false;
      button.textContent = 'Download all as ZIP ↓';
    }
  };

  window.addEventListener('pagehide', e => {
    if (!e.persisted) for (const url of urls) URL.revokeObjectURL(url);
  });

  // Expose minimal test hook for automated verification without polluting global UI
  window.__pixvaro = { encodeBMP, encodeICO, decode, convertDecoded };

  syncOptionPanels();
  render();
})();

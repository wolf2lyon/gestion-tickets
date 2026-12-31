// Lector de códigos: cámara en alta resolución con enfoque continuo, zoom, linterna y cambio de lente.
// Usa el lector del propio celular si existe y ZXing (vendor/) como respaldo para lecturas difíciles.
const Lector = (() => {
  const FN = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39'], FZ = ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E', 'Code128', 'Code39'];
  let nativo = null, caja, video, pista, activo = false, turno = 0, previo = '', alLeer, enPausa, conocido, bloqueo;
  const lienzo = document.createElement('canvas'), g = lienzo.getContext('2d', { willReadFrequently: true });
  ZXingWASM.prepareZXingModule({ overrides: { locateFile: (p, pre) => p.endsWith('.wasm') ? new URL('vendor/zxing_reader.wasm', location.href).href : pre + p } });
  (async () => { try { const s = await BarcodeDetector.getSupportedFormats(), f = FN.filter(x => s.includes(x)); if (f.includes('ean_13')) nativo = new BarcodeDetector({ formats: f }); } catch { } })();
  const pixeles = () => g.getImageData(0, 0, lienzo.width, lienzo.height);
  const zxing = async (d = pixeles()) => (await ZXingWASM.readBarcodes(d, { formats: FZ, tryHarder: true, maxNumberOfSymbols: 1 })).find(r => r.isValid)?.text || '';
  const propio = async () => { if (!nativo) return ''; try { return (await nativo.detect(lienzo))[0]?.rawValue || ''; } catch { nativo = null; return ''; } };

  // Desenfoque leve: realza bordes. Más fuerza que esta produce códigos falsos, así que solo vale si el código ya está en el catálogo.
  async function nitido() {
    const d = pixeles(), w = d.width, h = d.height, n = w * h, a = new Float32Array(n), R = 3, N = 2 * R + 1;
    for (let j = 0, i = 0; j < n; j++, i += 4) a[j] = .3 * d.data[i] + .59 * d.data[i + 1] + .11 * d.data[i + 2];
    const pasada = (o, W, H, px, py) => { const s = new Float32Array(n); for (let y = 0; y < H; y++) { const q = k => o[y * py + Math.min(W - 1, Math.max(0, k)) * px]; let t = 0; for (let k = -R; k <= R; k++) t += q(k); for (let x = 0; x < W; x++) { s[y * py + x * px] = t / N; t += q(x + R + 1) - q(x - R); } } return s; };
    let b = a; for (let v = 0; v < 2; v++) b = pasada(pasada(b, w, h, 1, w), h, w, w, 1);
    for (let j = 0, i = 0; j < n; j++, i += 4) d.data[i] = d.data[i + 1] = d.data[i + 2] = 4 * a[j] - 3 * b[j];
    const c = await zxing(d); return c && conocido(c) ? c : '';
  }

  function recortar() { // solo lo que se ve dentro de la guía, para no leer el producto de al lado
    const W = video.videoWidth, H = video.videoHeight, r = video.getBoundingClientRect(), k = Math.max(r.width / W, r.height / H);
    const w = Math.min(W, r.width / k * .96), h = Math.min(H, r.height / k * .62), e = Math.min(1, 1600 / w);
    lienzo.width = Math.round(w * e); lienzo.height = Math.round(h * e);
    g.drawImage(video, (W - w) / 2, (H - h) / 2, w, h, 0, 0, lienzo.width, lienzo.height);
  }
  async function ciclo(t) {
    while (activo && t === turno) {
      if (video.readyState >= 2 && !enPausa()) {
        try { recortar(); const c = await propio() || await zxing() || await nitido(); if (c && c === previo && activo && t === turno) alLeer(c); previo = c; } catch { previo = ''; } // dos lecturas iguales evitan códigos mal leídos
      }
      await new Promise(r => setTimeout(r, 60));
    }
  }
  const ajustar = a => pista?.applyConstraints({ advanced: [a] }).catch(() => { });

  async function abrir(id) {
    turno++; pista?.stop();
    const v = { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };
    const pedir = x => navigator.mediaDevices.getUserMedia({ audio: false, video: { ...v, ...x } });
    let s; try { s = await pedir(id ? { deviceId: { exact: id } } : { facingMode: { ideal: 'environment' } }); } catch (e) { if (!id) throw e; delete localStorage.lente; s = await pedir({ facingMode: { ideal: 'environment' } }); }
    pista = s.getVideoTracks()[0]; video.srcObject = s; await video.play();
    const c = pista.getCapabilities?.() || {};
    if (c.focusMode?.includes('continuous')) await ajustar({ focusMode: 'continuous' });
    const z = caja.querySelector('#zo'), zoom = c.zoom?.max > c.zoom?.min;
    z.parentElement.hidden = !zoom;
    if (zoom) { // acercar con zoom permite alejar el celular: de muy cerca ninguna cámara enfoca
      z.min = c.zoom.min; z.max = Math.min(c.zoom.max, 6); z.step = c.zoom.step || .1;
      z.value = Math.min(Number(z.max), Number(localStorage.zoom) || 2); await ajustar({ zoom: Number(z.value) });
      z.oninput = () => { localStorage.zoom = z.value; ajustar({ zoom: Number(z.value) }); };
    }
    const li = caja.querySelector('#li'); li.hidden = !c.torch; li.dataset.on = ''; li.textContent = 'Linterna';
    li.onclick = () => { const on = !li.dataset.on; li.dataset.on = on ? '1' : ''; li.textContent = on ? 'Apagar linterna' : 'Linterna'; ajustar({ torch: on }); };
    video.onclick = async () => { if (c.focusMode?.includes('single-shot')) { await ajustar({ focusMode: 'single-shot' }); setTimeout(() => c.focusMode.includes('continuous') && ajustar({ focusMode: 'continuous' }), 1500); } };
    activo = true; previo = ''; ciclo(turno);
  }
  const traseras = async () => (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && !/front|frontal|delantera|user/i.test(d.label));
  // Elige una sola vez el lente que enfoca de forma continua y tiene linterna (el principal en casi todos los celulares).
  async function elegirLente() {
    if (localStorage.lente) return;
    const L = await traseras(); if (L.length < 2) return;
    turno++; pista?.stop();
    let mejor = null;
    for (const d of L) try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: { exact: d.deviceId } } }), p = s.getVideoTracks()[0], c = p.getCapabilities?.() || {}; p.stop();
      const n = (c.focusMode?.includes('continuous') ? 4 : 0) + (c.torch ? 2 : 0) + Math.min(1, (c.width?.max || 0) / 5000);
      if (!mejor || n > mejor.n) mejor = { n, id: d.deviceId };
    } catch { }
    if (mejor) localStorage.lente = mejor.id;
    await abrir(localStorage.lente);
  }
  async function otroLente() { // solo desde Opciones, por si la elección automática falla
    const L = await traseras(); if (L.length < 2) return false;
    localStorage.lente = L[(L.findIndex(d => d.deviceId === localStorage.lente) + 1) % L.length].deviceId; return true;
  }
  async function iniciar(el, leer, pausa, existe, alCerrar) {
    caja = el; alLeer = leer; enPausa = pausa; conocido = existe;
    caja.innerHTML = `<div class="vis"><video playsinline muted autoplay></video><i></i><button id="xc">✕ Cerrar cámara</button><button id="li" hidden>Linterna</button></div>
      <label hidden>Zoom<input type="range" id="zo"></label>`;
    caja.querySelector('#xc').onclick = alCerrar;
    video = caja.querySelector('video');
    await abrir(localStorage.lente); await elegirLente();
    try { bloqueo = await navigator.wakeLock?.request('screen'); } catch { }
  }
  function cerrar() { activo = false; turno++; pista?.stop(); pista = null; if (video) video.srcObject = null; bloqueo?.release().catch(() => { }); bloqueo = null; if (caja) caja.innerHTML = ''; }
  async function foto(archivo) { // foto con la cámara normal del celular: el mejor enfoque posible
    const b = await createImageBitmap(archivo);
    for (const lado of [2400, 1400, 800]) for (const giro of [0, 1]) {
      const e = Math.min(1, lado / Math.max(b.width, b.height)), w = Math.round(b.width * e), h = Math.round(b.height * e);
      lienzo.width = giro ? h : w; lienzo.height = giro ? w : h;
      g.save(); if (giro) { g.translate(h, 0); g.rotate(Math.PI / 2); } g.drawImage(b, 0, 0, w, h); g.restore();
      const c = await propio() || await zxing(); if (c) return c;
    }
    return '';
  }
  return { iniciar, cerrar, foto, otroLente, get activo() { return activo; } };
})();

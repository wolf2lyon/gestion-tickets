// Compartido por el celular (index.html) y la computadora (pc.html).
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

// Excel se lee tal cual. Un CSV se lee como texto para no perder los ceros de los SKU ni las tildes.
function abrirTabla(buffer) {
  const b = new Uint8Array(buffer), excel = (b[0] === 0x50 && b[1] === 0x4b) || (b[0] === 0xd0 && b[1] === 0xcf);
  if (excel) return XLSX.read(b, { type: 'array' });
  let t;
  if (b[0] === 0xff && b[1] === 0xfe) t = new TextDecoder('utf-16le').decode(b);
  else try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = new TextDecoder('windows-1252').decode(b); }
  return XLSX.read(t.replace(/^\ufeff/, ''), { type: 'string', raw: true });
}
const texto = x => String(x ?? '').trim().replace(/^="?(.*?)"?$/, '$1');
function numero(x) { // 12.5 | 12,50 | 1,234.50 | S/ 1.234,50
  if (typeof x === 'number') return x;
  let s = texto(x).replace(/[^\d.,-]/g, '');
  const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (c > p && (p >= 0 || !/^-?\d{1,3}(,\d{3})+$/.test(s))) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  return Number(s) || 0;
}
function codigosDaniados(filas) { // filas: [sku, código de barras]
  if (filas.some(r => r.some(x => /^\d[.,]\d+E\+\d+$/i.test(x)))) return 'Los códigos de este archivo están dañados (aparecen como 7.75E+12). Pasa cuando se abre y guarda en Excel. Descárgalo otra vez de Bsale y no lo abras antes.';
  if (filas.filter(r => /^\d{1,4}$/.test(r[0])).length > 20) return 'Los SKU de este archivo perdieron los ceros de la izquierda. Pasa cuando se abre y guarda en Excel. Descárgalo otra vez de Bsale y no lo abras antes.';
  return '';
}

// Los mensajes de error se muestran tal cual al usuario.
function leerStock(buffer) {
  if (!buffer.byteLength) throw new Error('El archivo está vacío. Descárgalo otra vez de Bsale.');
  let wb; try { wb = abrirTabla(buffer); } catch { throw new Error('El archivo no es un Excel ni un CSV, o se descargó incompleto. Descárgalo otra vez de Bsale.'); }
  const llano = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f\ufeff]/g, '').trim().toLowerCase();
  let R, H, h = -1;
  for (const n of wb.SheetNames) {
    R = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true });
    h = R.findIndex(r => { const x = r.map(llano); return x.includes('sku') && x.includes('producto') && x.includes('stock'); });
    if (h >= 0) { H = Array.from(R[h], llano); break; }
  }
  if (h < 0) throw new Error('Este archivo no es el de “Stock actual”: no encuentro las columnas SKU, Producto y Stock.');
  const c = n => H.indexOf(llano(n)), v = (r, n) => c(n) < 0 ? '' : texto(r[c(n)]), nu = (r, n) => c(n) < 0 ? 0 : numero(r[c(n)]);
  const productos = R.slice(h + 1).filter(r => v(r, 'SKU')).map(r => ({
    sku: v(r, 'SKU'), cb: v(r, 'Código de barras'), n: [v(r, 'Producto'), v(r, 'Variante')].filter(Boolean).join(' '),
    m: v(r, 'Marca'), t: v(r, 'Tipo de Producto'), st: nu(r, 'Stock'), pv: nu(r, 'Precio Venta Bruto') }));
  const mal = codigosDaniados(productos.map(p => [p.sku, p.cb])); if (mal) throw new Error(mal);
  if (!productos.length) throw new Error('El archivo no trae ningún producto.');
  return { productos, filtro: String(R.find(r => llano(r[0]) === 'filtros')?.[1] || '') };
}

function almacen(nombre) {
  const db = new Promise((ok, no) => { const r = indexedDB.open(nombre, 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const op = async (modo, f) => { const d = await db; return new Promise((ok, no) => { const t = d.transaction('k', modo), r = f(t.objectStore('k')); t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error); }); };
  return { leer: k => op('readonly', s => s.get(k)), guardar: (k, v) => op('readwrite', s => s.put(v, k)), borrar: k => op('readwrite', s => s.delete(k)) };
}

const azar = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');

// Compartido por el celular (index.html) y la computadora (pc.html).
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

function leerStock(buffer) {
  const wb = XLSX.read(buffer), R = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true });
  const h = R.findIndex(r => r.includes('SKU') && r.includes('Producto') && r.includes('Stock'));
  if (h < 0) throw new Error('formato');
  const c = n => R[h].indexOf(n), v = (r, n) => c(n) < 0 ? '' : String(r[c(n)] ?? '').trim();
  const productos = R.slice(h + 1).filter(r => v(r, 'SKU')).map(r => ({
    sku: v(r, 'SKU'), cb: v(r, 'Código de barras'), n: [v(r, 'Producto'), v(r, 'Variante')].filter(Boolean).join(' '),
    m: v(r, 'Marca'), t: v(r, 'Tipo de Producto'), st: Number(v(r, 'Stock')) || 0, pv: Number(v(r, 'Precio Venta Bruto')) || 0 }));
  if (!productos.length) throw new Error('vacío');
  return { productos, filtro: String(R.find(r => r[0] === 'Filtros')?.[1] || '') };
}

function almacen(nombre) {
  const db = new Promise((ok, no) => { const r = indexedDB.open(nombre, 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const op = async (modo, f) => { const d = await db; return new Promise((ok, no) => { const t = d.transaction('k', modo), r = f(t.objectStore('k')); t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error); }); };
  return { leer: k => op('readonly', s => s.get(k)), guardar: (k, v) => op('readwrite', s => s.put(v, k)), borrar: k => op('readwrite', s => s.delete(k)) };
}

const azar = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');

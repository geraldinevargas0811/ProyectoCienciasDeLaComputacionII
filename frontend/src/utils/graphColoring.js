export const COLOR_PALETTE = [
  { name: 'Rojo', short: 'R', value: '#e6194b' }, { name: 'Verde', short: 'V', value: '#3cb44b' },
  { name: 'Amarillo', short: 'A', value: '#d6bd00' }, { name: 'Azul', short: 'Az', value: '#4363d8' },
  { name: 'Naranja', short: 'N', value: '#f58231' }, { name: 'Morado', short: 'P', value: '#911eb4' },
  { name: 'Fucsia', short: 'F', value: '#f032e6' }, { name: 'Lima', short: 'L', value: '#8cab00' },
  { name: 'Rosa', short: 'Rs', value: '#fabed4' }, { name: 'Turquesa', short: 'T', value: '#469990' },
  { name: 'Marrón', short: 'M', value: '#9a6324' }, { name: 'Vino', short: 'C', value: '#800000' },
];
export function colorForIndex(index) { return COLOR_PALETTE[index]?.value || `hsl(${(index * 137.508) % 360} 62% 43%)`; }
export function colorName(index) { return COLOR_PALETTE[index]?.name || `Color ${index + 1}`; }

function normalize(vertices, edges) {
  if (!Array.isArray(vertices) || !Array.isArray(edges)) throw Error('El grafo debe incluir listas de vértices y aristas.');
  const ids = vertices.map(v => String(v).trim());
  if (ids.some(v => !v) || new Set(ids).size !== ids.length) throw Error('Los vértices deben tener nombres únicos y no vacíos.');
  const known = new Set(ids), pairs = new Set();
  const links = edges.map(e => {
    const inicio = String(e.inicio ?? e.u ?? '').trim(), fin = String(e.fin ?? e.v ?? '').trim();
    if (!known.has(inicio) || !known.has(fin)) throw Error('Cada arista debe conectar vértices existentes.');
    if (inicio === fin) throw Error('No se permiten lazos.');
    const pair = [inicio, fin].sort().join('\u0000');
    if (pairs.has(pair)) throw Error('El grafo debe ser simple: no se permiten aristas repetidas.');
    pairs.add(pair);
    return { inicio, fin };
  });
  return { vertices: ids, edges: links };
}

function makeAdjacency(vertices, edges) {
  const adj = new Map(vertices.map(v => [v, new Set()]));
  edges.forEach(({ inicio, fin }) => { adj.get(inicio).add(fin); adj.get(fin).add(inicio); });
  return adj;
}

function vertexSearch(vertices, adj, k, steps) {
  const order = [...vertices].sort((a, b) => adj.get(b).size - adj.get(a).size || a.localeCompare(b));
  const colors = {};
  const search = (idx) => {
    if (idx === order.length) return true;
    const vertex = order[idx];
    for (let color = 0; color < k; color++) {
      const forbidden = [...adj.get(vertex)].filter(n => colors[n] === color);
      steps.push({ kind: 'try', vertex, color, k, forbidden, colors: { ...colors }, explanation: forbidden.length ? `${vertex} no puede usar el color ${color + 1}: lo usa ${forbidden.join(', ')}.` : `Se prueba el color ${color + 1} para ${vertex}; ningún vecino ya coloreado lo utiliza.` });
      if (forbidden.length) continue;
      colors[vertex] = color;
      steps.push({ kind: 'assign', vertex, color, k, forbidden: [], colors: { ...colors }, explanation: `Se asigna el color ${color + 1} a ${vertex}.` });
      if (search(idx + 1)) return true;
      delete colors[vertex];
      steps.push({ kind: 'backtrack', vertex, color, k, forbidden: [], colors: { ...colors }, explanation: `La rama con ${vertex} en color ${color + 1} no conduce a una solución; se deshace la asignación.` });
    }
    return false;
  };
  return search(0) ? colors : null;
}

export function colorVertices(input) {
  const { vertices, edges } = normalize(input.vertices, input.aristas ?? input.edges);
  if (!vertices.length) throw Error('Ingrese al menos un vértice para calcular.');
  const adj = makeAdjacency(vertices, edges), steps = [];
  let coloring = null, chromaticNumber = 0;
  for (let k = 1; k <= vertices.length; k++) {
    steps.push({ kind: 'bound', k, colors: {}, explanation: `Se comprueba si el grafo admite una coloración con ${k} color${k === 1 ? '' : 'es'}.` });
    coloring = vertexSearch(vertices, adj, k, steps);
    if (coloring) { chromaticNumber = k; break; }
  }
  const polynomial = chromaticPolynomial(vertices, edges);
  const countAtMinimum = evaluatePolynomial(polynomial, chromaticNumber);
  const classes = Array.from({ length: chromaticNumber }, (_, color) => vertices.filter(v => coloring[v] === color)).filter(group => group.length);
  steps.push({ kind: 'done', colors: { ...coloring }, explanation: `Coloración mínima encontrada: χ(G) = ${chromaticNumber}, con ${countAtMinimum} coloración(es) posibles usando exactamente ese número de colores.` });
  return { coloring, chromaticNumber, countAtMinimum: String(countAtMinimum), polynomial: formatPolynomial(polynomial), classes, steps, adjacencies: Object.fromEntries([...adj].map(([v, n]) => [v, [...n]])) };
}

export function colorEdges(input) {
  const { vertices, edges } = normalize(input.vertices, input.aristas ?? input.edges);
  if (!vertices.length) throw Error('Ingrese al menos un vértice para calcular.');
  const degree = new Map(vertices.map(v => [v, 0]));
  edges.forEach(e => { degree.set(e.inicio, degree.get(e.inicio) + 1); degree.set(e.fin, degree.get(e.fin) + 1); });
  const delta = Math.max(0, ...degree.values()), adj = edges.map(() => new Set());
  edges.forEach((a, i) => edges.forEach((b, j) => { if (i !== j && [a.inicio, a.fin].some(v => v === b.inicio || v === b.fin)) adj[i].add(j); }));
  const steps = [], order = edges.map((_, i) => i), attempt = k => {
    const assign = {};
    const search = idx => {
      if (idx === order.length) return true;
      const edgeIndex = order[idx], edge = edges[edgeIndex];
      for (let color = 0; color < k; color++) {
        const forbidden = [...adj[edgeIndex]].filter(i => assign[i] === color);
        steps.push({ kind: 'try', edgeIndex, color, k, forbidden, colors: { ...assign }, explanation: forbidden.length ? `La arista ${edge.inicio}–${edge.fin} no puede usar el color ${color + 1}: una arista incidente ya lo usa.` : `Se prueba el color ${color + 1} para ${edge.inicio}–${edge.fin}.` });
        if (forbidden.length) continue;
        assign[edgeIndex] = color;
        steps.push({ kind: 'assign', edgeIndex, color, k, forbidden: [], colors: { ...assign }, explanation: `Se asigna el color ${color + 1} a ${edge.inicio}–${edge.fin}.` });
        if (search(idx + 1)) return true;
        delete assign[edgeIndex];
        steps.push({ kind: 'backtrack', edgeIndex, color, k, forbidden: [], colors: { ...assign }, explanation: `Se revierte el color de ${edge.inicio}–${edge.fin} para explorar otra posibilidad.` });
      }
      return false;
    };
    return search(0) ? assign : null;
  };
  steps.push({ kind: 'bound', k: delta, colors: {}, explanation: `El grado máximo es Δ(G) = ${delta}. Se intenta colorear las aristas con Δ colores.` });
  let coloring = attempt(delta), index = delta;
  if (!coloring) {
    index = delta + 1;
    steps.push({ kind: 'bound', k: index, colors: {}, explanation: `No existe coloración con Δ colores en esta búsqueda. Se prueba Δ + 1 = ${index}, según el límite de Vizing para grafos simples.` });
    coloring = attempt(index);
  }
  if (!coloring) throw Error('No se encontró una coloración válida.');
  const classes = Array.from({ length: index }, (_, c) => edges.map((e, i) => coloring[i] === c ? `${e.inicio}–${e.fin}` : null).filter(Boolean)).filter(group => group.length);
  steps.push({ kind: 'done', colors: { ...coloring }, explanation: `Índice cromático encontrado: χ′(G) = ${index}; se usaron ${classes.length} colores.` });
  return { coloring, chromaticIndex: index, maximumDegree: delta, classes, steps, edgeAdjacencies: adj.map(s => [...s]) };
}

function normalizePolynomialGraph(vertices, edges) {
  const vs = [...vertices].sort(), es = [...new Set(edges.map(e => [e.inicio, e.fin].sort().join('\u0000')))].sort();
  return { vs, es: es.map(k => { const [a, b] = k.split('\u0000'); return { u: a, v: b }; }) };
}
function polyKey(v, e) { return `${[...v].sort().join('\u0001')}::${e.map(x => [x.u, x.v].sort().join('\u0000')).sort().join('\u0001')}`; }
function subtract(a, b) { const out = new Map(a); b.forEach((v, k) => out.set(k, (out.get(k) || 0n) - v)); for (const [k, v] of out) if (!v) out.delete(k); return out; }
function chromaticPolynomial(vertices, edges) {
  const memo = new Map();
  const solve = (vs, es) => {
    const key = polyKey(vs, es); if (memo.has(key)) return memo.get(key);
    let result;
    if (!es.length) result = new Map([[vs.length, 1n]]);
    else {
      const [picked, ...rest] = es, deleted = solve(vs, rest);
      const keep = picked.u, remove = picked.v, nextVertices = vs.filter(v => v !== remove), mapped = new Map();
      for (const edge of rest) { const a = edge.u === remove ? keep : edge.u, b = edge.v === remove ? keep : edge.v; if (a !== b) mapped.set([a, b].sort().join('\u0000'), { u: [a, b].sort()[0], v: [a, b].sort()[1] }); }
      result = subtract(deleted, solve(nextVertices, [...mapped.values()]));
    }
    memo.set(key, result); return result;
  };
  const graph = normalizePolynomialGraph(vertices, edges); return solve(graph.vs, graph.es);
}
function evaluatePolynomial(poly, x) { let out = 0n; const degree = Math.max(-1, ...poly.keys()); for (let d = degree; d >= 0; d--) out = out * BigInt(x) + (poly.get(d) || 0n); return out; }
function formatPolynomial(poly) { const terms = [...poly].filter(([, c]) => c).sort((a, b) => b[0] - a[0]); return terms.map(([d, c], i) => `${i && c > 0n ? '+' : ''}${c === 1n && d ? '' : c === -1n && d ? '−' : c}${d ? (d === 1 ? 'x' : `x^${d}`) : ''}`).join(' ') || '0'; }

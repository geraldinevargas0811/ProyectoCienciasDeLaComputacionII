const clean = (value) => String(value ?? '').trim();
const pair = (u, v) => [u, v].sort().join('||');
const clone = (g) => ({ vertices: [...g.vertices], aristas: g.aristas.map((e) => ({ ...e })) });
const unique = (name, used, prefix = 'e') => {
  const base = clean(name) || prefix;
  let result = base; let i = 2;
  while (used.has(result)) result = `${base}_${i++}`;
  used.add(result); return result;
};
export const emptyGraph = () => ({ vertices: [], aristas: [] });
export const graphFrom = (vertices, aristas) => ({ vertices, aristas });

export function mutateGraph(graph, action, p) {
  const g = clone(graph);
  const vertex = clean(p.vertex);
  if (action === 'addVertex') {
    if (!vertex) throw Error('Escribe el nombre del vértice.');
    if (g.vertices.includes(vertex)) throw Error('Ese vértice ya existe.');
    g.vertices.push(vertex); return g;
  }
  if (action === 'removeVertex') {
    if (!g.vertices.includes(vertex)) throw Error('El vértice no existe.');
    return { vertices: g.vertices.filter((v) => v !== vertex), aristas: g.aristas.filter((e) => e.inicio !== vertex && e.fin !== vertex) };
  }
  if (action === 'addEdge') {
    const { name, from, to } = { name: clean(p.name), from: clean(p.from), to: clean(p.to) };
    if (!name || !from || !to) throw Error('Completa nombre, inicio y fin de la arista.');
    if (!g.vertices.includes(from) || !g.vertices.includes(to)) throw Error('Los dos vértices deben existir.');
    if (g.aristas.some((e) => e.nombre === name)) throw Error('Ya existe una arista con ese nombre.');
    if (from === to) throw Error('La referencia trabaja con grafos simples: no admite lazos.');
    const weighted = g.aristas.some((e) => e.peso !== undefined);
    if (weighted && !Number.isFinite(Number(p.peso))) throw Error('Ingresa un peso numérico para la nueva arista.');
    g.aristas.push({ nombre: name, inicio: from, fin: to, ...(weighted ? { peso: Number(p.peso) } : {}) }); return g;
  }
  if (action === 'removeEdge') {
    const name = clean(p.name);
    if (!g.aristas.some((e) => e.nombre === name)) throw Error('La arista no existe.');
    g.aristas = g.aristas.filter((e) => e.nombre !== name); return g;
  }
  if (action === 'fuse') {
    const a = clean(p.a); const b = clean(p.b); const name = `${a},${b}`;
    if (!a || !b || a === b || !g.vertices.includes(a) || !g.vertices.includes(b)) throw Error('Selecciona dos vértices diferentes que existan.');
    if (g.vertices.includes(name) && name !== a && name !== b) throw Error(`El vértice resultante «${name}» ya existe.`);
    g.vertices = g.vertices.filter((v) => v !== a && v !== b).concat(name);
    g.aristas = g.aristas.map((e) => ({ ...e, inicio: e.inicio === a || e.inicio === b ? name : e.inicio, fin: e.fin === a || e.fin === b ? name : e.fin }));
    return normalize(g);
  }
  if (action === 'contract') {
    const edge = g.aristas.find((e) => e.nombre === clean(p.name));
    if (!edge) throw Error('Selecciona una arista existente para contraer.');
    const name = `${edge.inicio},${edge.fin}`;
    if (g.vertices.includes(name) && name !== edge.inicio && name !== edge.fin) throw Error(`El vértice resultante «${name}» ya existe.`);
    g.vertices = g.vertices.filter((v) => v !== edge.inicio && v !== edge.fin).concat(name);
    g.aristas = g.aristas.filter((e) => e.nombre !== edge.nombre).map((e) => ({ ...e, inicio: e.inicio === edge.inicio || e.inicio === edge.fin ? name : e.inicio, fin: e.fin === edge.inicio || e.fin === edge.fin ? name : e.fin }));
    return normalize(g);
  }
  if (action === 'complement') {
    const edges = [];
    for (let i = 0; i < g.vertices.length; i++) for (let j = i + 1; j < g.vertices.length; j++) if (!g.aristas.some((e) => pair(e.inicio, e.fin) === pair(g.vertices[i], g.vertices[j]))) edges.push({ nombre: `c${edges.length + 1}`, inicio: g.vertices[i], fin: g.vertices[j] });
    return { vertices: g.vertices, aristas: edges };
  }
  throw Error('Operación no reconocida.');
}
function normalize(g) {
  const used = new Set(); const keys = new Set(); const edges = [];
  g.aristas.forEach((e) => { if (e.inicio === e.fin || !g.vertices.includes(e.inicio) || !g.vertices.includes(e.fin)) return; const k = pair(e.inicio, e.fin); if (keys.has(k)) return; keys.add(k); edges.push({ ...e, nombre: unique(e.nombre, used) }); });
  return { vertices: g.vertices, aristas: edges };
}
function edgeSet(g) { return new Set(g.aristas.map((e) => pair(e.inicio, e.fin))); }
function productVertex(a, b) { return `(${a},${b})`; }
function fromPairs(vertices, keys, prefix = 'r') { return { vertices, aristas: [...keys].sort().map((k, i) => { const [inicio, fin] = k.split('||'); return { nombre: `${prefix}${i + 1}`, inicio, fin }; }) }; }

export function combineGraphs(g1, g2, operation) {
  const m1 = new Map(g1.aristas.map((e) => [pair(e.inicio, e.fin), e])); const m2 = new Map(g2.aristas.map((e) => [pair(e.inicio, e.fin), e]));
  if (operation === 'union' || operation === 'intersection' || operation === 'ring') {
    const vertices = operation === 'intersection' ? g1.vertices.filter((v) => g2.vertices.includes(v)) : [...new Set([...g1.vertices, ...g2.vertices])];
    let keys;
    if (operation === 'union') keys = new Set([...m1.keys(), ...m2.keys()]);
    else if (operation === 'intersection') keys = new Set([...m1.keys()].filter((k) => m2.has(k) && vertices.includes(k.split('||')[0]) && vertices.includes(k.split('||')[1])));
    else keys = new Set([...m1.keys(), ...m2.keys()].filter((k) => m1.has(k) !== m2.has(k)));
    const edges = [...keys].map((k, i) => { const e = m1.get(k) || m2.get(k); return { ...e, nombre: `r${i + 1}` }; }); return { vertices, aristas: edges };
  }
  const edges1 = edgeSet(g1); const edges2 = edgeSet(g2);
  if (operation === 'sum') {
    const overlap = new Set(g1.vertices.filter((v) => g2.vertices.includes(v))); const used = new Set(); const v1 = new Map(); const v2 = new Map();
    g1.vertices.forEach((v) => v1.set(v, unique(overlap.has(v) ? `${v}_g1` : v, used, 'v')));
    g2.vertices.forEach((v) => v2.set(v, unique(overlap.has(v) ? `${v}_g2` : v, used, 'v')));
    const vertices = [...v1.values(), ...v2.values()]; const aristas = []; const seen = new Set();
    [...g1.aristas.map((e) => [e, v1, 'g1']), ...g2.aristas.map((e) => [e, v2, 'g2'])].forEach(([e, map, source]) => aristas.push({ nombre: `${e.nombre}_${source}`, inicio: map.get(e.inicio), fin: map.get(e.fin) }));
    for (const a of v1.values()) for (const b of v2.values()) if (!seen.has(pair(a,b))) { seen.add(pair(a,b)); aristas.push({ nombre: `s${aristas.length + 1}`, inicio: a, fin: b }); }
    return { vertices, aristas: normalize({ vertices, aristas }).aristas };
  }
  const vertices = g1.vertices.flatMap((u) => g2.vertices.map((v) => productVertex(u, v))); const keys = new Set();
  for (const u1 of g1.vertices) for (const v1 of g2.vertices) for (const u2 of g1.vertices) for (const v2 of g2.vertices) {
    const p = pair(productVertex(u1,v1), productVertex(u2,v2));
    const a = edges1.has(pair(u1,u2)); const b = edges2.has(pair(v1,v2));
    if (operation === 'cartesian' ? ((u1 === u2 && b) || (v1 === v2 && a)) : operation === 'tensor' ? (a && b) : (a || (u1 === u2 && b))) keys.add(p);
  }
  return fromPairs(vertices, keys);
}

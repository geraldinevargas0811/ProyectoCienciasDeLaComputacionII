const normalize = (value) => String(value ?? '').trim();
export const emptyTreeGraph = () => ({ vertices: [], aristas: [] });
export const edgeKey = (a, b) => [normalize(a), normalize(b)].sort().join('::');
export function isConnected(vertices, edges) {
  if (!vertices.length) return false;
  const adjacency = new Map(vertices.map((v) => [v, []]));
  edges.forEach(({ inicio, fin }) => { adjacency.get(inicio)?.push(fin); adjacency.get(fin)?.push(inicio); });
  const seen = new Set(); const stack = [vertices[0]];
  while (stack.length) { const v = stack.pop(); if (seen.has(v)) continue; seen.add(v); (adjacency.get(v) || []).forEach((n) => { if (!seen.has(n)) stack.push(n); }); }
  return seen.size === vertices.length;
}
export function isTree(vertices, edges) { return vertices.length > 0 && edges.length === vertices.length - 1 && isConnected(vertices, edges); }
export function createCycle(vertices, edges, a, b) {
  const adjacency = new Map(vertices.map((v) => [v, []]));
  edges.forEach(({ inicio, fin }) => { adjacency.get(inicio)?.push(fin); adjacency.get(fin)?.push(inicio); });
  const seen = new Set(); const stack = [a];
  while (stack.length) { const v = stack.pop(); if (v === b) return true; if (seen.has(v)) continue; seen.add(v); (adjacency.get(v) || []).forEach((n) => { if (!seen.has(n)) stack.push(n); }); }
  return false;
}
export function validateTreeGraph(graph, { weighted = false } = {}) {
  if (!graph.vertices.length) throw Error('Agrega al menos un vértice.');
  if (new Set(graph.vertices).size !== graph.vertices.length) throw Error('Los vértices deben ser únicos.');
  for (const e of graph.aristas) {
    if (!graph.vertices.includes(e.inicio) || !graph.vertices.includes(e.fin)) throw Error('Cada arista debe conectar vértices existentes.');
    if (e.inicio === e.fin) throw Error('No se permiten lazos.');
    if (weighted && !Number.isFinite(Number(e.peso))) throw Error('El peso de cada arista debe ser numérico.');
  }
  if (!isTree(graph.vertices, graph.aristas)) throw Error('Debe ser un árbol: conexo, sin ciclos y con |A| = |S| − 1.');
  return true;
}
export function addVertex(graph, raw) {
  const v = normalize(raw); if (!v) throw Error('Escribe un nombre de vértice.'); if (graph.vertices.includes(v)) throw Error('El vértice ya existe.');
  return { ...graph, vertices: [...graph.vertices, v] };
}
export function removeVertex(graph, raw) {
  const v = normalize(raw); if (!graph.vertices.includes(v)) throw Error('No existe el vértice a eliminar.');
  return { vertices: graph.vertices.filter((x) => x !== v), aristas: graph.aristas.filter((e) => e.inicio !== v && e.fin !== v) };
}
export function addTreeEdge(graph, rawA, rawB, rawWeight) {
  const a = normalize(rawA); const b = normalize(rawB);
  if (!a || !b) throw Error('Ingresa inicio y fin.'); if (a === b) throw Error('No se permiten lazos.');
  if (!graph.vertices.includes(a) || !graph.vertices.includes(b)) throw Error('Ambos vértices deben existir.');
  if (graph.aristas.some((e) => edgeKey(e.inicio, e.fin) === edgeKey(a, b))) throw Error('La arista ya existe.');
  if (createCycle(graph.vertices, graph.aristas, a, b)) throw Error('Restricción de árbol: no se permiten ciclos.');
  const arista = { inicio: a, fin: b, ...(rawWeight === undefined ? {} : { peso: Number(rawWeight) }) };
  return { ...graph, aristas: [...graph.aristas, arista] };
}
export function removeTreeEdge(graph, rawA, rawB) {
  const key = edgeKey(rawA, rawB); const aristas = graph.aristas.filter((e) => edgeKey(e.inicio, e.fin) !== key);
  if (aristas.length === graph.aristas.length) throw Error('No se encontró la arista.');
  return { ...graph, aristas };
}
export function centerPruning(vertices, edges) {
  let aliveVertices = [...vertices]; let aliveEdges = edges.map((e) => ({ ...e })); const steps = [];
  while (aliveVertices.length > 2) {
    const degree = new Map(aliveVertices.map((v) => [v, 0])); aliveEdges.forEach((e) => { degree.set(e.inicio, (degree.get(e.inicio) || 0) + 1); degree.set(e.fin, (degree.get(e.fin) || 0) + 1); });
    const leaves = aliveVertices.filter((v) => (degree.get(v) || 0) <= 1);
    if (!leaves.length) break;
    const leafSet = new Set(leaves); aliveVertices = aliveVertices.filter((v) => !leafSet.has(v));
    aliveEdges = aliveEdges.filter((e) => !leafSet.has(e.inicio) && !leafSet.has(e.fin));
    steps.push({ hojas: leaves, vertices: [...aliveVertices], aristas: aliveEdges.map((e) => ({ ...e })) });
  }
  return { steps, centros: [...aliveVertices], finalEdges: aliveEdges };
}
export function minimumSpanningTree(vertices, edges) {
  const parent = new Map(vertices.map((v) => [v, v])); const rank = new Map(vertices.map((v) => [v, 0]));
  const find = (v) => { if (parent.get(v) !== v) parent.set(v, find(parent.get(v))); return parent.get(v); };
  const union = (a, b) => { let x = find(a); let y = find(b); if (x === y) return false; if (rank.get(x) < rank.get(y)) parent.set(x, y); else if (rank.get(x) > rank.get(y)) parent.set(y, x); else { parent.set(y, x); rank.set(x, rank.get(x) + 1); } return true; };
  const sorted = edges.map((e, index) => ({ ...e, index })).sort((a, b) => Number(a.peso) - Number(b.peso) || a.index - b.index);
  const mst = []; const skipped = []; const steps = [];
  sorted.forEach((e) => { const accepted = union(e.inicio, e.fin); (accepted ? mst : skipped).push(e); steps.push({ edge: e, accepted, mst: mst.map(({index,...rest})=>rest), skipped: skipped.map(({index,...rest})=>rest) }); });
  const clean = (list) => list.map(({ index, ...e }) => e);
  return { mst: clean(mst), skipped: clean(skipped), sorted: clean(sorted), steps, connected: vertices.length > 0 && new Set(vertices.map(find)).size === 1 };
}
export function treeDistance(t1, t2) {
  const union = new Map(); t1.aristas.concat(t2.aristas).forEach((e) => { const k = edgeKey(e.inicio, e.fin); if (!union.has(k)) union.set(k, { ...e, peso: Number(e.peso) }); });
  const second = new Map(t2.aristas.map((e) => [edgeKey(e.inicio, e.fin), e]));
  const intersection = t1.aristas.filter((e) => second.has(edgeKey(e.inicio, e.fin))).map((e) => ({ ...e, peso: Number(e.peso) }));
  const unionEdges = [...union.values()]; const weight = (edges) => edges.reduce((sum, e) => sum + Number(e.peso || 0), 0);
  const unionWeight = weight(unionEdges); const intersectionWeight = weight(intersection);
  return { union: unionEdges, intersection, unionWeight, intersectionWeight, distance: (unionWeight - intersectionWeight) / 2 };
}

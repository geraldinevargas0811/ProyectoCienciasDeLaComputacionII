function normalizeGraph(graph) {
  if (!graph || !Array.isArray(graph.vertices) || !Array.isArray(graph.aristas)) throw Error('El grafo debe tener vértices y aristas válidos.');
  const vertices = graph.vertices.map(v => String(v).trim());
  if (vertices.some(v => !v) || new Set(vertices).size !== vertices.length) throw Error('Los vértices deben tener nombres únicos y no vacíos.');
  const vertexSet = new Set(vertices), labels = new Set(), pairs = new Set();
  const edges = graph.aristas.map((edge, index) => {
    const inicio = String(edge.inicio ?? edge.source ?? '').trim(), fin = String(edge.fin ?? edge.target ?? '').trim();
    const nombre = String(edge.nombre ?? edge.label ?? `e${index + 1}`).trim();
    if (!nombre || labels.has(nombre)) throw Error('Cada arista debe tener una etiqueta única.');
    if (!vertexSet.has(inicio) || !vertexSet.has(fin)) throw Error('Cada arista debe unir vértices existentes.');
    if (inicio === fin) throw Error('No se permiten lazos.');
    const pair = [inicio, fin].sort().join('\u0000');
    if (pairs.has(pair)) throw Error('No se permiten aristas paralelas en el grafo simple.');
    labels.add(nombre); pairs.add(pair);
    return { nombre, inicio, fin };
  });
  return { vertices, aristas: edges };
}

function adjacency(vertices, edges) {
  const adj = Object.fromEntries(vertices.map(v => [v, new Set()]));
  edges.forEach(e => { adj[e.inicio].add(e.fin); adj[e.fin].add(e.inicio); });
  return adj;
}

function enumerateSubsets(items, includeEmpty = true) {
  const result = [], current = [];
  function search(index) {
    if (index >= items.length) { if (includeEmpty || current.length) result.push([...current]); return; }
    search(index + 1);
    current.push(items[index]); search(index + 1); current.pop();
  }
  search(0);
  return result;
}

function isIndependentVertexSet(set, adj) {
  for (let i=0; i<set.length; i++) for(let j=i+1;j<set.length;j++) if(adj[set[i]].has(set[j])) return false;
  return true;
}
function isMaximalIndependentVertexSet(set, vertices, adj) {
  const members = new Set(set);
  return vertices.every(v => members.has(v) || set.some(member => adj[v].has(member)));
}
function isDominatingSet(set, vertices, adj) {
  const members = new Set(set);
  return vertices.every(v => members.has(v) || set.some(member => adj[v].has(member)));
}
function isConnectedVertexSet(set, adj) {
  if (!set.length) return false;
  if (set.length === 1) return true;
  const allowed = new Set(set), seen = new Set(), stack = [set[0]];
  while(stack.length) { const v=stack.pop(); if(seen.has(v)) continue; seen.add(v); adj[v].forEach(n=>{if(allowed.has(n)&&!seen.has(n))stack.push(n);}); }
  return seen.size === set.length;
}
const sharesEndpoint=(a,b)=>a.inicio===b.inicio||a.inicio===b.fin||a.fin===b.inicio||a.fin===b.fin;
function edgeKey(edge) { return [edge.inicio,edge.fin].sort().join('\u0000'); }
function enumerateIndependentEdgeSets(edges, includeEmpty=false) {
  const sets=[], current=[];
  function search(index) {
    if(index>=edges.length){if(includeEmpty||current.length)sets.push([...current]);return;}
    search(index+1); const edge=edges[index]; if(current.every(existing=>!sharesEndpoint(existing,edge))){current.push(edge);search(index+1);current.pop();}
  }
  search(0);return sets;
}
function isMaximalEdgeSet(set, edges) {
  const keys=new Set(set.map(edgeKey));
  return edges.every(edge=>keys.has(edgeKey(edge))||set.some(member=>sharesEndpoint(member,edge)));
}
function maximumSets(sets) {
  const maximum=sets.reduce((size,set)=>Math.max(size,set.length),0);
  return { maximum, sets:sets.filter(set=>set.length===maximum) };
}

export function analyzeIndependence(input) {
  const {vertices,aristas}=normalizeGraph(input); if(!vertices.length)throw Error('Ingrese al menos un vértice.');
  const ids=[...vertices].sort(),adj=adjacency(vertices,aristas);
  const independentVertices=enumerateSubsets(ids,false).filter(set=>isIndependentVertexSet(set,adj));
  const maximumVertices=maximumSets(independentVertices);
  const maximalVertices=independentVertices.filter(set=>isMaximalIndependentVertexSet(set,vertices,adj));
  const independentEdges=enumerateIndependentEdgeSets(aristas);
  const maximumEdges=maximumSets(independentEdges);
  const maximalEdges=independentEdges.filter(set=>isMaximalEdgeSet(set,aristas));
  return {independentVertices,maximumVertices:maximumVertices.sets,maxVertexSize:maximumVertices.maximum,maximalVertices,independentEdges,maximumEdges:maximumEdges.sets,maxEdgeSize:maximumEdges.maximum,maximalEdges};
}

export function analyzeDominance(input) {
  const {vertices,aristas}=normalizeGraph(input); if(!vertices.length)throw Error('Ingrese al menos un vértice.');
  const ids=[...vertices].sort(),adj=adjacency(vertices,aristas),subsets=enumerateSubsets(ids);
  const dominating=subsets.filter(set=>isDominatingSet(set,vertices,adj));
  const number=dominating.reduce((size,set)=>Math.min(size,set.length),Infinity);
  const minimal=dominating.filter(set=>set.every((_,index)=>!isDominatingSet(set.filter((__,i)=>i!==index),vertices,adj)));
  return {dominating,number:Number.isFinite(number)?number:0,minimal,minimum:dominating.filter(set=>set.length===number),independentDominating:dominating.filter(set=>isIndependentVertexSet(set,adj)),connectedDominating:dominating.filter(set=>isConnectedVertexSet(set,adj)),maximum:ids};
}

export function analyzeMatchings(input) {
  const {vertices,aristas}=normalizeGraph(input); if(!vertices.length)throw Error('Ingrese al menos un vértice.');
  const all=enumerateIndependentEdgeSets(aristas),{maximum,size}=(()=>{const m=maximumSets(all);return{maximum:m.sets,size:m.maximum};})();
  const maximal=all.filter(set=>isMaximalEdgeSet(set,aristas));
  const perfect=maximum.filter(set=>set.length*2===vertices.length);
  return {all,maximum,maximal,perfect,maximumSize:size};
}

export { normalizeGraph, edgeKey };

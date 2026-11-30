import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHuffman, decodeText, validateHuffman } from '../src/utils/huffman.js';
import { buildSimulation, searchTree } from '../src/utils/residueTrees.js';
import { binaryFileSearch } from '../src/utils/external/binaryFile.js';
import { sequentialBlockSearch } from '../src/utils/external/sequentialBlock.js';
import { sequentialIndexSearch } from '../src/utils/external/sequentialIndex.js';
import { calculateIndex, searchIndexedRecord } from '../src/utils/indexes/indexAlgorithms.js';
import { combineGraphs, mutateGraph } from '../src/utils/graphOperations.js';
import { centerPruning, minimumSpanningTree, treeDistance, validateTreeGraph } from '../src/utils/treeAlgorithms.js';
import { dijkstraAlgorithm, floydAlgorithm } from '../src/utils/graphAlgorithms.js';
import { buildAdjacencyMatrices, buildCircuitMatrix, buildCutMatrix, buildIncidenceMatrix, floydAllPairs } from '../src/utils/graphMatrices.js';
import { colorEdges, colorVertices } from '../src/utils/graphColoring.js';
import { analyzeDominance, analyzeIndependence, analyzeMatchings } from '../src/utils/graphSets.js';

test('Huffman preserves characters, spaces, case, signs and one-symbol input', () => {
  const source = Array.from('Aa a!');
  const result = buildHuffman(source);
  assert.equal(validateHuffman(result).valid, true);
  assert.equal(decodeText(result.tree, result.encoded).text, source.join(''));
  assert.equal(new Set(result.table.map((entry) => entry.character)).size, 4);
  const single = buildHuffman(Array.from('ZZZZ'));
  assert.equal(single.encoded, '0000');
  assert.equal(decodeText(single.tree, single.encoded).text, 'ZZZZ');
  assert.equal(decodeText(single.tree, '1').valid, false);
});

test('residue tree searches distinguish present and absent keys', () => {
  const tree = buildSimulation(['A', 'B', 'C'], 'residue').tree;
  assert.equal(searchTree(tree, 'B', 'residue').found, true);
  assert.equal(searchTree(tree, 'Z', 'residue').found, false);
});

test('external block and sparse-index searches return positions and misses', () => {
  const records = [1, 3, 5, 7, 9].map((key) => ({ key: String(key) }));
  assert.equal(sequentialBlockSearch(records, '7', 2).position, 4);
  assert.equal(sequentialBlockSearch(records, '8', 2).found, false);
  assert.equal(binaryFileSearch(records, '9', 2).position, 5);
  assert.equal(binaryFileSearch(records, '8', 2).found, false);
  assert.equal(sequentialIndexSearch(records, '5', 2).found, true);
  assert.equal(sequentialIndexSearch(records, '8', 2).found, false);
});

test('all primary/secondary one-level and multilevel indices search boundaries', () => {
  for (const mode of ['one', 'multi']) for (const type of ['primario', 'secundario']) {
    const calculated = calculateIndex({ mode, type, r: 100, B: 100, R: 10, Ri: 10 });
    assert.equal(calculated.ok, true, `${mode}/${type}`);
    const params = calculated.params;
    assert.equal(searchIndexedRecord(params, '37').found, true, `${mode}/${type} existing key`);
    assert.equal(searchIndexedRecord(params, '101').found, false, `${mode}/${type} outside range`);
    assert.equal(searchIndexedRecord(params, '0').ok, false, `${mode}/${type} invalid lower bound`);
  }
});

const pathGraph = {
  vertices: ['A', 'B', 'C'],
  aristas: [{ nombre: 'e1', inicio: 'A', fin: 'B' }, { nombre: 'e2', inicio: 'B', fin: 'C' }],
};

test('graph operations produce expected small graph products and mutations', () => {
  const second = { vertices: ['B', 'C'], aristas: [{ nombre: 'f1', inicio: 'B', fin: 'C' }] };
  assert.equal(combineGraphs(pathGraph, second, 'union').aristas.length, 2);
  assert.equal(combineGraphs(pathGraph, second, 'intersection').aristas.length, 1);
  assert.equal(combineGraphs(pathGraph, second, 'ring').aristas.length, 1);
  const product = combineGraphs({ vertices: ['A', 'B'], aristas: [{ nombre: 'e', inicio: 'A', fin: 'B' }] }, { vertices: ['X', 'Y'], aristas: [{ nombre: 'f', inicio: 'X', fin: 'Y' }] }, 'cartesian');
  assert.equal(product.vertices.length, 4);
  assert.equal(product.aristas.length, 4);
  assert.equal(mutateGraph(pathGraph, 'complement', {}).aristas.length, 1);
  assert.throws(() => mutateGraph(pathGraph, 'addEdge', { name: 'loop', from: 'A', to: 'A' }));
});

test('tree center, Kruskal, validation and tree distance have correct outcomes', () => {
  const center = centerPruning(['A', 'B', 'C', 'D'], [
    { inicio: 'A', fin: 'B' }, { inicio: 'B', fin: 'C' }, { inicio: 'C', fin: 'D' },
  ]);
  assert.deepEqual(center.centros.sort(), ['B', 'C']);
  const mst = minimumSpanningTree(['A', 'B', 'C'], [
    { inicio: 'A', fin: 'B', peso: 1 }, { inicio: 'B', fin: 'C', peso: 2 }, { inicio: 'A', fin: 'C', peso: 5 },
  ]);
  assert.equal(mst.connected, true);
  assert.deepEqual(mst.mst.map((edge) => edge.peso), [1, 2]);
  assert.equal(treeDistance({ aristas: [{ inicio: 'A', fin: 'B', peso: 2 }, { inicio: 'B', fin: 'C', peso: 3 }] }, { aristas: [{ inicio: 'A', fin: 'B', peso: 2 }, { inicio: 'A', fin: 'C', peso: 4 }] }).distance, 3.5);
  assert.equal(validateTreeGraph({ vertices: ['A', 'B'], aristas: [{ inicio: 'A', fin: 'B' }] }), true);
  assert.throws(() => validateTreeGraph({ vertices: ['A', 'B', 'C'], aristas: [{ inicio: 'A', fin: 'B' }] }));
});

test('weighted directed shortest paths agree across Dijkstra and Floyd', () => {
  const graph = { vertices: ['A', 'B', 'C'], aristas: [
    { inicio: 'A', fin: 'B', peso: 2 }, { inicio: 'A', fin: 'C', peso: 7 }, { inicio: 'B', fin: 'C', peso: 1 },
  ] };
  const dijkstra = dijkstraAlgorithm(graph);
  assert.equal(dijkstra.dist.C, 3);
  const floyd = floydAlgorithm(graph);
  assert.equal(floyd.distance[floyd.ids.indexOf('A')][floyd.ids.indexOf('C')], 3);
});

test('graph matrices respect incidence, adjacency, paths, circuits and cuts', () => {
  const graph = { vertices: ['A', 'B', 'C'], isDirected: false, aristas: [
    { etiqueta: 'e1', inicio: 'A', fin: 'B', peso: 1 },
    { etiqueta: 'e2', inicio: 'B', fin: 'C', peso: 2 },
    { etiqueta: 'e3', inicio: 'C', fin: 'A', peso: 4 },
  ] };
  assert.deepEqual(buildIncidenceMatrix(graph).rows, [[1, 0, 1], [1, 1, 0], [0, 1, 1]]);
  const adjacency = buildAdjacencyMatrices(graph);
  assert.deepEqual(adjacency.vertexRows, [[0, 1, 1], [1, 0, 1], [1, 1, 0]]);
  assert.equal(floydAllPairs(graph.vertices, graph.aristas, false).dist[0][2], 3);
  assert.equal(buildCircuitMatrix(graph).cycles.length, 1);
  assert.equal(buildCutMatrix(graph).cuts.length, 3);
});

test('vertex and edge coloring, independence, dominance and matching satisfy constraints', () => {
  const triangle = { vertices: ['A', 'B', 'C'], aristas: [
    { inicio: 'A', fin: 'B' }, { inicio: 'B', fin: 'C' }, { inicio: 'C', fin: 'A' },
  ] };
  const vertexColors = colorVertices(triangle);
  assert.equal(new Set(Object.values(vertexColors.coloring)).size, 3);
  const edgeColors = colorEdges(triangle);
  for (let i = 0; i < triangle.aristas.length; i += 1) for (let j = i + 1; j < triangle.aristas.length; j += 1) {
    const a = triangle.aristas[i], b = triangle.aristas[j];
    const share = [a.inicio, a.fin].some((v) => v === b.inicio || v === b.fin);
    if (share) assert.notEqual(edgeColors.coloring[i], edgeColors.coloring[j]);
  }
  const path = { vertices: ['A', 'B', 'C'], aristas: [{ inicio: 'A', fin: 'B' }, { inicio: 'B', fin: 'C' }] };
  const independence = analyzeIndependence(path);
  assert.equal(independence.maxVertexSize, 2);
  assert.ok(independence.maximumVertices.some((set) => set.length === 2 && set.includes('A') && set.includes('C')));
  const dominance = analyzeDominance(path);
  assert.equal(dominance.number, 1);
  assert.ok(dominance.minimum.some((set) => set.length === 1 && set[0] === 'B'));
  const matching = analyzeMatchings(path);
  assert.equal(matching.maximumSize, 1);
  assert.equal(matching.perfect.length, 0);
});

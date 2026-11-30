import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';

const STORAGE_KEY = 'cc2-grafo-principal-v1';
const GraphContext = createContext(null);
const emptyGraph = () => ({ vertices: [], aristas: [], dirigido: false });

function validGraph(value) {
  if (!value || !Array.isArray(value.vertices) || !Array.isArray(value.aristas)) throw new Error('El archivo no contiene un grafo válido.');
  const vertices = value.vertices.map(v => String(v).trim());
  if (vertices.some(v => !v) || new Set(vertices).size !== vertices.length) throw new Error('Los vértices deben tener nombres válidos y únicos.');
  const aristas = value.aristas.map((e, index) => {
    if (!e || typeof e.inicio !== 'string' || typeof e.fin !== 'string' || !vertices.includes(e.inicio) || !vertices.includes(e.fin) || e.inicio === e.fin) throw new Error('Hay aristas que no conectan dos vértices distintos existentes.');
    if (e.peso !== undefined && !Number.isFinite(Number(e.peso))) throw new Error('Cada peso debe ser numérico.');
    const label = String(e.etiqueta ?? e.nombre ?? `e${index + 1}`);
    return { ...e, nombre: String(e.nombre ?? label), etiqueta: String(e.etiqueta ?? label), ...(e.peso !== undefined ? { peso: Number(e.peso) } : {}) };
  });
  const dirigido = Boolean(value.dirigido ?? value.isDirected);
  const seen = new Set();
  for (const edge of aristas) {
    const key = dirigido ? `${edge.inicio}\u0000${edge.fin}` : [edge.inicio, edge.fin].sort().join('\u0000');
    if (seen.has(key)) throw new Error('El grafo no puede contener aristas paralelas.');
    seen.add(key);
  }
  return { vertices, aristas, dirigido };
}

export function GraphProvider({ children }) {
  const [graph, setGraphState] = useState(() => {
    try { const saved = localStorage.getItem(STORAGE_KEY); return saved ? validGraph(JSON.parse(saved)) : null; } catch { return null; }
  });
  const graphRef = useRef(graph);
  const setGraph = updater => {
    const next = validGraph(typeof updater === 'function' ? updater(graphRef.current || emptyGraph()) : updater);
    graphRef.current = next;
    setGraphState(next);
  };
  useEffect(() => { if (graph) localStorage.setItem(STORAGE_KEY, JSON.stringify(graph)); else localStorage.removeItem(STORAGE_KEY); }, [graph]);
  const resetGraph = () => { graphRef.current = null; setGraphState(null); };
  const value = useMemo(() => ({ graph, setGraph, createGraph: setGraph, replaceGraph: setGraph, resetGraph }), [graph]);
  return <GraphContext.Provider value={value}>{children}</GraphContext.Provider>;
}

export function useMainGraph() {
  const context = useContext(GraphContext);
  if (!context) throw new Error('useMainGraph debe usarse dentro de GraphProvider.');
  return context;
}

export function validateMainGraph(value) { return validGraph(value); }

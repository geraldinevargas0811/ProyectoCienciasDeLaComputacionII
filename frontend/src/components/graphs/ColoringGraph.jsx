import { colorForIndex, COLOR_PALETTE } from '../../utils/graphColoring';

export default function ColoringGraph({ graph, coloring = {}, mode = 'vertices', title, focus }) {
  const n = graph.vertices.length;
  const positions = graph.vertices.map((vertex, i) => ({ vertex, x: 180 + Math.cos(2 * Math.PI * i / Math.max(1, n) - Math.PI / 2) * Math.min(125, n * 28), y: 145 + Math.sin(2 * Math.PI * i / Math.max(1, n) - Math.PI / 2) * Math.min(100, n * 22) }));
  const pos = Object.fromEntries(positions.map(p => [p.vertex, p]));
  const color = colorForIndex;
  return <section className="panel coloring-graph"><header><strong>{title}</strong><span>{n} vértices · {graph.aristas.length} aristas</span></header>{n ? <svg viewBox="0 0 360 290" role="img" aria-label={title}>
    {graph.aristas.map((edge, i) => { const a = pos[edge.inicio], b = pos[edge.fin], c = mode === 'edges' ? coloring[i] : undefined; const active = mode === 'edges' && focus?.edgeIndex === i; return <g key={`${edge.inicio}-${edge.fin}`}><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={c === undefined ? '#8796a8' : color(c)} strokeWidth={active ? 7 : c === undefined ? 2 : 5} strokeLinecap="round"/><text className="coloring-graph__edge-label" x={(a.x+b.x)/2} y={(a.y+b.y)/2-7}>{edge.inicio}–{edge.fin}{c !== undefined ? ` · ${COLOR_PALETTE[c]?.short || c+1}` : ''}</text></g>; })}
    {positions.map(({ vertex, x, y }) => { const c = mode === 'vertices' ? coloring[vertex] : undefined; const active = mode === 'vertices' && focus?.vertex === vertex; return <g key={vertex}><circle cx={x} cy={y} r="21" fill={c === undefined ? '#dce7f1' : color(c)} stroke={active ? '#172b4d' : '#526c84'} strokeWidth={active ? 4 : 1.5}/><text x={x} y={y+4} className={`coloring-graph__node-label${c !== undefined ? ' coloring-graph__node-label--filled' : ''}`}>{vertex}</text></g>; })}
  </svg> : <div className="graph-empty">Agrega vértices para visualizar el grafo.</div>}</section>;
}

export function GraphSetsCanvas({ graph, selectedNodes = [], selectedEdges = [], coveredNodes = [], title = 'Grafo' }) {
  const n=graph.vertices.length, points=graph.vertices.map((v,i)=>({v,x:180+Math.cos(2*Math.PI*i/Math.max(1,n)-Math.PI/2)*Math.min(125,n*28),y:145+Math.sin(2*Math.PI*i/Math.max(1,n)-Math.PI/2)*Math.min(100,n*22)}));
  const pos=Object.fromEntries(points.map(p=>[p.v,p])), nodes=new Set(selectedNodes), coverage=new Set(coveredNodes), edges=new Set(selectedEdges);
  return <section className="panel graph-set-canvas"><header><strong>{title}</strong><span>{n} vértices · {graph.aristas.length} aristas</span></header>{n?<svg viewBox="0 0 360 290" role="img" aria-label={`${title}, resaltado según el conjunto seleccionado`}>
    {graph.aristas.map(e=>{const a=pos[e.inicio],b=pos[e.fin],active=edges.has(e.nombre);return <g key={e.nombre}><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={active?'graph-set-edge graph-set-edge--active':'graph-set-edge'}/><text x={(a.x+b.x)/2} y={(a.y+b.y)/2-6} className="graph-set-edge-label">{e.nombre}</text></g>;})}
    {points.map(({v,x,y})=><g key={v}><circle cx={x} cy={y} r="21" className={nodes.has(v)?'graph-set-node graph-set-node--selected':coverage.has(v)?'graph-set-node graph-set-node--covered':'graph-set-node'}/><text x={x} y={y+4} className="graph-set-node-label">{v}</text></g>)}
  </svg>:<div className="graph-empty">Agrega vértices para visualizar el grafo.</div>}</section>;
}

export function GraphSetLegend({ mode }) {
  return <div className="graph-set-legend"><span><i className="legend-node"/>Vértice normal</span>{mode==='dominance'&&<span><i className="legend-node legend-node--covered"/>Cubierto por el conjunto</span>}{mode!=='matching'&&<span><i className="legend-node legend-node--selected"/>Vértice en el conjunto</span>}{(mode==='matching'||mode==='independence')&&<span><i className="legend-edge"/>Arista en el conjunto</span>}</div>;
}

export function SetCollection({ title, sets, format, onSelect, activeIndex, emptyText='Sin conjuntos.' }) {
  return <section className="panel graph-set-collection"><h3>{title}<small>{sets.length}</small></h3>{sets.length?<div className="graph-set-list">{sets.map((set,i)=><button type="button" key={i} className={activeIndex===i?'graph-set-item graph-set-item--active':'graph-set-item'} onClick={()=>onSelect(set,i)}><strong>{format.name}{i+1}</strong><span>{format.value(set)||'∅'}</span></button>)}</div>:<p className="graph-set-empty">{emptyText}</p>}</section>;
}

export function GraphSetResult({ graph, selection, mode, title='Grafo con el conjunto seleccionado' }) {
  let selectedNodes=[],selectedEdges=[],coveredNodes=[];
  if(selection?.kind==='vertices') {
    selectedNodes=selection.set;
    if(mode==='dominance') { const members=new Set(selection.set),covered=new Set(members); graph.aristas.forEach(e=>{if(members.has(e.inicio))covered.add(e.fin);if(members.has(e.fin))covered.add(e.inicio);});coveredNodes=[...covered].filter(v=>!members.has(v)); }
  }
  if(selection?.kind==='edges') { selectedEdges=selection.set.map(e=>e.nombre); if(mode==='matching') selectedNodes=selection.set.flatMap(e=>[e.inicio,e.fin]); }
  return <><GraphSetsCanvas graph={graph} selectedNodes={selectedNodes} selectedEdges={selectedEdges} coveredNodes={coveredNodes} title={title}/><GraphSetLegend mode={mode}/></>;
}
export function SelectedSetLabel({ selection }) { return selection?<p className="graph-set-selected">Selección: {'{'}{selection.kind==='edges'?selection.set.map(e=>e.nombre).join(', '):selection.set.join(', ')}{' }'}</p>:<p className="graph-set-selected">Selecciona un conjunto para resaltarlo en el grafo.</p>; }

import { useEffect, useState } from 'react';
import { useMainGraph } from '../../context/GraphContext';
import { Button, PageHeader } from '../../components/common/UI';
import ColoringGraphEditor from '../../components/graphs/ColoringGraphEditor';
import ColoringGraph from '../../components/graphs/ColoringGraph';
import { colorEdges, colorVertices, colorForIndex, colorName } from '../../utils/graphColoring';

const emptyGraph = { vertices: [], aristas: [] };
function StepControls({ steps, index, setIndex, playing, setPlaying }) {
  return <div className="matrix-player coloring-player"><Button variant="secondary" disabled={index<=0} onClick={()=>{setPlaying(false);setIndex(i=>Math.max(0,i-1));}}>← Anterior</Button><span>Paso {steps.length ? index+1 : 0} de {steps.length}</span><Button variant="secondary" disabled={!steps.length||index>=steps.length-1} onClick={()=>{setPlaying(false);setIndex(i=>Math.min(steps.length-1,i+1));}}>Siguiente →</Button><Button variant="secondary" disabled={!steps.length} onClick={()=>setPlaying(p=>!p)}>{playing?'Pausar':'Reproducir'}</Button><Button variant="secondary" disabled={!steps.length} onClick={()=>{setPlaying(false);setIndex(0);}}>Reiniciar</Button></div>;
}

function PaletteLegend({ count }) { return <div className="coloring-legend" aria-label="Leyenda de colores">{Array.from({length:count},(_,i)=><span key={i}><i style={{background:colorForIndex(i)}}/>Color {i+1} · {colorName(i)}</span>)}</div>; }

export default function ColoringPage() {
  const { graph, setGraph } = useMainGraph(); const [mode,setMode]=useState('vertices'), [result,setResult]=useState(null), [step,setStep]=useState(0), [playing,setPlaying]=useState(false), [message,setMessage]=useState(null);
  const reset=()=>{setResult(null);setStep(0);setPlaying(false);};
  useEffect(()=>{if(!playing||!result)return;const timer=setInterval(()=>setStep(current=>{if(current>=result.steps.length-1){setPlaying(false);return current;}return current+1;}),850);return()=>clearInterval(timer);},[playing,result]);
  const changeMode=next=>{setMode(next);reset();setMessage(null);};
  useEffect(()=>{reset();},[graph]);
  const calculate=()=>{try { if(graph.dirigido||graph.isDirected)throw Error('El coloreado requiere un grafo simple no dirigido.'); if(!graph.vertices.length)throw Error('Ingrese al menos un vértice para calcular.'); const data=mode==='vertices'?colorVertices(graph):colorEdges(graph);setResult(data);setStep(0);setPlaying(false);setMessage({error:false,text:`Coloreado de ${mode==='vertices'?'vértices':'aristas'} calculado correctamente.`}); } catch(e) { reset();setMessage({error:true,text:e.message||'No fue posible calcular el coloreado.'}); }};
  const current=result?.steps[step]; const currentColors=current?.colors||{}; const metric=result?(mode==='vertices'?result.chromaticNumber:result.chromaticIndex):0;
  return <><PageHeader eyebrow="Búsquedas · Grafos" title="Coloreado" description="Calcula coloraciones mínimas de vértices o aristas en grafos simples no dirigidos."/>
    <div className="graph-tabs coloring-tabs" role="tablist" aria-label="Tipo de coloreado"><button role="tab" aria-selected={mode==='vertices'} className={mode==='vertices'?'active':''} onClick={()=>changeMode('vertices')}>Vértices</button><button role="tab" aria-selected={mode==='edges'} className={mode==='edges'?'active':''} onClick={()=>changeMode('edges')}>Aristas</button></div>
    <p className="graph-hint coloring-hint">{mode==='vertices'?'Se busca el menor número de colores que asigna distintos colores a vértices adyacentes.':'Se busca el menor número de colores que asigna distintos colores a aristas incidentes.'} El grafo es simple y no dirigido; no se permiten lazos ni aristas repetidas.</p>
    {graph.dirigido?<p className="graph-hint">El coloreado requiere un grafo simple no dirigido. Para conservar el grafo dirigido, reemplaza explícitamente el grafo principal por uno no dirigido desde la pantalla de Grafos.</p>:<ColoringGraphEditor graph={graph} setGraph={setGraph} onChange={reset} setMessage={setMessage}/>}
    <div className="graph-actions coloring-calculate"><Button onClick={calculate}>Calcular coloreado mínimo</Button></div>
    {message&&<p className={`validation-message validation-message--${message.error?'error':'success'}`} role="status">{message.text}</p>}
    {result&&<>
      <section className="panel coloring-summary"><h2>Resultado</h2><div className="coloring-metrics"><span><small>{mode==='vertices'?'Número cromático χ(G)':'Índice cromático χ′(G)'}</small><strong>{metric}</strong></span><span><small>Colores en la asignación</small><strong>{result.classes.length}</strong></span>{mode==='vertices'?<span><small>Coloraciones con χ(G) colores</small><strong>{result.countAtMinimum}</strong></span>:<span><small>Grado máximo Δ(G)</small><strong>{result.maximumDegree}</strong></span>}</div>{mode==='vertices'&&<details className="coloring-polynomial"><summary>Polinomio cromático</summary><code>P(G, x) = {result.polynomial}</code></details>}<h3>Clases cromáticas</h3><div className="coloring-classes">{result.classes.map((members,i)=><span key={i}><i style={{background:colorForIndex(i)}}/>Color {i+1}: {'{'}{members.join(', ')}{' }'}</span>)}</div></section>
      <section className="coloring-steps panel"><div className="coloring-step__heading"><div><h2>Ejecución paso a paso</h2><p>{current?.explanation||'Sin pasos disponibles.'}</p></div><strong>{current?.kind==='bound'?`${current.k} colores en prueba`:current?.kind==='done'?'Finalizado':current?.kind==='backtrack'?'Retroceso':current?.kind==='assign'?'Asignación':'Evaluación'}</strong></div><div className="coloring-visuals"><ColoringGraph graph={graph} title="Grafo original" mode={mode}/><ColoringGraph graph={graph} title="Estado del algoritmo" mode={mode} coloring={currentColors} focus={current}/></div><StepControls steps={result.steps} index={step} setIndex={setStep} playing={playing} setPlaying={setPlaying}/><PaletteLegend count={Math.max(1, Object.keys(result.coloring).length ? Math.max(...Object.values(result.coloring))+1 : 0)}/>
        {mode==='vertices'&&current?.vertex&&<p className="coloring-context">Vértices vecinos de <strong>{current.vertex}</strong>: {result.adjacencies[current.vertex]?.join(', ')||'ninguno'}{current.forbidden?.length>0&&<> · Conflicto con: <strong>{current.forbidden.join(', ')}</strong></>}</p>}
        {mode==='edges'&&Number.isInteger(current?.edgeIndex)&&<p className="coloring-context">Aristas incidentes a <strong>{graph.aristas[current.edgeIndex]?.inicio}–{graph.aristas[current.edgeIndex]?.fin}</strong>: {result.edgeAdjacencies[current.edgeIndex].map(i=>`${graph.aristas[i].inicio}–${graph.aristas[i].fin}`).join(', ')||'ninguna'}{current.forbidden?.length>0&&<> · Conflicto con: <strong>{current.forbidden.map(i=>`${graph.aristas[i].inicio}–${graph.aristas[i].fin}`).join(', ')}</strong></>}</p>}
      </section>
    </>}
  </>;
}

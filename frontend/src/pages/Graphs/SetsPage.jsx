import { useEffect, useState } from 'react';
import { useMainGraph } from '../../context/GraphContext';
import { Button, PageHeader } from '../../components/common/UI';
import GraphSetsEditor from '../../components/graphs/GraphSetsEditor';
import { GraphSetResult, SelectedSetLabel, SetCollection } from '../../components/graphs/GraphSetsView';
import { analyzeDominance, analyzeIndependence, analyzeMatchings } from '../../utils/graphSets';

const emptyGraph={vertices:[],aristas:[]};
const edgeFormat={name:'',value:set=>set.map(edge=>edge.nombre).join(', ')};
function Workspace({kind}) {
  const {graph,setGraph}=useMainGraph();const [result,setResult]=useState(null),[selection,setSelection]=useState(null),[message,setMessage]=useState(null);
  const reset=()=>{setResult(null);setSelection(null);};
  useEffect(()=>{reset();},[graph]);
  const calculate=()=>{try{if(graph.dirigido||graph.isDirected)throw Error('Los conjuntos requieren un grafo simple no dirigido.');const data=kind==='independence'?analyzeIndependence(graph):kind==='dominance'?analyzeDominance(graph):analyzeMatchings(graph);setResult(data);setSelection(null);setMessage({error:false,text:'Cálculo completado.'});}catch(error){setResult(null);setSelection(null);setMessage({error:true,text:error.message||'No fue posible calcular los conjuntos.'});}};
  const select=(type,set,index)=>setSelection({kind:type,set,index});
  const vertexFormat={name:'C',value:set=>set.join(', ')};
  const edgeSets=(title,sets,prefix)=> <SetCollection title={title} sets={sets} format={{...edgeFormat,name:prefix}} onSelect={(set,index)=>setSelection({kind:'edges',set,index,title})} activeIndex={selection?.kind==='edges'&&selection.title===title?selection.index:null}/>;
  const vertexSets=(title,sets,prefix)=> <SetCollection title={title} sets={sets} format={{...vertexFormat,name:prefix}} onSelect={(set,index)=>{setSelection({kind:'vertices',set,index,title});}} activeIndex={selection?.kind==='vertices'&&selection.title===title?selection.index:null}/>;
  const collections=()=>{
    if(!result)return null;
    if(kind==='independence')return <div className="graph-set-results-grid">
      <section className="graph-set-result-group"><h2>Conjuntos independientes de vértices</h2><p>Número de independencia: <strong>{result.maxVertexSize}</strong></p>{vertexSets('Todos los conjuntos independientes',result.independentVertices,'Cind')}{vertexSets('De mayor tamaño',result.maximumVertices,'CindMax')}{vertexSets('Maximales',result.maximalVertices,'Cmaxi')}</section>
      <section className="graph-set-result-group"><h2>Conjuntos independientes de aristas (pareamientos)</h2><p>Número de pareamiento: <strong>{result.maxEdgeSize}</strong></p>{edgeSets('Todos los pareamientos',result.independentEdges,'Mind')}{edgeSets('De mayor tamaño',result.maximumEdges,'Mmax')}{edgeSets('Maximales',result.maximalEdges,'Mmaxi')}</section>
    </div>;
    if(kind==='dominance')return <div className="graph-set-results-grid"><section className="graph-set-result-group"><h2>Conjuntos dominantes</h2><p>Número de dominación: <strong>{result.number}</strong></p>{vertexSets('Todos los conjuntos dominantes',result.dominating,'Cd')}{vertexSets('Dominantes minimales',result.minimal,'Cdmin')}{vertexSets('Dominantes mínimos',result.minimum,'Cdminimo')}{vertexSets('Dominantes independientes',result.independentDominating,'Cdind')}{vertexSets('Dominantes conexos',result.connectedDominating,'Cdcon')}{vertexSets('Conjunto total de vértices', [result.maximum], 'V')}</section></div>;
    return <div className="graph-set-results-grid"><section className="graph-set-result-group"><h2>Pareamientos</h2><p>Tamaño máximo de pareamiento: <strong>{result.maximumSize}</strong></p>{edgeSets('Pareamientos posibles',result.all,'M')}{edgeSets('Pareamientos máximos',result.maximum,'Mmax')}{edgeSets('Pareamientos maximales',result.maximal,'Mmaxi')}{edgeSets('Pareamientos perfectos',result.perfect,'Mperf')}</section></div>;
  };
  return <div className="graph-set-workspace">{graph.dirigido?<p className="graph-hint">Los conjuntos se calculan en grafos simples no dirigidos. Este editor queda bloqueado para conservar la orientación del grafo principal.</p>:<GraphSetsEditor graph={graph} setGraph={setGraph} onGraphChange={reset} setMessage={setMessage}/>}<div className="graph-actions graph-set-calculate"><Button onClick={calculate}>Calcular conjuntos</Button></div>{message&&<p className={`validation-message validation-message--${message.error?'error':'success'}`} role="status">{message.text}</p>}<div className="graph-set-layout"><div><GraphSetResult graph={graph} selection={selection} mode={kind} title={selection?'Conjunto seleccionado':'Grafo'} /><SelectedSetLabel selection={selection}/></div>{result?<div className="graph-set-results">{collections()}</div>:<section className="panel graph-set-placeholder"><h2>Resultados</h2><p>Selecciona <strong>Calcular conjuntos</strong>. Los resultados aparecerán aquí.</p><p>Selecciona cualquier conjunto para resaltarlo en la representación del grafo.</p></section>}</div></div>;
}

export default function SetsPage(){
  const [tab,setTab]=useState('independence');
  const tabs=[['independence','Independencia'],['dominance','Dominancia'],['matching','Pareamiento']];
  return <><PageHeader eyebrow="Búsquedas · Grafos" title="Conjuntos" description="Explora conjuntos independientes, dominantes y pareamientos en grafos simples no dirigidos."/><div className="graph-tabs graph-sets-tabs" role="tablist" aria-label="Categorías de conjuntos">{tabs.map(([id,label])=><button key={id} type="button" role="tab" aria-selected={tab===id} className={tab===id?'active':''} onClick={()=>setTab(id)}>{label}</button>)}</div><p className="graph-hint">Las tres categorías utilizan grafos simples no dirigidos. No se permiten lazos ni aristas paralelas. Los conjuntos se enumeran exhaustivamente según las definiciones mostradas.</p>{tabs.map(([id,label])=><div key={id} role="tabpanel" aria-label={label} hidden={tab!==id}><Workspace kind={id}/></div>)}</>;
}

import { useMemo, useRef, useState } from 'react';
import { Button, PageHeader } from '../../../components/common/UI';
import Tabs from '../../../components/external/Tabs';
import StepControls from '../../../components/external/StepControls';
import { useStepPlayer } from '../../../components/external/useStepPlayer';
import IndexStructureViz from '../../../components/indexes/IndexStructureViz';
import { calculateIndex, searchIndexedRecord } from '../../../utils/indexes/indexAlgorithms';
import './indexSearches.css';

const FIELDS = [['r', 'r — registros del archivo'], ['B', 'B — bytes por bloque'], ['R', 'R — bytes por registro de datos'], ['Ri', 'Ri — bytes por entrada de índice']];
const TYPES = [['primario', 'Índice primario'], ['secundario', 'Índice secundario']];

function CalculationTable({ params }) {
  const rows = [
    ['bfr — registros de datos por bloque', '⌊B / R⌋', `⌊${params.B} / ${params.R}⌋`, params.bfr],
    ['b — bloques de datos', '⌈r / bfr⌉', `⌈${params.r} / ${params.bfr}⌉`, params.b],
    ['bfri — entradas de índice por bloque', '⌊B / Ri⌋', `⌊${params.B} / ${params.Ri}⌋`, params.bfri],
  ];
  if (params.mode === 'one') {
    rows.push([`ri — entradas del índice ${params.type}`, params.type === 'primario' ? 'ri = b' : 'ri = r', params.type === 'primario' ? `b = ${params.b}` : `r = ${params.r}`, params.ri]);
    rows.push(['bi — bloques de índice', '⌈ri / bfri⌉', `⌈${params.ri} / ${params.bfri}⌉`, params.bi]);
    rows.push(['Accesos sin índice', '⌈log₂(b)⌉', `⌈log₂(${params.b})⌉`, params.accesosSinIndice]);
    rows.push(['Accesos con índice (fórmula de referencia)', '⌈log₂(bi)⌉ + 1', `⌈log₂(${params.bi})⌉ + 1`, params.accesosConIndice]);
  } else {
    rows.push(['ri base — entradas del nivel 1', params.type === 'primario' ? 'ri = b' : 'ri = r', params.type === 'primario' ? `b = ${params.b}` : `r = ${params.r}`, params.riBase]);
    params.levels.forEach((level, index) => rows.push([`Bloques del nivel ${index + 1}`, '⌈ri / fo⌉', `⌈${level.entryCount} / ${params.fo}⌉`, level.blockCount]));
    rows.push(['t — niveles', '⌈log₍fo₎(ri base)⌉', `⌈log₍${params.fo}₎(${params.riBase})⌉`, params.t]);
    rows.push(['Accesos sin índice', '⌈log₂(b)⌉', `⌈log₂(${params.b})⌉`, params.accesosSinIndice]);
    rows.push(['Accesos con índice multinivel', 't + 1', `${params.t} + 1`, params.accesos]);
  }
  return <div className="index-search__table-wrap"><table className="index-search__table"><thead><tr><th>Parámetro</th><th>Fórmula</th><th>Sustitución</th><th>Resultado</th></tr></thead><tbody>{rows.map((row) => <tr key={row[0]}><td>{row[0]}</td><td>{row[1]}</td><td>{row[2]}</td><td><strong>{row[3]}</strong></td></tr>)}</tbody></table></div>;
}

function saveIndex(params) {
  const fileType = params.mode === 'one' ? 'indice_un_nivel' : 'indice_multinivel';
  const { mode, type, levels, ...baseParams } = params;
  const savedParams = { ...baseParams, tipo: type };
  if (levels) savedParams.niveles = levels.map((level) => ({ riEntradas: level.entryCount, bloques: level.blockCount }));
  const blob = new Blob([JSON.stringify({ tipo_archivo: fileType, params: savedParams }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = `${fileType}_${params.type}.json`; anchor.click(); URL.revokeObjectURL(url);
}

export default function IndexSearchPage({ mode }) {
  const isMulti = mode === 'multi';
  const [type, setType] = useState('primario');
  const [values, setValues] = useState({ r: '8000', B: '1024', R: '128', Ri: '16' });
  const [params, setParams] = useState(null);
  const [message, setMessage] = useState(null);
  const [target, setTarget] = useState('1');
  const [result, setResult] = useState(null);
  const inputRef = useRef(null);
  const totalSteps = result?.steps?.length ?? 0;
  const player = useStepPlayer(totalSteps);
  const step = result?.steps?.[player.stepIndex];

  const invalidate = () => { setParams(null); setResult(null); setMessage(null); };
  const updateField = (field, value) => { setValues((current) => ({ ...current, [field]: value.replace(/\D/g, '') })); invalidate(); };
  const create = () => {
    const calculated = calculateIndex({ mode, type, ...values });
    if (!calculated.ok) { setParams(null); setResult(null); setMessage({ type: 'error', text: calculated.error }); return; }
    setParams(calculated.params); setResult(null); setMessage({ type: 'success', text: 'Estructura de índices construida correctamente.' });
  };
  const search = () => {
    if (!params) { setMessage({ type: 'error', text: 'Construye la estructura antes de buscar.' }); return; }
    if (!target.trim()) { setMessage({ type: 'error', text: 'Indica la clave del registro que deseas buscar.' }); return; }
    const searched = searchIndexedRecord(params, target);
    if (!searched.ok) { setMessage({ type: 'error', text: searched.error }); return; }
    setResult(searched);
    setMessage({ type: searched.found ? 'success' : 'error', text: searched.found ? `Registro ${searched.target} encontrado en el bloque de datos ${searched.dataBlock + 1}.` : `La clave ${searched.target} no pertenece al archivo de ${params.r} registros.` });
  };
  const load = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const saved = JSON.parse(await file.text());
      const expected = isMulti ? 'indice_multinivel' : 'indice_un_nivel';
      if (saved.tipo_archivo !== expected) throw new Error('El archivo no corresponde a esta modalidad de índice.');
      const nextType = saved.params?.tipo;
      const raw = { r: saved.params?.r, B: saved.params?.B, R: saved.params?.R, Ri: saved.params?.Ri };
      const calculated = calculateIndex({ mode, type: nextType, ...raw });
      if (!calculated.ok) throw new Error(calculated.error);
      setType(nextType); setValues(Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, String(value)])));
      setParams(calculated.params); setResult(null); setMessage({ type: 'success', text: 'Estructura de índices cargada y reconstruida correctamente.' });
    } catch (error) { setMessage({ type: 'error', text: error.message || 'No se pudo leer el archivo de índices.' }); }
    event.target.value = '';
  };
  const searchSummary = useMemo(() => result ? [
    ['Resultado', result.found ? 'Encontrado' : 'No encontrado'],
    ['Bloque de datos', result.found ? result.dataBlock + 1 : '—'],
    ['Accesos a índices', result.indexAccesses],
    ['Accesos a datos', result.dataAccesses],
    ['Accesos reales', result.accesses],
    ['Accesos estimados', params?.mode === 'one' ? params.accesosConIndice : params?.accesos],
  ] : null, [result, params]);

  return <>
    <PageHeader title={isMulti ? 'Índice multinivel' : 'Índice de un nivel'} description={isMulti ? 'Construye niveles de índices sucesivos hasta una raíz y sigue sus punteros hasta el archivo de datos.' : 'Calcula el índice primario disperso o secundario denso y consulta sus bloques.'} />
    <Tabs tabs={TYPES} active={type} onChange={(next) => { setType(next); invalidate(); }} />
    <div className="index-search__layout">
      <div className="index-search__controls">
        <section className="panel">
          <h2>Parámetros del archivo</h2>
          <div className="form-grid">
            {FIELDS.map(([field, label]) => <label key={field}>{label}<input type="number" min="1" step="1" inputMode="numeric" value={values[field]} onChange={(event) => updateField(field, event.target.value)} /></label>)}
            <label>Tipo de índice<select value={type} onChange={(event) => { setType(event.target.value); invalidate(); }}>{TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          </div>
          <p className="notice">El archivo se modela con claves ordenadas de 1 a r, como los registros numerados de la referencia. Los parámetros describen los bloques y las entradas que forman cada índice.</p>
          {message && <p className={`validation-message validation-message--${message.type}`} role="status">{message.text}</p>}
          <div className="index-search__actions"><Button onClick={create}>Construir índice</Button>{params && <><Button variant="secondary" onClick={() => saveIndex(params)}>Guardar</Button><Button variant="secondary" onClick={() => inputRef.current?.click()}>Cargar</Button></>}</div>
          <input ref={inputRef} type="file" accept="application/json,.json" hidden onChange={load} />
        </section>

        {params && <>
          <section className="panel"><h2>Cálculos</h2><CalculationTable params={params} /></section>
          <section className="panel"><h2>Operaciones</h2><div className="index-search__operation"><label>Clave del registro (1–{params.r})<input type="number" min="1" step="1" inputMode="numeric" value={target} onChange={(event) => setTarget(event.target.value.replace(/\D/g, ''))} /></label><Button onClick={search}>Buscar</Button></div><p className="notice">La referencia ofrece construcción y persistencia de parámetros; la búsqueda recorre los bloques de índice y los punteros calculados para esta clave.</p></section>
          {searchSummary && <section className="panel result-panel"><h2>Resultado de búsqueda</h2><div className="result-grid">{searchSummary.map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div></section>}
        </>}
      </div>
      <div className="index-search__visual">
        <section className="panel"><h2>Visualización de la estructura</h2>{params ? <IndexStructureViz params={params} mode={mode} result={result} /> : <div className="visualization-placeholder"><span>▥</span><p>Configura los parámetros y construye el índice.</p></div>}</section>
        {result && <section className="panel"><h2>Recorrido paso a paso</h2><div className="index-search__step" aria-live="polite"><span>Paso {player.stepIndex + 1} de {player.total}</span><p>{step?.description}</p>{step?.kind === 'index-block' && <small>{isMulti ? `Nivel ${step.levelIndex + 1}` : 'Índice'} · bloque leído {step.blockIndex + 1}</small>}{step?.kind === 'data-block' && <small>Acceso final a datos · B{step.blockIndex + 1}</small>}</div><StepControls {...player} /></section>}
      </div>
    </div>
  </>;
}

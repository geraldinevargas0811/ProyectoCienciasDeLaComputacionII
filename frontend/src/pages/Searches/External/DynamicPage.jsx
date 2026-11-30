import { useMemo, useState } from 'react';
import { Button, PageHeader } from '../../../components/common/UI';
import { OperationsBlock } from '../../../components/search/SearchPanels';
import DynamicViz from '../../../components/external/DynamicViz';
import DynamicStepDetail from '../../../components/external/DynamicStepDetail';
import Tabs from '../../../components/external/Tabs';
import { useStepPlayer } from '../../../components/external/useStepPlayer';
import { generateKeys, validKey, keyLengthError } from '../../../utils/external/dataGenerators';
import { applyDynamicOperation, DYNAMIC_BUCKET_CAPACITY } from '../../../utils/external/dynamicHash';
import { downloadStructure, validSavedRecords } from '../../../utils/external/persistence';

const digitOptions = [['1', '1 dígito'], ['2', '2 dígitos'], ['3', '3 dígitos'], ['4', '4 dígitos']];
const digitsOnly = (value) => String(value ?? '').replace(/\D/g, '');
const TABS = [['total', 'Expansiones totales'], ['partial', 'Expansiones parciales'], ['reductions', 'Expansiones y reducciones']];

export default function DynamicPage() {
  const [tab, setTab] = useState('total');
  const [initial, setInitial] = useState('4');
  const [digits, setDigits] = useState('1');
  const [created, setCreated] = useState(false);
  const [buckets, setBuckets] = useState([]);
  const [accesses, setAccesses] = useState(0);
  const [notice, setNotice] = useState(null);
  const [autoCount, setAutoCount] = useState('10');
  const [sim, setSim] = useState(null);

  const totalSteps = sim?.steps.length ?? 0;
  const player = useStepPlayer(totalSteps);
  const step = sim?.steps?.[player.stepIndex];
  const liveKeys = useMemo(() => buckets.flat(), [buckets]);
  const viewBuckets = step?.buckets ?? buckets;
  const mode = tab === 'partial' ? 'partial' : 'total';

  const create = () => {
    const n = Number(initial);
    if (!Number.isInteger(n) || n < 2 || n % 2 !== 0) { setNotice({ type: 'error', text: 'La cantidad inicial de cubetas debe ser par y mayor o igual a 2.' }); return; }
    setBuckets(Array.from({ length: n }, () => [])); setAccesses(0); setCreated(true); setSim(null);
    setNotice({ type: 'success', text: 'Directorio dinámico creado y vacío.' });
  };

  const operate = (action, raw) => {
    if (!created) return { type: 'error', text: 'Crea la estructura antes de operar.' };
    const key = digitsOnly(raw);
    if (!validKey(key, digits)) return keyLengthError(action === 'insert' ? 'insert' : 'search', digits);
    const result = applyDynamicOperation({ buckets, key, action, mode, initial: Number(initial), accesses });
    if (!result.ok) {
      if (action === 'search' || action === 'delete') { setAccesses(result.accesses); setSim(result); }
      return { type: 'error', text: result.text };
    }
    setBuckets(result.buckets); setAccesses(result.accesses); setSim(result); setNotice(null);
    if (action === 'search') return { type: result.found ? 'success' : 'error', text: `${result.text} Accesos acumulados: ${result.accesses}.` };
    return { type: 'success', text: action === 'insert' ? `Clave ${key} insertada; directorio actualizado (${result.M} cubetas).` : `Clave ${key} eliminada; directorio actualizado (${result.M} cubetas).` };
  };

  const insert = (key) => operate('insert', key);
  const search = (key) => operate('search', key);
  const remove = (key) => operate('delete', key);

  const generate = () => {
    if (!created) return { type: 'error', text: 'Crea la estructura antes de generar claves.' };
    const count = Number(autoCount);
    const available = 10 ** Number(digits) - (Number(digits) === 1 ? 0 : 10 ** (Number(digits) - 1));
    const existing = new Set(liveKeys);
    if (!Number.isInteger(count) || count < 1 || count > available - existing.size) return { type: 'error', text: `Indica una cantidad entre 1 y ${available - existing.size}, según las claves únicas disponibles.` };
    const picked = new Set();
    while (picked.size < count) {
      const candidate = generateKeys(1, Number(digits))?.[0];
      if (!existing.has(candidate)) picked.add(candidate);
    }
    let state = buckets; let used = accesses; const allSteps = [];
    picked.forEach((key) => {
      const result = applyDynamicOperation({ buckets: state, key, action: 'insert', mode, initial: Number(initial), accesses: used });
      state = result.buckets; used = result.accesses; allSteps.push(...result.steps);
    });
    setBuckets(state); setAccesses(used); setSim({ steps: allSteps, buckets: state, M: state.length, records: state.flat().length, accesses: used });
    return { type: 'success', text: `${picked.size} claves insertadas en el directorio dinámico.` };
  };

  const clear = () => {
    if (!created) return { type: 'error', text: 'Crea la estructura antes de limpiarla.' };
    setBuckets(Array.from({ length: Number(initial) }, () => [])); setAccesses(0); setSim(null);
    return { type: 'success', text: 'Estructura vacía; lista para nuevas operaciones.' };
  };

  const save = () => {
    if (!created) return { type: 'error', text: 'Crea la estructura antes de guardar.' };
    downloadStructure('busqueda-dinamica', { initial: Number(initial), digits: Number(digits), mode }, liveKeys.map((key) => ({ key })));
    return { type: 'success', text: 'Estructura dinámica guardada en formato JSON.' };
  };

  const load = (payload) => {
    if (!validSavedRecords(payload, 'busqueda-dinamica')) return { type: 'error', text: 'El archivo no corresponde a una estructura dinámica.' };
    const p = payload.params ?? {}; const n = Number(p.initial); const d = Number(p.digits); const keys = payload.records.map((record) => record.key);
    if (!Number.isInteger(n) || n < 2 || n % 2 || ![1,2,3,4].includes(d) || !['total', 'partial'].includes(p.mode) || new Set(keys).size !== keys.length || keys.some((key) => !validKey(key, d))) return { type: 'error', text: 'El archivo contiene una estructura inconsistente.' };
    let state = Array.from({ length: n }, () => []);
    let used = 0;
    keys.forEach((key) => {
      const result = applyDynamicOperation({ buckets: state, key, action: 'insert', mode: p.mode, initial: n, accesses: used });
      state = result.buckets; used = result.accesses;
    });
    setInitial(String(n)); setDigits(String(d)); setTab(p.mode); setBuckets(state); setAccesses(used); setCreated(true); setSim(null);
    return { type: 'success', text: 'Estructura dinámica cargada correctamente.' };
  };

  const activeBucket = step?.position ?? null;
  const density = buckets.length ? `${((liveKeys.length / (buckets.length * DYNAMIC_BUCKET_CAPACITY)) * 100).toFixed(2)}%` : '—';
  const collision = step?.kind === 'insert' && (step.buckets?.[step.position - 1]?.length ?? 0) > 1;

  return <>
    <PageHeader title="Búsquedas dinámicas por transformación de claves" />
    <Tabs tabs={TABS} active={tab} onChange={(next) => { setTab(next); setSim(null); }} />
    <div className="lab-layout">
      <div className="lab-layout__controls">
        <section className="panel">
          <h2>Crear estructura</h2>
          <div className="form-grid">
            <label>N (cubetas iniciales, par)<input type="number" min="2" step="2" inputMode="numeric" value={initial} disabled={created} onChange={(event) => setInitial(digitsOnly(event.target.value))} /></label>
            <label>Dígitos de las claves<select value={digits} disabled={created} onChange={(event) => setDigits(event.target.value)}>{digitOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          </div>
          <p className="notice">Cada cubeta tiene capacidad primaria para {DYNAMIC_BUCKET_CAPACITY} registros; los excedentes se muestran como desbordamiento. Se expande al alcanzar 82% de ocupación.</p>
          {tab === 'reductions' && <p className="notice">Tras eliminar, se reduce si la ocupación hipotética del siguiente tamaño queda por debajo de 125%.</p>}
          {notice && <p className={`validation-message validation-message--${notice.type}`} role="status">{notice.text}</p>}
          <Button onClick={create}>Crear estructura</Button>
        </section>
        {created && <OperationsBlock unlimited fieldLabel="Clave" insertLabel="Insertar" manualMaxLength={4} maxKeyLength={4} autoCount={{ value: autoCount, onChange: setAutoCount }} onInsert={insert} onGenerate={generate} onSearch={search} onDelete={remove} onClear={clear} onSave={save} onLoad={load} />}
        {created && <section className="panel result-panel"><h2>Estado actual</h2><div className="result-grid"><div><span>Cubetas</span><strong>{buckets.length}</strong></div><div><span>Registros</span><strong>{liveKeys.length}</strong></div><div><span>Densidad</span><strong>{density}</strong></div><div><span>Accesos</span><strong>{accesses}</strong></div></div></section>}
      </div>
      <div className="lab-layout__visual">
        <section className="panel"><h2>Visualización del directorio de cubetas</h2>{created ? <DynamicViz buckets={viewBuckets} activeBucket={activeBucket} reason={step && ['expansion','reduction'].includes(step.kind) ? `M: ${step.Mfrom} → ${step.Mto} cubetas` : null} /> : <div className="visualization-placeholder"><span>▦</span><p>Crea la estructura para comenzar.</p></div>}</section>
        {sim?.steps?.length > 0 && <DynamicStepDetail step={step} stepIndex={player.stepIndex} total={player.total} playing={player.playing} activeBucket={activeBucket} collision={collision} start={player.start} pause={player.pause} next={player.next} reset={player.reset} />}
      </div>
    </div>
  </>;
}

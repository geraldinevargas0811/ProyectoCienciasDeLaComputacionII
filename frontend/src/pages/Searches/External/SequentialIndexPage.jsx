import { useMemo, useState } from 'react';
import { Button, PageHeader } from '../../../components/common/UI';
import { OperationsBlock } from '../../../components/search/SearchPanels';
import IndexFileViz from '../../../components/external/IndexFileViz';
import ExplanationPanel from '../../../components/external/ExplanationPanel';
import ExternalResult from '../../../components/external/ExternalResult';
import { useStepPlayer } from '../../../components/external/useStepPlayer';
import { randomRecordsExcluding, validKey, keyLengthError } from '../../../utils/external/dataGenerators';
import { sqrtBlockSize, sortByKey } from '../../../utils/external/fileBlocks';
import { buildSparseIndex, sequentialIndexSearch } from '../../../utils/external/sequentialIndex';
import { downloadStructure, validSavedRecords } from '../../../utils/external/persistence';

const digitsOnly = (value) => String(value ?? '').replace(/\D/g, '');
const keySizeOptions = [
  ['1', '1 dígito'],
  ['2', '2 dígitos'],
  ['3', '3 dígitos'],
  ['4', '4 dígitos'],
];

// BÚSQUEDA SECUENCIAL — CON ÍNDICES.
export default function SequentialIndexPage() {
  const [count, setCount] = useState('8');
  const [digits, setDigits] = useState('2');
  const [records, setRecords] = useState(null);
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState(null);
  const [timeMs, setTimeMs] = useState(null);
  const [lastTarget, setLastTarget] = useState(null);

  const blockSize = sqrtBlockSize(Number(count) || 1);
  const sorted = useMemo(() => (records && records.length ? sortByKey(records) : []), [records]);
  const indexEntries = useMemo(() => (records && records.length ? buildSparseIndex(sorted, blockSize) : []), [sorted, blockSize]);

  const totalSteps = result?.steps?.length ?? 0;
  const player = useStepPlayer(totalSteps);
  const step = result?.steps?.[player.stepIndex];

  const loaded = records != null;

  const createFile = () => {
    const n = Number(count);
    if (!Number.isInteger(n) || n < 1) { setMessage({ type: 'error', text: 'Indica un tamaño válido para la estructura.' }); return; }
    setRecords([]);
    setResult(null);
    setMessage({ type: 'success', text: 'Estructura creada y vacía: lista para el ingreso de datos.' });
  };

  const generate = () => {
    if (!records) return { type: 'error', text: 'Crea la estructura antes de generar registros.' };
    const n = (Number(count) || 0) - records.length;
    if (n <= 0) return { type: 'error', text: 'La estructura está completa.' };
    const generated = randomRecordsExcluding(n, Number(digits), records.map((record) => record.key));
    if (!generated) return { type: 'error', text: `No es posible generar ${n} claves únicas de ${digits} dígitos.` };
    setRecords(sortByKey([...records, ...generated]));
    setResult(null);
    return { type: 'success', text: `${n} registros aleatorios generados y ordenados por clave.` };
  };

  const insertManual = (raw) => {
    if (!records) return { type: 'error', text: 'Crea la estructura antes de ingresar datos.' };
    const key = String(raw ?? '').replace(/\D/g, '');
    if (!validKey(key, digits)) return keyLengthError('insert', digits);
    if (records.length >= Number(count)) return { type: 'error', text: 'La estructura está completa.' };
    if (records.some((r) => r.key === key)) return { type: 'error', text: 'La estructura no admite claves repetidas.' };
    setRecords(sortByKey([...records, { key }]));
    setResult(null);
    return { type: 'success', text: `Dato ${key} añadido: la estructura se mantiene ordenada.` };
  };

  const runSearch = async (target) => {
    if (!records) return { type: 'error', text: 'Crea la estructura antes de buscar.' };
    if (records.length === 0) return { type: 'error', text: 'Ingresa datos antes de buscar.' };
    if (!validKey(target, digits)) return keyLengthError('search', digits);
    const t0 = performance.now();
    const res = sequentialIndexSearch(sorted, String(target), blockSize);
    setResult({ ...res, key: String(target), indexReads: res.indexReads });
    setLastTarget(String(target));
    setTimeMs(Math.max(1, Math.round(performance.now() - t0)));
    return { type: res.found ? 'success' : 'error', text: res.found ? `Clave ${target} encontrada en el Bloque ${res.block}, posición ${res.position}.` : `La clave ${target} no fue encontrada en la estructura.` };
  };

  const clearFile = () => {
    setRecords([]);
    setResult(null);
    return { type: 'success', text: 'Estructura vacía: lista para ingresar nuevos datos.' };
  };

  const saveFile = () => {
    if (!loaded) return { type: 'error', text: 'Crea la estructura antes de guardar.' };
    downloadStructure('busqueda-secuencial-indice', { count: Number(count), digits: Number(digits) }, sorted);
    return { type: 'success', text: 'Estructura ordenada e índice reconstruible guardados en formato JSON.' };
  };

  const loadFile = (payload) => {
    if (!validSavedRecords(payload, 'busqueda-secuencial-indice')) return { type: 'error', text: 'El archivo no corresponde a una búsqueda secuencial con índices.' };
    const nextCount = Number(payload.params?.count);
    const nextDigits = Number(payload.params?.digits);
    const keys = payload.records.map((record) => record.key);
    if (!Number.isInteger(nextCount) || nextCount < 1 || payload.records.length > nextCount || ![1, 2, 3, 4].includes(nextDigits) || new Set(keys).size !== keys.length || keys.some((key) => !validKey(key, nextDigits))) return { type: 'error', text: 'El archivo contiene una estructura inconsistente.' };
    setCount(String(nextCount)); setDigits(String(nextDigits)); setRecords(sortByKey(payload.records)); setResult(null); setMessage({ type: 'success', text: 'Estructura ordenada cargada; el índice se reconstruyó correctamente.' });
    return { type: 'success', text: 'Estructura ordenada cargada; el índice se reconstruyó correctamente.' };
  };

  const meta = [
    step?.type === 'index' ? `Índice consultado: ${step.indexReads} entrada(s)` : null,
    step?.block != null ? `Bloque leído: ${step.block + 1}` : null,
    step?.type === 'compare' ? `Posición consultada: ${step.position}` : null,
    `Accesos: ${step?.accesses ?? 0}`,
    `Comparaciones: ${step?.comparisons ?? 0}`,
  ].filter(Boolean);

  return (
    <>
      <PageHeader title="Búsqueda secuencial con índices" />
      <div className="lab-layout">
          <div className="lab-layout__controls">
            <section className="panel">
              <h2>Crear estructura</h2>
              <div className="form-grid">
                <label>Tamaño de la estructura (N)<input type="number" min="1" step="1" inputMode="numeric" value={count} disabled={loaded} onChange={(event) => setCount(digitsOnly(event.target.value))} /></label>
                <label>Tamaño de las claves<select value={digits} disabled={loaded} onChange={(event) => setDigits(event.target.value)}>{keySizeOptions.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
              </div>
              <p className="notice">El índice se construye con la última clave de cada bloque y apunta al bloque donde podría estar la clave buscada.</p>
              {message && <p className={`validation-message validation-message--${message.type}`} role="status">{message.text}</p>}
              <Button onClick={createFile}>Crear estructura</Button>
            </section>
            {loaded && (
              <OperationsBlock insertedCount={records?.length ?? 0} total={Number(count) || 0} onInsert={insertManual} onGenerate={generate} onSearch={runSearch} onClear={clearFile} onSave={saveFile} onLoad={loadFile} maxKeyLength={4} manualMaxLength={4} />
            )}
            {result && <ExternalResult result={{ ...result, key: lastTarget }} timeMs={timeMs} />}
          </div>
          <div className="lab-layout__visual">
            <section className="panel">
              <h2>Visualización de la estructura e índices</h2>
              {records != null ? (
                <IndexFileViz
                  records={sorted}
                  blockSize={blockSize}
                  total={Number(count) || 0}
                  indexEntries={indexEntries}
                  activeEntry={step?.type === 'index' ? step.entry : undefined}
                  activeBlock={step?.block != null ? step.block : null}
                  activeSlot={step?.slot ?? null}
                  foundPosition={result?.found ? result.position : null}
                />
              ) : <div className="visualization-placeholder"><span>▥</span><p>Crea la estructura y genera datos para comenzar.</p></div>}
            </section>
            {result && (
              <ExplanationPanel
                {...player}
                currentKey={lastTarget}
                description={step?.description}
                meta={meta}
              />
            )}
          </div>
        </div>
    </>
  );
}

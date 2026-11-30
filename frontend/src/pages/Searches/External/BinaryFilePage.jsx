import { useMemo, useState } from 'react';
import { Button, PageHeader } from '../../../components/common/UI';
import { OperationsBlock } from '../../../components/search/SearchPanels';
import FileBlocks from '../../../components/external/FileBlocks';
import ExplanationPanel from '../../../components/external/ExplanationPanel';
import ExternalResult from '../../../components/external/ExternalResult';
import { useStepPlayer } from '../../../components/external/useStepPlayer';
import { randomRecordsExcluding, validKey, keyLengthError } from '../../../utils/external/dataGenerators';
import { sqrtBlockSize, sortByKey, blockOf } from '../../../utils/external/fileBlocks';
import { binaryFileSearch } from '../../../utils/external/binaryFile';
import { downloadStructure, validSavedRecords } from '../../../utils/external/persistence';

const digitsOnly = (value) => String(value ?? '').replace(/\D/g, '');
const keySizeOptions = [
  ['1', '1 dígito'],
  ['2', '2 dígitos'],
  ['3', '3 dígitos'],
  ['4', '4 dígitos'],
];

// BÚSQUEDA BINARIA.
export default function BinaryFilePage() {
  const [count, setCount] = useState('8');
  const [digits, setDigits] = useState('2');
  const [records, setRecords] = useState(null);
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState(null);
  const [timeMs, setTimeMs] = useState(null);
  const [lastTarget, setLastTarget] = useState(null);

  const blockSize = sqrtBlockSize(Number(count) || 1);
  const sorted = useMemo(() => (records && records.length ? sortByKey(records) : []), [records]);

  const totalSteps = result?.steps?.length ?? 0;
  const player = useStepPlayer(totalSteps);
  const step = result?.steps?.[player.stepIndex];

  const loaded = records != null;

  const createFile = () => {
    const n = Number(count);
    if (!Number.isInteger(n) || n < 1) { setMessage({ type: 'error', text: 'Indica un tamaño válido para la estructura.' }); return; }
    setRecords([]);
    setResult(null);
    setMessage({ type: 'success', text: 'Estructura creada y vacía: lista para el ingreso de registros ordenados.' });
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
    return { type: 'success', text: `Dato ${key} añadido; la estructura mantiene el orden por clave.` };
  };

  const runSearch = async (target) => {
    if (!records) return { type: 'error', text: 'Crea la estructura antes de buscar.' };
    if (records.length === 0) return { type: 'error', text: 'Ingresa datos antes de buscar.' };
    if (!validKey(target, digits)) return keyLengthError('search', digits);
    const t0 = performance.now();
    const res = binaryFileSearch(sorted, String(target), blockSize);
    setResult({ ...res, key: String(target) });
    setLastTarget(String(target));
    setTimeMs(Math.max(1, Math.round(performance.now() - t0)));
    return { type: res.found ? 'success' : 'error', text: res.found ? `Clave ${target} encontrada en la posición ${res.position} del Bloque ${res.block}.` : `La clave ${target} no fue encontrada en la estructura.` };
  };

  const clearFile = () => {
    setRecords([]);
    setResult(null);
    return { type: 'success', text: 'Estructura vacía: lista para ingresar nuevos datos.' };
  };

  const deleteRecord = (target) => {
    if (!records) return { type: 'error', text: 'Crea la estructura antes de eliminar.' };
    if (!validKey(target, digits)) return keyLengthError('search', digits);
    const index = sorted.findIndex((record) => record.key === String(target));
    if (index < 0) return { type: 'error', text: `La clave ${target} no está en la estructura.` };
    setRecords(sorted.filter((_, position) => position !== index)); setResult(null);
    return { type: 'success', text: `Clave ${target} eliminada; el archivo conserva su orden.` };
  };

  const saveFile = () => {
    if (!loaded) return { type: 'error', text: 'Crea la estructura antes de guardar.' };
    downloadStructure('busqueda-binaria-bloques', { count: Number(count), digits: Number(digits) }, sorted);
    return { type: 'success', text: 'Estructura ordenada guardada en formato JSON.' };
  };

  const loadFile = (payload) => {
    if (!validSavedRecords(payload, 'busqueda-binaria-bloques')) return { type: 'error', text: 'El archivo no corresponde a una búsqueda binaria por bloques.' };
    const n = Number(payload.params?.count); const d = Number(payload.params?.digits);
    if (!Number.isInteger(n) || n < 1 || payload.records.length > n || ![1,2,3,4].includes(d) || new Set(payload.records.map((r) => r.key)).size !== payload.records.length || payload.records.some((r) => !validKey(r.key, d))) return { type: 'error', text: 'El archivo contiene una estructura inconsistente.' };
    setCount(String(n)); setDigits(String(d)); setRecords(sortByKey(payload.records)); setResult(null); setMessage({ type: 'success', text: 'Estructura ordenada cargada correctamente.' });
    return { type: 'success', text: 'Estructura ordenada cargada correctamente.' };
  };

  const midPosition = step?.middle != null ? step.middle : null;
  const midBlock = midPosition ? blockOf(midPosition, blockSize) : null;
  const midSlot = midPosition ? (midPosition - 1) % blockSize : null;

  const meta = [
    step?.type === 'compare' ? `Inicio: ${step.lower} · Fin: ${step.upper} · Centro: ${step.middle}` : null,
    step?.type === 'compare' && step.value !== undefined ? `Valor central: ${step.value}` : null,
    step?.type === 'compare' ? `Bloque consultado: ${step.block}` : null,
    `Accesos: ${step?.accesses ?? 0}`,
    `Comparaciones: ${step?.comparisons ?? 0}`,
  ].filter(Boolean);

  return (
    <>
      <PageHeader title="Búsqueda binaria" />
      <div className="lab-layout">
          <div className="lab-layout__controls">
            <section className="panel">
              <h2>Crear estructura</h2>
              <div className="form-grid">
                <label>Tamaño de la estructura (N)<input type="number" min="1" step="1" inputMode="numeric" value={count} disabled={loaded} onChange={(event) => setCount(digitsOnly(event.target.value))} /></label>
                <label>Tamaño de las claves<select value={digits} disabled={loaded} onChange={(event) => setDigits(event.target.value)}>{keySizeOptions.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
              </div>
              <p className="notice">La búsqueda binaria requiere una estructura ordenada por clave.</p>
              {message && <p className={`validation-message validation-message--${message.type}`} role="status">{message.text}</p>}
              <Button onClick={createFile}>Crear estructura</Button>
            </section>
            {loaded && (
              <OperationsBlock insertedCount={records?.length ?? 0} total={Number(count) || 0} onInsert={insertManual} onGenerate={generate} onSearch={runSearch} onDelete={deleteRecord} onClear={clearFile} onSave={saveFile} onLoad={loadFile} maxKeyLength={4} manualMaxLength={4} />
            )}
            {result && <ExternalResult result={{ ...result, key: lastTarget }} timeMs={timeMs} />}
          </div>
          <div className="lab-layout__visual">
            <section className="panel">
              <h2>Visualización de la estructura ordenada</h2>
              {records != null ? (
                <FileBlocks records={sorted} blockSize={blockSize} total={Number(count) || 0} activeBlock={midBlock} activeSlot={midSlot} foundPosition={result?.found ? result.position : null} />
              ) : <div className="visualization-placeholder"><span>⇆</span><p>Crea la estructura y genera datos ordenados para comenzar.</p></div>}
              {step?.type === 'compare' && (
                <div className="interval-bar">Intervalo actual: <b>posición {step.lower}</b> .. <b>posición {step.upper}</b> · centro = <b>{step.middle}</b></div>
              )}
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

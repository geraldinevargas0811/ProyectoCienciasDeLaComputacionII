import { useState } from 'react';
import { Button, PageHeader } from '../../../components/common/UI';
import { OperationsBlock } from '../../../components/search/SearchPanels';
import BlocksGrid from '../../../components/external/BlocksGrid';
import ExplanationPanel from '../../../components/external/ExplanationPanel';
import ExternalResult from '../../../components/external/ExternalResult';
import { useStepPlayer } from '../../../components/external/useStepPlayer';
import { randomRecordsExcluding, validKey, keyLengthError } from '../../../utils/external/dataGenerators';
import { sqrtBlockSize } from '../../../utils/external/fileBlocks';
import { sequentialBlockSearch } from '../../../utils/external/sequentialBlock';
import { downloadStructure, validSavedRecords } from '../../../utils/external/persistence';

const digitsOnly = (value) => String(value ?? '').replace(/\D/g, '');
const keySizeOptions = [
  ['1', '1 dígito'],
  ['2', '2 dígitos'],
  ['3', '3 dígitos'],
  ['4', '4 dígitos'],
];

// BÚSQUEDA SECUENCIAL — USANDO BLOQUES (sección de la BÚSQUEDA SECUENCIAL).
export default function SequentialBlocksPage() {
  const [count, setCount] = useState('8');
  const [digits, setDigits] = useState('2');
  const [records, setRecords] = useState(null);
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState(null);
  const [timeMs, setTimeMs] = useState(null);
  const [lastTarget, setLastTarget] = useState(null);

  const blockSize = sqrtBlockSize(Number(count) || 1);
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
    setRecords([...records, ...generated]);
    setResult(null);
    return { type: 'success', text: `${n} registros aleatorios generados con claves únicas.` };
  };

  const insertManual = (raw) => {
    if (!records) return { type: 'error', text: 'Crea la estructura antes de ingresar datos.' };
    const key = String(raw ?? '').replace(/\D/g, '');
    if (!validKey(key, digits)) return keyLengthError('insert', digits);
    if (records.length >= Number(count)) return { type: 'error', text: 'La estructura está completa.' };
    if (records.some((r) => r.key === key)) return { type: 'error', text: 'La estructura no admite claves repetidas.' };
    setRecords([...records, { key }]);
    setResult(null);
    return { type: 'success', text: `Dato ${key} añadido al final de la estructura.` };
  };

  const runSearch = async (target) => {
    if (!records) return { type: 'error', text: 'Crea la estructura antes de buscar.' };
    if (records.length === 0) return { type: 'error', text: 'Ingresa datos antes de buscar.' };
    if (!validKey(target, digits)) return keyLengthError('search', digits);
    const t0 = performance.now();
    const res = sequentialBlockSearch(records, String(target), blockSize);
    setResult(res);
    setLastTarget(String(target));
    setTimeMs(Math.max(1, Math.round(performance.now() - t0)));
    return { type: res.found ? 'success' : 'error', text: res.found ? `Clave ${target} encontrada en el Bloque ${res.block}, posición ${res.position}.` : `La clave ${target} no fue encontrada en la estructura.` };
  };

  const clearFile = () => {
    setRecords([]);
    setResult(null);
    return { type: 'success', text: 'Estructura vacía: lista para ingresar nuevos datos.' };
  };

  const deleteRecord = (target) => {
    if (!records) return { type: 'error', text: 'Crea la estructura antes de eliminar.' };
    if (!validKey(target, digits)) return keyLengthError('search', digits);
    const index = records.findIndex((record) => record.key === String(target));
    if (index < 0) return { type: 'error', text: `La clave ${target} no está en la estructura.` };
    setRecords(records.filter((_, position) => position !== index));
    setResult(null);
    return { type: 'success', text: `Clave ${target} eliminada de la posición ${index + 1}.` };
  };

  const saveFile = () => {
    if (!loaded) return { type: 'error', text: 'Crea la estructura antes de guardar.' };
    downloadStructure('busqueda-secuencial-bloques', { count: Number(count), digits: Number(digits) }, records);
    return { type: 'success', text: 'Estructura guardada en formato JSON.' };
  };

  const loadFile = (payload) => {
    if (!validSavedRecords(payload, 'busqueda-secuencial-bloques')) return { type: 'error', text: 'El archivo no corresponde a una búsqueda secuencial por bloques.' };
    const nextCount = Number(payload.params?.count);
    const nextDigits = Number(payload.params?.digits);
    const unique = new Set(payload.records.map((record) => record.key));
    if (!Number.isInteger(nextCount) || nextCount < 1 || payload.records.length > nextCount || ![1,2,3,4].includes(nextDigits) || unique.size !== payload.records.length || payload.records.some((record) => !validKey(record.key, nextDigits))) return { type: 'error', text: 'El archivo contiene una estructura inconsistente.' };
    setCount(String(nextCount)); setDigits(String(nextDigits)); setRecords(payload.records); setResult(null); setMessage({ type: 'success', text: 'Estructura cargada correctamente.' });
    return { type: 'success', text: 'Estructura cargada correctamente.' };
  };

  const activeSlot = step?.slot ?? null;
  const activeBlock = step?.block ?? null;

  const meta = [
    activeBlock != null ? `Bloque consultado: ${activeBlock + 1}` : null,
    `Accesos: ${step?.accesses ?? 0}`,
    `Comparaciones: ${step?.comparisons ?? 0}`,
  ].filter(Boolean);

  return (
    <>
      <PageHeader title="Búsqueda secuencial usando bloques" />
      <div className="lab-layout">
          <div className="lab-layout__controls">
            <section className="panel">
              <h2>Crear estructura</h2>
              <div className="form-grid">
                <label>Tamaño de la estructura (N)<input type="number" min="1" step="1" inputMode="numeric" value={count} disabled={loaded} onChange={(event) => setCount(digitsOnly(event.target.value))} /></label>
                <label>Tamaño de las claves<select value={digits} disabled={loaded} onChange={(event) => setDigits(event.target.value)}>{keySizeOptions.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
              </div>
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
              <h2>Visualización de la estructura</h2>
              {records != null ? (
                <BlocksGrid records={records} blockSize={blockSize} total={Number(count) || 0} activeBlock={activeBlock} activeSlot={activeSlot} foundPosition={result?.found ? result.position : null} />
              ) : <div className="visualization-placeholder"><span>▤</span><p>Crea la estructura para comenzar.</p></div>}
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

import { useEffect, useState } from 'react';
import { Button, PageHeader } from '../../../components/common/UI';
import { OperationsBlock } from '../../../components/search/SearchPanels';
import HashTableViz from '../../../components/external/HashTableViz';
import BucketDirectory from '../../../components/external/BucketDirectory';
import ExplanationPanel from '../../../components/external/ExplanationPanel';
import Tabs from '../../../components/external/Tabs';
import { useStepPlayer } from '../../../components/external/useStepPlayer';
import { randomRecordsExcluding, validKey, keyLengthError } from '../../../utils/external/dataGenerators';
import { HASH_ORDER } from '../../../utils/external/hashFunctions';
import { buildBucketFile, searchBucketFile } from '../../../utils/external/buckets';
import { downloadStructure, validSavedRecords } from '../../../utils/external/persistence';

const digitOptions = [
  ['1', '1 dígito'],
  ['2', '2 dígitos'],
  ['3', '3 dígitos'],
  ['4', '4 dígitos'],
];
const digitsOnly = (value) => String(value ?? '').replace(/\D/g, '');

const HASH_LABELS = {
  modulo: 'Función módulo',
  cuadrado: 'Función cuadrado',
  truncamiento: 'Función truncamiento',
  plegamiento: 'Función plegamiento',
  conversion: 'Función conversión de bases',
};

export default function FuncHashPage() {
  const [tab, setTab] = useState('modulo');
  const [size, setSize] = useState('10');
  const [digits, setDigits] = useState('2');
  const [keyCount, setKeyCount] = useState('10');
  const [capacity, setCapacity] = useState('2');
  const [keys, setKeys] = useState([]);
  const [created, setCreated] = useState(false);
  const [createMessage, setCreateMessage] = useState(null);

  const [bucketData, setBucketData] = useState(null);

  const activeFunction = tab;

  const shownSteps = bucketData?.steps ?? [];
  const total = shownSteps.length;
  const player = useStepPlayer(total);
  const step = shownSteps[player.stepIndex];

  // Progreso del ingreso: la cuadrícula de la función se llena clave por clave
  // según el estado actual del directorio de cubetas (mismo recorrido).
  const placedPositions = (() => {
    if (!step?.directory) return null;
    const map = {};
    step.directory.forEach((cubeta, index) => {
      const keys = cubeta.blocks.flat();
      if (keys.length) map[index + 1] = keys;
    });
    return map;
  })();
  const gridActivePosition = step?.type === 'insert' ? step.position : undefined;
  const finalPositions = bucketData?.directory?.reduce((positions, bucket, index) => {
    const stored = bucket.blocks.flat();
    if (stored.length) positions[index + 1] = stored;
    return positions;
  }, {}) ?? {};

  useEffect(() => {
    setBucketData(created ? buildBucketFile({ keys, size: Number(size), capacity: Number(capacity), hashFunction: tab }) : null);
  }, [tab]);

  const createFile = () => {
    const M = Number(size);
    if (!Number.isInteger(M) || M < 2) { setCreateMessage({ type: 'error', text: 'El número de posiciones debe ser un entero mayor o igual a 2.' }); return; }
    if (!Number.isInteger(Number(capacity)) || Number(capacity) < 1) { setCreateMessage({ type: 'error', text: 'La capacidad por cubeta debe ser un entero positivo.' }); return; }
    setCreated(true);
    setKeys([]);
    setBucketData(buildBucketFile({ keys: [], size: M, capacity: Number(capacity), hashFunction: activeFunction }));
    setCreateMessage({ type: 'success', text: 'Estructura creada y vacía: lista para el ingreso de claves.' });
  };

  const addKey = (raw) => {
    if (!created) return { type: 'error', text: 'Crea la estructura antes de ingresar claves.' };
    const key = String(raw ?? '').replace(/\D/g, '');
    if (!key) return { type: 'error', text: 'Indica una clave a ingresar.' };
    if (!validKey(key, digits)) return keyLengthError('insert', digits);
    if (keys.includes(key)) return { type: 'error', text: 'La estructura no admite claves repetidas.' };
    setKeys((current) => [...current, key]);
    const built = buildBucketFile({ keys: [...keys, key], size: Number(size), capacity: Number(capacity), hashFunction: activeFunction });
    setBucketData(built);
    return { type: 'success', text: `Clave ${key} insertada en la cubeta ${built.directory.findIndex((bucket) => bucket.blocks.flat().includes(key)) + 1}.` };
  };

  const searchKey = (target) => {
    if (!created) return { type: 'error', text: 'Crea la estructura antes de buscar.' };
    if (!validKey(target, digits)) return keyLengthError('search', digits);
    if (!keys.length) return { type: 'error', text: 'Ingresa claves antes de buscar.' };
    const built = buildBucketFile({ keys, size: Number(size), capacity: Number(capacity), hashFunction: activeFunction });
    const result = searchBucketFile(String(target), { directory: built.directory, size: Number(size), capacity: Number(capacity), hashFunction: activeFunction });
    setBucketData({ ...built, steps: result.steps, directory: result.directory });
    return { type: result.found ? 'success' : 'error', text: result.found ? `Clave ${target} encontrada en la cubeta ${result.bucket}, bloque ${result.block + 1}, acceso(s): ${result.accesses}.` : `Clave ${target} no encontrada; se consultó la cubeta ${result.bucket} con ${result.accesses} acceso(s).` };
  };

  const deleteKey = (target) => {
    if (!created) return { type: 'error', text: 'Crea la estructura antes de eliminar.' };
    if (!validKey(target, digits)) return keyLengthError('search', digits);
    if (!keys.includes(String(target))) return { type: 'error', text: `La clave ${target} no está en el archivo.` };
    const next = keys.filter((key) => key !== String(target));
    setKeys(next);
    const built = buildBucketFile({ keys: next, size: Number(size), capacity: Number(capacity), hashFunction: activeFunction });
    setBucketData(built);
    return { type: 'success', text: `Clave ${target} eliminada; el directorio fue reorganizado correctamente.` };
  };

  const saveFile = () => {
    if (!created) return { type: 'error', text: 'Crea la estructura antes de guardar.' };
    downloadStructure('hash-externo', { size: Number(size), digits: Number(digits), capacity: Number(capacity), hashFunction: activeFunction }, keys.map((key) => ({ key })));
    return { type: 'success', text: 'Estructura hash guardada en formato JSON.' };
  };

  const loadFile = (payload) => {
    if (!validSavedRecords(payload, 'hash-externo')) return { type: 'error', text: 'El archivo no corresponde a una estructura hash externa.' };
    const p = payload.params ?? {}; const m = Number(p.size); const d = Number(p.digits); const c = Number(p.capacity);
    const nextKeys = payload.records.map((record) => record.key);
    if (!Number.isInteger(m) || m < 2 || ![1,2,3,4].includes(d) || !Number.isInteger(c) || c < 1 || !HASH_ORDER.includes(p.hashFunction) || new Set(nextKeys).size !== nextKeys.length || nextKeys.some((key) => !validKey(key, d))) return { type: 'error', text: 'El archivo contiene una estructura inconsistente.' };
    setSize(String(m)); setDigits(String(d)); setCapacity(String(c)); setTab(p.hashFunction); setCreated(true); setKeys(nextKeys);
    setBucketData(buildBucketFile({ keys: nextKeys, size: m, capacity: c, hashFunction: p.hashFunction }));
    return { type: 'success', text: 'Estructura hash cargada correctamente.' };
  };

  const clearKeys = () => {
    setKeys([]);
    setBucketData(buildBucketFile({ keys: [], size: Number(size), capacity: Number(capacity), hashFunction: activeFunction }));
    return { type: 'success', text: 'Claves vacías: lista para ingresar nuevas claves.' };
  };

  const generateRandom = () => {
    if (!created) return { type: 'error', text: 'Crea la estructura antes de generar claves.' };
    const target = Math.max(0, (Number(keyCount) || 0) - keys.length);
    if (target === 0) return { type: 'success', text: 'Ya tienes las claves a ingresar.' };
    const generatedRecords = randomRecordsExcluding(target, Number(digits), keys);
    if (!generatedRecords) return { type: 'error', text: `No es posible generar ${target} claves únicas adicionales de ${digits} dígitos.` };
    const generated = generatedRecords.map((record) => record.key);
    const merged = [...keys, ...generated];
    setKeys(merged);
    setBucketData(buildBucketFile({ keys: merged, size: Number(size), capacity: Number(capacity), hashFunction: activeFunction }));
    return { type: 'success', text: `${generated.length} claves generadas y añadidas: revisa las claves a ingresar.` };
  };

  const meta = [];
  if (['init', 'insert', 'done'].includes(step?.type)) {
    if (step?.position != null) meta.push(`Cubeta: ${step.position}`);
    if (step?.type === 'insert') meta.push(`Desbordamientos: ${step.collisions}`);
    meta.push(`Accesos: ${step?.accesses ?? 0}`);
  } else {
    if (step?.position != null) meta.push(`Cubeta: ${step.position}`);
    meta.push(`Accesos: ${step?.accesses ?? 0}`);
  }
  const currentKey = step?.key ?? null;

  return (
    <>
      <PageHeader title="Búsqueda por transformación de claves" />
      <Tabs
        tabs={HASH_ORDER.map((fn) => [fn, HASH_LABELS[fn]])}
        active={tab}
        onChange={setTab}
      />

      <div className="lab-layout">
        <div className="lab-layout__controls">
          <section className="panel">
            <h2>Crear estructura</h2>
            <div className="form-grid">
              <label>M (tamaño de la estructura — nº de posiciones)<input type="number" min="2" step="1" inputMode="numeric" value={size} disabled={created} onChange={(event) => setSize(digitsOnly(event.target.value))} /></label>
              <label>Dígitos de las claves<select value={digits} disabled={created} onChange={(event) => { setDigits(event.target.value); setKeys([]); }}>{digitOptions.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
              <label>Nº de claves a generar<input type="number" min="1" step="1" inputMode="numeric" value={keyCount} onChange={(event) => setKeyCount(digitsOnly(event.target.value))} /></label>
              <label>Capacidad por cubeta (C)<input type="number" min="1" step="1" inputMode="numeric" value={capacity} disabled={created} onChange={(event) => setCapacity(digitsOnly(event.target.value))} /></label>
            </div>
            {createMessage && <p className={`validation-message validation-message--${createMessage.type}`} role="status">{createMessage.text}</p>}
            <Button onClick={createFile}>Crear estructura</Button>
          </section>

          {created && (
            <OperationsBlock unlimited fieldLabel="Clave" insertedCount={keys.length} total={Number(keyCount) || 0} maxKeyLength={4} manualMaxLength={4} onInsert={addKey} onGenerate={generateRandom} onSearch={searchKey} onDelete={deleteKey} onClear={clearKeys} onSave={saveFile} onLoad={loadFile}>
              {keys.length > 0 && (
                <div className="keys-panel keys-panel--embed">
                  <p>{keys.join(' → ')}</p>
                  <small>Se transformarán en exactamente este orden con la función seleccionada.</small>
                </div>
              )}
            </OperationsBlock>
          )}
        </div>

        <div className="lab-layout__visual">
          {bucketData ? (
            <>
              <section className="panel">
                <h2>Visualización de la tabla hash (transformación de claves)</h2>
                <HashTableViz size={Number(size)} byPosition={placedPositions ?? finalPositions} activePosition={gridActivePosition} />
              </section>
              <section className="panel">
                <h2>Visualización de la estructura de cubetas</h2>
                <BucketDirectory
                  directory={step?.directory ?? bucketData.directory}
                  capacity={Number(capacity) || 2}
                  activeBucket={step?.position}
                />
                {bucketData.collisions.length > 0 && (
                  <div className="panel__aside">
                    <strong>{bucketData.collisions.length} desbordamiento(s)</strong>
                    <p>Las cubetas llenas enlazaron bloques de desbordamiento para no perder ninguna clave (la estrategia que resuelve la colisión).</p>
                  </div>
                )}
              </section>
            </>
          ) : created ? (
            <section className="panel">
              <h2>Visualización de la tabla hash (transformación de claves)</h2>
              <HashTableViz size={Number(size)} />
            </section>
          ) : <div className="visualization-placeholder"><span>⌗</span><p>Crea la estructura y calcula las posiciones para comenzar.</p></div>}

          {shownSteps.length > 0 && (
            <ExplanationPanel
              {...player}
              currentKey={currentKey}
              description={step?.text ?? step?.description}
              meta={meta}
            />
          )}
        </div>
      </div>
    </>
  );
}

// BÚSQUEDAS DINÁMICAS POR TRANSFORMACIÓN DE CLAVES
//
// Modelo según las notas del profesor:
//  - EXPANSIONES TOTALES:  T = 2^c · N. Cada expansión duplica el número de
//    cubetas (N = cubetas iniciales, c = número de expansiones) y redistribuye
//    TODOS los registros.
//  - EXPANSIONES PARCIALES: T = (1.5)^c · N. La tabla crece en un factor ≈ 1.5
//    y solo se redistribuyen los registros de las cubetas saturadas; las demás
//    cubetas permanecen intactas.
//  - REDUCCIONES TOTALES Y PARCIALES: proceso contrario; ocurren cuando la
//    densidad de ocupación baja de un umbral. Permiten reducir la estructura
//    cuando ya no se necesitan tantas cubetas.
//
// La dirección de un registro se calcula como H(K) = (K mod M) + 1 sobre el
// tamaño vigente M del directorio. Los accesos a disco acumulan: 1 por
// inserción/eliminación y 2 por registro redistribuido (releer + reescribir).

const hashFor = (key, m) => (parseInt(key, 10) % m) + 1;
const countRecords = (buckets) => buckets.reduce((acc, b) => acc + b.length, 0);
const cloneBuckets = (buckets) => buckets.map((b) => [...b]);
export const DYNAMIC_BUCKET_CAPACITY = 3;
export const DYNAMIC_EXPANSION_THRESHOLD = 0.82;
export const DYNAMIC_REDUCTION_THRESHOLD = 1.25;

const occupancy = (buckets) => countRecords(buckets) / (buckets.length * DYNAMIC_BUCKET_CAPACITY);

// El taller define dos expansiones parciales por cada duplicación: N → 1.5N → 2N.
// Así se obtiene la secuencia 2, 3, 4, 6, 8, 12, 16… (para N=2).
function partialSize(initial, stage) {
  const factor = (stage % 2 ? 1.5 : 1) * (2 ** Math.floor(stage / 2));
  return Math.round(initial * factor);
}

function nextPartialSize(current, initial) {
  for (let stage = 1; stage <= 128; stage += 1) {
    const candidate = partialSize(initial, stage);
    if (candidate > current) return candidate;
  }
  throw new Error('No se pudo calcular el siguiente tamaño del directorio.');
}

function previousPartialSize(current, initial) {
  let previous = initial;
  for (let stage = 1; stage <= 128; stage += 1) {
    const candidate = partialSize(initial, stage);
    if (candidate === current) return previous;
    if (candidate > current) break;
    previous = candidate;
  }
  // Un directorio guardado por esta aplicación siempre pertenece a la secuencia.
  // Mantener el error explícito evita aplicar una reducción arbitraria a archivos inválidos.
  throw new Error('El tamaño actual no pertenece a la secuencia de expansiones parciales.');
}

/** Ejecuta una operación CRUD sobre el directorio dinámico vigente. */
export function applyDynamicOperation({ buckets, key, action, mode = 'total', initial = 2, high = DYNAMIC_EXPANSION_THRESHOLD, low = DYNAMIC_REDUCTION_THRESHOLD, accesses = 0 }) {
  let current = cloneBuckets(buckets);
  let M = current.length;
  let reads = accesses;
  const steps = [];
  const snapshot = () => cloneBuckets(current);
  const density = () => occupancy(current).toFixed(2);
  const addStep = (kind, details = {}) => steps.push({ kind, M, accesses: reads, buckets: snapshot(), density: density(), ...details });
  const all = current.flat();
  const existing = all.includes(String(key));
  if (action === 'insert' && existing) return { ok: false, found: true, steps, buckets: current, accesses: reads, text: `La clave ${key} ya existe.` };
  const position = (Number(key) % M) + 1;
  if (action === 'search') {
    reads += 1;
    const found = current[position - 1]?.includes(String(key)) ?? false;
    addStep('search', { key: String(key), position, found, description: found ? `Clave ${key} encontrada en la cubeta ${position}.` : `Clave ${key} no encontrada en la cubeta ${position}.` });
    return { ok: true, found, steps, buckets: current, accesses: reads, records: countRecords(current), M, density: density(), text: found ? `Clave ${key} encontrada.` : `Clave ${key} no está en la estructura.` };
  }
  if (action === 'delete' && !existing) {
    reads += 1;
    addStep('search', { key: String(key), position, found: false, description: `No se encontró la clave ${key} en la cubeta ${position}; no se modificó el archivo.` });
    return { ok: false, found: false, steps, buckets: current, accesses: reads, text: `La clave ${key} no está en la estructura.` };
  }
  reads += 1;
  if (action === 'insert') current[position - 1].push(String(key));
  else if (action === 'delete') current = current.map((bucket) => bucket.filter((value) => value !== String(key)));
  addStep(action === 'insert' ? 'insert' : 'remove', {
    key: String(key), position, found: true,
    description: action === 'insert' ? `Clave ${key} insertada en la cubeta ${position} usando H(K) = (K mod ${M}) + 1.` : action === 'delete' ? `Clave ${key} eliminada de la estructura.` : `Clave ${key} encontrada en la cubeta ${position}.`,
  });
  const resize = (kind, nextM) => {
    const before = M; const entries = current.flat();
    current = Array.from({ length: nextM }, () => []);
    entries.forEach((entry) => current[(Number(entry) % nextM)] .push(entry));
    M = nextM; reads += entries.length * 2;
    addStep(kind, { Mfrom: before, Mto: M, mode, moved: entries.length, kept: 0, description: `${kind === 'expansion' ? 'Expansión' : 'Reducción'} ${mode === 'total' ? 'total' : 'parcial'}: se reorganizaron ${entries.length} registro(s) (${before} → ${M} cubetas).` });
  };
  if (action === 'insert') {
    while (occupancy(current) >= high) resize('expansion', mode === 'total' ? M * 2 : nextPartialSize(M, Number(initial)));
  } else if (action === 'delete') {
    while (M > initial) {
      const smaller = mode === 'total' ? Math.max(Number(initial), Math.floor(M / 2)) : previousPartialSize(M, Number(initial));
      if (smaller === M || countRecords(current) / (smaller * DYNAMIC_BUCKET_CAPACITY) >= low) break;
      resize('reduction', smaller);
    }
  }
  return { ok: true, found: action !== 'insert', steps, buckets: current, accesses: reads, records: countRecords(current), M, density: density() };
}

/**
 * Ejecuta la simulación dinámica completa y devuelve los pasos.
 * @param {object} options
 *   keys           claves a insertar (en orden).
 *   initial        número inicial de cubetas N.
 *   mode           'total' | 'partial' (tipo de expansión/reducción).
 *   high           umbral de densidad que dispara la expansión.
 *   low            umbral de densidad que dispara la reducción.
 *   reduce         true → después de insertar elimina claves para provocar reducciones.
 */
export function runDynamicSim({ keys, initial, mode = 'total', high = DYNAMIC_EXPANSION_THRESHOLD, low = DYNAMIC_REDUCTION_THRESHOLD, reduce = false }) {
  let M = initial;
  let expansions = 0;
  let buckets = Array.from({ length: M }, () => []);
  let accesses = 0;
  const steps = [];
  const snapshot = () => cloneBuckets(buckets);
  const density = () => occupancy(buckets);
  const formula = mode === 'total' ? 'T = 2^c · N' : 'T ≈ (1.5)^c · N';

  steps.push({
    kind: 'init',
    M,
    c: 0,
    accesses,
    buckets: snapshot(),
    density: density().toFixed(2),
    description: `Directorio inicial: N = ${M} cubetas vacías. Modelo de referencia: ${formula}. Cada inserción genera un acceso a disco y la densidad = registros / cubetas se observa en todo momento.`,
  });

  // EXPANSIÓN: duplica (total) o crece ≈1.5 veces (parcial) el directorio.
  const expand = () => {
    const before = countRecords(buckets);
    const beforeAccesses = accesses;
    const Mfrom = M;
    let moved = 0;
    let kept = 0;

    if (mode === 'total') {
      // Se duplican las cubetas y se redistribuyen TODOS los registros.
      const all = buckets.flat();
      buckets = Array.from({ length: M * 2 }, () => []);
      all.forEach((key) => { buckets[hashFor(key, M * 2) - 1].push(key); });
      moved = all.length;
      M *= 2;
      expansions += 1;
    } else {
      // El material académico define el tamaño por etapas y vuelve a calcular
      // H(K) para TODAS las claves cada vez que cambia el módulo.
      const newM = nextPartialSize(M, initial);
      const all = buckets.flat();
      buckets = Array.from({ length: newM }, () => []);
      all.forEach((key) => { buckets[hashFor(key, newM) - 1].push(key); });
      moved = all.length;
      M = newM;
      expansions += 1;
    }

    accesses += 2 * before;
    steps.push({
      kind: 'expansion',
      mode,
      c: expansions,
      Mfrom,
      Mto: M,
      moved,
      kept,
      accesses,
      accessBefore: beforeAccesses,
      buckets: snapshot(),
      density: density().toFixed(2),
      description: mode === 'total'
        ? `EXPANSIÓN TOTAL: la densidad alcanzó el umbral (${high}). T = 2^${expansions} · ${initial} = ${M} cubetas: se duplica el directorio y se redistribuyen TODOS los registros (${before}). Accesos: ${beforeAccesses} antes → ${accesses} después (la redistribución relee y reescribe cada registro).`
        : `EXPANSIÓN PARCIAL: la densidad alcanzó el umbral (${high}). El directorio avanza a ${M} cubetas en la secuencia parcial y se recalcula H(K) para todas las claves (${moved}). Accesos: ${beforeAccesses} antes → ${accesses} después.`,
    });
  };

  // REDUCCIÓN: proceso contrario a la expansión.
  const reduceFile = () => {
    if (M <= initial) return;
    const before = countRecords(buckets);
    const beforeAccesses = accesses;
    const Mfrom = M;
    let moved = 0;
    let kept = 0;

    if (mode === 'total') {
      // Se reduce a la mitad y se redistribuyen todos los registros.
      const half = Math.floor(M / 2);
      const all = buckets.flat();
      buckets = Array.from({ length: half }, () => []);
      all.forEach((key) => { buckets[hashFor(key, half) - 1].push(key); });
      moved = all.length;
      M = half;
    } else {
      // Se reduce ≈ 1/1.5 y se reorganizan solo las cubetas poco ocupadas.
      const newM = previousPartialSize(M, initial);
      if (newM >= M) return;
      const next = Array.from({ length: newM }, () => []);
      const all = buckets.flat();
      all.forEach((key) => { next[hashFor(key, newM) - 1].push(key); });
      moved = all.length;
      buckets = next;
      M = newM;
    }

    expansions = Math.max(0, expansions - 1);
    accesses += 2 * before;
    steps.push({
      kind: 'reduction',
      mode,
      c: expansions,
      Mfrom,
      Mto: M,
      moved,
      kept,
      accesses,
      accessBefore: beforeAccesses,
      buckets: snapshot(),
      density: density().toFixed(2),
      description: mode === 'total'
        ? `REDUCCIÓN TOTAL: la densidad bajó del umbral (${low}). El directorio se reduce a la mitad (${Mfrom} → ${M} cubetas) y todos los registros (${before}) se redistribuyen. Accesos: ${beforeAccesses} antes → ${accesses} después. Es el proceso contrario a una expansión total.`
        : `REDUCCIÓN PARCIAL: la ocupación hipotética del siguiente tamaño queda por debajo de ${low}. El directorio retrocede en la secuencia parcial (${Mfrom} → ${M}) y se recalcula H(K) para todas las claves (${moved}). Accesos: ${beforeAccesses} antes → ${accesses} después.`,
    });
  };

  keys.forEach((key) => {
    const position = hashFor(key, M);
    buckets[position - 1].push(String(key));
    accesses += 1;
    const currentDensity = density();
    steps.push({
      kind: 'insert',
      key: String(key),
      position,
      M,
      c: expansions,
      accesses,
      buckets: snapshot(),
      density: currentDensity.toFixed(2),
      description: `Clave ${key}: H(K) = (K mod ${M}) + 1 = ${position}. Se almacena en la Cubeta ${position}. Densidad actual: ${currentDensity.toFixed(2)}.`,
    });
    if (currentDensity >= high) expand();
  });

  if (reduce) {
    // Elimina claves (las de posición impar de la lista) para provocar las
    // reducciones y demostrar el proceso contrario a la expansión.
    steps.push({
      kind: 'note',
      M,
      c: expansions,
      accesses,
      buckets: snapshot(),
      density: density().toFixed(2),
      description: `Para demostrar las REDUCCIONES se eliminarán registros del archivo hasta que la densidad baje del umbral (${low}).`,
    });
    const removable = keys.filter((_, index) => index % 2 === 1);
    removable.forEach((key) => {
      let removed = false;
      buckets = buckets.map((block) => {
        const i = block.indexOf(String(key));
        if (i >= 0) { block.splice(i, 1); removed = true; }
        return block;
      });
      if (!removed) return;
      accesses += 1;
      const currentDensity = density();
      steps.push({
        kind: 'remove',
        key: String(key),
        M,
        c: expansions,
        accesses,
        buckets: snapshot(),
        density: currentDensity.toFixed(2),
        description: `Se elimina la clave ${key} del archivo. Densidad actual: ${currentDensity.toFixed(2)}.`,
      });
      while (M > initial) {
        const smaller = mode === 'total' ? Math.max(initial, Math.floor(M / 2)) : previousPartialSize(M, initial);
        if (countRecords(buckets) / (smaller * DYNAMIC_BUCKET_CAPACITY) >= low) break;
        reduceFile();
      }
    });
  }

  return {
    steps,
    result: {
      M,
      c: expansions,
      records: countRecords(buckets),
      accesses,
      buckets: snapshot(),
    },
  };
}

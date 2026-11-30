const floor = Math.floor;
const ceil = Math.ceil;
const positiveInteger = (value) => Number.isSafeInteger(Number(value)) && Number(value) > 0;

export function calculateIndex({ mode, type, r, B, R, Ri }) {
  if (!['one', 'multi'].includes(mode) || !['primario', 'secundario'].includes(type)) {
    return { ok: false, error: 'Selecciona una modalidad y un tipo de índice válidos.' };
  }
  if (![r, B, R, Ri].every(positiveInteger)) {
    return { ok: false, error: 'r, B, R y Ri deben ser enteros positivos.' };
  }
  const values = [r, B, R, Ri].map(Number);
  [r, B, R, Ri] = values;
  if (R > B) return { ok: false, error: 'El tamaño del registro de datos (R) no puede superar el bloque (B).' };
  if (Ri > B) return { ok: false, error: 'El tamaño de la entrada de índice (Ri) no puede superar el bloque (B).' };

  const bfr = floor(B / R);
  const b = ceil(r / bfr);
  const bfri = floor(B / Ri);
  const ri = type === 'primario' ? b : r;
  const bi = ceil(ri / bfri);
  const accesosSinIndice = ceil(Math.log2(b));
  const base = { mode, type, r, B, R, Ri, bfr, b, bfri, ri, bi, accesosSinIndice };

  if (mode === 'one') {
    return { ok: true, params: { ...base, accesosConIndice: ceil(Math.log2(bi)) + 1 } };
  }

  if (bfri < 2 && ri > 1) {
    return { ok: false, error: 'El fanout debe ser al menos 2 para que el índice multinivel se reduzca hasta una raíz.' };
  }
  const levels = [];
  let entries = ri;
  while (true) {
    const blocks = ceil(entries / bfri);
    levels.push({ entryCount: entries, blockCount: blocks });
    if (blocks <= 1) break;
    entries = blocks;
    if (levels.length >= 64) return { ok: false, error: 'Los parámetros producen más niveles de los que se pueden representar con seguridad.' };
  }
  const t = levels.length;
  const tLog = ri === 1 ? 0 : Math.log(ri) / Math.log(bfri);
  return { ok: true, params: { ...base, fo: bfri, riBase: ri, levels, t, tLog, accesos: t + 1 } };
}

export function getLevelEntry(params, levelIndex, entryIndex) {
  const level = params.levels[levelIndex];
  if (!level || entryIndex < 0 || entryIndex >= level.entryCount) return null;
  if (levelIndex === 0) {
    if (params.type === 'primario') {
      const dataBlock = entryIndex;
      return { key: dataBlock * params.bfr + 1, pointerBlock: dataBlock, target: `Datos B${dataBlock + 1}` };
    }
    const record = entryIndex;
    const dataBlock = floor(record / params.bfr);
    return { key: record + 1, pointerBlock: dataBlock, slot: record % params.bfr, target: `Datos B${dataBlock + 1}, registro ${(record % params.bfr) + 1}` };
  }
  const childBlock = entryIndex;
  const childFirstEntry = childBlock * params.fo;
  const first = getLevelEntry(params, levelIndex - 1, childFirstEntry);
  return first ? { key: first.key, pointerBlock: childBlock, target: `Nivel ${levelIndex}, B${childBlock + 1}` } : null;
}

export function getIndexBlock(params, levelIndex, blockIndex) {
  const isOneLevel = params.mode === 'one';
  const level = isOneLevel ? { entryCount: params.ri, blockCount: params.bi } : params.levels[levelIndex];
  if (!level || blockIndex < 0 || blockIndex >= level.blockCount) return [];
  const fanout = isOneLevel ? params.bfri : params.fo;
  const start = blockIndex * fanout;
  const end = Math.min(start + fanout, level.entryCount);
  const entries = [];
  for (let index = start; index < end; index += 1) entries.push({ ...(isOneLevel ? getOneLevelEntry(params, index) : getLevelEntry(params, levelIndex, index)), index });
  return entries;
}

function locateIndexBlock(params, target, levelIndex) {
  const count = params.mode === 'one' ? params.bi : params.levels[levelIndex].blockCount;
  let low = 0;
  let high = count - 1;
  const steps = [];
  let candidate = 0;
  while (low <= high) {
    const middle = floor((low + high) / 2);
    const entries = params.mode === 'one'
      ? (() => {
        const start = middle * params.bfri;
        const size = Math.min(params.bfri, params.ri - start);
        return size > 0 ? [getOneLevelEntry(params, start)] : [];
      })()
      : getIndexBlock(params, levelIndex, middle);
    const firstKey = entries[0]?.key ?? Infinity;
    steps.push({ kind: 'index-block', levelIndex, blockIndex: middle, firstKey, low, high, description: `Lectura del bloque de índice ${middle + 1}: su primera clave es ${firstKey}.` });
    if (firstKey <= target) { candidate = middle; low = middle + 1; }
    else high = middle - 1;
  }
  return { blockIndex: candidate, steps };
}

function getOneLevelEntry(params, entryIndex) {
  if (params.type === 'primario') {
    return { key: entryIndex * params.bfr + 1, pointerBlock: entryIndex, target: `Datos B${entryIndex + 1}`, index: entryIndex };
  }
  const dataBlock = floor(entryIndex / params.bfr);
  return { key: entryIndex + 1, pointerBlock: dataBlock, slot: entryIndex % params.bfr, target: `Datos B${dataBlock + 1}, registro ${(entryIndex % params.bfr) + 1}`, index: entryIndex };
}

function chooseEntry(entries, target) {
  let selected = entries[0] ?? null;
  for (const entry of entries) {
    if (entry.key <= target) selected = entry;
    else break;
  }
  return selected;
}

export function searchIndexedRecord(params, rawTarget) {
  const target = Number(rawTarget);
  if (!Number.isSafeInteger(target) || target < 1) return { ok: false, error: 'La clave debe ser un entero positivo.' };
  const steps = [];
  let dataBlock;
  let selectedKey;

  if (params.mode === 'one') {
    const located = locateIndexBlock(params, target, 0);
    steps.push(...located.steps);
    const blockStart = located.blockIndex * params.bfri;
    const entries = Array.from({ length: Math.min(params.bfri, params.ri - blockStart) }, (_, offset) => getOneLevelEntry(params, blockStart + offset));
    const selected = chooseEntry(entries, target);
    if (selected) {
      selectedKey = selected.key;
      dataBlock = selected.pointerBlock;
    }
    steps.push({ kind: 'index-entry', levelIndex: 0, blockIndex: located.blockIndex, entryKey: selected?.key ?? null, description: selected ? `La entrada ${selected.key} dirige a ${selected.target}.` : 'El bloque de índice no contiene una entrada candidata.' });
  } else {
    let blockIndex = 0;
    for (let levelIndex = params.t - 1; levelIndex >= 0; levelIndex -= 1) {
      const entries = getIndexBlock(params, levelIndex, blockIndex);
      steps.push({ kind: 'index-block', levelIndex, blockIndex, firstKey: entries[0]?.key ?? null, lastKey: entries.at(-1)?.key ?? null, description: `Lectura del bloque ${blockIndex + 1} del nivel ${levelIndex + 1}: claves ${entries[0]?.key ?? '—'}–${entries.at(-1)?.key ?? '—'}.` });
      const selected = chooseEntry(entries, target);
      steps.push({ kind: 'index-entry', levelIndex, blockIndex, entryKey: selected?.key ?? null, description: selected ? `Nivel ${levelIndex + 1}: la entrada ${selected.key} apunta a ${selected.target}.` : `Nivel ${levelIndex + 1}: no hay entrada candidata.` });
      if (!selected) break;
      selectedKey = selected.key;
      blockIndex = selected.pointerBlock;
      if (levelIndex === 0) dataBlock = selected.pointerBlock;
    }
  }

  if (dataBlock == null) return { ok: true, found: false, target, steps, accesses: steps.filter((step) => step.kind === 'index-block').length, indexAccesses: steps.filter((step) => step.kind === 'index-block').length, dataAccesses: 0, selectedKey: null, dataBlock: null };
  const dataStart = dataBlock * params.bfr + 1;
  const dataEnd = Math.min(dataStart + params.bfr - 1, params.r);
  const found = target >= dataStart && target <= dataEnd && target <= params.r
    && (params.type === 'primario' || selectedKey === target);
  steps.push({ kind: 'data-block', blockIndex: dataBlock, found, target, dataStart, dataEnd, description: found ? `Lectura del bloque de datos ${dataBlock + 1}: la clave ${target} está en el rango ${dataStart}–${dataEnd}.` : `Lectura del bloque de datos ${dataBlock + 1}: la clave ${target} no se encuentra en el rango ${dataStart}–${dataEnd}.` });
  const indexAccesses = steps.filter((step) => step.kind === 'index-block').length;
  return { ok: true, found, target, steps, accesses: indexAccesses + 1, indexAccesses, dataAccesses: 1, selectedKey, dataBlock };
}

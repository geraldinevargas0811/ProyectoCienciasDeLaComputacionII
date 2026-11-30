import { getIndexBlock } from '../../utils/indexes/indexAlgorithms';

function visibleBlocks(count, focus) {
  const wanted = new Set([0, 1, count - 1, focus]);
  return [...wanted].filter((value) => Number.isInteger(value) && value >= 0 && value < count).sort((a, b) => a - b);
}

function visibleEntries(entries, activeKey) {
  if (entries.length <= 5) return entries;
  const visible = new Set([0, 1, entries.length - 1]);
  const active = entries.findIndex((entry) => entry.key === activeKey);
  if (active >= 0) visible.add(active);
  return [...visible].sort((a, b) => a - b).map((index, position, indexes) => ({ entry: entries[index], gap: position > 0 && index - indexes[position - 1] > 1 })).flatMap((item) => item.gap ? [{ gap: true }, item] : [item]).filter((item) => item.entry || item.gap);
}

function BlockCard({ params, mode, levelIndex, blockIndex, active, activeKey }) {
  const entries = getIndexBlock(params, levelIndex, blockIndex);
  const rows = visibleEntries(entries, activeKey);
  return <article className={`index-structure__block${active ? ' index-structure__block--active' : ''}`}>
    <header><strong>B{blockIndex + 1}</strong><span>{entries.length} entrada{entries.length === 1 ? '' : 's'}</span></header>
    <div className="index-structure__rows">
      {rows.map((item, index) => item.gap
        ? <div className="index-structure__ellipsis" key={`gap-${index}`}>⋯</div>
        : <div className={`index-structure__entry${item.entry.key === activeKey ? ' index-structure__entry--active' : ''}`} key={item.entry.index}>
          <span className="index-structure__key">{item.entry.key}</span>
          <span className="index-structure__pointer">→ {item.entry.target}</span>
        </div>)}
    </div>
    <footer>{mode === 'one' ? 'Bloque de índice' : `Nivel ${levelIndex + 1}`}</footer>
  </article>;
}

function IndexColumn({ params, mode, levelIndex, title, focusBlock, focusKey }) {
  const total = mode === 'one' ? params.bi : params.levels[levelIndex].blockCount;
  const blocks = visibleBlocks(total, focusBlock);
  return <section className="index-structure__column">
    <h3>{title}</h3>
    <p className="index-structure__count">{total} bloque{total === 1 ? '' : 's'} · fanout {mode === 'one' ? params.bfri : params.fo}</p>
    <div className="index-structure__stack">
      {blocks.map((blockIndex, position) => <div className="index-structure__slot" key={blockIndex}>
        {position > 0 && blockIndex - blocks[position - 1] > 1 && <div className="index-structure__gap">⋮</div>}
        <BlockCard params={params} mode={mode} levelIndex={levelIndex} blockIndex={blockIndex} active={blockIndex === focusBlock} activeKey={blockIndex === focusBlock ? focusKey : null} />
      </div>)}
    </div>
  </section>;
}

function DataColumn({ params, focusBlock, target, found }) {
  const total = params.b;
  const blocks = visibleBlocks(total, focusBlock);
  return <section className="index-structure__column index-structure__column--data">
    <h3>Archivo de datos</h3>
    <p className="index-structure__count">{params.r} registros · {params.bfr} registros/bloque</p>
    <div className="index-structure__stack">
      {blocks.map((blockIndex, position) => {
        const first = blockIndex * params.bfr + 1;
        const last = Math.min(first + params.bfr - 1, params.r);
        const keys = new Set([first, first + 1, ...(target >= first && target <= last ? [target] : []), last]);
        return <div className="index-structure__slot" key={blockIndex}>
          {position > 0 && blockIndex - blocks[position - 1] > 1 && <div className="index-structure__gap">⋮</div>}
          <article className={`index-structure__block${blockIndex === focusBlock ? ' index-structure__block--active' : ''}`}>
            <header><strong>B{blockIndex + 1}</strong><span>registros {first}–{last}</span></header>
            <div className="index-structure__rows">
              {[...keys].filter((key) => key >= first && key <= last).sort((a, b) => a - b).map((key, index, list) => <div key={key}>
                {index > 0 && key - list[index - 1] > 1 && <div className="index-structure__ellipsis">⋯</div>}
                <div className={`index-structure__entry${key === target ? found ? ' index-structure__entry--found' : ' index-structure__entry--active' : ''}`}>
                  <span className="index-structure__key">Reg {key}</span><span className="index-structure__pointer">posición {key}</span>
                </div>
              </div>)}
            </div>
            <footer>Bloque de datos</footer>
          </article>
        </div>;
      })}
    </div>
  </section>;
}

export default function IndexStructureViz({ params, mode, result }) {
  const levels = mode === 'multi' ? Array.from({ length: params.t }, (_, index) => params.t - index - 1) : [0];
  const activeByLevel = new Map();
  const keyByLevel = new Map();
  result?.steps?.filter((step) => step.kind === 'index-block').forEach((step) => activeByLevel.set(step.levelIndex, step.blockIndex));
  result?.steps?.filter((step) => step.kind === 'index-entry').forEach((step) => keyByLevel.set(step.levelIndex, step.entryKey));
  const dataStep = result?.steps?.find((step) => step.kind === 'data-block');
  const focusData = dataStep?.blockIndex ?? result?.dataBlock ?? null;
  return <div className="index-structure">
    <div className="index-structure__diagram">
      {levels.map((levelIndex, column) => <div className="index-structure__group" key={levelIndex}>
        {column > 0 && <div className="index-structure__connector" aria-hidden="true"><span>→</span><small>apunta a</small></div>}
        <IndexColumn params={params} mode={mode} levelIndex={levelIndex} title={mode === 'one' ? `Índice ${params.type === 'primario' ? 'primario' : 'secundario'}` : `Nivel ${levelIndex + 1}${levelIndex === params.t - 1 ? ' · raíz' : ''}`} focusBlock={activeByLevel.get(levelIndex)} focusKey={keyByLevel.get(levelIndex)} />
      </div>)}
      <div className="index-structure__group">
        <div className="index-structure__connector" aria-hidden="true"><span>→</span><small>apunta a</small></div>
        <DataColumn params={params} focusBlock={focusData} target={result?.target ?? null} found={result?.found ?? false} />
      </div>
    </div>
  </div>;
}

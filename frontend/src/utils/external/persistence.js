export function downloadStructure(type, params, records) {
  const blob = new Blob([JSON.stringify({ type, params, records }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${type}.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function validSavedRecords(payload, type) {
  return payload?.type === type && Array.isArray(payload.records)
    && payload.records.every((record) => typeof record?.key === 'string' && /^\d{1,4}$/.test(record.key));
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDynamicOperation,
  DYNAMIC_BUCKET_CAPACITY,
  DYNAMIC_EXPANSION_THRESHOLD,
  DYNAMIC_REDUCTION_THRESHOLD,
} from '../src/utils/external/dynamicHash.js';

const workshopKeys = ['115', '96', '48', '79', '35', '26', '57', '81', '70', '64', '107', '45', '62', '98', '33', '28', '38'];

function insertAll(mode) {
  let buckets = [[], []];
  const transitions = [];
  for (const key of workshopKeys) {
    const result = applyDynamicOperation({ buckets, key, action: 'insert', mode, initial: 2 });
    assert.equal(result.ok, true);
    transitions.push(...result.steps.filter((step) => step.kind === 'expansion').map(({ Mfrom, Mto }) => [Mfrom, Mto]));
    buckets = result.buckets;
  }
  return { buckets, transitions };
}

test('uses the workshop occupancy rule and the partial expansion sequence', () => {
  assert.equal(DYNAMIC_BUCKET_CAPACITY, 3);
  assert.equal(DYNAMIC_EXPANSION_THRESHOLD, 0.82);
  const { buckets, transitions } = insertAll('partial');
  assert.deepEqual(transitions, [[2, 3], [3, 4], [4, 6], [6, 8]]);
  assert.equal(buckets.length, 8);
  assert.deepEqual(buckets.flat().sort(), [...workshopKeys].sort());
  for (const key of workshopKeys) assert.ok(buckets[Number(key) % buckets.length].includes(key));
});

test('total expansion rehashes every key and keeps all workshop records', () => {
  const { buckets, transitions } = insertAll('total');
  assert.deepEqual(transitions, [[2, 4], [4, 8]]);
  assert.equal(buckets.length, 8);
  assert.deepEqual(buckets.flat().sort(), [...workshopKeys].sort());
});

test('reduces only after the hypothetical next size is strictly below 125%', () => {
  for (const mode of ['total', 'partial']) {
    let { buckets } = insertAll(mode);
    const transitions = [];
    for (const key of ['48', '35', '81']) {
      const result = applyDynamicOperation({ buckets, key, action: 'delete', mode, initial: 2 });
      assert.equal(result.ok, true);
      transitions.push(...result.steps.filter((step) => step.kind === 'reduction').map(({ Mfrom, Mto }) => [Mfrom, Mto]));
      buckets = result.buckets;
    }
    assert.deepEqual(transitions, mode === 'total' ? [[8, 4]] : [[8, 6], [6, 4]]);
    assert.deepEqual(buckets.flat().sort(), workshopKeys.filter((key) => !['48', '35', '81'].includes(key)).sort());
    assert.equal(DYNAMIC_REDUCTION_THRESHOLD, 1.25);
  }
});

test('duplicate insert and missing delete leave the directory unchanged', () => {
  const buckets = [['1'], [], []];
  const duplicate = applyDynamicOperation({ buckets, key: '1', action: 'insert', mode: 'partial', initial: 2 });
  assert.equal(duplicate.ok, false);
  assert.deepEqual(duplicate.buckets, buckets);
  const missing = applyDynamicOperation({ buckets, key: '9', action: 'delete', mode: 'partial', initial: 2 });
  assert.equal(missing.ok, false);
  assert.deepEqual(missing.buckets, buckets);
});

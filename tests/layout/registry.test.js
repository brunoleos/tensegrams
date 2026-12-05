import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { getLayoutAdapter, listLayoutAdapters, DEFAULT_LAYOUT_ID } from '../../src/layout/registry.js';

describe('layout registry — motor único', () => {
  test('lista só o motor físico vivo', () => {
    assert.deepEqual(listLayoutAdapters().map(d => d.id), ['live']);
    assert.equal(DEFAULT_LAYOUT_ID, 'live');
  });

  test('descriptors expose caps', () => {
    for (const d of listLayoutAdapters()) {
      assert.ok(typeof d.caps === 'object' && d.caps !== null);
      assert.equal(d.caps.interactive, true);
    }
  });

  test('getLayoutAdapter sem id carrega o live', async () => {
    const a = await getLayoutAdapter();
    assert.equal(a.id, 'live');
    assert.equal(typeof a.start, 'function');
  });

  test('ids dos motores removidos rejeitam', async () => {
    await assert.rejects(() => getLayoutAdapter('custom'), /unknown layout adapter/);
    await assert.rejects(() => getLayoutAdapter('off'), /unknown layout adapter/);
  });

  test('memoizes loads (same promise)', async () => {
    assert.equal(getLayoutAdapter('live'), getLayoutAdapter('live'));
  });
});

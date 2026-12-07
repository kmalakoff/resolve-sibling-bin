import assert from 'assert';
import resolveSiblingBin from 'resolve-sibling-bin';

describe('exports .mjs', () => {
  it('defaults', () => {
    assert.equal(typeof resolveSiblingBin, 'function');
  });
});

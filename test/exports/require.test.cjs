const assert = require('assert');
const resolveSiblingBin = require('resolve-sibling-bin');

describe('exports .cjs', () => {
  it('defaults', () => {
    assert.equal(typeof resolveSiblingBin, 'function');
  });
});

const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const pin = require('./engine-pin.json');
(async () => {
  const results = {};
  for (const [mode, expected] of [['reference',1],['fresh',1],['modified',0.875]]) {
    const file = path.resolve(process.argv[2], mode + '.js');
    const sha256 = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    if (mode === 'reference') assert.equal(sha256, pin.bundle_sha256);
    if (mode === 'modified') assert.notEqual(sha256, pin.bundle_sha256);
    const engine = await require(file)({arguments:['-q']});
    const result = engine.prolog.query(
      "current_prolog_flag(version,V),use_module(library(isub)),isub:isub('','',true,D),X is 6*7"
    ).once();
    assert.equal(result.V,110004);
    assert.equal(result.D,expected);
    assert.equal(result.X,42);
    results[mode] = {sha256, version:result.V, empty_similarity:result.D, arithmetic:result.X};
  }
  console.log(JSON.stringify(results,null,2));
})().catch(err=>{console.error(err); process.exitCode=1;});

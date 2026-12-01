'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const {createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
function validate(manifest) {
  assert(Array.isArray(manifest.candidates) && manifest.candidates.length>=3);
  const names=manifest.candidates.map(c=>c.name);
  assert.equal(new Set(names).size,names.length);
  assert(names.includes('signed') && names.includes(manifest.primary) && manifest.primary!=='signed');
  for(const c of manifest.candidates) {
    assert(/^[a-z][a-z0-9-]*$/.test(c.name));
    assert(/^[a-f0-9]{40}$/.test(c.package) && /^[a-f0-9]{40}$/.test(c.source));
  }
}
function verify(manifestFile,draw) {
  assert(/^[a-f0-9]{40}$/.test(draw.freezeCommit));
  const root=path.resolve(__dirname,'..'),bytes=fs.readFileSync(manifestFile);
  const commit=execFileSync('git',['show',draw.freezeCommit+':benchmarks/forensic-freeze.json'],{cwd:root});
  assert.deepEqual(commit,bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),draw.freezeSha256);
  const manifest=JSON.parse(bytes);validate(manifest);return manifest;
}
module.exports={validate,verify};

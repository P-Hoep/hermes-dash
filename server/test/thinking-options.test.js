import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanOptions, colorRamp, options, palettes} from '../public/app/thinking.js';

test('thinking options clamp values and isolate each scene',()=>{
  assert.deepEqual(cleanOptions('thinking-warp-flight', {
    speed:12, count:14500, tilt:90, drift:0, scheme:'custom', colors:['bad'],
  }), {speed:25,count:1400,drift:0,scheme:'custom'});
  assert.deepEqual(cleanOptions('unknown',{speed:125}),{});
  for(const [slug,fields] of Object.entries(options)){
    const defaults=Object.fromEntries(Object.entries(fields).map(([key,values])=>[key,values[4]??values[1]]));
    assert.deepEqual(cleanOptions(slug,defaults), defaults);
  }
});
test('per-screen theme, original colors and explicit palettes have distinct precedence',()=>{
  const data={__theme:{animationColors:palettes.ink}, tuning:{}};
  assert.equal(colorRamp(data,palettes).colors,palettes.ink);
  data.tuning.scheme='original';
  assert.equal(colorRamp(data,palettes),null);
  data.tuning.scheme='lagoon';
  assert.equal(colorRamp(data,palettes).colors,palettes.lagoon);
  data.tuning={scheme:'custom', colors:palettes.ember};
  assert.equal(colorRamp(data,palettes).map('#00000088'),palettes.ember[0]+'88');
});

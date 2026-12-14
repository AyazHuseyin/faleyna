const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const typescript = require('typescript');

const source = fs.readFileSync('src/utils/skyGeometry.ts', 'utf8');
const code = typescript.transpile(source, { module: typescript.ModuleKind.CommonJS });
const moduleObject = { exports: {} };
vm.runInNewContext(code, { module: moduleObject, exports: moduleObject.exports, Math, Date });
const { horizontalVector, starHorizontal, projectSky } = moduleObject.exports;
const close = (actual, expected, tolerance = 0.001) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);

const north = horizontalVector(0, 0, 0);
close(north[0], 0); close(north[1], 1); close(north[2], 0);
const east = horizontalVector(90, 0, 0);
close(east[0], 1); close(east[1], 0);
const declination = horizontalVector(10, 0, 10);
close(declination[0], 0); close(declination[1], 1);
const nadir = horizontalVector(0, -90, 0);
close(nadir[2], -1);

const equinox = starHorizontal(18.697374558, 0, 0, 0, new Date('2000-01-01T12:00:00Z'));
assert.ok(equinox.altitude > 89.9, 'star on local meridian should be near zenith');
const below = starHorizontal(6.697374558, 0, 0, 0, new Date('2000-01-01T12:00:00Z'));
assert.ok(below.altitude < -89.9, 'opposite star should remain visible below the horizon');

const identity = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const center = projectSky([0, 0, -1], identity, 400, 800);
close(center.x, 200); close(center.y, 400);
assert.equal(projectSky([0, 0, 1], identity, 400, 800), null);
const right = projectSky([0.2, 0, -1], identity, 400, 800);
assert.ok(right.x > 200, 'object to the right should be projected to the right');

console.log('Sky direction, declination, below-horizon and projection checks passed.');

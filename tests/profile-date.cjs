const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const typescript = require('typescript');

function loadTypescript(path) {
  const source = fs.readFileSync(path, 'utf8');
  const code = typescript.transpile(source, { module: typescript.ModuleKind.CommonJS });
  const loaded = { exports: {} };
  vm.runInNewContext(code, { module: loaded, exports: loaded.exports, Date, Number, String, Math });
  return loaded.exports;
}

const { normalizeIncomingBirthDate, profileCalendarDay, displayCalendarDay } = loadTypescript('src/utils/profileBirthDate.ts');
const { parseProfileDate, formatCalendarDate } = loadTypescript('src/utils/zodiacFromDate.ts');
for (const [input, expected] of [
  ['1992-01-01T00:00', '1992-01-01'],
  ['01.01.1992', '1992-01-01'],
  ['1990-01-15T00:30', '1990-01-15'],
  ['1990-07-15T23:45', '1990-07-15'],
  ['1990-01-15T00:30:00Z', '1990-01-15'],
  ['1990-01-15T00:30:00+03:00', '1990-01-15'],
  ['15.01.1990 00:30', '1990-01-15'],
  ['1/15/1990 12:30 AM', '1990-01-15'],
]) {
  const profile = normalizeIncomingBirthDate(input);
  const formDay = profileCalendarDay(profile);
  assert.equal(formDay, expected, input);
  assert.equal(displayCalendarDay(formDay), expected.split('-').reverse().join('.'), input);
  const rising = parseProfileDate(profile);
  assert.ok(rising, `Date was not parsed: ${input}`);
  assert.equal(formatCalendarDate(rising), expected, input);
  assert.equal(profile.slice(0, 10), expected, input);
}
assert.equal(normalizeIncomingBirthDate('0001-01-01'), '');
console.log('Profile and rising dates match across saved formats.');

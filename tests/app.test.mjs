import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loadApp } from './load-app.mjs';

const PRICES = 'item,price\na,9.50\nb,10.00\nc,100.25\nd,19.99\ne,2';
const items = (app) => app.rows().map((row) => row.item).join('');

test('reads quoted fields with commas, quotes and line breaks', () => {
  const app = loadApp();
  app.load('name,note\n"Doe, Jane","said ""hi"""\nBob,"two\nlines"');
  assert.deepEqual(app.rows(), [
    { name: 'Doe, Jane', note: 'said "hi"' },
    { name: 'Bob', note: 'two\nlines' },
  ]);
});

test('chooses a delimiter from the first record outside quotes', () => {
  const app = loadApp();
  app.load('\r\nname\tcity\r\nSmith, John\tSeattle, WA');
  assert.deepEqual(app.rows(), [{ name: 'Smith, John', city: 'Seattle, WA' }]);
  app.load('"first, last"\tage\nLee, Sam\t30');
  assert.deepEqual(app.rows(), [{ 'first, last': 'Lee, Sam', age: 30 }]);
  app.load('"one\t""two""\tthree",note\n1,"a\tb"');
  assert.deepEqual(app.rows(), [{ 'one\t"two"\tthree': 1, note: 'a\tb' }]);
  app.load('note\nleft\tright');
  assert.deepEqual(app.rows(), [{ note: 'left\tright' }]);
});

test('reads TSV and JSON', () => {
  const app = loadApp();
  app.load('a\tb\n1\tx');
  assert.deepEqual(app.rows(), [{ a: 1, b: 'x' }]);
  app.load('[{"a":1},{"b":true}]');
  assert.deepEqual(app.rows(), [{ a: 1, b: null }, { a: null, b: true }]);
});

test('keeps formatted values and distinct long IDs when reading CSV or TSV', () => {
  const app = loadApp();
  const csv = 'zip,id,price,count\n00501,9007199254740992,9.50,2\n02108,9007199254740993,10.00,3';
  for (const input of [csv, csv.replaceAll(',', '\t')]) {
    app.load(input);
    assert.equal(app.csv(), csv);
    app.filter('id', '=', '9007199254740993');
    assert.deepEqual(app.rows(), [
      { zip: '02108', id: '9007199254740993', price: '10.00', count: 3 },
    ]);
  }
});

test('sorts prices as numbers', () => {
  const app = loadApp();
  app.load(PRICES);
  app.sort('price');
  assert.equal(items(app), 'eabdc');
  app.sort('price', -1);
  assert.equal(items(app), 'cdbae');
});

test('filters prices as numbers', () => {
  const app = loadApp();
  app.load(PRICES);
  app.filter('price', '>', '5');
  assert.equal(items(app), 'abcd');
  app.filter('price', '<=', '10');
  assert.equal(items(app), 'abe');
  app.filter('price', '=', '10');
  assert.equal(items(app), 'b');
});

test('searches all columns, whatever the case', () => {
  const app = loadApp();
  app.load('name,city\nAlice,Seattle\nBob,Portland');
  app.search('SEATTLE');
  assert.deepEqual(app.rows().map((row) => row.name), ['Alice']);
});

test('exports a file that loads again with the same values', () => {
  const app = loadApp();
  app.load('name,note\n"Doe, Jane","said ""hi"""');
  const before = app.rows();
  app.load(app.csv());
  assert.deepEqual(app.rows(), before);
});

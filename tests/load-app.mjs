// Runs app.js in Node with a minimal stand-in for the page, so its logic can be tested.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../app.js', import.meta.url), 'utf8');

export function loadApp() {
  const elements = {};
  const element = () => ({
    value: '',
    textContent: '',
    innerHTML: '',
    classList: { add() {}, remove() {} },
    querySelectorAll: () => [],
  });
  const context = vm.createContext({
    document: { getElementById: (id) => (elements[id] ??= element()) },
    addEventListener() {},
    alert(message) {
      throw new Error(message);
    },
  });
  vm.runInContext(source, context);
  const run = (code) => vm.runInContext(code, context);
  return {
    load(text, filename) {
      context.input = text;
      context.filename = filename;
      run('loadFile(input, filename)');
    },
    search(text) {
      elements['filter-input'].value = text;
      run('applyFilters()');
    },
    filter(column, op, val) {
      context.filterInput = { column, op, val };
      run('colFilters = { [filterInput.column]: { op: filterInput.op, val: filterInput.val } }; applyFilters()');
    },
    sort(column, direction = 1) {
      context.sortInput = { column, direction };
      run('sortBy = sortInput.column; sortDir = sortInput.direction; applyFilters()');
    },
    rows: () => JSON.parse(run('JSON.stringify(filtered)')),
    csv: () => run('toCSV(filtered)'),
  };
}

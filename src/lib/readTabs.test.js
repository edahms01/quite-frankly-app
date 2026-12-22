// Read screen's tabs. The screens import native modules, so this reads their source.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the Newsletter tab says "(Archives)" on a second, smaller line', () => {
  assert.match(read('../screens/home/Writing.js'), /\{ key: 'newsletter', label: 'Newsletter', sublabel: '\(Archives\)' \}/);
  const control = read('../components/SegmentedControl.js');
  assert.match(control, /option\.sublabel \?/);
  assert.match(control, /sublabel: \{ fontSize: fontSize\.xs - 2 \}/);
});

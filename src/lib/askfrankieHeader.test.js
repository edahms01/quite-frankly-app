// One header on the AskFrankie screen: the app's back arrow sits on the page's own header.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HEADER_MERGE_SCRIPT, parsePageMessage } from './askfrankieNav.js';

const O = 'https://askfrankie.netlify.app';

// Runs the injected script against a stand-in for the page's header. `room` is where the header buttons start.
function run({ room, header = true }) {
  const logo = { style: {} };
  const word = { scrollWidth: 123, getBoundingClientRect: () => ({ left: 86 }) };
  const right = { getBoundingClientRect: () => ({ left: room }) };
  const parts = { '.af-logo': logo, '.af-wordmark': word, '.af-headright': right };
  const head = { style: {}, querySelector: (s) => parts[s] };
  const posted = [];
  new Function('document', 'window', HEADER_MERGE_SCRIPT)(
    { querySelector: (s) => (header && s === '.af-header' ? head : null) },
    { ReactNativeWebView: { postMessage: (m) => posted.push(m) } },
  );
  return { head, logo, posted: posted.map((m) => parsePageMessage(m, `${O}/?app=1`, O)) };
}

test('the page header makes room for the back arrow and tells the app', () => {
  const r = run({ room: 218 });
  assert.equal(r.head.style.paddingLeft, '44px');
  assert.equal(r.logo.style.display, undefined);
  assert.deepEqual(r.posted, [{ type: 'header', merged: true }]);
});

test('on a narrow phone the face icon gives way so the title never runs into the buttons', () => {
  assert.equal(run({ room: 188 }).logo.style.display, 'none');
});

test('if the site no longer has that header, the app is told and keeps its own bar', () => {
  assert.deepEqual(run({ room: 218, header: false }).posted, [{ type: 'header', merged: false }]);
});

test('the screen hides its own bar only once the page confirms, and then draws the back arrow itself', () => {
  const src = readFileSync(new URL('../screens/home/AskFrankie.js', import.meta.url), 'utf8');
  assert.match(src, /injectedJavaScript=\{HEADER_MERGE_SCRIPT\}/);
  assert.match(src, /const oneHeader = headerMerged && isConnected && !error;/);
  assert.match(src, /oneHeader \? null : <BackHeader title="AskFrankie"/);
  assert.match(src, /accessibilityLabel="Back"/);
});

test('iOS scrolls the page header away for the keyboard, so the arrow steps aside until the keyboard closes', () => {
  const src = readFileSync(new URL('../screens/home/AskFrankie.js', import.meta.url), 'utf8');
  assert.match(src, /Keyboard\.addListener\('keyboardWillShow', \(\) => setKeyboardUp\(true\)\)/);
  assert.match(src, /Keyboard\.addListener\('keyboardWillHide', \(\) => setKeyboardUp\(false\)\)/);
  assert.match(src, /oneHeader && !keyboardUp \? \(/);
});

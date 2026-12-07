import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getStableRound1Choices,
  installCanvasRoundRectPolyfill
} from '../src/utils/canvasCompat.js';

test('installCanvasRoundRectPolyfill installs working roundRect on legacy CanvasRenderingContext2D prototypes', () => {
  const calls = [];
  const fakeProto = {
    moveTo: (...a) => calls.push(['moveTo', ...a]),
    lineTo: (...a) => calls.push(['lineTo', ...a]),
    quadraticCurveTo: (...a) => calls.push(['quadraticCurveTo', ...a]),
    closePath: () => calls.push(['closePath'])
  };

  assert.equal(installCanvasRoundRectPolyfill(fakeProto), true);
  assert.equal(typeof fakeProto.roundRect, 'function');
  // Second call is a no-op
  assert.equal(installCanvasRoundRectPolyfill(fakeProto), false);

  fakeProto.roundRect(10, 20, 100, 40, 8);
  assert.equal(calls[0][0], 'moveTo');
  assert.equal(calls[calls.length - 1][0], 'closePath');
  assert.ok(calls.some(c => c[0] === 'quadraticCurveTo'));
});

test('getStableRound1Choices returns deterministic unique choices including the target word', () => {
  const q = {
    word: 'boycott',
    prompt: 'tẩy chay',
    distractors: ['mitigate', 'proliferate', 'exacerbate']
  };
  const first = getStableRound1Choices(q);
  const second = getStableRound1Choices(q);
  assert.deepEqual(first, second);
  assert.equal(first.length, 4);
  assert.ok(first.includes('boycott'));
  assert.ok(first.includes('mitigate'));
});

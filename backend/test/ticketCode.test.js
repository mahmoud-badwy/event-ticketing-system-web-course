import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTicketCode } from '../../shared/event-engagement/ticketCode.mjs';

test('QR payload matches the existing ticket code contract', () => {
  const code = 'ab0123456789cdfe'.repeat(4);
  assert.equal(code.length, 64);
  assert.equal(normalizeTicketCode(code), code);
  assert.equal(normalizeTicketCode(' ' + code.toUpperCase() + '\n'), code);
});

test('invalid QR text never becomes a check-in payload', () => {
  for (const input of ['', 'a'.repeat(63), 'a'.repeat(65), 'z'.repeat(64), 'https://example.test/' + 'a'.repeat(64), null, undefined, {}, 123]) {
    assert.equal(normalizeTicketCode(input), null);
  }
});

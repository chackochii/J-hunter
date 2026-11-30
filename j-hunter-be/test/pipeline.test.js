// De-duplication fingerprints and the crawler's keyword rotation. Importing these modules defines the
// database models but never connects, so no database is needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fingerprintOf } from '../modules/refresh/service/aggregatorService.js';
import { asSearchTerm, rotate } from '../modules/source/connectors/scraper.js';

test('the same job on two boards gets the same fingerprint', () => {
  const a = fingerprintOf({ title: 'Senior React Developer (Remote)', company: 'Acme Technologies Pvt Ltd', market: 'remote_india' });
  const b = fingerprintOf({ title: 'senior react developer', company: 'ACME', market: 'remote_india' });
  assert.equal(a, b);
});

test('office jobs in different cities stay separate', () => {
  const pune = fingerprintOf({ title: 'Node.js Developer', company: 'Acme', market: 'india_office', location: 'Pune' });
  const blr = fingerprintOf({ title: 'Node.js Developer', company: 'Acme', market: 'india_office', location: 'Bengaluru' });
  assert.notEqual(pune, blr);
});

test('company boards de-duplicate by posting id', () => {
  const one = fingerprintOf({ title: 'Engineer', company: 'Acme', market: 'india_office', idKey: 'greenhouse:1' });
  const two = fingerprintOf({ title: 'Engineer', company: 'Acme', market: 'india_office', idKey: 'greenhouse:2' });
  assert.notEqual(one, two);
});

test('rotate moves along the keyword list every 12 hours', () => {
  const list = ['a', 'b', 'c', 'd', 'e'];
  const H = 3_600_000;
  assert.deepEqual(rotate(list, 3, 0), ['a', 'b', 'c']);
  assert.deepEqual(rotate(list, 3, 12 * H), ['d', 'e', 'a']);
  assert.deepEqual(rotate(['a', 'b'], 3, 0), ['a', 'b']);
});

test('asSearchTerm adds "developer" only when the keyword has no role word', () => {
  assert.equal(asSearchTerm('React'), 'React developer');
  assert.equal(asSearchTerm('Python developer'), 'Python developer');
  assert.equal(asSearchTerm('SDE'), 'SDE');
});

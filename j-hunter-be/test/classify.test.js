import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, indianCity, isTechRole } from '../modules/job/service/classify.js';

test('an office job in an Indian city goes to india_office', () => {
  assert.deepEqual(classify({ title: 'React Developer', location: 'Bengaluru, Karnataka, India' }), {
    market: 'india_office',
    workMode: 'onsite',
    indiaEligible: true,
  });
});

test('hybrid is detected from the location or the title', () => {
  assert.equal(classify({ title: 'Node.js Developer (Hybrid)', location: 'Pune' }).workMode, 'hybrid');
  assert.equal(classify({ title: 'Node.js Developer', location: 'Hybrid - Hyderabad' }).workMode, 'hybrid');
});

test('a remote job in India goes to remote_india', () => {
  assert.equal(classify({ title: 'MERN Developer', location: 'Remote, India' }).market, 'remote_india');
  assert.equal(classify({ title: 'MERN Developer', remote: true, country: 'IN' }).market, 'remote_india');
});

test('a remote job elsewhere goes to remote_global', () => {
  assert.equal(classify({ title: 'Backend Engineer', location: 'Remote', remote: true }).market, 'remote_global');
});

test('an office job outside India is dropped', () => {
  assert.equal(classify({ title: 'Frontend Engineer', location: 'Berlin, Germany' }), null);
});

test('only developer roles are kept', () => {
  assert.equal(isTechRole('Backend Engineer'), true);
  assert.equal(isTechRole('Full Stack Developer'), true);
  assert.equal(isTechRole('Sales Manager'), false);
});

test('city names are normalised', () => {
  assert.equal(indianCity('Bangalore, KA'), 'bengaluru');
  assert.equal(indianCity('Gurgaon, Haryana'), 'gurugram');
  assert.equal(indianCity('Remote'), '');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { formatEstimatedDistance } from './distanceReadout';

test('estimated distance is one decimal place in feet', () => {
  assert.equal(formatEstimatedDistance(4.16), '4.2 ft');
  assert.equal(formatEstimatedDistance(6), '6.0 ft');
  assert.equal(formatEstimatedDistance(0.4), '0.4 ft');
});

test('estimated distance stays hidden without a ball', () => {
  assert.equal(formatEstimatedDistance(null), null);
  assert.equal(formatEstimatedDistance(undefined), null);
  assert.equal(formatEstimatedDistance(Number.NaN), null);
  assert.equal(formatEstimatedDistance(0), null);
  assert.equal(formatEstimatedDistance(-2), null);
});

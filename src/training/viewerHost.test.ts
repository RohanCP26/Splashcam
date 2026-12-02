import assert from 'node:assert/strict';
import test from 'node:test';
import { hostFromDevServer, trainingViewerHost, trainingViewerHttpUrl, trainingViewerSocketUrl } from './viewerHost';

test('the laptop address comes from the Expo dev host', () => {
  assert.equal(hostFromDevServer('192.168.1.20:8081'), '192.168.1.20');
  assert.equal(hostFromDevServer('exp://10.0.0.73:8082'), '10.0.0.73');
  assert.equal(hostFromDevServer('http://localhost:8081'), null);
  assert.equal(trainingViewerHost(['exp://10.0.0.73:8081', 'localhost:8081']), '10.0.0.73');
  assert.equal(trainingViewerHost([null, 'localhost:8081']), '127.0.0.1');
  assert.equal(trainingViewerHttpUrl('10.0.0.73'), 'http://10.0.0.73:8791');
  assert.equal(trainingViewerSocketUrl('10.0.0.73'), 'ws://10.0.0.73:8791/live?role=phone');
});

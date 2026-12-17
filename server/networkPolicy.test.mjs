import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPinnedLookup,
  isPrivateIp,
  isSafeExternalUrl,
  resolveRedirectUrl,
} from './networkPolicy.mjs';

test('classifies private and loopback IPv4 addresses', () => {
  assert.equal(isPrivateIp('127.0.0.1'), true);
  assert.equal(isPrivateIp('10.0.0.1'), true);
  assert.equal(isPrivateIp('172.16.0.1'), true);
  assert.equal(isPrivateIp('192.168.1.1'), true);
  assert.equal(isPrivateIp('169.254.169.254'), true);
  assert.equal(isPrivateIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateIp('::ffff:1.1.1.1'), false);
  assert.equal(isPrivateIp('fe80::1'), true);
  assert.equal(isPrivateIp('ff02::1'), true);
  assert.equal(isPrivateIp('2001:db8::1'), true);
  assert.equal(isPrivateIp('1.1.1.1'), false);
});

test('blocks localhost and private URL targets', async () => {
  assert.equal(await isSafeExternalUrl('http://localhost/admin'), false);
  assert.equal(await isSafeExternalUrl('http://127.0.0.1/admin'), false);
  assert.equal(await isSafeExternalUrl('http://192.168.1.2/admin'), false);
  assert.equal(await isSafeExternalUrl('file:///etc/passwd'), false);
  assert.equal(await isSafeExternalUrl('https://1.1.1.1:8443/'), false);
  assert.equal(await isSafeExternalUrl('https://user:pass@1.1.1.1/'), false);
  assert.equal(await isSafeExternalUrl('https://1.1.1.1/'), true);
});

test('pinned lookup rejects a DNS answer containing private addresses', () => {
  const lookup = createPinnedLookup((_hostname, _options, callback) => {
    callback(null, [
      { address: '93.184.216.34', family: 4 },
      { address: '127.0.0.1', family: 4 },
    ]);
  });
  lookup('example.test', {}, (error) => {
    assert.match(error.message, /blocked address/);
  });
});

test('pinned lookup returns a validated public address', () => {
  const lookup = createPinnedLookup((_hostname, _options, callback) => {
    callback(null, [{ address: '93.184.216.34', family: 4 }]);
  });

  lookup('example.test', {}, (error, address, family) => {
    assert.equal(error, null);
    assert.equal(address, '93.184.216.34');
    assert.equal(family, 4);
  });
});

test('validates redirect targets and rejects private redirect chains', async () => {
  assert.equal(await resolveRedirectUrl('http://127.0.0.1/admin', 'https://example.com'), null);
  assert.equal(await resolveRedirectUrl('/next', 'https://example.com/start'), 'https://example.com/next');
});

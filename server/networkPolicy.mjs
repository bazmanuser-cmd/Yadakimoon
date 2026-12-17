import dns from 'node:dns/promises';
import net from 'node:net';

export function isPrivateIp(address) {
  const ip = address.toLowerCase();
  if (ip.startsWith('::ffff:')) {
    const ipv4 = ip.slice('::ffff:'.length);
    return net.isIPv4(ipv4) ? isPrivateIp(ipv4) : true;
  }
  if (net.isIPv4(ip)) {
    const octets = ip.split('.').map(Number);
    return (
      octets[0] === 0 ||
      octets[0] === 10 ||
      octets[0] === 127 ||
      octets[0] === 169 && octets[1] === 254 ||
      octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31 ||
      octets[0] === 192 && octets[1] === 168 ||
      octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127 ||
      octets[0] === 198 && (octets[1] === 18 || octets[1] === 19) ||
      octets[0] === 192 && octets[1] === 0 && octets[2] === 0 ||
      octets[0] === 192 && octets[1] === 0 && octets[2] === 2 ||
      octets[0] === 198 && octets[1] === 51 && octets[2] === 100 ||
      octets[0] === 203 && octets[1] === 0 && octets[2] === 113 ||
      octets[0] >= 224
    );
  }
  if (net.isIPv6(ip)) {
    return (
      ip === '::' ||
      ip === '::1' ||
      ip.startsWith('fc') ||
      ip.startsWith('fd') ||
      ip.startsWith('fe8') ||
      ip.startsWith('fe9') ||
      ip.startsWith('fea') ||
      ip.startsWith('feb') ||
      ip.startsWith('fec') ||
      ip.startsWith('2001:db8') ||
      ip.startsWith('ff')
    );
  }
  return true;
}

export async function isSafeExternalUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') return false;
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) return false;
  if (net.isIP(hostname)) return !isPrivateIp(hostname);
  try {
    const addresses = await dns.lookup(hostname, { all: true, verbatim: true });
    return addresses.length > 0 && addresses.every(({ address }) => !isPrivateIp(address));
  } catch {
    return false;
  }
}

export function createPinnedLookup(resolver = dns.lookup) {
  return (hostname, options, callback) => {
    const callbackFn = typeof options === 'function' ? options : callback;
    const lookupOptions = typeof options === 'function' ? {} : options || {};
    resolver(hostname, { all: true, verbatim: true }, (error, addresses) => {
      if (error) {
        callbackFn(error);
        return;
      }

      const resolved = Array.isArray(addresses) ? addresses : [addresses];
      if (resolved.length === 0 || resolved.some(({ address }) => isPrivateIp(address))) {
        callbackFn(new Error('DNS response contains a blocked address'));
        return;
      }
      if (lookupOptions.all) {
        callbackFn(null, resolved);
        return;
      }
      callbackFn(null, resolved[0].address, resolved[0].family);
    });
  };
}

export async function resolveRedirectUrl(location, baseUrl) {
  let targetUrl;
  try {
    targetUrl = new URL(location, baseUrl).toString();
  } catch {
    return null;
  }
  return (await isSafeExternalUrl(targetUrl)) ? targetUrl : null;
}

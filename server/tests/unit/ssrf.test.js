import { EventEmitter } from 'node:events';
import { describe, it, expect, vi } from 'vitest';
import { CHECK_ERROR_CATEGORIES } from '../../src/models/constants.js';
import {
  createPinnedLookup,
  executeSafeHttpRequest,
  isBlockedIp,
  redactUrl,
  resolveAndValidateHost,
  sanitizeRequestHeaders,
  SsrfError,
  validateResolvedTarget,
  validateTargetUrl
} from '../../src/utils/ssrf.js';

function createMockTransport(handler) {
  const calls = [];
  const transport = vi.fn((options, responseCb) => {
    const req = new EventEmitter();
    req.destroyed = false;
    req.writtenChunks = [];
    req.write = vi.fn((chunk) => {
      req.writtenChunks.push(chunk);
    });
    req.destroy = vi.fn((err) => {
      req.destroyed = true;
      if (err) {
        queueMicrotask(() => req.emit('error', err));
      }
    });
    req.end = vi.fn(() => {
      calls.push(options);
      queueMicrotask(() => handler({ options, req, responseCb }));
    });
    return req;
  });
  transport.calls = calls;
  return transport;
}

function createMockResponse(statusCode, headers = {}, chunks = []) {
  const res = new EventEmitter();
  res.statusCode = statusCode;
  res.headers = headers;
  res.resume = vi.fn();
  res.destroy = vi.fn();
  res.emitChunks = () => {
    for (const chunk of chunks) {
      res.emit('data', Buffer.from(chunk));
    }
    res.emit('end');
  };
  return res;
}

describe('SSRF IP Classifier', () => {
  it('accepts public IPv4 and public IPv6 addresses', () => {
    expect(isBlockedIp('93.184.216.34')).toBe(false);
    expect(isBlockedIp('8.8.8.8')).toBe(false);
    expect(isBlockedIp('1.1.1.1')).toBe(false);
    expect(isBlockedIp('2606:4700:4700::1111')).toBe(false);
    expect(isBlockedIp('[2606:4700:4700::1111]')).toBe(false);
    expect(isBlockedIp('::ffff:93.184.216.34')).toBe(false);
  });

  it('rejects private, loopback, link-local, metadata, multicast, and reserved IPv4 addresses', () => {
    const blockedIpv4 = [
      '0.0.0.0',
      '127.0.0.1',
      '127.255.255.254',
      '10.0.0.1',
      '172.16.0.1',
      '172.31.255.254',
      '192.168.0.1',
      '169.254.169.254',
      '169.254.170.2',
      '100.64.0.1',
      '100.100.100.200',
      '192.0.2.1',
      '198.18.0.1',
      '224.0.0.1',
      '240.0.0.1',
      '255.255.255.255'
    ];

    for (const ip of blockedIpv4) {
      expect(isBlockedIp(ip)).toBe(true);
    }
  });

  it('rejects IPv6 loopback, private ULA, link-local, multicast, tunneling, zone IDs, and IPv4-mapped private IPs', () => {
    const blockedIpv6 = [
      '::1',
      '::',
      'fc00::1',
      'fd00:ec2::254',
      'fe80::1',
      'fe80::1%eth0',
      'ff02::1',
      '2001:db8::1',
      '2001::1',
      '2002:7f00:0001::',
      '64:ff9b:1::1',
      '64:ff9b::127.0.0.1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
      '::ffff:10.0.0.1',
      '::ffff:169.254.169.254',
      '::ffff:192.168.1.1',
      '::ffff:0.0.0.0'
    ];

    for (const ip of blockedIpv6) {
      expect(isBlockedIp(ip)).toBe(true);
    }
  });

  it('detects and blocks embedded private IPv4 in IPv4-translated (::ffff:0:0:0/96) and NAT64 (64:ff9b::/96) IPv6 addresses', () => {
    const blockedTranslated = [
      '::ffff:0:127.0.0.1',
      '::ffff:0:10.0.0.1',
      '::ffff:0:169.254.169.254',
      '::ffff:0:192.168.1.1'
    ];
    for (const ip of blockedTranslated) {
      expect(isBlockedIp(ip)).toBe(true);
    }
    expect(isBlockedIp('::ffff:0:93.184.216.34')).toBe(false);

    const blockedNat64 = [
      '64:ff9b::127.0.0.1',
      '64:ff9b::7f00:1',
      '64:ff9b::10.0.0.1',
      '64:ff9b::169.254.169.254',
      '64:ff9b::192.168.1.1'
    ];
    for (const ip of blockedNat64) {
      expect(isBlockedIp(ip)).toBe(true);
    }
    expect(isBlockedIp('64:ff9b::93.184.216.34')).toBe(false);
  });
});

describe('SSRF URL, Hostname & Header Validation', () => {
  it('accepts valid HTTP/HTTPS public URLs and strips query details in redactUrl', () => {
    const parsed = validateTargetUrl('https://API.Example.com:8443/v1/health?token=supersecret');

    expect(parsed.protocol).toBe('https:');
    expect(parsed.hostname).toBe('api.example.com');
    expect(parsed.hostHeader).toBe('api.example.com:8443');
    expect(parsed.port).toBe(8443);
    expect(parsed.path).toBe('/v1/health?token=supersecret');
    expect(redactUrl('https://user:pass@api.example.com:8443/v1/health?token=secret')).toBe(
      'https://api.example.com:8443/v1/health'
    );
  });

  it('rejects localhost, internal/local suffixes, cloud metadata hostnames, and non-canonical loopback IPs', () => {
    const blockedUrls = [
      'http://localhost/health',
      'http://localhost:3000/health',
      'http://sub.localhost./health',
      'http://service.local/api',
      'http://db.internal/status',
      'http://metadata.google.internal/computeMetadata/v1/',
      'http://metadata.goog/',
      'http://metadata.azure.internal/',
      'http://instance-data/',
      'http://metadata/',
      'http://127.0.0.1/health',
      'http://0x7f000001/health',
      'http://2130706433/health',
      'http://0177.0.0.1/health',
      'http://[::1]/health',
      'http://[::ffff:169.254.169.254]/latest'
    ];

    for (const url of blockedUrls) {
      expect(() => validateTargetUrl(url)).toThrow(SsrfError);
    }
  });

  it('rejects unsupported protocols, embedded credentials, and blocked service ports', () => {
    expect(() => validateTargetUrl('file:///etc/passwd')).toThrow(/protocols/i);
    expect(() => validateTargetUrl('ftp://example.com/file')).toThrow(/protocols/i);
    expect(() => validateTargetUrl('gopher://example.com:70/')).toThrow(/protocols/i);
    expect(() => validateTargetUrl('javascript:alert(1)')).toThrow(/protocols/i);
    expect(() => validateTargetUrl('https://user:secret@example.com/health')).toThrow(
      /credentials/i
    );
    expect(() => validateTargetUrl('https://token@example.com/health')).toThrow(/credentials/i);
    expect(() => validateTargetUrl('http://example.com:22/')).toThrow(/port/i);
    expect(() => validateTargetUrl('http://example.com:6379/')).toThrow(/port/i);
    expect(() => validateTargetUrl('http://example.com:27017/')).toThrow(/port/i);
    expect(() =>
      validateTargetUrl('http://example.com:8080/health', { allowedPorts: [80, 443] })
    ).toThrow(/port/i);
  });

  it('rejects sensitive headers and CRLF header injection attempts', () => {
    const forbiddenHeaders = [
      { Authorization: 'Bearer secret' },
      { cookie: 'session=abc' },
      { Host: 'internal.local' },
      { 'Proxy-Authorization': 'Basic abc' },
      { 'X-Forwarded-For': '127.0.0.1' },
      { Forwarded: 'for=127.0.0.1' },
      { Via: '1.1 internal-proxy' },
      { 'X-Custom': 'bad\r\nInjected: value' }
    ];

    for (const headers of forbiddenHeaders) {
      expect(() => sanitizeRequestHeaders(headers)).toThrow(SsrfError);
    }

    expect(sanitizeRequestHeaders({ 'X-Monitor-Token': 'public-ping' })).toEqual({
      'X-Monitor-Token': 'public-ping'
    });
  });
});

describe('SSRF DNS Resolution & Validation', () => {
  it('rejects DNS failures and mixed public/private DNS answer sets', async () => {
    const notFoundLookup = vi.fn(async () => {
      const err = new Error('getaddrinfo ENOTFOUND missing.example.com');
      err.code = 'ENOTFOUND';
      throw err;
    });

    await expect(
      resolveAndValidateHost('missing.example.com', { lookup: notFoundLookup })
    ).rejects.toMatchObject({
      category: CHECK_ERROR_CATEGORIES.DNS_ERROR
    });

    const mixedLookup = vi.fn(async () => [
      { address: '93.184.216.34', family: 4 },
      { address: '10.0.0.42', family: 4 }
    ]);

    await expect(
      resolveAndValidateHost('mixed.example.com', { lookup: mixedLookup })
    ).rejects.toMatchObject({
      category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
    });

    const mixedIpv6Lookup = vi.fn(async () => [
      { address: '2606:4700:4700::1111', family: 6 },
      { address: '::1', family: 6 }
    ]);

    await expect(
      resolveAndValidateHost('mixed-v6.example.com', { lookup: mixedIpv6Lookup })
    ).rejects.toMatchObject({
      category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
    });
  });

  it('validates all public records via validateResolvedTarget and pins lookup output', async () => {
    const publicLookup = vi.fn(async () => [
      { address: '2606:4700:4700::1111', family: 6 },
      { address: '93.184.216.34', family: 4 }
    ]);

    const { target, dnsResult } = await validateResolvedTarget('https://example.com/health', {
      lookup: publicLookup
    });

    expect(target.hostname).toBe('example.com');
    expect(dnsResult.selectedAddress).toEqual({ address: '93.184.216.34', family: 4 });
    expect(publicLookup).toHaveBeenCalledWith('example.com', { all: true, verbatim: true });

    const pinnedLookup = createPinnedLookup(dnsResult.selectedAddress);
    const singleResult = await new Promise((resolve) =>
      pinnedLookup('example.com', {}, (err, addr, fam) => resolve({ err, addr, fam }))
    );
    expect(singleResult).toEqual({ err: null, addr: '93.184.216.34', fam: 4 });

    const allResult = await new Promise((resolve) =>
      pinnedLookup('example.com', { all: true }, (err, list) => resolve({ err, list }))
    );
    expect(allResult).toEqual({ err: null, list: [{ address: '93.184.216.34', family: 4 }] });
  });
});

describe('SSRF Safe HTTP Client Execution', () => {
  it('pins connection to validated IP while preserving Host, TLS SNI, and certificate verification', async () => {
    // Even if DNS changes on a second call, safeHttpClient resolves once per hop and pins lookup
    let lookupCalls = 0;
    const rebindingLookup = vi.fn(async () => {
      lookupCalls += 1;
      if (lookupCalls === 1) {
        return [{ address: '93.184.216.34', family: 4 }];
      }
      return [{ address: '127.0.0.1', family: 4 }];
    });

    const httpsTransport = createMockTransport(({ options, responseCb }) => {
      options.lookup('api.example.com', { all: true }, (err, records) => {
        expect(err).toBeNull();
        expect(records).toEqual([{ address: '93.184.216.34', family: 4 }]);
      });
      const res = createMockResponse(200, { 'content-type': 'application/json' }, ['{"ok":true}']);
      responseCb(res);
      res.emitChunks();
    });

    const result = await executeSafeHttpRequest({
      url: 'https://api.example.com/status?secret=abc',
      method: 'GET',
      headers: { 'X-Check': 'ping' },
      lookup: rebindingLookup,
      httpsTransport
    });

    expect(result.statusCode).toBe(200);
    expect(result.resolvedIp).toBe('93.184.216.34');
    expect(result.redirectCount).toBe(0);
    expect(lookupCalls).toBe(1);

    const callOptions = httpsTransport.calls[0];
    expect(callOptions.hostname).toBe('api.example.com');
    expect(callOptions.servername).toBe('api.example.com');
    expect(callOptions.rejectUnauthorized).toBe(true);
    expect(callOptions.agent).toBe(false);
    expect(callOptions.headers.Host).toBe('api.example.com');
    expect(callOptions.headers['X-Check']).toBe('ping');
  });

  it('aborts connection immediately if socket remoteAddress resolves to a private IP', async () => {
    const publicLookup = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]);
    const httpTransport = createMockTransport(({ req }) => {
      const socket = new EventEmitter();
      socket.remoteAddress = '10.0.0.99';
      req.emit('socket', socket);
      socket.emit('connect');
    });

    await expect(
      executeSafeHttpRequest({
        url: 'http://example.com/health',
        lookup: publicLookup,
        httpTransport
      })
    ).rejects.toMatchObject({
      category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
    });
  });

  it('rejects redirects to private IPs, metadata hostnames, and unsupported protocols', async () => {
    const publicLookup = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]);

    for (const badLocation of [
      'http://127.0.0.1/admin',
      'http://169.254.169.254/latest/meta-data',
      'http://metadata.google.internal/computeMetadata/v1/',
      'file:///etc/passwd'
    ]) {
      const httpsTransport = createMockTransport(({ responseCb }) => {
        const res = createMockResponse(302, { location: badLocation });
        responseCb(res);
      });

      await expect(
        executeSafeHttpRequest({
          url: 'https://example.com/start',
          lookup: publicLookup,
          httpsTransport
        })
      ).rejects.toMatchObject({
        category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
      });
    }
  });

  it('re-resolves redirect destinations and blocks DNS rebinding across redirect hops', async () => {
    const hopLookup = vi.fn(async (hostname) => {
      if (hostname === 'edge.example.com') {
        return [{ address: '93.184.216.34', family: 4 }];
      }
      return [{ address: '192.168.1.50', family: 4 }];
    });

    const httpsTransport = createMockTransport(({ responseCb }) => {
      const res = createMockResponse(302, { location: 'https://rebound.example.com/internal' });
      responseCb(res);
    });

    await expect(
      executeSafeHttpRequest({
        url: 'https://edge.example.com/start',
        lookup: hopLookup,
        httpsTransport
      })
    ).rejects.toMatchObject({
      category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
    });
    expect(hopLookup).toHaveBeenCalledTimes(2);
  });

  it('prevents redirect loops and enforces maximum redirect limit', async () => {
    const publicLookup = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]);

    const loopTransport = createMockTransport(({ options, responseCb }) => {
      const nextPath = options.path === '/a' ? '/b' : '/a';
      responseCb(createMockResponse(302, { location: nextPath }));
    });

    await expect(
      executeSafeHttpRequest({
        url: 'https://example.com/a',
        maxRedirects: 5,
        lookup: publicLookup,
        httpsTransport: loopTransport
      })
    ).rejects.toMatchObject({
      code: 'REDIRECT_LOOP_DETECTED',
      category: CHECK_ERROR_CATEGORIES.REDIRECT_LIMIT
    });

    let hopIndex = 0;
    const chainTransport = createMockTransport(({ responseCb }) => {
      hopIndex += 1;
      responseCb(createMockResponse(302, { location: `/hop-${hopIndex}` }));
    });

    await expect(
      executeSafeHttpRequest({
        url: 'https://example.com/hop-0',
        maxRedirects: 2,
        lookup: publicLookup,
        httpsTransport: chainTransport
      })
    ).rejects.toMatchObject({
      code: 'REDIRECT_LIMIT_EXCEEDED',
      category: CHECK_ERROR_CATEGORIES.REDIRECT_LIMIT
    });
  });

  it('enforces request timeout and response-size limits', async () => {
    const publicLookup = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]);

    const slowTransport = createMockTransport(() => {
      // Intentionally never invoke response callback
    });

    await expect(
      executeSafeHttpRequest({
        url: 'https://slow.example.com/health',
        timeoutMs: 40,
        lookup: publicLookup,
        httpsTransport: slowTransport
      })
    ).rejects.toMatchObject({
      category: CHECK_ERROR_CATEGORIES.TIMEOUT
    });

    const largeHeaderTransport = createMockTransport(({ responseCb }) => {
      responseCb(createMockResponse(200, { 'content-length': '2048' }));
    });

    await expect(
      executeSafeHttpRequest({
        url: 'https://large.example.com/health',
        maxResponseBytes: 512,
        lookup: publicLookup,
        httpsTransport: largeHeaderTransport
      })
    ).rejects.toMatchObject({
      category: CHECK_ERROR_CATEGORIES.RESPONSE_TOO_LARGE
    });

    const largeStreamTransport = createMockTransport(({ responseCb }) => {
      const res = createMockResponse(200, {}, ['a'.repeat(300), 'b'.repeat(300)]);
      responseCb(res);
      res.emitChunks();
    });

    await expect(
      executeSafeHttpRequest({
        url: 'https://stream.example.com/health',
        maxResponseBytes: 500,
        lookup: publicLookup,
        httpsTransport: largeStreamTransport
      })
    ).rejects.toMatchObject({
      category: CHECK_ERROR_CATEGORIES.RESPONSE_TOO_LARGE
    });
  });

  it('strips custom request headers on cross-origin redirects', async () => {
    const publicLookup = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]);

    const httpsTransport = createMockTransport(({ options, responseCb }) => {
      if (options.hostname === 'origin-a.example.com') {
        responseCb(createMockResponse(302, { location: 'https://origin-b.example.com/health' }));
        return;
      }
      const res = createMockResponse(200, {}, ['ok']);
      responseCb(res);
      res.emitChunks();
    });

    const result = await executeSafeHttpRequest({
      url: 'https://origin-a.example.com/start',
      headers: { 'X-Custom-Key': 'sensitive-value', 'X-Trace-Id': 'trace-1' },
      lookup: publicLookup,
      httpsTransport
    });

    expect(result.statusCode).toBe(200);
    expect(result.redirectCount).toBe(1);
    expect(httpsTransport.calls).toHaveLength(2);
    expect(httpsTransport.calls[0].headers['X-Custom-Key']).toBe('sensitive-value');
    expect(httpsTransport.calls[0].headers['X-Trace-Id']).toBe('trace-1');
    expect(httpsTransport.calls[1].headers['X-Custom-Key']).toBeUndefined();
    expect(httpsTransport.calls[1].headers['X-Trace-Id']).toBeUndefined();
  });

  it('downgrades POST requests to GET and drops body on 301 and 302 redirects', async () => {
    const publicLookup = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]);

    for (const redirectCode of [301, 302]) {
      const requests = [];
      const httpsTransport = createMockTransport(({ options, req, responseCb }) => {
        requests.push({
          method: options.method,
          headers: options.headers,
          chunks: req.writtenChunks
        });
        if (options.path === '/submit') {
          responseCb(createMockResponse(redirectCode, { location: '/result' }));
          return;
        }
        const res = createMockResponse(200, {}, ['done']);
        responseCb(res);
        res.emitChunks();
      });

      const result = await executeSafeHttpRequest({
        url: 'https://example.com/submit',
        method: 'POST',
        body: '{"check":true}',
        lookup: publicLookup,
        httpsTransport
      });

      expect(result.statusCode).toBe(200);
      expect(requests).toHaveLength(2);
      expect(requests[0].method).toBe('POST');
      expect(requests[0].chunks).toHaveLength(1);
      expect(requests[1].method).toBe('GET');
      expect(requests[1].chunks).toHaveLength(0);
      expect(requests[1].headers['Content-Length']).toBeUndefined();
    }
  });

  it('enforces the combined request deadline across slow DNS and multiple redirect hops', async () => {
    vi.useFakeTimers();
    try {
      const slowLookup = vi.fn(
        () =>
          new Promise((resolve) => {
            setTimeout(() => resolve([{ address: '93.184.216.34', family: 4 }]), 60);
          })
      );

      const httpsTransport = createMockTransport(({ responseCb }) => {
        responseCb(createMockResponse(302, { location: '/hop-2' }));
      });

      const promise = executeSafeHttpRequest({
        url: 'https://slow-chain.example.com/hop-1',
        timeoutMs: 100,
        dnsTimeoutMs: 5000,
        lookup: slowLookup,
        httpsTransport
      });

      const assertion = expect(promise).rejects.toMatchObject({
        category: CHECK_ERROR_CATEGORIES.TIMEOUT
      });

      await vi.advanceTimersByTimeAsync(150);
      await assertion;
      expect(slowLookup).toHaveBeenCalledTimes(2);
      expect(httpsTransport.calls).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

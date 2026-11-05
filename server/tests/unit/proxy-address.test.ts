import { IncomingMessage } from 'http';
import { connectionRateLimitIdentity } from '../../src/modules/realtime/infrastructure/websocket/gateway';

describe('WebSocket rate-limit client identity', () => {
  it('does not trust forwarded headers without a proxy policy and resolves configured proxy chains', () => {
    const request = { socket: { remoteAddress: '127.0.0.1' }, headers: { 'x-forwarded-for': '198.51.100.20, 127.0.0.1' } } as unknown as IncomingMessage;
    expect(connectionRateLimitIdentity(request, false)).toBe('127.0.0.1');
    expect(connectionRateLimitIdentity(request, 'loopback')).toBe('198.51.100.20');
    expect(connectionRateLimitIdentity(request, 'invalid')).toBe('127.0.0.1');
  });
});

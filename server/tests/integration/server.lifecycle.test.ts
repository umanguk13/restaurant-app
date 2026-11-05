import { AddressInfo } from 'net';
import { AppConfig } from '../../src/config/app.config';
import { shutdownServer, startServer } from '../../src/server';

function testConfig(): AppConfig {
  return { serviceName: 'lifecycle-test', serviceVersion: '1.0.0', buildVersion: 'test-build', environment: 'test', host: '127.0.0.1', port: 0, apiPrefix: '/api', apiVersion: 'v1', corsOrigin: ['http://localhost:4200'], corsCredentials: true, jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent', auth: { passwordSaltRounds: 10, accessSecret: 'lifecycle-test-access-secret-0123456789', refreshSecret: 'lifecycle-test-refresh-secret-0123456789', issuer: 'lifecycle-test', audience: 'lifecycle-test', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' }, database: { enabled: false, poolMax: 2, idleTimeoutMillis: 1000, connectionTimeoutMillis: 1000 }, redis: { enabled: false, host: '127.0.0.1', port: 6379, database: 0, connectTimeoutMs: 500, commandTimeoutMs: 100, reconnectLimit: 0, idempotencyTtlMs: 60000 }, realtime: { enabled: true, heartbeatIntervalMs: 1000, connectionTimeoutMs: 3000, maxConnections: 10, maxSubscriptionsPerConnection: 2, maxMessageBytes: 2048, maxSubscribeRequestsPerMinute: 5 }, security: { trustProxy: false, hstsEnabled: false, contentSecurityPolicyEnabled: true, shutdownTimeoutMs: 3000, requestTimeoutMs: 5000, headersTimeoutMs: 4000, keepAliveTimeoutMs: 1000 } };
}

describe('server lifecycle', () => {
  it('starts on the configured HTTP server and performs idempotent graceful shutdown', async () => {
    const priorExitCode = process.exitCode;
    const server = await startServer(testConfig());
    const address = server.address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${address.port}/api/v1/health`);
    expect(response.status).toBe(200);
    expect(server.requestTimeout).toBe(5000);
    expect(server.headersTimeout).toBe(4000);
    expect(server.keepAliveTimeout).toBe(1000);

    const firstShutdown = shutdownServer(0);
    const duplicateShutdown = shutdownServer(0);
    expect(duplicateShutdown).toBe(firstShutdown);
    await firstShutdown;
    expect(server.listening).toBe(false);
    process.exitCode = priorExitCode;
  });
});

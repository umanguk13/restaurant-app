import { contextMiddleware } from '../../src/middleware/context.middleware';

function request(headers: Record<string, string> = {}) {
  return { header: (name: string) => headers[name.toLowerCase()] } as never;
}

describe('context middleware correlation IDs', () => {
  it('echoes a valid correlation ID without changing tenant context', () => {
    const req = request({ 'x-correlation-id': 'checkout:batch-7', 'x-restaurant-id': '33333333-3333-4333-8333-333333333333' }) as any;
    const res = { setHeader: jest.fn() } as any;
    const next = jest.fn();

    contextMiddleware(req, res, next);

    expect(res.setHeader).toHaveBeenCalledWith('X-Correlation-Id', 'checkout:batch-7');
    expect(req.context).toMatchObject({ correlationId: 'checkout:batch-7', restaurantId: '33333333-3333-4333-8333-333333333333' });
    expect(next).toHaveBeenCalledWith();
  });

  it('generates a correlation ID when absent and rejects unsafe values', () => {
    const res = { setHeader: jest.fn() } as any;
    const next = jest.fn();
    const req = request() as any;
    contextMiddleware(req, res, next);
    expect(req.context.correlationId).toMatch(/^[0-9a-f-]{36}$/);

    const invalidNext = jest.fn();
    contextMiddleware(request({ 'x-correlation-id': 'bad value' }) as any, res, invalidNext);
    expect(invalidNext).toHaveBeenCalledWith(expect.objectContaining({ code: 'VALIDATION_ERROR', status: 400 }));

    const emptyNext = jest.fn();
    contextMiddleware(request({ 'x-correlation-id': '' }) as any, res, emptyNext);
    expect(emptyNext).toHaveBeenCalledWith(expect.objectContaining({ code: 'VALIDATION_ERROR', status: 400 }));
  });

  it('accepts valid W3C trace context only as optional observability metadata', () => {
    const req = request({ traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01' }) as any;
    const next = jest.fn();
    contextMiddleware(req, { setHeader: jest.fn() } as any, next);
    expect(req.context).toMatchObject({ traceId: '4bf92f3577b34da6a3ce929d0e0e4736', spanId: '00f067aa0ba902b7' });
  });
});
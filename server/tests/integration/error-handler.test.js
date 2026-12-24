const express = require('express');
const request = require('supertest');
const { errorHandler } = require('../../src/api/middleware/error-handler');
const { requestLogger } = require('../../src/api/middleware/request-logger');
const { AppError } = require('../../src/lib/errors');
const { createTestLogger } = require('../helpers/test-logger');

const GENERIC_ERROR = {
  error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again later.' },
};

let log;

beforeEach(() => {
  log = createTestLogger();
});

function errorLines() {
  return log.lines().filter((line) => line.level === 'error');
}

// A small app with one route, so we can make that route fail in different ways.
function appWithRoute(handler) {
  const app = express();
  app.use(requestLogger(log.logger));
  app.get('/test/:id', handler);
  app.use(errorHandler);
  return app;
}

function appThatThrows(error) {
  return appWithRoute(() => {
    throw error;
  });
}

describe('errorHandler', () => {
  it('sends the status, code and message of an expected error', async () => {
    const app = appThatThrows(new AppError(409, 'ALREADY_REPORTED', 'Already reported.'));

    const response = await request(app).get('/test/1');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'ALREADY_REPORTED', message: 'Already reported.' },
    });
    expect(errorLines()).toEqual([]);
  });

  it('logs an expected error when the problem is on our side', async () => {
    const app = appThatThrows(new AppError(503, 'UNAVAILABLE', 'Try again later.'));

    const response = await request(app).get('/test/1');

    expect(response.status).toBe(503);
    expect(errorLines()).toHaveLength(1);
  });

  it('hides the details of an unexpected error but logs them', async () => {
    const error = new Error('password=hunter2 at db.internal:5432');

    const response = await request(appThatThrows(error)).get('/test/1');

    expect(response.status).toBe(500);
    expect(response.body).toEqual(GENERIC_ERROR);
    expect(errorLines()).toEqual([
      expect.objectContaining({
        requestId: response.headers['x-request-id'],
        err: expect.objectContaining({ message: error.message, stack: error.stack }),
      }),
    ]);
  });

  it('handles an error from an async route', async () => {
    const app = appWithRoute(async () => {
      await Promise.reject(new Error('lookup failed'));
    });

    const response = await request(app).get('/test/1');

    expect(response.status).toBe(500);
    expect(response.body).toEqual(GENERIC_ERROR);
  });

  it('handles a thrown value that is not an Error', async () => {
    const response = await request(appThatThrows('just text')).get('/test/1');

    expect(response.status).toBe(500);
    expect(response.body).toEqual(GENERIC_ERROR);
  });

  it('does not pass on the status of a failed external service', async () => {
    const error = Object.assign(new Error('Invalid API key'), { status: 401 });

    const response = await request(appThatThrows(error)).get('/test/1');

    expect(response.status).toBe(500);
    expect(response.body).toEqual(GENERIC_ERROR);
  });

  it('answers a malformed address with 400', async () => {
    const response = await request(appWithRoute((_req, res) => res.end())).get('/test/%E0%A4%A');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { code: 'BAD_REQUEST', message: 'Bad Request' } });
  });

  it('uses the standard message when Express rejects a request', async () => {
    const error = Object.assign(new Error('contains visitor data'), { status: 413, expose: true });

    const response = await request(appThatThrows(error)).get('/test/1');

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      error: { code: 'PAYLOAD_TOO_LARGE', message: 'Payload Too Large' },
    });
  });

  it('leaves the query string out of the log', async () => {
    await request(appThatThrows(new Error('failed'))).get('/test/1?token=private');

    expect(errorLines()[0]).toMatchObject({ method: 'GET', path: '/test/1' });
    expect(log.output()).not.toContain('private');
  });

  it('closes the connection if part of the answer was already sent', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const app = appWithRoute((_req, res) => {
      res.write('partial');
      throw new Error('failed midway');
    });

    await expect(request(app).get('/test/1')).rejects.toThrow();

    // Logged once by us, and not printed a second time by Express.
    expect(errorLines()).toHaveLength(1);
    expect(consoleError).not.toHaveBeenCalled();
    expect(log.output()).toContain('Connection closed before the answer was complete');
    consoleError.mockRestore();
  });
});

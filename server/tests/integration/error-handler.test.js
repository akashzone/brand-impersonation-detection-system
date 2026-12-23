const express = require('express');
const request = require('supertest');
const { errorHandler } = require('../../src/api/middleware/error-handler');
const { AppError } = require('../../src/lib/errors');

const GENERIC_ERROR = {
  error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again later.' },
};

// A small app with one route, so we can make that route fail in different ways.
function appWithRoute(handler) {
  const app = express();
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
  let log;

  // Capture the error log, so we can check it and keep the test output clean.
  beforeEach(() => {
    log = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    log.mockRestore();
  });

  it('sends the status, code and message of an expected error', async () => {
    const app = appThatThrows(new AppError(409, 'ALREADY_REPORTED', 'Already reported.'));

    const response = await request(app).get('/test/1');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'ALREADY_REPORTED', message: 'Already reported.' },
    });
    expect(log).not.toHaveBeenCalled();
  });

  it('logs an expected error when the problem is on our side', async () => {
    const app = appThatThrows(new AppError(503, 'UNAVAILABLE', 'Try again later.'));

    const response = await request(app).get('/test/1');

    expect(response.status).toBe(503);
    expect(log).toHaveBeenCalledTimes(1);
  });

  it('hides the details of an unexpected error but logs them', async () => {
    const error = new Error('password=hunter2 at db.internal:5432');

    const response = await request(appThatThrows(error)).get('/test/1');

    expect(response.status).toBe(500);
    expect(response.body).toEqual(GENERIC_ERROR);
    expect(log).toHaveBeenCalledWith(expect.any(String), error);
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

    expect(log.mock.calls[0][0]).toBe('GET /test/1 failed:');
  });

  it('closes the connection if part of the answer was already sent', async () => {
    const app = appWithRoute((_req, res) => {
      res.write('partial');
      throw new Error('failed midway');
    });

    await expect(request(app).get('/test/1')).rejects.toThrow();
  });
});

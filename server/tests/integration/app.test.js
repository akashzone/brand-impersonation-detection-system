const request = require('supertest');
const { createApp } = require('../../src/app');

describe('createApp', () => {
  it.each(['get', 'post', 'delete'])(
    'answers an unknown address with JSON (%s)',
    async (method) => {
      const response = await request(createApp())[method]('/does-not-exist');

      expect(response.status).toBe(404);
      expect(response.type).toBe('application/json');
      expect(response.body).toEqual({
        error: { code: 'NOT_FOUND', message: 'This address does not exist.' },
      });
    },
  );

  it('does not reveal that it runs on Express', async () => {
    const response = await request(createApp()).get('/');

    expect(response.headers).not.toHaveProperty('x-powered-by');
  });

  it('creates a separate app each time', () => {
    expect(createApp()).not.toBe(createApp());
  });
});

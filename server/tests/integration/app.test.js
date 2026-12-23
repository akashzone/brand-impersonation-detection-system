const request = require('supertest');
const { createApp } = require('../../src/app');

describe('createApp', () => {
  it('answers 404 for an unknown path', async () => {
    const response = await request(createApp()).get('/does-not-exist');

    expect(response.status).toBe(404);
  });

  it('does not reveal that it runs on Express', async () => {
    const response = await request(createApp()).get('/');

    expect(response.headers).not.toHaveProperty('x-powered-by');
  });

  it('creates a separate app each time', () => {
    expect(createApp()).not.toBe(createApp());
  });
});

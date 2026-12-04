process.env.NODE_ENV = 'test';
process.env.PORT = '5000';
process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/testdb';
process.env.DIRECT_URL = 'postgresql://user:pass@localhost:5432/testdb';
process.env.JWT_SECRET = 'test-jwt-secret-at-least-16-chars';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-at-least-16-chars';

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config/env';

const BASE_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: 'test',
  PORT: '5000',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/testdb',
  DIRECT_URL: 'postgresql://user:pass@localhost:5432/testdb',
  JWT_SECRET: 'test-jwt-secret-at-least-16-chars',
  JWT_REFRESH_SECRET: 'test-refresh-secret-at-least-16-chars',
  CLIENT_URL: 'http://localhost:3000',
};

test('loadConfig parses comma-separated CLIENT_URL and normalizes trailing slashes', () => {
  const cfg = loadConfig({
    ...BASE_ENV,
    CLIENT_URL: 'https://citizen-connect.vercel.app/, http://localhost:3000/ ',
  });

  assert.deepEqual(cfg.clientUrls, [
    'https://citizen-connect.vercel.app',
    'http://localhost:3000',
  ]);
  assert.equal(cfg.apiUrl, 'http://localhost:5000');
});

test('loadConfig enables trustProxy automatically in production', () => {
  const cfg = loadConfig({
    ...BASE_ENV,
    NODE_ENV: 'production',
    API_URL: 'https://citizen-api.onrender.com/',
    CLIENT_URL: 'https://citizen-connect-test.vercel.app',
    RESEND_API_KEY: 'resend_test_key',
    EMAIL_FROM: 'accounts@example.test',
  });

  assert.equal(cfg.isProduction, true);
  assert.equal(cfg.trustProxy, true);
  assert.equal(cfg.apiUrl, 'https://citizen-api.onrender.com');
});

test('loadConfig rejects production configuration without reset email or a production frontend origin', () => {
  assert.throws(
    () =>
      loadConfig({
        ...BASE_ENV,
        NODE_ENV: 'production',
      }),
    /RESEND_API_KEY/
  );
});

test('loadConfig throws on missing database URLs or short JWT_SECRET', () => {
  assert.throws(
    () =>
      loadConfig({
        ...BASE_ENV,
        DATABASE_URL: '',
      }),
    /DATABASE_URL/
  );

  assert.throws(
    () =>
      loadConfig({
        ...BASE_ENV,
        DIRECT_URL: '',
      }),
    /DIRECT_URL/
  );

  assert.throws(
    () =>
      loadConfig({
        ...BASE_ENV,
        JWT_SECRET: 'short',
      }),
    /JWT_SECRET/
  );
});

test('loadConfig detects configured vs placeholder Cloudinary credentials', () => {
  const unconfigured = loadConfig({
    ...BASE_ENV,
    CLOUDINARY_CLOUD_NAME: 'your-cloudinary-cloud-name',
    CLOUDINARY_API_KEY: 'abc',
    CLOUDINARY_API_SECRET: 'xyz',
  });
  assert.equal(unconfigured.cloudinary.isConfigured, false);

  const configured = loadConfig({
    ...BASE_ENV,
    CLOUDINARY_CLOUD_NAME: 'my-cloud',
    CLOUDINARY_API_KEY: 'key123',
    CLOUDINARY_API_SECRET: 'secret123',
  });
  assert.equal(configured.cloudinary.isConfigured, true);
});

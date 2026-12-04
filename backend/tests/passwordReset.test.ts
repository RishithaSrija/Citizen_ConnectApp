process.env.NODE_ENV = 'test';
process.env.PORT = '5000';
process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/testdb';
process.env.DIRECT_URL = 'postgresql://user:pass@localhost:5432/testdb';
process.env.JWT_SECRET = 'test-access-secret-with-at-least-32-characters';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-with-at-least-32-characters';
process.env.CLIENT_URL = 'https://citizen-connect-test.vercel.app';
process.env.RESEND_API_KEY = 'resend_test_key';
process.env.EMAIL_FROM = 'accounts@example.test';

import test from 'node:test';
import assert from 'node:assert/strict';
import { PasswordResetService } from '../src/services/passwordReset.service';

test('password reset delivers a short-lived one-time token without returning it to callers', async () => {
  PasswordResetService.clearAll();
  PasswordResetService.setDispatcher(null);

  const originalFetch = globalThis.fetch;
  const sentPayloads: Record<string, unknown>[] = [];
  globalThis.fetch = async (input, init) => {
    assert.equal(String(input), 'https://api.resend.com/emails');
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer resend_test_key');
    sentPayloads.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(JSON.stringify({ id: 'email_test' }), { status: 200 });
  };

  try {
    const token = PasswordResetService.createToken('user-reset-test', 'person@example.test');
    await PasswordResetService.deliverToken({
      userId: 'user-reset-test',
      email: 'person@example.test',
      token,
    });

    assert.equal(sentPayloads.length, 1);
    const emailPayload = sentPayloads[0];
    assert.equal(emailPayload.to instanceof Array, true);
    assert.equal((emailPayload.to as string[])[0], 'person@example.test');
    assert.equal(String(emailPayload.text).includes(token), true);
    assert.equal(PasswordResetService.consumeToken(token)?.userId, 'user-reset-test');
    assert.equal(PasswordResetService.consumeToken(token), null);
  } finally {
    globalThis.fetch = originalFetch;
    PasswordResetService.clearAll();
  }
});

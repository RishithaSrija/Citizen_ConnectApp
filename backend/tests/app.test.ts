// Configure isolated test environment before importing app modules
process.env.NODE_ENV = 'test';
process.env.PORT = '5000';
process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/testdb';
process.env.DIRECT_URL = 'postgresql://postgres:postgres@localhost:5432/testdb';
process.env.JWT_SECRET = 'test-access-secret-minimum-32-characters-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters-long';
process.env.CLIENT_URL = 'https://citizen-connect.vercel.app,http://localhost:3000';
process.env.GEMINI_API_KEY = '';
process.env.CLOUDINARY_CLOUD_NAME = '';

import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { PassThrough } from 'node:stream';
import * as bcrypt from 'bcrypt';
import { createApp } from '../src/app';
import { prisma } from '../src/config/database';
import { env } from '../src/config/env';
import { generateTokens } from '../src/utils/jwt';
import { PasswordResetService } from '../src/services/passwordReset.service';

const { app, httpServer } = createApp();

interface DispatchOptions {
  method?: string;
  path: string;
  headers?: Record<string, string>;
  body?: unknown;
  rawBody?: string;
}

interface DispatchResult {
  status: number;
  headers: http.OutgoingHttpHeaders;
  text: string;
  json: () => any;
}

function requestApp(opts: DispatchOptions): Promise<DispatchResult> {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough() as unknown as http.IncomingMessage['socket'];
    (socket as any).remoteAddress = '127.0.0.1';

    const req = new http.IncomingMessage(socket);
    req.method = opts.method || 'GET';
    req.url = opts.path;

    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(opts.headers || {})) {
      headers[k.toLowerCase()] = v;
    }

    let payload: string | undefined = opts.rawBody;
    if (payload === undefined && opts.body !== undefined) {
      payload = JSON.stringify(opts.body);
      if (!headers['content-type']) {
        headers['content-type'] = 'application/json';
      }
    }
    if (payload !== undefined) {
      headers['content-length'] = String(Buffer.byteLength(payload));
    }

    req.headers = headers;

    const res = new http.ServerResponse(req);
    const bodyChunks: Buffer[] = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    let settled = false;

    const finalize = () => {
      if (settled) return;
      settled = true;
      const text = Buffer.concat(bodyChunks).toString('utf8');
      resolve({
        status: res.statusCode,
        headers: res.getHeaders(),
        text,
        json: () => JSON.parse(text),
      });
    };

    (res as any).write = (chunk: any, encoding?: any, cb?: any) => {
      if (chunk) {
        bodyChunks.push(
          Buffer.isBuffer(chunk)
            ? chunk
            : Buffer.from(
                chunk,
                typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8'
              )
        );
      }
      return origWrite(chunk, encoding, cb);
    };

    (res as any).end = (chunk?: any, encoding?: any, cb?: any) => {
      if (typeof chunk === 'function') {
        cb = chunk;
        chunk = undefined;
      } else if (typeof encoding === 'function') {
        cb = encoding;
        encoding = undefined;
      }
      if (chunk) {
        bodyChunks.push(
          Buffer.isBuffer(chunk)
            ? chunk
            : Buffer.from(
                chunk,
                typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8'
              )
        );
      }
      const result = origEnd(chunk, encoding, cb);
      queueMicrotask(finalize);
      return result;
    };

    res.on('finish', finalize);
    res.on('error', reject);

    if (payload !== undefined) {
      req.push(payload);
    }
    req.push(null);

    app(req, res);
  });
}

function cookieValue(res: DispatchResult, name: string): string {
  const headers = res.headers['set-cookie'];
  const list = Array.isArray(headers) ? headers : headers ? [headers] : [];
  const match = list
    .map((value) => String(value).match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`)))
    .find(Boolean);
  assert.ok(match?.[1], `${name} cookie should be present`);
  return match[1];
}

// Save original Prisma methods to restore cleanly
const origQueryRaw = prisma.$queryRaw.bind(prisma);
const origUserFindUnique = prisma.user.findUnique;
const origUserFindMany = prisma.user.findMany;
const origUserCreate = prisma.user.create;
const origUserUpdate = prisma.user.update;
const origComplaintFindMany = prisma.complaint.findMany;
const origComplaintFindFirst = prisma.complaint.findFirst;
const origComplaintFindUnique = prisma.complaint.findUnique;
const origComplaintCreate = prisma.complaint.create;
const origComplaintUpdate = prisma.complaint.update;
const origComplaintDelete = prisma.complaint.delete;
const origComplaintImageCreate = prisma.complaintImage.create;
const origTransaction = prisma.$transaction.bind(prisma);
const origDepartmentFindUnique = prisma.department.findUnique;
const origNotificationFindMany = prisma.notification.findMany;
const origNotificationFindUnique = prisma.notification.findUnique;
const origNotificationCreate = prisma.notification.create;
const origNotificationUpdate = prisma.notification.update;
const origNotificationUpdateMany = prisma.notification.updateMany;
const origNotificationCount = prisma.notification.count;
const origNotificationCreateMany = prisma.notification.createMany;
const origStatusUpdateCreate = prisma.statusUpdate.create;
const origChatHistoryCreate = prisma.chatHistory.create;

after(() => {
  (prisma as any).$queryRaw = origQueryRaw;
  (prisma.user as any).findUnique = origUserFindUnique;
  (prisma.user as any).findMany = origUserFindMany;
  (prisma.user as any).create = origUserCreate;
  (prisma.user as any).update = origUserUpdate;
  (prisma.complaint as any).findMany = origComplaintFindMany;
  (prisma.complaint as any).findFirst = origComplaintFindFirst;
  (prisma.complaint as any).findUnique = origComplaintFindUnique;
  (prisma.complaint as any).create = origComplaintCreate;
  (prisma.complaint as any).update = origComplaintUpdate;
  (prisma.complaint as any).delete = origComplaintDelete;
  (prisma.complaintImage as any).create = origComplaintImageCreate;
  (prisma as any).$transaction = origTransaction;
  (prisma.department as any).findUnique = origDepartmentFindUnique;
  (prisma.notification as any).findMany = origNotificationFindMany;
  (prisma.notification as any).findUnique = origNotificationFindUnique;
  (prisma.notification as any).create = origNotificationCreate;
  (prisma.notification as any).update = origNotificationUpdate;
  (prisma.notification as any).updateMany = origNotificationUpdateMany;
  (prisma.notification as any).count = origNotificationCount;
  (prisma.notification as any).createMany = origNotificationCreateMany;
  (prisma.statusUpdate as any).create = origStatusUpdateCreate;
  (prisma.chatHistory as any).create = origChatHistoryCreate;

  httpServer.close();
});

beforeEach(() => {
  (prisma as any).$queryRaw = async () => [{ '?column?': 1 }];
  (env as any).isProduction = false;
});

test('GET /health and /api/health return 200 without exposing secrets', async () => {
  for (const path of ['/health', '/api/health']) {
    const res = await requestApp({ path });
    assert.equal(res.status, 200);
    const body = res.json();
    assert.equal(body.success, true);
    assert.equal(body.status, 'ok');
    assert.equal('checks' in body, false);
    assert.equal('databaseUrl' in body, false);
    assert.equal('env' in body, false);
  }
});

test('GET /health returns 503 when database check fails', async () => {
  (prisma as any).$queryRaw = async () => {
    throw new Error('Connection refused postgres://secret@host');
  };

  const res = await requestApp({ path: '/health' });
  assert.equal(res.status, 503);
  const body = res.json();
  assert.equal(body.success, false);
  assert.equal(body.status, 'degraded');
  assert.equal('checks' in body, false);
  assert.equal(res.text.includes('postgres://'), false);
});

test('CORS allows configured Vercel origin and rejects unknown origin', async () => {
  const allowedRes = await requestApp({
    path: '/health',
    headers: { Origin: 'https://citizen-connect.vercel.app' },
  });
  assert.equal(allowedRes.status, 200);
  assert.equal(
    allowedRes.headers['access-control-allow-origin'],
    'https://citizen-connect.vercel.app'
  );
  assert.equal(allowedRes.headers['access-control-allow-credentials'], 'true');
  assert.ok(allowedRes.headers['x-request-id']);

  const blockedRes = await requestApp({
    path: '/health',
    headers: { Origin: 'https://evil-site.example.com' },
  });
  assert.equal(blockedRes.status, 403);
  const blockedBody = blockedRes.json();
  assert.equal(blockedBody.code, 'CORS_FORBIDDEN');
});

test('404 and malformed JSON return structured error payloads', async () => {
  const notFoundRes = await requestApp({ path: '/api/non-existent-route' });
  assert.equal(notFoundRes.status, 404);
  const nfBody = notFoundRes.json();
  assert.equal(nfBody.success, false);
  assert.equal(nfBody.code, 'ROUTE_NOT_FOUND');

  const badJsonRes = await requestApp({
    method: 'POST',
    path: '/api/auth/login',
    headers: { 'Content-Type': 'application/json' },
    rawBody: '{"email":',
  });
  assert.equal(badJsonRes.status, 400);
  const bjBody = badJsonRes.json();
  assert.equal(bjBody.success, false);
  assert.equal(bjBody.code, 'INVALID_JSON');
});

test('Production error handler hides internal error messages and stack traces', async () => {
  (env as any).isProduction = true;

  for (const path of ['/__test/boom', '/__test/internal-app-error']) {
    const res = await requestApp({ path });
    assert.equal(res.status, 500);
    const body = res.json();
    assert.equal(body.success, false);
    assert.equal(body.code, 'INTERNAL_ERROR');
    assert.equal(body.error, 'An unexpected server error occurred.');
    assert.equal('stack' in body, false);
    assert.equal(res.text.includes('secret=abc'), false);
    assert.equal(res.text.includes('Sensitive internal operation detail'), false);
  }
});

test('authenticateJWT rejects forged unsigned user_session cookie', async () => {
  const res = await requestApp({
    path: '/api/auth/me',
    headers: {
      Cookie: 'user_session=' + encodeURIComponent(JSON.stringify({ id: 'user-admin' })),
    },
  });
  assert.equal(res.status, 401);
  const body = res.json();
  assert.equal(body.success, false);
  assert.equal(body.code, 'AUTH_REQUIRED');
});

test('Auth routes: register, login, me, refresh, forgotPassword (no token leak), logout', async () => {
  const hashedPassword = await bcrypt.hash('password123', 10);
  const mockUser = {
    id: 'user-1',
    fullName: 'Test Citizen',
    email: 'citizen@example.com',
    phone: '+15551234',
    password: hashedPassword,
    role: 'citizen',
    departmentId: null,
    refreshToken: null as string | null,
    profileImage: null,
    createdAt: new Date(),
  };
  let registeredPasswordHash = '';

  (prisma.user as any).findUnique = async ({ where }: any) => {
    if (where.email === mockUser.email || where.id === mockUser.id) {
      return mockUser;
    }
    return null;
  };
  (prisma.user as any).create = async ({ data }: any) => {
    const created = {
      ...mockUser,
      ...data,
      id: 'user-new',
    };
    registeredPasswordHash = created.password;
    return created;
  };
  (prisma.user as any).update = async ({ data }: any) => {
    if (data.refreshToken !== undefined) {
      mockUser.refreshToken = data.refreshToken;
    }
    if (data.password !== undefined) {
      mockUser.password = data.password;
    }
    return mockUser;
  };

  // Validation failure on register
  const badReg = await requestApp({
    method: 'POST',
    path: '/api/auth/register',
    body: { name: 'A', email: 'bad', password: '123', phone: '1' },
  });
  assert.equal(badReg.status, 400);
  assert.equal(badReg.json().code, 'VALIDATION_ERROR');

  const roleEscalation = await requestApp({
    method: 'POST',
    path: '/api/auth/register',
    body: {
      name: 'Privileged User',
      email: 'privileged@example.com',
      password: 'password123',
      phone: '+15559998',
      role: 'admin',
    },
  });
  assert.equal(roleEscalation.status, 403);
  assert.equal(roleEscalation.json().code, 'ROLE_ASSIGNMENT_FORBIDDEN');

  // Register success
  const regRes = await requestApp({
    method: 'POST',
    path: '/api/auth/register',
    body: {
      name: 'New Citizen',
      email: 'newcitizen@example.com',
      password: 'password123',
      phone: '+15559999',
    },
  });
  assert.equal(regRes.status, 201);
  assert.equal('accessToken' in regRes.json(), false);
  assert.equal(await bcrypt.compare('password123', registeredPasswordHash), true);
  assert.ok(cookieValue(regRes, 'access_token'));
  assert.ok(cookieValue(regRes, 'refresh_token'));
  assert.match(JSON.stringify(regRes.headers['set-cookie']), /httponly/i);

  // Login success
  const loginRes = await requestApp({
    method: 'POST',
    path: '/api/auth/login',
    body: { email: 'citizen@example.com', password: 'password123' },
  });
  assert.equal(loginRes.status, 200);
  const loginBody = loginRes.json();
  assert.equal(loginBody.success, true);
  assert.equal('accessToken' in loginBody, false);
  assert.equal('refreshToken' in loginBody, false);
  assert.equal(loginBody.user.email, 'citizen@example.com');
  const accessToken = cookieValue(loginRes, 'access_token');
  const refreshToken = cookieValue(loginRes, 'refresh_token');

  // GET /api/auth/me with Bearer token
  const meRes = await requestApp({
    path: '/api/auth/me',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  assert.equal(meRes.status, 200);
  assert.equal(meRes.json().user.id, 'user-1');

  // POST /api/auth/refresh
  const refreshRes = await requestApp({
    method: 'POST',
    path: '/api/auth/refresh',
    body: { refreshToken },
  });
  assert.equal(refreshRes.status, 200);
  const refreshBody = refreshRes.json();
  assert.equal('accessToken' in refreshBody, false);
  const refreshedAccessToken = cookieValue(refreshRes, 'access_token');

  // POST /api/auth/forgot-password must NOT leak resetToken
  const forgotRes = await requestApp({
    method: 'POST',
    path: '/api/auth/forgot-password',
    body: { email: 'citizen@example.com' },
  });
  assert.equal(forgotRes.status, 200);
  assert.equal('resetToken' in forgotRes.json(), false);

  let issuedResetToken = '';
  PasswordResetService.setDispatcher(({ token }) => {
    issuedResetToken = token;
  });
  const forgotWithDispatcher = await requestApp({
    method: 'POST',
    path: '/api/auth/forgot-password',
    body: { email: 'citizen@example.com' },
  });
  assert.equal(forgotWithDispatcher.status, 200);
  assert.ok(issuedResetToken);

  // POST /api/auth/reset-password rejects an invalid token without leaking internals
  const resetRes = await requestApp({
    method: 'POST',
    path: '/api/auth/reset-password',
    body: { token: 'invalid-reset-token', newPassword: 'new-password-123' },
  });
  assert.equal(resetRes.status, 400);
  assert.equal(resetRes.json().code, 'INVALID_RESET_TOKEN');

  const validResetRes = await requestApp({
    method: 'POST',
    path: '/api/auth/reset-password',
    body: { token: issuedResetToken, newPassword: 'replacement-password' },
  });
  assert.equal(validResetRes.status, 200);
  assert.equal(await bcrypt.compare('replacement-password', mockUser.password), true);
  assert.equal(mockUser.refreshToken, null);
  PasswordResetService.setDispatcher(null);

  // POST /api/auth/logout
  const logoutRes = await requestApp({
    method: 'POST',
    path: '/api/auth/logout',
    headers: { Authorization: `Bearer ${refreshedAccessToken}` },
  });
  assert.equal(logoutRes.status, 200);
  assert.equal(mockUser.refreshToken, null);
  const afterLogoutRes = await requestApp({
    path: '/api/auth/me',
    headers: { Authorization: `Bearer ${refreshedAccessToken}` },
  });
  assert.equal(afterLogoutRes.status, 401);
  assert.equal(afterLogoutRes.json().code, 'TOKEN_REVOKED');
});

test('Complaints, AI, Notifications, and Users routes work end-to-end with Bearer JWT', async () => {
  const citizenUser = {
    id: 'user-citizen',
    email: 'citizen@example.com',
    fullName: 'Aria Sterling',
    role: 'citizen',
    phone: '+15550199',
    departmentId: null,
    profileImage: null,
    createdAt: new Date(),
  };

  const { accessToken } = generateTokens(citizenUser.id, citizenUser.role);

  const sampleComplaint = {
    id: 'comp-1',
    complaintNumber: 'CIV-2026-0001',
    title: 'Broken Streetlight on Oak Lane',
    description: 'Streetlight has been out for five days near the park.',
    category: 'Street Lights',
    priority: 'Medium',
    status: 'Submitted',
    address: 'Oak Lane',
    latitude: 37.77,
    longitude: -122.41,
    citizenId: citizenUser.id,
    departmentId: 'dept-elec',
    contactPhone: citizenUser.phone,
    internalNotes: null,
    estimatedResolutionTime: null,
    aiSummary: {
      summary: 'Dark street.',
      priority: 'Medium',
      recommendedDepartment: 'Electricity Department',
    },
    createdAt: new Date(),
    updatedAt: new Date(),
    citizen: citizenUser,
    department: { id: 'dept-elec', name: 'Electricity Department' },
    images: [],
    statusUpdates: [],
  };

  (prisma.user as any).findUnique = async ({ where }: any) =>
    where.id === citizenUser.id
      ? citizenUser
      : where.id === 'user-admin'
        ? { ...citizenUser, id: 'user-admin', role: 'admin', fullName: 'Test Admin' }
        : null;
  (prisma.user as any).update = async ({ data }: any) => ({ ...citizenUser, ...data });
  (prisma.user as any).findMany = async () => [];
  (prisma.complaint as any).findMany = async () => [sampleComplaint];
  (prisma.complaint as any).findFirst = async () => sampleComplaint;
  (prisma.complaint as any).findUnique = async ({ where }: any) =>
    where.id === 'comp-1' || where.id === 'comp-2' ? sampleComplaint : null;
  let submittedComplaintData: any;
  (prisma.complaint as any).create = async ({ data }: any) => {
    submittedComplaintData = data;
    return { ...sampleComplaint, ...data, id: 'comp-2' };
  };
  (prisma.complaint as any).delete = async () => sampleComplaint;
  (prisma.department as any).findUnique = async () => ({
    id: 'dept-elec',
    name: 'Electricity Department',
  });
  (prisma.notification as any).findMany = async () => [
    {
      id: 'notif-1',
      userId: citizenUser.id,
      title: 'Status Update',
      message: 'In progress',
      read: false,
      createdAt: new Date(),
    },
  ];
  (prisma.notification as any).count = async ({ where }: any) => where.read === false ? 1 : 3;
  (prisma.notification as any).findUnique = async () => ({
    id: 'notif-1',
    userId: citizenUser.id,
    read: false,
  });
  (prisma.notification as any).create = async ({ data }: any) => ({
    id: 'notif-2',
    ...data,
    read: false,
    createdAt: new Date(),
  });
  (prisma.notification as any).createMany = async () => ({ count: 1 });
  (prisma.notification as any).updateMany = async () => ({ count: 1 });
  (prisma.notification as any).update = async () => ({ id: 'notif-1', read: true });
  (prisma.chatHistory as any).create = async ({ data }: any) => ({ id: 'chat-1', ...data });

  const authHeaders = {
    Authorization: `Bearer ${accessToken}`,
  };

  // GET /api/complaints & GET /api/complaints/:id
  const listRes = await requestApp({ path: '/api/complaints', headers: authHeaders });
  assert.equal(listRes.status, 200);
  assert.equal(listRes.json().complaints.length, 1);

  const detailRes = await requestApp({ path: '/api/complaints/comp-1', headers: authHeaders });
  assert.equal(detailRes.status, 200);

  // POST /api/complaints
  const createRes = await requestApp({
    method: 'POST',
    path: '/api/complaints',
    headers: authHeaders,
    body: {
      title: 'Pothole near 5th Ave',
      description: 'Deep pothole damaging tires near 5th Avenue crossing.',
      category: 'Roads and Infrastructure',
      location: '5th Avenue',
    },
  });
  assert.equal(createRes.status, 201);
  assert.match(submittedComplaintData.complaintNumber, /^CC-\d{4}-[A-F0-9]{16}$/);
  assert.equal(submittedComplaintData.statusUpdates.create.newStatus, 'Submitted');

  // Citizen cannot close a Submitted complaint (must be Resolved first)
  const prematureClose = await requestApp({
    method: 'PUT',
    path: '/api/complaints/comp-1',
    headers: authHeaders,
    body: { status: 'Closed' },
  });
  assert.equal(prematureClose.status, 403);

  // PATCH remains supported for complaint updates
  const patchRes = await requestApp({
    method: 'PATCH',
    path: '/api/complaints/comp-1',
    headers: authHeaders,
    body: { status: 'Closed' },
  });
  assert.equal(patchRes.status, 403);

  // Citizen cannot delete complaints
  const delForbidden = await requestApp({
    method: 'DELETE',
    path: '/api/complaints/comp-1',
    headers: authHeaders,
  });
  assert.equal(delForbidden.status, 403);

  // POST /api/ai/summarize, /api/ai/analyze, /api/ai/image-analyze
  const aiSumRes = await requestApp({
    method: 'POST',
    path: '/api/ai/summarize',
    headers: authHeaders,
    body: {
      description: 'Large pothole on Maple street causing traffic delays.',
    },
  });
  assert.equal(aiSumRes.status, 200);
  const aiSumBody = aiSumRes.json();
  assert.equal(aiSumBody.aiSummary.recommendedDepartment, 'Roads Department');
  assert.equal(aiSumBody.aiSummary.category, 'Roads and Infrastructure');

  const aiAnalyzeRes = await requestApp({
    method: 'POST',
    path: '/api/ai/analyze',
    headers: authHeaders,
    body: {
      description: 'Water pipe burst flooding Pine street sidewalk.',
    },
  });
  assert.equal(aiAnalyzeRes.status, 200);

  const aiImgRes = await requestApp({
    method: 'POST',
    path: '/api/ai/image-analyze',
    headers: authHeaders,
    body: { image: 'data:image/jpeg;base64,ZmFrZQ==' },
  });
  assert.equal(aiImgRes.status, 200);

  // POST /api/ai/chat
  const chatRes = await requestApp({
    method: 'POST',
    path: '/api/ai/chat',
    headers: authHeaders,
    body: { message: 'How do I track a complaint?' },
  });
  assert.equal(chatRes.status, 200);
  assert.ok(chatRes.json().reply);

  // GET /api/notifications & PUT /api/notifications
  const notifListRes = await requestApp({ path: '/api/notifications', headers: authHeaders });
  assert.equal(notifListRes.status, 200);
  assert.equal(notifListRes.json().unreadCount, 1);
  assert.equal(notifListRes.json().pagination.pageSize, 30);
  const unreadCountRes = await requestApp({ path: '/api/notifications/unread-count', headers: authHeaders });
  assert.equal(unreadCountRes.status, 200);
  assert.equal(unreadCountRes.json().unreadCount, 1);
  const notifMarkRes = await requestApp({
    method: 'PUT',
    path: '/api/notifications',
    headers: authHeaders,
    body: { all: true },
  });
  assert.equal(notifMarkRes.status, 200);

  const notifPatchRes = await requestApp({
    method: 'PATCH',
    path: '/api/notifications/notif-1',
    headers: authHeaders,
  });
  assert.equal(notifPatchRes.status, 200);

  // GET /api/users/profile & PUT /api/users/profile
  const profRes = await requestApp({ path: '/api/users/profile', headers: authHeaders });
  assert.equal(profRes.status, 200);
  const updProfRes = await requestApp({
    method: 'PUT',
    path: '/api/users/profile',
    headers: authHeaders,
    body: { fullName: 'Aria Updated' },
  });
  assert.equal(updProfRes.status, 200);

  // Admin routes retain their existing authorization and handler contracts
  const { accessToken: adminToken } = generateTokens('user-admin', 'admin');
  const adminHeaders = { Authorization: `Bearer ${adminToken}` };
  (prisma.user as any).findMany = async () => [
    { ...citizenUser, department: null },
  ];

  const usersRes = await requestApp({ path: '/api/users', headers: adminHeaders });
  assert.equal(usersRes.status, 200);

  const roleRes = await requestApp({
    method: 'PATCH',
    path: '/api/users/user-citizen/role',
    headers: adminHeaders,
    body: { role: 'officer', departmentId: 'dept-elec' },
  });
  assert.equal(roleRes.status, 200);

  const adminDeleteRes = await requestApp({
    method: 'DELETE',
    path: '/api/complaints/comp-1',
    headers: adminHeaders,
  });
  assert.equal(adminDeleteRes.status, 409);
});

test('Citizen, officer, and admin authorization is enforced separately', async () => {
  const citizen = {
    id: 'role-citizen', email: 'citizen@example.com', fullName: 'Citizen', role: 'citizen',
    phone: '+15550001', departmentId: null,
  };
  const officer = {
    id: 'role-officer', email: 'officer@example.com', fullName: 'Officer', role: 'officer',
    phone: '+15550002', departmentId: 'dept-roads',
  };
  const admin = {
    id: 'role-admin', email: 'admin@example.com', fullName: 'Admin', role: 'admin',
    phone: '+15550003', departmentId: null,
  };
  const users = [citizen, officer, admin];
  (prisma.user as any).findUnique = async ({ where }: any) => users.find((u) => u.id === where.id) ?? null;
  (prisma.user as any).findMany = async () => users;
  const complaintScopes: any[] = [];
  (prisma.complaint as any).findMany = async ({ where }: any) => {
    complaintScopes.push(where);
    return [];
  };

  const citizenToken = generateTokens(citizen.id, citizen.role).accessToken;
  const officerToken = generateTokens(officer.id, officer.role).accessToken;
  const adminToken = generateTokens(admin.id, admin.role).accessToken;

  for (const token of [citizenToken, officerToken, adminToken]) {
    const res = await requestApp({
      path: '/api/complaints',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 200);
  }
  assert.equal(complaintScopes[0].citizenId, citizen.id);
  assert.equal(complaintScopes[1].departmentId, officer.departmentId);
  assert.deepEqual(complaintScopes[2], {});

  assert.equal((await requestApp({ path: '/api/users', headers: { Authorization: `Bearer ${citizenToken}` } })).status, 403);
  assert.equal((await requestApp({ path: '/api/users', headers: { Authorization: `Bearer ${officerToken}` } })).status, 403);
  assert.equal((await requestApp({ path: '/api/users', headers: { Authorization: `Bearer ${adminToken}` } })).status, 200);

  for (const token of [officerToken, adminToken]) {
    const createRes = await requestApp({
      method: 'POST',
      path: '/api/complaints',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(createRes.status, 403);
  }
});

test('Complaint lifecycle blocks citizen status changes and audits officer updates', async () => {
  const citizen = { id: 'phase3-citizen', email: 'citizen@example.com', fullName: 'Citizen', role: 'citizen', phone: '555-0101', departmentId: null };
  const officer = { id: 'phase3-officer', email: 'officer@example.com', fullName: 'Officer', role: 'officer', phone: '555-0102', departmentId: 'dept-roads' };
  const officer2 = { id: 'phase3-officer-2', email: 'officer2@example.com', fullName: 'Water Officer', role: 'officer', phone: '555-0104', departmentId: 'dept-water' };
  const admin = { id: 'phase3-admin', email: 'admin@example.com', fullName: 'Admin', role: 'admin', phone: '555-0103', departmentId: null };
  const users = [citizen, officer, officer2, admin];
  (prisma.user as any).findUnique = async ({ where }: any) => users.find((user) => user.id === where.id) ?? null;

  const complaint: any = {
    id: 'phase3-comp', complaintNumber: 'CC-2026-A1B2C3D4', title: 'Damaged road surface',
    description: 'Deep pothole causing danger to vehicles.', category: 'Roads and Infrastructure',
    priority: 'High', status: 'In Progress', address: 'Oak Street', latitude: 0, longitude: 0,
    citizenId: citizen.id, departmentId: 'dept-roads', assignedOfficerId: officer.id,
    contactPhone: citizen.phone, contactName: citizen.fullName, contactEmail: citizen.email,
    internalNotes: null, estimatedResolutionTime: null, aiSummary: null, createdAt: new Date(), updatedAt: new Date(),
    citizen, department: { id: 'dept-roads', name: 'Roads Department' },
    assignedOfficer: { id: officer.id, fullName: officer.fullName, email: officer.email },
    images: [], statusUpdates: [],
  };
  const audit: any[] = [];
  const resolutionImages: any[] = [];
  (prisma.complaint as any).findUnique = async () => complaint;
  (prisma.department as any).findUnique = async ({ where }: any) => where.name === 'Water Department' ? { id: 'dept-water', name: 'Water Department' } : null;
  (prisma.complaint as any).update = async ({ data }: any) => Object.assign(complaint, data);
  (prisma.statusUpdate as any).create = async ({ data }: any) => {
    const record = { id: `audit-${audit.length + 1}`, timestamp: new Date(), ...data };
    audit.push(record);
    complaint.statusUpdates.push(record);
    return record;
  };
  (prisma.complaintImage as any).create = async ({ data }: any) => { resolutionImages.push(data); return { id: 'evidence-1', ...data }; };
  (prisma.notification as any).create = async ({ data }: any) => ({ id: 'phase3-notification', createdAt: new Date(), ...data });
  (prisma as any).$transaction = async (callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma);

  const citizenToken = generateTokens(citizen.id, citizen.role).accessToken;
  const officerToken = generateTokens(officer.id, officer.role).accessToken;
  const citizenHeaders = { Authorization: `Bearer ${citizenToken}` };
  const officerHeaders = { Authorization: `Bearer ${officerToken}` };

  for (const status of ['Resolved', 'Closed']) {
    const denied = await requestApp({ method: 'PATCH', path: '/api/complaints/phase3-comp', headers: citizenHeaders, body: { status } });
    assert.equal(denied.status, 403, `citizen must not set ${status}`);
  }

  const invalidTransition = await requestApp({ method: 'PATCH', path: '/api/complaints/phase3-comp', headers: officerHeaders, body: { status: 'Closed' } });
  assert.equal(invalidTransition.status, 409);

  const updated = await requestApp({
    method: 'PATCH', path: '/api/complaints/phase3-comp', headers: officerHeaders,
    body: {
      status: 'Resolved', remarks: 'Repairs are complete.', investigationNote: 'Crew replaced the damaged asphalt.',
      resolutionEvidence: ['data:image/png;base64,aGVsbG8='],
    },
  });
  assert.equal(updated.status, 200);
  assert.equal(audit.length, 3);
  assert.deepEqual(
    audit.map(({ previousStatus, newStatus, updatedById, eventType, visibility }: any) => ({ previousStatus, newStatus, updatedById, eventType, visibility })),
    [
      { previousStatus: 'In Progress', newStatus: 'Resolved', updatedById: officer.id, eventType: 'STATUS_CHANGE', visibility: 'PUBLIC' },
      { previousStatus: 'In Progress', newStatus: 'Resolved', updatedById: officer.id, eventType: 'INVESTIGATION_NOTE', visibility: 'INTERNAL' },
      { previousStatus: 'In Progress', newStatus: 'Resolved', updatedById: officer.id, eventType: 'RESOLUTION_EVIDENCE', visibility: 'PUBLIC' },
    ]
  );
  assert.equal(resolutionImages[0].kind, 'RESOLUTION');

  const citizenDetail = await requestApp({ path: '/api/complaints/phase3-comp', headers: citizenHeaders });
  assert.equal(citizenDetail.status, 200);
  assert.equal(citizenDetail.json().complaint.statusUpdates.length, 2, 'internal notes must be hidden from citizens');
  assert.equal(citizenDetail.json().complaint.internalNotes, '');

  const adminToken = generateTokens(admin.id, admin.role).accessToken;
  const assigned = await requestApp({
    method: 'PUT', path: '/api/complaints/phase3-comp', headers: { Authorization: `Bearer ${adminToken}` },
    body: { department: 'Water Department', officerId: officer2.id },
  });
  assert.equal(assigned.status, 200);
  assert.equal(complaint.departmentId, officer2.departmentId);
  assert.equal(complaint.assignedOfficerId, officer2.id);
  assert.equal(audit.at(-1).eventType, 'ASSIGNMENT');
});

test('Complaint validation rejects categories outside the supported category list', async () => {
  const citizen = { id: 'phase3-citizen', email: 'citizen@example.com', fullName: 'Citizen', role: 'citizen', phone: '555-0101', departmentId: null };
  (prisma.user as any).findUnique = async ({ where }: any) => where.id === citizen.id ? citizen : null;
  const token = generateTokens(citizen.id, citizen.role).accessToken;
  const res = await requestApp({
    method: 'POST', path: '/api/complaints', headers: { Authorization: `Bearer ${token}` },
    body: { title: 'Broken Road', description: 'The road has a deep pothole.', category: 'Transit', location: 'Main Street' },
  });
  assert.equal(res.status, 400);
});

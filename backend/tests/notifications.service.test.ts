process.env.NODE_ENV = 'test';
process.env.PORT = '5000';
process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/testdb';
process.env.DIRECT_URL = 'postgresql://postgres:postgres@localhost:5432/testdb';
process.env.JWT_SECRET = 'test-access-secret-minimum-32-characters-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters-long';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.GEMINI_API_KEY = '';
process.env.RESEND_API_KEY = 'resend_test_key';
process.env.EMAIL_FROM = 'notifications@example.test';

import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/config/database';
import { NotificationWorker, NotificationsService } from '../src/services/notifications.service';
import { EmailService } from '../src/services/email.service';

const originals = {
  notificationCreateMany: prisma.notification.createMany,
  notificationFindUnique: prisma.notification.findUnique,
  notificationFindMany: prisma.notification.findMany,
  notificationUpdateMany: prisma.notification.updateMany,
  notificationUpdate: prisma.notification.update,
  userFindMany: prisma.user.findMany,
  complaintFindMany: prisma.complaint.findMany,
};
const rows = new Map<string, any>();
let pendingEmailQueries = 0;
let deliveryBatch: any[] = [];
let sentEmailHeaders: Headers | null = null;
const originalFetch = globalThis.fetch;

beforeEach(() => {
  rows.clear(); pendingEmailQueries = 0; deliveryBatch = []; sentEmailHeaders = null;
  (prisma.notification as any).createMany = async ({ data }: any) => {
    let count = 0;
    for (const item of data) {
      if (!rows.has(item.eventKey)) {
        const record = { id: `notification-${rows.size + 1}`, read: false, createdAt: new Date(), emailAttempts: 0, lastEmailAttemptAt: null, ...item };
        rows.set(item.eventKey, record); count += 1;
      }
    }
    return { count };
  };
  (prisma.notification as any).findUnique = async ({ where }: any) => rows.get(where.eventKey) || null;
  (prisma.notification as any).findMany = async () => { pendingEmailQueries += 1; return deliveryBatch; };
  (prisma.notification as any).updateMany = async () => ({ count: 1 });
  (prisma.notification as any).update = async () => ({ id: 'notification' });
  (prisma.user as any).findMany = async () => [{ id: 'admin-1' }];
  const complaint = {
    id: 'complaint-sla-1', complaintNumber: 'CC-2026-ABCD1234', title: 'Water pipe burst', status: 'In Progress',
    priority: 'Critical', createdAt: new Date('2026-12-01T00:00:00Z'), citizenId: 'citizen-1',
    assignedOfficer: { id: 'officer-1' }, department: { officers: [{ id: 'officer-1' }] },
  };
  (prisma.complaint as any).findMany = async (args: any) => args.cursor ? [] : [complaint];
});

after(() => {
  (prisma.notification as any).createMany = originals.notificationCreateMany;
  (prisma.notification as any).findUnique = originals.notificationFindUnique;
  (prisma.notification as any).findMany = originals.notificationFindMany;
  (prisma.notification as any).updateMany = originals.notificationUpdateMany;
  (prisma.notification as any).update = originals.notificationUpdate;
  (prisma.user as any).findMany = originals.userFindMany;
  (prisma.complaint as any).findMany = originals.complaintFindMany;
  globalThis.fetch = originalFetch;
});

test('notification creation is persistent, recipient-scoped, and deduplicated by event key', async () => {
  const input = { userId: 'citizen-1', title: 'Complaint acknowledged', message: 'Ticket acknowledged.', type: 'COMPLAINT_ACKNOWLEDGED', eventKey: 'ack:complaint-1' };
  await NotificationsService.notify(input);
  await NotificationsService.notify(input);
  assert.equal(rows.size, 1);
  assert.ok(rows.has('ack:complaint-1:citizen-1'));
});

test('SLA worker creates approaching and staged overdue notifications once across repeated cycles', async () => {
  const now = new Date('2026-12-02T00:00:00Z');
  await NotificationWorker.runOnce(now);
  const afterFirstCycle = new Set(rows.keys());
  assert.ok([...afterFirstCycle].some((key) => key.startsWith('SLA_OVERDUE:complaint-sla-1:Critical:')));
  assert.ok([...afterFirstCycle].some((key) => key.startsWith('SLA_CITIZEN_DELAY:complaint-sla-1:Critical:')));
  await NotificationWorker.runOnce(now);
  assert.equal(rows.size, afterFirstCycle.size);
  await NotificationWorker.runOnce(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  assert.ok([...rows.keys()].some((key) => key.startsWith('SLA_OVERDUE:complaint-sla-1:Critical:') && key.endsWith(':2:admin-1')));
  assert.ok(pendingEmailQueries >= 3);
});

test('SLA worker alerts assigned officers before the configured deadline', async () => {
  const createdAt = new Date('2026-12-01T00:00:00Z');
  (prisma.complaint as any).findMany = async (args: any) => args.cursor ? [] : [{
    id: 'complaint-approaching', complaintNumber: 'CC-2026-WARN1234', title: 'Live cable hazard', status: 'In Progress',
    priority: 'Critical', createdAt, citizenId: 'citizen-1', assignedOfficer: { id: 'officer-1' }, department: null,
  }];
  await NotificationWorker.runOnce(new Date(createdAt.getTime() + 18 * 3600000));
  assert.ok([...rows.keys()].some((key) => key.startsWith('SLA_APPROACHING:complaint-approaching:Critical:') && key.endsWith(':officer-1')));
  assert.equal([...rows.values()].some((item) => item.type === 'SLA_ESCALATION'), false);
});

test('email delivery uses a stable idempotency key and marks the queued notification sent', async () => {
  (prisma.complaint as any).findMany = async () => [];
  const notification = await NotificationsService.notify({
    userId: 'citizen-2', title: 'Complaint update', message: 'Your complaint was acknowledged.', type: 'COMPLAINT_ACKNOWLEDGED', eventKey: 'ack:complaint-2', email: true,
  });
  assert.ok(notification);
  deliveryBatch = [{ ...notification, emailStatus: 'PENDING', emailAttempts: 0, lastEmailAttemptAt: null, user: { email: 'citizen@example.test' } }];
  globalThis.fetch = async (_input, init) => {
    sentEmailHeaders = new Headers(init?.headers);
    return new Response('{}', { status: 200 });
  };
  let saved: any;
  (prisma.notification as any).update = async ({ data }: any) => { saved = data; return { id: notification.id }; };
  await NotificationWorker.runOnce(new Date());
  assert.equal(sentEmailHeaders?.get('Idempotency-Key'), `citizen-connect-notification-${notification.eventKey}`);
  assert.equal(saved.emailStatus, 'SENT');
});

test('notification persistence failures are contained after complaint work commits', async () => {
  (prisma.notification as any).createMany = async () => { throw new Error('temporary storage failure'); };
  await assert.doesNotReject(() => NotificationsService.notifySafely({
    userId: 'citizen-3', title: 'Saved', message: 'Complaint remains saved.', type: 'COMPLAINT_SUBMITTED', eventKey: 'submit:complaint-3',
  }));
});

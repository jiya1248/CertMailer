process.env.NODE_ENV = 'test';

import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/index';
import { initDb, runMigrations } from '../../server/db/connection';

describe('Multi-User SaaS Auth & Tenant Isolation', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    await initDb();
    await runMigrations();
  });

  it('isolates dashboards, batches, and mailer campaigns across independent users', async () => {
    const suffix = Date.now();
    const userAEmail = `usera_${suffix}@example.com`;
    const userBEmail = `userb_${suffix}@example.com`;
    const password = 'SecurePassword123!';

    // 1. Register User A
    const agentA = request.agent(app);
    const regA = await agentA.post('/api/auth/register').send({
      name: 'Alice Tester',
      email: userAEmail,
      password,
      confirmPassword: password,
    });
    expect(regA.status).toBe(201);
    expect(regA.body.user.email).toBe(userAEmail);

    // 2. Duplicate registration rejected
    const dupA = await request(app).post('/api/auth/register').send({
      name: 'Alice Duplicate',
      email: userAEmail,
      password,
      confirmPassword: password,
    });
    expect(dupA.status).toBe(409);

    // 3. Password mismatch rejected
    const mismatch = await request(app).post('/api/auth/register').send({
      name: 'Bob Mismatch',
      email: `mismatch_${suffix}@example.com`,
      password,
      confirmPassword: 'DifferentPassword123!',
    });
    expect(mismatch.status).toBe(400);

    // 4. User A starts with an empty dashboard
    const dashAInitial = await agentA.get('/api/dashboard');
    expect(dashAInitial.status).toBe(200);
    expect(dashAInitial.body.metrics.totalRecipients).toBe(0);
    expect(dashAInitial.body.recentBatches).toHaveLength(0);
    expect(dashAInitial.body.emailAccount).toBeUndefined();

    // 5. User A creates a batch and a MailerAutomation campaign
    const batchRes = await agentA.post('/api/batches').send({
      name: 'User A Workshop',
      eventName: 'Tech Day',
    });
    expect(batchRes.status).toBe(201);
    const batchAId = batchRes.body.id;

    const campRes = await agentA.post('/api/mailer/campaigns').send({
      campaign: {
        id: `camp_a_${suffix}`,
        name: 'User A Campaign',
        status: 'DRAFT',
        totalRecipients: 0,
        sentCount: 0,
        failedCount: 0,
        attachmentsCount: 0,
        createdAt: new Date().toISOString(),
      },
    });
    expect(campRes.status).toBe(200);
    expect(campRes.body.campaigns.some((c: any) => c.id === `camp_a_${suffix}`)).toBe(true);

    // 6. Register User B and verify complete isolation
    const agentB = request.agent(app);
    const regB = await agentB.post('/api/auth/register').send({
      name: 'Bob Tester',
      email: userBEmail,
      password,
      confirmPassword: password,
    });
    expect(regB.status).toBe(201);

    const dashB = await agentB.get('/api/dashboard');
    expect(dashB.status).toBe(200);
    expect(dashB.body.metrics.totalRecipients).toBe(0);
    expect(dashB.body.recentBatches).toHaveLength(0);

    const combinedB = await agentB.get('/api/dashboard/combined');
    expect(combinedB.status).toBe(200);
    expect(combinedB.body.metrics.totalPipelines).toBe(0);
    expect(combinedB.body.allDispatches).toHaveLength(0);

    const mailerB = await agentB.get('/api/mailer/campaigns');
    expect(mailerB.status).toBe(200);
    expect(mailerB.body.campaigns).toHaveLength(0);

    // 7. User B cannot access or delete User A's batch
    const forbiddenGet = await agentB.get(`/api/batches/${batchAId}`);
    expect(forbiddenGet.status).toBe(404);
    const forbiddenDel = await agentB.delete(`/api/batches/${batchAId}`);
    expect(forbiddenDel.status).toBe(404);

    // 8. Logout & Login with User B credentials
    await agentB.post('/api/auth/logout');
    const unauthDash = await agentB.get('/api/dashboard');
    expect(unauthDash.status).toBe(401);

    const loginB = await agentB.post('/api/auth/login').send({
      email: userBEmail,
      password,
    });
    expect(loginB.status).toBe(200);
    expect(loginB.body.user.email).toBe(userBEmail);

    // 9. Password change works
    const newPassword = 'UpdatedPassword456!';
    const changeRes = await agentB.post('/api/auth/change-password').send({
      currentPassword: password,
      newPassword,
      confirmPassword: newPassword,
    });
    expect(changeRes.status).toBe(200);

    await agentB.post('/api/auth/logout');
    const loginNew = await agentB.post('/api/auth/login').send({
      email: userBEmail,
      password: newPassword,
    });
    expect(loginNew.status).toBe(200);

    // 10. Public auth config exposes demo credentials and honors ALLOW_SIGNUP=false
    const cfgOpen = await request(app).get('/api/auth/config');
    expect(cfgOpen.status).toBe(200);
    expect(cfgOpen.body.allowSignup).toBe(true);
    expect(cfgOpen.body.demoAccount.enabled).toBe(true);

    const prevAllowSignup = process.env.ALLOW_SIGNUP;
    process.env.ALLOW_SIGNUP = 'false';
    try {
      const cfgLocked = await request(app).get('/api/auth/config');
      expect(cfgLocked.status).toBe(200);
      expect(cfgLocked.body.allowSignup).toBe(false);

      const blockedReg = await request(app).post('/api/auth/register').send({
        name: 'Blocked User',
        email: `blocked_${suffix}@example.com`,
        password,
        confirmPassword: password,
      });
      expect(blockedReg.status).toBe(403);

      // Existing user can still sign in when registration is disabled
      const agentVerify = request.agent(app);
      const loginExisting = await agentVerify.post('/api/auth/login').send({
        email: userBEmail,
        password: newPassword,
      });
      expect(loginExisting.status).toBe(200);
    } finally {
      if (prevAllowSignup === undefined) {
        delete process.env.ALLOW_SIGNUP;
      } else {
        process.env.ALLOW_SIGNUP = prevAllowSignup;
      }
    }
  });
});

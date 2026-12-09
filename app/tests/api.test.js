const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const bcrypt = require('bcrypt');

const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const { UPLOADS_DIR, ROLES } = require('../config/constants');
const User = require('../models/User');
const Task = require('../models/Task');
const Activity = require('../models/Activity');
const RevokedToken = require('../models/RevokedToken');

const TEST_DB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/pulseworks_ai_test';

let memberToken = '';
let adminToken = '';
let createdTaskId = '';
let createdAttachmentId = '';
let storedFilename = '';

test.before(async () => {
  await connectDB(TEST_DB_URI);
  await Promise.all([
    User.deleteMany({}),
    Task.deleteMany({}),
    Activity.deleteMany({}),
    RevokedToken.deleteMany({}),
  ]);

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash('Admin@123', salt);
  await User.create({
    name: 'Test Admin',
    email: 'admin@test.edu',
    passwordHash,
    role: ROLES.ADMIN,
    workspaceName: 'Test Workspace',
  });
});

test.after(async () => {
  await Promise.all([
    User.deleteMany({}),
    Task.deleteMany({}),
    Activity.deleteMany({}),
    RevokedToken.deleteMany({}),
  ]);
  await disconnectDB();
});

test('1. Public signup hashes password, assigns member role, and omits passwordHash', async () => {
  const res = await request(app)
    .post('/api/v1/auth/signup')
    .send({
      name: 'Priya Member',
      email: 'priya@test.edu',
      password: 'Password123',
      role: 'admin', // should be ignored by public signup!
    });

  assert.equal(res.status, 201);
  assert.ok(res.body.token);
  assert.equal(res.body.user.email, 'priya@test.edu');
  assert.equal(res.body.user.role, 'member');
  assert.equal(res.body.user.passwordHash, undefined);
  memberToken = res.body.token;

  const dbUser = await User.findOne({ email: 'priya@test.edu' }).select('+passwordHash');
  assert.ok(dbUser.passwordHash.startsWith('$2'));
  assert.notEqual(dbUser.passwordHash, 'Password123');
});

test('2. Login rejects invalid password with exact message and authenticates valid admin', async () => {
  const badRes = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'admin@test.edu', password: 'WrongPassword' });

  assert.equal(badRes.status, 401);
  assert.equal(badRes.body.error, 'Invalid email or password');

  const okRes = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'admin@test.edu', password: 'Admin@123' });

  assert.equal(okRes.status, 200);
  assert.ok(okRes.body.token);
  assert.equal(okRes.body.user.role, 'admin');
  assert.equal(okRes.body.user.passwordHash, undefined);
  adminToken = okRes.body.token;
});

test('3. GET /api/v1/auth/me requires auth and returns active user profile', async () => {
  const unauth = await request(app).get('/api/v1/auth/me');
  assert.equal(unauth.status, 401);

  const meRes = await request(app)
    .get('/api/v1/auth/me')
    .set('Authorization', `Bearer ${memberToken}`);

  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.user.email, 'priya@test.edu');
  assert.equal(meRes.body.user.passwordHash, undefined);
});

test('4. RBAC enforces 403 for member on /api/v1/admin/users and 200 paginated list for admin', async () => {
  const memberRes = await request(app)
    .get('/api/v1/admin/users')
    .set('Authorization', `Bearer ${memberToken}`);
  assert.equal(memberRes.status, 403);

  const adminRes = await request(app)
    .get('/api/v1/admin/users?page=1&limit=5')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminRes.status, 200);
  assert.ok(Array.isArray(adminRes.body.users));
  assert.equal(adminRes.body.pagination.total, 2);
  adminRes.body.users.forEach((u) => {
    assert.equal(u.passwordHash, undefined);
  });
});

test('5. Task CRUD enforces 3-120 char title validation, filters, and updates', async () => {
  const shortTitle = await request(app)
    .post('/api/v1/tasks')
    .set('Authorization', `Bearer ${memberToken}`)
    .send({ title: 'ab' });
  assert.equal(shortTitle.status, 400);
  assert.equal(shortTitle.body.error, 'Title must be 3-120 characters');

  const longTitle = await request(app)
    .post('/api/v1/tasks')
    .set('Authorization', `Bearer ${memberToken}`)
    .send({ title: 'x'.repeat(121) });
  assert.equal(longTitle.status, 400);
  assert.equal(longTitle.body.error, 'Title must be 3-120 characters');

  const createRes = await request(app)
    .post('/api/v1/tasks')
    .set('Authorization', `Bearer ${memberToken}`)
    .send({
      title: 'Prepare Q4 report',
      description: 'Compile Q4 metrics and upload visual charts.',
      status: 'Doing',
      priority: 'High',
      dueDate: '05-12-2026',
    });
  assert.equal(createRes.status, 201);
  assert.equal(createRes.body.task.title, 'Prepare Q4 report');
  createdTaskId = createRes.body.task._id;

  const listFiltered = await request(app)
    .get('/api/v1/tasks?status=Doing&priority=High')
    .set('Authorization', `Bearer ${memberToken}`);
  assert.equal(listFiltered.status, 200);
  assert.equal(listFiltered.body.tasks.length, 1);

  const patchRes = await request(app)
    .patch(`/api/v1/tasks/${createdTaskId}`)
    .set('Authorization', `Bearer ${memberToken}`)
    .send({ status: 'Done' });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.body.task.status, 'Done');
});

test('6. Attachments validate MIME type, 5 MB size cap, persist to disk, and clean up on removal', async () => {
  // Reject invalid MIME (.txt)
  const badMime = await request(app)
    .post(`/api/v1/tasks/${createdTaskId}/attachments`)
    .set('Authorization', `Bearer ${memberToken}`)
    .attach('file', Buffer.from('not an image'), { filename: 'notes.txt', contentType: 'text/plain' });
  assert.equal(badMime.status, 400);

  // Reject oversized (> 5 MB)
  const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 100, 0x89);
  const bigRes = await request(app)
    .post(`/api/v1/tasks/${createdTaskId}/attachments`)
    .set('Authorization', `Bearer ${memberToken}`)
    .attach('file', oversizedBuffer, { filename: 'huge.png', contentType: 'image/png' });
  assert.equal(bigRes.status, 400);

  // Accept valid PNG
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  const okUpload = await request(app)
    .post(`/api/v1/tasks/${createdTaskId}/attachments`)
    .set('Authorization', `Bearer ${memberToken}`)
    .attach('file', pngHeader, { filename: 'report.png', contentType: 'image/png' });
  assert.equal(okUpload.status, 201);
  assert.equal(okUpload.body.attachment.originalName, 'report.png');
  createdAttachmentId = okUpload.body.attachment._id;
  storedFilename = okUpload.body.attachment.filename;
  assert.ok(fs.existsSync(path.join(UPLOADS_DIR, storedFilename)));

  // AI Summarise & Ask endpoints
  const sumRes = await request(app)
    .post(`/api/v1/tasks/${createdTaskId}/summarise`)
    .set('Authorization', `Bearer ${memberToken}`);
  assert.equal(sumRes.status, 200);
  assert.ok(sumRes.body.summary.includes('Prepare Q4 report'));

  const askRes = await request(app)
    .post(`/api/v1/tasks/${createdTaskId}/ask`)
    .set('Authorization', `Bearer ${memberToken}`)
    .send({ question: 'What attachments are present?' });
  assert.equal(askRes.status, 200);
  assert.ok(askRes.body.sources.includes('report.png'));

  // Remove attachment cleans up file on disk
  const delAtt = await request(app)
    .delete(`/api/v1/tasks/${createdTaskId}/attachments/${createdAttachmentId}`)
    .set('Authorization', `Bearer ${memberToken}`);
  assert.equal(delAtt.status, 200);
  assert.equal(delAtt.body.task.attachments.length, 0);
  assert.equal(fs.existsSync(path.join(UPLOADS_DIR, storedFilename)), false);
});

test('7. Delete task cleans up remaining attachment files and logout invalidates token', async () => {
  const jpgBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const upRes = await request(app)
    .post(`/api/v1/tasks/${createdTaskId}/attachments`)
    .set('Authorization', `Bearer ${memberToken}`)
    .attach('file', jpgBytes, { filename: 'chart.jpg', contentType: 'image/jpeg' });
  assert.equal(upRes.status, 201);
  const fileOnDisk = path.join(UPLOADS_DIR, upRes.body.attachment.filename);
  assert.ok(fs.existsSync(fileOnDisk));

  const delTask = await request(app)
    .delete(`/api/v1/tasks/${createdTaskId}`)
    .set('Authorization', `Bearer ${memberToken}`);
  assert.equal(delTask.status, 200);
  assert.equal(fs.existsSync(fileOnDisk), false);

  const logoutRes = await request(app)
    .post('/api/v1/auth/logout')
    .set('Authorization', `Bearer ${memberToken}`);
  assert.equal(logoutRes.status, 200);

  const afterLogoutMe = await request(app)
    .get('/api/v1/auth/me')
    .set('Authorization', `Bearer ${memberToken}`);
  assert.equal(afterLogoutMe.status, 401);
});

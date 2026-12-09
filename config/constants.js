const path = require('path');

const ROLES = {
  MEMBER: 'member',
  ADMIN: 'admin',
};

const TASK_STATUSES = ['To do', 'Doing', 'Done'];
const TASK_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

const MIN_TITLE_LENGTH = 3;
const MAX_TITLE_LENGTH = 120;

const MAX_ATTACHMENT_SIZE = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg'];

const UPLOADS_DIR = path.resolve(__dirname, '..', 'uploads');

module.exports = {
  ROLES,
  TASK_STATUSES,
  TASK_PRIORITIES,
  MIN_TITLE_LENGTH,
  MAX_TITLE_LENGTH,
  MAX_ATTACHMENT_SIZE,
  ALLOWED_MIME_TYPES,
  UPLOADS_DIR,
};

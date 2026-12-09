const express = require('express');
const { authenticate } = require('../middleware/auth');
const { uploadAttachment } = require('../middleware/upload');
const {
  listTasks,
  createTask,
  getTask,
  updateTask,
  deleteTask,
  addAttachment,
  removeAttachment,
  getAttachmentFile,
  summariseTask,
  askTaskDocuments,
} = require('../controllers/taskController');

const router = express.Router();

router.use(authenticate);

router.get('/', listTasks);
router.post('/', createTask);
router.get('/:id', getTask);
router.patch('/:id', updateTask);
router.delete('/:id', deleteTask);

router.post('/:id/attachments', uploadAttachment, addAttachment);
router.delete('/:id/attachments/:attachmentId', removeAttachment);
router.get('/:id/attachments/:attachmentId/file', getAttachmentFile);

router.post('/:id/summarise', summariseTask);
router.post('/:id/ask', askTaskDocuments);

module.exports = router;

const fs = require('fs');
const path = require('path');
const Task = require('../models/Task');
const Activity = require('../models/Activity');
const {
  TASK_STATUSES,
  TASK_PRIORITIES,
  MIN_TITLE_LENGTH,
  MAX_TITLE_LENGTH,
  UPLOADS_DIR,
} = require('../config/constants');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseDueDate(raw) {
  if (raw === undefined || raw === null || raw === '') {
    return null;
  }
  if (typeof raw !== 'string') {
    const err = new Error('Invalid due date format');
    err.statusCode = 400;
    throw err;
  }

  const trimmed = raw.trim();
  const ddmmyyyy = /^(\d{2})-(\d{2})-(\d{4})$/.exec(trimmed);
  if (ddmmyyyy) {
    const day = Number(ddmmyyyy[1]);
    const month = Number(ddmmyyyy[2]);
    const year = Number(ddmmyyyy[3]);
    const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      const err = new Error('Invalid calendar date. Use dd-mm-yyyy.');
      err.statusCode = 400;
      throw err;
    }
    return date;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    const err = new Error('Invalid due date format. Use dd-mm-yyyy.');
    err.statusCode = 400;
    throw err;
  }
  return parsed;
}

async function safeUnlink(filename) {
  if (!filename) return;
  const safeName = path.basename(filename);
  const fullPath = path.join(UPLOADS_DIR, safeName);
  try {
    await fs.promises.unlink(fullPath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('Failed to remove attachment file:', fullPath, err.message);
    }
  }
}

async function logActivity({ action, message, taskId = null, taskTitle = '', user }) {
  await Activity.create({
    action,
    message,
    taskId,
    taskTitle,
    actor: user._id,
    actorName: user.name,
  });
}

function formatSize(bytes) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function listTasks(req, res, next) {
  try {
    const { status, priority, search } = req.query;
    const filter = {};

    if (status && status !== 'All') {
      if (!TASK_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid status filter' });
      }
      filter.status = status;
    }

    if (priority && priority !== 'All') {
      if (!TASK_PRIORITIES.includes(priority)) {
        return res.status(400).json({ error: 'Invalid priority filter' });
      }
      filter.priority = priority;
    }

    if (search && typeof search === 'string' && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ title: rx }, { description: rx }];
    }

    const tasks = await Task.find(filter)
      .populate('createdBy', 'name email role')
      .sort({ createdAt: -1 });

    return res.status(200).json({ tasks });
  } catch (err) {
    return next(err);
  }
}

async function createTask(req, res, next) {
  try {
    const { title, description, status, priority, dueDate } = req.body;
    const trimmedTitle = typeof title === 'string' ? title.trim() : '';

    if (trimmedTitle.length < MIN_TITLE_LENGTH || trimmedTitle.length > MAX_TITLE_LENGTH) {
      return res.status(400).json({ error: 'Title must be 3-120 characters' });
    }

    if (status !== undefined && !TASK_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid status value' });
    }
    if (priority !== undefined && !TASK_PRIORITIES.includes(priority)) {
      return res.status(400).json({ error: 'Invalid priority value' });
    }

    const parsedDueDate = parseDueDate(dueDate);

    const task = await Task.create({
      title: trimmedTitle,
      description: typeof description === 'string' ? description.trim() : '',
      status: status || 'To do',
      priority: priority || 'Medium',
      dueDate: parsedDueDate,
      createdBy: req.user._id,
    });

    await task.populate('createdBy', 'name email role');

    await logActivity({
      action: 'created_task',
      message: `Created task "${task.title}"`,
      taskId: task._id,
      taskTitle: task.title,
      user: req.user,
    });

    return res.status(201).json({ task });
  } catch (err) {
    return next(err);
  }
}

async function getTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id).populate('createdBy', 'name email role');
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }
    return res.status(200).json({ task });
  } catch (err) {
    return next(err);
  }
}

async function updateTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const { title, description, details, status, priority, dueDate } = req.body;
    const previousStatus = task.status;

    if (title !== undefined) {
      const trimmedTitle = typeof title === 'string' ? title.trim() : '';
      if (trimmedTitle.length < MIN_TITLE_LENGTH || trimmedTitle.length > MAX_TITLE_LENGTH) {
        return res.status(400).json({ error: 'Title must be 3-120 characters' });
      }
      task.title = trimmedTitle;
    }

    const nextDesc = description !== undefined ? description : details;
    if (nextDesc !== undefined) {
      task.description = typeof nextDesc === 'string' ? nextDesc.trim() : '';
    }

    if (status !== undefined) {
      if (!TASK_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid status value' });
      }
      task.status = status;
    }

    if (priority !== undefined) {
      if (!TASK_PRIORITIES.includes(priority)) {
        return res.status(400).json({ error: 'Invalid priority value' });
      }
      task.priority = priority;
    }

    if (dueDate !== undefined) {
      task.dueDate = parseDueDate(dueDate);
    }

    await task.save();
    await task.populate('createdBy', 'name email role');

    const activityMsg =
      status !== undefined && status !== previousStatus
        ? `Moved "${task.title}" to ${task.status}`
        : `Updated task "${task.title}"`;

    await logActivity({
      action: status !== undefined && status !== previousStatus ? 'updated_status' : 'updated_task',
      message: activityMsg,
      taskId: task._id,
      taskTitle: task.title,
      user: req.user,
    });

    return res.status(200).json({ task });
  } catch (err) {
    return next(err);
  }
}

async function deleteTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const filenames = task.attachments.map((att) => att.filename);
    const taskTitle = task.title;
    const taskId = task._id;

    await Task.deleteOne({ _id: task._id });
    await Promise.all(filenames.map((name) => safeUnlink(name)));

    await logActivity({
      action: 'deleted_task',
      message: `Deleted task "${taskTitle}"`,
      taskId,
      taskTitle,
      user: req.user,
    });

    return res.status(200).json({ message: 'Task deleted successfully' });
  } catch (err) {
    return next(err);
  }
}

async function addAttachment(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      if (req.file) await safeUnlink(req.file.filename);
      return res.status(404).json({ error: 'Task not found' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Please select a PNG or JPG file (max 5 MB)' });
    }

    const attachment = {
      originalName: req.file.originalname,
      filename: req.file.filename,
      mimeType: req.file.mimetype,
      size: req.file.size,
      uploadedBy: req.user._id,
      uploadedAt: new Date(),
    };

    task.attachments.push(attachment);
    await task.save();
    await task.populate('createdBy', 'name email role');

    const savedAttachment = task.attachments[task.attachments.length - 1];

    await logActivity({
      action: 'uploaded_attachment',
      message: `Uploaded "${req.file.originalname}" to "${task.title}"`,
      taskId: task._id,
      taskTitle: task.title,
      user: req.user,
    });

    return res.status(201).json({
      attachment: savedAttachment,
      task,
    });
  } catch (err) {
    if (req.file) await safeUnlink(req.file.filename);
    return next(err);
  }
}

async function removeAttachment(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const attachment = task.attachments.id(req.params.attachmentId);
    if (!attachment) {
      return res.status(404).json({ error: 'Attachment not found' });
    }

    const filename = attachment.filename;
    const originalName = attachment.originalName;

    attachment.deleteOne();
    await task.save();
    await task.populate('createdBy', 'name email role');

    await safeUnlink(filename);

    await logActivity({
      action: 'removed_attachment',
      message: `Removed "${originalName}" from "${task.title}"`,
      taskId: task._id,
      taskTitle: task.title,
      user: req.user,
    });

    return res.status(200).json({ task });
  } catch (err) {
    return next(err);
  }
}

async function getAttachmentFile(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const attachment = task.attachments.id(req.params.attachmentId);
    if (!attachment) {
      return res.status(404).json({ error: 'Attachment not found' });
    }

    const safeName = path.basename(attachment.filename);
    const fullPath = path.join(UPLOADS_DIR, safeName);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'File asset missing on disk' });
    }

    res.setHeader('Content-Type', attachment.mimeType);
    return res.sendFile(fullPath);
  } catch (err) {
    return next(err);
  }
}

async function summariseTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const dueLabel = task.dueDate
      ? task.dueDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
      : 'No due date set';

    const descSummary = task.description
      ? task.description.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ')
      : 'No detailed description provided yet.';

    const attachmentLine = task.attachments.length > 0
      ? `Includes ${task.attachments.length} visual asset(s): ${task.attachments
          .map((a) => `${a.originalName} (${formatSize(a.size)})`)
          .join(', ')}.`
      : 'No visual attachments uploaded yet.';

    const summary = `Task "${task.title}" is currently ${task.status} with ${task.priority} priority (Target: ${dueLabel}). Scope: ${descSummary} ${attachmentLine}`;

    task.aiSummary = summary;
    await task.save();

    return res.status(200).json({ summary, task });
  } catch (err) {
    return next(err);
  }
}

async function askTaskDocuments(req, res, next) {
  try {
    const { question } = req.body;
    if (!question || typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ error: 'Please enter a question' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const q = question.trim().toLowerCase();
    const sources = ['Task Brief'];
    task.attachments.forEach((a) => sources.push(a.originalName));

    let answer;
    if (q.includes('status') || q.includes('progress') || q.includes('stage')) {
      answer = `"${task.title}" is currently marked as "${task.status}" with "${task.priority}" priority.`;
    } else if (q.includes('due') || q.includes('deadline') || q.includes('when')) {
      const dueStr = task.dueDate
        ? task.dueDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        : 'not currently scheduled';
      answer = `The due date for "${task.title}" is ${dueStr}.`;
    } else if (q.includes('attach') || q.includes('file') || q.includes('image') || q.includes('png') || q.includes('jpg')) {
      answer = task.attachments.length > 0
        ? `There are ${task.attachments.length} attachment(s): ${task.attachments.map((a) => `${a.originalName} (${formatSize(a.size)})`).join(', ')}.`
        : 'No attachments have been uploaded to this task yet.';
    } else {
      const descPart = task.description
        ? task.description
        : 'No extended description has been recorded.';
      const attachPart = task.attachments.length > 0
        ? ` Referenced files: ${task.attachments.map((a) => a.originalName).join(', ')}.`
        : '';
      answer = `Based on "${task.title}" (${task.status}, ${task.priority} priority): ${descPart}${attachPart}`;
    }

    return res.status(200).json({
      answer,
      sources,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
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
};

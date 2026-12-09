const Activity = require('../models/Activity');
const Task = require('../models/Task');
const { TASK_STATUSES, TASK_PRIORITIES } = require('../config/constants');

async function listActivities(req, res, next) {
  try {
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 25));
    const activities = await Activity.find()
      .sort({ createdAt: -1 })
      .limit(limit);

    return res.status(200).json({ activities });
  } catch (err) {
    return next(err);
  }
}

async function getAnalytics(_req, res, next) {
  try {
    const tasks = await Task.find().lean();

    const byStatus = Object.fromEntries(TASK_STATUSES.map((s) => [s, 0]));
    const byPriority = Object.fromEntries(TASK_PRIORITIES.map((p) => [p, 0]));

    let totalAttachments = 0;
    let overdueCount = 0;
    const now = new Date();

    for (const task of tasks) {
      if (byStatus[task.status] !== undefined) byStatus[task.status] += 1;
      if (byPriority[task.priority] !== undefined) byPriority[task.priority] += 1;
      totalAttachments += (task.attachments || []).length;
      if (task.dueDate && task.status !== 'Done' && new Date(task.dueDate) < now) {
        overdueCount += 1;
      }
    }

    const totalTasks = tasks.length;
    const doneTasks = byStatus.Done || 0;
    const completionRate = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

    return res.status(200).json({
      totalTasks,
      completionRate,
      overdueCount,
      totalAttachments,
      byStatus,
      byPriority,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listActivities,
  getAnalytics,
};

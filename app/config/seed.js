const bcrypt = require('bcrypt');
const { connectDB, disconnectDB } = require('./db');
const { MONGODB_URI } = require('./env');
const { ROLES } = require('./constants');
const User = require('../models/User');
const Task = require('../models/Task');
const Activity = require('../models/Activity');

async function seed() {
  await connectDB(MONGODB_URI);

  const adminEmail = 'admin@pulseworks.ai';
  const memberEmail = 'member@pulseworks.ai';

  let admin = await User.findOne({ email: adminEmail });
  if (!admin) {
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash('Admin@123', salt);
    admin = await User.create({
      name: 'Aarav Nair',
      email: adminEmail,
      passwordHash,
      role: ROLES.ADMIN,
      workspaceName: 'PulseWorks Engineering',
    });
  }

  let member = await User.findOne({ email: memberEmail });
  if (!member) {
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash('Member@123', salt);
    member = await User.create({
      name: 'Priya Sharma',
      email: memberEmail,
      passwordHash,
      role: ROLES.MEMBER,
      workspaceName: 'PulseWorks Engineering',
    });
  }

  const existingTasks = await Task.countDocuments();
  if (existingTasks === 0) {
    const sampleTasks = await Task.create([
      {
        title: 'Prepare Q4 report',
        description:
          'Compile Q4 engineering metrics, deployment velocity charts, and sprint burndown summaries for executive review.',
        status: 'Doing',
        priority: 'High',
        dueDate: new Date(Date.UTC(2026, 11, 5, 12, 0, 0)),
        createdBy: admin._id,
      },
      {
        title: 'Audit RBAC middleware policies',
        description:
          'Verify all administrative endpoints enforce JWT role verification and return HTTP 403 for standard members.',
        status: 'To do',
        priority: 'Urgent',
        dueDate: new Date(Date.UTC(2026, 11, 8, 12, 0, 0)),
        createdBy: admin._id,
      },
      {
        title: 'Finalize onboarding wireframe UI',
        description:
          'Ensure login error states, PublicLayout banner alignment, and responsive card grid match SCR-01 and SCR-03.',
        status: 'Done',
        priority: 'Medium',
        dueDate: new Date(Date.UTC(2026, 11, 3, 12, 0, 0)),
        createdBy: member._id,
      },
      {
        title: 'Configure multipart attachment limits',
        description:
          'Enforce PNG and JPG MIME validation and a strict 5 MB payload ceiling across client dropzone and server storage.',
        status: 'Doing',
        priority: 'High',
        dueDate: new Date(Date.UTC(2026, 11, 10, 12, 0, 0)),
        createdBy: member._id,
      },
    ]);

    await Activity.create([
      {
        action: 'created_task',
        message: `Created task "${sampleTasks[0].title}"`,
        taskId: sampleTasks[0]._id,
        taskTitle: sampleTasks[0].title,
        actor: admin._id,
        actorName: admin.name,
      },
      {
        action: 'updated_status',
        message: `Moved "${sampleTasks[2].title}" to Done`,
        taskId: sampleTasks[2]._id,
        taskTitle: sampleTasks[2].title,
        actor: member._id,
        actorName: member.name,
      },
      {
        action: 'created_task',
        message: `Created task "${sampleTasks[3].title}"`,
        taskId: sampleTasks[3]._id,
        taskTitle: sampleTasks[3].title,
        actor: member._id,
        actorName: member.name,
      },
    ]);
  }

  console.log('Seed completed:');
  console.log('  Admin  -> admin@pulseworks.ai / Admin@123');
  console.log('  Member -> member@pulseworks.ai / Member@123');
  await disconnectDB();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});

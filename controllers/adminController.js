const User = require('../models/User');
const { ROLES } = require('../config/constants');

async function listUsers(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const filter = {};
    if (req.query.search && typeof req.query.search === 'string' && req.query.search.trim()) {
      const escaped = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(escaped, 'i');
      filter.$or = [{ name: rx }, { email: rx }, { workspaceName: rx }];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('-passwordHash')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(filter),
    ]);

    return res.status(200).json({
      users: users.map((u) => u.toJSON()),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateUserRole(req, res, next) {
  try {
    const { role } = req.body;
    if (![ROLES.MEMBER, ROLES.ADMIN].includes(role)) {
      return res.status(400).json({ error: 'Invalid role. Allowed roles: member, admin' });
    }

    if (req.params.id === req.user._id.toString() && role !== ROLES.ADMIN) {
      return res.status(400).json({ error: 'Cannot remove your own admin privileges' });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true, runValidators: true }
    );

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.status(200).json({ user: user.toJSON() });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listUsers,
  updateUserRole,
};

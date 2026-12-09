const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const RevokedToken = require('../models/RevokedToken');
const { ROLES } = require('../config/constants');
const { JWT_SECRET, JWT_EXPIRES_IN, NODE_ENV } = require('../config/env');

function signAuthToken(user) {
  return jwt.sign(
    { id: user._id.toString(), role: user.role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

function setTokenCookie(res, token) {
  res.cookie('token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

async function signup(req, res, next) {
  try {
    const { name, email, password, workspaceName } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Name must be at least 2 characters' });
    }
    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ error: 'Please provide a valid email address' });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail }).lean();
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: ROLES.MEMBER,
      workspaceName: workspaceName && typeof workspaceName === 'string' && workspaceName.trim()
        ? workspaceName.trim()
        : 'PulseWorks Workspace',
    });

    const token = signAuthToken(user);
    setTokenCookie(res, token);

    return res.status(201).json({
      token,
      user: user.toJSON(),
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = signAuthToken(user);
    setTokenCookie(res, token);

    return res.status(200).json({
      token,
      user: user.toJSON(),
    });
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    if (req.token) {
      const expiresAt = req.tokenExp
        ? new Date(req.tokenExp * 1000)
        : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await RevokedToken.updateOne(
        { token: req.token },
        { $setOnInsert: { token: req.token, expiresAt } },
        { upsert: true }
      );
    }

    res.clearCookie('token', {
      httpOnly: true,
      sameSite: 'lax',
      secure: NODE_ENV === 'production',
    });

    return res.status(200).json({ message: 'Logged out successfully' });
  } catch (err) {
    return next(err);
  }
}

async function me(req, res) {
  return res.status(200).json({ user: req.user.toJSON() });
}

async function updateMe(req, res, next) {
  try {
    const { name, workspaceName } = req.body;
    const updates = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length < 2) {
        return res.status(400).json({ error: 'Name must be at least 2 characters' });
      }
      updates.name = name.trim();
    }

    if (workspaceName !== undefined) {
      if (typeof workspaceName !== 'string' || !workspaceName.trim()) {
        return res.status(400).json({ error: 'Workspace name cannot be empty' });
      }
      updates.workspaceName = workspaceName.trim();
    }

    const updatedUser = await User.findByIdAndUpdate(req.user._id, updates, {
      new: true,
      runValidators: true,
    });

    return res.status(200).json({ user: updatedUser.toJSON() });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  signup,
  login,
  logout,
  me,
  updateMe,
};

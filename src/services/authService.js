const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { AppError } = require('../utils/errors');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_ROLES = ['ADMIN', 'ORGANISER', 'USER'];
const VALID_STATUSES = ['ACTIVE', 'SUSPENDED'];

class AuthService {
  constructor(db, jwtSecret) {
    this.db = db;
    this.jwtSecret = jwtSecret;
  }

  /**
   * Public registration supports USER (default) and ORGANISER.
   * Visitors cannot self-assign ADMIN; any ADMIN attempt falls back to USER.
   */
  async signup({ email, name, password, confirmPassword, role = 'USER' }) {
    if (!name || typeof name !== 'string' || !name.trim()) {
      throw new AppError(400, 'INVALID_INPUT', 'Full name is required');
    }
    if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      throw new AppError(400, 'INVALID_INPUT', 'A valid email address is required');
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      throw new AppError(400, 'INVALID_INPUT', 'Password must be at least 6 characters');
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      throw new AppError(400, 'INVALID_INPUT', 'Passwords do not match');
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await this.db.query(`SELECT id FROM users WHERE email = $1`, [normalizedEmail]);
    if (existing.rowCount > 0) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }

    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, 10);
    const now = Date.now();
    const requestedRole = String(role || 'USER').trim().toUpperCase();
    const assignedRole = requestedRole === 'ORGANISER' ? 'ORGANISER' : 'USER';
    const status = 'ACTIVE';

    await this.db.query(
      `INSERT INTO users (id, email, name, password_hash, role, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, normalizedEmail, name.trim(), passwordHash, assignedRole, status, now]
    );

    const user = { id, email: normalizedEmail, name: name.trim(), role: assignedRole, status, created_at: now };
    const token = this.signToken(user);
    return { user, token };
  }

  /**
   * Ensures at least one ADMIN user exists for initial bootstrap.
   */
  async ensureAdminUser({ email, name, password }) {
    const existing = await this.db.query(`SELECT id FROM users WHERE role = 'ADMIN' LIMIT 1`);
    if (existing.rowCount > 0) return null;

    const normalizedEmail = email.trim().toLowerCase();
    const byEmail = await this.db.query(`SELECT id FROM users WHERE email = $1`, [normalizedEmail]);
    if (byEmail.rowCount > 0) {
      await this.db.query(`UPDATE users SET role = 'ADMIN', status = 'ACTIVE' WHERE email = $1`, [
        normalizedEmail,
      ]);
      return this.getUserById(byEmail.rows[0].id);
    }

    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, 10);
    const now = Date.now();
    await this.db.query(
      `INSERT INTO users (id, email, name, password_hash, role, status, created_at)
       VALUES ($1, $2, $3, $4, 'ADMIN', 'ACTIVE', $5)`,
      [id, normalizedEmail, name, passwordHash, now]
    );
    return this.getUserById(id);
  }

  async login({ email, password }) {
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const rawPassword = typeof password === 'string' ? password : '';
    if (!normalizedEmail || !rawPassword) {
      throw new AppError(400, 'INVALID_INPUT', 'Email and password are required');
    }

    const res = await this.db.query(
      `SELECT id, email, name, password_hash, role, status, created_at FROM users WHERE email = $1`,
      [normalizedEmail]
    );
    if (res.rowCount === 0) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const row = res.rows[0];
    const valid = await bcrypt.compare(String(password), row.password_hash);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    if ((row.status || 'ACTIVE') !== 'ACTIVE') {
      throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended by an administrator');
    }

    const user = {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role || 'USER',
      status: row.status || 'ACTIVE',
      created_at: Number(row.created_at),
    };
    const token = this.signToken(user);
    return { user, token };
  }

  /**
   * Signs in an existing user or registers a new USER via verified Google OAuth profile.
   */
  async loginOrCreateGoogleUser({ email, name }) {
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      throw new AppError(400, 'INVALID_INPUT', 'A valid Google email is required');
    }

    const res = await this.db.query(
      `SELECT id, email, name, role, status, created_at FROM users WHERE email = $1`,
      [normalizedEmail]
    );

    if (res.rowCount > 0) {
      const row = res.rows[0];
      if ((row.status || 'ACTIVE') !== 'ACTIVE') {
        throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended by an administrator');
      }
      const user = {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role || 'USER',
        status: row.status || 'ACTIVE',
        created_at: Number(row.created_at),
      };
      return { user, token: this.signToken(user) };
    }

    const id = crypto.randomUUID();
    const randomPasswordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
    const now = Date.now();
    const cleanName = (name && String(name).trim()) || normalizedEmail.split('@')[0];

    await this.db.query(
      `INSERT INTO users (id, email, name, password_hash, role, status, created_at)
       VALUES ($1, $2, $3, $4, 'USER', 'ACTIVE', $5)`,
      [id, normalizedEmail, cleanName, randomPasswordHash, now]
    );

    const user = {
      id,
      email: normalizedEmail,
      name: cleanName,
      role: 'USER',
      status: 'ACTIVE',
      created_at: now,
    };
    return { user, token: this.signToken(user) };
  }

  async getUserById(userId) {
    const res = await this.db.query(
      `SELECT id, email, name, role, status, created_at FROM users WHERE id = $1`,
      [userId]
    );
    if (res.rowCount === 0) return null;
    const row = res.rows[0];
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role || 'USER',
      status: row.status || 'ACTIVE',
      created_at: Number(row.created_at),
    };
  }

  async listUsers() {
    const res = await this.db.query(
      `SELECT id, email, name, role, status, created_at FROM users ORDER BY created_at DESC`
    );
    return res.rows.map((row) => ({
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role || 'USER',
      status: row.status || 'ACTIVE',
      created_at: Number(row.created_at),
    }));
  }

  async updateUserRole({ targetUserId, newRole, actorUserId }) {
    if (targetUserId === actorUserId) {
      throw new AppError(403, 'FORBIDDEN', 'You cannot change your own role');
    }
    const role = String(newRole || '').trim().toUpperCase();
    if (!VALID_ROLES.includes(role)) {
      throw new AppError(400, 'INVALID_INPUT', 'Role must be ADMIN, ORGANISER, or USER');
    }
    const res = await this.db.query(
      `UPDATE users SET role = $1 WHERE id = $2`,
      [role, targetUserId]
    );
    if (res.rowCount === 0) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    return this.getUserById(targetUserId);
  }

  async updateUserStatus({ targetUserId, newStatus, actorUserId }) {
    if (targetUserId === actorUserId) {
      throw new AppError(403, 'FORBIDDEN', 'You cannot change your own status');
    }
    const status = String(newStatus || '').trim().toUpperCase();
    if (!VALID_STATUSES.includes(status)) {
      throw new AppError(400, 'INVALID_INPUT', 'Status must be ACTIVE or SUSPENDED');
    }
    const res = await this.db.query(
      `UPDATE users SET status = $1 WHERE id = $2`,
      [status, targetUserId]
    );
    if (res.rowCount === 0) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    return this.getUserById(targetUserId);
  }

  signToken(user) {
    return jwt.sign(
      { sub: user.id, email: user.email, name: user.name, role: user.role || 'USER' },
      this.jwtSecret,
      { expiresIn: '7d' }
    );
  }

  verifyToken(token) {
    try {
      return jwt.verify(token, this.jwtSecret);
    } catch (_) {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired authentication token');
    }
  }
}

module.exports = { AuthService };

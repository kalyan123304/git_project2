/**
 * NEXUSDIST Auth Service - Controller
 * Handles user login, registration, MFA simulation, token refresh, and logout
 */

const jwtService = require('../services/jwt-service');
const { database } = require('../../../database');
const CryptoUtils = require('../../../shared/utils/crypto');
const Validator = require('../../../shared/utils/validator');
const { UnauthorizedError, ConflictError, NotFoundError } = require('../../../shared/constants/errors');
const { Roles } = require('../../../shared/constants/roles');
const { eventBus } = require('../../../shared/events/event-bus');
const { SystemEvents } = require('../../../shared/constants/events');

class AuthController {
  async register(req, res) {
    const { username, email, password, fullName, department, role = Roles.USER } = req.body;

    Validator.validate(req.body, {
      username: { type: 'string', required: true, minLength: 3, maxLength: 30 },
      email: { type: 'string', required: true, email: true },
      password: { type: 'string', required: true, minLength: 6 },
      fullName: { type: 'string', required: true }
    });

    const userTable = database.getTable('users');

    const existingEmail = userTable.findOne({ email: email.toLowerCase() });
    if (existingEmail) {
      throw new ConflictError(`User with email '${email}' already exists`);
    }

    const existingUsername = userTable.findOne({ username: username.toLowerCase() });
    if (existingUsername) {
      throw new ConflictError(`Username '${username}' is already taken`);
    }

    const passwordHash = CryptoUtils.hashPasswordSync(password);
    const newUser = userTable.insert({
      username: username.toLowerCase(),
      email: email.toLowerCase(),
      passwordHash,
      fullName,
      role: role.toUpperCase(),
      department: department || 'General',
      status: 'ACTIVE',
      lastLoginAt: new Date().toISOString()
    });

    eventBus.emit(SystemEvents.USER_CREATED, {
      userId: newUser.id,
      username: newUser.username,
      email: newUser.email,
      role: newUser.role
    }, { sourceService: 'auth-service' });

    const tokens = jwtService.generateTokens(newUser);
    res.success(tokens, 201, { message: 'User registered successfully' });
  }

  async login(req, res) {
    const { emailOrUsername, password } = req.body;

    Validator.validate(req.body, {
      emailOrUsername: { type: 'string', required: true },
      password: { type: 'string', required: true }
    });

    const userTable = database.getTable('users');
    const user = userTable.findOne((u) =>
      u.email.toLowerCase() === emailOrUsername.toLowerCase() ||
      u.username.toLowerCase() === emailOrUsername.toLowerCase()
    );

    if (!user) {
      throw new UnauthorizedError('Invalid email/username or password');
    }

    const isPasswordValid = CryptoUtils.verifyPasswordSync(password, user.passwordHash);
    if (!isPasswordValid) {
      // Record failed login in audit
      database.getTable('audit_logs').insert({
        type: 'LOGIN_FAILURE',
        identifier: emailOrUsername,
        ip: req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1',
        timestamp: new Date().toISOString()
      });
      throw new UnauthorizedError('Invalid email/username or password');
    }

    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedError('Account is inactive or suspended');
    }

    // Update last login
    userTable.update(user.id, { lastLoginAt: new Date().toISOString() });

    eventBus.emit(SystemEvents.USER_LOGGED_IN, {
      userId: user.id,
      username: user.username,
      ipAddress: req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1',
      userAgent: req.headers['user-agent']
    }, { sourceService: 'auth-service' });

    const tokens = jwtService.generateTokens(user);
    res.success(tokens, 200, { message: 'Authentication successful' });
  }

  async refreshToken(req, res) {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      throw new UnauthorizedError('Refresh token is required');
    }

    const newTokens = jwtService.refreshTokens(refreshToken);
    res.success(newTokens, 200, { message: 'Tokens refreshed' });
  }

  async logout(req, res) {
    if (req.user?.userId) {
      jwtService.revokeUserSessions(req.user.userId);
      eventBus.emit(SystemEvents.USER_LOGGED_OUT, {
        userId: req.user.userId,
        username: req.user.username
      }, { sourceService: 'auth-service' });
    }
    res.success({ loggedOut: true }, 200, { message: 'Logged out successfully' });
  }

  async verifyToken(req, res) {
    const token = req.headers['authorization']?.replace('Bearer ', '');
    if (!token) {
      throw new UnauthorizedError('Token missing');
    }

    const decoded = jwtService.verifyAccessToken(token);
    res.success({ valid: true, user: decoded });
  }

  async getMe(req, res) {
    const userTable = database.getTable('users');
    const user = userTable.findById(req.user.userId);
    if (!user) throw new NotFoundError('User', req.user.userId);

    const { passwordHash, ...safeUser } = user;
    res.success(safeUser);
  }
}

module.exports = new AuthController();

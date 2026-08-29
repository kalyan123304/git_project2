/**
 * NEXUSDIST User Service - Controller
 * Implements user CRUD, profiles, status toggling, role assignment, and search filtering
 */

const { database } = require('../../../database');
const Validator = require('../../../shared/utils/validator');
const CryptoUtils = require('../../../shared/utils/crypto');
const { NotFoundError, ConflictError, ValidationError } = require('../../../shared/constants/errors');
const { eventBus } = require('../../../shared/events/event-bus');
const { SystemEvents } = require('../../../shared/constants/events');

class UserController {
  async listUsers(req, res) {
    const {
      page = 1,
      limit = 20,
      role = null,
      status = null,
      search = null,
      sortBy = '_createdAt',
      sortDir = 'desc'
    } = req.query;

    const userTable = database.getTable('users');
    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    const take = parseInt(limit, 10);

    const predicate = (user) => {
      if (role && user.role !== role.toUpperCase()) return false;
      if (status && user.status !== status.toUpperCase()) return false;
      if (search) {
        const query = search.toLowerCase();
        const matchesName = user.fullName?.toLowerCase().includes(query);
        const matchesEmail = user.email?.toLowerCase().includes(query);
        const matchesUsername = user.username?.toLowerCase().includes(query);
        if (!matchesName && !matchesEmail && !matchesUsername) return false;
      }
      return true;
    };

    const sortOptions = {
      sort: { [sortBy]: sortDir === 'desc' ? -1 : 1 },
      skip,
      limit: take
    };

    const result = userTable.find(predicate, sortOptions);

    const sanitizedUsers = result.data.map(u => {
      const { passwordHash, ...safe } = u;
      return safe;
    });

    res.success({
      users: sanitizedUsers,
      pagination: {
        page: parseInt(page, 10),
        limit: take,
        total: result.total,
        totalPages: Math.ceil(result.total / take)
      }
    });
  }

  async getUserById(req, res) {
    const { id } = req.params;
    const userTable = database.getTable('users');
    const user = userTable.findById(id);

    if (!user) {
      throw new NotFoundError('User', id);
    }

    const { passwordHash, ...safeUser } = user;
    res.success(safeUser);
  }

  async createUser(req, res) {
    const { username, email, password, fullName, role = 'USER', department = 'Engineering' } = req.body;

    Validator.validate(req.body, {
      username: { type: 'string', required: true, minLength: 3 },
      email: { type: 'string', required: true, email: true },
      password: { type: 'string', required: true, minLength: 6 },
      fullName: { type: 'string', required: true }
    });

    const userTable = database.getTable('users');
    if (userTable.findOne({ email: email.toLowerCase() })) {
      throw new ConflictError(`Email '${email}' is already registered`);
    }

    if (userTable.findOne({ username: username.toLowerCase() })) {
      throw new ConflictError(`Username '${username}' is already taken`);
    }

    const passwordHash = CryptoUtils.hashPasswordSync(password);
    const newUser = userTable.insert({
      username: username.toLowerCase(),
      email: email.toLowerCase(),
      passwordHash,
      fullName,
      role: role.toUpperCase(),
      department,
      status: 'ACTIVE',
      lastLoginAt: null
    });

    eventBus.emit(SystemEvents.USER_CREATED, {
      userId: newUser.id,
      username: newUser.username,
      email: newUser.email,
      role: newUser.role
    }, { sourceService: 'user-service' });

    const { passwordHash: _, ...safeUser } = newUser;
    res.success(safeUser, 201, { message: 'User created successfully' });
  }

  async updateUser(req, res) {
    const { id } = req.params;
    const { fullName, department, role, status } = req.body;

    const userTable = database.getTable('users');
    const existing = userTable.findById(id);
    if (!existing) {
      throw new NotFoundError('User', id);
    }

    const updates = {};
    if (fullName) updates.fullName = fullName;
    if (department) updates.department = department;
    if (role) updates.role = role.toUpperCase();
    if (status) updates.status = status.toUpperCase();

    const updated = userTable.update(id, updates);

    eventBus.emit(SystemEvents.USER_UPDATED, {
      userId: id,
      updates
    }, { sourceService: 'user-service' });

    const { passwordHash, ...safeUser } = updated;
    res.success(safeUser, 200, { message: 'User updated successfully' });
  }

  async deleteUser(req, res) {
    const { id } = req.params;
    const userTable = database.getTable('users');

    const deleted = userTable.delete(id);
    if (!deleted) {
      throw new NotFoundError('User', id);
    }

    eventBus.emit(SystemEvents.USER_DELETED, { userId: id }, { sourceService: 'user-service' });
    res.success({ deleted: true, id }, 200, { message: 'User deleted successfully' });
  }

  async getUserStats(req, res) {
    const userTable = database.getTable('users');
    const users = userTable.find().data;

    const rolesCount = {};
    const statusCount = {};
    const departmentCount = {};

    for (const u of users) {
      rolesCount[u.role] = (rolesCount[u.role] || 0) + 1;
      statusCount[u.status] = (statusCount[u.status] || 0) + 1;
      departmentCount[u.department || 'General'] = (departmentCount[u.department || 'General'] || 0) + 1;
    }

    res.success({
      totalUsers: users.length,
      roles: rolesCount,
      status: statusCount,
      departments: departmentCount
    });
  }
}

module.exports = new UserController();

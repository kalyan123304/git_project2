/**
 * NEXUSDIST User Service - Complete Routes Definition
 * Mounts User CRUD, Multi-Tenant Organizations & Teams, Activity Stream,
 * Preferences, and Privacy & GDPR compliance.
 */

'use strict';

const { Router } = require('../../../shared/http');
const userController = require('../controllers/user-controller');
const TeamController = require('../controllers/team-controller');
const ActivityController = require('../controllers/activity-controller');
const PreferencesController = require('../controllers/preferences-controller');
const ComplianceController = require('../controllers/compliance-controller');
const AuthGuard = require('../../../shared/middleware/auth-guard');

const router = new Router();

// 1. User CRUD & Management
router.get('/', (req, res) => userController.listUsers(req, res));
router.get('/stats', (req, res) => userController.getUserStats(req, res));
router.get('/:id', (req, res) => userController.getUserById(req, res));
router.post('/', (req, res) => userController.createUser(req, res));
router.put('/:id', (req, res) => userController.updateUser(req, res));
router.delete('/:id', (req, res) => userController.deleteUser(req, res));

// 2. Organization & Team Workspaces
router.get('/orgs/list', (req, res) => TeamController.listOrganizations(req, res));
router.post('/orgs/create', (req, res) => TeamController.createOrganization(req, res));
router.get('/teams/list', (req, res) => TeamController.listTeams(req, res));
router.post('/teams/create', (req, res) => TeamController.createTeam(req, res));
router.post('/teams/:teamId/members', (req, res) => TeamController.addTeamMember(req, res));

// 3. User Activity Stream
router.get('/activity/feed', (req, res) => ActivityController.getActivityFeed(req, res));
router.get('/activity/stats', (req, res) => ActivityController.getActivityStats(req, res));

// 4. UI Preferences & Themes
router.get('/preferences/get', (req, res) => PreferencesController.getPreferences(req, res));
router.put('/preferences/update', (req, res) => PreferencesController.updatePreferences(req, res));

// 5. GDPR Privacy & Data Portability
router.get('/compliance/export/:userId', (req, res) => ComplianceController.exportUserData(req, res));
router.post('/compliance/anonymize/:userId', (req, res) => ComplianceController.anonymizeUser(req, res));

module.exports = router;

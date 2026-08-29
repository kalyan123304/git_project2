/**
 * NEXUSDIST Auth Service - Complete Routes Definition
 * Mounts standard auth, OAuth 2.0 / OIDC, MFA (TOTP), Session Management,
 * Developer API Keys, and Security Audit trails.
 */

'use strict';

const { Router } = require('../../../shared/http');
const authController = require('../controllers/auth-controller');
const OAuthController = require('../controllers/oauth-controller');
const MFAController = require('../controllers/mfa-controller');
const SessionController = require('../controllers/session-controller');
const APIKeyController = require('../controllers/api-key-controller');
const SecurityAuditController = require('../controllers/security-audit-controller');
const AuthGuard = require('../../../shared/middleware/auth-guard');

const router = new Router();

// 1. Core Authentication Endpoints
router.post('/register', (req, res) => authController.register(req, res));
router.post('/login', (req, res) => authController.login(req, res));
router.post('/refresh', (req, res) => authController.refreshToken(req, res));
router.post('/verify', (req, res) => authController.verifyToken(req, res));
router.get('/me', AuthGuard.authenticate(), (req, res) => authController.getMe(req, res));
router.post('/logout', AuthGuard.authenticate(), (req, res) => authController.logout(req, res));

// 2. OAuth 2.0 & OpenID Connect Endpoints
router.get('/oauth/authorize', (req, res) => OAuthController.authorize(req, res));
router.post('/oauth/token', (req, res) => OAuthController.token(req, res));
router.post('/oauth/introspect', (req, res) => OAuthController.introspect(req, res));
router.post('/oauth/revoke', (req, res) => OAuthController.revoke(req, res));
router.get('/.well-known/openid-configuration', (req, res) => OAuthController.openidConfiguration(req, res));
router.get('/.well-known/jwks.json', (req, res) => OAuthController.jwks(req, res));

// 3. Multi-Factor Authentication (MFA / TOTP) Endpoints
router.post('/mfa/setup', (req, res) => MFAController.setupMFA(req, res));
router.post('/mfa/enable', (req, res) => MFAController.enableMFA(req, res));
router.post('/mfa/verify', (req, res) => MFAController.verifyMFA(req, res));
router.post('/mfa/disable', (req, res) => MFAController.disableMFA(req, res));

// 4. User Session & Device Management Endpoints
router.get('/sessions', (req, res) => SessionController.listSessions(req, res));
router.delete('/sessions/:sessionId', (req, res) => SessionController.revokeSession(req, res));
router.delete('/sessions', (req, res) => SessionController.revokeAllOtherSessions(req, res));

// 5. Developer API Key Management Endpoints
router.post('/api-keys', (req, res) => APIKeyController.createKey(req, res));
router.get('/api-keys', (req, res) => APIKeyController.listKeys(req, res));
router.delete('/api-keys/:keyId', (req, res) => APIKeyController.revokeKey(req, res));

// 6. Security Audit & Forensics Endpoints
router.get('/audit/events', (req, res) => SecurityAuditController.queryAuditEvents(req, res));
router.get('/audit/threat-assessment', (req, res) => SecurityAuditController.getThreatAssessment(req, res));

module.exports = router;

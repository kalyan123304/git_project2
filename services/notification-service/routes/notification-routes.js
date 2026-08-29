/**
 * NEXUSDIST Notification Service - Complete Routes Definition
 * Mounts In-App Notifications, Multi-Channel Dispatch, Templates, and Digests.
 */

'use strict';

const { Router } = require('../../../shared/http');
const notificationController = require('../controllers/notification-controller');
const ChannelController = require('../controllers/channel-controller');
const TemplateController = require('../controllers/template-controller');
const DigestController = require('../controllers/digest-controller');

const router = new Router();

// 1. In-App Notifications & Alerts
router.get('/', (req, res) => notificationController.listNotifications(req, res));
router.get('/stats', (req, res) => notificationController.getNotificationStats(req, res));
router.post('/:id/read', (req, res) => notificationController.markAsRead(req, res));
router.post('/read-all', (req, res) => notificationController.markAllAsRead(req, res));

// 2. Multi-Channel Dispatch (Email, SMS, Webhook, Slack)
router.post('/send', (req, res) => ChannelController.sendNotification(req, res));
router.get('/history', (req, res) => ChannelController.getHistory(req, res));
router.get('/channel-stats', (req, res) => ChannelController.getChannelStats(req, res));

// 3. Notification Templates Engine
router.get('/templates/list', (req, res) => TemplateController.listTemplates(req, res));
router.post('/templates/create', (req, res) => TemplateController.createTemplate(req, res));
router.post('/templates/preview', (req, res) => TemplateController.previewTemplate(req, res));

// 4. Batch Digests
router.get('/digests/pending', (req, res) => DigestController.listPendingDigests(req, res));
router.post('/digests/flush/:userId', (req, res) => DigestController.flushUserDigest(req, res));

module.exports = router;

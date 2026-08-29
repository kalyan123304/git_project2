/**
 * NEXUSDIST - Notification Template Engine & Controller
 * Supports variable interpolation ({{varName}}), conditional rendering ({{#if condition}}...{{/if}}),
 * multi-channel template variants (Email, SMS, Slack, In-App), and live template previews.
 */

'use strict';

const { getDatabase } = require('../../../database');
const { getLogger } = require('../../../shared/utils/logger');
const { prefixedId } = require('../../../shared/utils/id-generator');
const logger = getLogger('notification:template-controller');

const templates = new Map([
  ['tmpl_service_alert', {
    id: 'tmpl_service_alert',
    name: 'Critical Service Failure Alert',
    channels: ['EMAIL', 'SLACK', 'IN_APP'],
    subject: '[CRITICAL] Service {{serviceName}} is {{status}}',
    bodyEmail: '<h2>Alert Notification</h2><p>Service <b>{{serviceName}}</b> has entered <b>{{status}}</b> state at {{timestamp}}.</p><p>Error: {{errorMessage}}</p><p>Affected Nodes: {{nodeCount}}</p>',
    bodySlack: ':rotating_light: *CRITICAL ALERT*: Service `{{serviceName}}` is *{{status}}*!\n> Reason: {{errorMessage}}\n> Time: {{timestamp}}',
    bodySms: 'NEXUS ALERT: {{serviceName}} is {{status}}! Err: {{errorMessage}}',
    createdAt: new Date().toISOString()
  }],
  ['tmpl_task_complete', {
    id: 'tmpl_task_complete',
    name: 'Task Execution Summary',
    channels: ['EMAIL', 'IN_APP'],
    subject: 'Task {{taskName}} Completed Successfully',
    bodyEmail: '<p>Distributed Task <b>{{taskId}}</b> ({{taskName}}) completed in {{durationMs}}ms.</p><pre>{{outputSummary}}</pre>',
    bodySlack: ':white_check_mark: Task `{{taskName}}` finished in {{durationMs}}ms.',
    bodySms: 'NEXUS: Task {{taskName}} completed.',
    createdAt: new Date().toISOString()
  }]
]);

class TemplateController {
  /**
   * Render template string with context variables and conditions
   */
  static render(templateStr, context = {}) {
    if (!templateStr) return '';

    let result = templateStr;

    // Handle {{#if key}}...{{/if}}
    result = result.replace(/\{\{#if\s+([a-zA-Z0-9_]+)\}\}([\s\S]*?)\{\{\/if\}\}/g, (match, conditionKey, innerContent) => {
      return Boolean(context[conditionKey]) ? innerContent : '';
    });

    // Handle {{varName}}
    result = result.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (match, key) => {
      return context[key] !== undefined ? String(context[key]) : match;
    });

    return result;
  }

  /**
   * GET /templates
   */
  static async listTemplates(req, res) {
    return res.success({
      total: templates.size,
      templates: Array.from(templates.values())
    });
  }

  /**
   * POST /templates
   */
  static async createTemplate(req, res) {
    try {
      const { name, subject, bodyEmail, bodySlack, bodySms, channels = ['EMAIL', 'IN_APP'] } = req.body;
      if (!name || !subject) return res.error('Template name and subject are required', 400);

      const id = prefixedId('tmpl');
      const tmpl = {
        id,
        name,
        channels,
        subject,
        bodyEmail: bodyEmail || '',
        bodySlack: bodySlack || '',
        bodySms: bodySms || '',
        createdAt: new Date().toISOString()
      };

      templates.set(id, tmpl);
      logger.info(`Created notification template '${name}' (${id})`);

      return res.success(tmpl, 201);
    } catch (err) {
      return res.error(err.message, 500);
    }
  }

  /**
   * POST /templates/preview
   */
  static async previewTemplate(req, res) {
    try {
      const { templateId, customTemplate, context = {} } = req.body;
      let tmpl = customTemplate;

      if (templateId) {
        tmpl = templates.get(templateId);
        if (!tmpl) return res.error('Template not found', 404);
      }

      if (!tmpl) return res.error('Template definition is required', 400);

      const preview = {
        subject: TemplateController.render(tmpl.subject, context),
        bodyEmail: TemplateController.render(tmpl.bodyEmail, context),
        bodySlack: TemplateController.render(tmpl.bodySlack, context),
        bodySms: TemplateController.render(tmpl.bodySms, context)
      };

      return res.success({ preview, context });
    } catch (err) {
      return res.error(err.message, 500);
    }
  }
}

module.exports = TemplateController;

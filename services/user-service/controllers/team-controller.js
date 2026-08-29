/**
 * NEXUSDIST - Organization & Team Management Controller
 * Handles multi-tenant organization workspaces, department hierarchies,
 * team member invitations, permission bindings, and tenant resource quotas.
 */

'use strict';

const { getDatabase } = require('../../../database');
const { getLogger } = require('../../../shared/utils/logger');
const { prefixedId } = require('../../../shared/utils/id-generator');
const logger = getLogger('user:team-controller');

// In-Memory Multi-Tenant Organization Store
const organizations = new Map([
  ['org_default', {
    id: 'org_default',
    name: 'Nexus Core Platform',
    slug: 'nexus-core',
    tier: 'ENTERPRISE',
    createdAt: new Date().toISOString(),
    quotas: { maxServices: 100, maxTasksPerDay: 50000, maxMembers: 50 },
    members: [
      { userId: 'usr_admin', role: 'OWNER', joinedAt: new Date().toISOString() },
      { userId: 'usr_dev1', role: 'ENGINEER', joinedAt: new Date().toISOString() }
    ]
  }]
]);

const teams = new Map([
  ['team_infra', {
    id: 'team_infra',
    orgId: 'org_default',
    name: 'Infrastructure & Distributed Core',
    leadUserId: 'usr_admin',
    members: ['usr_admin', 'usr_dev1'],
    assignedServices: ['api-gateway', 'monitoring-service', 'analytics-service']
  }],
  ['team_apps', {
    id: 'team_apps',
    orgId: 'org_default',
    name: 'Applications & Workflows',
    leadUserId: 'usr_dev1',
    members: ['usr_dev1'],
    assignedServices: ['task-service', 'notification-service', 'user-service']
  }]
]);

class TeamController {
  /**
   * GET /organizations
   * List organizations
   */
  static async listOrganizations(req, res) {
    return res.success({
      total: organizations.size,
      organizations: Array.from(organizations.values())
    });
  }

  /**
   * POST /organizations
   * Create new organization workspace
   */
  static async createOrganization(req, res) {
    try {
      const { name, tier = 'STANDARD', ownerId } = req.body;
      if (!name) return res.error('name is required', 400);

      const id = prefixedId('org');
      const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '-');

      const org = {
        id,
        name,
        slug,
        tier,
        createdAt: new Date().toISOString(),
        quotas: {
          maxServices: tier === 'ENTERPRISE' ? 100 : tier === 'PRO' ? 25 : 5,
          maxTasksPerDay: tier === 'ENTERPRISE' ? 100000 : 5000,
          maxMembers: tier === 'ENTERPRISE' ? 100 : 10
        },
        members: ownerId ? [{ userId: ownerId, role: 'OWNER', joinedAt: new Date().toISOString() }] : []
      };

      organizations.set(id, org);
      logger.info(`Created organization '${name}' (${id})`);

      return res.success(org, 201);
    } catch (err) {
      logger.error(`Create org error: ${err.message}`);
      return res.error(err.message, 500);
    }
  }

  /**
   * GET /teams
   * List teams within an organization
   */
  static async listTeams(req, res) {
    const { orgId } = req.query;
    let list = Array.from(teams.values());
    if (orgId) {
      list = list.filter(t => t.orgId === orgId);
    }

    return res.success({
      total: list.length,
      teams: list
    });
  }

  /**
   * POST /teams
   * Create team within organization
   */
  static async createTeam(req, res) {
    try {
      const { orgId = 'org_default', name, leadUserId, members = [], assignedServices = [] } = req.body;
      if (!name) return res.error('Team name is required', 400);

      const id = prefixedId('team');
      const team = {
        id,
        orgId,
        name,
        leadUserId: leadUserId || null,
        members,
        assignedServices,
        createdAt: new Date().toISOString()
      };

      teams.set(id, team);
      logger.info(`Created team '${name}' (${id}) in organization ${orgId}`);

      return res.success(team, 201);
    } catch (err) {
      return res.error(err.message, 500);
    }
  }

  /**
   * POST /teams/:teamId/members
   * Add member to team
   */
  static async addTeamMember(req, res) {
    try {
      const { teamId } = req.params;
      const { userId } = req.body;

      const team = teams.get(teamId);
      if (!team) return res.error('Team not found', 404);

      if (!team.members.includes(userId)) {
        team.members.push(userId);
      }

      logger.info(`Added user ${userId} to team ${teamId}`);
      return res.success({ teamId, members: team.members });
    } catch (err) {
      return res.error(err.message, 500);
    }
  }
}

module.exports = TeamController;

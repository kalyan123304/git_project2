/**
 * NEXUSDIST - OAuth 2.0 & OpenID Connect (OIDC) Server Controller
 * Supports Authorization Code with PKCE, Client Credentials, Refresh Token Grants,
 * Token Introspection (RFC 7662), Token Revocation (RFC 7009), and OIDC Discovery.
 */

'use strict';

const crypto = require('crypto');
const jwtService = require('../services/jwt-service');
const { getDatabase } = require('../../../database');
const { getLogger } = require('../../../shared/utils/logger');
const logger = getLogger('auth:oauth-controller');

// In-Memory OAuth2 Grants & Client Registry
const OAUTH_CLIENTS = new Map([
  ['nexus-cli-client', {
    clientId: 'nexus-cli-client',
    clientSecret: 'secret_cli_999',
    name: 'NEXUSDIST CLI Admin Tool',
    redirectUris: ['http://localhost:8080/callback', 'http://127.0.0.1:8080/callback'],
    grantTypes: ['authorization_code', 'client_credentials', 'refresh_token'],
    scopes: ['openid', 'profile', 'email', 'cluster:read', 'cluster:admin']
  }],
  ['nexus-web-dashboard', {
    clientId: 'nexus-web-dashboard',
    clientSecret: 'secret_web_888',
    name: 'NEXUSDIST Web Console',
    redirectUris: ['http://localhost:3000/callback', 'http://localhost:4000/callback'],
    grantTypes: ['authorization_code', 'refresh_token'],
    scopes: ['openid', 'profile', 'email', 'services:manage', 'tasks:execute']
  }]
]);

const authCodes = new Map(); // code -> { code, clientId, userId, redirectUri, codeChallenge, codeChallengeMethod, expiresAt, scopes }

class OAuthController {
  /**
   * GET /oauth/authorize
   * OAuth 2.0 Authorization Endpoint
   */
  static async authorize(req, res) {
    try {
      const {
        response_type,
        client_id,
        redirect_uri,
        scope = 'openid profile',
        state,
        code_challenge,
        code_challenge_method = 'S256',
        user_id
      } = req.query;

      if (response_type !== 'code') {
        return res.error('Unsupported response_type. Only "code" is supported.', 400);
      }

      const client = OAUTH_CLIENTS.get(client_id);
      if (!client) {
        return res.error('Unknown or invalid client_id', 400);
      }

      if (!client.redirectUris.includes(redirect_uri)) {
        return res.error('Invalid redirect_uri for this client', 400);
      }

      // Generate Authorization Code
      const code = 'authcode_' + crypto.randomBytes(24).toString('hex');
      const expiresAt = Date.now() + (5 * 60 * 1000); // 5 minutes TTL

      authCodes.set(code, {
        code,
        clientId: client_id,
        userId: user_id || 'usr_admin',
        redirectUri: redirect_uri,
        codeChallenge: code_challenge,
        codeChallengeMethod: code_challenge_method,
        scopes: scope.split(' '),
        expiresAt
      });

      logger.info(`Issued OAuth2 authorization code for client ${client_id}`);

      return res.success({
        code,
        state,
        redirectUri: `${redirect_uri}?code=${code}&state=${state || ''}`,
        expiresIn: 300
      });
    } catch (err) {
      logger.error(`Authorize error: ${err.message}`);
      return res.error(err.message, 500);
    }
  }

  /**
   * POST /oauth/token
   * OAuth 2.0 Token Endpoint
   */
  static async token(req, res) {
    try {
      const {
        grant_type,
        client_id,
        client_secret,
        code,
        redirect_uri,
        code_verifier,
        refresh_token,
        scope
      } = req.body;

      const client = OAUTH_CLIENTS.get(client_id);
      if (!client) {
        return res.error('Invalid client_id', 401, 'invalid_client');
      }

      // 1. Authorization Code Grant
      if (grant_type === 'authorization_code') {
        const record = authCodes.get(code);
        if (!record || record.expiresAt < Date.now() || record.clientId !== client_id) {
          return res.error('Invalid or expired authorization code', 400, 'invalid_grant');
        }

        // PKCE Verification
        if (record.codeChallenge) {
          if (!code_verifier) {
            return res.error('Missing code_verifier for PKCE', 400, 'invalid_request');
          }

          let calculatedChallenge = code_verifier;
          if (record.codeChallengeMethod === 'S256') {
            calculatedChallenge = crypto.createHash('sha256')
              .update(code_verifier)
              .digest('base64url');
          }

          if (calculatedChallenge !== record.codeChallenge) {
            return res.error('Invalid code_verifier for PKCE challenge', 400, 'invalid_grant');
          }
        }

        authCodes.delete(code); // Single-use code

        const db = getDatabase();
        const user = db.getStore('users').findById(record.userId) || {
          id: record.userId,
          email: 'admin@nexusdist.internal',
          role: 'ADMIN',
          username: 'admin'
        };

        const tokens = jwtService.generateTokenPair({
          userId: user.id,
          email: user.email,
          role: user.role,
          scopes: record.scopes
        });

        logger.info(`Exchanged auth code for tokens for user ${user.email}`);

        return res.json({
          access_token: tokens.accessToken,
          token_type: 'Bearer',
          expires_in: 3600,
          refresh_token: tokens.refreshToken,
          scope: record.scopes.join(' '),
          id_token: tokens.accessToken // In standard OIDC, signed JWT
        });
      }

      // 2. Client Credentials Grant
      if (grant_type === 'client_credentials') {
        if (client.clientSecret !== client_secret) {
          return res.error('Invalid client_secret', 401, 'invalid_client');
        }

        const requestedScopes = scope ? scope.split(' ') : client.scopes;
        const tokens = jwtService.generateTokenPair({
          userId: `sa_${client_id}`,
          email: `${client_id}@service.nexusdist.internal`,
          role: 'SERVICE_ACCOUNT',
          scopes: requestedScopes
        });

        logger.info(`Issued Client Credentials token for ${client_id}`);

        return res.json({
          access_token: tokens.accessToken,
          token_type: 'Bearer',
          expires_in: 3600,
          scope: requestedScopes.join(' ')
        });
      }

      // 3. Refresh Token Grant
      if (grant_type === 'refresh_token') {
        if (!refresh_token) {
          return res.error('Missing refresh_token', 400, 'invalid_request');
        }

        const refreshed = await jwtService.rotateRefreshToken(refresh_token);
        if (!refreshed) {
          return res.error('Invalid or expired refresh token', 401, 'invalid_grant');
        }

        return res.json({
          access_token: refreshed.accessToken,
          token_type: 'Bearer',
          expires_in: 3600,
          refresh_token: refreshed.refreshToken
        });
      }

      return res.error(`Unsupported grant_type '${grant_type}'`, 400, 'unsupported_grant_type');
    } catch (err) {
      logger.error(`Token endpoint error: ${err.message}`);
      return res.error(err.message, 500);
    }
  }

  /**
   * POST /oauth/introspect (RFC 7662)
   */
  static async introspect(req, res) {
    try {
      const { token } = req.body;
      if (!token) {
        return res.json({ active: false });
      }

      const decoded = jwtService.verifyToken(token);
      if (!decoded) {
        return res.json({ active: false });
      }

      return res.json({
        active: true,
        sub: decoded.userId,
        email: decoded.email,
        role: decoded.role,
        scope: Array.isArray(decoded.scopes) ? decoded.scopes.join(' ') : 'openid profile',
        exp: decoded.exp,
        iat: decoded.iat,
        iss: 'https://nexusdist.internal/oauth',
        client_id: decoded.clientId || 'nexus-web-dashboard'
      });
    } catch (err) {
      return res.json({ active: false });
    }
  }

  /**
   * POST /oauth/revoke (RFC 7009)
   */
  static async revoke(req, res) {
    try {
      const { token } = req.body;
      if (token) {
        jwtService.revokeToken(token);
      }
      return res.json({ status: 'revoked' });
    } catch (err) {
      return res.json({ status: 'revoked' });
    }
  }

  /**
   * GET /.well-known/openid-configuration
   */
  static async openidConfiguration(req, res) {
    return res.json({
      issuer: 'https://nexusdist.internal/oauth',
      authorization_endpoint: '/api/auth/oauth/authorize',
      token_endpoint: '/api/auth/oauth/token',
      userinfo_endpoint: '/api/auth/userinfo',
      jwks_uri: '/api/auth/.well-known/jwks.json',
      introspection_endpoint: '/api/auth/oauth/introspect',
      revocation_endpoint: '/api/auth/oauth/revoke',
      response_types_supported: ['code', 'token', 'id_token'],
      subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['HS256', 'RS256'],
      scopes_supported: ['openid', 'profile', 'email', 'cluster:admin', 'tasks:execute'],
      token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic', 'none'],
      code_challenge_methods_supported: ['S256', 'plain']
    });
  }

  /**
   * GET /.well-known/jwks.json
   */
  static async jwks(req, res) {
    return res.json({
      keys: [
        {
          kty: 'oct',
          use: 'sig',
          alg: 'HS256',
          kid: 'nexusdist-auth-key-2026',
          status: 'active'
        }
      ]
    });
  }
}

module.exports = OAuthController;

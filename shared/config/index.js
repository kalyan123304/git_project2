/**
 * NEXUSDIST Unified Configuration Loader
 */

const { PORTS, SERVICE_URLS } = require('./ports');
const { ConfigDefaults } = require('./defaults');

function getConfig(serviceName) {
  const port = PORTS[serviceName ? serviceName.toUpperCase().replace(/-/g, '_') : 'API_GATEWAY'] || 4000;
  return {
    serviceName: serviceName || 'nexusdist-core',
    port,
    env: ConfigDefaults.ENV,
    jwtSecret: ConfigDefaults.JWT_SECRET,
    jwtAccessExpiry: ConfigDefaults.JWT_ACCESS_EXPIRY,
    jwtRefreshExpiry: ConfigDefaults.JWT_REFRESH_EXPIRY,
    ports: PORTS,
    serviceUrls: SERVICE_URLS,
    defaults: ConfigDefaults
  };
}

module.exports = {
  PORTS,
  SERVICE_URLS,
  ConfigDefaults,
  getConfig
};

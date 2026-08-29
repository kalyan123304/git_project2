/**
 * NEXUSDIST HTTP Module Aggregator
 */

const Router = require('./router');
const MicroServiceServer = require('./server');
const StaticFileServer = require('./static-server');
const WebSocketServer = require('./websocket-server');
const { HttpClient, httpClient } = require('./http-client');

module.exports = {
  Router,
  MicroServiceServer,
  StaticFileServer,
  WebSocketServer,
  HttpClient,
  httpClient
};

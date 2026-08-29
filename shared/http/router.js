/**
 * NEXUSDIST High-Performance Micro Router
 * Provides Express-compatible routing with parameter extraction (/api/users/:id),
 * query parsing, middleware chains, and nested sub-routers
 */

class Router {
  constructor() {
    this.routes = [];
    this.middlewares = [];
  }

  use(...args) {
    if (args.length === 1 && typeof args[0] === 'function') {
      this.middlewares.push({ path: null, handler: args[0] });
    } else if (args.length === 2 && typeof args[0] === 'string' && typeof args[1] === 'function') {
      this.middlewares.push({ path: args[0], handler: args[1] });
    } else if (args.length === 2 && typeof args[0] === 'string' && args[1] instanceof Router) {
      const prefix = args[0].replace(/\/$/, '');
      const subRouter = args[1];
      for (const route of subRouter.routes) {
        this.routes.push({
          method: route.method,
          path: `${prefix}${route.path}`,
          handlers: [...subRouter.middlewares.map(m => m.handler), ...route.handlers],
          regex: this._compilePath(`${prefix}${route.path}`),
          paramNames: this._extractParamNames(`${prefix}${route.path}`)
        });
      }
    }
    return this;
  }

  _addRoute(method, path, handlers) {
    this.routes.push({
      method: method.toUpperCase(),
      path,
      handlers,
      regex: this._compilePath(path),
      paramNames: this._extractParamNames(path)
    });
  }

  get(path, ...handlers) {
    this._addRoute('GET', path, handlers);
    return this;
  }

  post(path, ...handlers) {
    this._addRoute('POST', path, handlers);
    return this;
  }

  put(path, ...handlers) {
    this._addRoute('PUT', path, handlers);
    return this;
  }

  patch(path, ...handlers) {
    this._addRoute('PATCH', path, handlers);
    return this;
  }

  delete(path, ...handlers) {
    this._addRoute('DELETE', path, handlers);
    return this;
  }

  options(path, ...handlers) {
    this._addRoute('OPTIONS', path, handlers);
    return this;
  }

  _compilePath(path) {
    const pattern = path
      .replace(/\/:([a-zA-Z0-9_]+)/g, '/([^/]+)')
      .replace(/\*/g, '.*');
    return new RegExp(`^${pattern}$`);
  }

  _extractParamNames(path) {
    const matches = path.match(/:([a-zA-Z0-9_]+)/g);
    return matches ? matches.map(m => m.substring(1)) : [];
  }

  async handle(req, res) {
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;
    const method = req.method.toUpperCase();

    req.path = pathname;
    req.query = Object.fromEntries(urlObj.searchParams.entries());
    req.params = {};

    // Execute global middlewares
    const pipeline = [];
    for (const mw of this.middlewares) {
      if (!mw.path || pathname.startsWith(mw.path)) {
        pipeline.push(mw.handler);
      }
    }

    // Match route
    let matchedRoute = null;
    for (const route of this.routes) {
      if (route.method === method || method === 'OPTIONS') {
        const match = pathname.match(route.regex);
        if (match) {
          matchedRoute = route;
          const values = match.slice(1);
          for (let i = 0; i < route.paramNames.length; i++) {
            req.params[route.paramNames[i]] = decodeURIComponent(values[i]);
          }
          pipeline.push(...route.handlers);
          break;
        }
      }
    }

    if (!matchedRoute && pipeline.length === 0) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ success: false, error: 'Route not found' }));
    }

    // Execute middleware and handler chain
    let index = 0;
    const next = async (err) => {
      if (err) {
        throw err;
      }
      if (index < pipeline.length) {
        const handler = pipeline[index++];
        await handler(req, res, next);
      }
    };

    await next();
  }
}

module.exports = Router;

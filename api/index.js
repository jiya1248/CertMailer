let app = null;
let loadError = null;

try {
  const mod = require('../dist/server/server/index.js');
  app = mod.default || mod;
} catch (err) {
  loadError = err;
}

module.exports = function handler(req, res) {
  if (loadError || !app) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    return res.end(
      JSON.stringify({
        error: {
          code: 'BOOTSTRAP_ERROR',
          message: loadError ? loadError.message : 'Server application failed to load',
        },
      })
    );
  }

  if (req.url && (req.url === '/api/index' || req.url.startsWith('/api/index?'))) {
    const parsed = new URL(req.url, 'http://localhost');
    const pathParam = parsed.searchParams.get('__path');
    if (pathParam !== null) {
      parsed.searchParams.delete('__path');
      const remainingQuery = parsed.searchParams.toString();
      const normalized = pathParam.replace(/^\/+/, '');
      req.url = `/api/${normalized}${remainingQuery ? `?${remainingQuery}` : ''}`;
    }
  }

  return app(req, res);
};

import app from '../server/index';

export default function handler(req: any, res: any) {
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
}

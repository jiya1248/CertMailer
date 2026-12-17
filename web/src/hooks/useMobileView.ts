import { useEffect, useState, useCallback } from 'react';

export type MobileViewQuery = 'auto' | 'mobile-sm' | 'mobile' | 'phablet' | 'tablet' | 'desktop';
export type DetectedViewport = 'mobile-sm' | 'mobile' | 'phablet' | 'tablet' | 'desktop';

const VALID_VIEW_QUERIES = new Set<MobileViewQuery>([
  'auto',
  'mobile-sm',
  'mobile',
  'phablet',
  'tablet',
  'desktop',
]);

export function parseMobileViewQuery(search: string = window.location.search): MobileViewQuery {
  const params = new URLSearchParams(search);
  const raw = (params.get('view') || params.get('mobileView') || 'auto').toLowerCase().trim();
  if (raw === 'sm' || raw === 'compact') return 'mobile-sm';
  if (raw === 'md') return 'tablet';
  if (VALID_VIEW_QUERIES.has(raw as MobileViewQuery)) {
    return raw as MobileViewQuery;
  }
  return 'auto';
}

function detectViewportFromMediaQueries(): DetectedViewport {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'desktop';
  }
  if (window.matchMedia('(max-width: 374px)').matches) return 'mobile-sm';
  if (window.matchMedia('(max-width: 639px)').matches) return 'mobile';
  if (window.matchMedia('(min-width: 640px) and (max-width: 767px)').matches) return 'phablet';
  if (window.matchMedia('(min-width: 768px) and (max-width: 1023px)').matches) return 'tablet';
  return 'desktop';
}

export function useMobileView() {
  const [viewQuery, setViewQueryState] = useState<MobileViewQuery>(() => parseMobileViewQuery());
  const [detectedViewport, setDetectedViewport] = useState<DetectedViewport>(() =>
    detectViewportFromMediaQueries()
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

    const queries = [
      window.matchMedia('(max-width: 374px)'),
      window.matchMedia('(max-width: 639px)'),
      window.matchMedia('(min-width: 640px) and (max-width: 767px)'),
      window.matchMedia('(min-width: 768px) and (max-width: 1023px)'),
    ];

    const syncDetected = () => {
      setDetectedViewport(detectViewportFromMediaQueries());
    };

    syncDetected();
    queries.forEach((mq) => {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', syncDetected);
      } else {
        mq.addListener(syncDetected);
      }
    });

    const handlePopState = () => {
      setViewQueryState(parseMobileViewQuery(window.location.search));
    };
    window.addEventListener('popstate', handlePopState);

    return () => {
      queries.forEach((mq) => {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', syncDetected);
        } else {
          mq.removeListener(syncDetected);
        }
      });
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const activeViewport: DetectedViewport = viewQuery === 'auto' ? detectedViewport : viewQuery;
  const isCompactMobile = activeViewport === 'mobile-sm' || activeViewport === 'mobile';
  const isMobileOrTablet = activeViewport !== 'desktop';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-mobile-view', activeViewport);
    document.documentElement.setAttribute('data-viewport-query', viewQuery);
  }, [activeViewport, viewQuery]);

  const setViewQuery = useCallback((nextView: MobileViewQuery) => {
    setViewQueryState(nextView);
    const params = new URLSearchParams(window.location.search);
    params.delete('mobileView');
    if (nextView === 'auto') {
      params.delete('view');
    } else {
      params.set('view', nextView);
    }
    const qs = params.toString();
    const nextUrl = window.location.pathname + (qs ? `?${qs}` : '');
    window.history.replaceState(null, '', nextUrl);
  }, []);

  return {
    viewQuery,
    setViewQuery,
    detectedViewport,
    activeViewport,
    isCompactMobile,
    isMobileOrTablet,
  };
}

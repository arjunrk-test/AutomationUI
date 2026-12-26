import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { PageId } from '../components/Sidebar';

export const VALID_PAGES: PageId[] = [
  'dashboard',
  'test-cases',
  'utilities',
  'api-flows',
  'comparison-tools',
  'file-uploads',
  'test-suites',
  'browser-config',
  'test-execution',
  'execution-history',
  'reports',
  'jenkins',
  'ai-agents',
  'mcp-servers',
  'project-settings',
  'help',
  'godmode',
];

export function pageToPath(page: PageId, params?: Record<string, string | undefined>): string {
  const base = page === 'dashboard' ? '/dashboard' : `/${page}`;
  if (!params) return base;

  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== '') {
      sp.set(key, val);
    }
  }
  const queryString = sp.toString();
  return queryString ? `${base}?${queryString}` : base;
}

export function pathToPage(pathname: string): { page: PageId; isKnown: boolean } {
  const clean = pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (!clean || clean === 'dashboard') {
    return { page: 'dashboard', isKnown: true };
  }
  if (clean === 'god-mode' || clean === 'godmode') {
    return { page: 'godmode', isKnown: true };
  }
  if (VALID_PAGES.includes(clean as PageId)) {
    return { page: clean as PageId, isKnown: true };
  }
  return { page: 'dashboard', isKnown: false };
}

export interface NavigateOptions {
  replace?: boolean;
  params?: Record<string, string | undefined>;
}

export interface RouterContextType {
  currentPage: PageId;
  pathname: string;
  searchParams: URLSearchParams;
  navigate: (target: PageId | string, options?: NavigateOptions) => void;
  setSearchParam: (key: string, value: string | null | undefined, replace?: boolean) => void;
}

const RouterContext = createContext<RouterContextType | undefined>(undefined);

export const RouterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [searchParams, setSearchParams] = useState<URLSearchParams>(
    () => new URLSearchParams(window.location.search)
  );

  const parsed = pathToPage(pathname);
  const currentPage = parsed.page;

  // Handle URL synchronization on mount (e.g. unknown route fallback or root route)
  useEffect(() => {
    const current = pathToPage(window.location.pathname);
    if (!current.isKnown && window.location.pathname !== '/') {
      // Normalize unknown route to /dashboard without breaking history
      window.history.replaceState(null, '', '/dashboard' + window.location.search);
      setPathname('/dashboard');
    } else if (window.location.pathname === '/') {
      // Keep root or normalize to /dashboard for consistency
      window.history.replaceState(null, '', '/dashboard' + window.location.search);
      setPathname('/dashboard');
    }
  }, []);

  // Listen to browser Back/Forward (popstate)
  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname);
      setSearchParams(new URLSearchParams(window.location.search));
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((target: PageId | string, options?: NavigateOptions) => {
    let targetUrl: string;

    if (VALID_PAGES.includes(target as PageId)) {
      targetUrl = pageToPath(target as PageId, options?.params);
    } else {
      targetUrl = target as string;
      if (options?.params) {
        const urlObj = new URL(targetUrl, window.location.origin);
        for (const [k, v] of Object.entries(options.params)) {
          if (v !== undefined && v !== null && v !== '') {
            urlObj.searchParams.set(k, v);
          } else {
            urlObj.searchParams.delete(k);
          }
        }
        targetUrl = urlObj.pathname + (urlObj.search ? urlObj.search : '');
      }
    }

    if (options?.replace) {
      window.history.replaceState(null, '', targetUrl);
    } else {
      window.history.pushState(null, '', targetUrl);
    }

    const nextPath = targetUrl.split('?')[0];
    const nextSearch = targetUrl.includes('?') ? targetUrl.split('?')[1] : '';
    setPathname(nextPath);
    setSearchParams(new URLSearchParams(nextSearch));
  }, []);

  const setSearchParam = useCallback((key: string, value: string | null | undefined, replace = true) => {
    const currentUrl = new URL(window.location.href);
    if (value !== undefined && value !== null && value !== '') {
      currentUrl.searchParams.set(key, value);
    } else {
      currentUrl.searchParams.delete(key);
    }

    const newUrl = currentUrl.pathname + (currentUrl.search ? currentUrl.search : '');
    if (replace) {
      window.history.replaceState(null, '', newUrl);
    } else {
      window.history.pushState(null, '', newUrl);
    }

    setSearchParams(new URLSearchParams(currentUrl.search));
  }, []);

  return (
    <RouterContext.Provider
      value={{
        currentPage,
        pathname,
        searchParams,
        navigate,
        setSearchParam,
      }}
    >
      {children}
    </RouterContext.Provider>
  );
};

export function useRouter(): RouterContextType {
  const context = useContext(RouterContext);
  if (!context) {
    throw new Error('useRouter must be used within a RouterProvider');
  }
  return context;
}

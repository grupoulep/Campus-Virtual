/**
 * Resolves backend API URLs so the app works seamlessly in full-stack mode (relative /api/*),
 * on GitHub Pages with a build-time VITE_API_BASE_URL, or with an admin-configured runtime URL.
 */

export const DEFAULT_CLOUD_RUN_API_URL =
  'https://ais-pre-o4bkqk5nu24hwubsssq4hq-582520961682.us-east1.run.app';

const RUNTIME_API_STORAGE_KEY = 'ulep_campus_api_base_v1';

function isBlockedPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === '169.254.169.254' || host === 'metadata.google.internal') return true;
  if (/^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) {
    return true;
  }
  return false;
}

export function normalizeApiBaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 240) return '';
  try {
    const parsed = new URL(trimmed);
    const isLocal =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]';
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
      return '';
    }
    if (parsed.username || parsed.password) {
      return '';
    }
    if (!isLocal && isBlockedPrivateHost(parsed.hostname)) {
      return '';
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function isStaticHostingEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return (
    host.endsWith('.github.io') ||
    host === 'fundacionulep.fun' ||
    host === 'www.fundacionulep.fun'
  );
}

const BUILD_API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL ?? '');

function readCachedRuntimeApiBase(): string {
  if (typeof window === 'undefined') return '';
  try {
    return normalizeApiBaseUrl(window.localStorage.getItem(RUNTIME_API_STORAGE_KEY) ?? '');
  } catch {
    return '';
  }
}

let runtimeApiBaseUrl = readCachedRuntimeApiBase();

export function getRuntimeApiBaseUrl(): string {
  return runtimeApiBaseUrl;
}

export function setRuntimeApiBaseUrl(rawUrl: string): string {
  const normalized = normalizeApiBaseUrl(rawUrl);
  runtimeApiBaseUrl = normalized;
  if (typeof window !== 'undefined') {
    try {
      if (normalized) {
        window.localStorage.setItem(RUNTIME_API_STORAGE_KEY, normalized);
      } else {
        window.localStorage.removeItem(RUNTIME_API_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota or privacy mode errors
    }
  }
  return normalized;
}

export type ApiConnectionSource = 'runtime' | 'env' | 'default_cloud_run' | 'same_origin';

export function getApiConnectionInfo(): { baseUrl: string; source: ApiConnectionSource } {
  // On full-stack hosts (AI Studio dev/preview, Cloud Run, localhost), the Express API is
  // running on this exact origin — never hijack /api/* with a stale remote URL cached for GitHub Pages.
  if (!isStaticHostingEnvironment()) {
    return { baseUrl: '', source: 'same_origin' };
  }

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  if (runtimeApiBaseUrl && runtimeApiBaseUrl !== currentOrigin) {
    return { baseUrl: runtimeApiBaseUrl, source: 'runtime' };
  }

  if (BUILD_API_BASE_URL && BUILD_API_BASE_URL !== currentOrigin) {
    return { baseUrl: BUILD_API_BASE_URL, source: 'env' };
  }

  return { baseUrl: DEFAULT_CLOUD_RUN_API_URL, source: 'default_cloud_run' };
}

export function getApiBaseUrl(): string {
  return getApiConnectionInfo().baseUrl;
}

export function resolveApiUrl(apiPath: string): string {
  const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const baseUrl = getApiBaseUrl();
  return baseUrl ? `${baseUrl}${normalizedPath}` : normalizedPath;
}

export function resolveUploadedAssetUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed.startsWith('/assets/uploads/')) return trimmed;
  const baseUrl = getApiBaseUrl();
  return baseUrl ? `${baseUrl}${trimmed}` : trimmed;
}

export function isJsonResponse(response: Response): boolean {
  const contentType = response.headers.get('content-type') || '';
  return contentType.toLowerCase().includes('application/json');
}

export async function testApiConnection(
  candidateUrl: string
): Promise<{ ok: boolean; normalizedUrl: string; latencyMs: number; detail: string }> {
  const normalizedUrl = normalizeApiBaseUrl(candidateUrl);
  if (!normalizedUrl) {
    return {
      ok: false,
      normalizedUrl: '',
      latencyMs: 0,
      detail: 'Ingresa una URL HTTPS válida (por ejemplo: https://tu-servidor.run.app).',
    };
  }

  const start = Date.now();
  try {
    const healthRes = await fetch(`${normalizedUrl}/api/health`, {
      method: 'GET',
      cache: 'no-store',
    });
    const latencyMs = Math.max(1, Date.now() - start);
    if (healthRes.ok && isJsonResponse(healthRes)) {
      return {
        ok: true,
        normalizedUrl,
        latencyMs,
        detail: `API conectada correctamente (${latencyMs} ms).`,
      };
    }

    // Fallback check for servers that only expose /api/client-meta
    const metaRes = await fetch(`${normalizedUrl}/api/client-meta`, {
      method: 'GET',
      cache: 'no-store',
    });
    const metaLatency = Math.max(1, Date.now() - start);
    if (metaRes.ok && isJsonResponse(metaRes)) {
      return {
        ok: true,
        normalizedUrl,
        latencyMs: metaLatency,
        detail: `API conectada correctamente (${metaLatency} ms).`,
      };
    }

    return {
      ok: false,
      normalizedUrl,
      latencyMs: metaLatency,
      detail:
        metaRes.status === 404
          ? 'El servidor respondió 404. Verifica que el backend Express esté publicado y activo en esa URL.'
          : `El servidor respondió HTTP ${metaRes.status}.`,
    };
  } catch {
    return {
      ok: false,
      normalizedUrl,
      latencyMs: Math.max(1, Date.now() - start),
      detail:
        'No se pudo conectar con esa URL (servidor apagado, sin CORS habilitado o sin conexión).',
    };
  }
}

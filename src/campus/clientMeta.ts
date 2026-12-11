import { isJsonResponse, resolveApiUrl } from './apiBase';

export interface ClientAuditMeta {
  ipAddress: string;
  deviceInfo: string;
}

let cachedIp: string | null = null;
let ipFetchPromise: Promise<string> | null = null;

function detectBrowser(ua: string): string {
  if (/Edg\//.test(ua)) return 'Microsoft Edge';
  if (/OPR\/|Opera/.test(ua)) return 'Opera';
  if (/Firefox\//.test(ua)) return 'Mozilla Firefox';
  if (/Chrome\//.test(ua) && !/Edg\//.test(ua)) return 'Google Chrome';
  if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) return 'Safari';
  return 'Navegador web';
}

function detectOS(ua: string): string {
  if (/Windows NT 10\.0/.test(ua)) return 'Windows 10/11';
  if (/Windows NT/.test(ua)) return 'Windows';
  if (/Mac OS X/.test(ua)) return 'macOS';
  if (/Android/.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/.test(ua)) return 'iOS';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Sistema desconocido';
}

export function getLocalDeviceInfo(): string {
  if (typeof navigator === 'undefined') return 'Equipo servidor';
  const ua = navigator.userAgent || '';
  const os = detectOS(ua);
  const browser = detectBrowser(ua);
  const formFactor = /Mobi|Android|iPhone|iPad/i.test(ua) ? 'Móvil/Tablet' : 'Ordenador';
  const screenRes =
    typeof window !== 'undefined' && window.screen
      ? `${window.screen.width}x${window.screen.height}`
      : '';
  const lang = navigator.language ? ` · ${navigator.language}` : '';
  return `${formFactor} · ${os} · ${browser}${screenRes ? ` (${screenRes})` : ''}${lang}`.slice(
    0,
    255
  );
}

async function resolveClientIp(): Promise<string> {
  if (cachedIp) return cachedIp;
  if (!ipFetchPromise) {
    ipFetchPromise = fetch(resolveApiUrl('/api/client-meta'))
      .then(async (res) => {
        if (!res.ok || !isJsonResponse(res)) throw new Error('meta_unavailable');
        const data = (await res.json()) as { ipAddress?: string };
        const ip = (data.ipAddress || '').trim();
        cachedIp = ip || '127.0.0.1';
        return cachedIp;
      })
      .catch(() => {
        cachedIp = '127.0.0.1 (local)';
        return cachedIp;
      });
  }
  return ipFetchPromise;
}

export async function collectClientAuditMeta(): Promise<ClientAuditMeta> {
  const ipAddress = await resolveClientIp();
  return {
    ipAddress: ipAddress.slice(0, 80),
    deviceInfo: getLocalDeviceInfo(),
  };
}

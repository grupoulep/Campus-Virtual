/**
 * Forces HTTPS on all public (non-local) hosts while preserving path, query, and hash.
 */
export function enforceHttps(): void {
  if (typeof window === 'undefined') return;
  const { protocol, hostname, port, pathname, search, hash } = window.location;
  const isLocalHost =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]' ||
    hostname === '0.0.0.0' ||
    /^192\.168\./.test(hostname) ||
    /^10\./.test(hostname) ||
    hostname.endsWith('.local');

  if (protocol === 'http:' && !isLocalHost) {
    const portPart = port && port !== '80' && port !== '443' ? `:${port}` : '';
    window.location.replace(`https://${hostname}${portPart}${pathname}${search}${hash}`);
  }
}

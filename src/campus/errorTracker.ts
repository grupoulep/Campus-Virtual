export type PlatformErrorCategory = 'upload' | 'firestore' | 'sql' | 'auth' | 'runtime';

export interface PlatformErrorEntry {
  id: string;
  code: string;
  category: PlatformErrorCategory;
  source: string;
  message: string;
  hint: string;
  path?: string;
  occurredAtIso: string;
}

const STORAGE_KEY = 'ulep_campus_platform_errors_v1';
const MAX_ERRORS = 80;

type Listener = (entries: PlatformErrorEntry[]) => void;
const listeners = new Set<Listener>();
let initializedGlobals = false;

function redactSensitive(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/(password|token|secret)\s*[:=]\s*[^\s,;}"']+/gi, '$1=[REDACTED]')
    .slice(0, 600);
}

function classifyError(
  rawMessage: string,
  categoryHint?: PlatformErrorCategory
): { code: string; category: PlatformErrorCategory; hint: string } {
  const lower = rawMessage.toLowerCase();

  if (
    categoryHint === 'upload' ||
    lower.includes('pdf') ||
    lower.includes('imagen') ||
    lower.includes('archivo') ||
    lower.includes('file') ||
    lower.includes('upload') ||
    lower.includes('enlace') ||
    lower.includes('formato')
  ) {
    if (lower.includes('pdf')) {
      return {
        code: 'ERR-UPLOAD-PDF',
        category: 'upload',
        hint: 'Verifica que el enlace o documento adjunto corresponda a un archivo en formato PDF accesible por HTTPS.',
      };
    }
    if (lower.includes('tamaño') || lower.includes('size') || lower.includes('grande') || lower.includes('payload') || lower.includes('413')) {
      return {
        code: 'ERR-UPLOAD-SIZE',
        category: 'upload',
        hint: 'El archivo o contenido excede el límite permitido. Comprímelo o reduce su peso antes de subirlo.',
      };
    }
    if (lower.includes('imagen') || lower.includes('formato')) {
      return {
        code: 'ERR-UPLOAD-FMT',
        category: 'upload',
        hint: 'Formato de archivo no compatible. Usa PDF para entregas o JPG/PNG/WEBP para imágenes.',
      };
    }
    return {
      code: 'ERR-UPLOAD-01',
      category: 'upload',
      hint: 'Revisa el archivo, la URL HTTPS y la conexión antes de intentar subirlo nuevamente.',
    };
  }

  if (
    categoryHint === 'sql' ||
    lower.includes('cloud sql') ||
    lower.includes('/api/sql') ||
    lower.includes('postgres') ||
    lower.includes('sql')
  ) {
    if (lower.includes('401') || lower.includes('403') || lower.includes('unauthorized')) {
      return {
        code: 'ERR-SQL-AUTH',
        category: 'sql',
        hint: 'La sesión expiró o la cuenta no tiene permisos docentes/administrativos para esta operación SQL.',
      };
    }
    if (lower.includes('timeout') || lower.includes('503') || lower.includes('econnrefused')) {
      return {
        code: 'ERR-SQL-CONN',
        category: 'sql',
        hint: 'No se pudo establecer comunicación con Cloud SQL. Comprueba si la instancia está activa o reintenta en unos segundos.',
      };
    }
    return {
      code: 'ERR-SQL-OP',
      category: 'sql',
      hint: 'Error al leer o sincronizar registros en PostgreSQL. Verifica los datos enviados y el estado de la conexión.',
    };
  }

  if (
    categoryHint === 'firestore' ||
    lower.includes('firestore') ||
    lower.includes('insufficient permissions') ||
    lower.includes('permission-denied')
  ) {
    if (lower.includes('permission') || lower.includes('insufficient')) {
      return {
        code: 'ERR-FS-PERM',
        category: 'firestore',
        hint: 'Las reglas de Firestore rechazaron la operación por permisos o validación de campos obligatorios.',
      };
    }
    if (lower.includes('quota')) {
      return {
        code: 'ERR-FS-QUOTA',
        category: 'firestore',
        hint: 'Se alcanzó el límite diario de cuota de Firestore.',
      };
    }
    return {
      code: 'ERR-FS-OP',
      category: 'firestore',
      hint: 'No se pudo completar la operación en Firestore. Verifica tu conexión a internet.',
    };
  }

  if (categoryHint === 'auth' || lower.includes('auth/') || lower.includes('token')) {
    return {
      code: 'ERR-AUTH-01',
      category: 'auth',
      hint: 'Vuelve a iniciar sesión para renovar las credenciales de acceso.',
    };
  }

  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('offline')) {
    return {
      code: 'ERR-NET-01',
      category: 'runtime',
      hint: 'Fallo de red detectado. Verifica la conexión a internet o el estado del servidor.',
    };
  }

  return {
    code: 'ERR-APP-01',
    category: 'runtime',
    hint: 'Error inesperado en la aplicación. Reintenta la acción o recarga la página.',
  };
}

function readStoredErrors(): PlatformErrorEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_ERRORS) as PlatformErrorEntry[];
  } catch {
    return [];
  }
}

function writeStoredErrors(entries: PlatformErrorEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ERRORS)));
  } catch {
    // Ignore storage quota errors
  }
}

function notify(entries: PlatformErrorEntry[]): void {
  listeners.forEach((fn) => {
    try {
      fn(entries);
    } catch {
      // Ignore listener errors
    }
  });
}

export function listPlatformErrors(): PlatformErrorEntry[] {
  return readStoredErrors();
}

export function clearPlatformErrors(): void {
  writeStoredErrors([]);
  notify([]);
}

export function subscribePlatformErrors(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function reportPlatformError(params: {
  source: string;
  message: string;
  category?: PlatformErrorCategory;
  path?: string;
}): PlatformErrorEntry {
  const cleanMessage = redactSensitive(params.message || 'Error desconocido');
  const classified = classifyError(cleanMessage, params.category);
  const entry: PlatformErrorEntry = {
    id: `err-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    code: classified.code,
    category: classified.category,
    source: params.source.slice(0, 120),
    message: cleanMessage,
    hint: classified.hint,
    path: params.path ? params.path.slice(0, 180) : undefined,
    occurredAtIso: new Date().toISOString(),
  };

  const current = readStoredErrors();
  // Deduplicate rapid identical errors within 3 seconds
  const last = current[0];
  if (
    last &&
    last.code === entry.code &&
    last.message === entry.message &&
    last.source === entry.source &&
    Date.now() - new Date(last.occurredAtIso).getTime() < 3000
  ) {
    return last;
  }

  const next = [entry, ...current].slice(0, MAX_ERRORS);
  writeStoredErrors(next);
  notify(next);
  return entry;
}

export function initGlobalPlatformErrorTracking(): void {
  if (initializedGlobals || typeof window === 'undefined') return;
  initializedGlobals = true;

  window.addEventListener('error', (event) => {
    const msg = event.message || (event.error instanceof Error ? event.error.message : '');
    if (!msg || msg.toLowerCase().includes('resizeobserver') || msg.toLowerCase().includes('websocket')) {
      return;
    }
    reportPlatformError({
      source: 'Ejecución en plataforma',
      message: msg,
      category: 'runtime',
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
        ? reason
        : '';
    if (!msg || msg.toLowerCase().includes('websocket')) return;
    reportPlatformError({
      source: 'Operación asíncrona',
      message: msg,
    });
  });
}

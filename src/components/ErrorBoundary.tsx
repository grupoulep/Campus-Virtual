import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'Ocurrió un inconveniente al cargar el Campus Virtual.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed.error?.includes('Missing or insufficient permissions')) {
        friendly = 'No tienes permisos para acceder a este recurso del Campus Virtual.';
      } else if (parsed.error?.includes('Quota exceeded')) {
        friendly = 'Se alcanzó temporalmente el límite diario de consultas. Intenta nuevamente mañana.';
      }
    } catch {
      if (error.message) {
        friendly = 'Ocurrió un error inesperado en la interfaz. Puedes recargar para continuar.';
      }
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Campus ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-xl border border-slate-200 p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-blue-950">Aviso del Campus Virtual</h1>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Recargar campus
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

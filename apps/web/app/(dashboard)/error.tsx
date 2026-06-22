'use client';

import { useEffect } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function DashboardError({ error, reset }: ErrorProps) {
  const router = useRouter();

  useEffect(() => {
    console.error('[DashboardError]', error);
  }, [error]);

  return (
    <div className="flex flex-col items-center justify-center min-h-full px-4 py-16 bg-gray-50">
      <div className="flex flex-col items-center gap-6 max-w-md w-full text-center">

        <div className="flex items-center justify-center w-16 h-16 rounded-full bg-red-50">
          <AlertTriangle className="w-8 h-8 text-red-500" />
        </div>

        <div className="flex flex-col gap-2">
          <h1 className="text-xl font-semibold text-gray-900">
            Algo deu errado
          </h1>
          <p className="text-sm text-gray-500 leading-relaxed">
            Ocorreu um erro inesperado ao carregar esta página. Você pode tentar
            novamente ou voltar ao início.
          </p>
          {error.digest && (
            <p className="text-xs text-gray-400 font-mono mt-1">
              Código: {error.digest}
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <button
            onClick={reset}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md text-sm font-medium text-white bg-[#0066ff] hover:bg-[#0052cc] transition-colors focus:outline-none focus:ring-2 focus:ring-[#0066ff]/50 focus:ring-offset-2"
          >
            <RefreshCw className="w-4 h-4" />
            Tentar novamente
          </button>
          <button
            onClick={() => router.push('/')}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md text-sm font-medium text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-300 focus:ring-offset-2"
          >
            <Home className="w-4 h-4" />
            Voltar ao início
          </button>
        </div>

      </div>
    </div>
  );
}

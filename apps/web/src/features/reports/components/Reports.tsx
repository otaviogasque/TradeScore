'use client';

import { useEffect } from 'react';
import { User } from '@/types';
import { useReports } from '@/features/reports/hooks/useReports';
import { BarChart2, ExternalLink, PlugZap } from 'lucide-react';

interface ReportsProps {
    currentUser: User;
}

function BiPlaceholder() {
    return (
        <div className="flex flex-col items-center justify-center py-24 px-6 text-center bg-white rounded-lg border-2 border-dashed border-gray-200">
            <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mb-4">
                <PlugZap className="w-8 h-8 text-blue-500" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">Integração com BI pendente</h2>
            <p className="text-sm text-gray-500 max-w-md mb-6">
                Quando a URL do sistema de BI estiver disponível, configure a variável de ambiente abaixo
                e o painel será exibido automaticamente aqui.
            </p>
            <div className="bg-gray-50 border border-gray-200 rounded-lg px-5 py-3 text-left w-full max-w-md">
                <p className="text-xs text-gray-400 mb-1 font-mono">apps/api/.env (servidor — nunca exposto ao navegador)</p>
                <code className="text-sm text-gray-700 font-mono block">
                    BI_URL=https://seu-bi.empresa.com/embed/dashboard<br />
                    BI_EMBED_TYPE=iframe
                    <span className="text-gray-400"> # ou "link"</span>
                </code>
            </div>
            <p className="text-xs text-gray-400 mt-4">
                Tipos suportados: <strong>iframe</strong> (embed inline) · <strong>link</strong> (abre em nova aba)
            </p>
        </div>
    );
}

function BiEmbed({ url, embedType }: { url: string; embedType: 'iframe' | 'link' }) {
    if (embedType === 'link') {
        return (
            <div className="flex flex-col items-center justify-center py-24 bg-white rounded-lg border border-gray-200 gap-4">
                <BarChart2 className="w-10 h-10 text-blue-500" />
                <p className="text-gray-700 font-medium">Dashboard BI configurado</p>
                <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition-colors"
                >
                    <ExternalLink className="w-4 h-4" />
                    Abrir Dashboard BI
                </a>
            </div>
        );
    }

    return (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden" style={{ height: '75vh' }}>
            <iframe
                src={url}
                className="w-full h-full border-0"
                title="Dashboard BI"
                allowFullScreen
            />
        </div>
    );
}

export function Reports({ currentUser }: ReportsProps) {
    const { biConfig, fetchBiConfig } = useReports();

    useEffect(() => {
        if (currentUser.role === 'operador') return;
        fetchBiConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    if (currentUser.role === 'operador') {
        return (
            <div className="flex items-center justify-center h-64 text-gray-500">
                Sem permissão para acessar relatórios.
            </div>
        );
    }

    return (
        <div className="p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-1">
                <div className="flex items-center gap-3">
                    <BarChart2 className="w-6 h-6 text-blue-600" />
                    <h1 className="text-2xl font-bold text-gray-900">Relatórios e Análises</h1>
                </div>
                <p className="text-sm text-gray-500 ml-9">Dashboard de Business Intelligence</p>
            </div>

            {biConfig?.url ? <BiEmbed url={biConfig.url} embedType={biConfig.embedType} /> : <BiPlaceholder />}
        </div>
    );
}

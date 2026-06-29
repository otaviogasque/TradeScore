'use client';

import { useState, useRef } from 'react';
import { Upload, Download, X, CheckCircle, AlertCircle, Info } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { debtorsService } from '@/features/debtors/services/debtors.service';

interface ImportResult {
    created: number;
    skipped: number;
    errors: { row: number; reason: string }[];
}

interface Props {
    onClose: () => void;
    onSuccess: () => void;
}

const TEMPLATE_HEADERS = [
    'nome', 'cpf_cnpj', 'email', 'telefone', 'ddi',
    'endereco', 'cidade', 'estado', 'cep', 'pais',
    'profissao', 'produto', 'etiqueta', 'vendedor', 'observacoes',
    'status', 'valor_divida', 'data_divida',
    'valor_compra_original', 'data_compra', 'metodo_pagamento',
    'parcelas_originais', 'valor_parcela', 'data_inicio_inadimplencia',
    'parcelas_pagas', 'juros_acumulados', 'multas',
];

const EXAMPLE_ROWS = [
    [
        'João da Silva', '12345678901', 'joao@email.com', '11999990000', '55',
        'Rua A 123', 'São Paulo', 'SP', '01001000', 'Brasil',
        'Professor', 'Curso Online', 'prioritario', 'Carlos', 'Cliente antigo',
        'ativo', '1500.00', '2024-01-15',
        '2000.00', '2023-06-01', 'boleto',
        '12', '166.67', '2024-01-15',
        '0', '120.00', '50.00',
    ],
];

function downloadTemplate() {
    const rows = [TEMPLATE_HEADERS, ...EXAMPLE_ROWS];
    const csv = rows.map(r => r.join(',')).join('\n');
    const bom = '﻿';
    const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template_importacao_inadimplentes.csv';
    a.click();
    URL.revokeObjectURL(url);
}

export function DebtorImportModal({ onClose, onSuccess }: Props) {
    const [file, setFile] = useState<File | null>(null);
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<ImportResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const ext = f.name.split('.').pop()?.toLowerCase();
        if (!['csv', 'xlsx', 'xls'].includes(ext ?? '')) {
            setError('Apenas arquivos CSV ou Excel (.xlsx, .xls) são aceitos.');
            return;
        }
        setFile(f);
        setError(null);
        setResult(null);
    };

    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        const f = e.dataTransfer.files[0];
        if (f) {
            const fakeEvent = { target: { files: [f] } } as any;
            handleFileChange(fakeEvent);
        }
    };

    const handleImport = async () => {
        if (!file) return;
        setLoading(true);
        setError(null);
        try {
            const res = await debtorsService.importCSV(file);
            setResult(res);
            if (res.created > 0) onSuccess();
        } catch (err: any) {
            setError(err?.message ?? 'Erro ao importar arquivo.');
        } finally {
            setLoading(false);
        }
    };

    const hasResult = result !== null;

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg">
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-gray-200">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                            <Upload className="w-5 h-5 text-blue-600" />
                        </div>
                        <div>
                            <h2 className="text-lg font-semibold text-gray-900">Importar Inadimplentes</h2>
                            <p className="text-sm text-gray-500">CSV ou Excel (.xlsx)</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-6 space-y-4">
                    {/* Template download */}
                    <div className="flex items-center gap-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
                        <Info className="w-4 h-4 text-blue-500 flex-shrink-0" />
                        <p className="text-sm text-blue-700 flex-1">
                            Use o modelo de planilha para garantir o formato correto.
                        </p>
                        <button
                            onClick={downloadTemplate}
                            className="flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
                        >
                            <Download className="w-4 h-4" />
                            Baixar modelo
                        </button>
                    </div>

                    {/* Drop zone */}
                    {!hasResult && (
                        <div
                            className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
                                file
                                    ? 'border-green-400 bg-green-50'
                                    : 'border-gray-300 bg-gray-50 hover:border-blue-400 hover:bg-blue-50'
                            }`}
                            onClick={() => inputRef.current?.click()}
                            onDrop={handleDrop}
                            onDragOver={e => e.preventDefault()}
                        >
                            <input
                                ref={inputRef}
                                type="file"
                                accept=".csv,.xlsx,.xls"
                                className="hidden"
                                onChange={handleFileChange}
                            />
                            {file ? (
                                <div className="flex flex-col items-center gap-2">
                                    <CheckCircle className="w-8 h-8 text-green-500" />
                                    <p className="font-medium text-green-700">{file.name}</p>
                                    <p className="text-sm text-green-600">
                                        {(file.size / 1024).toFixed(1)} KB — clique para trocar
                                    </p>
                                </div>
                            ) : (
                                <div className="flex flex-col items-center gap-2">
                                    <Upload className="w-8 h-8 text-gray-400" />
                                    <p className="font-medium text-gray-600">
                                        Arraste o arquivo aqui ou clique para selecionar
                                    </p>
                                    <p className="text-sm text-gray-400">CSV, XLSX ou XLS — máx. 5 MB</p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Error */}
                    {error && (
                        <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                            <AlertCircle className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0" />
                            <p className="text-sm text-red-700">{error}</p>
                        </div>
                    )}

                    {/* Result */}
                    {result && (
                        <div className="space-y-3">
                            <div className="grid grid-cols-3 gap-3">
                                <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-center">
                                    <p className="text-2xl font-bold text-green-600">{result.created}</p>
                                    <p className="text-xs text-green-700 mt-0.5">Criados</p>
                                </div>
                                <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-center">
                                    <p className="text-2xl font-bold text-yellow-600">{result.skipped}</p>
                                    <p className="text-xs text-yellow-700 mt-0.5">Ignorados¹</p>
                                </div>
                                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-center">
                                    <p className="text-2xl font-bold text-red-600">{result.errors.length}</p>
                                    <p className="text-xs text-red-700 mt-0.5">Erros</p>
                                </div>
                            </div>
                            {result.skipped > 0 && (
                                <p className="text-xs text-gray-500">¹ CPF/CNPJ já cadastrado no sistema</p>
                            )}
                            {result.errors.length > 0 && (
                                <div className="max-h-36 overflow-y-auto border border-red-200 rounded-lg divide-y divide-red-100">
                                    {result.errors.map((e, i) => (
                                        <div key={i} className="flex gap-2 px-3 py-2 text-sm">
                                            <span className="text-gray-400 font-mono w-14 flex-shrink-0">Linha {e.row}</span>
                                            <span className="text-red-700">{e.reason}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-200">
                    <Button variant="outline" size="md" onClick={onClose}>
                        {hasResult ? 'Fechar' : 'Cancelar'}
                    </Button>
                    {!hasResult && (
                        <Button
                            variant="primary"
                            size="md"
                            icon={Upload}
                            onClick={handleImport}
                            disabled={!file || loading}
                        >
                            {loading ? 'Importando...' : 'Importar'}
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
}

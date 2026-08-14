'use client';

import { useState, useRef } from 'react';
import { Upload, Download, X, CheckCircle, AlertCircle, Info } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { customersService } from '@/features/customers/services/customers.service';

interface ImportResult {
    created: number;
    skipped: number;
    errors: { row: number; reason: string }[];
}

interface Props {
    onClose: () => void;
    onSuccess: () => void;
}

function downloadTemplate() {
    const a = document.createElement('a');
    a.href = '/template_inadimplentes (1).xlsx';
    a.download = 'template_inadimplentes.xlsx';
    a.click();
}

export function CustomerImportModal({ onClose, onSuccess }: Props) {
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
            const res = await customersService.importCSV(file);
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
            <div className="bg-white rounded-sm shadow-2xl w-full max-w-lg">
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-light-400">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-brand/10 rounded-sm flex items-center justify-center">
                            <Upload className="w-5 h-5 text-brand" />
                        </div>
                        <div>
                            <h2 className="text-title-md text-text-primary">Importar Inadimplentes</h2>
                            <p className="text-body-md text-text-secondary">CSV ou Excel (.xlsx)</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-text-secondary hover:text-text-secondary transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-6 space-y-4">
                    {/* Template download */}
                    <div className="flex items-center gap-3 p-3 bg-brand/10 rounded-sm border border-brand">
                        <Info className="w-4 h-4 text-brand flex-shrink-0" />
                        <p className="text-body-md text-brand flex-1">
                            Use o modelo de planilha para garantir o formato correto.
                        </p>
                        <button
                            onClick={downloadTemplate}
                            className="flex items-center gap-1.5 text-body-md text-brand hover:text-brand whitespace-nowrap"
                        >
                            <Download className="w-4 h-4" />
                            Baixar modelo
                        </button>
                    </div>

                    {/* Drop zone */}
                    {!hasResult && (
                        <div
                            className={`border-2 border-dashed rounded-sm p-8 text-center cursor-pointer transition-colors ${
                                file
                                    ? 'border-status-green bg-status-green/10'
                                    : 'border-light-400 bg-light-200 hover:border-brand hover:bg-brand/10'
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
                                    <CheckCircle className="w-8 h-8 text-status-green" />
                                    <p className=" text-status-green">{file.name}</p>
                                    <p className="text-body-md text-status-green">
                                        {(file.size / 1024).toFixed(1)} KB — clique para trocar
                                    </p>
                                </div>
                            ) : (
                                <div className="flex flex-col items-center gap-2">
                                    <Upload className="w-8 h-8 text-text-secondary" />
                                    <p className=" text-text-secondary">
                                        Arraste o arquivo aqui ou clique para selecionar
                                    </p>
                                    <p className="text-body-md text-text-secondary">CSV, XLSX ou XLS — máx. 5 MB</p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Error */}
                    {error && (
                        <div className="flex items-start gap-2 p-3 bg-status-red/10 border border-status-red rounded-sm">
                            <AlertCircle className="w-4 h-4 text-status-red mt-0.5 flex-shrink-0" />
                            <p className="text-body-md text-status-red">{error}</p>
                        </div>
                    )}

                    {/* Result */}
                    {result && (
                        <div className="space-y-3">
                            <div className="grid grid-cols-3 gap-3">
                                <div className="p-3 bg-status-green/10 border border-status-green rounded-sm text-center">
                                    <p className="text-title-lg text-status-green">{result.created}</p>
                                    <p className="text-caption text-status-green mt-0.5">Criados</p>
                                </div>
                                <div className="p-3 bg-status-orange/10 border border-status-orange rounded-sm text-center">
                                    <p className="text-title-lg text-status-orange">{result.skipped}</p>
                                    <p className="text-caption text-status-orange mt-0.5">Ignorados¹</p>
                                </div>
                                <div className="p-3 bg-status-red/10 border border-status-red rounded-sm text-center">
                                    <p className="text-title-lg text-status-red">{result.errors.length}</p>
                                    <p className="text-caption text-status-red mt-0.5">Erros</p>
                                </div>
                            </div>
                            {result.skipped > 0 && (
                                <p className="text-caption text-text-secondary">¹ CPF/CNPJ já cadastrado no sistema</p>
                            )}
                            {result.errors.length > 0 && (
                                <div className="max-h-36 overflow-y-auto border border-status-red rounded-sm divide-y divide-status-red/30">
                                    {result.errors.map((e, i) => (
                                        <div key={i} className="flex gap-2 px-3 py-2 text-body-md">
                                            <span className="text-text-secondary font-mono w-14 flex-shrink-0">Linha {e.row}</span>
                                            <span className="text-status-red">{e.reason}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="flex justify-end gap-3 px-6 py-4 border-t border-light-400">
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

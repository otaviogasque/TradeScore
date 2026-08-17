'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface GuiaNovaSecaoModalProps {
    /// Grupos do índice que existem hoje, para a seção nascer dentro de um deles.
    grupos: string[];
    salvando: boolean;
    onFechar: () => void;
    onCriar: (titulo: string, grupo: string) => Promise<string | null>;
}

/**
 * Cria uma seção que não existe no template.
 *
 * Pede só título e grupo: a seção nasce com um parágrafo em branco e o conteúdo é
 * escrito no editor, que é onde o autor já está. Perguntar tudo de uma vez aqui
 * seria um formulário grande antes de ele ver onde o texto vai aparecer.
 */
export function GuiaNovaSecaoModal({ grupos, salvando, onFechar, onCriar }: GuiaNovaSecaoModalProps) {
    const [titulo, setTitulo] = useState('');
    const [grupo, setGrupo] = useState(grupos[grupos.length - 1] ?? '');
    const [erro, setErro] = useState('');

    const criar = async () => {
        if (titulo.trim().length < 3) {
            setErro('Dê um título com ao menos 3 caracteres.');
            return;
        }
        if (await onCriar(titulo.trim(), grupo)) onFechar();
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onMouseDown={(e) => { if (e.target === e.currentTarget && !salvando) onFechar(); }}
        >
            <div className="w-full max-w-lg rounded-sm bg-white shadow-xl">
                <div className="p-6">
                    <div className="mb-6 flex items-center justify-between">
                        <h2 className="text-text-primary">Nova seção do guia</h2>
                        <button
                            onClick={onFechar}
                            disabled={salvando}
                            className="rounded-sm p-2 text-text-secondary transition-colors hover:bg-light-200 disabled:opacity-50"
                            title="Fechar"
                        >
                            <X className="h-5 w-5" />
                        </button>
                    </div>

                    <div className="mb-4 flex flex-col gap-1">
                        <label className="text-label uppercase tracking-wide text-text-secondary" htmlFor="titulo-secao">
                            Título
                        </label>
                        <input
                            id="titulo-secao"
                            value={titulo}
                            onChange={(e) => { setTitulo(e.target.value); setErro(''); }}
                            className="w-full rounded-sm border border-light-400 px-3 py-2 text-body-md text-text-primary"
                            placeholder="Ex.: Cobrança por WhatsApp"
                            disabled={salvando}
                            autoFocus
                        />
                    </div>

                    <div className="mb-4 flex flex-col gap-1">
                        <label className="text-label uppercase tracking-wide text-text-secondary" htmlFor="grupo-secao">
                            Grupo no índice
                        </label>
                        <select
                            id="grupo-secao"
                            value={grupo}
                            onChange={(e) => setGrupo(e.target.value)}
                            className="w-full rounded-sm border border-light-400 px-3 py-2 text-body-md text-text-primary"
                            disabled={salvando}
                        >
                            {grupos.map((g) => (
                                <option key={g} value={g}>{g}</option>
                            ))}
                        </select>
                    </div>

                    <p className={`mb-6 text-caption ${erro ? 'text-status-red' : 'text-text-secondary'}`}>
                        {erro || 'A seção entra no fim do grupo escolhido, depois das que vêm do guia original.'}
                    </p>

                    <div className="flex justify-end gap-3">
                        <Button variant="outline" icon={X} onClick={onFechar} disabled={salvando}>
                            Cancelar
                        </Button>
                        <Button variant="primary" icon={Plus} onClick={criar} disabled={salvando}>
                            {salvando ? 'Criando...' : 'Criar e escrever'}
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}

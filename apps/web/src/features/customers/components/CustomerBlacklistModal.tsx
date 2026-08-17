'use client';

import { useState } from 'react';
import { Ban, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelTextarea } from '@/components/ui/FloatingLabelInput';

interface CustomerBlacklistModalProps {
    /// 'adicionar' pede o motivo; 'remover' só confirma e mostra o motivo atual.
    mode: 'adicionar' | 'remover';
    customerName: string;
    /// Motivo em vigor — exibido no modo 'remover' para a decisão ser informada.
    currentReason?: string | null;
    saving?: boolean;
    onClose: () => void;
    onConfirm: (reason: string) => Promise<boolean>;
}

// O backend exige 5 caracteres (BlacklistCustomerDto); validar aqui com o mesmo
// número evita o vaivém de preencher, salvar e receber 422.
const MOTIVO_MINIMO = 5;

// Quem chama renderiza este componente SÓ quando o modal está aberto. Assim o
// desmonte limpa o campo sozinho — nada de efeito zerando estado no reabrir, que
// é o que fazia o motivo de uma tentativa cancelada reaparecer no cliente
// seguinte.
export function CustomerBlacklistModal({
    mode, customerName, currentReason, saving = false, onClose, onConfirm,
}: CustomerBlacklistModalProps) {
    const [reason, setReason] = useState('');
    const [erro, setErro] = useState('');

    const adicionando = mode === 'adicionar';

    const confirmar = async () => {
        if (adicionando && reason.trim().length < MOTIVO_MINIMO) {
            setErro(`Descreva o motivo com pelo menos ${MOTIVO_MINIMO} caracteres.`);
            return;
        }
        const ok = await onConfirm(reason.trim());
        if (ok) onClose();
    };

    return (
        <div
            className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
            onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) onClose(); }}
        >
            <div className="bg-white rounded-sm shadow-xl max-w-lg w-full">
                <div className="p-6">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-text-primary">
                            {adicionando ? 'Adicionar à Blacklist' : 'Remover da Blacklist'}
                        </h2>
                        <button
                            onClick={onClose}
                            disabled={saving}
                            className="p-2 text-text-secondary hover:bg-light-200 rounded-sm transition-colors disabled:opacity-50"
                            title="Fechar"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <p className="text-text-primary mb-4">
                        {adicionando ? (
                            <>Você vai colocar <strong>{customerName}</strong> na blacklist.</>
                        ) : (
                            <>Você vai liberar <strong>{customerName}</strong> para cobrança novamente.</>
                        )}
                    </p>

                    {adicionando ? (
                        <>
                            {/* Diz exatamente o que para de funcionar. A versão vaga
                                ("o cliente ficará bloqueado") obrigava a testar para
                                descobrir o alcance da marca. */}
                            <div className="bg-status-red/10 border border-status-red rounded-sm p-4 mb-6">
                                <p className="text-black text-body-md mb-2">
                                    Enquanto estiver na blacklist, o sistema vai <strong>recusar</strong>:
                                </p>
                                <ul className="text-black text-body-md list-disc pl-5 space-y-1">
                                    <li>registrar nova negociação</li>
                                    <li>emitir cobrança (Pix, boleto, cartão ou manual)</li>
                                    <li>gerar link de pagamento</li>
                                    <li>cobrar as parcelas automáticas de cartão recorrente</li>
                                </ul>
                                <p className="text-black text-body-md mt-2">
                                    As negociações e cobranças que já existem <strong>não</strong> são
                                    canceladas, e o aluno continua conseguindo pagar um link já enviado.
                                    Só Gestor, Administrador e Dev podem marcar ou desmarcar.
                                </p>
                            </div>

                            <div className="mb-2">
                                <FloatingLabelTextarea
                                    label="Motivo da blacklist"
                                    value={reason}
                                    onChange={(e) => { setReason(e.target.value); setErro(''); }}
                                    required
                                    rows={3}
                                    placeholder="Ex.: falecimento confirmado pela família; cobrança suspensa por ação judicial"
                                    disabled={saving}
                                />
                            </div>
                            <p className={`text-caption mb-6 ${erro ? 'text-status-red' : 'text-text-secondary'}`}>
                                {erro || 'Fica registrado com seu nome e a data. Quem for revisar depois lê este texto.'}
                            </p>
                        </>
                    ) : (
                        <>
                            {currentReason && (
                                <div className="bg-light-200 border border-light-400 rounded-sm p-4 mb-6">
                                    <p className="text-text-secondary text-label uppercase tracking-wide mb-1">
                                        Motivo registrado
                                    </p>
                                    <p className="text-text-primary text-body-md">{currentReason}</p>
                                </div>
                            )}
                            <p className="text-text-primary text-body-md mb-6">
                                Negociação, cobrança e link de pagamento voltam a funcionar para este
                                aluno, e as parcelas de cartão recorrente que ficaram pendentes serão
                                cobradas na próxima execução.
                            </p>
                        </>
                    )}

                    <div className="flex gap-3 justify-end">
                        <Button variant="outline" icon={X} onClick={onClose} disabled={saving}>
                            Cancelar
                        </Button>
                        <Button
                            variant={adicionando ? 'danger' : 'primary'}
                            icon={adicionando ? Ban : RotateCcw}
                            onClick={confirmar}
                            disabled={saving}
                        >
                            {saving
                                ? 'Salvando...'
                                : adicionando ? 'Adicionar à Blacklist' : 'Remover da Blacklist'}
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}

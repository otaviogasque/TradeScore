'use client';

// PÁGINA TEMPORÁRIA DE TESTE LOCAL — remover antes do commit.
// Renderiza o modal "Nova Dívida" real, mas sem API: mostra o payload que seria enviado.

import { useState } from 'react';
import { CustomerFinancialTitleModal } from '@/features/customers/components/CustomerFinancialTitleModal';
import { CreateFinancialTitlePayload } from '@/features/customers/services/financial-titles.service';
import { Button } from '@/components/ui/Button';

type Payload = Omit<CreateFinancialTitlePayload, 'customerId'>;

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function PreviewNovaDivida() {
    const [isOpen, setIsOpen] = useState(true);
    const [payload, setPayload] = useState<Payload | null>(null);

    const sum = payload ? payload.installments.reduce((s, i) => s + i.amount, 0) : 0;

    return (
        <div className="p-6 max-w-3xl mx-auto w-full">
            <h1 className="text-text-primary mb-2">Teste local — Nova Dívida</h1>
            <p className="text-text-secondary text-body-md mb-4">
                Nada é salvo. Ao clicar em &quot;Criar Dívida&quot;, o que seria enviado à API aparece abaixo.
            </p>
            <Button onClick={() => setIsOpen(true)}>Abrir &quot;Nova Dívida&quot;</Button>

            {payload && (
                <div className="mt-6">
                    <p className="text-body-md text-text-primary mb-2">
                        {payload.totalInstallments} parcela(s) · totalAmount enviado: {brl(payload.totalAmount ?? 0)} · soma das parcelas: {brl(sum)}
                        {Math.abs(sum - (payload.totalAmount ?? 0)) > 0.01 ? ' ❌ NÃO BATE' : ' ✅ bate'}
                    </p>
                    <table className="w-full text-body-md border border-light-400">
                        <thead><tr className="bg-light-200"><th className="p-2 text-left">#</th><th className="p-2 text-left">Vencimento</th><th className="p-2 text-left">Valor</th></tr></thead>
                        <tbody>
                            {payload.installments.map(i => (
                                <tr key={i.sequenceNumber} className="border-t border-light-400">
                                    <td className="p-2">{i.sequenceNumber}</td><td className="p-2">{i.dueDate}</td><td className="p-2">{brl(i.amount)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <CustomerFinancialTitleModal
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
                onConfirm={async (p) => { setPayload(p); return true; }}
            />
        </div>
    );
}

'use client';

import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { usersService, SyncRhResult } from '@/features/users/services/users.service';

interface SyncRhButtonProps {
    /** Recarrega a lista depois da sincronização. */
    onSynced: () => void;
}

/**
 * Dispara a sincronização com o RH (POST /users/sync-rh) sob demanda.
 *
 * A tela de Usuários lê a cópia local da tabela `users`; quem a mantém em dia é
 * o cron diário (que nunca desativa ninguém) e o login de cada pessoa. Sem este
 * botão, o único jeito de atualizar na hora era chamar a API na mão.
 */
export function SyncRhButton({ onSynced }: SyncRhButtonProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [desativar, setDesativar] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);

    const close = () => {
        if (isSyncing) return;
        setIsOpen(false);
        setDesativar(false);
    };

    const handleSync = async () => {
        setIsSyncing(true);
        try {
            const r: SyncRhResult = await usersService.syncRh(desativar);
            toast.success(
                `Sincronizado com o RH: ${r.criados} criado(s), ${r.atualizados} atualizado(s), ` +
                `${r.desativados} desativado(s), ${r.semAcesso} sem acesso ao sistema.`,
            );
            onSynced();
            setIsOpen(false);
            setDesativar(false);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Não foi possível sincronizar com o RH.');
        } finally {
            setIsSyncing(false);
        }
    };

    return (
        <>
            <Button variant="outline" icon={RefreshCw} onClick={() => setIsOpen(true)}>
                Sincronizar com RH
            </Button>
            <Modal
                isOpen={isOpen}
                onClose={close}
                title="Sincronizar usuários com o RH"
                size="sm"
                footer={
                    <div className="flex gap-3 justify-end">
                        <Button variant="outline" onClick={close} disabled={isSyncing}>Cancelar</Button>
                        <Button variant="primary" icon={RefreshCw} onClick={handleSync} loading={isSyncing} disabled={isSyncing}>
                            {isSyncing ? 'Sincronizando...' : 'Sincronizar agora'}
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4 text-body-md text-text-primary">
                    <p>
                        Atualiza nome, papel, setor e status de todos os usuários a partir do cadastro de colaboradores
                        do RH, e cria quem tem acesso ao sistema e ainda não está na lista.
                    </p>
                    <label className="flex items-start gap-2 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            className="mt-1"
                            checked={desativar}
                            onChange={(e) => setDesativar(e.target.checked)}
                            disabled={isSyncing}
                        />
                        <span>
                            Também <strong>desativar</strong> quem perdeu o acesso no RH (desligados ou fora de T&amp;D,
                            Cobrança e diretoria). Eles deixam de conseguir entrar no sistema.
                        </span>
                    </label>
                </div>
            </Modal>
        </>
    );
}

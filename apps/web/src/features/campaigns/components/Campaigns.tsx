'use client';

import { useState, useEffect } from 'react';
import { User } from '@/types';
import { Campaign, CreateCampaignPayload } from '@/features/campaigns/types/campaign.types';
import { campaignsService } from '@/features/campaigns/services/campaigns.service';
import { canCreateInModule, canDeleteInModule, canEditInModule } from '@/lib/utils/permissions';
import { formatDate } from '@/lib/utils/formatters';
import { Plus, Megaphone } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { CampaignModal } from './CampaignModal';
import { PageShell, PageBar, PageScrollCard, PageScrollArea } from '@/components/layout/PageShell';

interface CampaignsProps {
    currentUser: User;
}

function isCurrentlyActive(campaign: Campaign): boolean {
    if (!campaign.isActive) return false;
    const today = new Date().toISOString().slice(0, 10);
    return today >= campaign.startDate.slice(0, 10) && today <= campaign.endDate.slice(0, 10);
}

export function Campaigns({ currentUser }: CampaignsProps) {
    const [campaigns, setCampaigns] = useState<Campaign[]>([]);
    const [showModal, setShowModal] = useState(false);
    const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null);
    const [loadError, setLoadError] = useState(false);

    const fetchCampaigns = () => {
        campaignsService.list().then((data) => {
            setCampaigns(data);
            setLoadError(false);
        }).catch(() => setLoadError(true));
    };

    useEffect(() => { fetchCampaigns(); }, []);

    const handleCreate = () => {
        setEditingCampaign(null);
        setShowModal(true);
    };

    const handleEdit = (campaign: Campaign) => {
        setEditingCampaign(campaign);
        setShowModal(true);
    };

    const handleSave = async (payload: CreateCampaignPayload) => {
        try {
            if (editingCampaign) {
                await campaignsService.update(editingCampaign.id, payload);
                toast.success('Campanha atualizada com sucesso');
            } else {
                await campaignsService.create(payload);
                toast.success('Campanha criada com sucesso');
            }
            setShowModal(false);
            fetchCampaigns();
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Erro ao salvar campanha';
            toast.error(msg);
        }
    };

    const handleRemove = async (campaign: Campaign) => {
        if (!window.confirm(`Remover a campanha "${campaign.name}"? Negociações já criadas com ela não são afetadas.`)) return;
        try {
            await campaignsService.remove(campaign.id);
            toast.success('Campanha removida');
            fetchCampaigns();
        } catch {
            toast.error('Erro ao remover a campanha. Tente novamente.');
        }
    };

    return (
        <PageShell>
            <PageBar className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-black text-heading-xl mb-2">Campanhas</h1>
                    <p className="text-text-secondary text-body-md md:text-body-lg">
                        Condições especiais de desconto por período, aplicáveis na criação de negociações
                    </p>
                </div>
                {canCreateInModule(currentUser.role, 'campaigns') && (
                    <Button variant="primary" size="md" icon={Plus} onClick={handleCreate}>
                        Nova Campanha
                    </Button>
                )}
            </PageBar>

            {loadError && (
                <PageBar className="mb-4 px-4 py-3 rounded-sm bg-status-danger/10 border border-status-danger text-black text-body-md">
                    Não foi possível carregar as campanhas. Recarregue a página e tente novamente.
                </PageBar>
            )}

            {campaigns.length === 0 && !loadError ? (
                <PageScrollArea>
                    <EmptyState
                        icon={Megaphone}
                        title="Nenhuma campanha cadastrada"
                        description="Crie uma campanha para liberar um teto de desconto especial durante um período específico."
                    />
                </PageScrollArea>
            ) : (
                <PageScrollCard>
                        <table className="w-full text-body-md">
                            <thead>
                                <tr>
                                    <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Status</th>
                                    <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Nome</th>
                                    <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Período</th>
                                    <th className="th-sticky px-6 py-3 text-right text-text-secondary text-label-bold uppercase tracking-wider">Desconto Máximo</th>
                                    <th className="th-sticky px-6 py-3 text-right text-text-secondary text-label-bold uppercase tracking-wider w-px">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-light-400">
                                {campaigns.map((campaign) => {
                                    const active = isCurrentlyActive(campaign);
                                    return (
                                        <tr key={campaign.id} className="hover:bg-light-200">
                                            <td className="px-6 py-4">
                                                {!campaign.isActive ? (
                                                    <Badge>Desativada</Badge>
                                                ) : active ? (
                                                    <Badge variant="success">Vigente</Badge>
                                                ) : (
                                                    <Badge variant="info">Fora do período</Badge>
                                                )}
                                            </td>
                                            <td className="px-6 py-4 text-text-primary">
                                                {campaign.name}
                                                {campaign.description && <p className="text-caption text-text-secondary mt-0.5">{campaign.description}</p>}
                                            </td>
                                            <td className="px-6 py-4 text-text-secondary">
                                                {formatDate(campaign.startDate)} – {formatDate(campaign.endDate)}
                                            </td>
                                            <td className="px-6 py-4 text-right text-text-primary text-body-md-semi">
                                                {campaign.maxDiscountPercent.toFixed(2)}%
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                                                    {canEditInModule(currentUser.role, 'campaigns') && (
                                                        <button
                                                            onClick={() => handleEdit(campaign)}
                                                            className="px-3 py-2 text-brand hover:bg-brand/10 rounded-sm uppercase text-body-md transition-colors"
                                                        >
                                                            Editar
                                                        </button>
                                                    )}
                                                    {canDeleteInModule(currentUser.role, 'campaigns') && (
                                                        <button
                                                            onClick={() => handleRemove(campaign)}
                                                            className="px-3 py-2 text-black hover:bg-light-200 rounded-sm uppercase text-body-md transition-colors"
                                                        >
                                                            Remover
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                </PageScrollCard>
            )}

            <CampaignModal
                isOpen={showModal}
                editingCampaign={editingCampaign}
                onClose={() => setShowModal(false)}
                onSave={handleSave}
            />
        </PageShell>
    );
}

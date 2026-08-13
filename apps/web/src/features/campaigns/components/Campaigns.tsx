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
import { EmptyState } from '@/components/ui/EmptyState';
import { CampaignModal } from './CampaignModal';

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
        <div className="p-4 md:p-6 lg:p-8 bg-[#f5f5f5] min-h-screen">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-black text-[28px] md:text-[36px] font-bold mb-2">Campanhas</h1>
                    <p className="text-gray-600 text-sm md:text-base">
                        Condições especiais de desconto por período, aplicáveis na criação de negociações
                    </p>
                </div>
                {canCreateInModule(currentUser.role, 'campaigns') && (
                    <Button variant="primary" size="md" icon={Plus} onClick={handleCreate}>
                        Nova Campanha
                    </Button>
                )}
            </div>

            {loadError && (
                <div className="mb-4 px-4 py-3 rounded-lg bg-[#ff0000]/10 border border-[#ff0000] text-[#ff0000] text-sm">
                    Não foi possível carregar as campanhas. Recarregue a página e tente novamente.
                </div>
            )}

            {campaigns.length === 0 && !loadError ? (
                <EmptyState
                    icon={Megaphone}
                    title="Nenhuma campanha cadastrada"
                    description="Crie uma campanha para liberar um teto de desconto especial durante um período específico."
                />
            ) : (
                <div className="bg-white rounded-lg border-2 border-gray-300 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-white border-b border-gray-200">
                                <tr>
                                    <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Status</th>
                                    <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Nome</th>
                                    <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Período</th>
                                    <th className="px-6 py-3 text-right text-[#808080] text-[10px] font-bold uppercase tracking-wider">Desconto Máximo</th>
                                    <th className="px-6 py-3 text-right text-[#808080] text-[10px] font-bold uppercase tracking-wider w-px">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                                {campaigns.map((campaign) => {
                                    const active = isCurrentlyActive(campaign);
                                    return (
                                        <tr key={campaign.id} className="hover:bg-gray-50">
                                            <td className="px-6 py-4">
                                                {!campaign.isActive ? (
                                                    <span className="px-3 py-1 rounded-full text-sm font-normal bg-[#b2b2b2]/10 text-[#b2b2b2] border border-[#b2b2b2]">Desativada</span>
                                                ) : active ? (
                                                    <span className="px-3 py-1 rounded-full text-sm font-normal bg-[#00e676]/10 text-[#00e676] border border-[#00e676]">Vigente</span>
                                                ) : (
                                                    <span className="px-3 py-1 rounded-full text-sm font-normal bg-[#2979ff]/10 text-[#2979ff] border border-[#2979ff]">Fora do período</span>
                                                )}
                                            </td>
                                            <td className="px-6 py-4 text-gray-900">
                                                {campaign.name}
                                                {campaign.description && <p className="text-xs text-gray-500 mt-0.5">{campaign.description}</p>}
                                            </td>
                                            <td className="px-6 py-4 text-gray-600">
                                                {formatDate(campaign.startDate)} – {formatDate(campaign.endDate)}
                                            </td>
                                            <td className="px-6 py-4 text-right text-gray-900 font-semibold">
                                                {campaign.maxDiscountPercent.toFixed(2)}%
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                                                    {canEditInModule(currentUser.role, 'campaigns') && (
                                                        <button
                                                            onClick={() => handleEdit(campaign)}
                                                            className="px-3 py-2 text-[#0066ff] hover:bg-blue-50 rounded-lg uppercase text-sm transition-colors"
                                                        >
                                                            Editar
                                                        </button>
                                                    )}
                                                    {canDeleteInModule(currentUser.role, 'campaigns') && (
                                                        <button
                                                            onClick={() => handleRemove(campaign)}
                                                            className="px-3 py-2 text-red-500 hover:bg-red-50 rounded-lg uppercase text-sm transition-colors"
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
                    </div>
                </div>
            )}

            <CampaignModal
                isOpen={showModal}
                editingCampaign={editingCampaign}
                onClose={() => setShowModal(false)}
                onSave={handleSave}
            />
        </div>
    );
}

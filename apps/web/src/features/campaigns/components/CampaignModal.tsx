'use client';

import { useState, useEffect } from 'react';
import { Campaign, CreateCampaignPayload } from '@/features/campaigns/types/campaign.types';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Modal, ModalFooter } from '@/components/ui/Modal';
import { FloatingLabelInput, FloatingLabelTextarea } from '@/components/ui/FloatingLabelInput';
import { DatePicker } from '@/components/ui/DatePicker';

interface CampaignModalProps {
    isOpen: boolean;
    editingCampaign: Campaign | null;
    onClose: () => void;
    onSave: (payload: CreateCampaignPayload) => Promise<void>;
}

interface FormState {
    name: string;
    description: string;
    startDate: string;
    endDate: string;
    maxDiscountPercentStr: string;
    isActive: boolean;
}

const DEFAULT_FORM: FormState = {
    name: '',
    description: '',
    startDate: '',
    endDate: '',
    maxDiscountPercentStr: '',
    isActive: true,
};

// A API guarda startDate/endDate como DateTime — a tela só coleta a data
// (YYYY-MM-DD, ver DatePicker), então normalizamos aqui pra ISO na ida e de
// volta pra YYYY-MM-DD ao editar (evita deslocar de fuso ao só cortar a string).
function toDateInputValue(iso: string): string {
    return iso.slice(0, 10);
}

export function CampaignModal({ isOpen, editingCampaign, onClose, onSave }: CampaignModalProps) {
    const [form, setForm] = useState<FormState>(DEFAULT_FORM);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        if (editingCampaign) {
            setForm({
                name: editingCampaign.name,
                description: editingCampaign.description ?? '',
                startDate: toDateInputValue(editingCampaign.startDate),
                endDate: toDateInputValue(editingCampaign.endDate),
                maxDiscountPercentStr: String(editingCampaign.maxDiscountPercent),
                isActive: editingCampaign.isActive,
            });
        } else {
            setForm(DEFAULT_FORM);
        }
    }, [isOpen, editingCampaign]);

    const maxDiscountPercent = parseFloat(form.maxDiscountPercentStr) || 0;

    const handleSubmit = async () => {
        if (!form.name.trim()) { toast.error('Informe o nome da campanha'); return; }
        if (!form.startDate || !form.endDate) { toast.error('Informe o período (início e término)'); return; }
        if (form.endDate < form.startDate) { toast.error('Data de término não pode ser anterior à data de início'); return; }
        if (maxDiscountPercent < 0 || maxDiscountPercent > 100) { toast.error('Desconto máximo deve estar entre 0 e 100'); return; }

        setIsSaving(true);
        try {
            await onSave({
                name: form.name.trim(),
                description: form.description.trim() || undefined,
                startDate: form.startDate,
                endDate: form.endDate,
                maxDiscountPercent,
                isActive: form.isActive,
            });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={editingCampaign ? 'Editar Campanha' : 'Nova Campanha'}
        >
            <div className="space-y-4">
                <FloatingLabelInput
                    label="Nome da Campanha"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
                <FloatingLabelTextarea
                    label="Descrição (opcional)"
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-caption text-text-secondary mb-1">Início</label>
                        <DatePicker value={form.startDate} onChange={(date) => setForm({ ...form, startDate: date })} />
                    </div>
                    <div>
                        <label className="block text-caption text-text-secondary mb-1">Término</label>
                        <DatePicker value={form.endDate} onChange={(date) => setForm({ ...form, endDate: date })} />
                    </div>
                </div>
                <FloatingLabelInput
                    label="Desconto Máximo Sem Aprovação (%)"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={form.maxDiscountPercentStr}
                    onChange={(e) => setForm({ ...form, maxDiscountPercentStr: e.target.value })}
                />
                <p className="text-caption text-text-secondary -mt-2">
                    Substitui o teto padrão do sistema (Configurações) para negociações criadas com essa campanha selecionada, dentro do período acima.
                </p>
            </div>
            <ModalFooter>
                <div className="flex w-full flex-row items-center justify-end gap-3">
                    <label className="flex items-center gap-2 cursor-pointer w-fit mr-auto">
                        <input
                            type="checkbox"
                            checked={form.isActive}
                            onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                            className="w-4 h-4 accent-[#0066ff] cursor-pointer"
                        />
                        <span className="text-body-md text-text-primary">Ativa</span>
                    </label>
                    <Button variant="outline" icon={X} onClick={onClose}>Cancelar</Button>
                    <Button variant="primary" onClick={handleSubmit} disabled={isSaving}>
                        {isSaving ? 'Salvando…' : 'Salvar'}
                    </Button>
                </div>
            </ModalFooter>
        </Modal>
    );
}

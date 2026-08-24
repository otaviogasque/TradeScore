'use client';

import { useCallback, useEffect, useState } from 'react';
import { MapPin, Plus, Star, Trash2, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { Address, AddressPayload, addressesService } from '@/features/customers/services/addresses.service';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal, ModalFooter } from '@/components/ui/Modal';
import { FloatingLabelInput, FloatingLabelCombobox } from '@/components/ui/FloatingLabelInput';
import { COUNTRIES } from '@/lib/constants/countries';
import { onlyDigits, onlyLetters } from '@/lib/utils/input-filters';

interface CustomerAddressesProps {
    customerId: string;
    canEdit: boolean;
}

const EMPTY: AddressPayload = {
    label: '', street: '', number: '', complement: '',
    district: '', city: '', state: '', zipCode: '', country: '',
};

/** Uma linha legível a partir das partes preenchidas — pula o que faltar. */
function formatAddressLine(a: Address): string {
    const street = [a.street, a.number].filter(Boolean).join(', ');
    const parts = [street, a.complement, a.district, [a.city, a.state].filter(Boolean).join(' - '), a.zipCode, a.country];
    return parts.filter(Boolean).join(' · ') || 'Endereço sem dados';
}

/**
 * Listagem de endereços do cliente.
 *
 * Um cliente pode ter vários (residencial, cobrança, comercial) com exatamente um
 * principal — o principal é o que alimenta os campos legados em `customers`, usados
 * pelo filtro de Cidade/Estado, pelo export e pela listagem.
 *
 * Os campos de Número e Complemento aqui são colunas de verdade. No formulário de
 * cadastro do cliente eles são concatenados dentro de `address`, o que fazia o número
 * ficar preso no logradouro sem como separar depois.
 */
export function CustomerAddresses({ customerId, canEdit }: CustomerAddressesProps) {
    const [addresses, setAddresses] = useState<Address[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [showModal, setShowModal] = useState(false);
    const [editing, setEditing] = useState<Address | null>(null);
    const [form, setForm] = useState<AddressPayload>(EMPTY);
    const [isSaving, setIsSaving] = useState(false);

    const load = useCallback(() => {
        setIsLoading(true);
        addressesService.list(customerId)
            .then(data => { setAddresses(data); setLoadFailed(false); })
            .catch(err => {
                // Não engolir: lista vazia por falha é indistinguível de "não tem
                // endereço cadastrado", e as duas pedem ação diferente.
                console.error('GET /customers/:id/addresses falhou:', err);
                setAddresses([]);
                setLoadFailed(true);
            })
            .finally(() => setIsLoading(false));
    }, [customerId]);

    useEffect(() => { load(); }, [load]);

    const openCreate = () => { setEditing(null); setForm(EMPTY); setShowModal(true); };

    const openEdit = (address: Address) => {
        setEditing(address);
        setForm({
            label: address.label ?? '', street: address.street ?? '', number: address.number ?? '',
            complement: address.complement ?? '', district: address.district ?? '',
            city: address.city ?? '', state: address.state ?? '',
            zipCode: address.zipCode ?? '', country: address.country ?? '',
        });
        setShowModal(true);
    };

    const handleSave = async () => {
        setIsSaving(true);
        try {
            if (editing) {
                await addressesService.update(customerId, editing.id, form);
                toast.success('Endereço atualizado');
            } else {
                await addressesService.create(customerId, form);
                toast.success('Endereço adicionado');
            }
            setShowModal(false);
            load();
        } catch {
            toast.error('Erro ao salvar o endereço. Tente novamente.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleSetPrimary = async (address: Address) => {
        try {
            await addressesService.setPrimary(customerId, address.id);
            load();
        } catch {
            toast.error('Erro ao definir o endereço principal.');
        }
    };

    const handleRemove = async (address: Address) => {
        const aviso = address.isPrimary
            ? 'Este é o endereço principal. Ao removê-lo, o mais recente restante assume o lugar. Continuar?'
            : 'Remover este endereço?';
        if (!window.confirm(aviso)) return;
        try {
            await addressesService.remove(customerId, address.id);
            load();
        } catch {
            toast.error('Erro ao remover o endereço.');
        }
    };

    const setField = (key: keyof AddressPayload, value: string) =>
        setForm(prev => ({ ...prev, [key]: value }));

    return (
        <div className="bg-white rounded-sm border-2 border-light-400 p-4 md:p-6 mb-6">
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                    <MapPin className="w-5 h-5 text-text-secondary" />
                    <h3 className="text-text-primary text-title-md">Endereços</h3>
                    {addresses.length > 0 && (
                        <span className="text-text-secondary text-body-md">({addresses.length})</span>
                    )}
                </div>
                {canEdit && (
                    <Button variant="primary" size="sm" icon={Plus} onClick={openCreate}>
                        Adicionar Endereço
                    </Button>
                )}
            </div>

            {isLoading ? (
                <p className="text-text-secondary text-body-md">Carregando…</p>
            ) : loadFailed ? (
                <div className="flex items-center justify-between gap-3 rounded-sm border-2 border-status-red p-3">
                    <p className="text-body-md text-text-primary">Não foi possível carregar os endereços.</p>
                    <Button variant="outline" size="sm" onClick={load}>Tentar novamente</Button>
                </div>
            ) : addresses.length === 0 ? (
                <p className="text-text-secondary text-body-md">
                    Nenhum endereço cadastrado.
                </p>
            ) : (
                <div className="space-y-3">
                    {addresses.map(address => (
                        <div key={address.id} className="flex items-start justify-between gap-3 rounded-sm border border-light-400 p-3">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                    {address.isPrimary && <Badge variant="success">Principal</Badge>}
                                    {address.label && <span className="text-body-md-semi text-text-primary">{address.label}</span>}
                                </div>
                                <p className="text-body-md text-text-secondary break-words">{formatAddressLine(address)}</p>
                            </div>
                            {canEdit && (
                                <div className="flex items-center gap-1 shrink-0">
                                    {/* Promover só faz sentido em quem não é principal. */}
                                    {!address.isPrimary && (
                                        <button
                                            onClick={() => handleSetPrimary(address)}
                                            className="p-2 text-black hover:bg-light-200 rounded-sm transition-colors"
                                            title="Definir como principal"
                                        >
                                            <Star className="w-4 h-4" />
                                        </button>
                                    )}
                                    <button
                                        onClick={() => openEdit(address)}
                                        className="p-2 text-black hover:bg-light-200 rounded-sm transition-colors"
                                        title="Editar"
                                    >
                                        <Pencil className="w-4 h-4" />
                                    </button>
                                    <button
                                        onClick={() => handleRemove(address)}
                                        className="p-2 text-black hover:bg-light-200 rounded-sm transition-colors"
                                        title="Remover"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}

            <Modal
                isOpen={showModal}
                onClose={() => setShowModal(false)}
                title={editing ? 'Editar Endereço' : 'Novo Endereço'}
                size="lg"
                footer={
                    <ModalFooter>
                        <Button variant="outline" onClick={() => setShowModal(false)}>Cancelar</Button>
                        <Button variant="primary" onClick={handleSave} disabled={isSaving}>
                            {isSaving ? 'Salvando…' : 'Salvar'}
                        </Button>
                    </ModalFooter>
                }
            >
                <div className="space-y-4">
                    {/* Nenhum campo é obrigatório: endereço de cobrança chega
                        incompleto com frequência, e exigir tudo faria o operador
                        inventar dado para conseguir salvar. */}
                    <FloatingLabelInput
                        label="Identificação (ex: Residencial, Cobrança)"
                        value={form.label ?? ''}
                        onChange={(e) => setField('label', e.target.value)}
                    />
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="md:col-span-2">
                            <FloatingLabelInput
                                label="Endereço (Logradouro)"
                                value={form.street ?? ''}
                                onChange={(e) => setField('street', e.target.value)}
                            />
                        </div>
                        <FloatingLabelInput
                            label="Número"
                            value={form.number ?? ''}
                            onChange={(e) => setField('number', onlyDigits(e.target.value))}
                        />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FloatingLabelInput
                            label="Complemento"
                            value={form.complement ?? ''}
                            onChange={(e) => setField('complement', e.target.value)}
                        />
                        <FloatingLabelInput
                            label="Bairro"
                            value={form.district ?? ''}
                            onChange={(e) => setField('district', onlyLetters(e.target.value))}
                        />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <FloatingLabelInput
                            label="Cidade"
                            value={form.city ?? ''}
                            onChange={(e) => setField('city', onlyLetters(e.target.value))}
                        />
                        <FloatingLabelInput
                            label="Estado"
                            value={form.state ?? ''}
                            onChange={(e) => setField('state', onlyLetters(e.target.value))}
                        />
                        <FloatingLabelInput
                            label="CEP"
                            value={form.zipCode ?? ''}
                            onChange={(e) => setField('zipCode', onlyDigits(e.target.value))}
                        />
                    </div>
                    <FloatingLabelCombobox
                        label="País"
                        value={form.country ?? ''}
                        onChange={(value) => setField('country', value)}
                        sanitize={onlyLetters}
                        options={COUNTRIES}
                        priorityOptions={['Brasil', 'Portugal', 'Angola', 'Moçambique']}
                    />
                    {!editing && addresses.length === 0 && (
                        <p className="text-caption text-text-secondary">
                            O primeiro endereço do cliente é marcado como principal automaticamente.
                        </p>
                    )}
                </div>
            </Modal>
        </div>
    );
}

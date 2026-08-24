import { api } from '@/lib/api/client';

export interface Address {
    id: string;
    customerId: string;
    label: string | null;
    street: string | null;
    number: string | null;
    complement: string | null;
    district: string | null;
    city: string | null;
    state: string | null;
    zipCode: string | null;
    country: string | null;
    isPrimary: boolean;
    createdAt: string;
    updatedAt: string;
}

/** Todos opcionais: endereço de cobrança chega incompleto com frequência. */
export type AddressPayload = Partial<Omit<Address, 'id' | 'customerId' | 'isPrimary' | 'createdAt' | 'updatedAt'>>;

export const addressesService = {
    list: (customerId: string): Promise<Address[]> =>
        api.get(`/customers/${customerId}/addresses`),

    create: (customerId: string, data: AddressPayload): Promise<Address> =>
        api.post(`/customers/${customerId}/addresses`, data),

    update: (customerId: string, addressId: string, data: AddressPayload): Promise<Address> =>
        api.put(`/customers/${customerId}/addresses/${addressId}`, data),

    /**
     * Rota própria em vez de campo no update: promover exige despromover o anterior
     * na mesma transação, por causa do índice único parcial que garante um principal
     * por cliente.
     */
    setPrimary: (customerId: string, addressId: string): Promise<Address> =>
        api.patch(`/customers/${customerId}/addresses/${addressId}/primary`, {}),

    remove: (customerId: string, addressId: string): Promise<void> =>
        api.delete(`/customers/${customerId}/addresses/${addressId}`),
};

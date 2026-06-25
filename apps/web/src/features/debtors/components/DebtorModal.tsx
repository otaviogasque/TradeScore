'use client';

import { X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelInput, FloatingLabelSelect, FloatingLabelCombobox } from '@/components/ui/FloatingLabelInput';
import { FloatingLabelCurrencyInput } from '@/components/ui/CurrencyInput';
import { formatCurrency } from '@/lib/utils/formatters';

interface DebtorModalProps {
  formData: {
    name: string;
    cpfCnpj: string;
    email: string;
    ddi: string;
    phone: string;
    address: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
    product: string;
    originalPurchaseAmount: string;
    purchaseDate: string;
    paymentMethod: string;
    originalInstallments: string;
    installmentAmount: string;
    defaultStartDate: string;
    paidInstallments: string;
    accruedInterest: string;
    penalties: string;
  };
  setFormData: (data: any) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
  isEditing: boolean;
  countries: string[];
  products: string[];
}

export function DebtorModal({
  formData,
  setFormData,
  onSubmit,
  onClose,
  isEditing,
  countries,
  products,
}: DebtorModalProps) {
  // Cálculos automáticos para a seção de resumo
  const originalAmount = parseFloat(formData.originalPurchaseAmount) || 0;
  const paidInstallments = parseInt(formData.paidInstallments) || 0;
  const totalInstallments = parseInt(formData.originalInstallments) || 0;
  const installmentValue = parseFloat(formData.installmentAmount) || 0;
  const interest = parseFloat(formData.accruedInterest) || 0;
  const penalties = parseFloat(formData.penalties) || 0;
  
  const paidAmount = paidInstallments * installmentValue;
  const totalDebt = originalAmount + interest + penalties - paidAmount;
  const pendingInstallments = Math.max(0, totalInstallments - paidInstallments);
  
  // Dias em atraso
  let daysOverdue = 0;
  if (formData.defaultStartDate) {
    const today = new Date();
    const defaultDate = new Date(formData.defaultStartDate);
    if (!isNaN(defaultDate.getTime())) {
      const diffTime = Math.abs(today.getTime() - defaultDate.getTime());
      daysOverdue = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-white rounded-lg shadow-xl max-w-5xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <h2 className="text-gray-900 mb-6">
            {isEditing ? 'Editar Inadimplente' : 'Criar Inadimplente'}
          </h2>

          <form onSubmit={onSubmit} className="space-y-6">
            {/* Seção 1: Dados Pessoais */}
            <div>
              <h3 className="text-gray-700 mb-4">Dados Pessoais</h3>
              <div className="grid grid-cols-2 gap-4">
                <FloatingLabelInput
                  label="Nome Completo"
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
                <FloatingLabelInput
                  label="Email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4 mt-4">
                <div className="flex gap-2">
                  <div className="w-24 shrink-0">
                    <FloatingLabelInput
                      label="DDI"
                      type="text"
                      value={formData.ddi}
                      onChange={(e) => setFormData({ ...formData, ddi: e.target.value.replace(/\D/g, '').slice(0, 3) })}
                      placeholder="55"
                    />
                  </div>
                  <div className="flex-1">
                    <FloatingLabelInput
                      label="Telefone"
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value.replace(/[^0-9\s\-()]/g, '').slice(0, 15 - (formData.ddi?.length || 0)) })}
                      required
                    />
                  </div>
                </div>
                <FloatingLabelInput
                  label="CPF"
                  type="text"
                  value={formData.cpfCnpj}
                  onChange={(e) => setFormData({ ...formData, cpfCnpj: e.target.value.replace(/[^0-9.\-/]/g, '') })}
                  required
                />
              </div>
            </div>

            {/* Seção 2: Endereço */}
            <div>
              <h3 className="text-gray-700 mb-4">Endereço</h3>
              <div className="grid grid-cols-1 gap-4">
                <FloatingLabelInput
                  label="Endereço"
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-3 gap-4 mt-4">
                <FloatingLabelInput
                  label="Cidade"
                  type="text"
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                />
                <FloatingLabelInput
                  label="Estado"
                  type="text"
                  value={formData.state}
                  onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                />
                <FloatingLabelInput
                  label="CEP"
                  type="text"
                  value={formData.zipCode}
                  onChange={(e) => setFormData({ ...formData, zipCode: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 mt-4">
                <FloatingLabelCombobox
                  label="País"
                  value={formData.country}
                  onChange={(val) => setFormData({ ...formData, country: val })}
                  options={countries}
                  required
                />
              </div>
            </div>

            {/* Seção 3: Dados da Compra Original */}
            <div>
              <h3 className="text-gray-700 mb-4">Dados da Compra Original</h3>
              <div className="grid grid-cols-3 gap-4">
                <FloatingLabelSelect
                  label="Produto Adquirido"
                  value={formData.product}
                  onChange={(e) => setFormData({ ...formData, product: e.target.value })}
                  required
                >
                  <option value="" disabled hidden></option>
                  {products.map(product => (
                    <option key={product} value={product}>{product}</option>
                  ))}
                </FloatingLabelSelect>
                <FloatingLabelCurrencyInput
                  label="Valor Original da Compra"
                  value={formData.originalPurchaseAmount}
                  onChange={(value) => setFormData({ ...formData, originalPurchaseAmount: value })}
                  required
                />
                <FloatingLabelInput
                  label="Data da Compra"
                  type="date"
                  value={formData.purchaseDate}
                  onChange={(e) => setFormData({ ...formData, purchaseDate: e.target.value })}
                  max={new Date().toISOString().split('T')[0]}
                  required
                  placeholder="dd/mm/aaaa"
                />
              </div>
              <div className="grid grid-cols-3 gap-4 mt-4">
                <FloatingLabelSelect
                  label="Forma de Pagamento"
                  value={formData.paymentMethod}
                  onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                >
                  <option value="" disabled hidden></option>
                  <option value="boleto">Boleto</option>
                  <option value="cartao">Cartão de Crédito</option>
                  <option value="pix">PIX</option>
                  <option value="transferencia">Transferência Bancária</option>
                </FloatingLabelSelect>
                <FloatingLabelInput
                  label="Número de Parcelas Originais"
                  type="number"
                  min="1"
                  value={formData.originalInstallments}
                  onChange={(e) => setFormData({ ...formData, originalInstallments: e.target.value })}
                  required
                />
                <FloatingLabelCurrencyInput
                  label="Valor de Cada Parcela"
                  value={formData.installmentAmount}
                  onChange={(value) => setFormData({ ...formData, installmentAmount: value })}
                  required
                />
              </div>
            </div>

            {/* Seção 4: Inadimplência */}
            <div>
              <h3 className="text-gray-700 mb-4">Inadimplência</h3>
              <div className="grid grid-cols-3 gap-4">
                <FloatingLabelInput
                  label="Data de Início da Inadimplência"
                  type="date"
                  value={formData.defaultStartDate}
                  onChange={(e) => setFormData({ ...formData, defaultStartDate: e.target.value })}
                  required
                />
                <FloatingLabelInput
                  label="Número de Parcelas Pagas"
                  type="number"
                  min="0"
                  value={formData.paidInstallments}
                  onChange={(e) => setFormData({ ...formData, paidInstallments: e.target.value })}
                />
                <div></div>
              </div>
              <div className="grid grid-cols-2 gap-4 mt-4">
                <FloatingLabelCurrencyInput
                  label="Juros Acumulados"
                  value={formData.accruedInterest}
                  onChange={(value) => setFormData({ ...formData, accruedInterest: value })}
                />
                <FloatingLabelCurrencyInput
                  label="Multas"
                  value={formData.penalties}
                  onChange={(value) => setFormData({ ...formData, penalties: value })}
                />
              </div>
            </div>

            {/* Seção 5: Resumo (Apenas Leitura) */}
            <div className="bg-gray-50 rounded-lg p-6 border-2 border-gray-200">
              <h3 className="text-gray-700 mb-4">Resumo</h3>
              <div className="grid grid-cols-3 gap-6">
                <div>
                  <label className="text-gray-600 text-sm block mb-1">Valor Total da Dívida Calculado</label>
                  <div className="text-gray-900 text-lg font-semibold">{formatCurrency(totalDebt)}</div>
                </div>
                <div>
                  <label className="text-gray-600 text-sm block mb-1">Número de Parcelas Pendentes</label>
                  <div className="text-gray-900 text-lg font-semibold">{pendingInstallments} parcelas</div>
                </div>
                <div>
                  <label className="text-gray-600 text-sm block mb-1">Dias em Atraso</label>
                  <div className="text-gray-900 text-lg font-semibold">{daysOverdue} dias</div>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t border-gray-300">
                <div className="text-sm text-gray-600 space-y-1">
                  <p><strong>Cálculo:</strong> Valor Original ({formatCurrency(originalAmount)}) + Juros ({formatCurrency(interest)}) + Multas ({formatCurrency(penalties)}) - Pago ({formatCurrency(paidAmount)})</p>
                </div>
              </div>
            </div>

            {/* Botões de Ação */}
            <div className="flex gap-3 justify-end pt-4 border-t">
              <Button
                type="button"
                variant="outline"
                icon={X}
                onClick={onClose}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="primary"
              >
                Salvar
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}


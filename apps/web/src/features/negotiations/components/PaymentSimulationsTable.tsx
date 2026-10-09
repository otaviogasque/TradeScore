'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Trash2, Calculator, Plus } from 'lucide-react';
import { PaymentMethod } from '@/types';
import { Badge } from '@/components/ui/Badge';
import { DatePicker } from '@/components/ui/DatePicker';
import { PaypalCurrency } from '@/features/payments/types/charge.types';
import { NegotiationFormErrors } from '@/features/negotiations/schemas/negotiation-schema';
import {
  CATALOG_METHOD_TO_CHARGE_METHOD,
  Fx,
  GATEWAY_CAPABLE_METHODS,
  GATEWAY_LABELS,
  GATEWAY_VARIANTS,
  PAYPAL_CURRENCY_OPTIONS,
  PaymentSimulation,
} from '../utils/payment-simulation';

// Teto ABSOLUTO que o operador consegue digitar no campo de desconto (limite de
// sanidade). Não confundir com o limite de APROVAÇÃO AUTOMÁTICA (autoApprovalLimit):
// até esse limite o desconto é aprovado na hora; acima dele a negociação exige
// aprovação da Líder do Setor de Cobrança (o backend marca discountApprovalStatus =
// PENDING e notifica os gestores — ver CreateNegotiationsUseCase).
export const HARD_DISCOUNT_CAP = 100;

const CurrencyFormattedInput = ({
  value,
  onChange,
  className = '',
  placeholder = '0,00'
}: {
  value: number;
  onChange: (value: number) => void;
  className?: string;
  placeholder?: string;
}) => {
  const [displayValue, setDisplayValue] = useState('');

  const formatToBrazilian = (num: number): string => {
    if (num === 0) return '';
    return num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const formatAsUserTypes = (input: string): string => {
    const numbersOnly = input.replace(/\D/g, '');
    if (!numbersOnly) return '';
    const numValue = parseInt(numbersOnly, 10) / 100;
    return numValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const parseToNumber = (formatted: string): number => {
    if (!formatted) return 0;
    const normalized = formatted.replace(/\./g, '').replace(',', '.');
    const parsed = parseFloat(normalized);
    return isNaN(parsed) ? 0 : parsed;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const numbersOnly = e.target.value.replace(/\D/g, '');
    const formatted = formatAsUserTypes(numbersOnly);
    setDisplayValue(formatted);
    onChange(parseToNumber(formatted));
  };

  const currentDisplay = displayValue || (value > 0 ? formatToBrazilian(value) : '');

  return (
    <input
      type="text"
      inputMode="numeric"
      value={currentDisplay}
      onChange={handleChange}
      className={className}
      placeholder={placeholder}
    />
  );
};

interface PaymentSimulationsTableProps {
  simulations: PaymentSimulation[];
  allPaymentMethods: PaymentMethod[];
  errors: Record<string, NegotiationFormErrors>;
  fx: Fx;
  onUpdate: (id: string, field: keyof PaymentSimulation, value: string | number | boolean) => void;
  onRemove: (id: string) => void;
  /**
   * Coluna de desconto por forma de pagamento. Só existe na criação da
   * negociação: depois de salva, o valor (e o desconto sobre ele) já foi decidido
   * e, se passou do limite, aprovado — a tela de cobranças só reparte esse valor.
   */
  discount?: {
    autoApprovalLimit: number;
    onApply: (id: string) => void;
  };
  /**
   * Coluna "Entrada": o botão cria uma forma de pagamento à parte (1x) para a
   * entrada, e o valor dela sai do total desta forma. Só na criação.
   */
  entrance?: {
    onAdd: (id: string) => void;
  };
}

/**
 * Tabela de formas de pagamento de uma negociação. Usada na criação
 * (CreateNegotiation) e na geração tardia de cobranças (GenerateChargesPanel).
 */
export function PaymentSimulationsTable({
  simulations,
  allPaymentMethods,
  errors,
  fx,
  onUpdate,
  onRemove,
  discount,
  entrance,
}: PaymentSimulationsTableProps) {
  const { toDisplay, toBRL, formatMoney } = fx;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-body-md">
        <thead className="bg-white border-b border-light-400">
          <tr>
            <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Forma de Pagamento</th>
            <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Gateway</th>
            <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">À vista</th>
            {entrance && (
              <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Entrada</th>
            )}
            <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Valor Total (R$)</th>
            <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Parcelas</th>
            <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Valor Parcela (R$)</th>
            <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Primeira Parcela</th>
            {discount && (
              <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Desconto (%)</th>
            )}
            <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-light-400">
          {simulations.map((sim) => {
            const catalogPaymentMethod = allPaymentMethods.find((pm) => pm.id === sim.paymentMethodId);
            const chargeMethod = catalogPaymentMethod ? CATALOG_METHOD_TO_CHARGE_METHOD[catalogPaymentMethod.method] : undefined;
            const isGatewayCapableRow = chargeMethod ? GATEWAY_CAPABLE_METHODS.includes(chargeMethod) : false;
            const rowGateway = chargeMethod === 'CREDIT_CARD' ? (catalogPaymentMethod?.gateway ?? 'ASAAS') : 'ASAAS';
            // Formas "automatico" no catálogo com método com gateway configurado
            // (PIX/boleto/cartão) geram cobrança real ao gerar os links (ver
            // buildChargePlanItems). Qualquer outra combinação ("manual", ou método
            // sem gateway automático como transferência bancária/outro) ainda gera
            // uma Charge — só que manual, confirmada depois via comprovante (ver
            // "Gestão de Cobranças" da negociação).
            const isAutomatic = catalogPaymentMethod?.type === 'automatico' && isGatewayCapableRow;
            return (
            <tr key={sim.id} className="hover:bg-light-200">
              <td className="px-4 py-3 text-text-primary">{sim.paymentMethodName}</td>
              <td className="px-4 py-3">
                {isAutomatic ? (
                  <div className="flex flex-col gap-1">
                    {/* Gateway é uma propriedade da forma de pagamento escolhida (catálogo,
                        configurado em "Formas de Pagamento") — aqui é só leitura. */}
                    <Badge variant={GATEWAY_VARIANTS[rowGateway]} className="w-fit">
                      {GATEWAY_LABELS[rowGateway]}
                    </Badge>
                    {rowGateway === 'CIELO' && (
                      <>
                        <label
                          className="flex items-center gap-1 text-caption text-text-secondary cursor-pointer"
                          title='Parcelado (padrão): uma única transação, a Cielo/bandeira divide em N vezes. Recorrente: N cobranças reais, uma por ciclo mensal, cobradas automaticamente pelo cartão tokenizado no 1º ciclo.'
                        >
                          <input
                            type="checkbox"
                            checked={sim.cieloRecurring}
                            onChange={(e) => onUpdate(sim.id, 'cieloRecurring', e.target.checked)}
                          />
                          Recorrente
                        </label>
                        {sim.cieloRecurring && (
                          <label
                            className="flex items-center gap-1 text-caption text-text-secondary cursor-pointer pl-4"
                            title='Recorrente automático (padrão): cartão tokenizado no 1º ciclo, cobrado sozinho todo mês pelo scheduler. Recorrente manual: mesmo cronograma mensal, mas sem link/tokenização — o cartão é cobrado pelo operador fora do sistema (ex.: maquininha própria) e cada ciclo é confirmado aqui via comprovante validado.'
                          >
                            <input
                              type="checkbox"
                              checked={sim.cieloManual}
                              onChange={(e) => onUpdate(sim.id, 'cieloManual', e.target.checked)}
                            />
                            Manual (comprovante)
                          </label>
                        )}
                      </>
                    )}
                    {rowGateway === 'PAYPAL' && (
                      <select
                        value={sim.paypalCurrency}
                        onChange={(e) => {
                          const cur = e.target.value as PaypalCurrency;
                          // Sem cotação carregada não dá pra converter — mantém R$ e avisa.
                          if (cur !== 'BRL' && !fx.available) {
                            toast.error('Cotação de câmbio indisponível no momento. Tente novamente em instantes.');
                            return;
                          }
                          onUpdate(sim.id, 'paypalCurrency', cur);
                        }}
                        className="text-caption border border-light-400 rounded-sm px-1 py-0.5 focus:outline-none focus:border-[#0066ff]"
                        title="Moeda da cobrança no PayPal. Os valores são convertidos automaticamente pela cotação do dia; o valor gravado da negociação permanece em R$."
                      >
                        {PAYPAL_CURRENCY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    )}
                  </div>
                ) : (
                  <span
                    className="text-status-orange text-caption"
                    title='Esta forma de pagamento não gera cobrança automática (marcada como "Manual" no catálogo, ou método sem gateway configurado) — ao gerar os links ela cria uma cobrança manual, que precisa de comprovante enviado e validado antes de poder ser confirmada.'
                  >
                    Manual — confirmação via comprovante
                  </span>
                )}
              </td>
              <td className="px-4 py-3">
                <Badge variant={sim.isInstant ? 'success' : 'default'}>
                  {sim.isInstant ? 'SIM' : 'NÃO'}
                </Badge>
              </td>
              {entrance && (
                <td className="px-4 py-3">
                  {sim.entranceFor ? (
                    <Badge variant="info">Entrada</Badge>
                  ) : simulations.some((other) => other.entranceFor === sim.id) ? (
                    <span className="text-caption text-text-secondary">com entrada</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => entrance.onAdd(sim.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-brand border border-brand rounded-sm hover:bg-brand/10 transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      Entrada
                    </button>
                  )}
                </td>
              )}
              <td className="px-4 py-3">
                {/* key inclui a moeda: ao trocar, o input remonta e re-exibe
                    o valor convertido (o componente guarda estado interno). */}
                <CurrencyFormattedInput
                  key={`${sim.id}-totalValue-${sim.paypalCurrency}`}
                  value={toDisplay(sim.totalValue, sim.paypalCurrency)}
                  onChange={(value) => onUpdate(sim.id, 'totalValue', toBRL(value, sim.paypalCurrency))}
                  className={`w-28 px-2 py-1 border rounded-sm focus:outline-none focus:border-[#0066ff] ${errors[sim.id]?.proposedAmount ? 'border-status-red' : 'border-light-400'}`}
                />
                {errors[sim.id]?.proposedAmount && (
                  <p className="text-caption text-status-red mt-1 w-28">{errors[sim.id].proposedAmount}</p>
                )}
              </td>
              <td className="px-4 py-3">
                <select
                  value={sim.installments}
                  onChange={(e) => onUpdate(sim.id, 'installments', parseInt(e.target.value))}
                  className={`w-16 px-2 py-1 border rounded-sm focus:outline-none focus:border-[#0066ff] ${errors[sim.id]?.installments ? 'border-status-red' : 'border-light-400'}`}
                >
                  {Array.from({ length: sim.maxInstallments }, (_, i) => i + 1).map(num => (
                    <option key={num} value={num}>{num}x</option>
                  ))}
                </select>
                {errors[sim.id]?.installments && (
                  <p className="text-caption text-status-red mt-1">{errors[sim.id].installments}</p>
                )}
              </td>
              <td className="px-4 py-3 text-text-primary">{formatMoney(toDisplay(sim.installmentValue, sim.paypalCurrency), sim.paypalCurrency)}</td>
              <td className="px-4 py-3">
                <DatePicker
                  value={sim.firstInstallmentDate}
                  onChange={(date) => onUpdate(sim.id, 'firstInstallmentDate', date)}
                  className={errors[sim.id]?.firstInstallmentDate ? 'border-status-red' : ''}
                />
                {errors[sim.id]?.firstInstallmentDate && (
                  <p className="text-caption text-status-red mt-1">{errors[sim.id].firstInstallmentDate}</p>
                )}
              </td>
              {discount && (
                <td className="px-4 py-3">
                  <div className="flex gap-1 items-center">
                    <input
                      type="number"
                      min={0}
                      max={HARD_DISCOUNT_CAP}
                      step={1}
                      value={sim.discountPercent || ''}
                      onChange={(e) => onUpdate(sim.id, 'discountPercent', Math.min(parseFloat(e.target.value) || 0, HARD_DISCOUNT_CAP))}
                      className="w-16 px-2 py-1 border border-light-400 rounded-sm focus:outline-none focus:border-[#0066ff]"
                      placeholder="0"
                    />
                    <button onClick={() => discount.onApply(sim.id)} className="p-1 text-brand hover:bg-brand/10 rounded-sm transition-colors">
                      <Calculator className="w-4 h-4" />
                    </button>
                  </div>
                  {sim.discountPercent > discount.autoApprovalLimit && (
                    <p className="text-caption text-status-orange mt-1 w-40">
                      Acima de {discount.autoApprovalLimit}% — exige aprovação da Líder do Setor de Cobrança
                    </p>
                  )}
                </td>
              )}
              <td className="px-4 py-3">
                <button onClick={() => onRemove(sim.id)} className="text-black hover:opacity-70 transition-colors">
                  <Trash2 className="w-4 h-4" />
                </button>
              </td>
            </tr>
            );
          })}
        </tbody>
      </table>
      {/* A entrada é uma forma de pagamento como outra qualquer — muitas vezes por
          outro meio (PIX de entrada + boleto parcelado). A antiga coluna "Mín.
          Entrada" não entrava no cálculo nem na cobrança e induzia ao erro. */}
      {simulations.length > 0 && (
        <p className="px-4 py-3 text-caption text-text-secondary">
          {entrance
            ? 'Tem entrada? Clique em "+ Entrada" na forma que será parcelada: a entrada vira uma linha própria (1x) e o valor dela é descontado do total parcelado.'
            : 'Tem entrada? Adicione-a como uma forma de pagamento separada (ex.: PIX, 1x, com o valor da entrada) e informe nesta forma só o restante a parcelar.'}
        </p>
      )}
    </div>
  );
}

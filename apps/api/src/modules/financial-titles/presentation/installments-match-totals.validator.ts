import { ValidatorConstraint, ValidatorConstraintInterface, ValidationArguments } from 'class-validator';
import { CreateFinancialTitleDto } from './create-financial-title.dto';

// Sem isso, o backend aceitava um `totalInstallments`/`totalAmount` que não batem
// com a lista `installments` de fato enviada (ex.: dizer 3 parcelas totalizando
// R$900 e mandar só 2 linhas de R$100) — o valor total do título ficava
// divergente do que as parcelas geradas realmente somam.
const CENTS_TOLERANCE = 0.01;

@ValidatorConstraint({ name: 'installmentsMatchTotals', async: false })
export class InstallmentsMatchTotalsConstraint implements ValidatorConstraintInterface {
  private message = '';

  validate(installments: { amount: number }[], args: ValidationArguments): boolean {
    const dto = args.object as CreateFinancialTitleDto;
    if (!Array.isArray(installments)) return true;

    if (dto.totalInstallments != null && installments.length !== dto.totalInstallments) {
      this.message = `O número de parcelas informadas (${installments.length}) não corresponde a totalInstallments (${dto.totalInstallments}).`;
      return false;
    }

    if (dto.totalAmount != null) {
      const sum = installments.reduce((acc, i) => acc + (Number(i?.amount) || 0), 0);
      if (Math.abs(sum - dto.totalAmount) > CENTS_TOLERANCE) {
        this.message = `A soma das parcelas (${sum.toFixed(2)}) não corresponde a totalAmount (${dto.totalAmount.toFixed(2)}).`;
        return false;
      }
    }

    return true;
  }

  defaultMessage(): string {
    return this.message;
  }
}

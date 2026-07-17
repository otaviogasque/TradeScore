-- Campos de integração com o sistema financeiro (Tradestars Admin), trazidos do
-- ts-payment legado — cada forma de pagamento pode ser rotulada com a conta,
-- subcategoria e tipo de pagamento contábeis, além da regra de data das parcelas.
CREATE TYPE "InstallmentDateRule" AS ENUM ('NEXT_MONTH_MONTHLY', 'SAME_DAY_MONTHLY', 'NEXT_DAY');

ALTER TABLE "payment_methods" ADD COLUMN "externalAccount" TEXT;
ALTER TABLE "payment_methods" ADD COLUMN "externalSubCategory" TEXT;
ALTER TABLE "payment_methods" ADD COLUMN "externalTypePayment" TEXT;
ALTER TABLE "payment_methods" ADD COLUMN "installmentDateRule" "InstallmentDateRule";

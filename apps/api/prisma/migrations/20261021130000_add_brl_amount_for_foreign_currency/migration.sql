-- Pagamento em moeda estrangeira (PayPal em USD/EUR/GBP): o link continua na
-- moeda do cliente (payments.totalAmount + currency), e o equivalente em reais
-- passa a ser gravado. É ele que entra no valor recuperado da negociação — antes
-- o valor em dólar era somado como se fosse real (comissão, dashboard, BigQuery).

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "totalAmountBrl" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "negotiation_charge_plans" ADD COLUMN     "currency" TEXT NOT NULL DEFAULT 'BRL',
ADD COLUMN     "totalValueBrl" DECIMAL(12,2);

-- Catálogo de formas de pagamento (payment_methods) ganha um gateway opcional,
-- só relevante quando method="cartao_credito" — permite ter entradas distintas
-- no catálogo (ex.: "Cartão de Crédito - Cielo") que já definem o gateway ao
-- serem escolhidas numa negociação, em vez de exigir uma segunda escolha depois.
ALTER TABLE "payment_methods" ADD COLUMN "gateway" "PaymentGateway";

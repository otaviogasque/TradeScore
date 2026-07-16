-- PayPal como um novo gateway paralelo (mesmo padrão da Cielo) — suporta pagamento à
-- vista (Orders API, redirecionamento hospedado) e recorrente (Subscriptions API,
-- N cobranças mensais automáticas).
ALTER TYPE "PaymentGateway" ADD VALUE 'PAYPAL';

-- Rota interna de destino ao clicar na notificação (ex.: "/negotiations").
ALTER TABLE "notifications" ADD COLUMN "link" TEXT;

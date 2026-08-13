import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { WinstonModule } from 'nest-winston';
import * as winston from 'winston';
import cookieParser = require('cookie-parser');
import helmet from 'helmet';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module';

const logger = WinstonModule.createLogger({
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json(),
      ),
    }),
  ],
});

// Origens permitidas — FRONTEND_URL pode ser lista separada por vírgula.
// Credentials: true é obrigatório para que o browser envie cookies HTTP-Only cross-origin.
// Em produção os domínios devem usar HTTPS (requisito de sameSite: 'none').
function getAllowedOrigins(): string[] {
  const fromEnv = process.env.FRONTEND_URL_SANDBOX;
  if (fromEnv) return fromEnv.split(',').map((o) => o.trim());
  // Fallback inclui URLs de produção conhecidas e localhost para desenvolvimento
  return [
    'https://trade-score-web.vercel.app',
    'https://trade-score.vercel.app',
    'https://trade-score-web-git-dev-di05-9695s-projects.vercel.app',
    'https://payment.tradestars.com.br',
    'http://localhost:3000',
    'http://localhost:6767',
    'http://localhost:3002',
  ];
}

// Sem essas envs, o respectivo webhook de gateway sempre falha (500) na primeira
// chamada real — o que só se descobre em produção, dias depois de configurado, no
// momento que o gateway tenta notificar um pagamento. Aviso no boot em vez de crash:
// travar a aplicação inteira por causa de uma integração de webhook seria pior que
// o problema original (quebraria ambientes de dev sem essas chaves configuradas).
function warnAboutMissingWebhookSecrets(): void {
  const required = ['ASAAS_WEBHOOK_TOKEN_SANDBOX', 'PAYPAL_WEBHOOK_ID'];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    logger.warn(
      `Variáveis de ambiente ausentes: ${missing.join(', ')} — o(s) webhook(s) correspondente(s) vão falhar até serem configuradas.`,
    );
  }
}

// Diagnóstico temporário — loga só host/porta/usuário/nome do banco (nunca a
// senha) das duas connection strings que o processo realmente enxerga em
// runtime. Existe só pra confirmar se a Vercel está de fato injetando o valor
// esperado; remover depois de resolvido o problema de conexão do ambiente dev.
function logRedactedDbTarget(varName: string): void {
  const raw = process.env[varName];
  if (!raw) {
    logger.warn(`[DIAG] ${varName} não está definida`);
    return;
  }
  try {
    const url = new URL(raw);
    logger.warn(
      `[DIAG] ${varName} -> host=${url.hostname} port=${url.port} user=${url.username} db=${url.pathname} passwordLength=${url.password.length}`,
    );
  } catch (err) {
    logger.warn(`[DIAG] ${varName} não é uma URL parseável: ${(err as Error).message}`);
  }
}

async function bootstrap() {
  logRedactedDbTarget('DATABASE_URL_SANDBOX');
  logRedactedDbTarget('DIRECT_URL_SANDBOX');
  warnAboutMissingWebhookSecrets();
  const app = await NestFactory.create(AppModule, { logger });

  app.enableCors({
    origin: getAllowedOrigins(),
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  });

  app.use(cookieParser());
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  // Body-parser padrão do Express limita o JSON a 100kb — bem abaixo do que o
  // upload de comprovantes (base64, até ~10MB, ver CreateReceiptDto) precisa.
  // Sem isso, qualquer comprovante real (imagem/PDF) falha com 413 antes de
  // chegar na validação do DTO.
  app.use(json({ limit: '11mb' }));
  app.use(urlencoded({ extended: true, limit: '11mb' }));
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  await app.listen(process.env.PORT ?? 3001);
}
bootstrap();

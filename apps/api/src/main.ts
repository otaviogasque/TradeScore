import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { WinstonModule } from 'nest-winston';
import * as winston from 'winston';
import cookieParser = require('cookie-parser');
import helmet from 'helmet';
import { json, urlencoded } from 'express';
import express = require('express');
import { AppModule } from './app.module';
import { getAllowedOrigins, getDiscardedOrigins } from './shared/utils/allowed-origins';
import { GATEWAY_ENV_GROUPS, GatewayGroup, gatewayEnv, gatewayEnvName, gatewayMode } from './shared/utils/gateway-env';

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


// Sem essas envs, o respectivo webhook de gateway sempre falha (500) na primeira
// chamada real — o que só se descobre em produção, dias depois de configurado, no
// momento que o gateway tenta notificar um pagamento. Aviso no boot em vez de crash:
// travar a aplicação inteira por causa de uma integração de webhook seria pior que
// o problema original (quebraria ambientes de dev sem essas chaves configuradas).
function warnAboutMissingWebhookSecrets(): void {
  // Diz no log, a cada subida, em que ambiente cada gateway está — é a resposta
  // rápida para "os links estão saindo no sandbox?" (ver gateway-env.ts).
  for (const group of Object.keys(GATEWAY_ENV_GROUPS) as GatewayGroup[]) {
    logger.log(`Gateway ${group}: ${gatewayMode(group) === 'producao' ? 'PRODUÇÃO' : 'sandbox'}`);
  }
  // Antes conferia PAYPAL_WEBHOOK_ID sem sufixo, que o código nem lia — o aviso
  // aparecia sempre, e a falta real passava despercebida.
  const missing = [
    gatewayEnv('asaas', 'ASAAS_WEBHOOK_TOKEN') ? null : gatewayEnvName('asaas', 'ASAAS_WEBHOOK_TOKEN'),
    gatewayEnv('paypal', 'PAYPAL_WEBHOOK_ID') ? null : gatewayEnvName('paypal', 'PAYPAL_WEBHOOK_ID'),
  ].filter(Boolean);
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

// A Vercel executa esta aplicação como função serverless: cada request entra por
// um handler exportado, não por um processo que fica escutando numa porta. Sem o
// export abaixo o runtime derruba a instância logo depois do boot do Nest
// ("No exports found in module ... Did you forget to export a function or a
// server?") e todo /api/* responde 500. Fora da Vercel (dev local, container)
// o comportamento de servidor persistente é mantido via app.listen().
const isServerless = Boolean(process.env.VERCEL);

// Instância Express compartilhada: o Nest é montado sobre ela via ExpressAdapter
// para que o mesmo objeto sirva tanto o listen() local quanto o handler serverless.
const expressApp = express();

async function createApp() {
  logRedactedDbTarget('DATABASE_URL_SANDBOX');
  logRedactedDbTarget('DIRECT_URL_SANDBOX');
  warnAboutMissingWebhookSecrets();
  const app = await NestFactory.create(AppModule, new ExpressAdapter(expressApp), {
    logger,
    // abortOnError padrão (true) faz o Nest chamar process.exit(1) ao primeiro
    // erro de DI — antes do catch de ensureInitialized() ver qualquer coisa. Na
    // Vercel isso virava FUNCTION_INVOCATION_FAILED: texto puro, sem corpo e sem
    // motivo. Com false o erro vem como promise rejeitada, que o boot captura,
    // loga e devolve como 503 (com o motivo real sob EXPOSE_BOOT_ERROR).
    abortOnError: false,
  });

  // Credentials: true é obrigatório para que o browser envie cookies HTTP-Only
  // cross-origin — por isso a lista é estrita (ver shared/utils/allowed-origins.ts).
  const descartadas = getDiscardedOrigins();
  if (getAllowedOrigins().length === 0) {
    // Lista vazia derruba o front inteiro por CORS — aparece no log antes da
    // primeira reclamação de usuário.
    logger.error('CORS: nenhuma origem permitida. Confira FRONTEND_URL_SANDBOX (produção exige HTTPS).');
  }
  if (descartadas.length > 0) {
    logger.warn(`CORS: origens ignoradas em produção (não HTTPS ou locais): ${descartadas.join(', ')}`);
  }
  app.enableCors({
    origin: getAllowedOrigins(),
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  });

  app.use(cookieParser());
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      // Igual ao do front (apps/web/next.config.ts): o padrão do helmet é 1 ano
      // sem preload, e a divergência entre os dois domínios foi apontada no
      // VULN-003.
      strictTransportSecurity: { maxAge: 63072000, includeSubDomains: true, preload: true },
    }),
  );
  // Body-parser padrão do Express limita o JSON a 100kb — bem abaixo do que o
  // upload de comprovantes (base64, até ~10MB, ver CreateReceiptDto) precisa.
  // Sem isso, qualquer comprovante real (imagem/PDF) falha com 413 antes de
  // chegar na validação do DTO.
  app.use(
    json({
      limit: '11mb',
      // Webhook da Clicksign confere HMAC sobre o corpo bruto (não o JSON reparseado).
      verify: (req: any, _res, buf) => {
        if (req.url?.includes('/webhooks/clicksign')) req.rawBody = buf;
      },
    }),
  );
  app.use(urlencoded({ extended: true, limit: '11mb' }));
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  return app;
}

// Guardamos a promise (não o app pronto) para que invocações concorrentes num
// mesmo cold start esperem a MESMA inicialização em vez de subir o Nest duas vezes.
let initialization: Promise<void> | null = null;

function ensureInitialized(): Promise<void> {
  if (!initialization) {
    initialization = createApp()
      .then((app) => app.init())
      .then(() => undefined)
      .catch((err: Error) => {
        // Sem este log a falha de inicialização some: a Vercel responde
        // FUNCTION_INVOCATION_FAILED (texto puro, sem corpo útil) e não sobra
        // nenhum rastro do motivo real nos Runtime Logs.
        logger.error(
          `[BOOT] Falha ao inicializar a aplicação: ${err?.message}`,
          err?.stack,
        );
        // Zera o cache para que a próxima invocação tente de novo em vez de
        // ficar presa numa promise rejeitada pelo resto da vida da instância.
        initialization = null;
        throw err;
      });
  }
  return initialization;
}

if (isServerless) {
  // Aquece a instância já no carregamento do módulo, aproveitando o tempo de
  // cold start que a Vercel gasta antes de encaminhar o primeiro request.
  // O erro já foi logado dentro de ensureInitialized; aqui só evitamos derrubar
  // o processo por unhandled rejection antes do primeiro request chegar.
  void ensureInitialized().catch(() => undefined);
} else {
  // Fora da Vercel mantemos o fail-fast: com abortOnError: false o Nest não
  // derruba mais o processo sozinho, então a falha de boot em dev precisa ser
  // encerrada aqui — caso contrário o processo ficaria vivo, sem servidor algum
  // escutando, e a causa sumiria numa unhandled rejection.
  void createApp()
    .then((app) => app.listen(process.env.PORT ?? 3001))
    .catch((err: Error) => {
      logger.error(
        `[BOOT] Falha ao inicializar a aplicação: ${err?.message}`,
        err?.stack,
      );
      process.exit(1);
    });
}

export default async function handler(
  req: express.Request,
  res: express.Response,
) {
  try {
    await ensureInitialized();
  } catch (err) {
    // Responder 503 em vez de deixar a promise rejeitar: uma rejeição aqui vira
    // FUNCTION_INVOCATION_FAILED, que não diz nada a quem está depurando.
    // A mensagem interna só é exposta sob EXPOSE_BOOT_ERROR — detalhe de stack
    // em endpoint público é vazamento de informação.
    const detail =
      process.env.EXPOSE_BOOT_ERROR === 'true'
        ? (err as Error)?.message
        : undefined;
    res.status(503).json({
      statusCode: 503,
      error: 'ServiceUnavailable',
      message: 'Aplicação indisponível: falha na inicialização.',
      ...(detail ? { detail } : {}),
    });
    return;
  }
  return expressApp(req, res);
}

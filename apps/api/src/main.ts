import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { WinstonModule } from 'nest-winston';
import * as winston from 'winston';
import cookieParser = require('cookie-parser');
import helmet from 'helmet';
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
  const fromEnv = process.env.FRONTEND_URL;
  if (fromEnv) return fromEnv.split(',').map((o) => o.trim());
  // Fallback inclui URLs de produção conhecidas e localhost para desenvolvimento
  return [
    'https://trade-score-web.vercel.app',
    'https://trade-score.vercel.app',
    'https://payment.tradestars.com.br',
    'http://localhost:3000',
    'http://localhost:6767',
    'http://localhost:3002',
  ];
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger });

  app.enableCors({
    origin: getAllowedOrigins(),
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  });

  app.use(cookieParser());
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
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

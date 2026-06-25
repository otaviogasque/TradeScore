import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { WinstonModule } from 'nest-winston';
import * as winston from 'winston';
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

// const ALLOWED_ORIGINS = process.env.FRONTEND_URL
//   ? process.env.FRONTEND_URL.split(',').map((o) => o.trim())
//   : ['https://trade-score-web.vercel.app', 'http://localhost:3000', 'http://localhost:6767'];

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger });

  // TODO: reativar CORS quando for configurar produção
  // app.use((req: any, res: any, next: any) => {
  //   const origin = req.headers.origin;
  //   if (origin && ALLOWED_ORIGINS.includes(origin)) {
  //     res.setHeader('Access-Control-Allow-Origin', origin);
  //     res.setHeader('Vary', 'Origin');
  //   }
  //   res.setHeader('Access-Control-Allow-Credentials', 'true');
  //   res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS');
  //   res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Cookie');
  //   res.setHeader('Access-Control-Max-Age', '86400');
  //   if (req.method === 'OPTIONS') {
  //     res.status(204).end();
  //     return;
  //   }
  //   next();
  // });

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

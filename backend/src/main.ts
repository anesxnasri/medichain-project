import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bodyParser from 'body-parser';

import { Request, Response, NextFunction } from 'express';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // CRITICAL: Parse multiple content types to handle Web3Auth requests
  // Web3Auth iframe may send with different Content-Type headers
  app.use(bodyParser.json());
  app.use(bodyParser.text({ type: 'text/plain' }));
  app.use(bodyParser.raw({ type: 'application/octet-stream' }));
  console.log('[MAIN] Body parser middleware configured for json, text, and octet-stream');

  // Global middleware: Always set Private Network Access (PNA) header for Web3Auth iframe
  // IMPORTANT: This must be BEFORE enableCors() so it runs first
  app.use((req: Request, res: Response, next: NextFunction) => {
    // Set PNA header on ALL responses (required by Chrome for private network access)
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
    
    // Handle OPTIONS preflight requests manually (before NestJS CORS)
    if (req.method === 'OPTIONS') {
      const origin = req.headers.origin || '*';
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-wallet-address, Access-Control-Request-Private-Network');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
      res.setHeader('Access-Control-Expose-Headers', 'Access-Control-Allow-Private-Network');
      return res.status(204).send();
    }
    next();
  });

  // Enable CORS for Web3Auth and local dev
  // NOTE: PNA header is set by middleware above, not here
  app.enableCors({
    origin: ['https://wallet.web3auth.io', 'http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:3000', 'http://127.0.0.1:3000'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'],
    credentials: true,
    allowedHeaders: ['Content-Type', 'Accept', 'Authorization', 'x-wallet-address', 'Access-Control-Request-Private-Network'],
    exposedHeaders: ['Access-Control-Allow-Private-Network'],
  });

  // Global UUID/DTO validation — rejects any payload that fails class-validator rules
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,              // Strip fields not declared in the DTO
      forbidNonWhitelisted: false,  // IMPORTANT: Allow extra fields for RPC proxy (Web3Auth sends raw JSON-RPC)
      transform: false,             // Disable for RPC proxy (preserve raw JSON-RPC format)
    }),
  );

  const configService = app.get(ConfigService);
  const port = configService.get<number>('port') ?? 3000;

  await app.listen(port);
  console.log(`🚀 Server running on http://localhost:${port}`);
}
bootstrap();

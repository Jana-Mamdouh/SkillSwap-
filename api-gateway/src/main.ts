import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { attachLiveChat } from './gateway/live-chat.proxy';

async function bootstrap() {
  // bodyParser: false -> the request body is streamed to the service untouched
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.enableCors({
    origin: process.env.FRONTEND_ORIGIN ? process.env.FRONTEND_ORIGIN.split(',') : ['http://localhost:3000'],
    credentials: true,
    exposedHeaders: ['x-request-id'],
  });
  attachLiveChat(app); // WebSocket of the live chat (/socket.io -> Messages Service)
  await app.listen(process.env.PORT || 8080, '0.0.0.0');
}
bootstrap();

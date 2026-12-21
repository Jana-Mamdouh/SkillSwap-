import { getConnectionToken } from '@nestjs/mongoose';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: process.env.FRONTEND_ORIGIN ? process.env.FRONTEND_ORIGIN.split(',') : ['http://localhost:3000'],
    credentials: true,
  });
  // Pipe: validates & transforms every DTO, strips unknown fields
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  const config = new DocumentBuilder().setTitle('SkillSwap Bookings Service').setDescription('Book, view, reschedule, cancel and complete skill-exchange sessions (sends webhooks to the Availability Service)').setVersion('1.0').addBearerAuth().build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  const connection = app.get(getConnectionToken());
  app.getHttpAdapter().get('/health', (_req: any,res: any) => {
    const ready = connection.readyState === 1;
    res.status(ready ? 200 : 503).json({service:'bookings-service',database:connection.name,status:ready?'ok':'unavailable'});
  });
  await app.listen(process.env.PORT || 3007, '0.0.0.0');
}
bootstrap();

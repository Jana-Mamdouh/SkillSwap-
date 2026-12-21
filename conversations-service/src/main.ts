import { getConnectionToken } from '@nestjs/mongoose';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: process.env.FRONTEND_ORIGIN ? process.env.FRONTEND_ORIGIN.split(',') : ['http://localhost:3000'],
    credentials: true,
  });
  // Pipe: validates & transforms every DTO, strips unknown fields
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  // Filter: one error shape for every failure
  app.useGlobalFilters(new AllExceptionsFilter());
  const config = new DocumentBuilder()
    .setTitle('SkillSwap Conversations Service')
    .setDescription('Create, list, archive conversations and manage their participants (Person 4)')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  const connection = app.get(getConnectionToken());
  app.getHttpAdapter().get('/health', (_req: any,res: any) => {
    const ready = connection.readyState === 1;
    res.status(ready ? 200 : 503).json({service:'conversations-service',database:connection.name,status:ready?'ok':'unavailable'});
  });
  await app.listen(process.env.PORT || 3011, '0.0.0.0');
}
bootstrap();

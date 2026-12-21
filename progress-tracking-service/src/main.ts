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
  const config = new DocumentBuilder().setTitle('SkillSwap Progress Tracking Service').setDescription('Record progress, complete milestones, track sessions and statistics (with Server-Sent Events)').setVersion('1.0').addBearerAuth().build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  const connection = app.get(getConnectionToken());
  app.getHttpAdapter().get('/health', (_req: any,res: any) => {
    const ready = connection.readyState === 1;
    res.status(ready ? 200 : 503).json({service:'progress-tracking-service',database:connection.name,status:ready?'ok':'unavailable'});
  });
  await app.listen(process.env.PORT || 3006, '0.0.0.0');
}
bootstrap();

import { getConnectionToken } from '@nestjs/mongoose';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
async function bootstrap(){
 const app=await NestFactory.create(AppModule);
 app.enableCors({origin:(process.env.FRONTEND_ORIGIN||'http://localhost:3000').split(','),credentials:true});
 app.useGlobalPipes(new ValidationPipe({whitelist:true,transform:true,forbidNonWhitelisted:true}));
 SwaggerModule.setup('api/docs',app,SwaggerModule.createDocument(app,new DocumentBuilder().setTitle('SkillSwap Authentication').setVersion('1.0').addBearerAuth().build()));
 const connection = app.get(getConnectionToken());
  app.getHttpAdapter().get('/health', (_req: any,res: any) => {
    const ready = connection.readyState === 1;
    res.status(ready ? 200 : 503).json({service:'auth-service',database:connection.name,status:ready?'ok':'unavailable'});
  });
  await app.listen(process.env.PORT||3013,'0.0.0.0');
}
bootstrap();

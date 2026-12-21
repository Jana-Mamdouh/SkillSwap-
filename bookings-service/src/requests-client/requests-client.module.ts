import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { RequestsClient } from './requests-client.service';

@Module({
  imports: [HttpModule.register({ timeout: 5000, maxRedirects: 3 })],
  providers: [RequestsClient],
  exports: [RequestsClient],
})
export class RequestsClientModule {}

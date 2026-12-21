import { Module } from '@nestjs/common';
import { RequestsClient } from './requests-client.service';

@Module({ providers: [RequestsClient], exports: [RequestsClient] })
export class RequestsClientModule {}

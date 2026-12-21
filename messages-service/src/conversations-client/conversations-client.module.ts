import { Module } from '@nestjs/common';
import { ConversationsClient } from './conversations-client.service';

@Module({ providers: [ConversationsClient], exports: [ConversationsClient] })
export class ConversationsClientModule {}

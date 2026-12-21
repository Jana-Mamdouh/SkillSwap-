import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { SkillsClient } from './skills-client.service';

@Module({
  imports: [HttpModule.register({ timeout: 5000, maxRedirects: 3 })],
  providers: [SkillsClient],
  exports: [SkillsClient],
})
export class SkillsClientModule {}

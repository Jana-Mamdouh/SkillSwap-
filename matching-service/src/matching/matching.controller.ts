import { Controller, Get, Query, Req, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { QueryMatchesDto, RecommendedDto, SuggestedMatchesDto } from './dto/query-matches.dto';
import { MatchingService } from './matching.service';

const userId = (req: Request) => (req as any).user.sub as string;

@ApiTags('matches')
@Controller('matches')
@UseGuards(JwtAuthGuard)
@UseInterceptors(ResponseInterceptor)
@ApiBearerAuth()
export class MatchingController {
  constructor(private readonly matching: MatchingService) {}

  @Get('me')
  @ApiOperation({ summary: 'My matches: users who offer skills I want, with a score. Supports filters.' })
  me(@Query() query: QueryMatchesDto, @Req() req: Request) { return this.matching.myMatches(userId(req), query); }

  @Get('suggested')
  @ApiOperation({ summary: 'Suggested matches: the strongest few matches for the logged-in user' })
  suggested(@Query() query: SuggestedMatchesDto, @Req() req: Request) { return this.matching.suggested(userId(req), query.limit); }

  @Public() @Get('recommended')
  @ApiOperation({ summary: 'General recommendations: skills that can be exchanged right now / skills that need teachers' })
  recommended(@Query() query: RecommendedDto) { return this.matching.recommended(query.limit); }
}

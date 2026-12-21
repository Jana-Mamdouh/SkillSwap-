import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@ApiTags('categories')
@Controller('categories')
@UseGuards(JwtAuthGuard)
@UseInterceptors(ResponseInterceptor)
@ApiBearerAuth()
export class CategoriesController {
  constructor(private readonly service: CategoriesService) {}

  @Post() @ApiOperation({ summary: 'Create a category' })
  create(@Body() dto: CreateCategoryDto) { return this.service.create(dto); }

  @Public() @Get() @ApiOperation({ summary: 'View all categories' })
  findAll() { return this.service.findAll(); }

  @Public() @Get(':id/skills') @ApiOperation({ summary: 'View skills of a category (calls Skills Service)' })
  skills(@Param('id', ParseObjectIdPipe) id: string) { return this.service.skills(id); }

  @Public() @Get(':id')
  findOne(@Param('id', ParseObjectIdPipe) id: string) { return this.service.findOne(id); }

  @Patch(':id') @ApiOperation({ summary: 'Edit a category' })
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateCategoryDto) { return this.service.update(id, dto); }

  @Delete(':id') @ApiOperation({ summary: 'Delete a category (blocked while skills use it)' })
  remove(@Param('id', ParseObjectIdPipe) id: string) { return this.service.remove(id); }
}

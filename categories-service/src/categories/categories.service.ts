import { ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { firstValueFrom } from 'rxjs';
import { Category, CategoryDocument } from './category.schema';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectModel(Category.name) private readonly model: Model<CategoryDocument>,
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  private get skillsUrl() { return this.config.get<string>('SKILLS_SERVICE_URL'); }

  async create(dto: CreateCategoryDto) {
    try { return await this.model.create(dto); } catch (e: any) { this.rethrowDuplicate(e); }
  }

  findAll() { return this.model.find().sort({ name: 1 }).lean(); }

  async findOne(id: string) {
    const category = await this.model.findById(id).lean();
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  async update(id: string, dto: UpdateCategoryDto) {
    await this.findOne(id);
    try { return await this.model.findByIdAndUpdate(id, dto, { new: true, runValidators: true }).lean(); } catch (e: any) { this.rethrowDuplicate(e); }
  }

  /** Integration with Skills Service: a category that still has skills cannot be deleted. */
  async remove(id: string) {
    await this.findOne(id);
    let count: number;
    try {
      const res = await firstValueFrom(this.http.get(`${this.skillsUrl}/skills/count`, { params: { categoryId: id } }));
      count = (res.data?.data ?? res.data).count;
    } catch {
      throw new ServiceUnavailableException('Could not verify whether skills use this category. Try again later.');
    }
    if (count > 0) throw new ConflictException(`Cannot delete category: ${count} skill(s) still use it`);
    await this.model.findByIdAndDelete(id);
    return { message: 'Category deleted successfully' };
  }

  /** Integration with Skills Service: skills that belong to this category. */
  async skills(id: string) {
    await this.findOne(id);
    try {
      const res = await firstValueFrom(this.http.get(`${this.skillsUrl}/skills/filter`, { params: { categoryId: id } }));
      return res.data?.data ?? res.data;
    } catch {
      throw new ServiceUnavailableException('Skills Service is unavailable');
    }
  }

  private rethrowDuplicate(e: any): never {
    if (e?.code === 11000) throw new ConflictException('Category name already exists');
    throw e;
  }
}

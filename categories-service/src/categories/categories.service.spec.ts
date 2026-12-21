import { ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { CategoriesService } from './categories.service';

describe('CategoriesService', () => {
  let model: any, http: any, service: CategoriesService;
  const config: any = { get: () => 'http://skills' };
  beforeEach(() => {
    model = { create: jest.fn(), findById: jest.fn(), findByIdAndDelete: jest.fn(), find: jest.fn() };
    http = { get: jest.fn() };
    service = new CategoriesService(model, http, config);
  });
  const found = () => model.findById.mockReturnValue({ lean: async () => ({ _id: '1', name: 'X' }) });

  it('findOne() throws 404', async () => {
    model.findById.mockReturnValue({ lean: async () => null });
    await expect(service.findOne('1')).rejects.toBeInstanceOf(NotFoundException);
  });
  it('create() maps duplicate-key error to 409', async () => {
    model.create.mockRejectedValue({ code: 11000 });
    await expect(service.create({ name: 'a', description: 'b' })).rejects.toBeInstanceOf(ConflictException);
  });
  it('remove() is blocked when skills use the category', async () => {
    found(); http.get.mockReturnValue(of({ data: { data: { count: 3 } } }));
    await expect(service.remove('1')).rejects.toBeInstanceOf(ConflictException);
    expect(model.findByIdAndDelete).not.toHaveBeenCalled();
  });
  it('remove() deletes when no skills use it', async () => {
    found(); http.get.mockReturnValue(of({ data: { data: { count: 0 } } }));
    await expect(service.remove('1')).resolves.toEqual({ message: 'Category deleted successfully' });
  });
  it('remove() returns 503 if Skills Service is down', async () => {
    found(); http.get.mockReturnValue(throwError(() => new Error('down')));
    await expect(service.remove('1')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

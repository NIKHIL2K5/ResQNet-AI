import { suppliersRepository } from './suppliers.repository';
import { CreateSupplierInput } from './suppliers.types';

export const suppliersService = {
  async list() {
    return suppliersRepository.findAll();
  },
  async create(input: CreateSupplierInput) {
    return suppliersRepository.create(input);
  },
};

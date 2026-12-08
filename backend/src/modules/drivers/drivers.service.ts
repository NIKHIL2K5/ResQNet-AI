import { driversRepository } from './drivers.repository';
import { CreateDriverInput } from './drivers.types';

export const driversService = {
  async list() {
    return driversRepository.findAll();
  },
  async create(input: CreateDriverInput) {
    return driversRepository.create(input);
  },
};

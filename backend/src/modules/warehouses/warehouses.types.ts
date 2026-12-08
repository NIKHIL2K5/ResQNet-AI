export interface CreateWarehouseInput {
  code: string;
  name: string;
  address: string;
  city: string;
  latitude: number;
  longitude: number;
  capacityKg: number;
  isAvailable?: boolean;
  imageUrl?: string;
  imagePublicId?: string;
  isSimulated?: boolean;
}

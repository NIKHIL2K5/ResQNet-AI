export interface CreateSupplierInput {
  code: string;
  name: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  latitude: number;
  longitude: number;
  categories: string[];
  leadTimeHours?: number;
  isSimulated?: boolean;
}

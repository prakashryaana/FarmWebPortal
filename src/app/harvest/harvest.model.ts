export interface Harvest {
  id?: string;
  harvestId: string;
  farmId: string;
  cropId: string;
  farmName?: string;
  cropName?: string;
  sowingDate: string;
  yield?: number | null;
  numberOfBags?: number | null;
  harvestDate?: string | null;
  estimatedHarvestDate?: string | null;
  estimatedYield?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateHarvestDto {
  harvestId: string;
  farmId: string;
  cropId: string;
  sowingDate: string;
  yield: number | null;
  numberOfBags: number | null;
  harvestDate: string | null;
  estimatedHarvestDate: string | null;
  estimatedYield: number | null;
}

export interface UpdateHarvestDto {
  harvestId?: string;
  farmId?: string;
  cropId?: string;
  sowingDate?: string;
  yield?: number | null;
  numberOfBags?: number | null;
  harvestDate?: string | null;
  estimatedHarvestDate?: string | null;
  estimatedYield?: number | null;
}

export interface FactoryGeoLocation {
  latitude: number;
  longitude: number;
}

export interface Factory {
  id?: string;
  factoryId: string;
  name: string;
  location: string;
  geoLocation?: FactoryGeoLocation;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateFactoryDto {
  factoryId?: string;
  name: string;
  location: string;
  geoLocation: FactoryGeoLocation;
}

export interface Transport {
  id?: string;
  transportId: string;
  harvestId: string;
  factoryId: string;
  vehicleNumber: string;
  numberOfBags: number;
  loadedPhotoUrls: string[];
  dispatchSealPhotoUrl: string;
  dispatchedAt: string;
  sealPhotoAtFactory?: string | null;
  sealVerified?: boolean | null;
  received: boolean;
  batchNumber?: string | null;
  receivedAt?: string | null;
  verifiedBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateTransportDto {
  transportId?: string;
  harvestId: string;
  factoryId: string;
  vehicleNumber: string;
  numberOfBags: number;
  loadedPhotoUrls: string[];
  dispatchSealPhotoUrl: string;
  dispatchedAt?: string | null;
}

export interface UpdateTransportDto {
  harvestId?: string;
  factoryId?: string;
  vehicleNumber?: string;
  numberOfBags?: number;
  loadedPhotoUrls?: string[];
  dispatchSealPhotoUrl?: string;
  dispatchedAt?: string | null;
  sealPhotoAtFactory?: string | null;
  sealVerified?: boolean | null;
  received?: boolean;
  batchNumber?: string | null;
  receivedAt?: string | null;
  verifiedBy?: string | null;
}

export interface ReceiveTransportDto {
  sealPhotoAtFactory: string;
  sealVerified: boolean;
  batchNumber?: string | null;
  receivedAt?: string | null;
  verifiedBy?: string | null;
}

export type ProcessingStatusType = 'In Progress' | 'Finished';

export interface Processing {
  id?: string;
  processingId: string;
  batchNumber: string;
  processingDate: string;
  startDateTime: string;
  finishDateTime?: string | null;
  startWeight: number;
  endWeight?: number | null;
  status: ProcessingStatusType;
  curcuminTestCertificateUrl?: string | null;
  createdBy?: string | null;
  updatedBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateProcessingDto {
  processingId?: string;
  batchNumber: string;
  processingDate: string;
  startDateTime: string;
  finishDateTime?: string | null;
  startWeight: number;
  endWeight?: number | null;
  status: ProcessingStatusType;
  curcuminTestCertificateUrl?: string | null;
}

export interface UpdateProcessingDto {
  processingDate?: string;
  startDateTime?: string;
  finishDateTime?: string | null;
  startWeight?: number;
  endWeight?: number | null;
  status?: ProcessingStatusType;
  curcuminTestCertificateUrl?: string | null;
}

export interface UpdateProcessingStatusDto {
  status: ProcessingStatusType;
  finishDateTime?: string | null;
  endWeight?: number | null;
  curcuminTestCertificateUrl?: string | null;
}

export interface BatchTraceFarm {
  farmId?: string | null;
  farmName?: string | null;
  ownerName?: string | null;
  village?: string | null;
  district?: string | null;
  state?: string | null;
}

export interface BatchTraceCrop {
  cropId?: string | null;
  cropName?: string | null;
  dateOfSowing?: string | null;
  expectedYield?: number | null;
  probableHarvestDate?: string | null;
}

export interface BatchTraceHarvest {
  harvestId?: string | null;
  sowingDate?: string | null;
  harvestDate?: string | null;
  estimatedHarvestDate?: string | null;
  yield?: number | null;
  estimatedYield?: number | null;
  numberOfBags: number;
}

export interface BatchTraceFactory {
  factoryId?: string | null;
  name?: string | null;
  location?: string | null;
}

export interface BatchTraceTransport {
  transportId?: string | null;
  vehicleNumber?: string | null;
  numberOfBags: number;
  dispatchedAt?: string | null;
  received: boolean;
  receivedAt?: string | null;
  sealVerified?: boolean | null;
  verifiedBy?: string | null;
  verifiedByName?: string | null;
  loadedPhotoUrls: string[];
  dispatchSealPhotoUrl?: string | null;
  sealPhotoAtFactory?: string | null;
}

export interface BatchTraceProcessing {
  processingId?: string | null;
  processingDate: string;
  startDateTime: string;
  finishDateTime?: string | null;
  startWeight: number;
  endWeight?: number | null;
  recoveryPercent?: number | null;
  status: ProcessingStatusType;
  curcuminTestCertificateUrl?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface BatchTrace {
  batchNumber: string;
  farm?: BatchTraceFarm | null;
  crop?: BatchTraceCrop | null;
  harvest?: BatchTraceHarvest | null;
  factory?: BatchTraceFactory | null;
  transport?: BatchTraceTransport | null;
  processing?: BatchTraceProcessing | null;
}

import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import {
  BatchTrace,
  CreateProcessingDto,
  Processing,
  ProcessingStatusType,
  UpdateProcessingDto,
  UpdateProcessingStatusDto
} from './processing.model';

@Injectable({
  providedIn: 'root'
})
export class ProcessingService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.baseApiUrl}api/Processing`;

  private normalizeStatus(raw: any): ProcessingStatusType {
    const s = String(raw ?? '').trim().toLowerCase();
    return s === 'finished' || s === 'completed' ? 'Finished' : 'In Progress';
  }

  private normalize(raw: any): Processing {
    return {
      id: raw.id ?? raw.Id ?? raw._id,
      processingId: raw.processingId ?? raw.ProcessingId ?? '',
      batchNumber: raw.batchNumber ?? raw.BatchNumber ?? '',
      processingDate: raw.processingDate ?? raw.ProcessingDate ?? '',
      startDateTime: raw.startDateTime ?? raw.StartDateTime ?? '',
      finishDateTime: raw.finishDateTime ?? raw.FinishDateTime ?? null,
      startWeight: Number(raw.startWeight ?? raw.StartWeight ?? 0),
      endWeight: raw.endWeight ?? raw.EndWeight ?? null,
      status: this.normalizeStatus(raw.status ?? raw.Status),
      curcuminTestCertificateUrl: raw.curcuminTestCertificateUrl ?? raw.CurcuminTestCertificateUrl ?? null,
      createdBy: raw.createdBy ?? raw.CreatedBy ?? null,
      updatedBy: raw.updatedBy ?? raw.UpdatedBy ?? null,
      createdAt: raw.createdAt ?? raw.CreatedAt,
      updatedAt: raw.updatedAt ?? raw.UpdatedAt
    };
  }

  private normalizeList(data: any): Processing[] {
    const arr = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : []);
    return arr.map((item: any) => this.normalize(item));
  }

  getAll(status?: ProcessingStatusType): Observable<Processing[]> {
    let params = new HttpParams();
    if (status) {
      params = params.set('status', status);
    }
    return this.http.get<any>(this.apiUrl, { params }).pipe(
      map(res => this.normalizeList(res)),
      catchError(() => of([]))
    );
  }

  getByBatchNumber(batchNumber: string): Observable<Processing[]> {
    if (!batchNumber) return of([]);
    return this.http.get<any>(`${this.apiUrl}/batch/${encodeURIComponent(batchNumber.trim())}`).pipe(
      map(res => this.normalizeList(res)),
      catchError(() => of([]))
    );
  }

  traceByBatchNumber(batchNumber: string): Observable<BatchTrace> {
    const clean = encodeURIComponent((batchNumber || '').trim());
    return this.http.get<any>(`${this.apiUrl}/trace/${clean}`).pipe(
      map(raw => this.normalizeTrace(raw))
    );
  }

  private normalizeTrace(raw: any): BatchTrace {
    const farm = raw?.farm ?? raw?.Farm;
    const crop = raw?.crop ?? raw?.Crop;
    const harvest = raw?.harvest ?? raw?.Harvest;
    const factory = raw?.factory ?? raw?.Factory;
    const transport = raw?.transport ?? raw?.Transport;
    const proc = raw?.processing ?? raw?.Processing;

    return {
      batchNumber: raw?.batchNumber ?? raw?.BatchNumber ?? '',
      farm: farm ? {
        farmId: farm.farmId ?? farm.FarmId ?? null,
        farmName: farm.farmName ?? farm.FarmName ?? null,
        ownerName: farm.ownerName ?? farm.OwnerName ?? null,
        village: farm.village ?? farm.Village ?? null,
        district: farm.district ?? farm.District ?? null,
        state: farm.state ?? farm.State ?? null
      } : null,
      crop: crop ? {
        cropId: crop.cropId ?? crop.CropId ?? null,
        cropName: crop.cropName ?? crop.CropName ?? null,
        dateOfSowing: crop.dateOfSowing ?? crop.DateOfSowing ?? null,
        expectedYield: crop.expectedYield ?? crop.ExpectedYield ?? null,
        probableHarvestDate: crop.probableHarvestDate ?? crop.ProbableHarvestDate ?? null
      } : null,
      harvest: harvest ? {
        harvestId: harvest.harvestId ?? harvest.HarvestId ?? null,
        sowingDate: harvest.sowingDate ?? harvest.SowingDate ?? null,
        harvestDate: harvest.harvestDate ?? harvest.HarvestDate ?? null,
        estimatedHarvestDate: harvest.estimatedHarvestDate ?? harvest.EstimatedHarvestDate ?? null,
        yield: harvest.yield ?? harvest.Yield ?? null,
        estimatedYield: harvest.estimatedYield ?? harvest.EstimatedYield ?? null,
        numberOfBags: Number(harvest.numberOfBags ?? harvest.NumberOfBags ?? 0)
      } : null,
      factory: factory ? {
        factoryId: factory.factoryId ?? factory.FactoryId ?? null,
        name: factory.name ?? factory.Name ?? null,
        location: factory.location ?? factory.Location ?? null
      } : null,
      transport: transport ? {
        transportId: transport.transportId ?? transport.TransportId ?? null,
        vehicleNumber: transport.vehicleNumber ?? transport.VehicleNumber ?? null,
        numberOfBags: Number(transport.numberOfBags ?? transport.NumberOfBags ?? 0),
        dispatchedAt: transport.dispatchedAt ?? transport.DispatchedAt ?? null,
        received: Boolean(transport.received ?? transport.Received),
        receivedAt: transport.receivedAt ?? transport.ReceivedAt ?? null,
        sealVerified: transport.sealVerified ?? transport.SealVerified ?? null,
        verifiedBy: transport.verifiedBy ?? transport.VerifiedBy ?? null,
        verifiedByName: transport.verifiedByName ?? transport.VerifiedByName ?? null,
        loadedPhotoUrls: Array.isArray(transport.loadedPhotoUrls ?? transport.LoadedPhotoUrls)
          ? (transport.loadedPhotoUrls ?? transport.LoadedPhotoUrls)
          : [],
        dispatchSealPhotoUrl: transport.dispatchSealPhotoUrl ?? transport.DispatchSealPhotoUrl ?? null,
        sealPhotoAtFactory: transport.sealPhotoAtFactory ?? transport.SealPhotoAtFactory ?? null
      } : null,
      processing: proc ? {
        processingId: proc.processingId ?? proc.ProcessingId ?? null,
        processingDate: proc.processingDate ?? proc.ProcessingDate ?? '',
        startDateTime: proc.startDateTime ?? proc.StartDateTime ?? '',
        finishDateTime: proc.finishDateTime ?? proc.FinishDateTime ?? null,
        startWeight: Number(proc.startWeight ?? proc.StartWeight ?? 0),
        endWeight: proc.endWeight ?? proc.EndWeight ?? null,
        recoveryPercent: proc.recoveryPercent ?? proc.RecoveryPercent ?? null,
        status: this.normalizeStatus(proc.status ?? proc.Status),
        curcuminTestCertificateUrl: proc.curcuminTestCertificateUrl ?? proc.CurcuminTestCertificateUrl ?? null,
        createdAt: proc.createdAt ?? proc.CreatedAt,
        updatedAt: proc.updatedAt ?? proc.UpdatedAt
      } : null
    };
  }

  create(payload: CreateProcessingDto): Observable<Processing> {
    return this.http.post<any>(this.apiUrl, payload).pipe(
      map(res => (res && typeof res === 'object' ? this.normalize(res) : this.normalize(payload)))
    );
  }

  update(processingId: string, payload: UpdateProcessingDto): Observable<any> {
    const cleanId = encodeURIComponent(processingId.trim());
    return this.http.put(`${this.apiUrl}/${cleanId}`, payload);
  }

  updateStatus(processingId: string, payload: UpdateProcessingStatusDto): Observable<Processing> {
    const cleanId = encodeURIComponent(processingId.trim());
    return this.http.put<any>(`${this.apiUrl}/${cleanId}/status`, payload).pipe(
      map(res => this.normalize(res))
    );
  }

  delete(processingId: string): Observable<any> {
    const cleanId = encodeURIComponent(processingId.trim());
    return this.http.delete(`${this.apiUrl}/${cleanId}`);
  }
}

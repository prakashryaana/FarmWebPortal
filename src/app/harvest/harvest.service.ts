import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { CreateHarvestDto, Harvest, UpdateHarvestDto } from './harvest.model';

@Injectable({
  providedIn: 'root'
})
export class HarvestService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.baseApiUrl}api/Harvest`;

  private normalizeHarvest(raw: any): Harvest {
    return {
      id: raw.id ?? raw.Id ?? raw._id,
      harvestId: raw.harvestId ?? raw.HarvestId ?? '',
      farmId: raw.farmId ?? raw.FarmId ?? '',
      cropId: raw.cropId ?? raw.CropId ?? '',
      farmName: raw.farmName ?? raw.FarmName,
      cropName: raw.cropName ?? raw.CropName,
      sowingDate: raw.sowingDate ?? raw.SowingDate ?? '',
      yield: raw.yield ?? raw.Yield ?? null,
      numberOfBags: raw.numberOfBags ?? raw.NumberOfBags ?? raw.noOfBags ?? raw.NoOfBags ?? null,
      harvestDate: raw.harvestDate ?? raw.HarvestDate ?? null,
      estimatedHarvestDate: raw.estimatedHarvestDate ?? raw.EstimatedHarvestDate ?? null,
      estimatedYield: raw.estimatedYield ?? raw.EstimatedYield ?? null,
      createdAt: raw.createdAt ?? raw.CreatedAt,
      updatedAt: raw.updatedAt ?? raw.UpdatedAt
    };
  }

  private normalizeList(data: any): Harvest[] {
    const arr = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : []);
    return arr.map((item: any) => this.normalizeHarvest(item));
  }

  getAll(): Observable<Harvest[]> {
    return this.http.get<any>(this.apiUrl).pipe(
      map(res => this.normalizeList(res)),
      catchError(() =>
        this.http.get<any>(`${this.apiUrl}/GetAllHarvests`).pipe(
          map(res => this.normalizeList(res)),
          catchError(() => of([]))
        )
      )
    );
  }

  getByFarm(farmId: string): Observable<Harvest[]> {
    if (!farmId) return of([]);
    const trimmedFarmId = farmId.trim();
    const cleanFarmId = encodeURIComponent(trimmedFarmId);
    return this.http.get<any>(`${this.apiUrl}/farm/${cleanFarmId}`).pipe(
      map(res => this.normalizeList(res).filter(h => !h.farmId || h.farmId === trimmedFarmId)),
      catchError(err => {
        if (err?.status === 404 || err?.status === 405) {
          return this.http.get<any>(`${this.apiUrl}`, { params: { farmId: trimmedFarmId } }).pipe(
            map(res => this.normalizeList(res).filter(h => h.farmId === trimmedFarmId)),
            catchError(() => of([]))
          );
        }
        return of([]);
      })
    );
  }

  getByCrop(cropId: string): Observable<Harvest[]> {
    if (!cropId) return of([]);
    const cleanCropId = encodeURIComponent(cropId.trim());
    return this.http.get<any>(`${this.apiUrl}/crop/${cleanCropId}`).pipe(
      map(res => this.normalizeList(res)),
      catchError(() => of([]))
    );
  }

  create(payload: CreateHarvestDto): Observable<Harvest> {
    return this.http.post<any>(this.apiUrl, payload).pipe(
      map(res => (res && typeof res === 'object' ? this.normalizeHarvest(res) : { ...payload })),
      catchError(err => {
        if (err?.status === 404 || err?.status === 405) {
          return this.http.post<any>(`${this.apiUrl}/AddHarvest`, payload).pipe(
            map(res => (res && typeof res === 'object' ? this.normalizeHarvest(res) : { ...payload }))
          );
        }
        throw err;
      })
    );
  }

  update(harvestId: string, payload: UpdateHarvestDto): Observable<any> {
    const cleanId = encodeURIComponent(harvestId.trim());
    return this.http.put(`${this.apiUrl}/${cleanId}`, payload);
  }

  delete(harvestId: string): Observable<any> {
    const cleanId = encodeURIComponent(harvestId.trim());
    return this.http.delete(`${this.apiUrl}/${cleanId}`);
  }
}

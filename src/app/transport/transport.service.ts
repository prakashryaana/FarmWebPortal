import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import {
  CreateFactoryDto,
  CreateTransportDto,
  Factory,
  ReceiveTransportDto,
  Transport,
  UpdateTransportDto
} from './transport.model';

@Injectable({
  providedIn: 'root'
})
export class TransportService {
  private http = inject(HttpClient);
  private transportApiUrl = `${environment.baseApiUrl}api/Transport`;
  private factoryApiUrl = `${environment.baseApiUrl}api/Factory`;

  private normalizeTransport(raw: any): Transport {
    const photos = raw.loadedPhotoUrls ?? raw.LoadedPhotoUrls ?? [];
    return {
      id: raw.id ?? raw.Id ?? raw._id,
      transportId: raw.transportId ?? raw.TransportId ?? '',
      harvestId: raw.harvestId ?? raw.HarvestId ?? '',
      factoryId: raw.factoryId ?? raw.FactoryId ?? '',
      vehicleNumber: raw.vehicleNumber ?? raw.VehicleNumber ?? '',
      numberOfBags: Number(raw.numberOfBags ?? raw.NumberOfBags ?? 0),
      loadedPhotoUrls: Array.isArray(photos) ? photos.filter((p: any) => typeof p === 'string' && p.trim().length > 0) : [],
      dispatchSealPhotoUrl: raw.dispatchSealPhotoUrl ?? raw.DispatchSealPhotoUrl ?? '',
      dispatchedAt: raw.dispatchedAt ?? raw.DispatchedAt ?? '',
      sealPhotoAtFactory: raw.sealPhotoAtFactory ?? raw.SealPhotoAtFactory ?? null,
      sealVerified: raw.sealVerified ?? raw.SealVerified ?? null,
      received: Boolean(raw.received ?? raw.Received ?? false),
      batchNumber: raw.batchNumber ?? raw.BatchNumber ?? null,
      receivedAt: raw.receivedAt ?? raw.ReceivedAt ?? null,
      verifiedBy: raw.verifiedBy ?? raw.VerifiedBy ?? null,
      createdAt: raw.createdAt ?? raw.CreatedAt,
      updatedAt: raw.updatedAt ?? raw.UpdatedAt
    };
  }

  private normalizeTransportList(data: any): Transport[] {
    const arr = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : []);
    return arr.map((item: any) => this.normalizeTransport(item));
  }

  private normalizeFactory(raw: any): Factory {
    const geo = raw.geoLocation ?? raw.GeoLocation;
    return {
      id: raw.id ?? raw.Id ?? raw._id,
      factoryId: raw.factoryId ?? raw.FactoryId ?? '',
      name: raw.name ?? raw.Name ?? '',
      location: raw.location ?? raw.Location ?? '',
      geoLocation: geo
        ? {
            latitude: Number(geo.latitude ?? geo.Latitude ?? 0),
            longitude: Number(geo.longitude ?? geo.Longitude ?? 0)
          }
        : undefined,
      createdAt: raw.createdAt ?? raw.CreatedAt,
      updatedAt: raw.updatedAt ?? raw.UpdatedAt
    };
  }

  // ==================== TRANSPORT ENDPOINTS ====================

  getAll(): Observable<Transport[]> {
    return this.http.get<any>(this.transportApiUrl).pipe(
      map(res => this.normalizeTransportList(res)),
      catchError(() => of([]))
    );
  }

  getByTransportId(transportId: string): Observable<Transport | null> {
    if (!transportId) return of(null);
    return this.http.get<any>(`${this.transportApiUrl}/${encodeURIComponent(transportId.trim())}`).pipe(
      map(res => (res ? this.normalizeTransport(res) : null)),
      catchError(() => of(null))
    );
  }

  getByHarvestId(harvestId: string): Observable<Transport[]> {
    if (!harvestId) return of([]);
    return this.http.get<any>(`${this.transportApiUrl}/harvest/${encodeURIComponent(harvestId.trim())}`).pipe(
      map(res => this.normalizeTransportList(res)),
      catchError(() => of([]))
    );
  }

  getByFactoryId(factoryId: string, received?: boolean): Observable<Transport[]> {
    if (!factoryId) return of([]);
    let params = new HttpParams();
    if (received !== undefined) {
      params = params.set('received', String(received));
    }
    return this.http
      .get<any>(`${this.transportApiUrl}/factory/${encodeURIComponent(factoryId.trim())}`, { params })
      .pipe(
        map(res => this.normalizeTransportList(res)),
        catchError(() => of([]))
      );
  }

  getByBatchNumber(batchNumber: string): Observable<Transport[]> {
    if (!batchNumber) return of([]);
    return this.http.get<any>(`${this.transportApiUrl}/batch/${encodeURIComponent(batchNumber.trim())}`).pipe(
      map(res => this.normalizeTransportList(res)),
      catchError(() => of([]))
    );
  }

  create(payload: CreateTransportDto): Observable<Transport> {
    return this.http.post<any>(this.transportApiUrl, payload).pipe(
      map(res => (res && typeof res === 'object' ? this.normalizeTransport(res) : this.normalizeTransport(payload)))
    );
  }

  receive(transportId: string, payload: ReceiveTransportDto): Observable<Transport> {
    const cleanId = encodeURIComponent(transportId.trim());
    return this.http.put<any>(`${this.transportApiUrl}/${cleanId}/receive`, payload).pipe(
      map(res => this.normalizeTransport(res))
    );
  }

  update(transportId: string, payload: UpdateTransportDto): Observable<any> {
    const cleanId = encodeURIComponent(transportId.trim());
    return this.http.put(`${this.transportApiUrl}/${cleanId}`, payload);
  }

  delete(transportId: string): Observable<any> {
    const cleanId = encodeURIComponent(transportId.trim());
    return this.http.delete(`${this.transportApiUrl}/${cleanId}`);
  }

  // ==================== FACTORY ENDPOINTS ====================

  getFactories(): Observable<Factory[]> {
    return this.http.get<any>(this.factoryApiUrl).pipe(
      map(res => {
        const arr = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        return arr.map((f: any) => this.normalizeFactory(f));
      }),
      catchError(() => of([]))
    );
  }

  createFactory(payload: CreateFactoryDto): Observable<Factory> {
    return this.http.post<any>(this.factoryApiUrl, payload).pipe(
      map(res => this.normalizeFactory(res))
    );
  }
}

import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpEvent, HttpEventType } from '@angular/common/http';
import { forkJoin } from 'rxjs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { AuthService } from '../auth/auth.service';
import { DashboardService } from '../home-dashboard/dashboard.service';
import { Harvest } from '../harvest/harvest.model';
import { HarvestService } from '../harvest/harvest.service';
import { UploadService } from '../file-upload/upload.service';
import { FileServerService } from '../file-upload/file-server.service';
import { UserProfileService } from '../user-profile/user-profile.service';
import { UserService } from '../users/user.service';
import {
  CreateFactoryDto,
  CreateTransportDto,
  Factory,
  ReceiveTransportDto,
  Transport,
  UpdateTransportDto
} from './transport.model';
import { TransportService } from './transport.service';
import { BatchBagLabelInfo } from '../processing/batch-qr-label.service';
import { BagTagModalComponent } from '../processing/bag-tag-modal/bag-tag-modal.component';

interface FarmLookupItem {
  farmId: string;
  farmName: string;
  crops: { cropId: string; cropName: string }[];
}

@Component({
  selector: 'app-transport',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    DatePipe,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    BagTagModalComponent
  ],
  templateUrl: './transport.component.html',
  styleUrl: './transport.component.css'
})
export class TransportComponent implements OnInit {
  private transportService = inject(TransportService);
  private harvestService = inject(HarvestService);
  private dashboardService = inject(DashboardService);
  private authService = inject(AuthService);
  private uploadService = inject(UploadService);
  private fileServerService = inject(FileServerService);
  private userProfileService = inject(UserProfileService);
  private userService = inject(UserService);
  private snackBar = inject(MatSnackBar);
  private cdr = inject(ChangeDetectorRef);

  get isAdmin(): boolean {
    return this.authService.hasRole('EASYGROWADMIN');
  }

  farms: FarmLookupItem[] = [];
  harvests: Harvest[] = [];
  factories: Factory[] = [];
  transports: Transport[] = [];

  isLoadingList = true;
  isLoadingOptions = true;
  isSaving = false;
  isUploadingLoaded = false;
  isUploadingDispatchSeal = false;

  editingTransportId: string | null = null;
  loadedPhotoUrls: string[] = [];
  dispatchSealPhotoUrl = '';

  // Filters
  searchQuery = '';
  statusFilter: 'ALL' | 'IN_TRANSIT' | 'RECEIVED' = 'ALL';
  factoryFilter = 'ALL';

  // Receive at Factory Modal
  receivingTransport: Transport | null = null;
  isReceiving = false;
  isUploadingFactorySeal = false;
  factorySealPhotoUrl = '';
  currentUserName = '';
  usersMap = new Map<string, string>();

  // Quick Add Factory Modal (Admin)
  showAddFactoryModal = false;
  isSavingFactory = false;

  // Image Lightbox Modal
  previewImageUrl: string | null = null;
  previewImageCaption = '';

  // Printable Bag QR Tags Modal
  bagTagModalInfo: BatchBagLabelInfo | null = null;

  private generatedTransportIds = new Set<string>();

  transportForm = new FormGroup({
    transportId: new FormControl(''),
    harvestId: new FormControl('', [Validators.required]),
    factoryId: new FormControl('', [Validators.required]),
    vehicleNumber: new FormControl('', [Validators.required]),
    numberOfBags: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
    dispatchedAt: new FormControl(this.getNowDateTimeLocalString(), [Validators.required])
  });

  receiveForm = new FormGroup({
    sealVerified: new FormControl<boolean>(true, [Validators.required]),
    receivedAt: new FormControl({ value: this.getNowDateTimeLocalString(), disabled: true }),
    verifiedBy: new FormControl({ value: '', disabled: true })
  });

  factoryForm = new FormGroup({
    name: new FormControl('', [Validators.required]),
    location: new FormControl('', [Validators.required]),
    latitude: new FormControl<number | null>(0, [Validators.required]),
    longitude: new FormControl<number | null>(0, [Validators.required])
  });

  ngOnInit(): void {
    this.loadUsersAndProfile();
    this.loadFactories();
    this.loadFarmsHarvestsAndTransports();
  }

  private loadUsersAndProfile(): void {
    this.userService.getUsers().subscribe({
      next: (users) => {
        if (Array.isArray(users)) {
          for (const u of users) {
            const name = (u.name || '').trim();
            if (name) {
              if (u.userId) this.usersMap.set(u.userId.trim(), name);
              if ((u as any).id) this.usersMap.set(String((u as any).id).trim(), name);
              if ((u as any)._id) this.usersMap.set(String((u as any)._id).trim(), name);
              if (u.mobile) this.usersMap.set(u.mobile.trim(), name);
              if (u.email) this.usersMap.set(u.email.trim(), name);
            }
          }
          this.cdr.markForCheck();
        }
      },
      error: () => {}
    });

    this.userProfileService.getMyProfile().subscribe({
      next: (profile) => {
        if (profile?.name) {
          const trimmedName = profile.name.trim();
          this.currentUserName = trimmedName;
          const uid = (profile as any).userId || (profile as any).id || this.authService.currentUser?.userId;
          if (uid) {
            this.usersMap.set(String(uid).trim(), trimmedName);
          }
          this.cdr.markForCheck();
        }
      },
      error: () => {}
    });
  }

  private getNowDateTimeLocalString(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${d}T${hh}:${mm}`;
  }

  private toDateTimeLocalString(dateVal: string | null | undefined): string {
    if (!dateVal) return this.getNowDateTimeLocalString();
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return this.getNowDateTimeLocalString();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day}T${hh}:${mm}`;
  }

  private toIsoDateTimeOrNull(dateTimeLocal: string | null | undefined): string | null {
    if (!dateTimeLocal || !dateTimeLocal.trim()) return null;
    const d = new Date(dateTimeLocal);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }

  generateTransportId(): string {
    const existingIds = new Set<string>([
      ...this.generatedTransportIds,
      ...this.transports.map(t => (t.transportId || '').trim().toUpperCase()).filter(Boolean)
    ]);

    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');

    let candidate = '';
    do {
      let suffix = '';
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
      } else {
        suffix = `${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
      }
      candidate = `TRN-${y}${m}${d}-${suffix}`;
    } while (existingIds.has(candidate.toUpperCase()));

    this.generatedTransportIds.add(candidate.toUpperCase());
    return candidate;
  }

  loadFactories(): void {
    this.transportService.getFactories().subscribe({
      next: (list) => {
        this.factories = list;
        this.cdr.markForCheck();
      },
      error: (err) => {
        console.warn('Could not load factories', err);
        this.factories = [];
        this.cdr.markForCheck();
      }
    });
  }

  loadFarmsHarvestsAndTransports(): void {
    this.isLoadingOptions = true;
    this.isLoadingList = true;

    this.dashboardService.getAllFarmCrops().subscribe({
      next: (data: any[]) => {
        const list = Array.isArray(data) ? data : [];
        this.farms = list.map(farm => {
          const farmId = farm.farmId || farm.Id || '';
          const farmName = farm.farmName || farm.FarmName || 'Unnamed Farm';
          let cropsRaw: any[] = [];
          if (Array.isArray(farm.cropDetail) && farm.cropDetail.length > 0) {
            cropsRaw = farm.cropDetail;
          } else if (Array.isArray(farm.crops) && farm.crops.length > 0) {
            cropsRaw = farm.crops.map((c: any) =>
              typeof c === 'string' ? { cropId: c, cropName: `Crop ${c}` } : c
            );
          }
          const crops = cropsRaw.map(c => ({
            cropId: c.cropId || c.Id || String(c),
            cropName: c.cropName || c.CropName || 'Unnamed Crop'
          }));
          return { farmId, farmName, crops };
        });

        this.loadHarvestOptionsAndTransports();
      },
      error: (err) => {
        console.error('Failed to load farms for transport', err);
        this.farms = [];
        this.loadHarvestOptionsAndTransports();
      }
    });
  }

  private loadHarvestOptionsAndTransports(): void {
    if (this.isAdmin) {
      this.harvestService.getAll().subscribe({
        next: (records) => {
          this.harvests = this.sortHarvests(records);
          this.isLoadingOptions = false;
          this.loadTransports();
          this.cdr.markForCheck();
        },
        error: () => {
          this.harvests = [];
          this.isLoadingOptions = false;
          this.loadTransports();
          this.cdr.markForCheck();
        }
      });
      return;
    }

    const farmIds = this.farms.map(f => f.farmId).filter(Boolean);
    if (farmIds.length === 0) {
      this.harvests = [];
      this.transports = [];
      this.isLoadingOptions = false;
      this.isLoadingList = false;
      this.cdr.markForCheck();
      return;
    }

    forkJoin(farmIds.map(id => this.harvestService.getByFarm(id))).subscribe({
      next: (groups) => {
        const seen = new Set<string>();
        const merged: Harvest[] = [];
        for (const grp of groups) {
          for (const rec of grp) {
            const key = rec.harvestId || rec.id || '';
            if (key && !seen.has(key)) {
              seen.add(key);
              merged.push(rec);
            }
          }
        }
        this.harvests = this.sortHarvests(merged);
        this.isLoadingOptions = false;
        this.loadTransports();
        this.cdr.markForCheck();
      },
      error: () => {
        this.harvests = [];
        this.transports = [];
        this.isLoadingOptions = false;
        this.isLoadingList = false;
        this.cdr.markForCheck();
      }
    });
  }

  private sortHarvests(records: Harvest[]): Harvest[] {
    return [...records].sort((a, b) => {
      const tA = new Date(a.harvestDate || a.createdAt || a.sowingDate || 0).getTime();
      const tB = new Date(b.harvestDate || b.createdAt || b.sowingDate || 0).getTime();
      return tB - tA;
    });
  }

  loadTransports(): void {
    this.isLoadingList = true;

    const sortTransports = (records: Transport[]) =>
      [...records].sort((a, b) => {
        const tA = new Date(a.dispatchedAt || a.createdAt || 0).getTime();
        const tB = new Date(b.dispatchedAt || b.createdAt || 0).getTime();
        return tB - tA;
      });

    if (this.isAdmin) {
      this.transportService.getAll().subscribe({
        next: (records) => {
          this.transports = sortTransports(records);
          this.isLoadingList = false;
          this.updateNumberOfBagsValidators();
          this.cdr.markForCheck();
        },
        error: () => {
          this.transports = [];
          this.isLoadingList = false;
          this.cdr.markForCheck();
        }
      });
      return;
    }

    // Non-admin users: load only transports linked to their related harvests
    const harvestIds = this.harvests.map(h => h.harvestId).filter(Boolean);
    if (harvestIds.length === 0) {
      this.transports = [];
      this.isLoadingList = false;
      this.cdr.markForCheck();
      return;
    }

    forkJoin(harvestIds.map(hid => this.transportService.getByHarvestId(hid))).subscribe({
      next: (groups) => {
        const seen = new Set<string>();
        const merged: Transport[] = [];
        for (const grp of groups) {
          for (const rec of grp) {
            const key = rec.transportId || rec.id || '';
            if (key && !seen.has(key)) {
              seen.add(key);
              merged.push(rec);
            }
          }
        }
        this.transports = sortTransports(merged);
        this.isLoadingList = false;
        this.updateNumberOfBagsValidators();
        this.cdr.markForCheck();
      },
      error: () => {
        this.transports = [];
        this.isLoadingList = false;
        this.cdr.markForCheck();
      }
    });
  }

  getHarvestBagsInfo(harvest: Harvest | undefined): { harvestedBags: number; alreadyDispatched: number; maxAllowed: number } | null {
    if (!harvest || harvest.numberOfBags === null || harvest.numberOfBags === undefined) {
      return null;
    }

    const harvestedBags = Number(harvest.numberOfBags);
    if (isNaN(harvestedBags)) return null;

    const alreadyDispatched = this.transports
      .filter(t =>
        t.harvestId === harvest.harvestId &&
        (!this.editingTransportId || (t.transportId !== this.editingTransportId && t.id !== this.editingTransportId))
      )
      .reduce((sum, t) => sum + (Number(t.numberOfBags) || 0), 0);

    return {
      harvestedBags,
      alreadyDispatched,
      maxAllowed: Math.max(0, harvestedBags - alreadyDispatched)
    };
  }

  get availableHarvests(): Harvest[] {
    const selectedHarvestId = this.transportForm.get('harvestId')?.value;
    return this.harvests.filter(h => {
      if (this.editingTransportId && h.harvestId === selectedHarvestId) {
        return true;
      }
      const info = this.getHarvestBagsInfo(h);
      if (info === null) {
        return false;
      }
      return info.maxAllowed > 0;
    });
  }

  get selectedHarvestBagsInfo(): { harvestedBags: number; alreadyDispatched: number; maxAllowed: number } | null {
    const harvestId = this.transportForm.get('harvestId')?.value;
    if (!harvestId) return null;
    const harvest = this.harvests.find(h => h.harvestId === harvestId);
    return this.getHarvestBagsInfo(harvest);
  }

  get maxAllowedBags(): number | null {
    return this.selectedHarvestBagsInfo ? this.selectedHarvestBagsInfo.maxAllowed : null;
  }

  private updateNumberOfBagsValidators(): void {
    const bagsCtrl = this.transportForm.get('numberOfBags');
    if (!bagsCtrl) return;

    const maxBags = this.maxAllowedBags;
    if (maxBags !== null) {
      bagsCtrl.setValidators([Validators.required, Validators.min(0), Validators.max(maxBags)]);
    } else {
      bagsCtrl.setValidators([Validators.required, Validators.min(0)]);
    }
    bagsCtrl.updateValueAndValidity({ emitEvent: false });
  }

  onHarvestChange(harvestId: string): void {
    this.updateNumberOfBagsValidators();
    const info = this.selectedHarvestBagsInfo;
    if (info && !this.editingTransportId) {
      this.transportForm.patchValue({ numberOfBags: info.maxAllowed });
    }
  }

  // ==================== PHOTO UPLOADS ====================

  private extractUploadedPath(body: any): string {
    if (!body) return '';
    if (typeof body === 'string') return body.trim();
    const keys = ['fileName', 'FileName', 'fullPath', 'FullPath', 'filePath', 'FilePath', 'url', 'Url', 'path', 'Path'];
    for (const key of keys) {
      if (body[key] && typeof body[key] === 'string' && body[key].trim()) {
        return body[key].trim();
      }
    }
    if (body.data && typeof body.data === 'object') {
      return this.extractUploadedPath(body.data);
    }
    return '';
  }

  resolvePhotoUrl(path: string | null | undefined): string {
    if (!path || !path.trim()) return '';
    const trimmed = path.trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
      return trimmed;
    }
    return this.fileServerService.getImageUrl(trimmed) || trimmed;
  }

  onLoadedPhotosSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const files = Array.from(input.files);
    input.value = '';
    this.isUploadingLoaded = true;
    let remaining = files.length;

    for (const file of files) {
      this.uploadService.upload(file).subscribe({
        next: (httpEvent: HttpEvent<any>) => {
          if (httpEvent.type === HttpEventType.Response) {
            const path = this.extractUploadedPath(httpEvent.body);
            if (path) {
              this.loadedPhotoUrls = [...this.loadedPhotoUrls, path];
            }
            remaining--;
            if (remaining <= 0) {
              this.isUploadingLoaded = false;
              this.cdr.markForCheck();
            }
          }
        },
        error: (err) => {
          console.error('Failed to upload loaded photo', err);
          remaining--;
          if (remaining <= 0) {
            this.isUploadingLoaded = false;
            this.cdr.markForCheck();
          }
          this.snackBar.open('Failed to upload one or more proof of load photos.', 'Close', {
            duration: 4000,
            panelClass: ['centered-error-snackbar']
          });
        }
      });
    }
  }

  removeLoadedPhoto(index: number): void {
    this.loadedPhotoUrls = this.loadedPhotoUrls.filter((_, i) => i !== index);
  }

  onDispatchSealPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    input.value = '';
    this.isUploadingDispatchSeal = true;

    this.uploadService.upload(file).subscribe({
      next: (httpEvent: HttpEvent<any>) => {
        if (httpEvent.type === HttpEventType.Response) {
          const path = this.extractUploadedPath(httpEvent.body);
          if (path) {
            this.dispatchSealPhotoUrl = path;
          }
          this.isUploadingDispatchSeal = false;
          this.cdr.markForCheck();
        }
      },
      error: (err) => {
        console.error('Failed to upload dispatch seal photo', err);
        this.isUploadingDispatchSeal = false;
        this.snackBar.open('Failed to upload dispatch seal photo.', 'Close', {
          duration: 4000,
          panelClass: ['centered-error-snackbar']
        });
        this.cdr.markForCheck();
      }
    });
  }

  removeDispatchSealPhoto(): void {
    this.dispatchSealPhotoUrl = '';
  }

  onFactorySealPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    input.value = '';
    this.isUploadingFactorySeal = true;

    this.uploadService.upload(file).subscribe({
      next: (httpEvent: HttpEvent<any>) => {
        if (httpEvent.type === HttpEventType.Response) {
          const path = this.extractUploadedPath(httpEvent.body);
          if (path) {
            this.factorySealPhotoUrl = path;
          }
          this.isUploadingFactorySeal = false;
          this.cdr.markForCheck();
        }
      },
      error: (err) => {
        console.error('Failed to upload factory seal photo', err);
        this.isUploadingFactorySeal = false;
        this.snackBar.open('Failed to upload factory seal photo.', 'Close', {
          duration: 4000,
          panelClass: ['centered-error-snackbar']
        });
        this.cdr.markForCheck();
      }
    });
  }

  // ==================== CREATE / UPDATE / DELETE TRANSPORT ====================

  get isDispatchFormReady(): boolean {
    return (
      this.transportForm.valid &&
      this.loadedPhotoUrls.length > 0 &&
      !!this.dispatchSealPhotoUrl &&
      !this.isSaving &&
      !this.isUploadingLoaded &&
      !this.isUploadingDispatchSeal
    );
  }

  onSubmit(): void {
    this.updateNumberOfBagsValidators();

    if (this.transportForm.invalid) {
      this.transportForm.markAllAsTouched();
      const maxBags = this.maxAllowedBags;
      if (this.transportForm.get('numberOfBags')?.hasError('max') && maxBags !== null) {
        this.snackBar.open(`No. of bags cannot exceed available harvested bags (max ${maxBags}).`, 'Close', {
          duration: 4000,
          panelClass: ['centered-warning-snackbar']
        });
      } else {
        this.snackBar.open('Please fill in all required transport fields.', 'Close', {
          duration: 3500,
          panelClass: ['centered-warning-snackbar']
        });
      }
      return;
    }

    const rawBags = Number(this.transportForm.get('numberOfBags')?.value ?? 0);
    if (this.maxAllowedBags !== null && rawBags > this.maxAllowedBags) {
      this.snackBar.open(`No. of bags cannot exceed available harvested bags (max ${this.maxAllowedBags}).`, 'Close', {
        duration: 4000,
        panelClass: ['centered-warning-snackbar']
      });
      return;
    }

    if (this.loadedPhotoUrls.length === 0) {
      this.snackBar.open('Please upload at least one proof of load photo.', 'Close', {
        duration: 3500,
        panelClass: ['centered-warning-snackbar']
      });
      return;
    }

    if (!this.dispatchSealPhotoUrl) {
      this.snackBar.open('Please upload the dispatch seal photo.', 'Close', {
        duration: 3500,
        panelClass: ['centered-warning-snackbar']
      });
      return;
    }

    const val = this.transportForm.getRawValue();
    const dispatchedIso = this.toIsoDateTimeOrNull(val.dispatchedAt);
    const vehicleNumber = (val.vehicleNumber || '').trim().toUpperCase();

    this.isSaving = true;

    if (this.editingTransportId) {
      const updatePayload: UpdateTransportDto = {
        harvestId: (val.harvestId || '').trim(),
        factoryId: (val.factoryId || '').trim(),
        vehicleNumber,
        numberOfBags: Number(val.numberOfBags ?? 0),
        loadedPhotoUrls: [...this.loadedPhotoUrls],
        dispatchSealPhotoUrl: this.dispatchSealPhotoUrl,
        dispatchedAt: dispatchedIso
      };

      this.transportService.update(this.editingTransportId, updatePayload).subscribe({
        next: () => {
          this.isSaving = false;
          this.snackBar.open('Transport record updated successfully!', 'Close', {
            duration: 3500,
            panelClass: ['centered-success-snackbar']
          });
          this.resetForm();
          this.loadTransports();
        },
        error: (err) => {
          this.isSaving = false;
          console.error('Failed to update transport', err);
          const msg = this.extractApiError(err, 'Failed to update transport record.');
          this.snackBar.open(msg, 'Close', {
            duration: 5000,
            panelClass: ['centered-error-snackbar']
          });
          this.cdr.markForCheck();
        }
      });
    } else {
      const createPayload: CreateTransportDto = {
        transportId: this.generateTransportId(),
        harvestId: (val.harvestId || '').trim(),
        factoryId: (val.factoryId || '').trim(),
        vehicleNumber,
        numberOfBags: Number(val.numberOfBags ?? 0),
        loadedPhotoUrls: [...this.loadedPhotoUrls],
        dispatchSealPhotoUrl: this.dispatchSealPhotoUrl,
        dispatchedAt: dispatchedIso
      };

      this.transportService.create(createPayload).subscribe({
        next: () => {
          this.isSaving = false;
          this.snackBar.open('Transport details saved successfully!', 'Close', {
            duration: 3500,
            panelClass: ['centered-success-snackbar']
          });
          this.resetForm();
          this.loadTransports();
        },
        error: (err) => {
          this.isSaving = false;
          console.error('Failed to create transport', err);
          const msg = this.extractApiError(err, 'Failed to save transport details.');
          this.snackBar.open(msg, 'Close', {
            duration: 5000,
            panelClass: ['centered-error-snackbar']
          });
          this.cdr.markForCheck();
        }
      });
    }
  }

  editTransport(record: Transport): void {
    this.editingTransportId = record.transportId || record.id || null;
    this.loadedPhotoUrls = [...(record.loadedPhotoUrls || [])];
    this.dispatchSealPhotoUrl = record.dispatchSealPhotoUrl || '';

    this.transportForm.patchValue({
      transportId: record.transportId,
      harvestId: record.harvestId,
      factoryId: record.factoryId,
      vehicleNumber: record.vehicleNumber,
      numberOfBags: record.numberOfBags,
      dispatchedAt: this.toDateTimeLocalString(record.dispatchedAt)
    });

    this.updateNumberOfBagsValidators();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  deleteTransport(record: Transport): void {
    const id = record.transportId || record.id;
    if (!id) return;
    const confirmed = window.confirm(`Delete transport record "${id}" (${record.vehicleNumber})?`);
    if (!confirmed) return;

    this.transportService.delete(id).subscribe({
      next: () => {
        this.snackBar.open('Transport record deleted.', 'Close', {
          duration: 3000,
          panelClass: ['centered-success-snackbar']
        });
        if (this.editingTransportId === id) {
          this.resetForm();
        }
        this.loadTransports();
      },
      error: (err) => {
        console.error('Failed to delete transport', err);
        this.snackBar.open('Failed to delete transport record.', 'Close', {
          duration: 4000,
          panelClass: ['centered-error-snackbar']
        });
      }
    });
  }

  resetForm(): void {
    this.editingTransportId = null;
    this.loadedPhotoUrls = [];
    this.dispatchSealPhotoUrl = '';
    this.transportForm.reset({
      transportId: '',
      harvestId: '',
      factoryId: '',
      vehicleNumber: '',
      numberOfBags: null,
      dispatchedAt: this.getNowDateTimeLocalString()
    });
    this.updateNumberOfBagsValidators();
  }

  // ==================== RECEIVE / VERIFY AT FACTORY ====================

  openReceiveModal(record: Transport): void {
    this.receivingTransport = record;
    this.factorySealPhotoUrl = record.sealPhotoAtFactory || '';
    this.receiveForm.reset({
      sealVerified: true,
      receivedAt: { value: this.getNowDateTimeLocalString(), disabled: true },
      verifiedBy: { value: this.currentUserName || '', disabled: true }
    });
  }

  closeReceiveModal(): void {
    this.receivingTransport = null;
    this.factorySealPhotoUrl = '';
    this.isReceiving = false;
  }

  submitReceive(): void {
    if (!this.receivingTransport) return;

    if (!this.factorySealPhotoUrl) {
      this.snackBar.open('Please upload the factory seal photo.', 'Close', {
        duration: 3500,
        panelClass: ['centered-warning-snackbar']
      });
      return;
    }

    const val = this.receiveForm.getRawValue();
    const sealVerified = Boolean(val.sealVerified);

    // Backend sets verifiedBy from authenticated JWT Actor (UserId)
    const payload: ReceiveTransportDto = {
      sealPhotoAtFactory: this.factorySealPhotoUrl,
      sealVerified,
      receivedAt: sealVerified ? this.toIsoDateTimeOrNull(val.receivedAt) : null
    };

    const transportId = this.receivingTransport.transportId || this.receivingTransport.id || '';
    this.isReceiving = true;

    this.transportService.receive(transportId, payload).subscribe({
      next: (updated) => {
        this.isReceiving = false;
        const receivedCopy = { ...this.receivingTransport!, ...(updated || {}) };
        this.closeReceiveModal();
        const assignedBatch = updated?.batchNumber;
        const snackRef = this.snackBar.open(
          sealVerified
            ? `Transport received & seal verified!${assignedBatch ? ' Batch: ' + assignedBatch : ''}`
            : 'Seal verification recorded (not verified).',
          sealVerified && assignedBatch ? 'Print Bag Tags' : 'Close',
          {
            duration: sealVerified && assignedBatch ? 6500 : 4000,
            panelClass: [sealVerified ? 'centered-success-snackbar' : 'centered-warning-snackbar']
          }
        );
        if (sealVerified && assignedBatch) {
          snackRef.onAction().subscribe(() => {
            this.openBagTagModal(receivedCopy);
          });
        }
        this.loadTransports();
      },
      error: (err) => {
        this.isReceiving = false;
        console.error('Failed to receive transport', err);
        const msg = this.extractApiError(err, 'Failed to record receipt at factory.');
        this.snackBar.open(msg, 'Close', {
          duration: 5000,
          panelClass: ['centered-error-snackbar']
        });
        this.cdr.markForCheck();
      }
    });
  }

  // ==================== PRINTABLE BAG QR TAGS ====================

  openBagTagModal(record: Transport): void {
    if (!record.batchNumber) return;
    const hs = this.getHarvestSummaryForRecord(record.harvestId);
    const fac = this.getFactoryLabel(record.factoryId);
    this.bagTagModalInfo = {
      batchNumber: record.batchNumber,
      numberOfBags: Math.max(1, Number(record.numberOfBags) || 1),
      farmName: hs.farmName,
      cropName: hs.cropName,
      factoryName: fac.name,
      vehicleNumber: record.vehicleNumber,
      receivedAt: record.receivedAt,
      isProcessed: false,
      layout: 'standard'
    };
  }

  closeBagTagModal(): void {
    this.bagTagModalInfo = null;
  }

  // ==================== QUICK ADD FACTORY (ADMIN) ====================

  openAddFactoryModal(): void {
    this.factoryForm.reset({ name: '', location: '', latitude: 0, longitude: 0 });
    this.showAddFactoryModal = true;
  }

  closeAddFactoryModal(): void {
    this.showAddFactoryModal = false;
    this.isSavingFactory = false;
  }

  submitFactory(): void {
    if (this.factoryForm.invalid) {
      this.factoryForm.markAllAsTouched();
      return;
    }
    const val = this.factoryForm.getRawValue();
    const payload: CreateFactoryDto = {
      name: (val.name || '').trim(),
      location: (val.location || '').trim(),
      geoLocation: {
        latitude: Number(val.latitude ?? 0),
        longitude: Number(val.longitude ?? 0)
      }
    };

    this.isSavingFactory = true;
    this.transportService.createFactory(payload).subscribe({
      next: (created) => {
        this.isSavingFactory = false;
        this.showAddFactoryModal = false;
        this.factories = [...this.factories, created];
        this.transportForm.patchValue({ factoryId: created.factoryId });
        this.snackBar.open('Factory added successfully!', 'Close', {
          duration: 3500,
          panelClass: ['centered-success-snackbar']
        });
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.isSavingFactory = false;
        console.error('Failed to add factory', err);
        const msg = this.extractApiError(err, 'Failed to create factory.');
        this.snackBar.open(msg, 'Close', {
          duration: 5000,
          panelClass: ['centered-error-snackbar']
        });
        this.cdr.markForCheck();
      }
    });
  }

  // ==================== PHOTO LIGHTBOX ====================

  openImagePreview(path: string | null | undefined, caption: string): void {
    const resolved = this.resolvePhotoUrl(path);
    if (!resolved) return;
    this.previewImageUrl = resolved;
    this.previewImageCaption = caption;
  }

  closeImagePreview(): void {
    this.previewImageUrl = null;
    this.previewImageCaption = '';
  }

  // ==================== DISPLAY HELPERS & FILTERS ====================

  private extractApiError(err: any, fallback: string): string {
    if (!err) return fallback;
    if (typeof err.error === 'string' && err.error.trim()) return err.error;
    if (err.error?.detail) return err.error.detail;
    if (err.error?.message) return err.error.message;
    if (err.error?.title) return err.error.title;
    return fallback;
  }

  getFarmName(farmId: string): string {
    return this.farms.find(f => f.farmId === farmId)?.farmName || farmId || '—';
  }

  getCropName(farmId: string, cropId: string): string {
    const farm = this.farms.find(f => f.farmId === farmId);
    const crop = farm?.crops.find(c => c.cropId === cropId);
    if (crop) return crop.cropName;
    for (const f of this.farms) {
      const found = f.crops.find(c => c.cropId === cropId);
      if (found) return found.cropName;
    }
    return cropId || '—';
  }

  getHarvestOptionLabel(h: Harvest): string {
    const farmName = this.getFarmName(h.farmId);
    const cropName = this.getCropName(h.farmId, h.cropId);
    const dateStr = h.harvestDate ? new Date(h.harvestDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
    const info = this.getHarvestBagsInfo(h);
    let bagsStr = '';
    if (info) {
      bagsStr = info.alreadyDispatched > 0
        ? ` • ${info.maxAllowed}/${info.harvestedBags} Bags left`
        : ` • ${info.maxAllowed} ${info.maxAllowed === 1 ? 'Bag' : 'Bags'}`;
    }
    const yieldStr = h.yield != null ? ` • ${h.yield} Kgs` : '';
    return `${farmName} — ${cropName}${dateStr ? ' (' + dateStr + ')' : ''}${yieldStr}${bagsStr}`;
  }

  getHarvestSummaryForRecord(harvestId: string): { farmName: string; cropName: string; harvestDate?: string | null } {
    const h = this.harvests.find(x => x.harvestId === harvestId);
    if (!h) {
      return { farmName: '—', cropName: harvestId || '—' };
    }
    return {
      farmName: this.getFarmName(h.farmId),
      cropName: this.getCropName(h.farmId, h.cropId),
      harvestDate: h.harvestDate
    };
  }

  getFactoryLabel(factoryId: string): { name: string; location: string } {
    const f = this.factories.find(x => x.factoryId === factoryId);
    if (!f) return { name: factoryId || '—', location: '' };
    return { name: f.name, location: f.location };
  }

  getVerifiedByName(verifiedBy: string | null | undefined): string {
    if (!verifiedBy || !verifiedBy.trim()) return '';
    const trimmed = verifiedBy.trim();
    return this.usersMap.get(trimmed) || trimmed;
  }

  getTransportStatus(record: Transport): { label: string; cssClass: string; icon: string } {
    if (record.received) {
      return { label: 'Received', cssClass: 'status-received', icon: 'verified' };
    }
    if (record.sealVerified === false) {
      return { label: 'Seal Failed', cssClass: 'status-failed', icon: 'gpp_bad' };
    }
    return { label: 'In Transit', cssClass: 'status-transit', icon: 'local_shipping' };
  }

  get filteredTransports(): Transport[] {
    let list = this.transports;

    if (this.statusFilter === 'IN_TRANSIT') {
      list = list.filter(t => !t.received);
    } else if (this.statusFilter === 'RECEIVED') {
      list = list.filter(t => t.received);
    }

    if (this.factoryFilter !== 'ALL') {
      list = list.filter(t => t.factoryId === this.factoryFilter);
    }

    const q = this.searchQuery.trim().toLowerCase();
    if (!q) return list;

    return list.filter(t => {
      const factory = this.getFactoryLabel(t.factoryId);
      const harvest = this.getHarvestSummaryForRecord(t.harvestId);
      return (
        (t.transportId || '').toLowerCase().includes(q) ||
        (t.vehicleNumber || '').toLowerCase().includes(q) ||
        (t.harvestId || '').toLowerCase().includes(q) ||
        (t.batchNumber || '').toLowerCase().includes(q) ||
        factory.name.toLowerCase().includes(q) ||
        factory.location.toLowerCase().includes(q) ||
        harvest.farmName.toLowerCase().includes(q) ||
        harvest.cropName.toLowerCase().includes(q)
      );
    });
  }

  get totalTransportsCount(): number {
    return this.filteredTransports.length;
  }

  get inTransitCount(): number {
    return this.filteredTransports.filter(t => !t.received).length;
  }

  get receivedCount(): number {
    return this.filteredTransports.filter(t => t.received).length;
  }

  get totalBagsCount(): number {
    return this.filteredTransports.reduce((sum, t) => sum + (Number(t.numberOfBags) || 0), 0);
  }
}

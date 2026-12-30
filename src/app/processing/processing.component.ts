import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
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
import { Factory, Transport } from '../transport/transport.model';
import { TransportService } from '../transport/transport.service';
import { UploadService } from '../file-upload/upload.service';
import { FileServerService } from '../file-upload/file-server.service';
import {
  BatchTrace,
  CreateProcessingDto,
  Processing,
  ProcessingStatusType,
  UpdateProcessingDto,
  UpdateProcessingStatusDto
} from './processing.model';
import { ProcessingService } from './processing.service';
import { BatchBagLabelInfo } from './batch-qr-label.service';
import { BagTagModalComponent } from './bag-tag-modal/bag-tag-modal.component';

interface FarmLookupItem {
  farmId: string;
  farmName: string;
  crops: { cropId: string; cropName: string }[];
}

interface ReceivedBatchOption {
  batchNumber: string;
  transport: Transport;
  farmName: string;
  cropName: string;
  factoryName: string;
  numberOfBags: number;
}

@Component({
  selector: 'app-processing',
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
  templateUrl: './processing.component.html',
  styleUrl: './processing.component.css'
})
export class ProcessingComponent implements OnInit {
  private processingService = inject(ProcessingService);
  private transportService = inject(TransportService);
  private harvestService = inject(HarvestService);
  private dashboardService = inject(DashboardService);
  private authService = inject(AuthService);
  private uploadService = inject(UploadService);
  private fileServerService = inject(FileServerService);
  private snackBar = inject(MatSnackBar);
  private cdr = inject(ChangeDetectorRef);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  get isAdmin(): boolean {
    return this.authService.hasRole('EASYGROWADMIN');
  }

  farms: FarmLookupItem[] = [];
  harvests: Harvest[] = [];
  factories: Factory[] = [];
  receivedTransports: Transport[] = [];
  processingRecords: Processing[] = [];

  isLoadingOptions = true;
  isLoadingList = true;
  isSaving = false;

  editingProcessingId: string | null = null;

  // Filters
  searchQuery = '';
  statusFilter: 'ALL' | ProcessingStatusType = 'ALL';

  // Quick Status Update Modal
  statusModalRecord: Processing | null = null;
  isUpdatingStatus = false;
  isUploadingModalCert = false;
  modalCertificateUrl = '';

  // Image Preview Lightbox
  previewImageUrl: string | null = null;
  previewImageCaption = '';

  // Trace Batch Modal
  showTraceModal = false;
  traceBatchInput = '';
  isLoadingTrace = false;
  traceError = '';
  traceData: BatchTrace | null = null;

  // Customize & Print Bag Tags Modal
  bagTagModalInfo: BatchBagLabelInfo | null = null;

  processingForm = new FormGroup({
    batchNumber: new FormControl('', [Validators.required]),
    processingDate: new FormControl(this.getTodayDateString(), [Validators.required]),
    startDateTime: new FormControl(this.getNowDateTimeLocalString(), [Validators.required]),
    startWeight: new FormControl<number | null>(null, [Validators.required, Validators.min(0)])
  });

  statusForm = new FormGroup({
    status: new FormControl<ProcessingStatusType>('In Progress', [Validators.required]),
    finishDateTime: new FormControl(''),
    endWeight: new FormControl<number | null>(null, [Validators.min(0)])
  });

  ngOnInit(): void {
    this.loadFactories();
    this.loadFarmsBatchesAndProcessing();

    this.route.queryParams.subscribe(params => {
      const traceParam = (params['trace'] || '').trim();
      if (traceParam) {
        this.openTraceModal(traceParam);
      }
    });
  }

  private getTodayDateString(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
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

  private toDateInputString(dateVal: string | null | undefined): string {
    if (!dateVal) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateVal.trim())) return dateVal.trim();
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private toDateTimeLocalString(dateVal: string | null | undefined): string {
    if (!dateVal) return '';
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day}T${hh}:${mm}`;
  }

  private toIsoDateOrNull(dateStr: string | null | undefined): string | null {
    if (!dateStr || !dateStr.trim()) return null;
    const d = new Date(`${dateStr.trim()}T00:00:00Z`);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }

  private toIsoDateTimeOrNull(dateTimeLocal: string | null | undefined): string | null {
    if (!dateTimeLocal || !dateTimeLocal.trim()) return null;
    const d = new Date(dateTimeLocal);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }

  private loadFactories(): void {
    this.transportService.getFactories().subscribe({
      next: (list) => {
        this.factories = list;
        this.cdr.markForCheck();
      },
      error: () => {
        this.factories = [];
      }
    });
  }

  loadFarmsBatchesAndProcessing(): void {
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

        this.loadHarvestsAndReceivedBatches();
      },
      error: () => {
        this.farms = [];
        this.loadHarvestsAndReceivedBatches();
      }
    });
  }

  private loadHarvestsAndReceivedBatches(): void {
    if (this.isAdmin) {
      forkJoin({
        harvests: this.harvestService.getAll(),
        transports: this.transportService.getAll()
      }).subscribe({
        next: ({ harvests, transports }) => {
          this.harvests = harvests;
          this.receivedTransports = transports.filter(t => t.received && !!t.batchNumber);
          this.isLoadingOptions = false;
          this.loadProcessingRecords();
          this.cdr.markForCheck();
        },
        error: () => {
          this.harvests = [];
          this.receivedTransports = [];
          this.isLoadingOptions = false;
          this.loadProcessingRecords();
          this.cdr.markForCheck();
        }
      });
      return;
    }

    const farmIds = this.farms.map(f => f.farmId).filter(Boolean);
    if (farmIds.length === 0) {
      this.harvests = [];
      this.receivedTransports = [];
      this.processingRecords = [];
      this.isLoadingOptions = false;
      this.isLoadingList = false;
      this.cdr.markForCheck();
      return;
    }

    forkJoin(farmIds.map(id => this.harvestService.getByFarm(id))).subscribe({
      next: (harvestGroups) => {
        const seenH = new Set<string>();
        const mergedHarvests: Harvest[] = [];
        for (const grp of harvestGroups) {
          for (const h of grp) {
            const key = h.harvestId || h.id || '';
            if (key && !seenH.has(key)) {
              seenH.add(key);
              mergedHarvests.push(h);
            }
          }
        }
        this.harvests = mergedHarvests;

        const harvestIds = mergedHarvests.map(h => h.harvestId).filter(Boolean);
        if (harvestIds.length === 0) {
          this.receivedTransports = [];
          this.processingRecords = [];
          this.isLoadingOptions = false;
          this.isLoadingList = false;
          this.cdr.markForCheck();
          return;
        }

        forkJoin(harvestIds.map(hid => this.transportService.getByHarvestId(hid))).subscribe({
          next: (tGroups) => {
            const seenT = new Set<string>();
            const mergedT: Transport[] = [];
            for (const grp of tGroups) {
              for (const t of grp) {
                const key = t.transportId || t.id || '';
                if (key && !seenT.has(key) && t.received && !!t.batchNumber) {
                  seenT.add(key);
                  mergedT.push(t);
                }
              }
            }
            this.receivedTransports = mergedT;
            this.isLoadingOptions = false;
            this.loadProcessingRecords();
            this.cdr.markForCheck();
          },
          error: () => {
            this.receivedTransports = [];
            this.processingRecords = [];
            this.isLoadingOptions = false;
            this.isLoadingList = false;
            this.cdr.markForCheck();
          }
        });
      },
      error: () => {
        this.harvests = [];
        this.receivedTransports = [];
        this.processingRecords = [];
        this.isLoadingOptions = false;
        this.isLoadingList = false;
        this.cdr.markForCheck();
      }
    });
  }

  loadProcessingRecords(): void {
    this.isLoadingList = true;

    const sortRecords = (records: Processing[]) =>
      [...records].sort((a, b) => {
        const tA = new Date(a.processingDate || a.startDateTime || a.createdAt || 0).getTime();
        const tB = new Date(b.processingDate || b.startDateTime || b.createdAt || 0).getTime();
        return tB - tA;
      });

    if (this.isAdmin) {
      this.processingService.getAll().subscribe({
        next: (records) => {
          this.processingRecords = sortRecords(records);
          this.isLoadingList = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.processingRecords = [];
          this.isLoadingList = false;
          this.cdr.markForCheck();
        }
      });
      return;
    }

    const allowedBatches = Array.from(
      new Set(this.receivedTransports.map(t => (t.batchNumber || '').trim()).filter(Boolean))
    );

    if (allowedBatches.length === 0) {
      this.processingRecords = [];
      this.isLoadingList = false;
      this.cdr.markForCheck();
      return;
    }

    forkJoin(allowedBatches.map(b => this.processingService.getByBatchNumber(b))).subscribe({
      next: (groups) => {
        const seen = new Set<string>();
        const merged: Processing[] = [];
        for (const grp of groups) {
          for (const rec of grp) {
            const key = rec.processingId || rec.id || '';
            if (key && !seen.has(key)) {
              seen.add(key);
              merged.push(rec);
            }
          }
        }
        this.processingRecords = sortRecords(merged);
        this.isLoadingList = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.processingRecords = [];
        this.isLoadingList = false;
        this.cdr.markForCheck();
      }
    });
  }

  // ==================== BATCH HELPERS ====================

  get receivedBatchOptions(): ReceivedBatchOption[] {
    return this.receivedTransports
      .filter(t => !!t.batchNumber)
      .map(t => {
        const h = this.harvests.find(x => x.harvestId === t.harvestId);
        const farmName = h ? this.getFarmName(h.farmId) : '—';
        const cropName = h ? this.getCropName(h.farmId, h.cropId) : '—';
        const factoryName = this.factories.find(f => f.factoryId === t.factoryId)?.name || t.factoryId || '—';
        return {
          batchNumber: t.batchNumber!,
          transport: t,
          farmName,
          cropName,
          factoryName,
          numberOfBags: t.numberOfBags
        };
      });
  }

  get availableBatchOptions(): ReceivedBatchOption[] {
    const usedBatches = new Set(
      this.processingRecords
        .filter(r => !this.editingProcessingId || (r.processingId || r.id) !== this.editingProcessingId)
        .map(r => (r.batchNumber || '').trim().toLowerCase())
        .filter(Boolean)
    );

    return this.receivedBatchOptions.filter(
      opt => !usedBatches.has(opt.batchNumber.trim().toLowerCase())
    );
  }

  getBatchContext(batchNumber: string): { farmName: string; cropName: string; factoryName: string; bags?: number } {
    const match = this.receivedBatchOptions.find(b => b.batchNumber === batchNumber);
    if (match) {
      return {
        farmName: match.farmName,
        cropName: match.cropName,
        factoryName: match.factoryName,
        bags: match.numberOfBags
      };
    }
    return { farmName: '—', cropName: '—', factoryName: '—' };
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

  // ==================== STATUS & CERTIFICATE HELPERS ====================

  get isModalFinished(): boolean {
    return this.statusForm.get('status')?.value === 'Finished';
  }

  onModalStatusChange(status: ProcessingStatusType): void {
    if (status === 'Finished' && !this.statusForm.get('finishDateTime')?.value) {
      this.statusForm.patchValue({ finishDateTime: this.getNowDateTimeLocalString() });
    }
    if (status !== 'Finished') {
      this.modalCertificateUrl = '';
    }
  }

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

  resolveFileUrl(path: string | null | undefined): string {
    if (!path || !path.trim()) return '';
    const trimmed = path.trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
      return trimmed;
    }
    return this.fileServerService.getImageUrl(trimmed) || trimmed;
  }

  getFileName(path: string | null | undefined): string {
    if (!path) return '';
    const parts = path.split(/[\\\/]/);
    return parts[parts.length - 1] || path;
  }

  isImageFile(path: string | null | undefined): boolean {
    if (!path) return false;
    return /\.(jpg|jpeg|png|gif|bmp|webp)(\?.*)?$/i.test(path.trim());
  }

  openCertificate(path: string | null | undefined, caption: string): void {
    const resolved = this.resolveFileUrl(path);
    if (!resolved) return;
    if (this.isImageFile(path)) {
      this.previewImageUrl = resolved;
      this.previewImageCaption = caption;
    } else {
      window.open(resolved, '_blank', 'noopener');
    }
  }

  closeImagePreview(): void {
    this.previewImageUrl = null;
    this.previewImageCaption = '';
  }

  onModalCertificateSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    input.value = '';
    this.isUploadingModalCert = true;

    this.uploadService.upload(file).subscribe({
      next: (httpEvent: HttpEvent<any>) => {
        if (httpEvent.type === HttpEventType.Response) {
          const path = this.extractUploadedPath(httpEvent.body);
          if (path) {
            this.modalCertificateUrl = path;
          }
          this.isUploadingModalCert = false;
          this.cdr.markForCheck();
        }
      },
      error: (err) => {
        console.error('Failed to upload curcumin test certificate', err);
        this.isUploadingModalCert = false;
        this.snackBar.open('Failed to upload curcumin test certificate.', 'Close', {
          duration: 4000,
          panelClass: ['centered-error-snackbar']
        });
        this.cdr.markForCheck();
      }
    });
  }

  // ==================== CREATE / UPDATE / DELETE PROCESSING ====================

  onSubmit(): void {
    if (this.processingForm.invalid) {
      this.processingForm.markAllAsTouched();
      this.snackBar.open('Please fill in all required processing fields.', 'Close', {
        duration: 3500,
        panelClass: ['centered-warning-snackbar']
      });
      return;
    }

    const val = this.processingForm.getRawValue();
    const processingDateIso = this.toIsoDateOrNull(val.processingDate);
    const startIso = this.toIsoDateTimeOrNull(val.startDateTime);

    if (!processingDateIso || !startIso) {
      this.snackBar.open('Please enter valid processing and start dates.', 'Close', {
        duration: 3500,
        panelClass: ['centered-warning-snackbar']
      });
      return;
    }

    this.isSaving = true;

    if (this.editingProcessingId) {
      const updatePayload: UpdateProcessingDto = {
        processingDate: processingDateIso,
        startDateTime: startIso,
        startWeight: Number(val.startWeight ?? 0)
      };

      this.processingService.update(this.editingProcessingId, updatePayload).subscribe({
        next: () => {
          this.isSaving = false;
          this.snackBar.open('Processing record updated successfully!', 'Close', {
            duration: 3500,
            panelClass: ['centered-success-snackbar']
          });
          this.resetForm();
          this.loadProcessingRecords();
        },
        error: (err) => {
          this.isSaving = false;
          console.error('Failed to update processing record', err);
          this.snackBar.open(this.extractApiError(err, 'Failed to update processing record.'), 'Close', {
            duration: 5000,
            panelClass: ['centered-error-snackbar']
          });
          this.cdr.markForCheck();
        }
      });
    } else {
      const createPayload: CreateProcessingDto = {
        batchNumber: (val.batchNumber || '').trim(),
        processingDate: processingDateIso,
        startDateTime: startIso,
        startWeight: Number(val.startWeight ?? 0),
        status: 'In Progress'
      };

      this.processingService.create(createPayload).subscribe({
        next: () => {
          this.isSaving = false;
          this.snackBar.open('Processing details saved successfully!', 'Close', {
            duration: 3500,
            panelClass: ['centered-success-snackbar']
          });
          this.resetForm();
          this.loadProcessingRecords();
        },
        error: (err) => {
          this.isSaving = false;
          console.error('Failed to create processing record', err);
          this.snackBar.open(this.extractApiError(err, 'Failed to save processing details.'), 'Close', {
            duration: 5000,
            panelClass: ['centered-error-snackbar']
          });
          this.cdr.markForCheck();
        }
      });
    }
  }

  editProcessing(record: Processing): void {
    this.editingProcessingId = record.processingId || record.id || null;

    this.processingForm.patchValue({
      batchNumber: record.batchNumber,
      processingDate: this.toDateInputString(record.processingDate),
      startDateTime: this.toDateTimeLocalString(record.startDateTime),
      startWeight: record.startWeight
    });
    // Keep Batch Number intact while editing
    this.processingForm.get('batchNumber')?.disable({ emitEvent: false });

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  deleteProcessing(record: Processing): void {
    const id = record.processingId || record.id;
    if (!id) return;
    const confirmed = window.confirm(`Delete processing record for batch "${record.batchNumber}"?`);
    if (!confirmed) return;

    this.processingService.delete(id).subscribe({
      next: () => {
        this.snackBar.open('Processing record deleted.', 'Close', {
          duration: 3000,
          panelClass: ['centered-success-snackbar']
        });
        if (this.editingProcessingId === id) {
          this.resetForm();
        }
        this.loadProcessingRecords();
      },
      error: (err) => {
        console.error('Failed to delete processing record', err);
        this.snackBar.open('Failed to delete processing record.', 'Close', {
          duration: 4000,
          panelClass: ['centered-error-snackbar']
        });
      }
    });
  }

  resetForm(): void {
    this.editingProcessingId = null;
    this.processingForm.get('batchNumber')?.enable({ emitEvent: false });
    this.processingForm.reset({
      batchNumber: '',
      processingDate: this.getTodayDateString(),
      startDateTime: this.getNowDateTimeLocalString(),
      startWeight: null
    });
  }

  // ==================== QUICK UPDATE STATUS MODAL ====================

  openStatusModal(record: Processing): void {
    this.statusModalRecord = record;
    this.modalCertificateUrl = record.curcuminTestCertificateUrl || '';
    const currentStatus: ProcessingStatusType = record.status === 'Finished' ? 'Finished' : 'In Progress';
    this.statusForm.reset({
      status: currentStatus,
      finishDateTime: record.finishDateTime
        ? this.toDateTimeLocalString(record.finishDateTime)
        : '',
      endWeight: record.endWeight ?? null
    });
  }

  closeStatusModal(): void {
    this.statusModalRecord = null;
    this.modalCertificateUrl = '';
    this.isUpdatingStatus = false;
  }

  submitStatusUpdate(): void {
    if (!this.statusModalRecord) return;
    if (this.statusForm.invalid) {
      this.statusForm.markAllAsTouched();
      return;
    }

    const val = this.statusForm.getRawValue();
    const status: ProcessingStatusType = val.status === 'Finished' ? 'Finished' : 'In Progress';
    const finishIso = this.toIsoDateTimeOrNull(val.finishDateTime);

    if (finishIso && this.statusModalRecord.startDateTime) {
      const startTime = new Date(this.statusModalRecord.startDateTime).getTime();
      if (!isNaN(startTime) && new Date(finishIso).getTime() < startTime) {
        this.snackBar.open('Finish date & time cannot be earlier than Start date & time.', 'Close', {
          duration: 4000,
          panelClass: ['centered-warning-snackbar']
        });
        return;
      }
    }

    const payload: UpdateProcessingStatusDto = {
      status,
      finishDateTime: finishIso,
      endWeight: val.endWeight !== null && val.endWeight !== undefined ? Number(val.endWeight) : null,
      curcuminTestCertificateUrl: status === 'Finished' ? (this.modalCertificateUrl || null) : null
    };

    const id = this.statusModalRecord.processingId || this.statusModalRecord.id || '';
    this.isUpdatingStatus = true;

    this.processingService.updateStatus(id, payload).subscribe({
      next: () => {
        this.isUpdatingStatus = false;
        this.closeStatusModal();
        this.snackBar.open(`Processing status updated to ${status}!`, 'Close', {
          duration: 3500,
          panelClass: ['centered-success-snackbar']
        });
        this.loadProcessingRecords();
      },
      error: (err) => {
        this.isUpdatingStatus = false;
        console.error('Failed to update processing status', err);
        this.snackBar.open(this.extractApiError(err, 'Failed to update processing status.'), 'Close', {
          duration: 5000,
          panelClass: ['centered-error-snackbar']
        });
        this.cdr.markForCheck();
      }
    });
  }

  // ==================== TRACE BATCH MODAL ====================

  openTraceModal(batchNumber?: string): void {
    this.showTraceModal = true;
    this.traceError = '';
    const cleaned = this.extractBatchCode(batchNumber || '');
    if (cleaned) {
      this.traceBatchInput = cleaned;
      this.fetchBatchTrace(cleaned);
    } else {
      this.traceBatchInput = '';
      this.traceData = null;
      this.isLoadingTrace = false;
    }
  }

  closeTraceModal(): void {
    this.showTraceModal = false;
    this.traceError = '';
    if (this.route.snapshot.queryParams['trace']) {
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { trace: null },
        queryParamsHandling: 'merge',
        replaceUrl: true
      });
    }
  }

  private extractBatchCode(raw: string): string {
    const trimmed = (raw || '').trim();
    if (!trimmed) return '';
    // Support pasting a full QR trace URL like https://.../processing?trace=BATCH-...
    const match = trimmed.match(/[?&]trace=([^&]+)/i);
    if (match && match[1]) {
      try {
        return decodeURIComponent(match[1]).trim();
      } catch {
        return match[1].trim();
      }
    }
    return trimmed;
  }

  submitTraceSearch(): void {
    const code = this.extractBatchCode(this.traceBatchInput);
    if (!code) {
      this.traceError = 'Please enter a Batch Number to trace.';
      return;
    }
    this.traceBatchInput = code;
    this.fetchBatchTrace(code);
  }

  private fetchBatchTrace(batchNumber: string): void {
    this.isLoadingTrace = true;
    this.traceError = '';
    this.traceData = null;

    this.processingService.traceByBatchNumber(batchNumber).subscribe({
      next: (data) => {
        this.traceData = data;
        this.isLoadingTrace = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.isLoadingTrace = false;
        this.traceData = null;
        this.traceError = this.extractApiError(err, `No traceability record found for batch "${batchNumber}".`);
        this.cdr.markForCheck();
      }
    });
  }

  formatFarmLocation(trace: BatchTrace): string {
    const parts = [trace.farm?.village, trace.farm?.district, trace.farm?.state].filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : '—';
  }

  private buildBagLabelInfoFromTrace(trace: BatchTrace): BatchBagLabelInfo {
    const isFinished = trace.processing?.status === 'Finished';
    return {
      batchNumber: trace.batchNumber,
      numberOfBags: Math.max(1, Number(trace.transport?.numberOfBags || trace.harvest?.numberOfBags || 1)),
      farmName: trace.farm?.farmName || '—',
      cropName: trace.crop?.cropName || '—',
      factoryName: trace.factory?.name || '—',
      vehicleNumber: trace.transport?.vehicleNumber || '—',
      receivedAt: trace.transport?.receivedAt || null,
      packedDate: trace.processing?.finishDateTime || trace.processing?.processingDate || trace.transport?.receivedAt || null,
      totalBatchEndWeight: trace.processing?.endWeight ?? null,
      isProcessed: isFinished,
      layout: isFinished ? 'compact' : 'standard'
    };
  }

  openBagTagModalForRecord(record: Processing): void {
    const ctx = this.getBatchContext(record.batchNumber);
    const match = this.receivedBatchOptions.find(b => b.batchNumber === record.batchNumber);
    const isFinished = record.status === 'Finished';
    this.bagTagModalInfo = {
      batchNumber: record.batchNumber,
      numberOfBags: Math.max(1, Number(ctx.bags || 1)),
      farmName: ctx.farmName,
      cropName: ctx.cropName,
      factoryName: ctx.factoryName,
      vehicleNumber: match?.transport?.vehicleNumber || '—',
      receivedAt: match?.transport?.receivedAt || null,
      packedDate: record.finishDateTime || record.processingDate || null,
      totalBatchEndWeight: record.endWeight ?? null,
      isProcessed: isFinished,
      layout: isFinished ? 'compact' : 'standard'
    };
  }

  openBagTagModalFromTrace(): void {
    if (!this.traceData) return;
    this.bagTagModalInfo = this.buildBagLabelInfoFromTrace(this.traceData);
  }

  closeBagTagModal(): void {
    this.bagTagModalInfo = null;
  }

  // ==================== FILTERING & METRICS ====================

  private extractApiError(err: any, fallback: string): string {
    if (!err) return fallback;
    if (typeof err.error === 'string' && err.error.trim()) return err.error;
    if (err.error?.detail) return err.error.detail;
    if (err.error?.message) return err.error.message;
    if (err.error?.title) return err.error.title;
    return fallback;
  }

  getRecoveryPercent(record: Processing): string | null {
    if (record.endWeight == null || !record.startWeight || record.startWeight <= 0) return null;
    const pct = Math.round((record.endWeight / record.startWeight) * 1000) / 10;
    return `${pct}%`;
  }

  get filteredRecords(): Processing[] {
    let list = this.processingRecords;

    if (this.statusFilter !== 'ALL') {
      list = list.filter(r => r.status === this.statusFilter);
    }

    const q = this.searchQuery.trim().toLowerCase();
    if (!q) return list;

    return list.filter(r => {
      const ctx = this.getBatchContext(r.batchNumber);
      return (
        (r.batchNumber || '').toLowerCase().includes(q) ||
        (r.processingId || '').toLowerCase().includes(q) ||
        (r.status || '').toLowerCase().includes(q) ||
        ctx.farmName.toLowerCase().includes(q) ||
        ctx.cropName.toLowerCase().includes(q) ||
        ctx.factoryName.toLowerCase().includes(q)
      );
    });
  }

  get totalCount(): number {
    return this.filteredRecords.length;
  }

  get inProgressCount(): number {
    return this.filteredRecords.filter(r => r.status === 'In Progress').length;
  }

  get finishedCount(): number {
    return this.filteredRecords.filter(r => r.status === 'Finished').length;
  }

  get totalEndWeight(): number {
    const sum = this.filteredRecords.reduce((acc, r) => acc + (Number(r.endWeight) || 0), 0);
    return Math.round(sum * 100) / 100;
  }
}

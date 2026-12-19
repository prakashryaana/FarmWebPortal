import { ChangeDetectorRef, Component, OnInit, effect, inject } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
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
import { FarmService } from '../farm-lookup/farm-service';
import { CropMaster, CropMasterService } from '../master/update-crop-master/crop-master.service';
import { CropFarmSelectorService } from '../crop-farm-selector/crop-farm-selector.service';
import { environment } from '../../environments/environment';
import { CreateHarvestDto, Harvest } from './harvest.model';
import { HarvestService } from './harvest.service';

interface FarmCropOption {
  cropId: string;
  cropName: string;
  cropMasterId?: string;
  raw?: any;
}

interface FarmWithCrops {
  farmId: string;
  farmName: string;
  shadeNetArea?: number;
  crops: FarmCropOption[];
}

export interface HarvestCropGroup {
  key: string;
  farmId: string;
  cropId: string;
  farmName: string;
  cropName: string;
  sowingDate: string;
  estimatedHarvestDate: string | null;
  estimatedYield: number | null;
  totalActualYield: number;
  totalBags: number | null;
  latestHarvestDate: string | null;
  entries: Harvest[];
}

export interface HarvestFarmGroup {
  farmId: string;
  farmName: string;
  cropGroups: HarvestCropGroup[];
  totalHarvests: number;
  latestHarvestDate: string | null;
}

@Component({
  selector: 'app-harvest',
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
    MatSnackBarModule
  ],
  templateUrl: './harvest.component.html',
  styleUrl: './harvest.component.css'
})
export class HarvestComponent implements OnInit {
  private harvestService = inject(HarvestService);
  private authService = inject(AuthService);
  private dashboardService = inject(DashboardService);
  private farmService = inject(FarmService);
  private cropMasterService = inject(CropMasterService);
  private cropFarmSelector = inject(CropFarmSelectorService);
  private http = inject(HttpClient);
  private snackBar = inject(MatSnackBar);
  private cdr = inject(ChangeDetectorRef);

  get isAdmin(): boolean {
    return this.authService.hasRole('EASYGROWADMIN');
  }

  farms: FarmWithCrops[] = [];
  availableCrops: FarmCropOption[] = [];
  cropMasters: CropMaster[] = [];
  cropMasterMap = new Map<string, CropMaster>();
  farmDetailsMap = new Map<string, any>();
  cropDetailsMap = new Map<string, any>();

  harvests: Harvest[] = [];
  isLoadingList = true;
  isLoadingFarms = true;
  isSaving = false;
  isCalculatingEstimates = false;

  editingHarvestId: string | null = null;
  searchQuery = '';
  filterFarmId = 'ALL';
  collapsedFarmKeys = new Set<string>();
  collapsedGroupKeys = new Set<string>();
  private generatedHarvestIds = new Set<string>();

  estimateFormulaNote = '';

  harvestForm = new FormGroup({
    harvestId: new FormControl(''),
    farmId: new FormControl('', [Validators.required]),
    cropId: new FormControl('', [Validators.required]),
    sowingDate: new FormControl({ value: '', disabled: true }, [Validators.required]),
    estimatedHarvestDate: new FormControl({ value: '', disabled: true }),
    estimatedYield: new FormControl<number | null>({ value: null, disabled: true }, [Validators.min(0)]),
    harvestDate: new FormControl(this.getTodayDateString(), [Validators.required]),
    yield: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
    numberOfBags: new FormControl<number | null>(null, [Validators.min(0)])
  });

  constructor() {
    effect(() => {
      const selected = this.cropFarmSelector.selectedCropFarm();
      if (selected && !this.editingHarvestId && this.farms.length > 0) {
        const matchingFarm = this.farms.find(f => f.farmId === selected.farmId);
        if (matchingFarm && this.harvestForm.get('farmId')?.value !== selected.farmId) {
          this.applyFarmSelection(selected.farmId, selected.cropId);
        }
      }
    });
  }

  ngOnInit(): void {
    this.harvestForm.patchValue({
      harvestId: '',
      harvestDate: this.getTodayDateString()
    });
    this.loadCropMasters();
    this.loadFarmsAndCrops();
    if (this.isAdmin) {
      this.loadHarvests();
    }
  }

  generateHarvestId(): string {
    const existingIds = new Set<string>([
      ...this.generatedHarvestIds,
      ...this.harvests.map(h => (h.harvestId || '').trim().toUpperCase()).filter(Boolean)
    ]);

    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');

    let candidate = '';
    do {
      let uniqueSuffix = '';
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        uniqueSuffix = crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
      } else {
        const tsPart = Date.now().toString(36).slice(-4).toUpperCase();
        const randPart = Math.random().toString(36).slice(2, 6).toUpperCase();
        uniqueSuffix = `${tsPart}${randPart}`;
      }
      candidate = `HARV-${y}${m}${d}-${uniqueSuffix}`;
    } while (existingIds.has(candidate.toUpperCase()));

    this.generatedHarvestIds.add(candidate.toUpperCase());
    return candidate;
  }

  private getTodayDateString(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private toDateInputString(dateVal: any): string {
    if (!dateVal) return '';
    if (typeof dateVal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateVal.trim())) {
      return dateVal.trim();
    }
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private toIsoDateOrNull(dateStr: string | null | undefined): string | null {
    if (!dateStr || !dateStr.trim()) return null;
    const d = new Date(`${dateStr.trim()}T00:00:00Z`);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }

  private parseNumericValue(val: any): number | null {
    if (val === undefined || val === null || val === '') return null;
    if (typeof val === 'number') {
      return !isNaN(val) && isFinite(val) ? val : null;
    }
    const match = String(val).replace(/,/g, '').match(/-?\d+(\.\d+)?/);
    if (!match) return null;
    const parsed = parseFloat(match[0]);
    return !isNaN(parsed) && isFinite(parsed) ? parsed : null;
  }

  private extractShadeNetArea(data: any): number | null {
    if (!data) return null;
    const raw = Array.isArray(data) ? data[0] : (data?.data || data?.farm || data);
    if (!raw || typeof raw !== 'object') return null;
    const val = raw.shadeNetArea ?? raw.ShadeNetArea ?? raw.shadenetArea ?? raw.shade_net_area;
    return this.parseNumericValue(val);
  }

  loadCropMasters(): void {
    this.cropMasterService.list().subscribe({
      next: (masters) => {
        this.cropMasters = Array.isArray(masters) ? masters : [];
        this.cropMasterMap.clear();
        for (const m of this.cropMasters) {
          const masterId = m.cropId ?? (m as any).CropId ?? (m as any).id ?? (m as any).Id;
          const masterName = m.cropName ?? (m as any).CropName ?? (m as any).name;
          if (masterId) this.cropMasterMap.set(String(masterId).trim().toLowerCase(), m);
          if (masterName) this.cropMasterMap.set(String(masterName).trim().toLowerCase(), m);
        }
        // Recalculate if farm & crop are already selected and not editing
        if (!this.editingHarvestId && this.harvestForm.get('farmId')?.value && this.harvestForm.get('cropId')?.value) {
          this.populateAutoFields(
            this.harvestForm.get('farmId')!.value!,
            this.harvestForm.get('cropId')!.value!,
            false
          );
        }
        this.cdr.markForCheck();
      },
      error: (err) => {
        console.warn('Could not load crop masters for harvest calculations', err);
      }
    });
  }

  loadFarmsAndCrops(): void {
    this.isLoadingFarms = true;
    this.dashboardService.getAllFarmCrops().subscribe({
      next: (data: any[]) => {
        const list = Array.isArray(data) ? data : [];
        this.farms = list.map(farm => {
          const farmId = farm.farmId || farm.Id || '';
          const farmName = farm.farmName || farm.FarmName || 'Unnamed Farm';
          const shadeNetArea = this.extractShadeNetArea(farm) ?? undefined;

          let cropsRaw: any[] = [];
          if (Array.isArray(farm.cropDetail) && farm.cropDetail.length > 0) {
            cropsRaw = farm.cropDetail;
          } else if (Array.isArray(farm.crops) && farm.crops.length > 0) {
            cropsRaw = farm.crops.map((c: any) =>
              typeof c === 'string' ? { cropId: c, cropName: `Crop ${c}` } : c
            );
          }

          const crops: FarmCropOption[] = cropsRaw.map(c => {
            const cropId = c.cropId || c.Id || String(c);
            const cropName = c.cropName || c.CropName || 'Unnamed Crop';
            if (typeof c === 'object' && c !== null && cropId) {
              this.cropDetailsMap.set(cropId, { ...this.cropDetailsMap.get(cropId), ...c });
            }
            return {
              cropId,
              cropName,
              cropMasterId: typeof c === 'object' && c !== null ? (c.cropMasterId ?? c.CropMasterId) : undefined,
              raw: typeof c === 'object' ? c : undefined
            };
          });

          return { farmId, farmName, shadeNetArea, crops };
        });

        this.isLoadingFarms = false;

        // Pre-select from global header selector if available
        const headerSel = this.cropFarmSelector.selectedCropFarm();
        if (headerSel && this.farms.some(f => f.farmId === headerSel.farmId)) {
          this.applyFarmSelection(headerSel.farmId, headerSel.cropId);
        } else if (this.farms.length > 0 && (!this.isAdmin || this.farms.length === 1)) {
          this.applyFarmSelection(this.farms[0].farmId);
        }

        // Non-admin users only load harvest history for their related farm(s)
        if (!this.isAdmin) {
          const selectedFarm = this.harvestForm.get('farmId')?.value || this.farms[0]?.farmId || '';
          this.filterFarmId = selectedFarm;
          this.loadHarvests();
        }

        this.cdr.markForCheck();
      },
      error: (err) => {
        console.error('Failed to load farms for harvest', err);
        this.farms = [];
        this.isLoadingFarms = false;
        if (!this.isAdmin) {
          this.harvests = [];
          this.isLoadingList = false;
        }
        this.cdr.markForCheck();
      }
    });
  }

  loadHarvests(): void {
    this.isLoadingList = true;

    const sortRecords = (records: Harvest[]) =>
      records.sort((a, b) => {
        const tA = new Date(a.harvestDate || a.createdAt || a.sowingDate || 0).getTime();
        const tB = new Date(b.harvestDate || b.createdAt || b.sowingDate || 0).getTime();
        return tB - tA;
      });

    if (this.isAdmin) {
      this.harvestService.getAll().subscribe({
        next: (records) => {
          this.harvests = sortRecords(records);
          this.isLoadingList = false;
          this.cdr.markForCheck();
        },
        error: (err) => {
          console.warn('Could not load harvest records', err);
          this.harvests = [];
          this.isLoadingList = false;
          this.cdr.markForCheck();
        }
      });
      return;
    }

    // Non-admin users: only load harvests belonging to their related farm(s)
    const relatedFarmIds = this.farms.map(f => f.farmId).filter(Boolean);
    if (relatedFarmIds.length === 0) {
      this.harvests = [];
      this.isLoadingList = false;
      this.cdr.markForCheck();
      return;
    }

    forkJoin(relatedFarmIds.map(farmId => this.harvestService.getByFarm(farmId))).subscribe({
      next: (results) => {
        const seen = new Set<string>();
        const merged: Harvest[] = [];
        for (const group of results) {
          for (const rec of group) {
            const key = rec.harvestId || rec.id || `${rec.farmId}_${rec.cropId}_${rec.harvestDate}`;
            if (!seen.has(key)) {
              seen.add(key);
              merged.push(rec);
            }
          }
        }
        this.harvests = sortRecords(merged);
        this.isLoadingList = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        console.warn('Could not load farm harvest records', err);
        this.harvests = [];
        this.isLoadingList = false;
        this.cdr.markForCheck();
      }
    });
  }

  onFarmChange(farmId: string): void {
    this.applyFarmSelection(farmId);
  }

  private applyFarmSelection(farmId: string, preferredCropId?: string): void {
    const farm = this.farms.find(f => f.farmId === farmId);
    this.availableCrops = farm ? farm.crops : [];
    this.estimateFormulaNote = '';

    let nextCropId = '';
    if (preferredCropId && this.availableCrops.some(c => c.cropId === preferredCropId)) {
      nextCropId = preferredCropId;
    } else if (this.availableCrops.length === 1) {
      nextCropId = this.availableCrops[0].cropId;
    }

    this.harvestForm.patchValue({
      farmId,
      cropId: nextCropId
    });

    // For non-admin users, keep harvest history scoped to the selected related farm
    if (!this.isAdmin && farmId) {
      this.filterFarmId = farmId;
    }

    if (farmId) {
      this.ensureFarmDetails(farmId, () => {
        if (nextCropId) {
          this.onCropChange(nextCropId);
        }
      });
    }
  }

  onCropChange(cropId: string): void {
    const farmId = this.harvestForm.get('farmId')?.value || '';
    if (!farmId || !cropId) {
      this.estimateFormulaNote = '';
      return;
    }

    this.isCalculatingEstimates = true;
    this.ensureFarmDetails(farmId, () => {
      this.ensureCropDetails(cropId, () => {
        this.populateAutoFields(farmId, cropId, true);
        this.isCalculatingEstimates = false;
        this.cdr.markForCheck();
      });
    });
  }

  recalculateEstimates(): void {
    const farmId = this.harvestForm.get('farmId')?.value || '';
    const cropId = this.harvestForm.get('cropId')?.value || '';
    if (!farmId || !cropId) return;

    this.isCalculatingEstimates = true;
    this.ensureFarmDetails(farmId, () => {
      this.ensureCropDetails(cropId, () => {
        this.populateAutoFields(farmId, cropId, true);
        this.isCalculatingEstimates = false;
        this.cdr.markForCheck();
      });
    });
  }

  private ensureFarmDetails(farmId: string, onDone: () => void): void {
    if (this.farmDetailsMap.has(farmId)) {
      onDone();
      return;
    }
    this.farmService.getFarmById(farmId).subscribe({
      next: (details) => {
        const normalized = Array.isArray(details) ? details[0] : ((details as any)?.data || (details as any)?.farm || details);
        if (normalized) {
          this.farmDetailsMap.set(farmId, normalized);
          const farm = this.farms.find(f => f.farmId === farmId);
          const area = this.extractShadeNetArea(normalized);
          if (farm && area !== null) {
            farm.shadeNetArea = area;
          }
        }
        onDone();
      },
      error: () => {
        onDone();
      }
    });
  }

  private ensureCropDetails(cropId: string, onDone: () => void): void {
    const existing = this.cropDetailsMap.get(cropId);
    if (existing && (existing.dateOfSowing || existing.DateOfSowing || existing._fullLoaded)) {
      onDone();
      return;
    }
    this.http.get<any>(`${environment.baseApiUrl}api/Crop/${encodeURIComponent(cropId)}`).subscribe({
      next: (cropData) => {
        const normalized = Array.isArray(cropData) ? cropData[0] : (cropData?.data || cropData);
        const merged = { ...this.cropDetailsMap.get(cropId), ...(normalized || {}), _fullLoaded: true };
        this.cropDetailsMap.set(cropId, merged);
        onDone();
      },
      error: () => {
        onDone();
      }
    });
  }

  private findCropMaster(cropOption: FarmCropOption | undefined, extra?: any): CropMaster | null {
    if (!this.cropMasters.length) return null;

    const masterId = String(
      cropOption?.cropMasterId ||
      extra?.cropMasterId ||
      extra?.CropMasterId ||
      extra?.cropMaster?.cropId ||
      extra?.cropMaster?.CropId ||
      ''
    ).trim().toLowerCase();

    if (masterId && this.cropMasterMap.has(masterId)) {
      return this.cropMasterMap.get(masterId)!;
    }

    const rawName = String(cropOption?.cropName || extra?.cropName || extra?.CropName || '').trim().toLowerCase();
    if (rawName && this.cropMasterMap.has(rawName)) {
      return this.cropMasterMap.get(rawName)!;
    }

    if (rawName) {
      for (const m of this.cropMasters) {
        const mName = String(m.cropName ?? (m as any).CropName ?? '').trim().toLowerCase();
        if (mName && (rawName.includes(mName) || mName.includes(rawName))) {
          return m;
        }
      }
    }

    return null;
  }

  private populateAutoFields(farmId: string, cropId: string, overwriteExisting: boolean): void {
    const farm = this.farms.find(f => f.farmId === farmId);
    const cropOption = farm?.crops.find(c => c.cropId === cropId);
    const cropExtra = this.cropDetailsMap.get(cropId);
    const master = this.findCropMaster(cropOption, cropExtra);

    // 1. Sowing Date
    const rawSowing = cropExtra?.dateOfSowing || cropExtra?.DateOfSowing || cropExtra?.sownDate;
    const sowingDateStr = this.toDateInputString(rawSowing);
    if (sowingDateStr && (overwriteExisting || !this.harvestForm.get('sowingDate')?.value)) {
      this.harvestForm.patchValue({ sowingDate: sowingDateStr });
    }

    // 2. Estimated Harvest Date (from probableHarvestDate or sowingDate + CropMaster duration)
    const rawHarvest = cropExtra?.probableHarvestDate || cropExtra?.ProbableHarvestDate || cropExtra?.harvestDate;
    let estHarvestStr = this.toDateInputString(rawHarvest);
    const duration = this.parseNumericValue(master?.duration ?? (master as any)?.Duration);
    if (!estHarvestStr && sowingDateStr && duration !== null && duration > 0) {
      const baseDate = new Date(`${sowingDateStr}T00:00:00Z`);
      if (!isNaN(baseDate.getTime())) {
        const harvestDate = new Date(baseDate.getTime() + duration * 24 * 60 * 60 * 1000);
        estHarvestStr = this.toDateInputString(harvestDate);
      }
    }
    if (estHarvestStr && (overwriteExisting || !this.harvestForm.get('estimatedHarvestDate')?.value)) {
      this.harvestForm.patchValue({ estimatedHarvestDate: estHarvestStr });
    }

    // 3. Estimated Yield = (80% of shadeNetArea) x Expected Yield from Crop Master table
    const farmDetails = this.farmDetailsMap.get(farmId);
    const shadeNetArea = this.extractShadeNetArea(farmDetails) ?? this.parseNumericValue(farm?.shadeNetArea);
    const expectedYield = this.parseNumericValue(
      master?.expectedYield ??
      (master as any)?.ExpectedYield ??
      (master as any)?.yield ??
      cropExtra?.expectedYield ??
      cropExtra?.ExpectedYield
    );

    if (shadeNetArea !== null && expectedYield !== null) {
      const calc = Math.round(0.8 * shadeNetArea * expectedYield * 100) / 100;
      if (overwriteExisting || this.harvestForm.get('estimatedYield')?.value === null) {
        this.harvestForm.patchValue({ estimatedYield: calc });
      }
      this.estimateFormulaNote = `80% × ${shadeNetArea} sq.mt × ${expectedYield} Kgs/sq.mt = ${calc} Kgs`;
    } else {
      this.estimateFormulaNote = '';
    }
  }

  onSubmit(): void {
    if (this.harvestForm.invalid) {
      this.harvestForm.markAllAsTouched();
      this.snackBar.open('Please fill in all required harvest fields.', 'Close', {
        duration: 3500,
        panelClass: ['centered-warning-snackbar']
      });
      return;
    }

    const val = this.harvestForm.getRawValue();
    const sowingIso = this.toIsoDateOrNull(val.sowingDate);
    if (!sowingIso) {
      this.snackBar.open('Please enter a valid sowing date.', 'Close', {
        duration: 3500,
        panelClass: ['centered-warning-snackbar']
      });
      return;
    }

    const harvestId = this.editingHarvestId
      ? ((val.harvestId || this.editingHarvestId).trim())
      : this.generateHarvestId();

    const payload: CreateHarvestDto = {
      harvestId,
      farmId: (val.farmId || '').trim(),
      cropId: (val.cropId || '').trim(),
      sowingDate: sowingIso,
      yield: val.yield !== null && val.yield !== undefined ? Number(val.yield) : null,
      numberOfBags: val.numberOfBags !== null && val.numberOfBags !== undefined ? Number(val.numberOfBags) : null,
      harvestDate: this.toIsoDateOrNull(val.harvestDate),
      estimatedHarvestDate: this.toIsoDateOrNull(val.estimatedHarvestDate),
      estimatedYield: val.estimatedYield !== null && val.estimatedYield !== undefined ? Number(val.estimatedYield) : null
    };

    this.isSaving = true;

    if (this.editingHarvestId) {
      this.harvestService.update(this.editingHarvestId, payload).subscribe({
        next: () => {
          this.isSaving = false;
          this.snackBar.open('Harvest record updated successfully!', 'Close', {
            duration: 3500,
            panelClass: ['centered-success-snackbar']
          });
          this.resetForm();
          this.loadHarvests();
        },
        error: (err) => {
          this.isSaving = false;
          console.error('Failed to update harvest', err);
          const msg = err?.error?.message || 'Failed to update harvest record. Please verify the Harvest API is running.';
          this.snackBar.open(msg, 'Close', {
            duration: 5000,
            panelClass: ['centered-error-snackbar']
          });
          this.cdr.markForCheck();
        }
      });
    } else {
      this.harvestService.create(payload).subscribe({
        next: () => {
          this.isSaving = false;
          this.snackBar.open('Harvest details saved successfully!', 'Close', {
            duration: 3500,
            panelClass: ['centered-success-snackbar']
          });
          this.resetForm();
          this.loadHarvests();
        },
        error: (err) => {
          this.isSaving = false;
          console.error('Failed to save harvest', err);
          const msg = err?.error?.message || 'Failed to save harvest details. Please verify the Harvest API endpoint is available.';
          this.snackBar.open(msg, 'Close', {
            duration: 5000,
            panelClass: ['centered-error-snackbar']
          });
          this.cdr.markForCheck();
        }
      });
    }
  }

  editHarvest(record: Harvest): void {
    this.editingHarvestId = record.harvestId || record.id || null;
    const farm = this.farms.find(f => f.farmId === record.farmId);
    this.availableCrops = farm ? farm.crops : [];
    this.estimateFormulaNote = '';

    this.harvestForm.patchValue({
      harvestId: record.harvestId,
      farmId: record.farmId,
      cropId: record.cropId,
      sowingDate: this.toDateInputString(record.sowingDate),
      estimatedHarvestDate: this.toDateInputString(record.estimatedHarvestDate),
      estimatedYield: record.estimatedYield ?? null,
      harvestDate: this.toDateInputString(record.harvestDate),
      yield: record.yield ?? null,
      numberOfBags: record.numberOfBags ?? null
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  deleteHarvest(record: Harvest): void {
    const id = record.harvestId || record.id;
    if (!id) return;
    const confirmed = window.confirm(`Delete harvest record "${id}"?`);
    if (!confirmed) return;

    this.harvestService.delete(id).subscribe({
      next: () => {
        this.snackBar.open('Harvest record deleted.', 'Close', {
          duration: 3000,
          panelClass: ['centered-success-snackbar']
        });
        if (this.editingHarvestId === id) {
          this.resetForm();
        }
        this.loadHarvests();
      },
      error: (err) => {
        console.error('Failed to delete harvest', err);
        this.snackBar.open('Failed to delete harvest record.', 'Close', {
          duration: 4000,
          panelClass: ['centered-error-snackbar']
        });
      }
    });
  }

  resetForm(): void {
    this.editingHarvestId = null;
    this.estimateFormulaNote = '';
    const currentFarmId = this.harvestForm.get('farmId')?.value || '';
    this.harvestForm.reset({
      harvestId: '',
      farmId: currentFarmId,
      cropId: '',
      sowingDate: { value: '', disabled: true },
      estimatedHarvestDate: { value: '', disabled: true },
      estimatedYield: { value: null, disabled: true },
      harvestDate: this.getTodayDateString(),
      yield: null,
      numberOfBags: null
    });
    if (currentFarmId) {
      this.applyFarmSelection(currentFarmId);
    }
  }

  getFarmName(farmId: string, fallback?: string): string {
    if (fallback) return fallback;
    return this.farms.find(f => f.farmId === farmId)?.farmName || farmId || '—';
  }

  getCropName(farmId: string, cropId: string, fallback?: string): string {
    if (fallback) return fallback;
    const farm = this.farms.find(f => f.farmId === farmId);
    const crop = farm?.crops.find(c => c.cropId === cropId);
    if (crop) return crop.cropName;
    for (const f of this.farms) {
      const found = f.crops.find(c => c.cropId === cropId);
      if (found) return found.cropName;
    }
    return cropId || '—';
  }

  getYieldVariance(record: Harvest): { label: string; isPositive: boolean } | null {
    return this.getVarianceFromValues(record.yield, record.estimatedYield);
  }

  getVarianceFromValues(
    actualVal: number | null | undefined,
    estimatedVal: number | null | undefined
  ): { label: string; isPositive: boolean } | null {
    const actual = this.parseNumericValue(actualVal);
    const estimated = this.parseNumericValue(estimatedVal);
    if (actual === null || estimated === null || estimated <= 0) return null;
    const pct = Math.round(((actual - estimated) / estimated) * 100);
    return {
      label: pct >= 0 ? `+${pct}%` : `${pct}%`,
      isPositive: pct >= 0
    };
  }

  toggleFarmGroupExpand(farmId: string): void {
    if (this.collapsedFarmKeys.has(farmId)) {
      this.collapsedFarmKeys.delete(farmId);
    } else {
      this.collapsedFarmKeys.add(farmId);
    }
  }

  isFarmGroupExpanded(farmId: string): boolean {
    return !this.collapsedFarmKeys.has(farmId);
  }

  toggleGroupExpand(key: string): void {
    if (this.collapsedGroupKeys.has(key)) {
      this.collapsedGroupKeys.delete(key);
    } else {
      this.collapsedGroupKeys.add(key);
    }
  }

  isGroupExpanded(key: string): boolean {
    return !this.collapsedGroupKeys.has(key);
  }

  get groupedByFarm(): HarvestFarmGroup[] {
    const farmMap = new Map<string, HarvestCropGroup[]>();
    for (const cropGroup of this.groupedHarvests) {
      const fId = cropGroup.farmId || 'UNKNOWN';
      const existing = farmMap.get(fId);
      if (existing) {
        existing.push(cropGroup);
      } else {
        farmMap.set(fId, [cropGroup]);
      }
    }

    const result: HarvestFarmGroup[] = [];
    for (const [farmId, cropGroups] of farmMap.entries()) {
      const first = cropGroups[0];
      const totalHarvests = cropGroups.reduce((sum, cg) => sum + cg.entries.length, 0);

      let latestHarvestDate: string | null = null;
      let latestTime = 0;
      for (const cg of cropGroups) {
        if (cg.latestHarvestDate) {
          const t = new Date(cg.latestHarvestDate).getTime();
          if (!isNaN(t) && t >= latestTime) {
            latestTime = t;
            latestHarvestDate = cg.latestHarvestDate;
          }
        }
      }

      result.push({
        farmId,
        farmName: first.farmName,
        cropGroups,
        totalHarvests,
        latestHarvestDate
      });
    }

    return result.sort((a, b) => {
      const tA = new Date(a.latestHarvestDate || 0).getTime();
      const tB = new Date(b.latestHarvestDate || 0).getTime();
      return tB - tA;
    });
  }

  get groupedHarvests(): HarvestCropGroup[] {
    const map = new Map<string, Harvest[]>();
    for (const h of this.filteredHarvests) {
      const key = `${h.farmId || ''}::${h.cropId || ''}`;
      const existing = map.get(key);
      if (existing) {
        existing.push(h);
      } else {
        map.set(key, [h]);
      }
    }

    const groups: HarvestCropGroup[] = [];
    for (const [key, records] of map.entries()) {
      // Sort entries chronologically (1st harvest, 2nd harvest, ...)
      const entries = [...records].sort((a, b) => {
        const tA = new Date(a.harvestDate || a.createdAt || a.sowingDate || 0).getTime();
        const tB = new Date(b.harvestDate || b.createdAt || b.sowingDate || 0).getTime();
        return tA - tB;
      });

      const first = entries[0];
      const sowingDate = entries.find(e => !!e.sowingDate)?.sowingDate || '';
      const estimatedHarvestDate = entries.find(e => !!e.estimatedHarvestDate)?.estimatedHarvestDate || null;
      const estimatedYieldEntry = entries.find(e => this.parseNumericValue(e.estimatedYield) !== null);
      const estimatedYield = estimatedYieldEntry ? this.parseNumericValue(estimatedYieldEntry.estimatedYield) : null;

      const totalActualRaw = entries.reduce((sum, e) => sum + (this.parseNumericValue(e.yield) || 0), 0);
      const totalActualYield = Math.round(totalActualRaw * 100) / 100;

      const hasBags = entries.some(e => this.parseNumericValue(e.numberOfBags) !== null);
      const totalBags = hasBags
        ? entries.reduce((sum, e) => sum + (this.parseNumericValue(e.numberOfBags) || 0), 0)
        : null;

      let latestHarvestDate: string | null = null;
      let latestTime = 0;
      for (const e of entries) {
        if (e.harvestDate) {
          const t = new Date(e.harvestDate).getTime();
          if (!isNaN(t) && t >= latestTime) {
            latestTime = t;
            latestHarvestDate = e.harvestDate;
          }
        }
      }

      groups.push({
        key,
        farmId: first.farmId,
        cropId: first.cropId,
        farmName: this.getFarmName(first.farmId, first.farmName),
        cropName: this.getCropName(first.farmId, first.cropId, first.cropName),
        sowingDate,
        estimatedHarvestDate,
        estimatedYield,
        totalActualYield,
        totalBags,
        latestHarvestDate,
        entries
      });
    }

    // Sort crop groups by most recent harvest date descending
    return groups.sort((a, b) => {
      const tA = new Date(a.latestHarvestDate || a.sowingDate || 0).getTime();
      const tB = new Date(b.latestHarvestDate || b.sowingDate || 0).getTime();
      return tB - tA;
    });
  }

  get filteredHarvests(): Harvest[] {
    let list = this.harvests;

    if (!this.isAdmin) {
      const allowedFarmIds = new Set(this.farms.map(f => f.farmId));
      list = list.filter(h => allowedFarmIds.has(h.farmId));
      if (this.filterFarmId && this.filterFarmId !== 'ALL') {
        list = list.filter(h => h.farmId === this.filterFarmId);
      }
    } else if (this.filterFarmId !== 'ALL') {
      list = list.filter(h => h.farmId === this.filterFarmId);
    }

    const q = this.searchQuery.trim().toLowerCase();
    if (!q) return list;

    return list.filter(h => {
      const farmName = this.getFarmName(h.farmId, h.farmName).toLowerCase();
      const cropName = this.getCropName(h.farmId, h.cropId, h.cropName).toLowerCase();
      return (
        (h.harvestId || '').toLowerCase().includes(q) ||
        (h.farmId || '').toLowerCase().includes(q) ||
        (h.cropId || '').toLowerCase().includes(q) ||
        farmName.includes(q) ||
        cropName.includes(q)
      );
    });
  }

  get totalHarvestsCount(): number {
    return this.filteredHarvests.length;
  }

  get totalActualYield(): number {
    const sum = this.filteredHarvests.reduce((acc, h) => acc + (this.parseNumericValue(h.yield) || 0), 0);
    return Math.round(sum * 100) / 100;
  }

  get totalEstimatedYield(): number {
    // Sum estimated yield once per unique farm + crop group to avoid double counting
    const sum = this.groupedHarvests.reduce((acc, g) => acc + (g.estimatedYield || 0), 0);
    return Math.round(sum * 100) / 100;
  }
}

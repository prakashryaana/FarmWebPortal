import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import {
  BagLabelLayout,
  BagWeightUnit,
  BatchBagLabelInfo,
  BatchQrLabelService
} from '../batch-qr-label.service';
import { generateQrPngDataUrl } from '../qr-code.util';

interface PackPreset {
  label: string;
  weight: number;
  unit: BagWeightUnit;
}

@Component({
  selector: 'app-bag-tag-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, DatePipe, MatButtonModule, MatIconModule, MatSnackBarModule],
  templateUrl: './bag-tag-modal.component.html',
  styleUrl: './bag-tag-modal.component.css'
})
export class BagTagModalComponent implements OnChanges {
  @Input() info: BatchBagLabelInfo | null = null;
  @Output() closed = new EventEmitter<void>();

  private batchQrLabelService = inject(BatchQrLabelService);
  private snackBar = inject(MatSnackBar);

  qrPreviewUrl = '';

  // Customizable fields
  labelTitle = 'EAZYGROW BATCH TAG';
  numberOfBags = 1;
  startBagNumber = 1;
  netWeightPerBag: number | null = null;
  netWeightUnit: BagWeightUnit = 'Kgs';
  packedDate = '';
  layout: BagLabelLayout = 'standard';

  readonly packPresets: PackPreset[] = [
    { label: '250 g', weight: 250, unit: 'g' },
    { label: '500 g', weight: 500, unit: 'g' },
    { label: '1 Kg', weight: 1, unit: 'Kgs' },
    { label: '5 Kgs', weight: 5, unit: 'Kgs' },
    { label: '10 Kgs', weight: 10, unit: 'Kgs' },
    { label: '25 Kgs', weight: 25, unit: 'Kgs' },
    { label: '50 Kgs', weight: 50, unit: 'Kgs' }
  ];

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['info'] && this.info) {
      this.initializeFromInput(this.info);
    }
  }

  private toDateInput(val?: string | null): string {
    if (!val) {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(val.trim())) return val.trim();
    const d = new Date(val);
    if (isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  private initializeFromInput(info: BatchBagLabelInfo): void {
    this.labelTitle = info.labelTitle || (info.isProcessed ? 'EAZYGROW PROCESSED BAG' : 'EAZYGROW BATCH TAG');
    this.numberOfBags = Math.max(1, Math.floor(Number(info.numberOfBags) || 1));
    this.startBagNumber = Math.max(1, Math.floor(Number(info.startBagNumber) || 1));
    this.netWeightPerBag = info.netWeightPerBag ?? null;
    this.netWeightUnit = info.netWeightUnit || 'Kgs';
    this.packedDate = this.toDateInput(info.packedDate || info.receivedAt);
    this.layout = info.layout || (info.isProcessed ? 'compact' : 'standard');

    const traceUrl = this.batchQrLabelService.buildTraceUrl(info.batchNumber);
    this.qrPreviewUrl = generateQrPngDataUrl(traceUrl, 220, 3);
  }

  applyPackPreset(preset: PackPreset): void {
    this.netWeightPerBag = preset.weight;
    this.netWeightUnit = preset.unit;

    // Auto-calculate bag count from processed End Weight when available
    const endWtKgs = Number(this.info?.totalBatchEndWeight || 0);
    if (endWtKgs > 0) {
      const weightInKgs = preset.unit === 'g' ? preset.weight / 1000 : preset.weight;
      if (weightInKgs > 0) {
        this.numberOfBags = Math.max(1, Math.ceil(endWtKgs / weightInKgs));
        this.startBagNumber = 1;
      }
    }

    // Automatically suggest compact stickers for smaller packs (<= 5 Kgs)
    const weightInKgs = preset.unit === 'g' ? preset.weight / 1000 : preset.weight;
    this.layout = weightInKgs <= 5 ? 'compact' : 'standard';
  }

  onNetWeightChanged(): void {
    const endWtKgs = Number(this.info?.totalBatchEndWeight || 0);
    const wt = Number(this.netWeightPerBag || 0);
    if (endWtKgs > 0 && wt > 0) {
      const weightInKgs = this.netWeightUnit === 'g' ? wt / 1000 : wt;
      if (weightInKgs > 0) {
        this.numberOfBags = Math.max(1, Math.ceil(endWtKgs / weightInKgs));
      }
    }
  }

  get safeCount(): number {
    return Math.max(1, Math.floor(Number(this.numberOfBags) || 1));
  }

  get safeStart(): number {
    return Math.max(1, Math.floor(Number(this.startBagNumber) || 1));
  }

  get endBagNumber(): number {
    return this.safeStart + this.safeCount - 1;
  }

  get previewBagBadge(): string {
    const pad = Math.max(2, String(this.endBagNumber).length);
    return `BAG ${String(this.safeStart).padStart(pad, '0')} / ${String(this.endBagNumber).padStart(pad, '0')}`;
  }

  get totalCalculatedWeightLabel(): string | null {
    const wt = Number(this.netWeightPerBag || 0);
    if (wt <= 0) return null;
    const total = wt * this.safeCount;
    if (this.netWeightUnit === 'g' && total >= 1000) {
      return `${Math.round((total / 1000) * 100) / 100} Kgs`;
    }
    return `${Math.round(total * 100) / 100} ${this.netWeightUnit}`;
  }

  private buildCustomInfo(): BatchBagLabelInfo {
    const base = this.info!;
    return {
      ...base,
      labelTitle: (this.labelTitle || 'EAZYGROW BATCH TAG').trim(),
      numberOfBags: this.safeCount,
      startBagNumber: this.safeStart,
      totalBagsCount: this.endBagNumber,
      netWeightPerBag: this.netWeightPerBag && this.netWeightPerBag > 0 ? Number(this.netWeightPerBag) : null,
      netWeightUnit: this.netWeightUnit,
      packedDate: this.packedDate ? `${this.packedDate}T00:00:00` : (base.packedDate || base.receivedAt),
      layout: this.layout
    };
  }

  printSheet(): void {
    if (!this.info) return;
    const customInfo = this.buildCustomInfo();
    const opened = this.batchQrLabelService.openPrintBagLabelsWindow(customInfo);
    if (!opened) {
      this.snackBar.open('Popup blocked — downloading PDF bag tags instead.', 'Close', {
        duration: 3500,
        panelClass: ['centered-warning-snackbar']
      });
      this.batchQrLabelService.downloadBagLabelsPdf(customInfo);
    }
  }

  downloadPdf(): void {
    if (!this.info) return;
    this.batchQrLabelService.downloadBagLabelsPdf(this.buildCustomInfo());
  }

  close(): void {
    this.closed.emit();
  }
}

import { Injectable } from '@angular/core';
import { jsPDF } from 'jspdf';
import { generateQrPngDataUrl, generateQrSvgString } from './qr-code.util';

export type BagLabelLayout = 'standard' | 'compact';
export type BagWeightUnit = 'Kgs' | 'g';

export interface BatchBagLabelInfo {
  batchNumber: string;
  numberOfBags: number;
  startBagNumber?: number;
  totalBagsCount?: number;
  farmName?: string;
  cropName?: string;
  factoryName?: string;
  vehicleNumber?: string;
  receivedAt?: string | null;
  packedDate?: string | null;
  netWeightPerBag?: number | null;
  netWeightUnit?: BagWeightUnit;
  totalBatchEndWeight?: number | null;
  labelTitle?: string;
  layout?: BagLabelLayout;
  isProcessed?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class BatchQrLabelService {

  buildTraceUrl(batchNumber: string): string {
    const clean = (batchNumber || '').trim();
    const origin = typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '';
    return `${origin}/processing?trace=${encodeURIComponent(clean)}`;
  }

  private formatDate(val?: string | null): string {
    if (!val) return '—';
    const d = new Date(val);
    if (isNaN(d.getTime())) return val;
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  private formatWeight(weight?: number | null, unit: BagWeightUnit = 'Kgs'): string {
    if (weight == null || isNaN(Number(weight)) || Number(weight) <= 0) return '';
    return `${Number(weight)} ${unit}`;
  }

  private escapeHtml(str: string): string {
    return (str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /**
   * Opens a print-ready HTML sheet with one QR sticker per bag.
   * Supports Standard (2 cols) and Compact Small-Bag (3 cols) layouts.
   */
  openPrintBagLabelsWindow(info: BatchBagLabelInfo): boolean {
    const batch = (info.batchNumber || '').trim();
    if (!batch) return false;

    const count = Math.max(1, Math.floor(Number(info.numberOfBags) || 1));
    const startNum = Math.max(1, Math.floor(Number(info.startBagNumber) || 1));
    const totalDenom = Math.max(startNum + count - 1, Math.floor(Number(info.totalBagsCount) || count));
    const layout: BagLabelLayout = info.layout === 'compact' ? 'compact' : 'standard';
    const isCompact = layout === 'compact';

    const traceUrl = this.buildTraceUrl(batch);
    const qrPx = isCompact ? 76 : 104;
    const qrSvg = generateQrSvgString(traceUrl, qrPx, 3);
    const padWidth = Math.max(2, String(totalDenom).length);

    const dateLabel = info.isProcessed ? 'Packed' : 'Rcvd';
    const dateVal = this.formatDate(info.packedDate || info.receivedAt);
    const weightText = this.formatWeight(info.netWeightPerBag, info.netWeightUnit || 'Kgs');
    const title = (info.labelTitle || (info.isProcessed ? 'EAZYGROW PROCESSED BAG' : 'EAZYGROW BATCH TAG')).trim();

    const farmCrop = [info.farmName, info.cropName].filter(v => v && v !== '—').join(' • ') || '—';
    const factory = info.factoryName && info.factoryName !== '—' ? info.factoryName : '—';
    const vehicle = info.vehicleNumber && info.vehicleNumber !== '—' ? info.vehicleNumber : '';

    const labelsHtml: string[] = [];
    for (let i = 0; i < count; i++) {
      const bagNum = startNum + i;
      const bagTag = `${String(bagNum).padStart(padWidth, '0')} / ${String(totalDenom).padStart(padWidth, '0')}`;
      labelsHtml.push(`
        <div class="label-card ${isCompact ? 'compact' : ''}">
          <div class="qr-wrap">${qrSvg}</div>
          <div class="label-info">
            <div class="label-top-row">
              <span class="brand-tag">${this.escapeHtml(title)}</span>
              <span class="bag-badge">BAG ${this.escapeHtml(bagTag)}</span>
            </div>
            <div class="batch-code">${this.escapeHtml(batch)}</div>
            ${weightText ? `<div class="weight-pill">Net Wt: ${this.escapeHtml(weightText)}</div>` : ''}
            <div class="meta-line"><strong>Origin:</strong> ${this.escapeHtml(farmCrop)}</div>
            <div class="meta-line"><strong>Factory:</strong> ${this.escapeHtml(factory)}</div>
            <div class="meta-line">
              ${vehicle && !info.isProcessed ? `<strong>Veh:</strong> ${this.escapeHtml(vehicle)} &nbsp;•&nbsp; ` : ''}
              <strong>${dateLabel}:</strong> ${this.escapeHtml(dateVal)}
            </div>
            ${!isCompact ? '<div class="scan-hint">Scan QR to trace origin & certificate</div>' : ''}
          </div>
        </div>
      `);
    }

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Bag Tags - ${this.escapeHtml(batch)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f1f5f9;
      color: #0f172a;
    }
    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      max-width: 210mm;
      margin: 0 auto 14px;
      padding: 12px 16px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
    }
    .toolbar-title { font-size: 14px; font-weight: 700; }
    .toolbar-sub { font-size: 12px; color: #64748b; margin-top: 2px; }
    .print-btn {
      padding: 9px 18px;
      border: none;
      border-radius: 8px;
      background: #0f766e;
      color: #ffffff;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .print-btn:hover { background: #115e59; }
    .sheet {
      max-width: 210mm;
      margin: 0 auto;
      display: grid;
      grid-template-columns: repeat(${isCompact ? 3 : 2}, 1fr);
      gap: ${isCompact ? '7px' : '10px'};
    }
    .label-card {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px;
      background: #ffffff;
      border: 1.5px dashed #94a3b8;
      border-radius: 8px;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .label-card.compact {
      gap: 7px;
      padding: 6px;
      border-radius: 6px;
    }
    .qr-wrap {
      flex-shrink: 0;
      width: ${qrPx}px;
      height: ${qrPx}px;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #ffffff;
    }
    .label-info {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: ${isCompact ? '2px' : '3px'};
    }
    .label-top-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      flex-wrap: wrap;
    }
    .brand-tag {
      font-size: ${isCompact ? '7.5px' : '9px'};
      font-weight: 800;
      letter-spacing: 0.04em;
      color: #0f766e;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .bag-badge {
      font-size: ${isCompact ? '8.5px' : '10.5px'};
      font-weight: 800;
      padding: ${isCompact ? '1px 5px' : '2px 7px'};
      border-radius: 999px;
      background: #0f172a;
      color: #ffffff;
      white-space: nowrap;
    }
    .batch-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: ${isCompact ? '9.5px' : '12.5px'};
      font-weight: 800;
      color: #1e3a8a;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 4px;
      padding: ${isCompact ? '2px 4px' : '3px 6px'};
      margin: 1px 0;
      word-break: break-all;
    }
    .weight-pill {
      display: inline-block;
      width: fit-content;
      font-size: ${isCompact ? '9px' : '10.5px'};
      font-weight: 800;
      color: #15803d;
      background: #dcfce7;
      border: 1px solid #bbf7d0;
      border-radius: 4px;
      padding: 1px 5px;
    }
    .meta-line {
      font-size: ${isCompact ? '8.5px' : '10.5px'};
      color: #334155;
      line-height: 1.25;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .scan-hint {
      font-size: 9px;
      color: #64748b;
      margin-top: 1px;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .toolbar { display: none; }
      .sheet { max-width: none; gap: ${isCompact ? '4mm' : '6mm'}; }
      @page { size: A4 portrait; margin: 8mm; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <div class="toolbar-title">Printable Bag QR Tags — ${this.escapeHtml(batch)}</div>
      <div class="toolbar-sub">
        ${count} ${count === 1 ? 'tag' : 'tags'} (Bag #${startNum}–#${startNum + count - 1} of ${totalDenom})
        ${weightText ? ' • ' + this.escapeHtml(weightText) + '/bag' : ''}
        • ${isCompact ? 'Compact Small-Bag (3/row)' : 'Standard (2/row)'}
      </div>
    </div>
    <button class="print-btn" onclick="window.print()">Print ${count} ${count === 1 ? 'Tag' : 'Tags'}</button>
  </div>
  <div class="sheet">${labelsHtml.join('')}</div>
</body>
</html>`;

    const printWin = window.open('', '_blank', 'width=940,height=740');
    if (!printWin) return false;
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    return true;
  }

  /**
   * Downloads an A4 PDF with crisp QR codes:
   * - Standard layout: 2×5 = 10 labels per page
   * - Compact Small-Bag layout: 3×7 = 21 labels per page
   */
  downloadBagLabelsPdf(info: BatchBagLabelInfo): void {
    const batch = (info.batchNumber || '').trim();
    if (!batch) return;

    const count = Math.max(1, Math.floor(Number(info.numberOfBags) || 1));
    const startNum = Math.max(1, Math.floor(Number(info.startBagNumber) || 1));
    const totalDenom = Math.max(startNum + count - 1, Math.floor(Number(info.totalBagsCount) || count));
    const layout: BagLabelLayout = info.layout === 'compact' ? 'compact' : 'standard';
    const isCompact = layout === 'compact';

    const traceUrl = this.buildTraceUrl(batch);
    const qrPng = generateQrPngDataUrl(traceUrl, 240, 3);
    const padWidth = Math.max(2, String(totalDenom).length);

    const dateLabel = info.isProcessed ? 'Packed' : 'Rcvd';
    const dateVal = this.formatDate(info.packedDate || info.receivedAt);
    const weightText = this.formatWeight(info.netWeightPerBag, info.netWeightUnit || 'Kgs');
    const title = (info.labelTitle || (info.isProcessed ? 'EAZYGROW PROCESSED BAG' : 'EAZYGROW BATCH TAG')).trim();

    const farmCrop = [info.farmName, info.cropName].filter(v => v && v !== '—').join(' - ') || '-';
    const factory = info.factoryName && info.factoryName !== '—' ? info.factoryName : '-';
    const vehicle = info.vehicleNumber && info.vehicleNumber !== '—' ? info.vehicleNumber : '';

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageMarginX = isCompact ? 8 : 10;
    const pageMarginY = isCompact ? 9 : 12;
    const cols = isCompact ? 3 : 2;
    const rows = isCompact ? 7 : 5;
    const gapX = isCompact ? 4 : 6;
    const gapY = isCompact ? 3.5 : 5;
    const cardW = (210 - pageMarginX * 2 - gapX * (cols - 1)) / cols;
    const cardH = (297 - pageMarginY * 2 - gapY * (rows - 1)) / rows;
    const qrSize = isCompact ? 22 : 34;

    for (let idx = 0; idx < count; idx++) {
      const posOnPage = idx % (cols * rows);
      if (idx > 0 && posOnPage === 0) {
        doc.addPage();
      }

      const bagNum = startNum + idx;
      const col = posOnPage % cols;
      const row = Math.floor(posOnPage / cols);
      const x = pageMarginX + col * (cardW + gapX);
      const y = pageMarginY + row * (cardH + gapY);

      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.3);
      doc.roundedRect(x, y, cardW, cardH, 2, 2);

      if (qrPng) {
        doc.addImage(qrPng, 'PNG', x + 2.5, y + (cardH - qrSize) / 2, qrSize, qrSize);
      }

      const tx = x + 2.5 + qrSize + 2.5;
      const maxTextW = cardW - qrSize - 7;
      const bagLabel = `${String(bagNum).padStart(padWidth, '0')}/${String(totalDenom).padStart(padWidth, '0')}`;

      if (isCompact) {
        // Compact Small-Bag Label (3×7 per A4)
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.5);
        doc.setTextColor(15, 118, 110);
        doc.text(title.slice(0, 22), tx, y + 5.2, { maxWidth: maxTextW - 11 });

        doc.setFillColor(15, 23, 42);
        doc.roundedRect(x + cardW - 14.5, y + 2.2, 12.5, 4.2, 1.2, 1.2, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(5.8);
        doc.text(`#${bagLabel}`, x + cardW - 8.25, y + 5.1, { align: 'center' });

        doc.setFillColor(239, 246, 255);
        doc.setDrawColor(191, 219, 254);
        doc.roundedRect(tx, y + 7.5, maxTextW, 6.2, 1, 1, 'FD');
        doc.setFont('courier', 'bold');
        doc.setFontSize(6.2);
        doc.setTextColor(30, 58, 138);
        doc.text(batch, tx + 1.2, y + 11.4, { maxWidth: maxTextW - 2 });

        let cursorY = y + 17.5;
        if (weightText) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.2);
          doc.setTextColor(21, 128, 61);
          doc.text(`Net Wt: ${weightText}`, tx, cursorY, { maxWidth: maxTextW });
          cursorY += 4.3;
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6);
        doc.setTextColor(51, 65, 85);
        doc.text(farmCrop, tx, cursorY, { maxWidth: maxTextW });
        cursorY += 4;
        doc.text(factory, tx, cursorY, { maxWidth: maxTextW });
        cursorY += 4;
        doc.text(`${dateLabel}: ${dateVal}`, tx, cursorY, { maxWidth: maxTextW });
      } else {
        // Standard Label (2×5 per A4)
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        doc.setTextColor(15, 118, 110);
        doc.text(title.slice(0, 26), tx, y + 7.2, { maxWidth: maxTextW - 21 });

        doc.setFillColor(15, 23, 42);
        doc.roundedRect(x + cardW - 23.5, y + 3.6, 21, 5.2, 1.5, 1.5, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(7);
        doc.text(`BAG ${bagLabel}`, x + cardW - 13, y + 7.1, { align: 'center' });

        doc.setFillColor(239, 246, 255);
        doc.setDrawColor(191, 219, 254);
        doc.roundedRect(tx, y + 10.5, maxTextW, 7.2, 1.2, 1.2, 'FD');
        doc.setFont('courier', 'bold');
        doc.setFontSize(8.3);
        doc.setTextColor(30, 58, 138);
        doc.text(batch, tx + 2, y + 15.2, { maxWidth: maxTextW - 3 });

        let cursorY = y + 22.5;
        if (weightText) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(21, 128, 61);
          doc.text(`Net Wt: ${weightText}`, tx, cursorY, { maxWidth: maxTextW });
          cursorY += 5.2;
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.4);
        doc.setTextColor(51, 65, 85);
        doc.text(`Origin: ${farmCrop}`, tx, cursorY, { maxWidth: maxTextW });
        cursorY += 5;
        doc.text(`Factory: ${factory}`, tx, cursorY, { maxWidth: maxTextW });
        cursorY += 5;
        const line3 = vehicle && !info.isProcessed
          ? `Veh: ${vehicle}  |  ${dateLabel}: ${dateVal}`
          : `${dateLabel}: ${dateVal}`;
        doc.text(line3, tx, cursorY, { maxWidth: maxTextW });

        doc.setFontSize(6.3);
        doc.setTextColor(100, 116, 139);
        doc.text('Scan QR to trace origin & certificate', tx, y + cardH - 3.5, { maxWidth: maxTextW });
      }
    }

    doc.save(`BagTags_${batch}.pdf`);
  }
}

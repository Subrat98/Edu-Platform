import { jsPDF } from 'jspdf';
import JsBarcode from 'jsbarcode';
import type { Book, BookCopy } from '@/types';

const PAGE_MARGIN_MM = 10;
const COLUMNS = 3;
const GAP_X_MM = 4;
const GAP_Y_MM = 4;
const CELL_HEIGHT_MM = 28;
const BARCODE_MAX_HEIGHT_MM = 14;
const PAGE_WIDTH_MM = 210;
const PAGE_HEIGHT_MM = 297;

function renderBarcodePng(value: string): { dataUrl: string; aspect: number } {
  const canvas = document.createElement('canvas');
  JsBarcode(canvas, value, {
    format: 'CODE128',
    width: 3,
    height: 80,
    fontSize: 16,
    margin: 4,
  });
  return { dataUrl: canvas.toDataURL('image/png'), aspect: canvas.width / canvas.height };
}

/** Builds a clean, paginated PDF of Code128 barcode labels and opens it for printing. */
export function printBarcodeLabelsPdf(book: Book, copies: BookCopy[]): void {
  if (copies.length === 0) return;

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const usableWidth = PAGE_WIDTH_MM - 2 * PAGE_MARGIN_MM;
  const cellWidth = (usableWidth - (COLUMNS - 1) * GAP_X_MM) / COLUMNS;
  const rowsPerPage = Math.floor((PAGE_HEIGHT_MM - 2 * PAGE_MARGIN_MM + GAP_Y_MM) / (CELL_HEIGHT_MM + GAP_Y_MM));
  const perPage = COLUMNS * rowsPerPage;
  const maxBarcodeWidthMm = cellWidth - 4;

  copies.forEach((copy, i) => {
    const indexOnPage = i % perPage;
    if (i > 0 && indexOnPage === 0) doc.addPage();

    const col = indexOnPage % COLUMNS;
    const row = Math.floor(indexOnPage / COLUMNS);
    const cellX = PAGE_MARGIN_MM + col * (cellWidth + GAP_X_MM);
    const cellY = PAGE_MARGIN_MM + row * (CELL_HEIGHT_MM + GAP_Y_MM);
    const centerX = cellX + cellWidth / 2;

    doc.setDrawColor(200);
    doc.rect(cellX, cellY, cellWidth, CELL_HEIGHT_MM);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30);
    const titleLines = doc.splitTextToSize(book.title, cellWidth - 4);
    doc.text(titleLines[0] ?? '', centerX, cellY + 5, { align: 'center' });

    const { dataUrl, aspect } = renderBarcodePng(copy.barcode);
    let barcodeHeight = BARCODE_MAX_HEIGHT_MM;
    let barcodeWidth = barcodeHeight * aspect;
    if (barcodeWidth > maxBarcodeWidthMm) {
      barcodeWidth = maxBarcodeWidthMm;
      barcodeHeight = barcodeWidth / aspect;
    }
    const barcodeY = cellY + 7;
    doc.addImage(dataUrl, 'PNG', centerX - barcodeWidth / 2, barcodeY, barcodeWidth, barcodeHeight);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(120);
    doc.text(`Shelf ${book.shelfLocation}`, centerX, barcodeY + barcodeHeight + 4, { align: 'center' });
  });

  doc.autoPrint();
  window.open(doc.output('bloburl').toString(), '_blank');
}

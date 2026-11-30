import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { COLLEGE } from '@/constants/college';

export interface PdfExportOptions {
  title: string;
  filename: string;
  dateRange?: string;
  columns: string[];
  rows: (string | number)[][];
  orientation?: 'portrait' | 'landscape';
}

export interface PdfReportMeta {
  title: string;
  filename: string;
  dateRange: string;
  generatedOn: string;
  columns: string[];
  rowCount: number;
  orientation: 'portrait' | 'landscape';
}

export function buildPdfReportConfig(options: PdfExportOptions): PdfReportMeta {
  const isWide = options.columns.length >= 6;
  const orientation = options.orientation ?? (isWide ? 'landscape' : 'portrait');
  const now = new Date();
  const generatedOn = now.toISOString().replace('T', ' ').slice(0, 19);
  const dateRange = options.dateRange || 'All Records';

  return {
    title: options.title,
    filename: options.filename.replace(/\.pdf$/i, ''),
    dateRange,
    generatedOn,
    columns: options.columns,
    rowCount: options.rows.length,
    orientation,
  };
}

export function exportToPdf(options: PdfExportOptions): PdfReportMeta {
  const meta = buildPdfReportConfig(options);
  const doc = new jsPDF({
    orientation: meta.orientation,
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  let currentY = 32;

  // Header Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(30, 41, 59);
  doc.text(COLLEGE.name, 40, currentY);

  currentY += 16;
  doc.setFontSize(11);
  doc.setTextColor(71, 85, 105);
  doc.text(meta.title, 40, currentY);

  // Metadata block
  currentY += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  const metaLines = [
    `Selected Date Range: ${meta.dateRange}`,
    `Generated on: ${meta.generatedOn} | Total Rows: ${meta.rowCount}`,
  ];
  doc.text(metaLines.join('  ·  '), 40, currentY);

  currentY += 14;

  // Render Table
  autoTable(doc, {
    startY: currentY,
    head: [options.columns],
    body: options.rows.map((r) => r.map((c) => String(c ?? ''))),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: options.columns.length > 7 ? 7.5 : 8.5,
      cellPadding: 4,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [29, 78, 216],
      textColor: 255,
      fontStyle: 'bold',
      halign: 'left',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    showHead: 'everyPage', // Header row repeated per page
    margin: { top: 35, right: 40, bottom: 35, left: 40 },
    didDrawPage: (data) => {
      // Header repeated on subsequent pages
      if (data.pageNumber > 1) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(`${COLLEGE.name} — ${meta.title}`, 40, 22);
      }
      // Footer page number
      const pageCount = doc.getNumberOfPages();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `Page ${data.pageNumber} of ${pageCount}`,
        pageWidth - 80,
        doc.internal.pageSize.getHeight() - 18,
      );
    },
  });

  doc.save(`${meta.filename}.pdf`);
  return meta;
}


import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { COLLEGE } from '@/constants/college';
import type { Member } from '@/types';

export interface NocEligibilityResult {
  isEligible: boolean;
  activeLoansCount: number;
  outstandingFine: number;
  reasons: string[];
}

export function checkNocEligibility(activeLoansCount: number, outstandingFine: number): NocEligibilityResult {
  const reasons: string[] = [];
  if (activeLoansCount > 0) {
    reasons.push(`${activeLoansCount} book${activeLoansCount > 1 ? 's are' : ' is'} currently issued and must be returned.`);
  }
  if (outstandingFine > 0) {
    reasons.push(`Outstanding fine of ₹${outstandingFine} must be cleared.`);
  }
  return {
    isEligible: reasons.length === 0,
    activeLoansCount,
    outstandingFine,
    reasons,
  };
}

export interface GenerateNocOptions {
  member: Member;
  totalLoansAllTime: number;
  activeLoansCount: number;
  outstandingFine: number;
  issuedByName?: string;
}

export function generateNocPdf(options: GenerateNocOptions): jsPDF {
  const { member, totalLoansAllTime, activeLoansCount, outstandingFine } = options;

  const eligibility = checkNocEligibility(activeLoansCount, outstandingFine);
  if (!eligibility.isEligible) {
    throw new Error(`Cannot generate NOC: ${eligibility.reasons.join(' ')}`);
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;

  // Outer decorative border
  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(2);
  doc.rect(margin - 10, margin - 10, pageWidth - 2 * (margin - 10), pageHeight - 2 * (margin - 10));

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(1);
  doc.rect(margin - 6, margin - 6, pageWidth - 2 * (margin - 6), pageHeight - 2 * (margin - 6));

  // Top College Header
  let y = margin + 20;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(30, 58, 138);
  doc.text(COLLEGE.name.toUpperCase(), pageWidth / 2, y, { align: 'center' });

  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(COLLEGE.location, pageWidth / 2, y, { align: 'center' });

  y += 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('CENTRAL LIBRARY & LEARNING RESOURCE CENTRE', pageWidth / 2, y, { align: 'center' });

  y += 12;
  doc.setDrawColor(30, 58, 138);
  doc.setLineWidth(1.5);
  doc.line(margin + 20, y, pageWidth - margin - 20, y);

  // Certificate Title banner
  y += 28;
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(pageWidth / 2 - 180, y - 16, 360, 32, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(30, 58, 138);
  doc.text('NO OBJECTION CERTIFICATE (NOC)', pageWidth / 2, y + 4, { align: 'center' });

  y += 14;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('(LIBRARY CLEARANCE / NO DUES CERTIFICATE)', pageWidth / 2, y + 6, { align: 'center' });

  // Certificate Meta (Ref No and Date)
  y += 32;
  const now = new Date();
  const year = now.getFullYear();
  const refNo = `PSC/LIB/NOC/${year}/${member.rollNumber || member.memberId}`;
  const formattedDate = now.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(`Certificate Ref: ${refNo}`, margin + 10, y);
  doc.text(`Date of Issue: ${formattedDate}`, pageWidth - margin - 10, y, { align: 'right' });

  // Student Details Block
  y += 16;
  autoTable(doc, {
    startY: y,
    margin: { left: margin + 10, right: margin + 10 },
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 9.5,
      cellPadding: 4,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 105, fontStyle: 'bold', textColor: [71, 85, 105] },
      1: { fontStyle: 'bold' },
      2: { cellWidth: 95, fontStyle: 'bold', textColor: [71, 85, 105] },
      3: { fontStyle: 'bold' },
    },
    body: [
      ['Student Name:', member.name.toUpperCase(), 'Roll Number:', member.rollNumber || '-'],
      ['Member ID:', member.memberId, 'Department:', member.department],
      ['Academic Year:', member.academicYear || '-', 'Membership Status:', member.status],
    ],
  });

  // Body Declaration Text
  // @ts-expect-error jspdf-autotable extends jsPDF instance
  y = (doc.lastAutoTable?.finalY ?? y + 60) + 20;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);

  const certParagraph1 = `This is to certify that ${member.name} (Roll No: ${member.rollNumber}, Department of ${member.department}) has returned all books, journals, and library materials issued to them from the Central Library.`;
  const certParagraph2 = `As of today, there are NO overdue books, unreturned library copies, or outstanding fines/dues recorded against this student in the library management system.`;
  const certParagraph3 = `Accordingly, the Central Library has NO OBJECTION to the issuance of the student's Transfer Certificate (TC), College Leaving Certificate (CLC), Degree/Diploma, or Academic Clearance.`;

  const split1 = doc.splitTextToSize(certParagraph1, pageWidth - 2 * margin - 20);
  doc.text(split1, margin + 10, y);
  y += split1.length * 14 + 8;

  const split2 = doc.splitTextToSize(certParagraph2, pageWidth - 2 * margin - 20);
  doc.text(split2, margin + 10, y);
  y += split2.length * 14 + 8;

  const split3 = doc.splitTextToSize(certParagraph3, pageWidth - 2 * margin - 20);
  doc.text(split3, margin + 10, y);
  y += split3.length * 14 + 14;

  // Clearance Summary Table
  autoTable(doc, {
    startY: y,
    margin: { left: margin + 10, right: margin + 10 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 5,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [30, 58, 138],
      textColor: 255,
      fontStyle: 'bold',
    },
    head: [['Audit Parameter', 'Library Record Status', 'Clearance Remark']],
    body: [
      ['Total Books Borrowed (All Time)', String(totalLoansAllTime), 'Borrowing history archived'],
      ['Books Currently Issued', '0 (Zero)', 'All books returned in good condition'],
      ['Outstanding Overdue Dues / Fines', 'Rs. 0.00 (Nil)', 'No pending dues'],
      ['Overall Library Clearance Status', 'CLEARED / NO DUES', 'ELIGIBLE FOR NOC'],
    ],
  });

  // Signatures Section
  // @ts-expect-error jspdf-autotable extends jsPDF instance
  y = (doc.lastAutoTable?.finalY ?? y + 100) + 55;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);

  // Left signature: Verified by
  doc.line(margin + 20, y, margin + 160, y);
  doc.text('Prepared / Verified By', margin + 90, y + 14, { align: 'center' });
  doc.setFontSize(8);
  doc.text('Library Assistant / Staff', margin + 90, y + 26, { align: 'center' });

  // Center: Official Stamp Box
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(1);
  doc.roundedRect(pageWidth / 2 - 45, y - 25, 90, 55, 4, 4);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text('[ OFFICIAL SEAL ]', pageWidth / 2, y + 6, { align: 'center' });

  // Right signature: Librarian
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.line(pageWidth - margin - 160, y, pageWidth - margin - 20, y);
  doc.text('Authorized Signatory', pageWidth - margin - 90, y + 14, { align: 'center' });
  doc.setFontSize(8);
  doc.text('Librarian / Head of Library', pageWidth - margin - 90, y + 26, { align: 'center' });

  // Footer Note
  const footerY = pageHeight - margin - 14;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `This is a system-verified Library No Objection Certificate generated via ${COLLEGE.name} Library Management System.`,
    pageWidth / 2,
    footerY,
    { align: 'center' },
  );

  return doc;
}

export function downloadNocPdf(options: GenerateNocOptions): void {
  const doc = generateNocPdf(options);
  const roll = options.member.rollNumber ? options.member.rollNumber.replace(/[^a-zA-Z0-9_-]/g, '_') : options.member.memberId;
  doc.save(`NOC_${roll}.pdf`);
}

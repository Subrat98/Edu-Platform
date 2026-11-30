export const ADMISSION_ELIGIBILITY = [
  'Pass in +2 (Higher Secondary) from CHSE Odisha or an equivalent recognised board.',
  'Minimum 45% aggregate marks (40% for reserved categories, as per state government norms).',
  'Stream-specific subject combination requirements apply for Science honours programmes.',
];

export interface AdmissionStep {
  step: number;
  title: string;
  description: string;
}

export const ADMISSION_STEPS: AdmissionStep[] = [
  { step: 1, title: 'Online Registration', description: 'Register on the state e-admission portal (SAMS Odisha) with your +2 roll number and basic details.' },
  { step: 2, title: 'Choice Filling', description: 'List Pathani Samanta College and your preferred honours/general programmes in order of preference.' },
  { step: 3, title: 'Merit Selection', description: 'Seats are allotted by merit list based on +2 marks and category reservation norms.' },
  { step: 4, title: 'Document Verification', description: 'Visit the college with original mark sheets, certificates and photographs for in-person verification.' },
  { step: 5, title: 'Fee Payment & Confirmation', description: 'Pay the admission fee online or at the college counter to confirm your seat.' },
];

export interface ImportantDate {
  label: string;
  date: string;
}

export const IMPORTANT_DATES: ImportantDate[] = [
  { label: 'Online Registration Opens', date: '1 June' },
  { label: 'Choice Filling Deadline', date: '20 June' },
  { label: 'First Merit List', date: '1 July' },
  { label: 'Document Verification', date: '2 – 10 July' },
  { label: 'Classes Commence', date: '1 August' },
];

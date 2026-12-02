export const BOOK_CATEGORIES = ['Arts', 'Science', 'Commerce', 'Journals and Magazines'] as const;
export type BookCategory = (typeof BOOK_CATEGORIES)[number];

export const BOOK_DEPARTMENTS = [
  'Physics',
  'Chemistry',
  'Political Science',
  'Mathematics',
  'Botany',
  'Zoology',
  'History',
  'Economics',
  'Odia',
  'English',
  'Commerce',
  'Computer Science',
  'Education',
  'Philosophy',
  'Sanskrit',
  'Sociology',
  'Others',
] as const;
export type BookDepartment = (typeof BOOK_DEPARTMENTS)[number];

export const BOOK_CLASSIFICATIONS = [
  'Science',
  'Commerce',
  'Arts',
  'Journals',
  'CurrentAffairs',
  'Others',
] as const;
export type BookClassification = (typeof BOOK_CLASSIFICATIONS)[number];

export type BookStatus = 'Available' | 'Fully Issued' | 'Reserved' | 'Retired';

export type BookImageType = 'front' | 'back' | 'other';

export interface BookImageItem {
  id: string;
  bookId?: string;
  imageUrl: string;
  imageType: BookImageType;
  caption?: string;
  order?: number;
}

export interface Book {
  id: string;
  accessionNumber: string;
  title: string;
  author: string;
  category: BookCategory;
  classification: BookClassification;
  department?: string;
  dateOfPurchase?: string;
  price?: number;
  subject?: string;
  isbn?: string;
  publisher?: string;
  edition?: string;
  totalCopies: number;
  availableCopies: number;
  shelfLocation: string;
  status: BookStatus;
  libraryUseOnly: boolean;
  coverImage?: string;
  backCoverImage?: string;
  images?: BookImageItem[];
  acquisitionDate?: string;
  acquisitionSource?: string;
  addedDate: string;
}

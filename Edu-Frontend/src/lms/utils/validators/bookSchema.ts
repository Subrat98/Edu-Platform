import { z } from 'zod';
import { BOOK_CATEGORIES, BOOK_CLASSIFICATIONS } from '@/types';

export const MAX_COVER_IMAGE_SIZE = 2 * 1024 * 1024; // 2 MB

export const bookSchema = z.object({
  accessionNumber: z.string().min(1, 'Accession number is required'),
  title: z.string().min(1, 'Title is required'),
  author: z.string().min(1, 'Author is required'),
  subject: z.string().optional(),
  category: z.enum(BOOK_CATEGORIES),
  classification: z.enum(BOOK_CLASSIFICATIONS).optional(),
  department: z.string().optional(),
  dateOfPurchase: z.string().optional(),
  acquisitionSource: z.string().optional(),
  coverImage: z
    .union([
      z
        .instanceof(File)
        .refine((file) => file.type.startsWith('image/'), 'Cover image must be an image file')
        .refine((file) => file.size <= MAX_COVER_IMAGE_SIZE, 'Cover image must be 2 MB or smaller'),
      z.string(),
    ])
    .optional()
    .nullable(),
  backCoverImage: z
    .union([
      z
        .instanceof(File)
        .refine((file) => file.type.startsWith('image/'), 'Back cover must be an image file')
        .refine((file) => file.size <= MAX_COVER_IMAGE_SIZE, 'Back cover must be 2 MB or smaller'),
      z.string(),
    ])
    .optional()
    .nullable(),
  otherImages: z
    .array(
      z
        .instanceof(File)
        .refine((file) => file.type.startsWith('image/'), 'Each page file must be an image')
        .refine((file) => file.size <= MAX_COVER_IMAGE_SIZE, 'Each image must be 2 MB or smaller')
    )
    .optional(),
  deletedImageIds: z.array(z.string()).optional(),
  price: z.number().min(0, 'Price must be positive').optional(),
  isbn: z.string().optional(),
  publisher: z.string().optional(),
  edition: z.string().optional(),
  totalCopies: z.number().int().min(1, 'Must have at least 1 copy'),
  shelfLocation: z.string().min(1, 'Shelf location is required'),
  libraryUseOnly: z.boolean(),
});

export type BookFormValues = z.infer<typeof bookSchema>;

import { z } from 'zod';

export const MEMBER_ROLES = ['student', 'staff', 'principal', 'librarian', 'admin'] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

const baseMemberSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  role: z.enum(MEMBER_ROLES),
  rollNumber: z.string().min(1, 'Roll number or Employee ID is required'),
  department: z.string().min(1, 'Department is required'),
  academicYear: z.string().optional(),
  email: z.string().email('Enter a valid email'),
  phone: z
    .string()
    .min(10, 'Enter a valid 10-digit phone number')
    .max(10, 'Enter a valid 10-digit phone number')
    .or(z.literal('')),
  status: z.enum(['Active', 'Inactive', 'Suspended']),
});

export const createMemberSchema = baseMemberSchema.extend({
  password: z.string().min(6, 'Password is required (minimum 6 characters)'),
});

export const updateMemberSchema = baseMemberSchema.extend({
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .optional()
    .or(z.literal('')),
});

export type MemberFormValues = {
  name: string;
  role: MemberRole;
  rollNumber: string;
  department: string;
  academicYear?: string;
  email: string;
  phone: string;
  status: 'Active' | 'Inactive' | 'Suspended';
  password?: string;
};

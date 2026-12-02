import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createMemberSchema, updateMemberSchema, type MemberFormValues, type MemberRole } from '@/utils/validators/memberSchema';
import { DEPARTMENTS } from '@/constants/departments';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { ROLE_META } from '@/access/permissions';
import type { Member, Role } from '@/types';

interface MemberFormProps {
  initialValues?: Partial<MemberFormValues>;
  existingMember?: Member;
  onSubmit: (values: MemberFormValues) => void;
  onCancel: () => void;
}

export function getRoleBadgeTone(role?: string): 'primary' | 'accent' | 'success' | 'warning' | 'neutral' {
  switch (role) {
    case 'admin':
      return 'warning';
    case 'principal':
      return 'success';
    case 'librarian':
      return 'accent';
    case 'staff':
      return 'neutral';
    case 'student':
    default:
      return 'primary';
  }
}

export function MemberForm({ initialValues, existingMember, onSubmit, onCancel }: MemberFormProps) {
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<MemberFormValues>({
    resolver: zodResolver(existingMember ? updateMemberSchema : createMemberSchema),
    defaultValues: {
      name: '',
      role: 'student',
      rollNumber: '',
      department: DEPARTMENTS[0],
      email: '',
      phone: '',
      status: 'Active',
      academicYear: '',
      password: '',
      ...initialValues,
      // If existing member has role
      ...(existingMember?.role ? { role: existingMember.role as MemberRole } : {}),
    },
  });

  const selectedRole = (watch('role') || 'student') as Role;
  const isStudent = selectedRole === 'student';

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {/* Role / Member Type Selector */}
      <div className="rounded-xl border border-secondary-200 bg-secondary-50/70 p-4">
        <div className="mb-2 flex items-center justify-between">
          <label htmlFor="member-role" className="block text-sm font-semibold text-secondary-900">
            Member Type / Designation *
          </label>
          <Badge tone={getRoleBadgeTone(selectedRole)}>
            {ROLE_META[selectedRole]?.label ?? selectedRole}
          </Badge>
        </div>
        <select
          id="member-role"
          {...register('role')}
          disabled={!!existingMember}
          className="w-full rounded-lg border border-secondary-200 bg-white px-3 py-2 text-sm font-medium text-ink shadow-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100 disabled:bg-secondary-100 disabled:text-secondary-500"
        >
          <option value="student">Student (Student Patron)</option>
          <option value="staff">Staff (College Faculty / Teaching / Non-Teaching Staff)</option>
          <option value="principal">Principal (Head of Institution)</option>
          <option value="librarian">Librarian (Library Administration)</option>
          <option value="admin">Admin (System Administrator)</option>
        </select>
        <p className="mt-1.5 text-xs text-secondary-500">
          {isStudent
            ? 'Students borrow books using their Student Roll Number and can access the Student Portal.'
            : `${ROLE_META[selectedRole]?.label ?? selectedRole} members can register their name, borrow books at circulation, and sign in.`}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="member-name" className="mb-1 block text-sm font-medium text-secondary-700">
            Full Name *
          </label>
          <input
            id="member-name"
            placeholder={isStudent ? 'e.g. Rahul Sahoo' : 'e.g. Dr. Ramesh Chandra'}
            {...register('name')}
            className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
          {errors.name && <p className="mt-1 text-xs text-danger-600">{errors.name.message}</p>}
        </div>
        <div>
          <label htmlFor="member-roll" className="mb-1 block text-sm font-medium text-secondary-700">
            {isStudent ? 'Roll Number *' : 'Employee ID / Staff ID / Username *'}
          </label>
          <input
            id="member-roll"
            placeholder={isStudent ? 'e.g. 2026001' : 'e.g. EMP-101 or ramesh.c'}
            {...register('rollNumber')}
            disabled={!!existingMember}
            className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm disabled:bg-secondary-50 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
          {errors.rollNumber && <p className="mt-1 text-xs text-danger-600">{errors.rollNumber.message}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="member-department" className="mb-1 block text-sm font-medium text-secondary-700">
            Department / Stream *
          </label>
          <select
            id="member-department"
            {...register('department')}
            className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          >
            {DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="member-status" className="mb-1 block text-sm font-medium text-secondary-700">
            Membership Status
          </label>
          <select
            id="member-status"
            {...register('status')}
            className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          >
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
            <option value="Suspended">Suspended</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="member-email" className="mb-1 block text-sm font-medium text-secondary-700">
            Email Address *
          </label>
          <input
            id="member-email"
            type="email"
            placeholder="e.g. member@pscollege.ac.in"
            {...register('email')}
            className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
          {errors.email && <p className="mt-1 text-xs text-danger-600">{errors.email.message}</p>}
        </div>
        <div>
          <label htmlFor="member-phone" className="mb-1 block text-sm font-medium text-secondary-700">
            Phone Number {isStudent ? '*' : '(Optional)'}
          </label>
          <input
            id="member-phone"
            placeholder="10-digit mobile number"
            {...register('phone')}
            className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
          {errors.phone && <p className="mt-1 text-xs text-danger-600">{errors.phone.message}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {isStudent ? (
          <div>
            <label htmlFor="member-academic-year" className="mb-1 block text-sm font-medium text-secondary-700">
              Academic Year
            </label>
            <input
              id="member-academic-year"
              placeholder="e.g. 1st Year, 2026-27"
              {...register('academicYear')}
              className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
          </div>
        ) : (
          <div>
            <label htmlFor="member-academic-year" className="mb-1 block text-sm font-medium text-secondary-700">
              Designation / Title (Optional)
            </label>
            <input
              id="member-academic-year"
              placeholder="e.g. Senior Lecturer, HOD, Assistant"
              {...register('academicYear')}
              className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
          </div>
        )}
        <div>
          <label htmlFor="member-password" className="mb-1 block text-sm font-medium text-secondary-700">
            {isStudent ? 'Student Login Password' : 'Account Login Password'} {existingMember ? '(leave blank to keep current)' : '*'}
          </label>
          <input
            id="member-password"
            type="password"
            autoComplete="new-password"
            placeholder={existingMember ? '••••••••' : 'Enter password (min. 6 characters)'}
            {...register('password')}
            className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
          {errors.password && <p className="mt-1 text-xs text-danger-600">{errors.password.message}</p>}
          <p className="mt-1 text-xs text-secondary-500">
            {isStudent
              ? 'Student logs in using Roll Number and this password.'
              : `Logs in using ${watch('rollNumber') || 'Employee ID'} and this password.`}
          </p>
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          {existingMember ? 'Save Changes' : `Add ${ROLE_META[selectedRole]?.label ?? 'Member'}`}
        </Button>
      </div>
    </form>
  );
}

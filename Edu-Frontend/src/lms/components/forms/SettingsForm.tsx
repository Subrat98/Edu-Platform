import { useEffect, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { settingsSchema, type SettingsFormValues } from '@/utils/validators/settingsSchema';
import { Button } from '@/components/common/Button';
import { DEFAULT_SETTINGS, type LibrarySettings } from '@/types';
import { useAuthStore } from '@/store/authStore';

interface SettingsFormProps {
  settings: LibrarySettings;
  onSave: (values: SettingsFormValues) => void;
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-secondary-700">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-secondary-500">{hint}</p>}
    </div>
  );
}

export function SettingsForm({ settings, onSave }: SettingsFormProps) {
  const currentUser = useAuthStore((s) => s.currentUser);
  const isAdmin = currentUser?.role === 'admin';

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: settings,
    shouldUnregister: false,
  });

  useEffect(() => {
    reset(settings);
  }, [settings, reset]);

  function handleResetClick() {
    // Populates the form with the default values only — nothing is saved
    // to the backend until the user explicitly clicks "Save Changes".
    reset(DEFAULT_SETTINGS, { keepDefaultValues: true });
  }

  const inputClass =
    'w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-[#465e85] focus:outline-none focus:ring-2 focus:ring-[#465e85]/20';

  const sectionHeadingClass =
    'mb-3 rounded-lg border-l-4 border-[#465e85] bg-[#465e85]/8 px-3 py-2 text-sm font-semibold text-[#465e85]';

  return (
    <form onSubmit={handleSubmit(onSave)} className="space-y-6" noValidate>
      <section>
        <h3 className={sectionHeadingClass}>Circulation Rules</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field id="loanPeriodDays" label="Loan Period (days)" hint="Number of days a book can be borrowed for (1–90).">
            <input id="loanPeriodDays" type="number" min="1" max="90" step="1" {...register('loanPeriodDays', { valueAsNumber: true })} className={inputClass} />
            {errors.loanPeriodDays && <p className="mt-1 text-xs text-danger-600">{errors.loanPeriodDays.message}</p>}
          </Field>
          <Field id="maxConcurrentLoans" label="Max Concurrent Loans" hint="Maximum books a member may hold at once (1–10).">
            <input id="maxConcurrentLoans" type="number" min="1" max="10" step="1" {...register('maxConcurrentLoans', { valueAsNumber: true })} className={inputClass} />
            {errors.maxConcurrentLoans && <p className="mt-1 text-xs text-danger-600">{errors.maxConcurrentLoans.message}</p>}
          </Field>
          <Field id="maxRenewalsPerLoan" label="Max Renewals per Loan" hint="Maximum renewals permitted per borrowed book (0–5).">
            <input id="maxRenewalsPerLoan" type="number" min="0" max="5" step="1" {...register('maxRenewalsPerLoan', { valueAsNumber: true })} className={inputClass} />
            {errors.maxRenewalsPerLoan && <p className="mt-1 text-xs text-danger-600">{errors.maxRenewalsPerLoan.message}</p>}
          </Field>
          <Field id="dueReminderLeadDays" label="Due Reminder Lead (days)" hint="Days before due date to alert borrowers that a book is due soon (1–14).">
            <input id="dueReminderLeadDays" type="number" min="1" max="14" step="1" {...register('dueReminderLeadDays', { valueAsNumber: true })} className={inputClass} />
            {errors.dueReminderLeadDays && <p className="mt-1 text-xs text-danger-600">{errors.dueReminderLeadDays.message}</p>}
          </Field>
        </div>
      </section>

      <section>
        <h3 className={sectionHeadingClass}>Fine & Member Blocking Policy</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field id="finePerDay" label="Fine per Day (₹)" hint="Daily penalty rate for overdue books.">
            <input id="finePerDay" type="number" step="0.5" min="0" max="100" {...register('finePerDay', { valueAsNumber: true })} className={inputClass} />
            {errors.finePerDay && <p className="mt-1 text-xs text-danger-600">{errors.finePerDay.message}</p>}
          </Field>
          <Field id="maxFinePerBook" label="Max Fine per Book (₹)" hint="Maximum fine ceiling per book borrowed.">
            <input id="maxFinePerBook" type="number" min="0" max="5000" step="1" {...register('maxFinePerBook', { valueAsNumber: true })} className={inputClass} />
            {errors.maxFinePerBook && <p className="mt-1 text-xs text-danger-600">{errors.maxFinePerBook.message}</p>}
          </Field>
          <Field id="blockFineThreshold" label="Block Fine Threshold (₹)" hint="Unpaid fine limit above which borrowing is automatically blocked (when fine exceeds this amount).">
            <input id="blockFineThreshold" type="number" min="0" max="10000" step="1" {...register('blockFineThreshold', { valueAsNumber: true })} className={inputClass} />
            {errors.blockFineThreshold && <p className="mt-1 text-xs text-danger-600">{errors.blockFineThreshold.message}</p>}
          </Field>
          <Field id="blockOverdueDays" label="Block Overdue Threshold (days)" hint="Days overdue limit beyond which borrowing is automatically blocked (when overdue days exceed this limit).">
            <input id="blockOverdueDays" type="number" min="1" max="90" step="1" {...register('blockOverdueDays', { valueAsNumber: true })} className={inputClass} />
            {errors.blockOverdueDays && <p className="mt-1 text-xs text-danger-600">{errors.blockOverdueDays.message}</p>}
          </Field>
        </div>
      </section>

      <section>
        <h3 className={sectionHeadingClass}>Reservations & Hours</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field id="reservationHoldDays" label="Reservation Hold (days)">
            <input id="reservationHoldDays" type="number" {...register('reservationHoldDays', { valueAsNumber: true })} className={inputClass} />
            {errors.reservationHoldDays && <p className="mt-1 text-xs text-danger-600">{errors.reservationHoldDays.message}</p>}
          </Field>
          <Field id="workingHoursOpen" label="Opening Time">
            <input id="workingHoursOpen" type="time" {...register('workingHours.open')} className={inputClass} />
          </Field>
          <Field id="workingHoursClose" label="Closing Time">
            <input id="workingHoursClose" type="time" {...register('workingHours.close')} className={inputClass} />
          </Field>
        </div>
      </section>

      {isAdmin ? (
        <section>
          <h3 className={sectionHeadingClass}>College & Contact Information</h3>
          <p className="mb-4 text-xs text-secondary-500">
            These details are displayed across the library portal and the public website contact section & footer.
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field id="collegeName" label="College Name">
              <input id="collegeName" {...register('collegeName')} className={inputClass} />
              {errors.collegeName && <p className="mt-1 text-xs text-danger-600">{errors.collegeName.message}</p>}
            </Field>
            <Field id="academicYear" label="Academic Year">
              <input id="academicYear" {...register('academicYear')} className={inputClass} />
              {errors.academicYear && <p className="mt-1 text-xs text-danger-600">{errors.academicYear.message}</p>}
            </Field>

            <Field id="collegePhone" label="Phone / Mobile Number" hint="Primary contact number shown to students and public.">
              <input id="collegePhone" placeholder="+91 674 247 2210" {...register('collegePhone')} className={inputClass} />
              {errors.collegePhone && <p className="mt-1 text-xs text-danger-600">{errors.collegePhone.message}</p>}
            </Field>
            <Field id="collegeAltPhone" label="Alternate Mobile / Phone" hint="Secondary contact number.">
              <input id="collegeAltPhone" placeholder="+91 674 247 2211" {...register('collegeAltPhone')} className={inputClass} />
              {errors.collegeAltPhone && <p className="mt-1 text-xs text-danger-600">{errors.collegeAltPhone.message}</p>}
            </Field>

            <Field id="collegeEmail" label="College Email Address">
              <input id="collegeEmail" type="email" placeholder="info@pathanisamantacollege.ac.in" {...register('collegeEmail')} className={inputClass} />
              {errors.collegeEmail && <p className="mt-1 text-xs text-danger-600">{errors.collegeEmail.message}</p>}
            </Field>
            <Field id="libraryEmail" label="Library Email Address">
              <input id="libraryEmail" type="email" placeholder="library@pathanisamantacollege.ac.in" {...register('libraryEmail')} className={inputClass} />
              {errors.libraryEmail && <p className="mt-1 text-xs text-danger-600">{errors.libraryEmail.message}</p>}
            </Field>

            <div className="sm:col-span-2 lg:col-span-3">
              <Field id="collegeAddress" label="College Address" hint="Full postal address with district and PIN code.">
                <input id="collegeAddress" placeholder="Pathani Samanta College, Khandapara, Nayagarh District, Odisha, PIN 752054" {...register('collegeAddress')} className={inputClass} />
                {errors.collegeAddress && <p className="mt-1 text-xs text-danger-600">{errors.collegeAddress.message}</p>}
              </Field>
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <Field id="officeHours" label="Office & Library Working Hours" hint="Displayed on public contact section.">
                <input id="officeHours" placeholder="Monday – Saturday, 10:00 AM – 5:00 PM" {...register('officeHours')} className={inputClass} />
                {errors.officeHours && <p className="mt-1 text-xs text-danger-600">{errors.officeHours.message}</p>}
              </Field>
            </div>
          </div>
        </section>
      ) : (
        <div className="rounded-lg border border-secondary-200 bg-secondary-50/70 p-3 text-xs text-secondary-600">
          College and portal contact information is managed by the System Administrator.
        </div>
      )}

      <div className="rounded-lg border border-dashed border-warning-500/40 bg-warning-50 p-3 text-xs text-warning-700">
        These business rules are configurable defaults and are subject to confirmation by the Librarian and Principal
        before go-live, per the college's BRD.
      </div>

      <div className="flex justify-end gap-2 border-t border-[#465e85]/15 pt-4">
        <Button type="button" variant="outline" onClick={handleResetClick}>
          Reset to Defaults
        </Button>
        <Button type="submit" isLoading={isSubmitting} disabled={!isDirty}>
          Save Changes
        </Button>
      </div>
    </form>
  );
}

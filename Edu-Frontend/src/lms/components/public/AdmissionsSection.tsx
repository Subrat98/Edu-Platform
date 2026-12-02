import toast from 'react-hot-toast';
import { CalendarCheck, CheckCircle2 } from 'lucide-react';
import { ADMISSION_ELIGIBILITY, ADMISSION_STEPS, IMPORTANT_DATES } from '@/data/admissions';
import { Button } from '@/components/common/Button';

export function AdmissionsSection() {
  function handleApply() {
    toast('Admissions are managed externally via the SAMS Odisha portal. This demo does not submit a real application.');
  }

  return (
    <section id="admissions" aria-labelledby="admissions-heading" className="bg-white py-16 lg:py-24">
      <div className="mx-auto w-full max-w-[1780px] px-4 sm:px-6 md:px-10 lg:px-12 xl:px-16">
        <div className="mx-auto max-w-4xl text-center">
          <h2 id="admissions-heading" className="font-display text-2xl font-bold text-ink sm:text-3xl lg:text-4xl">
            Admissions
          </h2>
          <span aria-hidden className="mx-auto mt-3 block h-1 w-16 rounded-full bg-primary-500" />
          <p className="mt-4 text-secondary-600 sm:text-base">Here is how admission to our undergraduate programmes works, from registration to confirmation.</p>
        </div>

        <div className="mt-12 grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <h3 className="text-base font-semibold text-ink">Eligibility</h3>
            <ul className="mt-3 space-y-2.5">
              {ADMISSION_ELIGIBILITY.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-secondary-600">
                  <CheckCircle2 className="mt-0.5 size-4 flex-none text-accent-500" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>

            <h3 className="mt-8 text-base font-semibold text-ink">Important Dates</h3>
            <div className="mt-3 divide-y divide-secondary-100 rounded-xl border border-secondary-100">
              {IMPORTANT_DATES.map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                  <span className="flex items-center gap-2 text-secondary-600">
                    <CalendarCheck className="size-4 flex-none text-secondary-400" aria-hidden />
                    {item.label}
                  </span>
                  <span className="flex-none font-medium text-ink">{item.date}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-secondary-400">Dates shown are illustrative for this demo and are announced afresh by SAMS Odisha each year.</p>

            <Button onClick={handleApply} size="lg" className="mt-6">
              Apply via SAMS Odisha
            </Button>
          </div>

          <div>
            <h3 className="text-base font-semibold text-ink">Admission Process</h3>
            <ol className="mt-4 space-y-6">
              {ADMISSION_STEPS.map((item, i) => (
                <li key={item.step} className="relative flex gap-4 pl-1">
                  {i < ADMISSION_STEPS.length - 1 && (
                    <span aria-hidden className="absolute left-[19px] top-10 h-[calc(100%-1rem)] w-px bg-secondary-200" />
                  )}
                  <span className="flex size-9 flex-none items-center justify-center rounded-full bg-primary-500 text-sm font-semibold text-white">
                    {item.step}
                  </span>
                  <div>
                    <p className="font-medium text-ink">{item.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-secondary-600">{item.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}

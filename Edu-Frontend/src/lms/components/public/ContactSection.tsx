import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import { CONTACT } from '@/constants/contact';
import { useSettingsStore } from '@/store/settingsStore';
import { ContactForm } from './ContactForm';

export function ContactSection() {
  const settings = useSettingsStore((s) => s.settings);

  const address = settings.collegeAddress || CONTACT.address;
  const phone = settings.collegePhone
    ? settings.collegeAltPhone
      ? `${settings.collegePhone} / ${settings.collegeAltPhone}`
      : settings.collegePhone
    : `${CONTACT.phone} / ${CONTACT.altPhone}`;
  const email = settings.collegeEmail
    ? settings.libraryEmail
      ? `${settings.collegeEmail} · ${settings.libraryEmail}`
      : settings.collegeEmail
    : `${CONTACT.email} · ${CONTACT.libraryEmail}`;
  const officeHours = settings.officeHours || CONTACT.officeHours;

  const details = [
    { icon: MapPin, label: 'Address', value: address },
    { icon: Phone, label: 'Phone', value: phone },
    { icon: Mail, label: 'Email', value: email },
    { icon: Clock, label: 'Office Hours', value: officeHours },
  ];
  return (
    <section id="contact" aria-labelledby="contact-heading" className="bg-surface py-16 lg:py-24">
      <div className="mx-auto w-full max-w-[1780px] px-4 sm:px-6 md:px-10 lg:px-12 xl:px-16">
        <div className="mx-auto max-w-4xl text-center">
          <h2 id="contact-heading" className="font-display text-2xl font-bold text-ink sm:text-3xl lg:text-4xl">
            Get in Touch
          </h2>
          <span aria-hidden className="mx-auto mt-3 block h-1 w-16 rounded-full bg-primary-500" />
          <p className="mt-4 text-secondary-600 sm:text-base">Have a question about admissions, courses, or the library? Reach out to our office.</p>
        </div>

        <div className="mt-12 grid gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-4 lg:col-span-5">
            {details.map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-start gap-4 rounded-xl border border-secondary-100 bg-white p-4 sm:p-5 shadow-sm">
                <span className="flex size-10 flex-none items-center justify-center rounded-lg bg-primary-50 text-primary-600">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-medium text-secondary-500">{label}</p>
                  <p className="mt-0.5 text-sm sm:text-base text-ink font-medium">{value}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-secondary-100 bg-white p-6 sm:p-8 shadow-sm lg:col-span-7">
            <ContactForm />
          </div>
        </div>
      </div>
    </section>
  );
}

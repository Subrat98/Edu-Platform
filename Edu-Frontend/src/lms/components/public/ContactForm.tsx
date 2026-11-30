import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { contactSchema, type ContactFormValues } from '@/utils/validators/contactSchema';
import { Button } from '@/components/common/Button';

export function ContactForm() {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: '', email: '', subject: '', message: '' },
  });

  async function onSubmit() {
    toast.success('Message sent — our office will get back to you soon.');
    reset();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-name" className="mb-1 block text-sm font-medium text-secondary-700">
            Name
          </label>
          <input
            id="contact-name"
            type="text"
            autoComplete="name"
            {...register('name')}
            className="w-full rounded-lg border border-secondary-200 px-3 py-2.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
          {errors.name && <p className="mt-1 text-xs text-danger-600">{errors.name.message}</p>}
        </div>

        <div>
          <label htmlFor="contact-email" className="mb-1 block text-sm font-medium text-secondary-700">
            Email
          </label>
          <input
            id="contact-email"
            type="email"
            autoComplete="email"
            {...register('email')}
            className="w-full rounded-lg border border-secondary-200 px-3 py-2.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
          {errors.email && <p className="mt-1 text-xs text-danger-600">{errors.email.message}</p>}
        </div>
      </div>

      <div>
        <label htmlFor="contact-subject" className="mb-1 block text-sm font-medium text-secondary-700">
          Subject
        </label>
        <input
          id="contact-subject"
          type="text"
          {...register('subject')}
          className="w-full rounded-lg border border-secondary-200 px-3 py-2.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
        />
        {errors.subject && <p className="mt-1 text-xs text-danger-600">{errors.subject.message}</p>}
      </div>

      <div>
        <label htmlFor="contact-message" className="mb-1 block text-sm font-medium text-secondary-700">
          Message
        </label>
        <textarea
          id="contact-message"
          rows={4}
          {...register('message')}
          className="w-full rounded-lg border border-secondary-200 px-3 py-2.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
        />
        {errors.message && <p className="mt-1 text-xs text-danger-600">{errors.message.message}</p>}
      </div>

      <Button type="submit" size="lg" className="w-full" isLoading={isSubmitting}>
        Send Message
      </Button>
    </form>
  );
}

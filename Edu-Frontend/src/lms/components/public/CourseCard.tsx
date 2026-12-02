import type { LucideIcon } from 'lucide-react';
import type { Course } from '@/data/courses';

interface CourseCardProps {
  course: Course;
  icon: LucideIcon;
}

export function CourseCard({ course, icon: Icon }: CourseCardProps) {
  return (
    <div className="flex h-full flex-col rounded-xl border border-secondary-100 bg-white p-5 shadow-sm">
      <span className="flex size-10 flex-none items-center justify-center rounded-lg bg-primary-50 text-primary-600">
        <Icon className="size-5" aria-hidden />
      </span>
      <h3 className="mt-4 text-base font-semibold text-ink">{course.title}</h3>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-secondary-600">{course.description}</p>
      <div className="mt-4 flex items-center justify-between border-t border-secondary-100 pt-3 text-xs text-secondary-500">
        <span>{course.duration}</span>
        <span>{course.seats} seats</span>
      </div>
    </div>
  );
}

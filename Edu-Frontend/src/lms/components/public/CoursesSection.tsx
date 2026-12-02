import { COURSES, COURSE_STREAMS } from '@/data/courses';
import { CourseCard } from './CourseCard';

export function CoursesSection() {
  return (
    <section id="courses" aria-labelledby="courses-heading" className="bg-surface py-16 lg:py-24">
      <div className="mx-auto w-full max-w-[1780px] px-4 sm:px-6 md:px-10 lg:px-12 xl:px-16">
        <div className="mx-auto max-w-4xl text-center">
          <h2 id="courses-heading" className="font-display text-2xl font-bold text-ink sm:text-3xl lg:text-4xl">
            Courses Offered
          </h2>
          <span aria-hidden className="mx-auto mt-3 block h-1 w-16 rounded-full bg-primary-500" />
          <p className="mt-4 text-secondary-600 sm:text-base">
            Honours and general degree programmes across three streams, each backed by qualified faculty and
            well-equipped departments.
          </p>
        </div>

        <div className="mt-12 space-y-12">
          {COURSE_STREAMS.map(({ stream, icon: Icon, blurb }) => (
            <div key={stream}>
              <div className="flex items-center gap-3">
                <span className="flex size-9 flex-none items-center justify-center rounded-lg bg-primary-500 text-white">
                  <Icon className="size-4.5" aria-hidden />
                </span>
                <div>
                  <h3 className="text-lg font-semibold text-ink">{stream}</h3>
                  <p className="text-sm text-secondary-500">{blurb}</p>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
                {COURSES.filter((course) => course.stream === stream).map((course) => (
                  <div key={course.id} className="h-full">
                    <CourseCard course={course} icon={Icon} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

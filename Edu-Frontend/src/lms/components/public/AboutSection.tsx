import { Award, BookOpenCheck, Building2, Users2 } from 'lucide-react';
import { getImage } from '@/assets/images/images';
import { COLLEGE } from '@/constants/college';

const HIGHLIGHTS = [
  { icon: Award, text: 'UGC-recognised degree college, affiliated to Utkal University' },
  { icon: Building2, text: 'NAAC accredited, with modern classrooms and science laboratories' },
  { icon: BookOpenCheck, text: 'A well-stocked library with a digital catalogue and e-journal access' },
  { icon: Users2, text: 'An experienced faculty committed to student mentorship and research' },
];

export function AboutSection() {
  const image = getImage('campus-lawn');

  return (
    <section id="about" aria-labelledby="about-heading" className="bg-white py-16 lg:py-24">
      <div className="mx-auto grid w-full max-w-[1780px] items-center gap-10 px-4 sm:px-6 md:px-10 lg:px-12 xl:px-16 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-7">
          <h2 id="about-heading" className="font-display text-2xl font-bold text-ink sm:text-3xl lg:text-4xl">
            About {COLLEGE.name}
          </h2>
          <span aria-hidden className="mt-3 block h-1 w-16 rounded-full bg-primary-500" />
          <p className="mt-5 leading-relaxed text-secondary-600 sm:text-base">
            Established in {COLLEGE.established} at {COLLEGE.location}, {COLLEGE.name} has grown into one of the region's
            trusted centres for undergraduate education. We offer honours and general degree programmes across the
            Science, Commerce and Arts streams, combining rigorous academics with a strong culture of co-curricular
            activity, sport and community engagement.
          </p>
          <p className="mt-4 leading-relaxed text-secondary-600 sm:text-base">
            Our mission is to provide accessible, quality higher education that prepares students for further study and
            meaningful careers, while preserving and promoting the language, culture and values of Odisha.
          </p>
          <ul className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 rounded-lg border border-secondary-100 bg-secondary-50/50 p-3 text-sm text-secondary-700">
                <span className="mt-0.5 flex size-8 flex-none items-center justify-center rounded-lg bg-primary-100 text-primary-700">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="leading-snug">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div aria-hidden className="overflow-hidden rounded-2xl shadow-xl lg:col-span-5">
          <img
            src={image.src}
            srcSet={image.srcSet}
            sizes="(min-width: 1024px) 40vw, 90vw"
            width={image.width}
            height={image.height}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        </div>
      </div>
    </section>
  );
}

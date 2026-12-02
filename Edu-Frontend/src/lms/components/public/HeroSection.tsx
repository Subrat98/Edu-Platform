import { BookOpen, GraduationCap, Building2, ExternalLink } from 'lucide-react';
import { getImage } from '@/assets/images/images';
import { COLLEGE } from '@/constants/college';
import { useLmsEntry } from '@/access/useLmsEntry';
import { ButtonLink } from '@/components/common/ButtonLink';

export function HeroSection() {
  const hero = getImage('hero-gate');
  const entry = useLmsEntry();

  return (
    <section id="home" aria-label="Welcome" className="relative isolate overflow-hidden bg-primary-900">
      <div aria-hidden className="absolute inset-0 -z-10">
        <img
          src={hero.src}
          srcSet={hero.srcSet}
          sizes="100vw"
          width={hero.width}
          height={hero.height}
          alt=""
          decoding="async"
          fetchPriority="high"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-primary-900/90 via-primary-900/70 to-primary-900/40" />
        <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-primary-900 to-transparent" />
      </div>

      <div className="relative mx-auto w-full max-w-[1780px] px-3 sm:px-6 md:px-10 lg:px-12 xl:px-16 py-10 sm:py-20 lg:py-24 text-white">
        <div className="grid items-center gap-8 lg:grid-cols-12 xl:gap-16">
          {/* Main Welcome Content */}
          <div className="text-center lg:col-span-7 xl:col-span-8 lg:text-left">
            <p className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-3 py-1 text-[11px] sm:text-xs font-bold uppercase tracking-wider backdrop-blur-md">
              <span className="size-1.5 sm:size-2 rounded-full bg-gold-400" />
              Degree College · Est. {COLLEGE.established}
            </p>
            <h1 className="font-display text-2xl sm:text-4xl md:text-5xl xl:text-6xl font-extrabold leading-tight text-white break-words">
              {COLLEGE.name}
            </h1>
            <p lang="or" className="mt-1.5 text-xs sm:text-base md:text-lg text-gold-300 font-medium">
              {[COLLEGE.nameOdia, COLLEGE.locationOdia].filter(Boolean).join(', ')}
            </p>
            <p className="mt-1 text-xs sm:text-sm md:text-base text-white/80">{COLLEGE.location}</p>
            <span aria-hidden className="mx-auto mt-4 sm:mt-6 block h-1 sm:h-1.5 w-16 sm:w-24 rounded-full bg-gold-500 lg:mx-0" />
            <p className="mx-auto mt-4 sm:mt-6 max-w-4xl text-sm sm:text-lg md:text-xl leading-relaxed text-white/90 lg:mx-0">
              {COLLEGE.tagline}
            </p>

            <div className="mt-6 sm:mt-8 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5 sm:flex-row lg:justify-start">
              <a
                href="#courses"
                className="inline-flex items-center justify-center rounded-xl bg-gold-500 hover:bg-gold-400 px-4 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-bold text-slate-950 transition-all shadow-lg hover:shadow-gold-500/20"
              >
                Explore Courses
              </a>
              <a
                href="#notices"
                className="inline-flex items-center justify-center rounded-xl border border-white/30 bg-white/10 hover:bg-white/20 px-4 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-white backdrop-blur-sm transition-all"
              >
                Notice Board
              </a>
              <ButtonLink
                to={entry.href}
                className="inline-flex items-center justify-center rounded-xl border border-gold-400/50 bg-primary-800/80 hover:bg-primary-700 px-4 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-gold-300 backdrop-blur-sm transition-all"
              >
                {entry.label}
              </ButtonLink>
            </div>
          </div>

          {/* Quick Info / Glance Card to fill horizontal canvas */}
          <div className="mx-auto w-full max-w-md lg:col-span-5 xl:col-span-4 lg:mx-0">
            <div className="rounded-2xl border border-white/20 bg-white/10 p-4 sm:p-7 backdrop-blur-md shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/15 pb-3 sm:pb-4">
                <h2 className="text-xs sm:text-sm md:text-base font-bold uppercase tracking-wider text-gold-300">
                  Campus Overview
                </h2>
                <span className="rounded-full bg-gold-500/20 px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold text-gold-300 border border-gold-400/30">
                  Utkal Univ.
                </span>
              </div>

              <div className="mt-4 sm:mt-5 space-y-3 sm:space-y-4 text-xs sm:text-sm text-white/90">
                <div className="flex items-start gap-2.5 sm:gap-3.5">
                  <span className="flex size-7 sm:size-8 shrink-0 items-center justify-center rounded-lg bg-white/15 text-gold-300">
                    <GraduationCap className="size-3.5 sm:size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-white text-xs sm:text-sm">Undergraduate Honours</p>
                    <p className="text-[11px] sm:text-xs text-white/75 leading-tight">Arts, Science & Commerce streams</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 sm:gap-3.5">
                  <span className="flex size-7 sm:size-8 shrink-0 items-center justify-center rounded-lg bg-white/15 text-gold-300">
                    <BookOpen className="size-3.5 sm:size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-white text-xs sm:text-sm">Automated Digital Library</p>
                    <p className="text-[11px] sm:text-xs text-white/75 leading-tight">15,000+ books, journals & barcoded circulation</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 sm:gap-3.5">
                  <span className="flex size-7 sm:size-8 shrink-0 items-center justify-center rounded-lg bg-white/15 text-gold-300">
                    <Building2 className="size-3.5 sm:size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-white text-xs sm:text-sm">SAMS Odisha Central Admission</p>
                    <p className="text-[11px] sm:text-xs text-white/75 leading-tight">Direct online registration & counselling</p>
                  </div>
                </div>
              </div>

              <div className="mt-4 sm:mt-6 border-t border-white/15 pt-3.5 sm:pt-5">
                <a
                  href="#admissions"
                  className="flex w-full items-center justify-center gap-1.5 sm:gap-2 rounded-xl bg-white/15 hover:bg-white/25 py-2 sm:py-2.5 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-white transition-colors"
                >
                  <span>Admission Guidelines</span>
                  <ExternalLink className="size-3 sm:size-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* 4-Column Metric Statistics Bar spanning the full width */}
        <div className="mt-8 sm:mt-16 grid grid-cols-2 gap-2.5 sm:gap-6 lg:gap-8 border-t border-white/20 pt-6 sm:pt-10 sm:grid-cols-4 w-full">
          <div className="rounded-xl bg-white/5 p-3 sm:p-5 border border-white/10 backdrop-blur-sm overflow-hidden flex flex-col justify-between">
            <p className="font-display text-base sm:text-2xl md:text-3xl lg:text-4xl font-extrabold text-gold-300 leading-tight">3 Streams</p>
            <p className="mt-1 text-[11px] sm:text-sm text-white/80 font-medium leading-tight">Arts, Science & Commerce Programmes</p>
          </div>
          <div className="rounded-xl bg-white/5 p-3 sm:p-5 border border-white/10 backdrop-blur-sm overflow-hidden flex flex-col justify-between">
            <p className="font-display text-base sm:text-2xl md:text-3xl lg:text-4xl font-extrabold text-gold-300 leading-tight">15,000+</p>
            <p className="mt-1 text-[11px] sm:text-sm text-white/80 font-medium leading-tight">Library Volumes & Academic Journals</p>
          </div>
          <div className="rounded-xl bg-white/5 p-3 sm:p-5 border border-white/10 backdrop-blur-sm overflow-hidden flex flex-col justify-between">
            <p className="font-display text-sm xs:text-base sm:text-xl md:text-2xl lg:text-4xl font-extrabold text-gold-300 leading-tight break-words">NAAC Accredited</p>
            <p className="mt-1 text-[11px] sm:text-sm text-white/80 font-medium leading-tight">UGC Recognised & Affiliated</p>
          </div>
          <div className="rounded-xl bg-white/5 p-3 sm:p-5 border border-white/10 backdrop-blur-sm overflow-hidden flex flex-col justify-between">
            <p className="font-display text-sm xs:text-base sm:text-xl md:text-2xl lg:text-4xl font-extrabold text-gold-300 leading-tight break-words">SAMS Portal</p>
            <p className="mt-1 text-[11px] sm:text-sm text-white/80 font-medium leading-tight">Govt. of Odisha Higher Education</p>
          </div>
        </div>
      </div>
    </section>
  );
}

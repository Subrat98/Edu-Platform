import type { Notice } from '@/types';

/** Illustrative notice-board entries for the public landing page (not fetched from the live API). */
export const PUBLIC_NOTICES: Notice[] = [
  {
    id: 'pn-1',
    title: 'Spot Admission — Vacant Seats, +3 1st Semester (2026-27)',
    content: 'Candidates who missed the regular SAMS Odisha rounds may apply for spot admission against seats still vacant in Science, Commerce and Arts programmes.',
    category: 'Admissions',
    publishDate: '2026-09-15',
    createdBy: 'Admission Cell',
  },
  {
    id: 'pn-2',
    title: 'Scholarship Application Window Open (OSFAS / SSG)',
    content: 'Eligible students can now apply for state and central government scholarships through the OSFAS portal. Last date to apply is 31 October.',
    category: 'Admissions',
    publishDate: '2026-09-25',
    createdBy: 'Admission Cell',
  },
  {
    id: 'pn-3',
    title: 'Re-registration for 3rd & 5th Semester Students',
    content: 'Continuing students must complete online re-registration and fee payment before the semester examination form fill-up begins.',
    category: 'Admissions',
    publishDate: '2026-10-01',
    createdBy: 'Admission Cell',
  },
  {
    id: 'pn-4',
    title: 'CHSE +3 5th Semester (Odd Semester) Examination Routine',
    content: 'The examination routine for the odd-semester honours and general examinations has been released. Admit cards will follow two weeks before the exam.',
    category: 'Examinations',
    publishDate: '2026-10-05',
    createdBy: 'Examination Branch',
  },
  {
    id: 'pn-5',
    title: 'Annual Function & Cultural Fest — 2026',
    content: 'The college annual function and cultural fest will be held on the main campus grounds this November. All students, staff and parents are cordially invited.',
    category: 'Events',
    publishDate: '2026-11-15',
    createdBy: "Principal's Office",
  },
  {
    id: 'pn-6',
    title: 'New Arrivals: NCERT & Competitive-Exam Books Added',
    content: 'The central library has added a new collection of NCERT textbooks and competitive-examination guides. Members may issue them from the front desk.',
    category: 'Library Notices',
    publishDate: '2026-09-20',
    createdBy: 'Librarian',
  },
  {
    id: 'pn-7',
    title: 'College Closed on Account of Local Holiday',
    content: 'The college office and library will remain closed on account of a declared local holiday. Regular hours resume the following working day.',
    category: 'Circulars',
    publishDate: '2026-10-20',
    createdBy: "Principal's Office",
  },
];

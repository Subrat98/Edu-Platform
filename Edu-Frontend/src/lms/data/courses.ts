import { FlaskConical, Landmark, BookOpenText } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Department } from '@/constants/departments';

export interface Course {
  id: string;
  stream: Department;
  title: string;
  duration: string;
  seats: number;
  description: string;
}

export const COURSE_STREAMS: { stream: Department; icon: LucideIcon; blurb: string }[] = [
  { stream: 'Science', icon: FlaskConical, blurb: 'Laboratory-driven honours programmes in the physical and life sciences.' },
  { stream: 'Commerce', icon: Landmark, blurb: 'Accounting, finance and business management grounded in practical case study.' },
  { stream: 'Arts', icon: BookOpenText, blurb: 'Language, literature, history and social-science programmes with strong tutorial support.' },
];

export const COURSES: Course[] = [
  { id: 'bsc-physics', stream: 'Science', title: 'B.Sc. in Physics (Honours)', duration: '3 Years · 6 Semesters', seats: 48, description: 'Core mechanics, electromagnetism and modern physics with a dedicated instrumentation laboratory.' },
  { id: 'bsc-chemistry', stream: 'Science', title: 'B.Sc. in Chemistry (Honours)', duration: '3 Years · 6 Semesters', seats: 48, description: 'Organic, inorganic and physical chemistry with hands-on analytical lab sessions.' },
  { id: 'bsc-mathematics', stream: 'Science', title: 'B.Sc. in Mathematics (Honours)', duration: '3 Years · 6 Semesters', seats: 48, description: 'Pure and applied mathematics covering algebra, calculus and numerical methods.' },
  { id: 'bsc-botany-zoology', stream: 'Science', title: 'B.Sc. in Botany & Zoology', duration: '3 Years · 6 Semesters', seats: 40, description: 'Plant and animal sciences with field study trips and a herbarium/museum collection.' },
  { id: 'bcom-honours', stream: 'Commerce', title: 'B.Com. (Honours)', duration: '3 Years · 6 Semesters', seats: 64, description: 'Accounting, taxation, business law and corporate finance with live case studies.' },
  { id: 'bcom-general', stream: 'Commerce', title: 'B.Com. (General)', duration: '3 Years · 6 Semesters', seats: 48, description: 'A broad-based commerce foundation covering accounting, economics and management.' },
  { id: 'ba-odia', stream: 'Arts', title: 'B.A. in Odia (Honours)', duration: '3 Years · 6 Semesters', seats: 40, description: 'Odia language, classical and modern literature, and regional linguistics.' },
  { id: 'ba-english', stream: 'Arts', title: 'B.A. in English (Honours)', duration: '3 Years · 6 Semesters', seats: 40, description: 'British, American and Indian writing in English with strong communicative-English support.' },
  { id: 'ba-history', stream: 'Arts', title: 'B.A. in History (Honours)', duration: '3 Years · 6 Semesters', seats: 32, description: 'Ancient to modern Indian and Odishan history with archival project work.' },
  { id: 'ba-political-science', stream: 'Arts', title: 'B.A. in Political Science (Honours)', duration: '3 Years · 6 Semesters', seats: 32, description: 'Indian constitution, political theory and public administration.' },
];

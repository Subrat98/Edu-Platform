import type { Member, MemberStatus } from '@/types';
import { DEPARTMENTS, ACADEMIC_YEARS } from '@/constants/departments';
import { SEED_COUNTS } from './seedConfig';
import { createSeededRandom, pickFrom, randomInt } from './seededRandom';

const FIRST_NAMES = [
  'Ankit', 'Priya', 'Rahul', 'Swagatika', 'Debasis', 'Manisha', 'Suresh', 'Ipsita',
  'Bikash', 'Rina', 'Alok', 'Sunita', 'Pradeep', 'Kavita', 'Rajesh', 'Sushree',
  'Amit', 'Lipsa', 'Sanjay', 'Nandini',
];
const LAST_NAMES = [
  'Rout', 'Patra', 'Nayak', 'Sahoo', 'Behera', 'Das', 'Mohanty', 'Panda',
  'Pradhan', 'Jena', 'Swain', 'Mallick', 'Dash', 'Bal', 'Sethi',
];

const STATUS_WEIGHTS: MemberStatus[] = [
  ...Array(90).fill('Active'),
  ...Array(7).fill('Inactive'),
  ...Array(3).fill('Suspended'),
];

function buildGeneratedMembers(count: number): Member[] {
  const rng = createSeededRandom(7);
  const members: Member[] = [];

  // Fixed first member so the demo student login (2026001 / student123)
  // maps to a real, browsable member record with real loans/fines.
  members.push({
    id: 'member_1001',
    memberId: 'MEM-1001',
    name: 'Ankit Rout',
    role: 'student',
    rollNumber: '2026001',
    department: 'Science',
    academicYear: '2nd Year',
    email: 'ankit.rout@pscollege.ac.in',
    phone: '9437100001',
    status: 'Active',
    joinDate: '2024-07-01',
  });

  // Seed staff members so all roles can borrow and be issued books
  members.push(
    {
      id: 'member_admin',
      memberId: 'MEM-ADMIN',
      name: 'System Administrator',
      role: 'admin',
      rollNumber: 'admin',
      department: 'Administration',
      email: 'admin@pscollege.ac.in',
      phone: '9437100099',
      status: 'Active',
      joinDate: '2024-01-01',
    },
    {
      id: 'member_librarian',
      memberId: 'MEM-LIBRARIAN',
      name: 'Chief Librarian',
      role: 'librarian',
      rollNumber: 'librarian',
      department: 'Library',
      email: 'librarian@pscollege.ac.in',
      phone: '9437100098',
      status: 'Active',
      joinDate: '2024-01-01',
    },
    {
      id: 'member_staff',
      memberId: 'MEM-STAFF',
      name: 'Circulation Desk Staff',
      role: 'staff',
      rollNumber: 'staff',
      department: 'Library',
      email: 'staff@pscollege.ac.in',
      phone: '9437100097',
      status: 'Active',
      joinDate: '2024-01-01',
    },
    {
      id: 'member_principal',
      memberId: 'MEM-PRINCIPAL',
      name: 'Dr. Principal Officer',
      role: 'principal',
      rollNumber: 'principal',
      department: 'Administration',
      email: 'principal@pscollege.ac.in',
      phone: '9437100096',
      status: 'Active',
      joinDate: '2024-01-01',
    },
  );

  for (let i = 1; i < count; i += 1) {
    const first = pickFrom(rng, FIRST_NAMES);
    const last = pickFrom(rng, LAST_NAMES);
    const rollNumber = `2026${String(i + 1).padStart(3, '0')}`;

    members.push({
      id: `member_${1001 + i}`,
      memberId: `MEM-${1001 + i}`,
      name: `${first} ${last}`,
      rollNumber,
      department: pickFrom(rng, DEPARTMENTS),
      academicYear: pickFrom(rng, ACADEMIC_YEARS),
      email: `${first.toLowerCase()}.${last.toLowerCase()}${i}@pscollege.ac.in`,
      phone: `94371${String(randomInt(rng, 10000, 99999))}`,
      status: pickFrom(rng, STATUS_WEIGHTS),
      joinDate: '2024-07-01',
    });
  }

  return members;
}

export function seedMembers(): Member[] {
  return buildGeneratedMembers(SEED_COUNTS.generatedMembers);
}

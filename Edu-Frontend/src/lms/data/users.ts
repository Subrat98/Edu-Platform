/** Shown on the login page so reviewers can try every role. These match the
 * accounts created by the backend's `seed_demo_data` management command. */
export const DEMO_LOGIN_HINTS: { role: string; username: string; password: string }[] = [
  { role: 'Administrator', username: 'admin', password: 'admin123' },
  { role: 'Librarian', username: 'librarian', password: 'librarian123' },
  { role: 'Staff Desk', username: 'staff', password: 'staff123' },
  { role: 'Principal (Read-Only)', username: 'principal', password: 'principal123' },
  { role: 'Student', username: '2026001', password: 'student123' },
];

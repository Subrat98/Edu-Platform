/**
 * Role-based access for the Library Management System: five roles and a fixed permission matrix
 * (module × action). There is no backend, so permissions are enforced in the browser only
 * (route guards and hidden controls). A real deployment must repeat every check on a server.
 */

export const ROLES = ['admin', 'librarian', 'staff', 'principal', 'student'] as const;
export type Role = (typeof ROLES)[number];

export const STAFF_ROLES: Role[] = ['admin', 'librarian', 'staff', 'principal'];

export const ROLE_META: Record<Role, { label: string; description: string }> = {
  admin: { label: 'Administrator', description: 'Full control of the library system, staff management, and configuration.' },
  librarian: { label: 'Librarian', description: 'Circulation, catalogue management, fines, reports, and library settings.' },
  staff: { label: 'Staff', description: 'Circulation desk operations (issue, return, renew, reserve) and view catalogue/fines.' },
  principal: { label: 'Principal', description: 'Read-only access to all reports, catalogue, and fines.' },
  student: { label: 'Student', description: 'Student self-service portal only.' },
};

export const ACTIONS = ['view', 'create', 'edit', 'delete'] as const;
export type Action = (typeof ACTIONS)[number];

export const MODULES = [
  'members',
  'users',
  'books',
  'circulation',
  'reservations',
  'fines',
  'reports',
  'notices',
  'librarySettings',
] as const;
export type Module = (typeof MODULES)[number];

export interface ModuleMetadata {
  label: string;
  description: string;
  actionLabels?: Partial<Record<Action, string>>;
}

export const MODULE_META: Record<Module, ModuleMetadata> = {
  members: {
    label: 'Members & Students',
    description: 'Student and staff member registration, directory, and membership management.',
    actionLabels: {
      view: 'View Member Directory',
      create: 'Member Addition (Add New Member)',
      edit: 'Edit Member Details',
      delete: 'Delete Member',
    },
  },
  users: {
    label: 'Staff & User Management',
    description: 'Staff accounts, credentials, status toggles, and role-based staff provisioning.',
    actionLabels: {
      view: 'View Staff & Users',
      create: 'Staff Addition (Add Staff / Users)',
      edit: 'Edit Profile & Passwords',
      delete: 'Delete / Deactivate User',
    },
  },
  books: {
    label: 'Books & Catalogue',
    description: 'Book inventory, cataloguing, accessioning, and bibliographic management.',
    actionLabels: {
      view: 'Browse Catalogue',
      create: 'Add New Book',
      edit: 'Edit Book Details',
      delete: 'Remove Book from Catalogue',
    },
  },
  circulation: {
    label: 'Issue & Return (Circulation)',
    description: 'Circulation desk operations for issuing books, processing returns, and renewals.',
    actionLabels: {
      view: 'View Issued Books & Circulation Desk',
      create: 'Issue Book to Member',
      edit: 'Process Book Return / Renewal',
      delete: 'Cancel Circulation Record',
    },
  },
  reservations: {
    label: 'Reservations & Holds',
    description: 'Book reservations, hold queues, and fulfillment workflows.',
    actionLabels: {
      view: 'View Reservations',
      create: 'Create Reservation Hold',
      edit: 'Fulfill / Update Reservation',
      delete: 'Cancel Reservation',
    },
  },
  fines: {
    label: 'Fines & Dues',
    description: 'Overdue penalties, fee assessments, and fine settlement.',
    actionLabels: {
      view: 'View Fines & Outstanding Balances',
      create: 'Manual Fine Assessment',
      edit: 'Collect / Waive Fine',
      delete: 'Void Fine Record',
    },
  },
  reports: {
    label: 'Reports & Analytics',
    description: 'Circulation statistics, overdue audit reports, and inventory analytics.',
    actionLabels: {
      view: 'Generate & View Reports',
      create: 'Export Analytics',
      edit: 'Configure Report Parameters',
      delete: 'Clear Analytics Logs',
    },
  },
  notices: {
    label: 'Notices & Bulletin',
    description: 'Library announcements, circulars, and system notices.',
    actionLabels: {
      view: 'Read Notices',
      create: 'Post Notice Announcement',
      edit: 'Edit Notice',
      delete: 'Delete Notice',
    },
  },
  librarySettings: {
    label: 'Library Settings & Policies',
    description: 'Loan periods, fine rates, maximum borrowing limits, and library rules.',
    actionLabels: {
      view: 'View Library Policies',
      create: 'Define Policy',
      edit: 'Modify Library Settings',
      delete: 'Reset Settings',
    },
  },
};

export type PermissionMatrix = Record<Role, Partial<Record<Module, Action[]>>>;

export function buildDefaultMatrix(): PermissionMatrix {
  const fullAdminPermissions: Partial<Record<Module, Action[]>> = {
    members: ['view', 'create', 'edit', 'delete'],
    users: ['view', 'create', 'edit', 'delete'],
    books: ['view', 'create', 'edit', 'delete'],
    circulation: ['view', 'create', 'edit'],
    reservations: ['view', 'create', 'edit'],
    fines: ['view', 'edit'],
    reports: ['view'],
    notices: ['view', 'create', 'edit', 'delete'],
    librarySettings: ['view', 'edit'],
  };

  const librarianPermissions: Partial<Record<Module, Action[]>> = {
    members: ['view', 'create', 'edit', 'delete'],
    users: ['view', 'create', 'edit', 'delete'],
    books: ['view', 'create', 'edit', 'delete'],
    circulation: ['view', 'create', 'edit'],
    reservations: ['view', 'create', 'edit'],
    fines: ['view', 'edit'],
    reports: ['view'],
    notices: ['view', 'create', 'edit', 'delete'],
    librarySettings: ['view', 'edit'],
  };

  return {
    admin: { ...fullAdminPermissions },
    librarian: { ...librarianPermissions },
    staff: {
      books: ['view'],
      circulation: ['view', 'create', 'edit'],
      reservations: ['view', 'create', 'edit'],
      fines: ['view'],
      notices: ['view'],
    },
    principal: {
      books: ['view'],
      fines: ['view'],
      reports: ['view'],
      notices: ['view'],
    },
    student: {},
  };
}

export function can(matrix: PermissionMatrix, role: Role | undefined | null, module: Module, action: Action = 'view'): boolean {
  if (!role) return false;
  return matrix[role]?.[module]?.includes(action) ?? false;
}

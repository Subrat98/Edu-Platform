import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, FileSpreadsheet } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/common/Button';
import { DataTable } from '@/components/tables/DataTable';
import { createMemberColumns, type MemberRow } from '@/components/tables/columns/memberColumns';
import { MemberFormModal } from '@/components/modals/MemberFormModal';
import { MemberBulkImportModal } from '@/components/modals/MemberBulkImportModal';
import { useConfirm } from '@/components/common/ConfirmDialogProvider';
import { useCan } from '@/access/useCan';
import { useMembersStore } from '@/store/membersStore';
import { useLoansStore } from '@/store/loansStore';
import { useFinesStore } from '@/store/finesStore';
import { DEPARTMENTS } from '@/constants/departments';
import { ROUTES } from '@/routes/routePaths';
import { downloadNocPdf } from '@/utils/nocPdf';
import type { Member, MemberStatus, Role } from '@/types';
import type { MemberFormValues } from '@/utils/validators/memberSchema';

export function MembersPage() {
  const navigate = useNavigate();
  const members = useMembersStore((s) => s.members);
  const fetchMembers = useMembersStore((s) => s.fetchMembers);
  const createMember = useMembersStore((s) => s.createMember);
  const updateMember = useMembersStore((s) => s.updateMember);
  const deleteMember = useMembersStore((s) => s.deleteMember);
  const loans = useLoansStore((s) => s.loans);
  const fines = useFinesStore((s) => s.fines);
  const confirm = useConfirm();

  const [formOpen, setFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | undefined>(undefined);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [roleFilter, setRoleFilter] = useState<'All' | Role>('All');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'All' | MemberStatus>('All');

  useEffect(() => {
    void fetchMembers();
  }, [fetchMembers]);

  const rows: MemberRow[] = useMemo(
    () =>
      members
        .filter((m) => roleFilter === 'All' || (m.role ?? 'student') === roleFilter)
        .filter((m) => departmentFilter === 'All' || m.department === departmentFilter)
        .filter((m) => statusFilter === 'All' || m.status === statusFilter)
        .map((m) => ({
          ...m,
          totalBooksIssued: loans.filter((l) => l.memberId === m.memberId && l.status === 'Active').length,
          outstandingFine: fines
            .filter((f) => f.memberId === m.memberId && (f.status === 'Pending' || f.status === 'accruing' || f.status === 'Accruing' || f.isAccruing))
            .reduce((sum, f) => sum + Number(f.amount), 0),
        })),
    [members, loans, fines, roleFilter, departmentFilter, statusFilter],
  );

  function openAddForm() {
    setEditingMember(undefined);
    setFormOpen(true);
  }

  function openEditForm(member: Member) {
    setEditingMember(member);
    setFormOpen(true);
  }

  async function handleFormSubmit(values: MemberFormValues) {
    if (editingMember) {
      const result = await updateMember(editingMember.id, values);
      if (result.ok) {
        toast.success('Member updated.');
        setFormOpen(false);
      } else {
        toast.error(result.error);
      }
      return;
    }

    const result = await createMember(values);
    if (result.ok) {
      setFormOpen(false);
      const loginPassword = values.password || result.temporaryPassword;
      const roleLabel = values.role ? values.role.charAt(0).toUpperCase() + values.role.slice(1) : 'Member';
      if (loginPassword) {
        toast.success(
          `${roleLabel} member registered! Login ID: ${result.member.rollNumber} / password: ${loginPassword}`,
          { duration: 12000 },
        );
      } else {
        toast.success(`${roleLabel} member registered.`);
      }
    } else {
      toast.error(result.error);
    }
  }

  const can = useCan();
  const canCreate = can('members', 'create');
  const canEdit = can('members', 'edit');
  const canDelete = can('members', 'delete');

  async function handleDeleteMember(member: MemberRow) {
    const activeLoans = loans.filter((l) => l.memberId === member.memberId && l.status === 'Active');
    if (activeLoans.length > 0) {
      toast.error(
        `Cannot delete member while they have ${activeLoans.length} active borrowed book(s). Return or resolve the books first.`,
      );
      return;
    }

    const ok = await confirm({
      title: `Delete Member: ${member.name}?`,
      description: `Are you sure you want to delete ${member.name} (${member.rollNumber})? This will permanently remove their library membership and user account.`,
      confirmLabel: 'Delete Member',
      tone: 'danger',
    });
    if (!ok) return;

    const result = await deleteMember(member.id);
    if (result.ok) {
      toast.success(`Member ${member.name} was removed.`);
    } else {
      toast.error(result.error);
    }
  }

  function handleDownloadNoc(memberRow: MemberRow) {
    if (memberRow.totalBooksIssued > 0 || memberRow.outstandingFine > 0) {
      const reasons: string[] = [];
      if (memberRow.totalBooksIssued > 0) {
        reasons.push(`${memberRow.totalBooksIssued} book(s) currently issued`);
      }
      if (memberRow.outstandingFine > 0) {
        reasons.push(`₹${memberRow.outstandingFine} pending fine`);
      }
      toast.error(`Cannot generate NOC for ${memberRow.name}: ${reasons.join(', ')}.`);
      return;
    }
    const allMemberLoans = loans.filter((l) => l.memberId === memberRow.memberId);
    try {
      downloadNocPdf({
        member: memberRow,
        totalLoansAllTime: allMemberLoans.length,
        activeLoansCount: memberRow.totalBooksIssued,
        outstandingFine: memberRow.outstandingFine,
      });
      toast.success(`Library NOC downloaded for ${memberRow.name}`);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to download NOC.');
    }
  }

  const columns = useMemo(
    () =>
      createMemberColumns({
        onView: (member) => navigate(ROUTES.memberDetails(member.id)),
        onEdit: canEdit ? openEditForm : undefined,
        onDelete: canDelete ? handleDeleteMember : undefined,
        onDownloadNoc: handleDownloadNoc,
      }),
    [navigate, canEdit, canDelete, loans],
  );

  return (
    <div>
      <PageHeader
        title="Members"
        description={`${members.length} registered members (Students, Staff, Principal, Librarian, Admin).`}
        actions={
          canCreate && (
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setBulkImportOpen(true)}>
                <FileSpreadsheet className="size-4" /> Upload Excel
              </Button>
              <Button onClick={openAddForm}>
                <Plus className="size-4" /> Add Member
              </Button>
            </div>
          )
        }
      />

      <DataTable
        data={rows}
        columns={columns}
        searchPlaceholder="Search by name, roll/employee ID, role, department..."
        onRowClick={(member) => navigate(ROUTES.memberDetails(member.id))}
        toolbarActions={
          <div className="flex items-center gap-3">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'All' | Role)}
              className="rounded-lg border border-secondary-200 bg-white px-3 py-1.5 text-xs text-ink focus:border-primary-500 focus:outline-none"
            >
              <option value="All">All Roles</option>
              <option value="student">Students</option>
              <option value="staff">Staff</option>
              <option value="principal">Principal</option>
              <option value="librarian">Librarian</option>
              <option value="admin">Admin</option>
            </select>
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="rounded-lg border border-secondary-200 bg-white px-3 py-1.5 text-xs text-ink focus:border-primary-500 focus:outline-none"
            >
              <option value="All">All Departments</option>
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | MemberStatus)}
              className="rounded-lg border border-secondary-200 bg-white px-3 py-1.5 text-xs text-ink focus:border-primary-500 focus:outline-none"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Suspended">Suspended</option>
            </select>
          </div>
        }
        emptyState={{
          title: 'No members found',
          description: 'Try adjusting your search or filters.',
          action: canCreate ? { label: 'Add Member', onClick: openAddForm } : undefined,
        }}
      />

      <MemberFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleFormSubmit}
        existingMember={editingMember}
      />

      <MemberBulkImportModal
        isOpen={bulkImportOpen}
        onClose={() => {
          setBulkImportOpen(false);
          void fetchMembers();
        }}
      />
    </div>
  );
}

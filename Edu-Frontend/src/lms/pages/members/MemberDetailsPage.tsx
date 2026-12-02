import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Mail, Phone, UserX, ShieldAlert, ShieldCheck, Trash2, FileCheck, CheckCircle2, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHeader } from '@/components/common/PageHeader';
import { Avatar } from '@/components/common/Avatar';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { BlockOverrideModal } from '@/components/modals/BlockOverrideModal';
import { useConfirm } from '@/components/common/ConfirmDialogProvider';
import { ROLE_META } from '@/access/permissions';
import { getRoleBadgeTone } from '@/components/forms/MemberForm';
import { useMembersStore } from '@/store/membersStore';
import { useLoansStore } from '@/store/loansStore';
import { useFinesStore } from '@/store/finesStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useCan } from '@/access/useCan';
import { getBlockStatus, type BlockStatus } from '@/api/endpoints/members';
import { formatDate } from '@/utils/date';
import { formatCurrency } from '@/utils/currency';
import { ROUTES } from '@/routes/routePaths';
import { checkNocEligibility, downloadNocPdf } from '@/utils/nocPdf';

export function MemberDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [blockStatus, setBlockStatus] = useState<BlockStatus | null>(null);

  const member = useMembersStore((s) => s.getById(id ?? ''));
  const fetchMembers = useMembersStore((s) => s.fetchMembers);
  const clearBlockOverride = useMembersStore((s) => s.clearBlockOverride);
  const deleteMember = useMembersStore((s) => s.deleteMember);
  const loans = useLoansStore((s) => s.loans);
  const fines = useFinesStore((s) => s.fines);
  const settings = useSettingsStore((s) => s.settings);
  const confirm = useConfirm();
  const can = useCan();
  const canOverride = can('circulation', 'edit');
  const canDelete = can('members', 'delete');

  useEffect(() => {
    if (!member) void fetchMembers();
  }, [member, fetchMembers]);

  const refreshBlockStatus = useCallback(() => {
    if (!member) return;
    getBlockStatus(member.id)
      .then(setBlockStatus)
      .catch(() => setBlockStatus(null));
  }, [member]);

  useEffect(() => {
    refreshBlockStatus();
  }, [refreshBlockStatus]);

  const memberLoans = useMemo(
    () => (member ? loans.filter((l) => l.memberId === member.memberId) : []),
    [loans, member],
  );
  const activeLoans = useMemo(() => memberLoans.filter((l) => l.status === 'Active'), [memberLoans]);
  const history = useMemo(
    () => [...memberLoans].sort((a, b) => (a.issueDate < b.issueDate ? 1 : -1)),
    [memberLoans],
  );
  const memberFines = useMemo(() => (member ? fines.filter((f) => f.memberId === member.memberId) : []), [fines, member]);
  const outstandingFine = useMemo(
    () =>
      memberFines
        .filter((f) => f.status === 'Pending' || f.status === 'accruing' || f.status === 'Accruing' || f.isAccruing)
        .reduce((sum, f) => sum + Number(f.amount), 0),
    [memberFines],
  );

  const nocEligibility = useMemo(
    () => checkNocEligibility(activeLoans.length, outstandingFine),
    [activeLoans.length, outstandingFine],
  );

  function handleDownloadNOC() {
    if (!member) return;
    if (!nocEligibility.isEligible) {
      toast.error(`Cannot generate NOC: ${nocEligibility.reasons.join(' ')}`);
      return;
    }
    try {
      downloadNocPdf({
        member,
        totalLoansAllTime: memberLoans.length,
        activeLoansCount: activeLoans.length,
        outstandingFine,
      });
      toast.success(`Library NOC downloaded for ${member.name}`);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to generate NOC.');
    }
  }

  async function handleRevokeOverride() {
    if (!member) return;
    const result = await clearBlockOverride(member.id);
    if (result.ok) {
      toast.success('Block override revoked.');
      refreshBlockStatus();
    } else {
      toast.error(result.error);
    }
  }

  async function handleDeleteMember() {
    if (!member) return;
    const ok = await confirm({
      title: `Delete member ${member.name}?`,
      description: `Are you sure you want to permanently delete ${member.name} (${member.rollNumber})? This will also remove their login account. This action cannot be undone.`,
      confirmLabel: 'Delete Member',
      tone: 'danger',
    });

    if (ok) {
      const res = await deleteMember(member.id);
      if (res.ok) {
        toast.success(`Member ${member.name} deleted.`);
        navigate(ROUTES.members);
      } else {
        toast.error(res.error);
      }
    }
  }

  if (!member) {
    return (
      <div>
        <PageHeader title="Member Not Found" breadcrumbs={[{ label: 'Members', href: ROUTES.members }, { label: 'Not Found' }]} />
        <EmptyState
          icon={UserX}
          title="This member could not be found"
          action={{ label: 'Back to Members', onClick: () => navigate(ROUTES.members) }}
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={member.name}
        breadcrumbs={[{ label: 'Members', href: ROUTES.members }, { label: member.memberId }]}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant={nocEligibility.isEligible ? 'primary' : 'outline'}
              onClick={handleDownloadNOC}
              disabled={!nocEligibility.isEligible}
              title={
                nocEligibility.isEligible
                  ? 'Download Library No Objection Certificate (PDF)'
                  : nocEligibility.reasons.join(' ')
              }
            >
              <FileCheck className="size-4" /> Download NOC
            </Button>
            {canDelete && (
              <Button variant="danger" onClick={handleDeleteMember}>
                <Trash2 className="size-4" /> Delete Member
              </Button>
            )}
            <Button variant="outline" onClick={() => navigate(ROUTES.members)}>
              <ArrowLeft className="size-4" /> Back
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-secondary-100 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-3">
            <Avatar name={member.name} size="lg" />
            <div>
              <p className="font-semibold text-ink">{member.name}</p>
              <p className="text-sm text-secondary-500">{member.memberId}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={getRoleBadgeTone(member.role)}>
              {ROLE_META[member.role || 'student']?.label ??
                (member.role ? member.role.charAt(0).toUpperCase() + member.role.slice(1) : 'Student')}
            </Badge>
            <Badge tone={member.status === 'Active' ? 'success' : member.status === 'Suspended' ? 'danger' : 'neutral'}>
              {member.status}
            </Badge>
          </div>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-secondary-500">
                {member.role && member.role !== 'student' ? 'Employee / Staff ID' : 'Roll Number'}
              </dt>
              <dd className="font-medium text-ink">{member.rollNumber}</dd>
            </div>
            <div>
              <dt className="text-secondary-500">Department</dt>
              <dd className="font-medium text-ink">{member.department}</dd>
            </div>
            {member.academicYear && (
              <div>
                <dt className="text-secondary-500">Academic Year</dt>
                <dd className="font-medium text-ink">{member.academicYear}</dd>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Mail className="size-4 text-secondary-500" />
              <dd className="text-secondary-600">{member.email}</dd>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="size-4 text-secondary-500" />
              <dd className="text-secondary-600">{member.phone}</dd>
            </div>
          </dl>

          {/* Library Clearance & NOC Section */}
          <div className="mt-5 border-t border-secondary-100 pt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-secondary-500">
                Library Clearance (NOC)
              </span>
              {nocEligibility.isEligible ? (
                <Badge tone="success">Eligible for NOC</Badge>
              ) : (
                <Badge tone="warning">Clearance Pending</Badge>
              )}
            </div>

            {nocEligibility.isEligible ? (
              <div className="rounded-lg border border-success-200 bg-success-50/70 p-3 text-xs text-success-800 space-y-2">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-600" />
                  <div>
                    <p className="font-semibold">All Dues Cleared & Books Returned</p>
                    <p className="mt-0.5 text-[11px] text-success-700">
                      This student has 0 active loans and ₹0 unpaid fines. Official No Objection Certificate (NOC) is ready to issue.
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  className="w-full text-xs"
                  onClick={handleDownloadNOC}
                >
                  <FileCheck className="mr-1.5 size-3.5" /> Download NOC (PDF)
                </Button>
              </div>
            ) : (
              <div className="rounded-lg border border-warning-200 bg-warning-50/70 p-3 text-xs text-warning-800 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning-600" />
                  <div>
                    <p className="font-semibold">NOC Not Available Yet</p>
                    <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] text-warning-700">
                      {nocEligibility.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Circulation Block Status (FR-BLOCK-01 / 02) */}
          <div className="mt-5 border-t border-secondary-100 pt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-secondary-500">Circulation Status</span>
              {blockStatus?.isBlocked ? (
                blockStatus.isOverridden ? (
                  <Badge tone="warning">Overridden</Badge>
                ) : (
                  <Badge tone="danger">Blocked</Badge>
                )
              ) : (
                <Badge tone="success">Good Standing</Badge>
              )}
            </div>

            {blockStatus?.isBlocked ? (
              <div className="rounded-lg border border-danger-200 bg-danger-50 p-3 text-xs">
                <div className="flex items-start gap-2 text-danger-800">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <p className="font-semibold">Borrowing Privileges Blocked</p>
                    <ul className="mt-1 list-inside list-disc space-y-0.5">
                      {blockStatus.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {blockStatus.isOverridden && blockStatus.override && (
                  <div className="mt-2 rounded border border-warning-300 bg-warning-50 p-2 text-warning-800">
                    <p className="font-semibold">Active Override:</p>
                    <p className="italic">&quot;{blockStatus.override.reason}&quot;</p>
                    <p className="mt-1 text-[11px] text-warning-700">
                      By {blockStatus.override.overriddenByName} on {formatDate(blockStatus.override.overriddenAt)}
                    </p>
                  </div>
                )}

                {canOverride && (
                  <div className="mt-3 flex gap-2">
                    {blockStatus.isOverridden ? (
                      <Button size="sm" variant="outline" className="w-full text-xs" onClick={handleRevokeOverride}>
                        Revoke Override
                      </Button>
                    ) : (
                      <Button size="sm" variant="danger" className="w-full text-xs" onClick={() => setOverrideModalOpen(true)}>
                        <ShieldCheck className="mr-1 size-3.5" /> Authorize Override
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-success-200 bg-success-50 p-3 text-xs text-success-800">
                <ShieldCheck className="size-4 shrink-0 text-success-600" />
                <span>Eligible to borrow up to {settings.maxConcurrentLoans} books simultaneously.</span>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-secondary-100 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs text-secondary-500">Books Issued</p>
              <p className="text-xl font-semibold text-ink">{activeLoans.length}</p>
            </div>
            <div>
              <p className="text-xs text-secondary-500">Total Loans (all time)</p>
              <p className="text-xl font-semibold text-ink">{memberLoans.length}</p>
            </div>
            <div>
              <p className="text-xs text-secondary-500">Outstanding Fine</p>
              <p className={`text-xl font-semibold ${outstandingFine > 0 ? 'text-danger-600' : 'text-ink'}`}>
                {formatCurrency(outstandingFine)}
              </p>
            </div>
          </div>

          <h3 className="mb-2 text-sm font-semibold text-ink">Currently Borrowed Books</h3>
          {activeLoans.length === 0 ? (
            <p className="mb-4 text-sm text-secondary-500">No books currently borrowed.</p>
          ) : (
            <ul className="mb-4 space-y-2">
              {activeLoans.map((loan) => (
                <li key={loan.id} className="flex items-center justify-between rounded-lg border border-secondary-100 p-2.5 text-sm">
                  <span className="font-medium text-ink">{loan.bookTitle}</span>
                  <span className="text-xs text-secondary-500">Due {formatDate(loan.dueDate)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-secondary-100 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold text-ink">Borrowing History</h3>
          {history.length === 0 ? (
            <p className="text-sm text-secondary-500">No borrowing history yet.</p>
          ) : (
            <ul className="max-h-80 space-y-2 overflow-y-auto">
              {history.map((loan) => (
                <li key={loan.id} className="rounded-lg border border-secondary-100 p-2.5 text-sm">
                  <p className="font-medium text-ink">{loan.bookTitle}</p>
                  <p className="text-xs text-secondary-500">
                    {formatDate(loan.issueDate)} → {loan.returnDate ? formatDate(loan.returnDate) : 'Active'}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-secondary-100 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold text-ink">Fines</h3>
          {memberFines.length === 0 ? (
            <p className="text-sm text-secondary-500">No fines on record.</p>
          ) : (
            <ul className="max-h-80 space-y-2 overflow-y-auto">
              {memberFines.map((fine) => (
                <li key={fine.id} className="flex items-center justify-between rounded-lg border border-secondary-100 p-2.5 text-sm">
                  <div>
                    <p className="font-medium text-ink">{fine.bookTitle}</p>
                    <p className="text-xs text-secondary-500">{formatDate(fine.createdDate)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium text-ink">{formatCurrency(fine.amount)}</p>
                    {(() => {
                      const isLive = Boolean(fine.isAccruing || fine.status === 'accruing' || fine.status === 'Accruing');
                      const tone = isLive ? 'danger' : fine.status === 'Pending' ? 'warning' : fine.status === 'Collected' ? 'success' : 'neutral';
                      return <Badge tone={tone}>{isLive ? 'accruing' : fine.status}</Badge>;
                    })()}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <BlockOverrideModal
        member={member}
        isOpen={overrideModalOpen}
        onClose={() => setOverrideModalOpen(false)}
        onOverridden={refreshBlockStatus}
      />
    </div>
  );
}

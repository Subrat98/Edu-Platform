import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Shield,
  RotateCcw,
  Save,
  Users,
  BookOpen,
  ArrowLeftRight,
  BookmarkCheck,
  Receipt,
  BarChart3,
  Megaphone,
  Settings,
  ShieldCheck,
  CheckSquare,
  Square,
  Lock,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/common/Button';
import { useConfirm } from '@/components/common/ConfirmDialogProvider';
import { useAccessStore } from '@/access/accessStore';
import {
  MODULES,
  MODULE_META,
  ROLE_META,
  ACTIONS,
  type Role,
  type Module,
  type Action,
  type PermissionMatrix,
} from '@/access/permissions';
import { ROUTES } from '@/routes/routePaths';

const MODULE_ICONS: Record<Module, LucideIcon> = {
  members: Users,
  users: ShieldCheck,
  books: BookOpen,
  circulation: ArrowLeftRight,
  reservations: BookmarkCheck,
  fines: Receipt,
  reports: BarChart3,
  notices: Megaphone,
  librarySettings: Settings,
};

const CONFIGURABLE_ROLES: Role[] = ['librarian', 'staff', 'principal', 'admin'];

export function AccessControlPage() {
  const navigate = useNavigate();
  const confirm = useConfirm();

  const storedMatrix = useAccessStore((s) => s.matrix);
  const fetchMatrix = useAccessStore((s) => s.fetchMatrix);
  const saveMatrix = useAccessStore((s) => s.saveMatrix);
  const resetMatrix = useAccessStore((s) => s.resetMatrix);

  // Active role selected for editing
  const [selectedRole, setSelectedRole] = useState<Role>('librarian');

  // Local draft of permission matrix to support dirty state & cancel/save
  const [draftMatrix, setDraftMatrix] = useState<PermissionMatrix>(() => storedMatrix);
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Synchronize draft when stored matrix changes from outside (e.g. initial fetch)
  useEffect(() => {
    void fetchMatrix();
  }, [fetchMatrix]);

  useEffect(() => {
    setDraftMatrix(storedMatrix);
  }, [storedMatrix]);

  // Deep comparison to determine if changes exist
  const isDirty = useMemo(() => {
    return JSON.stringify(draftMatrix) !== JSON.stringify(storedMatrix);
  }, [draftMatrix, storedMatrix]);

  const roleIsAdmin = selectedRole === 'admin';

  // Toggle single action for role & module
  const handleToggleAction = (role: Role, module: Module, action: Action) => {
    if (role === 'admin') {
      toast.error('Administrator accounts always retain full access across all modules.');
      return;
    }

    setDraftMatrix((prev) => {
      const nextRolePermissions = { ...(prev[role] ?? {}) };
      const currentActions = nextRolePermissions[module] ?? [];
      const hasAction = currentActions.includes(action);

      let nextActions: Action[];
      if (hasAction) {
        nextActions = currentActions.filter((a) => a !== action);
      } else {
        nextActions = [...currentActions, action];
      }

      nextRolePermissions[module] = nextActions;
      return {
        ...prev,
        [role]: nextRolePermissions,
      };
    });
  };

  // Toggle all actions in a module
  const handleToggleModuleAll = (role: Role, module: Module) => {
    if (role === 'admin') return;

    setDraftMatrix((prev) => {
      const nextRolePermissions = { ...(prev[role] ?? {}) };
      const currentActions = nextRolePermissions[module] ?? [];
      const hasAll = ACTIONS.every((a) => currentActions.includes(a));

      nextRolePermissions[module] = hasAll ? [] : [...ACTIONS];
      return {
        ...prev,
        [role]: nextRolePermissions,
      };
    });
  };

  // Grant or revoke all modules for current role
  const handleToggleRoleAll = (grantAll: boolean) => {
    if (selectedRole === 'admin') return;

    setDraftMatrix((prev) => {
      const nextRolePermissions = { ...(prev[selectedRole] ?? {}) };
      for (const mod of MODULES) {
        nextRolePermissions[mod] = grantAll ? [...ACTIONS] : [];
      }
      return {
        ...prev,
        [selectedRole]: nextRolePermissions,
      };
    });
  };

  // Save changes to backend
  const handleSave = async () => {
    setIsSaving(true);
    const result = await saveMatrix(draftMatrix);
    setIsSaving(false);

    if (result.ok) {
      toast.success('Permission matrix updated! Real-time access policy saved.');
    } else {
      toast.error(result.error);
    }
  };

  // Discard local changes
  const handleDiscard = () => {
    setDraftMatrix(storedMatrix);
    toast('Unsaved changes discarded.', { icon: '↩️' });
  };

  // Reset to institutional defaults
  const handleResetDefaults = async () => {
    const ok = await confirm({
      title: 'Reset Permission Matrix to Defaults?',
      description:
        'This will reset all role-based permissions (Librarian, Staff, Principal) back to institutional default settings. This action cannot be undone.',
      confirmLabel: 'Reset to Defaults',
      tone: 'danger',
    });

    if (!ok) return;

    setIsSaving(true);
    const result = await resetMatrix();
    setIsSaving(false);

    if (result.ok) {
      toast.success('Permission matrix reset to system defaults.');
    } else {
      toast.error(result.error);
    }
  };

  // Filter modules based on search
  const filteredModules = useMemo(() => {
    if (!searchQuery.trim()) return MODULES;
    const query = searchQuery.toLowerCase();
    return MODULES.filter((m) => {
      const meta = MODULE_META[m];
      return (
        meta.label.toLowerCase().includes(query) ||
        meta.description.toLowerCase().includes(query) ||
        m.toLowerCase().includes(query)
      );
    });
  }, [searchQuery]);

  return (
    <div className="space-y-6 pb-20">
      <PageHeader
        title="Access Control & Role Permissions"
        description="Configure module-wise granular access (View, Addition, Editing, Deletion) for Staff, Librarian, and Principal roles. Changes are stored in the database and enforced dynamically."
        breadcrumbs={[
          { label: 'Admin', href: ROUTES.adminUsers },
          { label: 'Access Control' },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(ROUTES.adminUsers)}
              className="gap-1.5"
            >
              <Users className="size-4" />
              Staff & User Accounts
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleResetDefaults}
              disabled={isSaving}
              className="gap-1.5 text-danger hover:bg-danger-50"
            >
              <RotateCcw className="size-4" />
              Reset to Defaults
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSave}
              disabled={!isDirty || isSaving}
              className="gap-1.5 shadow-sm"
            >
              <Save className="size-4" />
              {isSaving ? 'Saving...' : isDirty ? 'Save Permissions *' : 'Saved'}
            </Button>
          </div>
        }
      />

      {/* Role Selection Tabs */}
      <div className="rounded-xl border border-secondary-200 bg-white p-2 shadow-sm">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CONFIGURABLE_ROLES.map((role) => {
            const isSelected = selectedRole === role;
            const meta = ROLE_META[role];
            const isAdmin = role === 'admin';

            return (
              <button
                key={role}
                type="button"
                onClick={() => setSelectedRole(role)}
                className={`relative flex flex-col items-start rounded-lg p-3 text-left transition-all ${
                  isSelected
                    ? 'border-2 border-primary-600 bg-primary-50/60 text-primary-950 shadow-sm'
                    : 'border border-transparent bg-secondary-50/50 hover:bg-secondary-100/70 text-ink'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="font-semibold text-sm">{meta.label}</span>
                  {isAdmin ? (
                    <span className="inline-flex items-center gap-1 rounded bg-secondary-200 px-1.5 py-0.5 text-[10px] font-bold text-secondary-800">
                      <Lock className="size-2.5" />
                      Locked
                    </span>
                  ) : isSelected ? (
                    <span className="size-2 rounded-full bg-primary-600" />
                  ) : null}
                </div>
                <span className="mt-1 line-clamp-1 text-xs text-secondary-500">
                  {meta.description}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Role Context & Quick Controls */}
      <div className="flex flex-col gap-4 rounded-xl border border-secondary-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-ink">
              Permissions for {ROLE_META[selectedRole].label}
            </h2>
            {roleIsAdmin ? (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                Full System Control
              </span>
            ) : (
              <span className="rounded-full bg-primary-100 px-2.5 py-0.5 text-xs font-semibold text-primary-800">
                Customizable RBAC
              </span>
            )}
          </div>
          <p className="text-xs text-secondary-600">
            {roleIsAdmin
              ? 'Administrator accounts have non-revocable permissions to maintain system integrity.'
              : `Check or uncheck specific modules and actions. Users logged in as ${ROLE_META[selectedRole].label} will immediately reflect these capabilities.`}
          </p>
        </div>

        {!roleIsAdmin && (
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleToggleRoleAll(true)}
              className="text-xs"
            >
              <CheckSquare className="size-3.5 mr-1 text-primary-600" />
              Grant All Modules
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleToggleRoleAll(false)}
              className="text-xs text-secondary-700"
            >
              <Square className="size-3.5 mr-1 text-secondary-400" />
              Revoke All
            </Button>
          </div>
        )}
      </div>

      {/* Special Guidance Callout for Requested Features */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex items-start gap-3 rounded-xl border border-primary-200 bg-primary-50/50 p-4">
          <div className="rounded-lg bg-primary-100 p-2 text-primary-700">
            <Users className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-primary-950">Member Addition Control</h3>
              <span className="rounded bg-primary-200/80 px-1.5 py-0.5 text-[10px] font-bold text-primary-900">
                members:create
              </span>
            </div>
            <p className="mt-1 text-xs text-primary-800 leading-relaxed">
              To allow {ROLE_META[selectedRole].label} to register new members, students, and library patrons, ensure the{' '}
              <strong className="underline">Member Addition (Create)</strong> checkbox is enabled under the Members module below.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-xl border border-secondary-300 bg-secondary-50/70 p-4">
          <div className="rounded-lg bg-secondary-200 p-2 text-secondary-800">
            <ShieldCheck className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-ink">Staff Addition Control</h3>
              <span className="rounded bg-secondary-200 px-1.5 py-0.5 text-[10px] font-bold text-secondary-900">
                users:create
              </span>
            </div>
            <p className="mt-1 text-xs text-secondary-700 leading-relaxed">
              To allow {ROLE_META[selectedRole].label} to add staff accounts (Librarian, Staff, Principal), ensure the{' '}
              <strong className="underline">Staff Addition (Create)</strong> checkbox is enabled under Staff & User Management.
            </p>
          </div>
        </div>
      </div>

      {/* Search Filter */}
      <div className="flex items-center justify-between gap-4">
        <input
          type="text"
          placeholder="Filter modules by name or description..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="max-w-md w-full rounded-lg border border-secondary-200 bg-white px-3.5 py-2 text-xs text-ink placeholder:text-secondary-400 focus:border-primary-500 focus:outline-none"
        />
        <div className="text-xs text-secondary-500">
          Showing {filteredModules.length} of {MODULES.length} modules
        </div>
      </div>

      {/* Modules Permission Cards */}
      <div className="space-y-4">
        {filteredModules.map((moduleKey) => {
          const meta = MODULE_META[moduleKey];
          const Icon = MODULE_ICONS[moduleKey] ?? Shield;
          const currentRoleActions = draftMatrix[selectedRole]?.[moduleKey] ?? [];
          const allActionsActive = ACTIONS.every((a) => currentRoleActions.includes(a));

          // Highlight special modules
          const isMemberModule = moduleKey === 'members';
          const isUserModule = moduleKey === 'users';

          return (
            <div
              key={moduleKey}
              className={`rounded-xl border transition-all ${
                isMemberModule || isUserModule
                  ? 'border-primary-200 bg-white shadow-sm'
                  : 'border-secondary-200 bg-white'
              }`}
            >
              {/* Module Header */}
              <div className="flex flex-col gap-3 border-b border-secondary-100 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div
                    className={`rounded-lg p-2 ${
                      isMemberModule || isUserModule
                        ? 'bg-primary-50 text-primary-600'
                        : 'bg-secondary-100 text-secondary-700'
                    }`}
                  >
                    <Icon className="size-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-sm text-ink">{meta.label}</h3>
                      {isMemberModule && (
                        <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 border border-blue-200">
                          <Sparkles className="size-3" />
                          Member Addition Module
                        </span>
                      )}
                      {isUserModule && (
                        <span className="inline-flex items-center gap-1 rounded bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-700 border border-purple-200">
                          <Sparkles className="size-3" />
                          Staff Addition Module
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-secondary-500">{meta.description}</p>
                  </div>
                </div>

                {!roleIsAdmin && (
                  <button
                    type="button"
                    onClick={() => handleToggleModuleAll(selectedRole, moduleKey)}
                    className="self-start text-xs font-medium text-primary-600 hover:text-primary-700 sm:self-auto"
                  >
                    {allActionsActive ? 'Deselect all' : 'Select all 4 actions'}
                  </button>
                )}
              </div>

              {/* Action Checkboxes */}
              <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
                {ACTIONS.map((actionKey) => {
                  const isChecked = currentRoleActions.includes(actionKey);
                  const isCreate = actionKey === 'create';
                  const actionLabel =
                    meta.actionLabels?.[actionKey] ?? `${actionKey.toUpperCase()} ${meta.label}`;

                  // Special emphasize for create action on members and users
                  const isHighlightedAddition =
                    isCreate && (isMemberModule || isUserModule);

                  return (
                    <label
                      key={actionKey}
                      className={`relative flex cursor-pointer select-none items-start gap-3 rounded-lg border p-3 transition-all ${
                        roleIsAdmin
                          ? 'border-secondary-100 bg-secondary-50/60 opacity-80 cursor-not-allowed'
                          : isChecked
                          ? isHighlightedAddition
                            ? 'border-primary-500 bg-primary-50/70 text-primary-950 shadow-xs'
                            : 'border-secondary-300 bg-secondary-50/80 text-ink'
                          : 'border-secondary-200 bg-white text-secondary-600 hover:bg-secondary-50/40'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={roleIsAdmin || isChecked}
                        disabled={roleIsAdmin}
                        onChange={() => handleToggleAction(selectedRole, moduleKey, actionKey)}
                        className="mt-0.5 size-4 rounded border-secondary-300 text-primary-600 focus:ring-primary-500"
                      />
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold capitalize text-ink">
                            {actionKey}
                          </span>
                          {isHighlightedAddition && (
                            <span className="rounded bg-primary-200 px-1 py-0.2 text-[9px] font-bold text-primary-900 uppercase">
                              Key Access
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] leading-tight text-secondary-600">
                          {actionLabel}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Sticky Bottom Bar when changes exist */}
      {isDirty && (
        <div className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-5xl rounded-xl border border-primary-300 bg-white p-4 shadow-xl sm:bottom-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="size-2.5 animate-pulse rounded-full bg-primary-600" />
              <div>
                <p className="text-xs font-bold text-ink">
                  You have unsaved permission changes for{' '}
                  <span className="text-primary-700">{ROLE_META[selectedRole].label}</span>.
                </p>
                <p className="text-[11px] text-secondary-500">
                  Click 'Save Permissions' to write them to the server and update live sessions.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleDiscard}
                disabled={isSaving}
              >
                Discard
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleSave}
                disabled={isSaving}
                className="gap-1.5"
              >
                <Save className="size-3.5" />
                {isSaving ? 'Saving...' : 'Save Permissions'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

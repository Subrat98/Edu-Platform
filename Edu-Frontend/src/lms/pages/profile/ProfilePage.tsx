import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { PageHeader } from '@/components/common/PageHeader';
import { Avatar } from '@/components/common/Avatar';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { useAuthStore } from '@/store/authStore';
import { useMembersStore } from '@/store/membersStore';
import { useAccessStore } from '@/access/accessStore';
import { ROLE_META } from '@/access/permissions';

export function ProfilePage() {
  const currentUser = useAuthStore((s) => s.currentUser);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const getByMemberId = useMembersStore((s) => s.getByMemberId);

  const [name, setName] = useState(currentUser?.name ?? '');
  const [email, setEmail] = useState(currentUser?.email ?? '');
  const [phone, setPhone] = useState(currentUser?.phone ?? '');
  const [address, setAddress] = useState(currentUser?.address ?? '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const changeOwnPassword = useAccessStore((s) => s.changeOwnPassword);

  useEffect(() => {
    if (currentUser) {
      setName(currentUser.name ?? '');
      setEmail(currentUser.email ?? '');
      setPhone(currentUser.phone ?? '');
      setAddress(currentUser.address ?? '');
    }
  }, [currentUser]);

  const member = currentUser?.memberId ? getByMemberId(currentUser.memberId) : undefined;

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) return;
    setIsSavingProfile(true);
    try {
      const result = await updateProfile({
        name,
        email: email || undefined,
        phone: phone || undefined,
        address: address || undefined,
      });
      if (result.ok) {
        toast.success('Profile details updated successfully.');
      } else {
        toast.error(result.error);
      }
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) return;
    const result = await changeOwnPassword(currentPassword, newPassword);
    if (result.ok) {
      toast.success('Password updated. Use the new password next time you sign in.');
      setCurrentPassword('');
      setNewPassword('');
    } else {
      toast.error(result.error);
    }
  }

  if (!currentUser) return null;

  return (
    <div>
      <PageHeader title="My Profile" description="View and update your personal and contact details." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* User Card */}
        <div className="rounded-xl border border-secondary-100 bg-white p-6 shadow-sm h-fit">
          <div className="flex flex-col items-center text-center">
            <Avatar name={currentUser.name} size="lg" />
            <p className="mt-3 font-semibold text-ink">{currentUser.name}</p>
            <Badge tone="primary" className="mt-2">
              {ROLE_META[currentUser.role].label}
            </Badge>
          </div>
          <dl className="mt-6 space-y-3.5 text-sm divide-y divide-secondary-100">
            <div className="pt-2">
              <dt className="text-xs font-medium text-secondary-500 uppercase tracking-wider">Username</dt>
              <dd className="font-semibold text-ink mt-0.5">{currentUser.username}</dd>
            </div>
            {currentUser.phone && (
              <div className="pt-2">
                <dt className="text-xs font-medium text-secondary-500 uppercase tracking-wider">Mobile Number</dt>
                <dd className="font-semibold text-ink mt-0.5">{currentUser.phone}</dd>
              </div>
            )}
            {currentUser.email && (
              <div className="pt-2">
                <dt className="text-xs font-medium text-secondary-500 uppercase tracking-wider">Email</dt>
                <dd className="font-semibold text-ink mt-0.5">{currentUser.email}</dd>
              </div>
            )}
            {currentUser.address && (
              <div className="pt-2">
                <dt className="text-xs font-medium text-secondary-500 uppercase tracking-wider">Address</dt>
                <dd className="text-ink mt-0.5">{currentUser.address}</dd>
              </div>
            )}
            {member && (
              <>
                <div className="pt-2">
                  <dt className="text-xs font-medium text-secondary-500 uppercase tracking-wider">Member ID</dt>
                  <dd className="font-semibold text-ink mt-0.5">{member.memberId}</dd>
                </div>
                <div className="pt-2">
                  <dt className="text-xs font-medium text-secondary-500 uppercase tracking-wider">Department</dt>
                  <dd className="font-semibold text-ink mt-0.5">{member.department}</dd>
                </div>
              </>
            )}
          </dl>
        </div>

        {/* Edit Details & Password */}
        <div className="rounded-xl border border-secondary-100 bg-white p-6 sm:p-8 shadow-sm lg:col-span-2 space-y-8">
          {/* Edit Profile Section */}
          <div>
            <h3 className="text-base font-semibold text-ink">Personal & Contact Details</h3>
            <p className="mt-1 text-xs text-secondary-500">
              Update your mobile number, email, address, and name.
            </p>
            <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-name" className="mb-1 block text-sm font-medium text-secondary-700">
                    Full Name
                  </label>
                  <input
                    id="profile-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                </div>
                <div>
                  <label htmlFor="profile-phone" className="mb-1 block text-sm font-medium text-secondary-700">
                    Mobile Number
                  </label>
                  <input
                    id="profile-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="profile-email" className="mb-1 block text-sm font-medium text-secondary-700">
                  Email Address
                </label>
                <input
                  id="profile-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@college.ac.in"
                  className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
                />
              </div>

              <div>
                <label htmlFor="profile-address" className="mb-1 block text-sm font-medium text-secondary-700">
                  Address
                </label>
                <textarea
                  id="profile-address"
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Enter postal / residential address"
                  className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
                />
              </div>

              <div>
                <Button type="submit" isLoading={isSavingProfile}>
                  Save Profile Details
                </Button>
              </div>
            </form>
          </div>

          {/* Change Password Section */}
          <div className="border-t border-secondary-100 pt-6">
            <h3 className="text-base font-semibold text-ink">Change Password</h3>
            <p className="mt-1 text-xs text-secondary-500">
              Update your account sign-in password (minimum 6 characters).
            </p>
            <form onSubmit={handleChangePassword} className="mt-5 max-w-sm space-y-4">
              <div>
                <label htmlFor="current-password" className="mb-1 block text-sm font-medium text-secondary-700">
                  Current Password
                </label>
                <input
                  id="current-password"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
                />
              </div>
              <div>
                <label htmlFor="new-password" className="mb-1 block text-sm font-medium text-secondary-700">
                  New Password
                </label>
                <input
                  id="new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
                />
              </div>
              <Button type="submit">Update Password</Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

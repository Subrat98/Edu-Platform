import { useEffect } from 'react';
import toast from 'react-hot-toast';
import { PageHeader } from '@/components/common/PageHeader';
import { SettingsForm } from '@/components/forms/SettingsForm';
import { useSettingsStore } from '@/store/settingsStore';
import { useAuthStore } from '@/store/authStore';
import type { SettingsFormValues } from '@/utils/validators/settingsSchema';

export function SettingsPage() {
  const settings = useSettingsStore((s) => s.settings);
  const fetchSettings = useSettingsStore((s) => s.fetchSettings);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const currentUser = useAuthStore((s) => s.currentUser);
  const isAdmin = currentUser?.role === 'admin';

  useEffect(() => {
    void fetchSettings();
  }, [fetchSettings]);

  async function handleSave(values: SettingsFormValues) {
    const result = await updateSettings(values);
    if (result.ok) {
      toast.success('Settings saved. New rules apply immediately to future transactions.');
    } else {
      toast.error(result.error);
    }
  }

  return (
    <div>
      <PageHeader
        title="Library Settings"
        description={
          isAdmin
            ? 'Configure library circulation rules, overdue policies, book limits, and college information.'
            : 'Configure library circulation rules, overdue policies, and book borrowing limits.'
        }
      />

      <div className="space-y-6">
        <div className="rounded-xl border border-[#465e85]/20 bg-white p-6 shadow-md shadow-secondary-900/5">
          <SettingsForm settings={settings} onSave={handleSave} />
        </div>
      </div>
    </div>
  );
}

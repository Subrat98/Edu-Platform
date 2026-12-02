import { useEffect } from 'react';
import { Toaster } from 'react-hot-toast';
import './index.css';
import { AppRoutes } from '@/routes/AppRoutes';
import { ConfirmDialogProvider } from '@/components/common/ConfirmDialogProvider';
import { useAuthStore } from '@/store/authStore';

function App() {
  useEffect(() => {
    void useAuthStore.getState().checkSession();
  }, []);

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#F5F7FB', color: '#1b1f2a', colorScheme: 'light' }}>
      <ConfirmDialogProvider>
        <AppRoutes />
      </ConfirmDialogProvider>
      <Toaster
        position="top-right"
        toastOptions={{
          style: { background: '#1e293b', color: '#fff', fontSize: '14px' },
          success: { iconTheme: { primary: '#0f766e', secondary: '#fff' } },
        }}
      />
    </div>
  );
}

export default App;

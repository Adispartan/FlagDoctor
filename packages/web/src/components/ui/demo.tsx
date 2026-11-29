import { AuthUI } from '@/components/ui/auth-ui';
import { useTheme } from '@/theme/ThemeProvider';
import '@/index.css';

const DemoOne = () => {
  const { theme } = useTheme();
  return (
    <div className={theme === 'dark' ? 'dark' : undefined}>
      <AuthUI />
    </div>
  );
};

export { DemoOne };

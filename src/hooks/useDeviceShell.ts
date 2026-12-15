import { useEffect, useState } from 'react';

export type ShellMode = 'android' | 'desktop';

export function useDeviceShell(): {
  shell: ShellMode;
  override: ShellMode | null;
  setShellOverride: (mode: ShellMode | null) => void;
} {
  const [override, setOverride] = useState<ShellMode | null>(null);
  const [autoShell, setAutoShell] = useState<ShellMode>(() => {
    if (typeof window === 'undefined') return 'desktop';
    return window.innerWidth < 1024 ? 'android' : 'desktop';
  });

  useEffect(() => {
    const update = () => {
      setAutoShell(window.innerWidth < 1024 ? 'android' : 'desktop');
    };
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  return {
    shell: override ?? autoShell,
    override,
    setShellOverride: setOverride,
  };
}

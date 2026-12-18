import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { formatIDR } from '../utils/formatters';
import { formatCompactIDR } from '../utils/categoryComparison';

const PRIVACY_STORAGE_KEY = 'coney_privacy_mode';

interface PrivacyContextValue {
  isPrivacyMode: boolean;
  togglePrivacyMode: () => void;
  setPrivacyMode: (val: boolean) => void;
  displayIDR: (amount: number) => string;
  displayCompactIDR: (amount: number) => string;
  maskRupiahText: (text: string) => string;
}

const PrivacyContext = createContext<PrivacyContextValue>({
  isPrivacyMode: false,
  togglePrivacyMode: () => {},
  setPrivacyMode: () => {},
  displayIDR: formatIDR,
  displayCompactIDR: formatCompactIDR,
  maskRupiahText: (text: string) => text,
});

export const PrivacyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isPrivacyMode, setIsPrivacyMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PRIVACY_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(PRIVACY_STORAGE_KEY, isPrivacyMode ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  }, [isPrivacyMode]);

  const togglePrivacyMode = useCallback(() => {
    setIsPrivacyMode((prev) => !prev);
  }, []);

  const displayIDR = useCallback(
    (amount: number) => {
      if (isPrivacyMode) {
        return amount < 0 ? '-Rp ••••••' : 'Rp ••••••';
      }
      return formatIDR(amount);
    },
    [isPrivacyMode]
  );

  const displayCompactIDR = useCallback(
    (amount: number) => {
      if (isPrivacyMode) {
        return amount < 0 ? '-Rp ••••' : 'Rp ••••';
      }
      return formatCompactIDR(amount);
    },
    [isPrivacyMode]
  );

  const maskRupiahText = useCallback(
    (text: string) => {
      if (!isPrivacyMode || !text) return text;
      return text.replace(/Rp\.?\s*[\d.,]+(?:\s*(?:rb|ribu|jt|juta|M|miliar))?/gi, 'Rp ••••••');
    },
    [isPrivacyMode]
  );

  const value = useMemo(
    () => ({
      isPrivacyMode,
      togglePrivacyMode,
      setPrivacyMode: setIsPrivacyMode,
      displayIDR,
      displayCompactIDR,
      maskRupiahText,
    }),
    [isPrivacyMode, togglePrivacyMode, displayIDR, displayCompactIDR, maskRupiahText]
  );

  return <PrivacyContext.Provider value={value}>{children}</PrivacyContext.Provider>;
};

export function usePrivacy() {
  return useContext(PrivacyContext);
}

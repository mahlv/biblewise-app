import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_QUOTE_STYLE, type QuoteStyle } from '../lib/quoteStyle';
import { readQuoteStyle, saveQuoteStyle } from '../lib/quoteStylePreferences';

/**
 * The look of the shareable quote art (background, font, size, format), saved on the device.
 * Every screen that shares art uses this hook, so the user's last choice carries over.
 */
export function useQuoteStyle(): [QuoteStyle, (next: QuoteStyle) => void] {
  const [style, setStyle] = useState<QuoteStyle>(DEFAULT_QUOTE_STYLE);

  useEffect(() => {
    let active = true;
    void readQuoteStyle().then((stored) => {
      if (active) setStyle(stored);
    });
    return () => {
      active = false;
    };
  }, []);

  const change = useCallback((next: QuoteStyle) => {
    setStyle(next);
    void saveQuoteStyle(next);
  }, []);

  return [style, change];
}

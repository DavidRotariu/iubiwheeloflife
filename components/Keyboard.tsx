'use client';

import { useEffect } from 'react';

const isText = (el: Element | null) => !!el?.matches('textarea, input:not([type=radio], [type=checkbox])');

/**
 * iOS lays its keyboard over the page instead of making the page shorter. This keeps its height in
 * --kb, so that sticky buttons and sheets sit above it, and puts the page back when it closes.
 */
export function Keyboard() {
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    let before: { field: Element; y: number } | null = null;
    let open = false;

    const focus = (e: FocusEvent) => {
      if (!open && e.target instanceof Element && isText(e.target)) before = { field: e.target, y: window.scrollY };
    };
    const measure = () => {
      // Pinch zoom also shrinks the visible part, and that is not a keyboard.
      const height = view.scale > 1.05 ? 0 : Math.max(0, window.innerHeight - view.height - view.offsetTop);
      const covered = height > 80 && isText(document.activeElement);
      document.documentElement.style.setProperty('--kb', covered ? `${Math.round(height)}px` : '0px');
      if (covered && !open) document.activeElement?.closest('form')?.querySelector('button')?.scrollIntoView({ block: 'nearest' });
      // The field is gone when the step changed meanwhile. Then the page is already where it should be.
      if (!covered && open && before?.field.isConnected) window.scrollTo(0, before.y);
      open = covered;
    };
    document.addEventListener('focusin', focus);
    view.addEventListener('resize', measure);
    view.addEventListener('scroll', measure);
    return () => {
      document.removeEventListener('focusin', focus);
      view.removeEventListener('resize', measure);
      view.removeEventListener('scroll', measure);
    };
  }, []);
  return null;
}

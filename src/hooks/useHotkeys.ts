import { useEffect } from 'react';
import { StorageService } from '../services/storage';

export interface HotkeyActions {
  onPauseResume?: () => void;
  onNext?: () => void;
  onGrantGrace?: () => void;
  onAddMinute?: () => void;
  onReduceMinute?: () => void;
  onEndEarly?: () => void;
  onRestart?: () => void;
  onToggleFullscreen?: () => void;
  onEmergencyStop?: () => void;
}

export function useHotkeys(actions: HotkeyActions, enabled: boolean = true) {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger hotkeys if user is typing in an input or textarea
      const target = e.target as HTMLElement;
      if (target && (target.closest('[role="dialog"]') || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'SUMMARY'].includes(target.tagName) || target.isContentEditable)) {
        return;
      }

      const hotkeys = StorageService.getHotkeys();

      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        actions.onPauseResume?.();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        actions.onNext?.();
      } else if (e.key.toLowerCase() === hotkeys.grantGrace.toLowerCase()) {
        e.preventDefault();
        actions.onGrantGrace?.();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        actions.onAddMinute?.();
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        actions.onReduceMinute?.();
      } else if (e.key.toLowerCase() === hotkeys.endEarly.toLowerCase()) {
        e.preventDefault();
        actions.onEndEarly?.();
      } else if (e.key.toLowerCase() === hotkeys.restartSegment.toLowerCase()) {
        e.preventDefault();
        actions.onRestart?.();
      } else if (e.key.toLowerCase() === hotkeys.fullscreen.toLowerCase()) {
        e.preventDefault();
        actions.onToggleFullscreen?.();
      } else if (e.key === 'Escape') {
        actions.onEmergencyStop?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [actions, enabled]);
}

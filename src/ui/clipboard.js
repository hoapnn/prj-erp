import { useUi } from '../platform/store';

/**
 * Copy text to the clipboard. The async Clipboard API is missing or rejected in sandboxed
 * iframes and insecure contexts, so fall back to a hidden textarea + execCommand.
 * Resolves true when the text was copied.
 */
export async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none';
    const prev = document.activeElement;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (prev && typeof prev.focus === 'function') prev.focus({ preventScroll: true });
    return ok;
  } catch {
    return false;
  }
}

export function useCopy() {
  const { toast } = useUi();
  return async (text, label = 'Value') => {
    if (await copyText(text)) toast(`${label} copied`);
    else toast('Copy was blocked here — select the text and copy it manually', { tone: 'error' });
  };
}

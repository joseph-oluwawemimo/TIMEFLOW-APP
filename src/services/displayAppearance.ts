import { DisplayAppearanceProfiles, DisplayOutput, DisplayTypography } from '../types';

export const defaultTypography: DisplayTypography = { timerScale: 1, timerWeight: 900, titleScale: 1, eventTitleScale: 1 };
const outputs: DisplayOutput[] = ['stage', 'obsFull', 'obsLower', 'obsTimer'];
export function normalizeAppearance(value?: Partial<DisplayAppearanceProfiles>): DisplayAppearanceProfiles {
  return Object.fromEntries(outputs.map(output => {
    const source = value?.[output];
    const scale = (n: unknown) => typeof n === 'number' && Number.isFinite(n) ? Math.max(0.5, Math.min(2, n)) : 1;
    const weight = source?.timerWeight;
    return [output, { timerScale: scale(source?.timerScale), titleScale: scale(source?.titleScale), eventTitleScale: scale(source?.eventTitleScale),
      timerWeight: typeof weight === 'number' && Number.isFinite(weight) ? Math.max(400, Math.min(900, Math.round(weight / 100) * 100)) : 900 }];
  })) as DisplayAppearanceProfiles;
}

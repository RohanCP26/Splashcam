import type { AgeBracket, LeagueKind, SkillLevel } from './types';

export const AGE_OPTIONS: { id: AgeBracket; label: string }[] = [
  { id: 'under_13', label: 'Under 13' },
  { id: '13_17', label: '13–17' },
  { id: '18_24', label: '18–24' },
  { id: '25_34', label: '25–34' },
  { id: '35_plus', label: '35+' },
];

export const SKILL_OPTIONS: { id: SkillLevel; label: string }[] = [
  { id: 'beginner', label: 'Beginner' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
  { id: 'elite', label: 'Elite' },
];

export const LEAGUE_KINDS: { id: LeagueKind; label: string }[] = [
  { id: 'office', label: 'Office' },
  { id: 'school', label: 'School' },
  { id: 'open', label: 'Open' },
];

export function ageLabel(id: AgeBracket): string {
  return AGE_OPTIONS.find((item) => item.id === id)?.label ?? id;
}

export function skillLabel(id: SkillLevel): string {
  return SKILL_OPTIONS.find((item) => item.id === id)?.label ?? id;
}

export function formatPct(value: number | null): string {
  if (value === null) return '—';
  return `${value}%`;
}

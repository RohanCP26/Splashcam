import type { StatsSummary } from './stats';

export interface CoachingTip {
  id: string;
  text: string;
}

export function coachingTips(summary: StatsSummary): CoachingTip[] {
  if (summary.attempts < 5) {
    return [
      {
        id: 'sample',
        text: 'Log a few more shots and Splashcam will coach from your arc and release.',
      },
    ];
  }

  const tips: CoachingTip[] = [];
  if (summary.averageArc !== null && summary.averageArc < 42) {
    tips.push({
      id: 'flat',
      text: 'Your shots are flat. Try more arc so the ball drops in instead of hitting the front rim.',
    });
  } else if (summary.averageArc !== null && summary.averageArc > 54) {
    tips.push({
      id: 'high',
      text: 'Your arc is very high. A slightly flatter finish is easier to repeat from distance.',
    });
  }

  if (summary.releaseConsistency !== null && summary.releaseConsistency < 60) {
    tips.push({
      id: 'release',
      text: 'Release is inconsistent. Finish with the same hand path on every shot.',
    });
  }

  const three = summary.zones.find((zone) => zone.zone === 'three');
  if (three && three.attempts >= 8 && (three.percentage ?? 100) < 30) {
    tips.push({
      id: 'step-in',
      text: 'The three-point numbers are cold. Step in to the midrange until the form holds.',
    });
  }

  if (summary.longestStreak >= 5) {
    tips.push({
      id: 'streak',
      text: `Your best streak is ${summary.longestStreak}. Warm up until you touch that number.`,
    });
  }

  if (!tips.length) {
    tips.push({
      id: 'stable',
      text: 'Form looks stable. Pick one spot and try to match this arc on the next session.',
    });
  }
  return tips;
}

import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import type { ChartShot } from '../domain/stats';
import { colors } from '../theme';

export function ShotChart({ shots, height = 280 }: { shots: ChartShot[]; height?: number }) {
  const heat = heatCells(shots);
  return (
    <View style={[styles.frame, { height }]}>
      <Svg width="100%" height="100%" viewBox="0 0 100 94">
        <Rect x="0" y="0" width="100" height="94" rx="4" fill="#C9864A" />
        <Rect x="31" y="58" width="38" height="36" fill="none" stroke={colors.courtLine} strokeWidth="0.7" />
        <Circle cx="50" cy="58" r="12" fill="none" stroke={colors.courtLine} strokeWidth="0.7" />
        <Path d="M8 86c6-28 18-40 42-40s36 12 42 40" fill="none" stroke={colors.courtLine} strokeWidth="0.7" />
        <Circle cx="50" cy="84" r="1.3" fill="#E4572E" />
        <Path d="M44 88h12" stroke="#1A120C" strokeWidth="1" />
        {heat.map((cell) => (
          <Circle
            key={`${cell.x}-${cell.y}`}
            cx={cell.x}
            cy={cell.y}
            r={4.2}
            fill={colors.orange}
            opacity={0.18 + cell.weight * 0.45}
          />
        ))}
        {shots.map((shot, index) => (
          <Circle
            key={`${shot.x}-${shot.y}-${index}`}
            cx={shot.x * 100}
            cy={shot.y * 90}
            r={1.7}
            fill={shot.result === 'make' ? colors.make : colors.miss}
            stroke="#111"
            strokeWidth={0.3}
          />
        ))}
      </Svg>
    </View>
  );
}

function heatCells(shots: ChartShot[]) {
  const buckets = new Map<string, { x: number; y: number; makes: number }>();
  for (const shot of shots) {
    if (shot.result !== 'make') continue;
    const gx = Math.min(7, Math.floor(shot.x * 8));
    const gy = Math.min(7, Math.floor(shot.y * 8));
    const key = `${gx}:${gy}`;
    const current = buckets.get(key) ?? { x: (gx + 0.5) * 12.5, y: (gy + 0.5) * 11.25, makes: 0 };
    current.makes += 1;
    buckets.set(key, current);
  }
  const max = Math.max(1, ...Array.from(buckets.values()).map((cell) => cell.makes));
  return Array.from(buckets.values()).map((cell) => ({ ...cell, weight: cell.makes / max }));
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#C9864A',
  },
});

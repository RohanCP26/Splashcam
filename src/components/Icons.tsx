import Svg, { Circle, Path, Rect } from 'react-native-svg';

export function HomeIcon({ color }: { color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Circle cx="12" cy="12" r="8" stroke={color} strokeWidth={1.8} fill="none" />
      <Path d="M12 4.2c2.2 2.6 2.2 5.2 0 7.8c-2.2 2.6-2.2 5.2 0 7.8" stroke={color} strokeWidth={1.4} fill="none" />
      <Path d="M4.6 12h14.8" stroke={color} strokeWidth={1.4} />
    </Svg>
  );
}

export function StatsIcon({ color }: { color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Rect x="4" y="12" width="3.5" height="8" rx="1" fill={color} />
      <Rect x="10.25" y="7" width="3.5" height="13" rx="1" fill={color} />
      <Rect x="16.5" y="4" width="3.5" height="16" rx="1" fill={color} />
    </Svg>
  );
}

export function ShowcaseIcon({ color }: { color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path d="M8 5.5v13l11-6.5L8 5.5z" fill={color} />
    </Svg>
  );
}

export function AccountIcon({ color }: { color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Circle cx="12" cy="9" r="3.2" stroke={color} strokeWidth={1.8} fill="none" />
      <Path d="M5.5 19.2c1.4-3 3.6-4.4 6.5-4.4s5.1 1.4 6.5 4.4" stroke={color} strokeWidth={1.8} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

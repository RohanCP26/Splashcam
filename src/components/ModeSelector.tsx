import { ScrollView, StyleSheet, View } from 'react-native';
import { MODE_META } from '../domain/zones';
import type { GameMode } from '../domain/types';
import { Chip, Muted } from './ui';

export function ModeSelector({
  value,
  onChange,
  disabled,
}: {
  value: GameMode;
  onChange: (mode: GameMode) => void;
  disabled?: boolean;
}) {
  const current = MODE_META.find((item) => item.id === value);
  return (
    <View style={styles.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {MODE_META.map((mode) => (
          <Chip
            key={mode.id}
            label={mode.short}
            selected={mode.id === value}
            disabled={disabled}
            onPress={() => onChange(mode.id)}
          />
        ))}
      </ScrollView>
      {current ? <Muted>{current.blurb}</Muted> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  row: {
    gap: 8,
    paddingRight: 12,
  },
});

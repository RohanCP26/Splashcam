import { useEffect, useRef } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import type { GameMode } from '../domain/types';
import { MODE_META } from '../domain/zones';

const ITEM = 48;

export function ModeWheel({
  value,
  onChange,
  disabled,
}: {
  value: GameMode;
  onChange: (mode: GameMode) => void;
  disabled?: boolean;
}) {
  const host = useRef<unknown>(null);
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const disabledRef = useRef(Boolean(disabled));
  valueRef.current = value;
  onChangeRef.current = onChange;
  disabledRef.current = Boolean(disabled);

  const index = Math.max(0, MODE_META.findIndex((mode) => mode.id === value));
  const current = MODE_META[index];

  function nudge(direction: number) {
    if (disabledRef.current || direction === 0) return;
    const currentIndex = Math.max(0, MODE_META.findIndex((mode) => mode.id === valueRef.current));
    const next = MODE_META[Math.max(0, Math.min(MODE_META.length - 1, currentIndex + direction))];
    if (next && next.id !== valueRef.current) onChangeRef.current(next.id);
  }

  const dragged = useRef(0);
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => !disabledRef.current && Math.abs(gesture.dy) > 10,
      onPanResponderGrant: () => {
        dragged.current = 0;
      },
      onPanResponderMove: (_, gesture) => {
        const steps = Math.trunc(-gesture.dy / 36);
        const delta = steps - dragged.current;
        if (delta !== 0) {
          dragged.current = steps;
          nudge(delta > 0 ? 1 : -1);
        }
      },
      onPanResponderRelease: () => {
        dragged.current = 0;
      },
    }),
  ).current;

  useEffect(() => {
    const node = host.current as {
      addEventListener?: (type: string, listener: (event: { preventDefault: () => void; deltaY: number }) => void, options?: { passive: boolean }) => void;
      removeEventListener?: (type: string, listener: (event: { preventDefault: () => void; deltaY: number }) => void) => void;
    } | null;
    if (!node?.addEventListener || !node.removeEventListener) return;
    let pending = 0;
    const onWheel = (event: { preventDefault: () => void; deltaY: number }) => {
      event.preventDefault();
      pending += event.deltaY;
      if (Math.abs(pending) < 48) return;
      const direction = pending > 0 ? 1 : -1;
      pending = 0;
      nudge(direction);
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => node.removeEventListener?.('wheel', onWheel);
  }, []);

  return (
    <View ref={(node) => { host.current = node; }} style={[styles.housing, disabled && styles.housingDisabled]} {...pan.panHandlers}>
      <View style={styles.rivetRow}>
        <View style={styles.rivet} />
        <Text style={styles.caption}>SELECT MODE</Text>
        <View style={styles.rivet} />
      </View>
      <View style={styles.window}>
        <View style={styles.ticks} pointerEvents="none">
          {Array.from({ length: 9 }, (_, tick) => (
            <View key={tick} style={[styles.tick, tick % 3 === 1 && styles.tickStrong]} />
          ))}
        </View>
        <View style={styles.slots}>
          <Slot mode={MODE_META[index - 1]?.label} dim onPress={() => nudge(-1)} />
          <Slot mode={current?.label} />
          <Slot mode={MODE_META[index + 1]?.label} dim onPress={() => nudge(1)} />
        </View>
        <View style={styles.band} pointerEvents="none" />
      </View>
      {current ? <Text style={styles.blurb}>{current.blurb}</Text> : null}
    </View>
  );
}

function Slot({ mode, dim, onPress }: { mode?: string; dim?: boolean; onPress?: () => void }) {
  return (
    <Text numberOfLines={1} onPress={onPress} style={[styles.item, dim ? styles.dim : styles.selected, !mode && styles.empty]}>
      {mode ? mode.toUpperCase() : ''}
    </Text>
  );
}

const styles = StyleSheet.create({
  housing: {
    alignSelf: 'stretch',
    marginHorizontal: 18,
    backgroundColor: '#16110C',
    borderRadius: 28,
    borderWidth: 4,
    borderColor: '#8D6B3A',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 8,
  },
  housingDisabled: {
    opacity: 0.72,
  },
  rivetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rivet: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#3A2C1C',
    borderWidth: 1,
    borderColor: '#C6A15A',
  },
  caption: {
    color: '#C6A15A',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2,
  },
  window: {
    height: ITEM * 3,
    borderRadius: 16,
    backgroundColor: '#090806',
    borderWidth: 2,
    borderColor: '#3A2C1C',
    overflow: 'hidden',
    flexDirection: 'row',
  },
  ticks: {
    width: 18,
    justifyContent: 'space-evenly',
    alignItems: 'center',
    paddingVertical: 8,
  },
  tick: {
    width: 8,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#5C4630',
  },
  tickStrong: {
    width: 12,
    backgroundColor: '#C6A15A',
  },
  slots: {
    flex: 1,
  },
  item: {
    height: ITEM,
    lineHeight: ITEM,
    textAlign: 'center',
    fontWeight: '800',
    letterSpacing: 0.6,
    paddingHorizontal: 8,
  },
  selected: {
    color: '#FFC24D',
    fontSize: 16,
  },
  dim: {
    color: '#6A5436',
    fontSize: 13,
  },
  empty: {
    color: 'transparent',
  },
  band: {
    position: 'absolute',
    left: 16,
    right: 8,
    top: ITEM,
    height: ITEM,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 176, 0, 0.45)',
    backgroundColor: 'rgba(255, 176, 0, 0.08)',
  },
  blurb: {
    color: '#A88858',
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
  },
});

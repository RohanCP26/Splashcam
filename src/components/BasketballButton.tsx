import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

export function BasketballButton({
  recording,
  disabled,
  onPress,
}: {
  recording: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!recording) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.06, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, recording]);

  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [pressed && { opacity: 0.86 }, disabled && { opacity: 0.5 }]}>
      <Animated.View style={[styles.halo, recording && styles.haloOn, { transform: [{ scale: pulse }] }]}>
        <View style={styles.ball}>
          <View style={styles.seamX} />
          <View style={styles.seamY} />
          <View style={styles.curveLeft} />
          <View style={styles.curveRight} />
        </View>
      </Animated.View>
      <Text style={styles.caption}>{recording ? 'Tap to stop' : 'Tap to record'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  halo: {
    width: 112,
    height: 112,
    borderRadius: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  haloOn: {
    borderColor: colors.make,
  },
  ball: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: colors.orange,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  seamX: {
    position: 'absolute',
    left: 8,
    right: 8,
    height: 3,
    backgroundColor: '#1A120C',
    borderRadius: 2,
  },
  seamY: {
    position: 'absolute',
    top: 8,
    bottom: 8,
    width: 3,
    backgroundColor: '#1A120C',
    borderRadius: 2,
  },
  curveLeft: {
    position: 'absolute',
    width: 46,
    height: 92,
    borderRadius: 46,
    borderWidth: 3,
    borderColor: '#1A120C',
    left: -8,
  },
  curveRight: {
    position: 'absolute',
    width: 46,
    height: 92,
    borderRadius: 46,
    borderWidth: 3,
    borderColor: '#1A120C',
    right: -8,
  },
  caption: {
    marginTop: 8,
    textAlign: 'center',
    color: colors.text,
    fontWeight: '700',
    fontSize: 13,
  },
});

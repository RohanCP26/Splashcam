import { StyleSheet, Text, View } from 'react-native';
import type { ShareCardInput } from '../domain/share';
import { modeLabel } from '../domain/zones';
import { colors } from '../theme';

export function ShareCard({ input }: { input: ShareCardInput }) {
  const stat =
    input.makes !== undefined && input.attempts !== undefined ? `${input.makes}/${input.attempts}` : `${input.distanceFeet} ft`;
  return (
    <View style={styles.card}>
      <Text style={styles.brand}>SPLASHCAM</Text>
      <View style={styles.ball}>
        <View style={styles.seamX} />
        <View style={styles.seamY} />
      </View>
      <Text style={styles.title}>{input.title}</Text>
      <Text style={styles.distance}>
        {input.distanceFeet} FT · {input.zoneLabel.toUpperCase()}
      </Text>
      <Text style={styles.mode}>{modeLabel(input.mode)}</Text>
      <Text style={styles.stat}>{stat}</Text>
      <Text style={styles.streak}>{input.streak ? `${input.streak} streak` : `${input.arcDegrees}° arc`}</Text>
      <Text style={styles.slow}>{input.slowMo ? 'SLOW-MO · release to net' : 'Splashcam clip'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    aspectRatio: 9 / 16,
    width: '100%',
    maxHeight: 520,
    alignSelf: 'center',
    backgroundColor: '#101114',
    borderRadius: 24,
    padding: 22,
    justifyContent: 'flex-end',
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  brand: {
    position: 'absolute',
    top: 22,
    left: 22,
    color: colors.orange,
    fontWeight: '800',
    letterSpacing: 3,
  },
  ball: {
    position: 'absolute',
    top: 78,
    alignSelf: 'center',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.orange,
    left: '50%',
    marginLeft: -38,
  },
  seamX: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: 58,
    height: 3,
    backgroundColor: '#1A120C',
  },
  seamY: {
    position: 'absolute',
    top: 10,
    bottom: 10,
    left: 58,
    width: 3,
    backgroundColor: '#1A120C',
  },
  title: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
    marginBottom: 8,
  },
  distance: {
    color: colors.gold,
    fontWeight: '700',
    marginBottom: 4,
  },
  mode: {
    color: colors.muted,
    marginBottom: 16,
  },
  stat: {
    color: colors.text,
    fontSize: 42,
    fontWeight: '800',
  },
  streak: {
    color: colors.make,
    fontWeight: '700',
    marginBottom: 16,
  },
  slow: {
    color: colors.orange,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
});

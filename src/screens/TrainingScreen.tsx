import { useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraStage, type CameraHandle } from '../components/CameraStage';
import { useTrainingLink } from '../training/useTrainingLink';
import { useApp } from '../state/AppContext';
import { colors } from '../theme';

export function TrainingScreen() {
  const insets = useSafeAreaInsets();
  const { setTrainingMode } = useApp();
  const cameraRef = useRef<CameraHandle>(null);
  const link = useTrainingLink(cameraRef, true);
  const confidence = link.confidence == null ? 'No ball' : `${Math.round(link.confidence * 100)}%`;

  return (
    <View style={styles.root}>
      <CameraStage ref={cameraRef} active stills showStatus={false} />
      <View style={[styles.top, { paddingTop: insets.top + 12 }]} pointerEvents="box-none">
        <Text style={styles.exit} onPress={() => setTrainingMode(false)}>
          Exit
        </Text>
        <Text style={[styles.status, link.link !== 'live' && styles.statusWait]}>{statusLabel(link.link)}</Text>
      </View>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 20 }]} pointerEvents="none">
        <Text style={styles.confidence}>{confidence}</Text>
        <Text style={styles.url}>{link.viewerUrl}</Text>
        <Text style={styles.hint}>
          {link.cameraMissing
            ? 'This device has no front camera, so the laptop cannot see a picture.'
            : link.localOnly
              ? 'Keep the phone and laptop on the same Wi-Fi, then start the app on the laptop with npm start.'
              : 'Google Chrome on the laptop shows this live camera and a green outline around the ball. Recording on the home screen sends the same picture.'}
        </Text>
      </View>
    </View>
  );
}

function statusLabel(link: 'connecting' | 'live' | 'offline'): string {
  if (link === 'live') return 'Live on laptop';
  if (link === 'connecting') return 'Finding laptop…';
  return 'Laptop offline';
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  top: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  exit: {
    color: colors.text,
    fontWeight: '800',
    backgroundColor: 'rgba(0,0,0,0.55)',
    overflow: 'hidden',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  status: {
    color: '#3DDC97',
    fontWeight: '800',
    backgroundColor: 'rgba(0,0,0,0.55)',
    overflow: 'hidden',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  statusWait: {
    color: '#F5C16C',
  },
  bottom: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 0,
    gap: 4,
  },
  confidence: {
    color: '#3DDC97',
    fontSize: 28,
    fontWeight: '800',
  },
  url: {
    color: colors.text,
    fontWeight: '800',
  },
  hint: {
    color: 'rgba(246,243,236,0.8)',
    fontSize: 13,
    lineHeight: 18,
  },
});

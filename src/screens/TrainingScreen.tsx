import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { CameraStage, type CameraHandle } from '../components/CameraStage';
import { useApp } from '../state/AppContext';
import { colors } from '../theme';
import { ballOutlinePosition, type ViewSize } from '../training/ballOutline';
import { formatEstimatedDistance } from '../training/distanceReadout';
import { useTrainingCamera } from '../training/useTrainingCamera';

export function TrainingScreen() {
  const insets = useSafeAreaInsets();
  const { setTrainingMode } = useApp();
  const cameraRef = useRef<CameraHandle>(null);
  const sighting = useTrainingCamera(cameraRef, true);
  const [view, setView] = useState<ViewSize>({ width: 0, height: 0 });
  const frame = sighting.cameraMissing ? null : sighting.frame;
  const ball = sighting.cameraMissing ? null : sighting.ball;
  const outline = ballOutlinePosition(frame, view, ball);
  const confidence = sighting.cameraMissing
    ? 'No camera'
    : sighting.confidence == null
      ? 'No ball'
      : `${Math.round(sighting.confidence * 100)}%`;
  const distance = formatEstimatedDistance(sighting.cameraMissing || !ball ? null : sighting.distanceFeet);

  return (
    <View
      style={styles.root}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setView((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
      }}
    >
      <CameraStage ref={cameraRef} active stills mirror showStatus={false} />
      {outline && view.width > 0 ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width={view.width} height={view.height}>
            <Circle
              cx={outline.cx}
              cy={outline.cy}
              r={outline.radius}
              stroke={colors.make}
              strokeWidth={3}
              fill="none"
            />
          </Svg>
        </View>
      ) : null}
      <View style={[styles.top, { paddingTop: insets.top + 12 }]} pointerEvents="box-none">
        <Text style={styles.exit} onPress={() => setTrainingMode(false)}>
          Exit
        </Text>
        <Text style={styles.status}>Training</Text>
      </View>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 20 }]} pointerEvents="none">
        <View style={styles.readout}>
          <Text style={styles.confidence}>{confidence}</Text>
          {distance ? (
            <View style={styles.distanceWrap}>
              <Text style={styles.distance}>{distance}</Text>
              <Text style={styles.distanceCaption}>estimated</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.hint}>
          {sighting.cameraMissing
            ? 'This phone has no front camera, so the outline stays off.'
            : 'Training mode draws a green outline around the black and grey ball on this camera, with the detection confidence and estimated distance.'}
        </Text>
      </View>
    </View>
  );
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
    color: colors.make,
    fontWeight: '800',
    backgroundColor: 'rgba(0,0,0,0.55)',
    overflow: 'hidden',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  bottom: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 0,
    gap: 4,
  },
  readout: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 16,
  },
  confidence: {
    color: colors.make,
    fontSize: 28,
    fontWeight: '800',
  },
  distanceWrap: {
    alignItems: 'flex-end',
  },
  distance: {
    color: colors.gold,
    fontSize: 28,
    fontWeight: '800',
  },
  distanceCaption: {
    color: 'rgba(245,193,108,0.85)',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  hint: {
    color: 'rgba(246,243,236,0.8)',
    fontSize: 13,
    lineHeight: 18,
  },
});

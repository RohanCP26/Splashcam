import { CameraView, useCameraPermissions } from 'expo-camera';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from '../theme';

export interface CameraHandle {
  startRecording: () => Promise<{ uri: string } | undefined>;
  stopRecording: () => void;
  captureFrame: (options?: { quality?: number }) => Promise<string | null>;
  availability: () => Phase;
}

export interface PreviewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Phase = 'probe' | 'live' | 'sim';

export const CameraStage = forwardRef<
  CameraHandle,
  {
    active: boolean;
    showStatus?: boolean;
    stills?: boolean;
    mirror?: boolean;
    previewBox?: PreviewBox | null;
  }
>(function CameraStage({ active, showStatus = true, stills = false, mirror = false, previewBox = null }, ref) {
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [phase, setPhase] = useState<Phase>('probe');
  const [pictureSize, setPictureSize] = useState<string | undefined>(undefined);
  const sized = useRef(false);
  const sizeSettled = useRef(!stills);
  const sizeGate = useRef<Promise<void> | null>(null);
  const releaseSize = useRef<(() => void) | null>(null);
  const recording = useRef<Promise<{ uri: string } | undefined> | null>(null);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    (async () => {
      try {
        if (Platform.OS === 'web') {
          const available = await CameraView.isAvailableAsync();
          if (!available) {
            if (!cancelled) setPhase('sim');
            return;
          }
        }
        const granted = permission?.granted || (await requestPermission()).granted;
        if (!cancelled) setPhase(granted ? 'live' : 'sim');
      } catch {
        if (!cancelled) setPhase('sim');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [active, permission?.granted, requestPermission]);

  useEffect(() => {
    if (!pictureSize) return;
    sizeSettled.current = true;
    releaseSize.current?.();
    releaseSize.current = null;
  }, [pictureSize]);

  useImperativeHandle(ref, () => ({
    async startRecording() {
      if (phase !== 'live' || !cameraRef.current || Platform.OS === 'web') return undefined;
      try {
        recording.current = cameraRef.current.recordAsync({ maxDuration: 600 }) ?? Promise.resolve(undefined);
        return await recording.current;
      } catch {
        return undefined;
      }
    },
    stopRecording() {
      try {
        cameraRef.current?.stopRecording();
      } catch {
        // Stopping when nothing is recording is safe to ignore.
      }
    },
    async captureFrame(options) {
      if (phase !== 'live' || !cameraRef.current) return null;
      await waitForPictureSize();
      if (phase !== 'live' || !cameraRef.current) return null;
      try {
        const picture = await cameraRef.current.takePictureAsync({
          base64: true,
          quality: options?.quality ?? 0.15,
          exif: false,
          shutterSound: false,
        });
        return picture?.base64 ?? null;
      } catch {
        return null;
      }
    },
    availability() {
      return phase;
    },
  }));

  if (!active || phase !== 'live') {
    return (
      <View style={styles.fill}>
        <CourtBackdrop />
        {showStatus ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {phase === 'probe' ? 'Opening camera…' : 'Demo court · camera unavailable'}
            </Text>
          </View>
        ) : null}
      </View>
    );
  }

  const fitted =
    previewBox && previewBox.width > 0 && previewBox.height > 0
      ? {
          position: 'absolute' as const,
          left: previewBox.x,
          top: previewBox.y,
          width: previewBox.width,
          height: previewBox.height,
          backgroundColor: '#090B0D',
        }
      : styles.fill;

  return (
      <CameraView
      ref={cameraRef}
      style={fitted}
      facing="front"
      mirror={mirror}
      mode={stills ? 'picture' : 'video'}
      animateShutter={false}
      pictureSize={stills ? pictureSize : undefined}
      onCameraReady={() => {
        if (!stills || sized.current) {
          settlePictureSize();
          return;
        }
        sized.current = true;
        void cameraRef.current
          ?.getAvailablePictureSizesAsync()
          .then((sizes) => {
            const picked = pickSmallPictureSize(sizes ?? []);
            if (picked) setPictureSize(picked);
            else settlePictureSize();
          })
          .catch(() => settlePictureSize());
      }}
      onMountError={() => setPhase('sim')}
    />
  );

  function waitForPictureSize() {
    if (!stills || pictureSize || sizeSettled.current) return Promise.resolve();
    if (!sizeGate.current) {
      sizeGate.current = new Promise((resolve) => {
        releaseSize.current = resolve;
      });
    }
    return Promise.race([
      sizeGate.current,
      new Promise<void>((resolve) => setTimeout(resolve, 2000)),
    ]).finally(() => {
      sizeSettled.current = true;
    });
  }

  function settlePictureSize() {
    sizeSettled.current = true;
    releaseSize.current?.();
    releaseSize.current = null;
  }
});

export function pickSmallPictureSize(sizes: string[]): string | undefined {
  let best: { size: string; width: number } | null = null;
  for (const size of sizes) {
    const match = /(\d+)\s*x\s*(\d+)/i.exec(size);
    if (!match) continue;
    const width = Number(match[1]);
    const height = Number(match[2]);
    if (width < 480 || height < 360) continue;
    if (!best || width < best.width) best = { size, width };
  }
  return best?.size;
}

function CourtBackdrop() {
  return (
    <View style={styles.fill}>
      <Svg width="100%" height="100%" viewBox="0 0 100 160" preserveAspectRatio="xMidYMid slice">
        <Rect width="100" height="160" fill="#14181C" />
        <Path d="M10 20h80v120h-80z" fill="#C9864A" />
        <Rect x="34" y="96" width="32" height="44" fill="none" stroke={colors.courtLine} strokeWidth="0.8" />
        <Circle cx="50" cy="96" r="12" fill="none" stroke={colors.courtLine} strokeWidth="0.8" />
        <Path d="M14 132c8-28 22-42 36-42s28 14 36 42" fill="none" stroke={colors.courtLine} strokeWidth="0.8" />
        <Circle cx="50" cy="132" r="1.6" fill="#F25C1A" />
        <Path d="M42 136h16" stroke="#111" strokeWidth="1.4" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#090B0D',
  },
  badge: {
    position: 'absolute',
    top: 78,
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  badgeText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
});

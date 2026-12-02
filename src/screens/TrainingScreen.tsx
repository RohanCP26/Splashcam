import * as Device from 'expo-device';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraStage, type CameraHandle } from '../components/CameraStage';
import { Button, Chip, Field } from '../components/ui';
import { createId } from '../domain/id';
import type { TrainingLabels, TrainingRecording } from '../domain/types';
import { exportTraining, saveTrainingAsset, uploadTraining } from '../services/trainingFiles';
import { useApp } from '../state/AppContext';
import { colors } from '../theme';

const HOOPS = ['Mini hoop', 'Driveway', 'Gym', 'Other'];
const LIGHTS = ['Daylight', 'Indoor', 'Night', 'Mixed'];

export function TrainingScreen() {
  const insets = useSafeAreaInsets();
  const { db, setTrainingMode, addTraining, markTrainingUploaded } = useApp();
  const cameraRef = useRef<CameraHandle>(null);
  const [phase, setPhase] = useState<'idle' | 'recording' | 'label' | 'library'>('idle');
  const [startedAt, setStartedAt] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [draft, setDraft] = useState<TrainingRecording | null>(null);
  const [hoop, setHoop] = useState<string | undefined>();
  const [lighting, setLighting] = useState<string | undefined>();
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const videoPromise = useRef<Promise<{ uri: string } | undefined> | null>(null);

  async function start() {
    const now = Date.now();
    setStartedAt(now);
    setElapsed(0);
    setPhase('recording');
    setStatus(null);
    videoPromise.current = cameraRef.current?.startRecording() ?? null;
    timer.current = setInterval(() => setElapsed(Date.now() - now), 250);
  }

  async function stop() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    cameraRef.current?.stopRecording();
    let uri: string | null = null;
    try {
      uri = (await videoPromise.current)?.uri ?? null;
    } catch {
      uri = null;
    }
    const id = createId('train');
    const recording: TrainingRecording = {
      id,
      uri,
      filename: `${id}.json`,
      timestamp: new Date().toISOString(),
      deviceModel: deviceModel(),
      durationMs: Date.now() - startedAt,
      labels: {},
    };
    const saved = await saveTrainingAsset(id, uri, recording);
    const next = { ...recording, uri: saved.uri ?? uri, filename: saved.filename };
    setDraft(next);
    setHoop(undefined);
    setLighting(undefined);
    setNotes('');
    setPhase('label');
  }

  function saveLabels() {
    if (!draft) return;
    const labels: TrainingLabels = { hoopType: hoop, lighting, notes: notes.trim() || undefined };
    addTraining({ ...draft, labels });
    setDraft(null);
    setPhase('idle');
  }

  return (
    <View style={styles.root}>
      {phase === 'library' ? (
        <ScrollView contentContainerStyle={[styles.library, { paddingTop: insets.top + 12 }]}>
          <Text style={styles.quiet} onPress={() => setPhase('idle')}>
            Back to camera
          </Text>
          <Text style={styles.heading}>Training library</Text>
          <View style={styles.actions}>
            <Button
              label="Export all"
              tone="ghost"
              onPress={() => {
                void exportTraining(db.training).then(setStatus);
              }}
            />
            <Button
              label="Bulk upload"
              onPress={() => {
                void uploadTraining(db.training).then((result) => {
                  setStatus(result.message);
                  if (result.uploaded === db.training.length && result.uploaded > 0) {
                    markTrainingUploaded(db.training.map((item) => item.id));
                  }
                });
              }}
            />
          </View>
          {status ? <Text style={styles.meta}>{status}</Text> : null}
          {db.training.length === 0 ? <Text style={styles.meta}>No recordings yet.</Text> : null}
          {db.training.map((recording) => (
            <View key={recording.id} style={styles.item}>
              <Text style={styles.itemTitle}>{new Date(recording.timestamp).toLocaleString()}</Text>
              <Text style={styles.meta}>
                {recording.deviceModel} · {Math.round(recording.durationMs / 1000)}s
                {recording.labels.hoopType ? ` · ${recording.labels.hoopType}` : ''}
                {recording.labels.lighting ? ` · ${recording.labels.lighting}` : ''}
                {recording.uploadedAt ? ' · uploaded' : ''}
              </Text>
              <Text style={styles.meta}>{recording.filename}</Text>
              <Button
                label="Export"
                tone="ghost"
                onPress={() => {
                  void exportTraining([recording]).then(setStatus);
                }}
              />
            </View>
          ))}
        </ScrollView>
      ) : (
        <>
          <CameraStage ref={cameraRef} active={phase === 'idle' || phase === 'recording'} showStatus={phase === 'idle'} />
          <View style={[styles.top, { paddingTop: insets.top + 10 }]} pointerEvents="box-none">
            {phase === 'recording' ? null : (
              <Text style={styles.quiet} onPress={() => setTrainingMode(false)}>
                Exit training mode
              </Text>
            )}
            {phase === 'recording' ? <View /> : (
              <Text style={styles.quiet} onPress={() => setPhase('library')}>
                Library
              </Text>
            )}
          </View>
          <View style={[styles.bottom, { paddingBottom: insets.bottom + 24 }]}>
            {phase === 'label' && draft ? (
              <View style={styles.sheet}>
                <Text style={styles.heading}>Label this clip</Text>
                <Text style={styles.meta}>{draft.deviceModel}</Text>
                <View style={styles.chips}>
                  {HOOPS.map((item) => (
                    <Chip key={item} label={item} selected={hoop === item} onPress={() => setHoop(item)} />
                  ))}
                </View>
                <View style={styles.chips}>
                  {LIGHTS.map((item) => (
                    <Chip key={item} label={item} selected={lighting === item} onPress={() => setLighting(item)} />
                  ))}
                </View>
                <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="Optional" />
                <Button label="Save recording" onPress={saveLabels} />
              </View>
            ) : (
              <Pressable onPress={phase === 'recording' ? () => void stop() : () => void start()} style={styles.record}>
                <Text style={styles.recordText}>{phase === 'recording' ? 'Stop Recording' : 'Start Recording'}</Text>
                {phase === 'recording' ? <Text style={styles.meta}>{Math.floor(elapsed / 1000)}s</Text> : null}
              </Pressable>
            )}
          </View>
        </>
      )}
    </View>
  );
}

function deviceModel(): string {
  return [Device.manufacturer, Device.modelName, Device.osName, Device.osVersion].filter(Boolean).join(' ') || 'Unknown device';
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  quiet: { color: 'rgba(255,255,255,0.75)', fontWeight: '700' },
  bottom: { position: 'absolute', left: 16, right: 16, bottom: 0 },
  record: {
    backgroundColor: colors.orange,
    minHeight: 64,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordText: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  sheet: { backgroundColor: colors.bg, borderRadius: 20, padding: 16, gap: 10 },
  heading: { color: colors.text, fontSize: 24, fontWeight: '800' },
  meta: { color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  library: { padding: 16, gap: 12, paddingBottom: 40 },
  actions: { gap: 8 },
  item: { backgroundColor: colors.bgElevated, borderRadius: 16, padding: 12, gap: 6 },
  itemTitle: { color: colors.text, fontWeight: '800' },
});

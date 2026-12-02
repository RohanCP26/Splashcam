import { useFonts } from 'expo-font';
import { DarkTheme, router, Stack, ThemeProvider, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import 'react-native-reanimated';

import { SignInScreen } from '@/src/screens/SignInScreen';
import { AppProvider, useApp } from '@/src/state/AppContext';
import { colors } from '@/src/theme';

export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync();

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.bg,
    card: colors.bg,
    text: colors.text,
    border: colors.line,
    primary: colors.orange,
  },
};

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  if (!loaded) return null;

  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="light" />
        <ThemeProvider value={navTheme}>
          <Shell>
            <Root />
          </Shell>
        </ThemeProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const { ready, profile } = useApp();
  if (!ready) {
    return (
      <View style={styles.boot}>
        <Text style={styles.bootText}>SPLASHCAM</Text>
      </View>
    );
  }
  if (!profile) return <SignInScreen />;
  return (
    <>
      <TrainingGate />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '800' },
          contentStyle: { backgroundColor: colors.bg },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="session/[id]" options={{ title: 'Session' }} />
        <Stack.Screen name="clip/[id]" options={{ title: 'Clip' }} />
        <Stack.Screen name="friends" options={{ title: 'Friends' }} />
        <Stack.Screen name="training" options={{ headerShown: false }} />
        <Stack.Screen name="leaderboards" options={{ title: 'Leaderboards' }} />
        <Stack.Screen name="leagues/new" options={{ title: 'New league' }} />
        <Stack.Screen name="leagues/[id]" options={{ title: 'League' }} />
        <Stack.Screen name="h2h/[id]" options={{ title: 'Head-to-head' }} />
      </Stack>
    </>
  );
}

function TrainingGate() {
  const { profile } = useApp();
  const pathname = usePathname();
  useEffect(() => {
    if (!profile) return;
    if (profile.trainingMode && pathname !== '/training') router.replace('/training');
    if (!profile.trainingMode && pathname === '/training') router.replace('/');
  }, [profile, pathname]);
  return null;
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <View style={styles.outer}>
      <View style={Platform.OS === 'web' ? styles.web : styles.inner}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    backgroundColor: '#050506',
  },
  inner: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  web: {
    flex: 1,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    backgroundColor: colors.bg,
  },
  boot: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bootText: {
    color: colors.orange,
    fontWeight: '800',
    letterSpacing: 4,
  },
});

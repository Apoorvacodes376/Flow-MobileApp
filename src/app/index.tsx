import { useContext, useEffect, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { FontContext } from './_layout';
import { colors } from '../theme';

export default function SplashScreen() {
  const { loaded, error } = useContext(FontContext);
  const [fade] = useState(() => new Animated.Value(0));
  const router = useRouter();

  useEffect(() => {
    if (!loaded) {
      return;
    }

    const animation = Animated.sequence([
      Animated.delay(300),
      Animated.timing(fade, {
        toValue: 1,
        duration: 400,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]);
    const timeout = setTimeout(() => router.replace('/auth'), 2500);

    animation.start();

    return () => {
      clearTimeout(timeout);
      animation.stop();
    };
  }, [fade, loaded, router]);

  if (error) {
    return (
      <View style={styles.screen}>
        <Text style={styles.error}>Unable to load the app fonts. Restart the app to try again.</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      {loaded && (
        <View style={styles.content}>
          <Animated.Text style={[styles.brand, { opacity: fade }]}>
            Flōw
          </Animated.Text>
          <View style={styles.divider} />
          <Animated.Text style={[styles.tagline, { opacity: fade }]}>
            Your space to do more.
          </Animated.Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    alignItems: 'center',
    backgroundColor: colors.background,
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  content: {
    alignItems: 'center',
  },
  brand: {
    color: colors.accent,
    fontFamily: 'PlayfairDisplay_700Bold',
    fontSize: 48,
    letterSpacing: 2,
  },
  divider: {
    backgroundColor: colors.accent,
    height: 1,
    marginVertical: 12,
    width: 60,
  },
  tagline: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
  },
  error: {
    color: colors.destructive,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    textAlign: 'center',
  },
});

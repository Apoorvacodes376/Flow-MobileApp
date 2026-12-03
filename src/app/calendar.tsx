import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { signOut } from '@firebase/auth';
import DashboardPanel from '../components/DashboardPanel';
import { auth } from '../auth/firebase';
import { useAppData } from '../context/AppDataContext';
import { colors } from '../theme';

export default function CalendarScreen() {
  const [signOutMessage, setSignOutMessage] = useState('');
  const { firebaseUser, authReady } = useAppData();

  useEffect(() => {
    if (authReady && !firebaseUser) router.replace('/auth');
  }, [authReady, firebaseUser]);

  const handleSignOut = async () => {
    if (!auth) {
      router.replace('/auth');
      return;
    }

    try {
      await signOut(auth);
      router.replace('/auth');
    } catch (error) {
      setSignOutMessage(
        error instanceof Error ? error.message : 'Unable to sign out. Try again.',
      );
    }
  };

  if (!authReady || !firebaseUser) {
    return <View style={styles.screen} />;
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <DashboardPanel
        onClose={() => {
          if (router.canGoBack()) router.back();
          else router.replace('/home');
        }}
        onSignOut={() => void handleSignOut()}
        signOutMessage={signOutMessage}
        standalone
        visible
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
});

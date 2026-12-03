import { useContext, useEffect, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  exchangeCodeAsync,
  makeRedirectUri,
  ResponseType,
  useAuthRequest,
} from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Eye, EyeOff, Globe } from 'lucide-react-native';
import { FontContext } from './_layout';
import { auth, firebaseSetupMessage } from '../auth/firebase';
import { useToast } from '../context/ToastContext';
import { colors, radius, spacing } from '../theme';

WebBrowser.maybeCompleteAuthSession();

type AuthMode = 'signin' | 'create';

const googleClientId =
  Platform.OS === 'ios'
    ? process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
    : Platform.OS === 'android'
      ? process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID
      : process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

const googleDiscovery = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
};

function getErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = error.code;
    if (code === 'auth/email-already-in-use') {
      return 'An account already exists for this email address.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
      return 'The email address or password is incorrect.';
    }
    if (code === 'auth/weak-password') {
      return 'Choose a password with at least 6 characters.';
    }
    if (code === 'auth/invalid-email') {
      return 'Enter a valid email address.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many attempts. Wait a moment and try again.';
    }
    if (code === 'auth/network-request-failed') {
      return 'A network error interrupted sign-in. Check your connection.';
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return 'Authentication failed. Try again.';
}

type AuthFieldProps = {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (value: string) => void;
  autoComplete?: 'name' | 'email' | 'password' | 'new-password';
  autoCapitalize?: 'none' | 'words';
  keyboardType?: 'default' | 'email-address';
  secureTextEntry?: boolean;
};

function AuthField({
  label,
  placeholder,
  value,
  onChangeText,
  autoComplete,
  autoCapitalize = 'none',
  keyboardType = 'default',
  secureTextEntry = false,
}: AuthFieldProps) {
  const [focused, setFocused] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const isPassword = secureTextEntry;

  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={[styles.inputWrap, focused && styles.inputFocused]}>
        <TextInput
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete}
          keyboardType={keyboardType}
          onBlur={() => setFocused(false)}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          placeholder={placeholder}
          placeholderTextColor={colors.textSecondary}
          secureTextEntry={isPassword && !passwordVisible}
          style={styles.input}
          value={value}
        />
        {isPassword && (
          <Pressable
            accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
            accessibilityRole="button"
            onPress={() => setPasswordVisible((visible) => !visible)}
            style={styles.passwordToggle}
          >
            {passwordVisible ? (
              <EyeOff color={colors.accent} size={20} />
            ) : (
              <Eye color={colors.accent} size={20} />
            )}
          </Pressable>
        )}
      </View>
    </View>
  );
}

export default function AuthScreen() {
  const { loaded, error: fontError } = useContext(FontContext);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const showToast = useToast();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [fieldsFade] = useState(() => new Animated.Value(1));
  const redirectUri = makeRedirectUri({ scheme: 'flow-productivity' });
  const [googleRequest, googleResponse, promptGoogle] = useAuthRequest(
    {
      clientId: googleClientId ?? 'google-client-id-not-configured',
      redirectUri,
      responseType: ResponseType.Code,
      scopes: ['openid', 'email', 'profile'],
      usePKCE: true,
    },
    googleDiscovery,
  );

  useEffect(() => {
    if (
      googleResponse?.type !== 'success' ||
      !googleResponse.params.code ||
      !googleRequest?.codeVerifier
    ) {
      return;
    }

    const firebaseAuth = auth;
    if (!firebaseAuth) {
      return;
    }

    let active = true;
    const completeGoogleSignIn = async () => {
      try {
        const tokens = await exchangeCodeAsync(
          {
            clientId: googleClientId ?? '',
            code: googleResponse.params.code,
            extraParams: { code_verifier: googleRequest.codeVerifier ?? '' },
            redirectUri,
          },
          googleDiscovery,
        );
        if (!tokens.idToken) {
          throw new Error('Google did not return an ID token. Check your OAuth configuration.');
        }

        await signInWithCredential(
          firebaseAuth,
          GoogleAuthProvider.credential(tokens.idToken),
        );
        if (active) {
          showToast('Signed in with Google');
          router.replace('/home');
        }
      } catch (signInError) {
        if (active) {
          setMessage(getErrorMessage(signInError));
        }
      } finally {
        if (active) {
          submittingRef.current = false;
          setIsSubmitting(false);
        }
      }
    };

    void completeGoogleSignIn();

    return () => {
      active = false;
    };
  }, [googleRequest, googleResponse, redirectUri, router, showToast]);

  const changeMode = (nextMode: AuthMode) => {
    if (nextMode === mode) {
      return;
    }

    fieldsFade.setValue(0);
    setMode(nextMode);
    setMessage('');
    Animated.timing(fieldsFade, {
      toValue: 1,
      duration: 200,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };

  const handleContinue = async () => {
    if (submittingRef.current) return;
    setMessage('');
    if (!auth) {
      setMessage(firebaseSetupMessage ?? 'Firebase is not configured.');
      return;
    }

    const normalizedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setMessage('Enter a valid email address.');
      return;
    }
    if (mode === 'create' && !fullName.trim()) {
      setMessage('Enter your full name.');
      return;
    }
    if (password.length < 6) {
      setMessage('Enter a password with at least 6 characters.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      if (mode === 'create') {
        const credential = await createUserWithEmailAndPassword(
          auth,
          normalizedEmail,
          password,
        );
        try {
          await updateProfile(credential.user, { displayName: fullName.trim() });
        } catch (profileError) {
          showToast('Account created');
          router.replace({
            pathname: '/home',
            params: {
              notice: `Your account was created, but your name could not be saved: ${getErrorMessage(profileError)}`,
            },
          });
          return;
        }
      } else {
        await signInWithEmailAndPassword(auth, normalizedEmail, password);
      }
      showToast(mode === 'create' ? 'Account created' : 'Signed in');
      router.replace('/home');
    } catch (signInError) {
      setMessage(getErrorMessage(signInError));
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (submittingRef.current) return;
    setMessage('');
    if (!auth) {
      setMessage(firebaseSetupMessage ?? 'Firebase is not configured.');
      return;
    }
    if (Platform.OS === 'web') {
      submittingRef.current = true;
      setIsSubmitting(true);
      try {
        const provider = new GoogleAuthProvider();
        await signInWithPopup(auth, provider);
        showToast('Signed in with Google');
        router.replace('/home');
      } catch (signInError) {
        setMessage(getErrorMessage(signInError));
      } finally {
        submittingRef.current = false;
        setIsSubmitting(false);
      }
      return;
    }
    if (!googleClientId) {
      setMessage(`Add the Google OAuth client ID for ${Platform.OS} to your .env file.`);
      return;
    }
    if (!googleRequest) {
      setMessage('Google sign-in is still initializing. Try again in a moment.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const result = await promptGoogle();
      if (result.type !== 'success') {
        submittingRef.current = false;
        setIsSubmitting(false);
      }
      if (result.type === 'error') {
        setMessage(result.error?.message ?? 'Google sign-in could not be completed.');
      }
    } catch (signInError) {
      submittingRef.current = false;
      setIsSubmitting(false);
      setMessage(getErrorMessage(signInError));
    }
  };

  const feedbackMessage =
    message ||
    (googleResponse?.type === 'success' && !auth
      ? firebaseSetupMessage ?? 'Firebase is not configured.'
      : '');

  if (fontError) {
    return (
      <View style={styles.fontErrorScreen}>
        <Text style={styles.errorMessage}>Unable to load the app fonts. Restart the app to try again.</Text>
      </View>
    );
  }

  if (!loaded) {
    return <View style={styles.fontErrorScreen} />;
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.screen}
    >
      <StatusBar style="light" />
      <View style={[styles.brandHeader, { paddingTop: insets.top }]}>
        <View style={styles.brandLockup}>
          <Text style={styles.brand}>Flōw</Text>
          <Text style={styles.tagline}>Your space to do more.</Text>
        </View>
      </View>

      <View style={[styles.authCard, { paddingBottom: insets.bottom }]}>
        <ScrollView
          contentContainerStyle={styles.cardContent}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.heading}>Welcome</Text>
          <Text style={styles.subheading}>Sign in to continue</Text>

          <View style={styles.tabs}>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === 'signin' }}
              onPress={() => changeMode('signin')}
              style={({ pressed }) => [
                styles.tab,
                mode === 'signin' && styles.activeTab,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.tabText, mode === 'signin' && styles.activeTabText]}>
                Sign in
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === 'create' }}
              onPress={() => changeMode('create')}
              style={({ pressed }) => [
                styles.tab,
                mode === 'create' && styles.activeTab,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.tabText, mode === 'create' && styles.activeTabText]}>
                Create account
              </Text>
            </Pressable>
          </View>

          <Animated.View style={{ opacity: fieldsFade }}>
            {mode === 'create' && (
              <AuthField
                autoCapitalize="words"
                autoComplete="name"
                label="Full name"
                onChangeText={setFullName}
                placeholder="Your full name"
                value={fullName}
              />
            )}
            <AuthField
              autoComplete="email"
              keyboardType="email-address"
              label="Email address"
              onChangeText={setEmail}
              placeholder="you@example.com"
              value={email}
            />
            <AuthField
              autoComplete={mode === 'create' ? 'new-password' : 'password'}
              label="Password"
              onChangeText={setPassword}
              placeholder="Enter your password"
              secureTextEntry
              value={password}
            />
          </Animated.View>

          <Pressable
            accessibilityRole="button"
            disabled={isSubmitting}
            onPress={() => void handleContinue()}
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && !isSubmitting && styles.primaryButtonPressed,
              pressed && !isSubmitting && styles.pressed,
              isSubmitting && styles.disabledButton,
            ]}
          >
            <Text style={styles.primaryButtonText}>Continue</Text>
          </Pressable>

          <View style={styles.orDivider}>
            <View style={styles.dividerLine} />
            <Text style={styles.orText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          <Pressable
            accessibilityRole="button"
            disabled={isSubmitting}
            onPress={() => void handleGoogleSignIn()}
            style={({ pressed }) => [
              styles.googleButton,
              pressed && !isSubmitting && styles.pressed,
              isSubmitting && styles.disabledButton,
            ]}
          >
            <Globe color={colors.accent} size={20} />
            <Text style={styles.googleButtonText}>Continue with Google</Text>
          </Pressable>

          <Text style={styles.terms}>
            By continuing, you agree to our Terms and Privacy Policy.
          </Text>
          {feedbackMessage.length > 0 && (
            <Text accessibilityLiveRegion="polite" style={styles.errorMessage}>
              {feedbackMessage}
            </Text>
          )}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
  brandHeader: {
    alignItems: 'center',
    flex: 35,
    justifyContent: 'center',
  },
  brandLockup: {
    alignItems: 'center',
  },
  brand: {
    color: colors.accent,
    fontFamily: 'PlayfairDisplay_700Bold',
    fontSize: 36,
    letterSpacing: 0.3,
  },
  tagline: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    marginTop: spacing.xs,
  },
  authCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    flex: 65,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  cardContent: {
    flexGrow: 1,
    paddingBottom: spacing.sm,
  },
  heading: {
    color: colors.textPrimary,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 22,
    letterSpacing: 0.3,
    marginBottom: 4,
  },
  subheading: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    marginBottom: spacing.md,
  },
  tabs: {
    backgroundColor: colors.background,
    borderRadius: radius.card,
    flexDirection: 'row',
    marginBottom: spacing.sm,
    padding: 4,
  },
  tab: {
    alignItems: 'center',
    borderRadius: 12,
    flex: 1,
    height: 40,
    justifyContent: 'center',
  },
  activeTab: {
    backgroundColor: colors.accent,
  },
  tabText: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  activeTabText: {
    color: '#000000',
    fontFamily: 'Inter_600SemiBold',
  },
  field: {
    marginBottom: spacing.sm,
  },
  fieldLabel: {
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    marginBottom: spacing.xs,
  },
  inputWrap: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.control,
    borderWidth: 1,
    flexDirection: 'row',
    height: 48,
    paddingHorizontal: spacing.sm,
  },
  inputFocused: {
    borderColor: colors.accent,
  },
  input: {
    color: colors.textPrimary,
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    height: 48,
    paddingVertical: 0,
  },
  passwordToggle: {
    alignItems: 'center',
    height: 40,
    justifyContent: 'center',
    marginLeft: spacing.xs,
    width: 32,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: radius.control,
    height: 48,
    justifyContent: 'center',
    marginTop: spacing.xs,
    width: '100%',
  },
  primaryButtonPressed: {
    backgroundColor: colors.accentPressed,
  },
  primaryButtonText: {
    color: '#000000',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
  },
  disabledButton: {
    opacity: 0.65,
  },
  orDivider: {
    alignItems: 'center',
    flexDirection: 'row',
    marginVertical: 20,
  },
  dividerLine: {
    backgroundColor: colors.border,
    flex: 1,
    height: 1,
  },
  orText: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginHorizontal: spacing.sm,
  },
  googleButton: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.accent,
    borderRadius: radius.control,
    borderWidth: 1,
    flexDirection: 'row',
    height: 48,
    justifyContent: 'center',
    width: '100%',
  },
  googleButtonText: {
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    marginLeft: spacing.xs,
  },
  terms: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    marginTop: 'auto',
    paddingTop: spacing.md,
    textAlign: 'center',
  },
  errorMessage: {
    color: colors.destructive,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  pressed: {
    transform: [{ scale: 0.97 }],
  },
  fontErrorScreen: {
    alignItems: 'center',
    backgroundColor: colors.background,
    flex: 1,
    justifyContent: 'center',
    padding: spacing.md,
  },
});

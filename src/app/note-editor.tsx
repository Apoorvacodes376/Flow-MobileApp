import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, Pin } from 'lucide-react-native';
import {
  defaultNoteColor,
  noteColors,
  useAppData,
  type NoteColor,
  type NoteWorkspace,
} from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import { colors, spacing } from '../theme';

type SaveStatus = 'idle' | 'saving' | 'saved';

type EditorDraft = {
  sourceId: string | null;
  title: string;
  body: string;
  color: NoteColor;
  pinned: boolean;
};

type SaveSnapshot = Pick<EditorDraft, 'title' | 'body' | 'color' | 'pinned'>;

export default function NoteEditorScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    workspace?: string | string[];
    noteId?: string | string[];
  }>();
  const workspaceParam = Array.isArray(params.workspace)
    ? params.workspace[0]
    : params.workspace;
  const noteId = Array.isArray(params.noteId) ? params.noteId[0] : params.noteId;
  const workspace: NoteWorkspace =
    workspaceParam === 'Personal' ? 'Personal' : 'Study';
  const { firebaseUser, authReady, notes, loading, dataError, saveNote } =
    useAppData();
  const showToast = useToast();
  const [activeNoteId, setActiveNoteId] = useState(noteId ?? null);
  const activeNoteIdRef = useRef(noteId ?? null);
  const existingNote = notes.find((note) => note.id === activeNoteId);
  const [draft, setDraft] = useState<EditorDraft | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [actionError, setActionError] = useState('');
  const [screenFade] = useState(() => new Animated.Value(0));
  const savedStatusTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editRevision = useRef(0);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const sourceId = activeNoteId;
  const editorDraft =
    draft?.sourceId === sourceId
      ? draft
      : {
          sourceId,
          title: existingNote?.title ?? '',
          body: existingNote?.body ?? '',
          color: existingNote?.color ?? defaultNoteColor,
          pinned: existingNote?.pinned ?? false,
        };
  const { title, body, color, pinned } = editorDraft;
  const noteReady = !loading;
  const wordCount = body.trim() ? body.trim().split(/\s+/).length : 0;

  useEffect(() => {
    const requestedId = noteId ?? null;
    if (activeNoteIdRef.current === requestedId) return;
    activeNoteIdRef.current = requestedId;
    setActiveNoteId(requestedId);
    setDraft(null);
    setIsDirty(false);
    setSaveStatus('idle');
    setActionError('');
  }, [noteId]);

  useEffect(() => {
    if (!authReady) return;
    if (!firebaseUser) {
      router.replace('/auth');
      return;
    }

    const animation = Animated.timing(screenFade, {
      toValue: 1,
      duration: 300,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [authReady, firebaseUser, screenFade]);

  useEffect(
    () => () => {
      if (savedStatusTimeout.current) {
        clearTimeout(savedStatusTimeout.current);
      }
    },
    [],
  );

  const persistSnapshot = useCallback(
    (snapshot: SaveSnapshot) => {
      const request = saveQueue.current.then(async () => {
        const currentId = activeNoteIdRef.current;
        const firstBodyLine = snapshot.body
          .split(/\r?\n/)
          .find((line) => line.trim())
          ?.trim()
          .slice(0, 80);
        const savedId = await saveNote({
          ...(currentId ? { id: currentId } : {}),
          workspace,
          title: snapshot.title.trim() || firstBodyLine || 'Untitled note',
          body: snapshot.body,
          color: snapshot.color,
          pinned: snapshot.pinned,
        });
        if (!currentId) {
          activeNoteIdRef.current = savedId;
          setActiveNoteId(savedId);
          setDraft((current) =>
            current?.sourceId === null
              ? { ...current, sourceId: savedId }
              : current,
          );
        }
        return savedId;
      });
      saveQueue.current = request.then(
        () => undefined,
        () => undefined,
      );
      return request;
    },
    [saveNote, workspace],
  );

  const closeEditor = () => {
    if (isDirty) {
      const snapshot = { title, body, color, pinned };
      const isBlankNewNote =
        !activeNoteIdRef.current &&
        !snapshot.title.trim() &&
        !snapshot.body.trim() &&
        snapshot.color === defaultNoteColor &&
        !snapshot.pinned;
      if (!isBlankNewNote) {
        void persistSnapshot(snapshot).catch((error: unknown) => {
          showToast(
            error instanceof Error
              ? `Note was not saved: ${error.message}`
              : 'Note was not saved.',
          );
        });
      }
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(workspace === 'Study' ? '/study' : '/personal');
    }
  };

  const markDirty = () => {
    editRevision.current += 1;
    setIsDirty(true);
    setActionError('');
    setSaveStatus('idle');
    if (savedStatusTimeout.current) {
      clearTimeout(savedStatusTimeout.current);
      savedStatusTimeout.current = null;
    }
  };

  const updateDraft = (patch: Partial<SaveSnapshot>) => {
    setDraft({ ...editorDraft, ...patch });
    markDirty();
  };

  useEffect(() => {
    if (!isDirty) return;
    const snapshot = { title, body, color, pinned };
    const revision = editRevision.current;
    const timeout = setTimeout(() => {
      setSaveStatus('saving');
      void persistSnapshot(snapshot)
        .then(() => {
          if (editRevision.current !== revision) return;
          setIsDirty(false);
          setSaveStatus('saved');
          if (savedStatusTimeout.current) {
            clearTimeout(savedStatusTimeout.current);
          }
          savedStatusTimeout.current = setTimeout(() => {
            setSaveStatus('idle');
            savedStatusTimeout.current = null;
          }, 1000);
        })
        .catch((error: unknown) => {
          const message =
            error instanceof Error ? error.message : 'Unable to save the note.';
          if (editRevision.current === revision) {
            setSaveStatus('idle');
            setActionError(`Note was not saved: ${message}`);
          }
          showToast(`Note was not saved: ${message}`);
        });
    }, 1500);
    return () => clearTimeout(timeout);
  }, [
    body,
    color,
    isDirty,
    persistSnapshot,
    pinned,
    showToast,
    title,
  ]);

  if (!authReady || !firebaseUser) {
    return <View style={styles.screen} />;
  }

  const visibleError = actionError || dataError;
  const statusText =
    saveStatus === 'saving'
      ? 'Saving...'
      : saveStatus === 'saved'
        ? 'Saved'
        : '';

  return (
    <Animated.View style={[styles.screen, { opacity: screenFade }]}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.screen}
      >
        <View
          style={[
            styles.header,
            { paddingTop: insets.top, minHeight: 56 + insets.top },
          ]}
        >
          <Pressable
            accessibilityLabel="Back"
            accessibilityRole="button"
            onPress={closeEditor}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
          >
            <ChevronLeft color={colors.accent} size={24} />
          </Pressable>
          <Pressable
            accessibilityLabel={pinned ? 'Unpin note' : 'Pin note'}
            accessibilityRole="button"
            onPress={() => updateDraft({ pinned: !pinned })}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
          >
            <Pin
              color={pinned ? colors.accent : colors.textSecondary}
              size={22}
            />
          </Pressable>
        </View>

        <View style={styles.metadata}>
          <View style={styles.metadataDetails}>
            {statusText ? (
              <Text style={styles.metadataText}>{statusText}</Text>
            ) : null}
            <Text style={styles.metadataText}>
              {wordCount} {wordCount === 1 ? 'word' : 'words'}
            </Text>
          </View>
        </View>

        <View style={styles.colorTags}>
          {noteColors.map((noteColor) => {
            const selected = noteColor === color;
            return (
              <Pressable
                accessibilityLabel={`Set note color ${noteColor}`}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                key={noteColor}
                onPress={() => updateDraft({ color: noteColor })}
                style={({ pressed }) => [
                  styles.colorTagButton,
                  pressed && styles.pressed,
                ]}
              >
                <View
                  style={[
                    styles.colorDot,
                    { backgroundColor: noteColor },
                    selected && styles.colorDotSelected,
                  ]}
                />
              </Pressable>
            );
          })}
        </View>

        <TextInput
          accessibilityLabel="Note body"
          editable={noteReady}
          multiline
          onChangeText={(value) => updateDraft({ body: value })}
          placeholder="Start writing..."
          placeholderTextColor={colors.textSecondary}
          style={styles.bodyInput}
          textAlignVertical="top"
          value={body}
        />

        {visibleError ? (
          <Text accessibilityLiveRegion="polite" style={styles.errorText}>
            {visibleError}
          </Text>
        ) : null}
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
  },
  headerButton: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  metadata: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  metadataDetails: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  metadataText: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },
  colorTags: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  colorTagButton: {
    alignItems: 'center',
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  colorDot: {
    borderColor: 'transparent',
    borderRadius: 11,
    borderWidth: 2,
    height: 22,
    width: 22,
  },
  colorDotSelected: {
    borderColor: colors.accent,
  },
  bodyInput: {
    backgroundColor: colors.background,
    color: colors.textPrimary,
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    lineHeight: 24,
    padding: 16,
  },
  errorText: {
    color: colors.destructive,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  pressed: {
    transform: [{ scale: 0.97 }],
  },
});

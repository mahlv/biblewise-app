import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { requireOptionalNativeModule } from 'expo';
import { router } from 'expo-router';
import { useQuery } from 'convex/react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../convex/_generated/api';
import { BibleSearchBar } from './BibleSearchBar';
import { BibleTopBar } from './BibleTopBar';
import { BookPickerSheet } from './BookPickerSheet';
import { ChapterNavigation } from './ChapterNavigation';
import { QuickReferenceChips } from './QuickReferenceChips';
import { QuoteShareSheet } from './QuoteShareSheet';
import { ThemePickerSheet } from './ThemePickerSheet';
import { VerseList } from './VerseList';
import { VerseSelectionToolbar } from './VerseSelectionToolbar';
import { VersionPickerSheet } from './VersionPickerSheet';
import { DEFAULT_THEME_ID, getTheme } from '../constants/bibleThemes';
import { useBible } from '../hooks/useBible';
import { useOnboarding } from '../hooks/useOnboarding';
import { usePlan } from '../hooks/usePlan';
import { useQuoteStyle } from '../hooks/useQuoteStyle';
import { readHighlights, saveHighlights, type VerseHighlights } from '../lib/biblePreferences';
import { useToast } from '../hooks/useToast';
import { clampPosition, getAdjacentChapter, loadVersion, parseReference } from '../lib/bibleLoader';
import { haptics } from '../lib/haptics';
import { formatQuoteDate } from '../lib/quoteStyle';
import { buildVerseArt } from '../lib/verseShare';
import { colors, fonts, radius, spacing } from '../theme/tokens';
import type { ReadingPosition } from '../types/bible';

type Sheet = 'version' | 'book' | 'theme' | 'share' | null;

interface Props {
  /**
   * Shown on top of the recorder: nothing here may navigate away from the recording, so the
   * notification bell is hidden and premium themes do not open the paywall.
   */
  duringRecording?: boolean;
}

/** The Bible reader: the Bible tab, and the reader opened while a sermon is being recorded. */
export function BibleReader({ duringRecording = false }: Props) {
  const { ready, versions, versionCode, theme: savedTheme, position, loadingVersionCode, setVersionCode, setThemeId, setPosition } = useBible();
  const toast = useToast();
  const { t } = useTranslation();
  const { anonymousId } = useOnboarding();
  const { isPremium, loaded: planLoaded } = usePlan();
  // A saved premium theme only shows while the subscription is active (e.g. it lapses after it expires).
  const theme = savedTheme.isPremium && planLoaded && !isPremium ? getTheme(DEFAULT_THEME_ID) : savedTheme;
  const unreadNotifications = useQuery(api.notifications.getUnreadCount, anonymousId ? { anonymousId } : 'skip') ?? 0;

  const [sheet, setSheet] = useState<Sheet>(null);
  const [query, setQuery] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedVerse, setSelectedVerse] = useState<number | null>(null);

  const [highlights, setHighlights] = useState<VerseHighlights>({});
  // Look of the shareable verse art, shared with Home and the diary.
  const [quoteStyle, changeQuoteStyle] = useQuoteStyle();

  useEffect(() => {
    readHighlights().then(setHighlights);
  }, []);

  const scrollRef = useRef<ScrollView>(null);
  const verseOffsets = useRef(new Map<number, number>());
  const cardY = useRef(0);
  const [pendingScrollVerse, setPendingScrollVerse] = useState<number | null>(null);

  const version = useMemo(() => loadVersion(versionCode), [versionCode]);
  const safePosition = useMemo(() => clampPosition(version.code, position), [version.code, position]);
  const book = version.books[safePosition.bookId];
  const chapter = book?.chapters[safePosition.chapter - 1];

  const previous = getAdjacentChapter(version.code, safePosition, 'previous');
  const next = getAdjacentChapter(version.code, safePosition, 'next');
  const nextBook = next ? version.books[next.bookId] : undefined;

  const goTo = useCallback(
    (target: ReadingPosition, verse?: number) => {
      verseOffsets.current.clear();
      setPosition(target);
      setSelectedVerse(verse ?? null);
      setPendingScrollVerse(verse ?? null);
      if (!verse) scrollRef.current?.scrollTo({ y: 0, animated: false });
    },
    [setPosition],
  );

  // Scroll to a searched verse once its layout is known.
  useEffect(() => {
    if (pendingScrollVerse === null) return;
    const timer = setTimeout(() => {
      const y = verseOffsets.current.get(pendingScrollVerse);
      if (y !== undefined) scrollRef.current?.scrollTo({ y: Math.max(cardY.current + y - 120, 0), animated: true });
      setPendingScrollVerse(null);
    }, 150);
    return () => clearTimeout(timer);
  }, [pendingScrollVerse, safePosition]);

  // Examples use book names of the open version, since that is what the search understands best.
  const sampleBook = (id: number) => version.books[id]?.name ?? version.books[0]?.name ?? '';
  const exampleVerse = `${sampleBook(42)} 3:16`;
  const exampleChapter = `${sampleBook(0)} 1`;

  const search = (text: string) => {
    const parsed = parseReference(text, version.code);
    if (!parsed) {
      setSearchError(t('bible.search.notFound', { first: exampleVerse, second: exampleChapter }));
      return;
    }
    if (parsed.bookMissing) {
      setSearchError(t('bible.search.bookMissing'));
      return;
    }
    setSearchError(null);
    setQuery('');
    goTo({ bookId: parsed.bookId, chapter: parsed.chapter }, parsed.verse);
  };

  const verseText = (): string | null => {
    const verse = chapter?.verses.find((item) => item.number === selectedVerse);
    if (!verse || !book) return null;
    return `"${verse.text}"\n${book.name} ${safePosition.chapter}:${verse.number} (${version.label})`;
  };

  const handleCopy = async () => {
    const text = verseText();
    if (!text) return;
    // Builds made before expo-clipboard was added lack the native module.
    if (!requireOptionalNativeModule('ExpoClipboard')) {
      toast(t('bible.toast.copyNeedsUpdate'));
      return;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Clipboard = require('expo-clipboard') as typeof import('expo-clipboard');
      await Clipboard.setStringAsync(text);
      haptics.success();
      toast(t('bible.toast.copied'));
    } catch {
      toast(t('bible.toast.copyFailed'));
    }
  };

  const chapterKey = `${safePosition.bookId}:${safePosition.chapter}`;
  const highlightedVerses = highlights[chapterKey] ?? [];

  const handleHighlight = () => {
    if (selectedVerse === null) return;
    const already = highlightedVerses.includes(selectedVerse);
    const updated = already ? highlightedVerses.filter((verse) => verse !== selectedVerse) : [...highlightedVerses, selectedVerse];
    const next = { ...highlights, [chapterKey]: updated };
    if (updated.length === 0) delete next[chapterKey];
    setHighlights(next);
    void saveHighlights(next);
    toast(already ? t('bible.toast.highlightRemoved') : t('bible.toast.highlighted'));
  };

  // Sharing opens the art editor (free for every plan): the image carries the app name and site.
  const selectedVerseData = chapter?.verses.find((item) => item.number === selectedVerse);
  const verseArt =
    book && chapter && selectedVerseData
      ? buildVerseArt({
          bookName: book.name,
          chapter: safePosition.chapter,
          verse: selectedVerseData.number,
          text: selectedVerseData.text,
          versionLabel: version.label,
        })
      : null;
  const handleShare = () => {
    if (verseArt) setSheet('share');
  };

  if (!ready || !book || !chapter) return <View style={[styles.screen, { backgroundColor: theme.background }]} />;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]} edges={duringRecording ? [] : ['top']}>
      <View style={styles.fixed}>
        <BibleTopBar
          versionLabel={version.label}
          bookLabel={`${book.id + 1} - ${book.name}`}
          onPressVersion={() => setSheet('version')}
          onPressBook={() => setSheet('book')}
          unreadCount={unreadNotifications}
          onPressNotifications={duringRecording ? undefined : () => router.push('/notifications')}
          onPressTheme={() => setSheet('theme')}
        />
        <BibleSearchBar
          value={query}
          placeholder={t('bible.search.placeholder', { example: exampleVerse })}
          onChangeText={(text) => {
            setQuery(text);
            setSearchError(null);
          }}
          onSubmit={() => search(query)}
          onPressMic={() => toast(t('bible.search.voiceSoon'))}
        />
        {searchError ? <Text style={styles.error}>{searchError}</Text> : null}
        <QuickReferenceChips versionCode={version.code} onSelect={goTo} />
      </View>

      <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View
          style={[styles.card, { backgroundColor: theme.cardBackground }]}
          onLayout={(event) => {
            cardY.current = event.nativeEvent.layout.y;
          }}
        >
          <Text style={[styles.testament, { color: theme.text }]}>
            {book.testament === 'AT' ? t('bible.testament.old') : t('bible.testament.new')}
          </Text>
          <Text style={[styles.title, { color: theme.accent }]} accessibilityRole="header">
            {book.name} {safePosition.chapter}
          </Text>
          {chapter.subtitle ? <Text style={[styles.subtitle, { color: theme.text }]}>{chapter.subtitle}</Text> : null}

          {selectedVerse !== null ? (
            <View style={styles.toolbar}>
              <VerseSelectionToolbar
                verse={selectedVerse}
                onCopy={handleCopy}
                onHighlight={handleHighlight}
                onNote={() => toast(t('bible.toast.notesSoon'))}
                onShare={handleShare}
              />
            </View>
          ) : null}

          <VerseList
            verses={chapter.verses}
            theme={theme}
            selectedVerse={selectedVerse}
            highlightedVerses={highlightedVerses}
            rtl={version.direction === 'rtl'}
            onToggleVerse={(verse) => setSelectedVerse((current) => (current === verse ? null : verse))}
            onVerseLayout={(verse, y) => verseOffsets.current.set(verse, y)}
          />

          <ChapterNavigation
            accent={theme.accent}
            previousLabel={previous ? (previous.bookId === book.id ? t('bible.nav.previousChapter') : t('bible.nav.previousBook')) : null}
            nextLabel={next && nextBook ? `${nextBook.name} ${next.chapter}` : null}
            onPrevious={() => previous && goTo(previous)}
            onNext={() => next && goTo(next)}
          />
        </View>
      </ScrollView>

      <VersionPickerSheet
        visible={sheet === 'version'}
        versions={versions}
        selectedCode={version.code}
        loadingCode={loadingVersionCode}
        onSelect={async (code) => {
          const applied = await setVersionCode(code);
          if (!applied) toast(t('bible.toast.versionFailed'));
          return applied;
        }}
        onClose={() => setSheet(null)}
      />
      <BookPickerSheet
        visible={sheet === 'book'}
        books={version.books}
        position={safePosition}
        onSelect={(target) => goTo(target)}
        onClose={() => setSheet(null)}
      />
      <ThemePickerSheet
        visible={sheet === 'theme'}
        appliedThemeId={theme.id}
        isPremium={isPremium}
        onApply={setThemeId}
        // The sheet is a Modal: let it finish closing before the paywall is presented.
        onRequestPaywall={() => {
          if (duringRecording) toast(t('recording.themesAfterRecording'));
          else setTimeout(() => router.push('/paywall'), 300);
        }}
        onClose={() => setSheet(null)}
      />
      {verseArt ? (
        <QuoteShareSheet
          visible={sheet === 'share'}
          onClose={() => setSheet(null)}
          quote={verseArt.quote}
          attribution={verseArt.attribution}
          dateLabel={formatQuoteDate()}
          style={quoteStyle}
          onChangeStyle={changeQuoteStyle}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fixed: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.sm, gap: spacing.md },
  error: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.primary },
  // Extra bottom padding keeps the last line clear of the tab bar and the mic button.
  scroll: { paddingHorizontal: spacing.lg, paddingBottom: 140 },
  card: {
    borderRadius: radius.xl,
    padding: spacing.xl,
    shadowColor: colors.primary,
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  testament: { textAlign: 'center', fontFamily: fonts.bodyMedium, fontSize: 11, letterSpacing: 2, opacity: 0.7 },
  title: { textAlign: 'center', fontFamily: fonts.titleSemiBold, fontSize: 34, marginTop: 4 },
  subtitle: { textAlign: 'center', fontFamily: fonts.verseItalic, fontSize: 15, marginTop: 2, opacity: 0.8 },
  toolbar: { marginVertical: spacing.md },
});

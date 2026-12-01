import { buildVerseArt } from '../lib/verseShare';

describe('verse art', () => {
  it('builds the quote and a reference that names the Bible version', () => {
    expect(
      buildVerseArt({ bookName: 'John', chapter: 3, verse: 16, text: '  For God so loved the world.  ', versionLabel: 'KJV' }),
    ).toEqual({ quote: 'For God so loved the world.', attribution: 'John 3:16 (KJV)' });
  });

  it('keeps the book name of the open version, whatever the app language', () => {
    expect(buildVerseArt({ bookName: 'João', chapter: 3, verse: 16, text: 'Porque Deus amou o mundo.', versionLabel: 'TB-PT' }).attribution).toBe(
      'João 3:16 (TB-PT)',
    );
  });
});

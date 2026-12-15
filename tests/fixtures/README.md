# Phase 4.1 test fixtures

These are **representative fixtures**, not genuine platform exports.

- `goodreads-representative.csv`, `goodreads-representative-updated.csv`: built from the commonly documented Goodreads export columns (Book Id … Owned Copies). Spreadsheet-wrapped ISBNs (`="…"`), YYYY/MM/DD dates, 0 = unrated, custom exclusive shelves, Read Count rereads. The "updated" copy changes one rating, to test repeat imports.
- `storygraph-representative.csv`: built from StoryGraph export columns seen in public issue trackers (Title, Authors, Contributors, ISBN/UID, Format, Read Status, Date Added, Last Date Read, Dates Read, Read Count, Moods, Pace, character questions, Star Rating, Review, Content Warnings, Tags, Owned?). The exact format of "Dates Read" in current exports is an assumption (`YYYY/MM/DD-YYYY/MM/DD`, comma-separated).
- `generic-unfamiliar.csv`: semicolon-delimited, unfamiliar column names, day/month/year dates, a 10-point rating.
- `difficult-formatting.csv`: BOM, CRLF, shuffled columns, an unknown column, commas and quotes in titles, Unicode names, multiline values, a formula-like title, HTML in title and author, raw and quoted `="…"` ISBNs.

All books are fictional except *Project Hail Mary* (Andy Weir), whose page count is deliberately left blank so lookup can fill it.

`openlibrary/` holds real Open Library responses recorded on 14 December 2026 from a normal browser, trimmed to the fields the app reads. Tests serve them in place of the network; queries that weren't recorded are answered as "not found". Cover image bytes in tests are a generated placeholder, not Open Library's image.

## Library recap fixtures (Phase 4.2)

- `fixture-37.json`, `fixture-37-updated.json`, `fixture-37-covers.json`: Bookmarked. library backups holding fictional Books A–M by "Fixture Author" names, used to check the automatic recap. `-covers` carries generated placeholder cover images.
- `fixture-audio-only.json`: a fictional audiobook-only library.

None of these files is anyone's real reading data.

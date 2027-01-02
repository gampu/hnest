# Testing HNest

## Automated browser tests

Use Node.js 22.12 or newer and an installed Chrome or Brave browser.
Run the commands below from the repository root.
Each suite loads a temporary copy of HNest in a fresh browser profile.
Comment tests omit the background worker and use local HN fixtures.
Analytics tests point the background worker at a local HTTP server and
block external DNS resolution. Neither suite needs an HN account or
contacts the live counter.

```sh
npm ci
npm test
BROWSER=/usr/bin/brave-browser npm test
```

The default browser is `/usr/bin/google-chrome`. Set `BROWSER` to the path
of another executable as needed. The extension runs without Node or Puppeteer.

### What the browser tests cover

[Comment tests](comments.test.mjs) use [sample HN pages](fixtures.mjs) to
reproduce situations that can be hard to find on a live discussion.

- **Thread navigation.** Check guide alignment, nested reply counts, and
  branches that HN has already collapsed. Exercise deep threads on narrow
  screens and check that hiding navigation links leaves other actions intact.
- **Comment identity and permissions.** Check OP and You badges, including
  comment permalinks without a story byline. Exercise deleted and dead
  comments and cases where HN omits Reply, Downvote, Edit, or Delete.
- **Comment actions.** Vote and undo, open inline forms, cancel edits, and
  recover drafts after failed saves or expired sessions. Check the reading
  position after replies and deletions.
- **Accessibility.** Inspect button names and expanded states in the
  browser’s accessibility tree. Check that collapsed replies leave the tree
  and that focus stays on the toggle when a thread reopens.

[Analytics tests](analytics.test.mjs) check which requests the extension
sends on install, reload, update, and removal. They also cover direct visits
to the uninstall page, refreshes, and lost responses.

## Analytics Worker tests

Use Node.js 24 and run these commands from the repository root.
Miniflare runs the Worker with an isolated local D1 database.
The tests require no Cloudflare credentials.

```sh
cd worker
npm ci --ignore-scripts
npm test
```

[Worker tests](../worker/tests/analytics.test.mjs) check daily totals,
concurrent updates, UTC date boundaries, rejected requests, and failed
database writes.

## GitHub Actions

[HNest CI](https://github.com/gampu/hnest/actions/workflows/ci.yml) runs
the Chrome, Brave, and Worker tests in parallel for pull requests
targeting `main` and pushes to `main`.

After all three jobs pass on a push, the workflow uploads `hnest.zip` under
**Artifacts** on the run page. Sign in to GitHub to download it. Extract
the ZIP and select the extracted folder with **Load unpacked**. The archive
includes the extension, license and privacy policy.

## Manual checks on Hacker News

Use a live discussion to check how HNest works with HN’s current markup,
your account permissions, and your browser settings. Posting, voting,
editing, and deleting affect your real account.

- Follow two sibling replies back to their parent. Collapse one branch,
  reopen it, and check guide alignment at different zoom levels.
- Check that OP and You badges are readable and that no stray separators
  appear where HNest hides root, parent, prev, and next.
- Open a timestamp link. Verify it leads to the intended comment and that
  the parent author doesn’t automatically get an OP badge.
- With a screen reader, focus a thread toggle and press Enter twice.
  Listen for the action and author. Check that you can navigate the replies
  only while the thread is expanded.
- While signed out, check that Reply follows HN’s login flow. While signed
  in, open Reply, cancel it, and verify focus returns to the link.
- On your own editable comment, change the draft and click Cancel. Confirm
  that HNest asks before discarding changes and preserves the original text.
- If you save an edit, check that only the intended comment changes and
  that the discussion URL and collapsed branches stay the same.
- Open Delete and check that Cancel has focus. Press Enter and verify that
  the comment remains visible.

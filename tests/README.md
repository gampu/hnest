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

## Analytics Worker tests

Use Node.js 24 and run these commands from the repository root.
Miniflare runs the Worker with an isolated local D1 database.
The tests require no Cloudflare credentials.

```sh
cd worker
npm ci --ignore-scripts
npm test
```

## GitHub Actions

[HNest CI](https://github.com/gampu/hnest/actions/workflows/ci.yml) runs
the Chrome, Brave, and Worker tests in parallel for pull requests
targeting `main` and pushes to `main`.

After all three jobs pass on a push, the workflow uploads `hnest.zip` under
**Artifacts** on the run page. Sign in to GitHub to download it. Extract
the ZIP and select the extracted folder with **Load unpacked**. The archive
includes the extension, license and privacy policy.

## Manual test checklist

- Follow two sibling replies back to their shared parent.
- Collapse a nested branch and verify that the next sibling remains visible.
- Reopen the branch and check that lines realign after resizing the window.
- Check that root, parent, prev and next are hidden without stray separators.
- Verify that voting, reply links and comment permalinks remain accessible.
- Check that a signed-in reply opens under the intended comment and Cancel
  restores the link. Signed-out users should still see HN's normal login flow.
- Check that Edit opens the original text and Cancel leaves it unchanged.
- Save a formatted edit and verify the discussion URL and collapsed branches
  stay unchanged. If saving fails, check that the draft remains editable.
- Check that opening Delete focuses Cancel and cancelling preserves the comment.

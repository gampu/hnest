# HNest — Better Hacker News Discussions

*Follow the conversation.*

HNest is an open-source extension for Chrome and Brave. Click a thread line
to collapse a branch, trace replies back to their parent, and reply or edit
without leaving the discussion page.

HNest is an independent project unaffiliated with Hacker News or Y Combinator.

## Try it locally

1. Open `chrome://extensions` or `brave://extensions` and turn on Developer mode.
2. Choose **Load unpacked** and select the folder containing this README and manifest.json.
3. Open or refresh a Hacker News discussion with nested replies.

Hover over a line to highlight its branch. Click the line or **⊖** to
collapse the comment and its replies. Click **⊕** to reopen it. The count
includes all replies on this page, even those inside collapsed branches.
Use the arrows beside **Reply** to vote. An orange up arrow or blue down
arrow indicates a vote you can undo by clicking it again. Undo your current
vote before switching direction. Only actions offered by HN are shown.

An orange **OP** badge marks comments by the story submitter. The submitter
may be different from the author of the linked article.

Use Tab to focus a toggle, then Enter or Space to collapse or expand.
Nested branches keep their own collapsed state when you reopen a parent.

Your own comments have a blue **You** badge and show the score after the
timestamp. When signed in, use the actions beneath each comment.

- **Reply** opens a draft beneath the comment. After posting, the extension
  keeps the parent in place when possible and brings your reply into view.
- **Edit** loads your original text, including its formatting. Saving
  updates the comment in place without leaving the discussion.
- **Delete** asks for confirmation with **Cancel** focused by default.
  After deletion, the discussion returns to your reading position.

HN limits when comments can be edited or deleted. Only one inline form
can be open at a time. Drafts survive collapsing a thread but not a reload.
Ctrl-click or Cmd-click an action link to open HN's regular page in a new tab.

After editing the files, reload the extension on the extensions page, then
refresh the discussion. No build step is required.

## Scope

The content script runs on Hacker News item pages. It uses the comment rows
already on the page and delegates collapsing and voting to HN. Opening an
inline form requests it from HN. Edits follow HN's redirect in the background.
Replies and deletions use normal form navigation. To restore your position
after a reply or deletion, the extension briefly saves comment IDs, the discussion query,
a timestamp and the scroll offset in the tab's session storage. It does not
store drafts or send data to third parties.

## Automated browser tests

Use Node.js 22.12 or newer and an installed Chrome or Brave browser.
The test suite loads the unpacked extension in a temporary browser profile.
It intercepts HN requests with local fixtures and blocks DNS resolution for
news.ycombinator.com. No HN account is needed.

```sh
npm ci
npm test
BROWSER=/usr/bin/brave-browser npm test
```

The default browser is `/usr/bin/google-chrome`. Set `BROWSER` to the path
of another executable as needed. Only the tests require Node and Puppeteer.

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

## License

[MIT](LICENSE)

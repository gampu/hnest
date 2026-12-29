# HN Threads

Follow conversations on Hacker News with clickable thread lines.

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

- **Reply** opens a draft beneath the comment.
- **Edit** loads your original text, including its formatting.
- **Delete** asks for confirmation with **Cancel** focused by default.

HN limits when comments can be edited or deleted. Only one inline form
can be open at a time. Drafts survive collapsing a thread but not a reload.
Ctrl-click or Cmd-click an action link to open HN's regular page in a new tab.

After editing the files, reload the extension on the extensions page, then
refresh the discussion. No build step is required.

## Scope

The content script runs on Hacker News item pages. It uses the comment rows
already on the page and delegates collapsing and voting to HN. Opening an
inline form requests it from HN. Submitting uses HN's normal form handler,
which can reload the discussion. The extension does not store
drafts or send data to third parties.

## Test checklist

- Follow two sibling replies back to their shared parent.
- Collapse a nested branch and verify that the next sibling remains visible.
- Reopen the branch and check that lines realign after resizing the window.
- Check that root, parent, prev and next are hidden without stray separators.
- Verify that voting, reply links and comment permalinks remain accessible.
- Check that a signed-in reply opens under the intended comment and Cancel
  restores the link. Signed-out users should still see HN's normal login flow.
- Check that Edit opens the original text and Cancel leaves it unchanged.
- Check that opening Delete focuses Cancel and cancelling preserves the comment.

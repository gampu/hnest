# HN Threads

Follow conversations on Hacker News with clickable thread lines.

## Try it locally

1. Open `chrome://extensions` or `brave://extensions` and turn on Developer mode.
2. Choose **Load unpacked** and select the folder containing this README and manifest.json.
3. Open or refresh a Hacker News discussion with nested replies.

Hover over a line to highlight its branch. Click the line or **⊖** to
collapse the comment and its replies. Click **⊕** to reopen it. The count
includes all replies on this page, even those inside collapsed branches.
The vote arrow is a separate control.

An orange **OP** badge marks comments by the story submitter. The submitter
may be different from the author of the linked article.

Use Tab to focus a toggle, then Enter or Space to collapse or expand.
Nested branches keep their own collapsed state when you reopen a parent.

After editing the files, reload the extension on the extensions page, then
refresh the discussion. No build step is required.

## Scope

The content script runs on Hacker News item pages. It uses the comment rows
already on the page and delegates collapsing to HN. It makes no network
requests and stores no data of its own.

## Test checklist

- Follow two sibling replies back to their shared parent.
- Collapse a nested branch and verify that the next sibling remains visible.
- Reopen the branch and check that lines realign after resizing the window.
- Check that root, parent, prev and next are hidden without stray separators.
- Verify that voting, reply links and comment permalinks remain accessible.

# <img src="icons/hnest-48.png" width="36" height="36" alt=""> HNest

*Follow the conversation.*

HNest is a Chrome and Brave extension that makes it easier to follow long
[Hacker News](https://news.ycombinator.com/) discussions. Trace a reply back
to its parent, fold away a branch you've finished reading, or write a reply
right under the comment.

## See the difference

Who is **pinecone** replying to in this sample discussion? Follow the orange
line back to **mapfold** at the top. The blue **You** badge marks your own
reply at the bottom.

| Hacker News | With HNest |
| --- | --- |
| ![Sample discussion with six comments and four levels of indentation](docs/before.png) | ![HNest highlights mapfold’s thread and shows Reply, Edit and Delete under your comment](docs/after.png) |

## Install HNest

HNest counts installs and uninstalls. Removing the extension opens a
thank-you page that records the uninstall. To skip both counts and the
page, remove the `background` and `host_permissions` entries from
`manifest.json` before loading the folder.
See [how the counter works](PRIVACY.md#install-and-uninstall-counts).

1. [Download the ZIP](https://github.com/gampu/hnest/archive/refs/heads/main.zip)
   and unzip it somewhere you can leave the folder. You can also clone this repository.
2. Open `chrome://extensions` in Chrome or `brave://extensions` in Brave.
3. Turn on **Developer mode**, click **Load unpacked**, and select the
   folder that contains `manifest.json`.
4. Open a Hacker News discussion or refresh one you already have open.

There's no build step. You can start reading without signing in.

## Find your place

- **Hover over a line** to highlight a branch. Click the line or **⊖** to
  collapse it. Click **⊕** to reopen it. Any branches you folded inside it
  stay folded.
- **Check the reply count** on a collapsed comment. It includes all nested
  replies on the current page.
- **Look for OP** to find the person who submitted the story. **You** marks
  your own comments when you're signed in.
- **Click a timestamp** to open a comment and its replies on their own page.
  Copy the link to share that part of the discussion.

You can also use Tab to focus a thread toggle and Enter or Space to activate it.

## Join the conversation

Sign in to Hacker News to vote and comment. HNest shows the actions HN makes
available for each comment. If HN hasn't offered a reply link or a downvote
arrow, you won't see one in HNest either.

Click **Reply** to write beneath a comment. Here, the first branch is folded
away so you can see pinecone’s comment while you type.

<img src="docs/reply.png" width="630" alt="Inline reply to pinecone with the upvote highlighted and two replies collapsed under fernpath">

After you post, HNest brings your reply into view and keeps the parent in
place when it fits.

- **Edit** lets you change your original text, including its formatting.
  Saving updates the comment in place. If HNest can't confirm the save,
  it keeps your draft open.
- **Delete** asks you to confirm, then returns you to your reading position.
- **Vote** with the arrows beside Reply. Click the highlighted arrow to undo
  your vote before voting the other way.

| Edit your comment | Confirm deletion |
| --- | --- |
| ![An edited question with Cancel and Save changes buttons](docs/edit.png) | ![Delete confirmation with Cancel and Delete comment buttons](docs/delete.png) |

You can have one inline draft open at a time. Collapsing a branch keeps your
draft, but **refreshing the page clears it**. To use HN's own form in a new
tab, Ctrl-click or Cmd-click the action link.

## Privacy

HNest sends your votes and submitted comments directly to Hacker News.
It keeps your reading position in the tab’s session storage after a reply
or deletion. The counters receive no HN activity or account details.
HNest doesn’t track your browsing or show ads.

Read the [privacy policy](PRIVACY.md) for details.

## Contributing

Found a thread that's hard to follow? [Open an issue](https://github.com/gampu/hnest/issues)
with the discussion link, your browser, and what you expected to happen.

To try a change, load your clone using the steps above. After editing the
files, reload HNest on the extensions page and refresh the discussion.
The [testing guide](tests/README.md) covers automated tests and manual checks.

## License

[MIT](LICENSE). HNest is an independent project unaffiliated with Hacker News
or Y Combinator.

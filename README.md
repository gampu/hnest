# <img src="icons/hnest-48.png" width="36" height="36" alt=""> HNest

*Follow the conversation.*

HNest is a Chrome and Brave extension that makes it easier to follow long
[Hacker News](https://news.ycombinator.com/) discussions. Trace a reply back
to its parent, fold away a branch you've finished reading, or write a reply
right under the comment.

## Video

https://github.com/user-attachments/assets/e6ee1b2c-ec5d-4d7c-aac5-a9aa0b55ac54

## Install HNest

1. [Download hnest.zip](https://github.com/gampu/hnest/releases/latest/download/hnest.zip)
   and extract it to a folder you’ll keep on your computer.
2. Open `chrome://extensions` in Chrome or `brave://extensions` in Brave.
3. Turn on **Developer mode**, click **Load unpacked**, and select the
   extracted folder from step 1.
4. Open a Hacker News discussion or refresh one you already have open.

There's no build step. You can start reading without signing in.

HNest counts installs and uninstalls. Removing the extension opens a
thank-you page that records the uninstall. To skip both counts and the
page, remove the `background` and `host_permissions` entries from
`manifest.json` before loading the folder.
See [how the counter works](PRIVACY.md#install-and-uninstall-counts).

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

[MIT](LICENSE).

HNest is an independent project unaffiliated with Hacker News
or Y Combinator.

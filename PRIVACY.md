# HNest privacy policy

Last updated January 1, 2027

HNest changes how [Hacker News](https://news.ycombinator.com/) discussions
look and counts installs and uninstalls. We don’t track your browsing, show
ads, or sell your data.

## Install and uninstall counts

When your browser reports a fresh installation, HNest sends one empty HTTPS
POST to `hnest-analytics.marcus-aurelius.workers.dev/install`. The extension
requests access to that host for this purpose. Reinstalling can count again.
Updates and reloads don’t trigger a count.

When you remove HNest, the browser opens a thank-you page on the same
host at `/uninstall#removed`. The page sends an empty POST to `/uninstall`.
It saves a flag in the tab’s session storage to avoid counting refreshes.
If the page fails to load or session storage is unavailable, the removal
can go uncounted. Upgrading from an older version also enables this page.

Neither POST includes cookies, HN account details, discussion content,
or an HNest-generated identifier. Cloudflare processes network metadata such
as your IP address and browser headers. Our Worker has logging disabled
and stores only daily aggregate counts by UTC date in Cloudflare D1.
It keeps no individual event records.

To opt out before installing, remove the `background` and `host_permissions`
entries from `manifest.json` before loading the unpacked extension.

## What HNest reads

HNest reads comments, usernames, timestamps, and the links and controls
on the page. It uses this information to draw thread guides, count replies,
mark the story submitter and your own comments, and show available actions.

## What goes to Hacker News

HNest uses your browser’s existing Hacker News session. It doesn’t ask for
your password or read your login cookies.

- When you open **Reply**, **Edit**, or **Delete**, HNest requests the
  corresponding form from Hacker News. For edits, this includes your
  original comment text.
- When you submit a form, HNest sends the comment ID, the form’s hidden
  fields (including its verification token), and any text you submit
  directly to Hacker News over HTTPS.
- Voting and collapsing threads use Hacker News’s own controls. Hacker News
  can receive these actions and associate them with your account.

Hacker News is the only service HNest sends these requests to. Replies
and edits you submit can be read by others on Hacker News.

## What stays in your browser

**Drafts** stay in the open form until you submit or discard them. HNest
doesn’t save a separate copy or send your text as you type.

**Reading position** is saved when you submit a reply or confirm a deletion.
HNest writes one record to Hacker News’s session storage in that tab.
It contains the discussion URL’s query string, comment IDs, scroll and
comment positions, the action type, and a timestamp.

HNest removes the record the next time it reads it on a signed-in
discussion page. It ignores positions older than one minute. If you don’t
return, the record can remain until the tab’s session ends.

## Limited Use

HNest uses data to provide the discussion features and count installs
and uninstalls. Its use and transfer of user data comply with the Chrome Web
Store User Data Policy, including the [Limited Use requirements](https://developer.chrome.com/docs/webstore/program-policies/limited-use).

## Questions

You can [review the source](src/) or [open a GitHub issue](https://github.com/gampu/hnest/issues).
Please keep private information out of public issues.

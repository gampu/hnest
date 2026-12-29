(() => {
  const tree = document.querySelector("table.comment-tree");
  if (!tree) return;

  function voteButton(direction) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "hnt-vote hnt-" + direction;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 20 20");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("d", "M10 2 18 11H13.5V18H6.5V11H2Z");
    svg.append(path);
    button.append(svg);
    return button;
  }

  function addVotes(row, actions) {
    const cell = row.querySelector(".votelinks");
    const undo = row.querySelector('.comhead [id^="unv_"]');
    if (!cell || !undo) return;
    const up = cell.querySelector('a[id^="up_"]');
    const down = cell.querySelector('a[id^="down_"]');
    if (!up && !down) return;

    // HN replaces the undo link and hides the original arrows on each vote.
    // Delegate to those links so HN retains control over permissions and login.
    const buttons = [];
    for (const [direction, link] of [["up", up], ["down", down]]) {
      if (!link) continue;
      const button = voteButton(direction);
      buttons.push({ direction, link, button });
      actions.append(button);
      button.addEventListener("click", () => {
        const target = button.getAttribute("aria-pressed") === "true"
          ? undo.querySelector("a") : link;
        target?.click();
      });
    }

    function syncVotes() {
      const label = undo.querySelector("a")?.textContent.trim().toLowerCase();
      const selected = label === "undown" ? "down" : label === "unvote" ? "up" : null;
      for (const { direction, link, button } of buttons) {
        const pressed = selected === direction;
        const name = direction === "up" ? "Upvote" : "Downvote";
        button.hidden = !pressed && link.classList.contains("nosee") && !selected;
        button.disabled = !!selected && !pressed;
        button.setAttribute("aria-pressed", String(pressed));
        button.setAttribute("aria-label", name);
        button.title = pressed ? "Undo " + name.toLowerCase() :
          button.disabled ? "Undo your current vote first" : name;
      }
    }

    cell.classList.add("hnt-vote-source");
    undo.classList.add("hnt-vote-source");
    syncVotes();
    new MutationObserver(syncVotes).observe(undo, { childList: true });
  }

  const me = document.querySelector("#me");
  function addOwnActions(row, actions) {
    const head = row.querySelector(".comhead");
    const author = head?.querySelector('a[href^="user?id="]');
    if (!me || author?.href !== me.href) return;

    const badge = document.createElement("span");
    badge.className = "hnt-you";
    badge.textContent = "You";
    (head.querySelector(".hnt-op") || author).after(badge);
    row.querySelector(".votelinks")?.classList.add("hnt-vote-source");

    const score = head.querySelector(".score");
    const age = head.querySelector(".age");
    if (score && age) {
      const by = score.nextSibling;
      if (by?.nodeType === Node.TEXT_NODE && by.textContent.trim() === "by") by.remove();
      age.after(score);
    }
    for (const link of head.querySelectorAll('a[href^="edit?"], a[href^="delete-confirm?"]')) {
      const separator = link.previousSibling;
      if (separator?.nodeType === Node.TEXT_NODE) {
        separator.data = separator.data.replace(/\s*\|\s*$/, "");
      }
      actions.append(link);
    }
  }

  for (const row of tree.querySelectorAll("tr.comtr")) {
    const comment = row.querySelector(".comment");
    if (!comment || comment.querySelector(".hnt-actions")) continue;
    const reply = comment.querySelector('.reply a[href^="reply?"]');
    const actions = document.createElement("div");
    actions.className = "hnt-actions";
    addVotes(row, actions);

    const wrapper = reply?.closest(".reply");
    const paragraph = reply?.closest("p");
    if (reply) actions.append(reply);
    addOwnActions(row, actions);
    if (reply) {
      // Keep the original link, including modified clicks and the inline editor.
      if (paragraph && !paragraph.textContent.trim()) paragraph.remove();
      wrapper.prepend(actions);
    } else if (actions.childElementCount) {
      comment.append(actions);
    }
  }
})();

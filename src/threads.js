(() => {
  const tree = document.querySelector("table.comment-tree");
  if (!tree || tree.querySelector(".hnt-toggle")) return;

  // A comment permalink may have a comment tree but no story byline.
  const submitter = document.querySelector('.fatitem .subtext a[href^="user?id="]');
  if (submitter) {
    for (const author of tree.querySelectorAll('.comhead > a[href^="user?id="]')) {
      if (author.href !== submitter.href) continue;
      const badge = document.createElement("span");
      badge.className = "hnt-op";
      badge.textContent = "OP";
      badge.title = "Original poster (story submitter)";
      author.after(badge);
    }
  }

  for (const link of tree.querySelectorAll('.comhead .age > a[href^="item?id="]')) {
    const timestamp = link.parentElement.title;
    link.title = timestamp ? "Comment permalink\n" + timestamp : "Comment permalink";
  }

  // Keep moderation and account actions that may share the navigation span.
  for (const link of tree.querySelectorAll(".comhead .navs > a")) {
    if (!/^(root|parent|prev|next)$/.test(link.textContent.trim())) continue;
    link.hidden = true;
    const separator = link.previousSibling;
    if (separator?.nodeType === Node.TEXT_NODE) {
      separator.data = separator.data.replace(/\s*\|\s*$/, "");
    }
  }

  // HN lists comments in depth-first order. Count descendants on this page,
  // including those hidden under an already-collapsed branch.
  const path = [];
  const comments = [];
  for (const row of tree.querySelectorAll("tr.comtr")) {
    const ind = row.querySelector(".ind[indent]");
    const head = row.querySelector(".comhead");
    const depth = Number(ind?.getAttribute("indent"));
    if (!ind || !Number.isInteger(depth) || depth < 0) {
      path.length = 0;
      continue;
    }
    path.length = depth;
    if (!head) continue;
    const parent = path[depth - 1];
    const comment = { row, ind, head, parent, replies: [], count: 0 };
    parent?.replies.push(comment);
    path.push(comment);
    comments.push(comment);
  }
  for (let i = comments.length - 1; i >= 0; i--) {
    const c = comments[i];
    if (c.parent) c.parent.count += c.count + 1;
  }

  function sync(c) {
    const collapsed = c.row.classList.contains("coll");
    const action = collapsed ? "Expand" : "Collapse";
    const subject = c.count ? "thread" : "comment";
    const label = action + " " + subject + (c.author ? " by " + c.author : "");
    c.button.title = label;
    c.button.setAttribute("aria-label", label);
    c.button.setAttribute("aria-expanded", String(!collapsed));
  }

  const controls = new Map();
  for (const c of comments) {
    const { row, head, ind, count } = c;
    const native = head.querySelector(".togg");
    if (!native) continue;
    c.author = head.querySelector('a[href^="user?id="]')?.textContent;
    const button = document.createElement("button");
    button.className = "hnt-toggle";
    button.type = "button";
    c.button = button;
    if (count) {
      const badge = document.createElement("span");
      badge.className = "hnt-count";
      badge.textContent = count + (count === 1 ? " reply" : " replies");
      (head.querySelector(".age") || native).after(badge);

      c.guide = document.createElement("span");
      c.guide.className = "hnt-guide";
      for (const reply of c.replies) {
        reply.arm = document.createElement("span");
        c.guide.append(reply.arm);
      }
      button.append(c.guide);
    }
    button.addEventListener("click", () => {
      const above = head.getBoundingClientRect().top < 0;
      // Keep HN in charge of persistence and nested collapse state.
      native.click();
      button.focus({ preventScroll: true });
      if (above) row.scrollIntoView({ block: "start" });
    });
    sync(c);
    ind.append(button);
    native.classList.add("hnt-native");
    controls.set(row, c);
  }

  function layout() {
    // Measure first, then write. Header baselines move with zoom and wrapping.
    for (const c of comments) {
      const head = c.head.getClientRects()[0];
      c.visible = Boolean(head?.height);
      if (!c.visible) continue;
      const cell = c.ind.getBoundingClientRect();
      c.x = cell.right - 11;
      c.y = head.top + head.height / 2;
      c.offset = c.y - cell.top;
    }
    for (const c of controls.values()) {
      if (!c.visible) continue;
      c.button.style.top = c.offset - 11 + "px";
      if (!c.guide) continue;
      const last = c.replies.findLast(reply => reply.visible);
      c.guide.hidden = !last;
      if (!last) continue;
      c.guide.style.height = last.y - c.y - 11 + "px";
      for (const reply of c.replies) {
        reply.arm.hidden = !reply.visible;
        if (!reply.visible) continue;
        reply.arm.style.top = reply.y - c.y - 23 + "px";
        reply.arm.style.width = Math.max(0, reply.x - c.x - 10) + "px";
      }
    }
  }

  const resize = new ResizeObserver(layout);
  const state = new MutationObserver(changes => {
    for (const change of changes) sync(controls.get(change.target));
    layout();
  });
  for (const c of comments) {
    resize.observe(c.row);
    if (c.button) state.observe(c.row, { attributeFilter: ["class"] });
  }
  layout();
})();

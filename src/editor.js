(() => {
  const tree = document.querySelector("table.comment-tree");
  if (!tree || !document.querySelector('a[href^="logout"]')) return;

  const modes = {
    "/reply": { action: "/comment", field: "parent", submit: "Reply" },
    "/edit": { action: "/xedit", field: "id", submit: "Save changes" },
    "/delete-confirm": { action: "/xdelete", field: "id" },
  };
  let active;

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  }

  function closeEditor(restoreFocus) {
    if (active.saving) return false;
    const { panel, link, controller } = active;
    const text = panel.querySelector("textarea");
    if (text && text.value !== text.defaultValue && !confirm("Discard your changes?")) {
      return false;
    }
    controller.abort();
    panel.remove();
    link.hidden = false;
    if (restoreFocus) link.focus({ preventScroll: true });
    active = null;
    return true;
  }

  // Keep HN's per-comment form fields. Never insert the fetched page's HTML.
  async function loadForm(link, row, mode, signal) {
    const response = await fetch(link.href, { mode: "same-origin", cache: "no-store", signal });
    if (!response.ok) throw new Error("Form unavailable");
    const doc = new DOMParser().parseFromString(await response.text(), "text/html");
    const source = [...doc.forms].find(f => f.method === "post" &&
      new URL(f.getAttribute("action"), response.url).href === location.origin + mode.action);
    if (source?.elements.namedItem(mode.field)?.value !== row.id ||
        !source?.elements.namedItem("hmac")?.value) {
      throw new Error("Unexpected comment form");
    }

    const form = element("form");
    form.method = "post";
    form.action = mode.action;
    for (const field of source.querySelectorAll('input[type="hidden"]')) {
      const input = element("input");
      input.type = "hidden";
      input.name = field.name;
      input.value = field.value;
      form.append(input);
    }
    return { form, source };
  }

  // Rebuild only the formatting HN uses inside a comment.
  function copyContent(source, target) {
    for (const node of source.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        target.append(node.data);
      } else if (["P", "BR", "I", "EM", "B", "STRONG", "PRE", "CODE", "A"].includes(node.tagName)) {
        const child = element(node.localName);
        if (node.tagName === "A" && /^https?:/i.test(node.getAttribute("href"))) {
          child.href = node.href;
          child.rel = "nofollow noopener";
        }
        copyContent(node, child);
        target.append(child);
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        copyContent(node, target);
      }
    }
  }

  async function saveEdit(form, row, draft) {
    // HN redirects /xedit to the standalone edit page. Follow it off-screen.
    const body = new URLSearchParams(new FormData(form));
    // Match native form submission for multiline comments.
    body.set("text", draft.replaceAll("\n", "\r\n"));
    const response = await fetch(form.action, {
      method: "POST",
      mode: "same-origin",
      cache: "no-store",
      body,
      signal: AbortSignal.timeout(30000),
    });
    const url = new URL(response.url);
    if (!response.ok || url.pathname !== "/edit" || url.searchParams.get("id") !== row.id) {
      throw new Error("Unexpected save response");
    }
    const doc = new DOMParser().parseFromString(await response.text(), "text/html");
    const rendered = doc.getElementById(row.id)?.querySelector(".commtext");
    const saved = doc.querySelector('form[action="/xedit"] textarea[name="text"]');
    if (!rendered || saved?.value.trim() !== draft.trim()) {
      throw new Error("Could not verify saved text");
    }
    const content = document.createDocumentFragment();
    copyContent(rendered, content);
    row.querySelector(".commtext").replaceChildren(content);
  }

  // Replies redirect to #parent. Deletions redirect to the discussion's top.
  const positionKey = "hnt-comment-position";
  function rememberPosition(row, deleting = false) {
    // After deletion the previous visible comment should stay in place.
    let anchor = row;
    if (deleting) {
      anchor = row.previousElementSibling;
      while (anchor && !anchor.getClientRects().length) anchor = anchor.previousElementSibling;
    }
    try {
      sessionStorage.setItem(positionKey, JSON.stringify({
        story: location.search,
        deleting,
        anchor: anchor?.id,
        top: anchor?.getBoundingClientRect().top ?? 0,
        scroll: scrollY,
        latest: deleting ? undefined : Math.max(...Array.from(tree.rows, r => Number(r.id) || 0)),
        time: Date.now(),
      }));
    } catch {
      // Storage may be disabled. Leave HN's normal navigation intact.
    }
  }

  function restorePosition() {
    let saved;
    try {
      saved = JSON.parse(sessionStorage.getItem(positionKey));
      sessionStorage.removeItem(positionKey);
    } catch {
      return;
    }
    if (!saved || saved.story !== location.search ||
        Date.now() - saved.time > 60000 || !Number.isFinite(saved.top)) return;
    const parent = document.getElementById(saved.anchor);
    if (saved.deleting) {
      if (location.hash || !Number.isFinite(saved.scroll)) return;
      requestAnimationFrame(() => {
        if (parent?.getClientRects().length && tree.contains(parent)) {
          window.scrollBy(0, parent.getBoundingClientRect().top - saved.top);
        } else {
          window.scrollTo(0, saved.scroll);
        }
      });
      return;
    }
    if (location.hash !== "#" + saved.anchor) return;
    if (!parent || !tree.contains(parent)) return;

    // Only consider new direct replies, even if HN reordered the discussion.
    const depth = row => Number(row.querySelector(".ind")?.getAttribute("indent"));
    const level = depth(parent);
    for (let row = parent.nextElementSibling; row && depth(row) > level; row = row.nextElementSibling) {
      if (depth(row) !== level + 1 || Number(row.id) <= saved.latest || !row.querySelector(".hnt-you")) continue;
      requestAnimationFrame(() => {
        if (!row.getClientRects().length) return;
        const reply = row.getBoundingClientRect();
        const shift = parent.getBoundingClientRect().top - saved.top;
        // Keep the parent steady unless the reply would be clipped.
        const bottom = Math.min(reply.bottom, reply.top + innerHeight - 32);
        const minimum = bottom - innerHeight + 16;
        const maximum = reply.top - 16;
        window.scrollBy(0, Math.min(maximum, Math.max(shift, minimum)));
      });
      break;
    }
  }

  restorePosition();

  function submitOnce(form, row, remove) {
    form.addEventListener("submit", event => {
      if (active.saving || (remove && event.submitter !== remove)) {
        event.preventDefault();
        return;
      }
      if (event.defaultPrevented) return;
      rememberPosition(row, Boolean(remove));
      // Disabling Delete here would omit its required d=Yes field from the POST.
      active.saving = true;
      form.inert = true;
      window.addEventListener("pageshow", () => {
        // Back can restore this exact form from the browser cache.
        form.inert = false;
        if (active?.panel.contains(form)) active.saving = false;
      }, { once: true });
    });
  }

  function composer(form, source, row, mode, cancel) {
    const original = source.querySelector('textarea[name="text"]');
    if (!original) throw new Error("Missing text");
    const editing = mode === modes["/edit"];
    const author = row.querySelector('.comhead > a[href^="user?id="]')?.textContent;
    const label = element("label", editing ? "Edit your comment" :
      author ? "Replying to " + author : "Your reply");
    const text = element("textarea");
    text.name = "text";
    text.rows = 4;
    text.defaultValue = original.value;
    text.placeholder = editing ? "Edit your comment…" : "Write a reply…";
    text.required = true;
    label.append(text);

    const actions = element("div");
    const help = element("a", "Formatting help");
    help.href = "/formatdoc";
    help.target = "_blank";
    help.rel = "noopener";
    const submit = element("button", mode.submit);
    submit.type = "submit";
    function validate() {
      submit.disabled = !text.value.trim() || text.value === text.defaultValue;
    }
    text.oninput = validate;
    validate();
    actions.append(help, cancel, submit);
    form.append(label, actions);

    if (!editing) {
      submitOnce(form, row);
    } else {
      const status = element("p");
      status.setAttribute("role", "alert");
      status.hidden = true;
      const check = element("a", "Check your comment on HN");
      check.href = "/item?id=" + row.id;
      check.target = "_blank";
      check.rel = "noopener";
      status.append("Couldn't confirm the save. ", check, " before retrying.");
      form.append(status);
      form.addEventListener("submit", async event => {
        event.preventDefault();
        if (active.saving || submit.disabled) return;
        status.hidden = true;
        active.saving = text.readOnly = cancel.disabled = submit.disabled = true;
        submit.textContent = "Saving…";
        try {
          await saveEdit(form, row, text.value);
        } catch {
          status.hidden = false;
          return;
        } finally {
          active.saving = text.readOnly = cancel.disabled = false;
          submit.textContent = mode.submit;
          validate();
        }
        text.defaultValue = text.value;
        closeEditor(true);
      });
    }
    return text;
  }

  function confirmDelete(form, source, row, cancel) {
    const yes = source.querySelector('input[type="submit"][name="d"][value="Yes"]');
    if (!yes) throw new Error("Missing delete confirmation");
    const prompt = element("strong", "Delete this comment?");
    const remove = element("button", "Delete comment");
    remove.type = "submit";
    remove.name = yes.name;
    remove.value = yes.value;
    const actions = element("div");
    actions.append(prompt, cancel, remove);
    form.append(actions);
    submitOnce(form, row, remove);
    return cancel;
  }

  async function openEditor(link, row, mode) {
    const controller = new AbortController();
    const panel = element("div");
    panel.className = "hnt-reply";
    const status = element("span", "Loading form…");
    status.setAttribute("role", "status");
    const cancel = element("button", "Cancel");
    cancel.type = "button";
    cancel.onclick = () => closeEditor(true);
    panel.append(status, cancel);
    link.closest(".hnt-actions").after(panel);
    link.hidden = true;
    active = { panel, link, controller };

    try {
      const { form, source } = await loadForm(link, row, mode, controller.signal);
      if (controller.signal.aborted) return;
      const focus = mode === modes["/delete-confirm"]
        ? confirmDelete(form, source, row, cancel)
        : composer(form, source, row, mode, cancel);
      panel.replaceChildren(form);
      if (panel.getClientRects().length) {
        focus.focus({ preventScroll: true });
        panel.scrollIntoView({ block: "nearest" });
      }
    } catch {
      if (controller.signal.aborted) return;
      status.textContent = "Inline form unavailable.";
      const fallback = element("a", "Open on Hacker News");
      fallback.href = link.href;
      panel.insertBefore(fallback, cancel);
    }
  }

  tree.addEventListener("click", event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
        event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest(".hnt-actions > a");
    if (!link || link.origin !== location.origin) return;
    const mode = modes[link.pathname];
    const row = link.closest("tr.comtr");
    if (!mode || !row || new URL(link.href).searchParams.get("id") !== row.id) return;
    event.preventDefault();
    if (active && !closeEditor(false)) return;
    openEditor(link, row, mode);
  });
})();

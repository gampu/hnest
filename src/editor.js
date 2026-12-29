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
    return text;
  }

  function confirmDelete(form, source, cancel) {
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
    form.addEventListener("submit", event => {
      if (event.submitter !== remove) event.preventDefault();
    });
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
        ? confirmDelete(form, source, cancel)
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

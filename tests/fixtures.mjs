export const origin = "https://news.ycombinator.com";
export const original = "Text & <tag>\n\n  indented *source*";

function row(id, depth, own, height = 0, { limited, editExpired } = {}) {
  const user = own ? "sam" : "alex";
  return `<tr class="comtr" id="${id}"><td><table><tr>
    <td class="ind" indent="${depth}"><img width="${depth * 40}" height="1"></td>
    ${id === 11 ? `<td class="votelinks">
      <a id="up_11" href="#" onclick="return vote('up')">up</a>
      ${limited ? "" : `<a id="down_11" href="#" onclick="return vote('down')">down</a>`}
    </td>` : ""}
    <td class="default">
      <span class="comhead">
        ${own ? '<span class="score">1 point</span> by' : ""}
        <a href="user?id=${user}">${user}</a>
        <span class="age" title="${id === 11 ? "2026-12-28T23:45:50" : ""}"><a href="item?id=${id}">yesterday</a></span>
        ${id === 11 ? '<span id="unv_11"></span>' : ""}
        <span class="navs">
          ${id === 12 ? ` | <a href="#11">root</a> | <a href="#11">parent</a>
            | <a href="#11">prev</a> | <a href="#13">next</a>
            | <a href="flag?id=12">flag</a>` : ""}
          ${own && !editExpired ? ` | <a href="edit?id=${id}">edit</a> | <a href="delete-confirm?id=${id}">delete</a>` : ""}
          <a class="togg" onclick="toggleThread(this.closest('.comtr'))">[-]</a>
        </span>
      </span>
      <div class="comment">
        <div class="commtext" style="min-height:${height}px">Rendered text</div>
        ${limited ? "" : `<div class="reply"><a href="reply?id=${id}">reply</a></div>`}
      </div>
    </td>
  </tr></table></td></tr>`;
}

// Both placeholders and visible dead comments can have surviving replies.
function moderatedParent(status) {
  const dead = status === "dead";
  return `<tr class="comtr" id="12"><td><table><tr>
    <td class="ind" indent="1"><img width="40" height="1"></td>
    <td class="default">
      <span class="comhead">
        ${dead ? '<a href="user?id=alex">alex</a> [dead]' : ""}
        <a class="togg" onclick="toggleThread(this.closest('.comtr'))">[-]</a>
      </span>
      <div class="comment">
        ${dead ? '<div class="commtext cdd">Visible dead comment</div>' : "[deleted]"}
      </div>
    </td>
  </tr></table></td></tr>`;
}

function commentPermalink() {
  return `<!doctype html>
    <a id="me" href="user?id=sam">sam</a>
    <table class="fatitem"><tr><td>
      <span class="comhead"><a href="user?id=alex">alex</a></span>
      <div class="comment">Parent comment</div>
    </td></tr></table>
    <table class="comment-tree">
      ${row(12, 0, false)}
      ${row(13, 1, true)}
    </table>`;
}

function discussion(state) {
  const updated = state.posts.length > 0;
  const submitter = state.submitter ?? "sam";
  return `<!doctype html><style>.coll .comment { display:none }</style>
    ${state.signedIn ? '<a id="me" href="user?id=sam">sam</a><a href="logout">logout</a>' : ""}
    <table class="fatitem"><tr><td class="subtext"><a href="user?id=${submitter}">${submitter}</a></td></tr></table>
    <script>
      // HN hides descendants while preserving each branch's own collapsed state.
      function toggleThread(row) {
        row.classList.toggle("coll");
        let hiddenBelow = Infinity;
        for (const comment of row.closest(".comment-tree").rows) {
          const depth = Number(comment.querySelector(".ind").getAttribute("indent"));
          comment.hidden = depth > hiddenBelow;
          if (!comment.hidden) {
            hiddenBelow = comment.classList.contains("coll") ? depth : Infinity;
          }
        }
      }

      // Model HN swapping vote links for an undo link.
      window.votes = [];
      function vote(direction) {
        window.votes.push(direction);
        const undo = document.getElementById("unv_11");
        undo.replaceChildren();
        if (direction !== "un") {
          const link = document.createElement("a");
          link.textContent = direction === "up" ? "unvote" : "undown";
          link.onclick = () => vote("un");
          undo.append(link);
        }
        return false;
      }
    </script>
    <textarea id="story"></textarea>
    <div style="height:${updated ? 1800 : 1200}px"></div>
    <table class="comment-tree">
      ${row(11, 0, false, 0, { limited: state.limited })}
      ${state.parentStatus ? moderatedParent(state.parentStatus) : row(12, 1, false)}
      ${state.deleted ? "" : row(13, 2, true, state.siblingHeight, { editExpired: state.editExpired })}
      ${state.replied ? row(14, 2, true, state.replyHeight) : ""}
      ${state.withSibling ? row(15, 1, false) : ""}
      ${state.depth ? Array.from({ length: state.depth + 1 }, (_, level) =>
        row(100 + level, level, false)).join("") : ""}
    </table>
    ${state.collapsedRoot ? '<script>toggleThread(document.getElementById("11"))</script>' : ""}
    <div style="height:1500px"></div>`;
}

function form(path, id, state) {
  const action = { "/reply": "comment", "/edit": "xedit", "/delete-confirm": "xdelete" }[path];
  const reply = path === "/reply";
  const text = state.text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  const confirmation = state.mode === "missingYes" ? "" :
    '<input type="submit" name="d" value="Yes"><input type="submit" name="d" value="No">';
  return `<form action="/${state.mode === "wrongAction" ? "wrong" : action}" method="post">
    <input type="hidden" name="${reply ? "parent" : "id"}" value="${state.mode === "wrongId" ? 99 : id}">
    ${path === "/edit" ? "" : `<input type="hidden" name="goto" value="item?id=1${reply ? "#" + id : ""}">`}
    ${state.mode === "missing" ? "" : '<input type="hidden" name="hmac" value="fake">'}
    ${path === "/delete-confirm"
      ? confirmation
      : `<textarea name="text">${reply ? "" : text}</textarea>`}
  </form>`;
}

export async function intercept(page) {
  const state = { signedIn: true, text: original, posts: [], mode: "ok" };
  await page.setRequestInterception(true);
  page.on("request", async request => {
    const url = new URL(request.url());
    if (url.origin !== origin) return request.abort();
    const path = url.pathname;
    const html = (body, status = 200, headers = {}) => request.respond({
      status, contentType: "text/html; charset=utf-8", headers: { "cache-control": "no-store", ...headers }, body,
    });
    if (path === "/item" && url.searchParams.get("id") === "11") return html(commentPermalink());
    if (path === "/item") return html(discussion(state));
    if (state.mode === "offline") return request.abort();
    if (request.method() === "POST") {
      const data = Object.fromEntries(new URLSearchParams(request.postData()));
      state.posts.push({ path, data });
      // Hold navigation until both clicks have reached the browser.
      if (path !== "/xedit") await new Promise(done => setTimeout(done, 350));
      if (path === "/xedit") {
        if (!state.signedIn) return html("", 302, { location: "/login" });
        if (state.mode !== "stale") state.text = data.text;
        return html("", 302, { location: "/edit?id=" + data.id });
      }
      if (path === "/comment") state.replied = true;
      else if (path === "/xdelete" && data.d === "Yes") state.deleted = true;
      else return request.abort();
      return html("", 302, { location: "/" + data.goto });
    }
    if (path === "/login") return html("<form><input name=acct></form>");
    if (!["/reply", "/edit", "/delete-confirm"].includes(path)) return request.abort();
    if (state.mode === "error") return html("Unavailable", 503);
    if (state.mode === "login") return html("<form><input name=acct></form>");
    const rendered = path === "/edit" ? `<table><tr class="athing" id="13"><td>
      <div class="commtext">Saved <i>text</i><p><a href="https://example.org/" onclick="alert()">link</a>
      <a href="javascript:alert()">bad</a><pre><code>code</code></pre></div></td></tr></table>` : "";
    const body = rendered + form(path, url.searchParams.get("id"), state);
    if (path === "/reply" && state.holdForm) {
      state.holdForm.started.resolve();
      await state.holdForm.pending.promise;
    }
    return html(body);
  });
  return state;
}

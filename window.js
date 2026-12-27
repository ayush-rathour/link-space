/*
  Link Space: desktop-style windows

  - Links open in in-page windows that can be dragged, resized, zoomed
    and minimized to the dock.
  - GitHub views are built from the public API (GitHub blocks iframes).
  - Instagram, LinkedIn and email show a short note with an action button.
  - Ctrl / Cmd / Shift + click keeps the normal browser behavior.
  - On small or short screens, only GitHub links open in windows.
*/
(() => {
  const BLOCKED = { "instagram.com": "Instagram", "linkedin.com": "LinkedIn" };
  const NOTES = ["var(--y)", "var(--g)", "var(--p)"];
  const phone = matchMedia("(max-width: 900px), (max-height: 520px)");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const cache = new Map();
  // Local preview workaround: Chrome's device toolbar can render cross-origin
  // frames too small. A hidden probe frame measures the actual width, and
  // site frames are scaled to match. It runs only on localhost.
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    const probe = document.createElement("iframe");
    probe.setAttribute("sandbox", "allow-scripts");
    probe.setAttribute("aria-hidden", "true");
    probe.tabIndex = -1;
    probe.style.cssText =
      "position:fixed;left:0;top:0;width:400px;height:100px;border:0;opacity:0;pointer-events:none;z-index:-1";
    probe.srcdoc = `<script>const send = () => parent.postMessage(innerWidth, "*"); onresize = send; send();<\/script>`;
    addEventListener("message", (e) => {
      if (e.source !== probe.contentWindow || !(e.data > 0)) return;
      const ratio = 400 / e.data;
      document.documentElement.style.setProperty(
        "--frame-fix",
        ratio > 1.05 ? ratio.toFixed(3) : 1,
      );
    });
    document.body.append(probe);
  }
  const windows = new Map(); // Initial URL -> window state
  let z = 30;
  let opened = 0;
  let pushed = false; // True while a history entry lets Back close the top window
  let ignoring = false;

  // Line icon paths on a 24px grid
  const ICONS = {
    close: "M7 7l10 10M17 7L7 17",
    min: "M6 12h12",
    zoom: "M14 5h5v5M10 19H5v-5M19 5l-6 6M5 19l6-6",
    back: "M15 5l-7 7 7 7",
    reload: "M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7",
    external: "M14 4h6v6M20 4l-9 9M10 5H5v14h14v-5",
    newWindow: "M9 9h11v11H9zM5 15H4V4h11v1",
    home: "M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6",
    file: "M7 3h7l5 5v13H7zM14 3v5h5",
    folder: "M3 6h6l2 3h10v10H3z",
    star: "M12 4l2.400 5 5.600.700-4 3.800 1 5.500-5-2.700-5 2.700 1-5.500-4-3.800 5.600-.700z",
    github:
      "M9 19c-4.300 1.400-4.300-2.500-6-3m12 5v-3.500c0-1 .100-1.400-.500-2 2.800-.300 5.500-1.400 5.500-6a4.600 4.600 0 0 0-1.300-3.200 4.200 4.200 0 0 0-.100-3.200s-1.100-.300-3.500 1.300a12 12 0 0 0-6.200 0C6.500 2.800 5.400 3.100 5.400 3.100a4.200 4.200 0 0 0-.100 3.200A4.600 4.600 0 0 0 4 9.500c0 4.600 2.700 5.700 5.500 6-.600.600-.600 1.200-.500 2V21",
    instagram:
      "M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM17.500 6.500h.010",
    linkedin: "M6 10v9M6 5.500h.010M11 19v-9M11 14c0-5 8-5.500 8 0v5",
    mail: "M3 5h18v14H3zM3 7l9 6 9-6",
    wallet: "M4 6h13v3M4 6v13h16V9H4M16 14h.010",
    pen: "M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3",
    book: "M12 6c-3-2-6-2-8-1v14c2-1 5-1 8 1 3-2 6-2 8-1V5c-2-1-5-1-8 1zM12 6v14",
    bag: "M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2",
    code: "M9 7l-5 5 5 5M15 7l5 5-5 5",
    person: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c1-8 15-8 16 0",
    globe:
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c-6 6-6 12 0 18M12 3c6 6 6 12 0 18",
  };
  const icon = (name) => {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", `ico ico-${name}`);
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", ICONS[name]);
    svg.append(path);
    return svg;
  };
  // [URL match, icon, tile color]; the first match wins
  const APPS = [
    ["noviq.", "bag", "#7c5cff"],
    ["fintrack.", "wallet", "#16895a"],
    ["plainly.", "pen", "#d9622b"],
    ["devlog.", "book", "#2563c9"],
    ["techbrief.", "globe", "#0f766e"],
    ["python-projects", "code", "#2f6f9f"],
    ["c-projects", "code", "#56627a"],
    ["github.com/ayush-rathour/", "code", "#6e40c9"],
    ["github.com", "github", "#24292f"],
    ["instagram.com", "instagram", "#c93577"],
    ["linkedin.com", "linkedin", "#0a66c2"],
    ["mailto:", "mail", "#c02f34"],
    ["//ayushrathour.site", "person", "#1b2a4a"],
    ["//story.ayushrathour.site", "book", "#c02f34"],
  ];
  const appFor = (url) =>
    APPS.find(([match]) => url.includes(match)) || ["", "globe", "#1b2a4a"];

  const el = (tag, className = "", text = "") => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const button = (className, text, onClick, label) => {
    const b = el("button", className, text);
    b.type = "button";
    b.addEventListener("click", onClick);
    if (label) b.setAttribute("aria-label", label);
    return b;
  };
  const anchor = (className, text, href) => {
    const a = el("a", className, text);
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  };
  const pretty = (url) =>
    url.replace(/^(https:\/\/(www\.)?|mailto:)/, "").replace(/\/$/, "");

  const dock = el("nav", "dock");
  dock.setAttribute("aria-label", "Open windows");
  dock.hidden = true;
  const home = button(
    "dock-item dock-home",
    "",
    () => visible().forEach(minimize),
    "Show Link Space",
  );
  home.dataset.tip = "Show Link Space";
  home.append(el("span", "dock-icon"), el("span", "dock-label", "Home"));
  home.firstChild.append(icon("home"));
  dock.append(home);
  document.body.append(dock);

  // Magnify dock icons near the mouse pointer
  dock.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || phone.matches || calm.matches) return;
    [...dock.children].forEach((item) => {
      const box = item.getBoundingClientRect();
      const near = Math.max(
        0,
        1 - Math.abs(e.clientX - box.x - box.width / 2) / 120,
      );
      item.style.setProperty("--grow", `${near * 18}px`);
    });
  });
  dock.addEventListener("pointerleave", () =>
    [...dock.children].forEach((item) => item.style.removeProperty("--grow")),
  );

  const visible = () =>
    [...windows.values()].filter((w) => !w.min).sort((a, b) => b.z - a.z);

  // Sync the dock, page scroll and browser history with window state
  function sync() {
    const top = visible()[0];
    windows.forEach((w) => {
      w.node.classList.toggle("is-front", w === top);
      w.item.classList.toggle("is-front", w === top);
      w.item.classList.toggle("is-min", w.min);
    });
    dock.hidden = !windows.size;
    if (top && phone.matches) {
      // Keep the front window's icon in view when the dock scrolls
      dock.scrollLeft =
        top.item.offsetLeft - (dock.clientWidth - top.item.offsetWidth) / 2;
    }
    document.documentElement.classList.toggle("has-window", !!top);
    document.documentElement.classList.toggle("has-dock", !!windows.size);
    // Flag full screen so the styles can adjust the dock
    document.documentElement.classList.toggle(
      "has-zoomed",
      !!top && top.node.classList.contains("zoomed"),
    );
    if (ignoring) return;
    if (top && !pushed) {
      history.pushState({ linkWindow: true }, "");
      pushed = true;
    } else if (!top && pushed) {
      pushed = false;
      ignoring = true;
      history.back();
    }
  }

  function front(w) {
    if (w.z !== z) w.node.style.zIndex = w.z = ++z;
    sync();
  }

  // Animate a window to or from its dock icon
  function fly(w, toDock) {
    if (calm.matches) return Promise.resolve();
    const a = w.node.getBoundingClientRect();
    const b = w.item.getBoundingClientRect();
    const dx = b.x + b.width / 2 - (a.x + a.width / 2);
    const dy = b.y + b.height / 2 - (a.y + a.height / 2);
    const frames = [
      { transform: "none", opacity: 1 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.08)`, opacity: 0.2 },
    ];
    if (!toDock) frames.reverse();
    return w.node.animate(frames, { duration: 260, easing: "ease-in-out" })
      .finished;
  }

  async function minimize(w) {
    if (w.min) return;
    w.min = true;
    const done = fly(w, true);
    sync();
    await done.catch(() => {});
    if (w.min) w.node.hidden = true;
  }

  function restore(w) {
    const wasMin = w.min;
    w.min = false;
    w.node.hidden = false;
    front(w);
    if (wasMin) fly(w, false).catch(() => {});
    w.node.focus({ preventScroll: true });
  }

  function close(w) {
    windows.delete(w.key);
    w.node.remove();
    w.item.remove();
    sync();
    const next = visible()[0];
    (next ? next.node : w.opener)?.focus({ preventScroll: true });
  }

  function place(w, x, y) {
    const maxX = innerWidth - 120;
    const maxY = Math.max(innerHeight - 400, 0); // Keep the window clear of the dock
    w.x = Math.min(Math.max(x, 120 - w.node.offsetWidth), maxX);
    w.y = Math.min(Math.max(y, 0), maxY);
    w.node.style.setProperty("--x", `${w.x}px`);
    w.node.style.setProperty("--y-pos", `${w.y}px`);
  }

  // Pointer drag helper for the title bar and resize handles
  function drag(handle, w, start) {
    handle.addEventListener("pointerdown", (down) => {
      if (down.button || down.target.closest("button")) return;
      const move = start(down);
      if (!move) return;
      down.preventDefault(); // Prevent text selection from cancelling the drag
      handle.setPointerCapture(down.pointerId);
      w.node.classList.add("is-dragging");
      const onMove = (e) =>
        move.to(e.clientX - down.clientX, e.clientY - down.clientY);
      const stop = (e) => {
        handle.removeEventListener("pointermove", onMove);
        handle.removeEventListener("pointerup", stop);
        handle.removeEventListener("pointercancel", stop);
        w.node.classList.remove("is-dragging");
        move.end?.(e.clientY - down.clientY);
      };
      handle.addEventListener("pointermove", onMove);
      handle.addEventListener("pointerup", stop);
      handle.addEventListener("pointercancel", stop);
    });
  }

  // Resize from any edge or corner, anchoring the opposite side
  function resizeFrom(w, side) {
    if (w.node.classList.contains("zoomed") || phone.matches) return null;
    const { x, y } = w;
    const width = w.node.offsetWidth;
    const height = w.node.offsetHeight;
    const right = x + width;
    const bottom = y + height;
    const clamp = (value, min, max) =>
      Math.min(Math.max(value, min), Math.max(max, min));
    return {
      to: (dx, dy) => {
        let [left, top, newWidth, newHeight] = [x, y, width, height];
        if (side.includes("e"))
          newWidth = clamp(width + dx, 340, innerWidth - x);
        if (side.includes("s"))
          newHeight = clamp(height + dy, 300, innerHeight - 96 - y);
        if (side.includes("w")) {
          newWidth = clamp(width - dx, 340, Math.min(right, innerWidth - 16));
          left = right - newWidth;
        }
        if (side.includes("n")) {
          newHeight = clamp(height - dy, 300, bottom);
          top = bottom - newHeight;
        }
        w.x = left;
        w.y = top;
        w.node.style.setProperty("--x", `${left}px`);
        w.node.style.setProperty("--y-pos", `${top}px`);
        w.node.style.setProperty("--w", `${newWidth}px`);
        w.node.style.setProperty("--h", `${newHeight}px`);
      },
    };
  }

  function create(url, name, opener) {
    const color = NOTES[opened % NOTES.length];
    const w = {
      key: url,
      url,
      name,
      past: [],
      min: false,
      z: 0,
      request: 0,
      opener,
    };

    w.node = el("section", "win");
    w.node.tabIndex = -1;
    w.node.setAttribute("role", "dialog");
    w.node.style.setProperty("--note", color);

    const bar = el("header", "win-bar");
    const lights = el("div", "win-lights");
    const zoom = () => {
      w.node.classList.toggle("zoomed");
      sync();
    };
    lights.append(
      button("close", "", () => close(w), "Close window"),
      button("min", "", () => minimize(w), "Minimize window"),
      button("zoom", "", zoom, "Zoom window"),
    );
    ["close", "min", "zoom"].forEach((name, i) =>
      lights.children[i].append(icon(name)),
    );
    w.title = el("strong", "win-title");
    bar.append(lights, w.title);
    bar.addEventListener(
      "dblclick",
      (e) => !e.target.closest("button") && zoom(),
    );

    const tools = el("div", "win-tools");
    w.back = button("win-back", "", () => go(w, w.past.pop(), false), "Back");
    w.address = el("span", "win-address");
    w.external = anchor("win-external", "", url);
    w.external.setAttribute("aria-label", "Open in browser tab");
    const reload = button(
      "win-reload",
      "",
      () => {
        cache.clear();
        render(w);
      },
      "Reload",
    );
    w.back.append(icon("back"));
    reload.append(icon("reload"));
    w.external.append(icon("external"));
    tools.append(w.back, reload, w.address, w.external);

    w.body = el("div", "win-body");
    const edges = ["n", "s", "e", "w", "ne", "nw", "se", "sw"].map((side) => {
      const edge = el("div", `win-edge ${side}`);
      edge.dataset.side = side;
      return edge;
    });
    w.node.append(bar, tools, w.body, ...edges);

    w.item = button("dock-item", "", () => {
      if (w.min) restore(w);
      else if (visible()[0] === w) minimize(w);
      else restore(w);
    });
    w.icon = el("span", "dock-icon");
    w.label = el("span", "dock-label");
    w.item.append(w.icon, w.label);

    document.body.append(w.node);
    dock.append(w.item);
    windows.set(url, w);
    w.node.addEventListener("pointerdown", () => front(w));
    w.node.addEventListener("focusin", () => front(w));

    drag(bar, w, () => {
      if (w.node.classList.contains("zoomed")) return null;
      const { x, y } = w;
      if (phone.matches) {
        // Swipe down on the title bar to minimize
        return {
          to: (_, dy) =>
            w.node.style.setProperty("translate", `0 ${Math.max(dy, 0)}px`),
          end: (dy) => {
            w.node.style.removeProperty("translate");
            if (dy > 90) minimize(w);
          },
        };
      }
      return { to: (dx, dy) => place(w, x + dx, y + dy) };
    });
    edges.forEach((edge) =>
      drag(edge, w, () => resizeFrom(w, edge.dataset.side)),
    );

    // Cascade new windows so earlier ones stay reachable
    const step = (opened++ % 6) * 32;
    const room = innerWidth - w.node.offsetWidth - 8;
    place(
      w,
      Math.max(
        8,
        Math.min((innerWidth - w.node.offsetWidth) / 2 - 80 + step, room),
      ),
      16 + step,
    );
    return w;
  }

  function open(url, name, opener) {
    const existing = windows.get(url);
    if (existing) return restore(existing);
    const w = create(url, name, opener);
    front(w);
    render(w);
    w.node.focus({ preventScroll: true });
  }

  // Navigate to another GitHub page in the same window
  function go(w, url, remember = true) {
    if (remember) w.past.push(w.url);
    w.url = url;
    render(w);
  }

  function setName(w, name) {
    w.title.textContent = w.label.textContent = name;
    const [, glyph, tile] = appFor(w.url);
    w.icon.replaceChildren(icon(glyph));
    w.item.style.setProperty("--tile", tile);
    w.item.dataset.tip = name;
    w.node.setAttribute("aria-label", name);
    w.item.setAttribute("aria-label", name);
  }

  function note(w, heading, message, ...actions) {
    const box = el("div", "win-note");
    const row = el("div", "win-actions");
    row.append(...actions);
    box.append(el("h2", "", heading), el("p", "", message), row);
    w.body.replaceChildren(box);
  }

  async function github(path, type = "json") {
    const key = type + path;
    if (!cache.has(key)) {
      const accept =
        type === "json"
          ? "application/vnd.github+json"
          : `application/vnd.github.${type}+json`;
      const response = await fetch(`https://api.github.com${path}`, {
        headers: { Accept: accept },
      });
      if (!response.ok) throw new Error(response.status);
      cache.set(
        key,
        type === "json" ? await response.json() : await response.text(),
      );
    }
    return cache.get(key);
  }

  // Button that opens a GitHub URL in the current window
  const browse = (w, className, url) => button(className, "", () => go(w, url));

  function profilePage(w, profile, repos) {
    const page = el("div", "gh");
    const head = el("div", "gh-head");
    const photo = el("img");
    photo.src = profile.avatar_url;
    photo.alt = "";
    const about = el("div");
    about.append(
      el("h2", "", profile.name || profile.login),
      el("p", "", profile.bio || `@${profile.login}`),
      el(
        "p",
        "gh-meta",
        `${profile.public_repos} repositories, ${profile.followers} followers`,
      ),
    );
    head.append(photo, about);

    const search = el("input", "gh-search");
    search.type = "search";
    search.placeholder = "Find a repository";
    search.setAttribute("aria-label", search.placeholder);

    const grid = el("ul", "gh-grid");
    repos.forEach((repo) => {
      const item = el("li");
      const card = browse(w, "gh-card", repo.html_url);
      const meta = el("span", "gh-meta");
      if (repo.language) meta.append(el("span", "gh-lang", repo.language));
      if (repo.stargazers_count) {
        const stars = el("span", "gh-stars");
        stars.append(icon("star"), String(repo.stargazers_count));
        meta.append(stars);
      }
      meta.append(
        el(
          "span",
          "",
          `Updated ${new Date(repo.pushed_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`,
        ),
      );
      card.append(
        el("strong", "", repo.name),
        el("span", "gh-desc", repo.description || "No description yet"),
        meta,
      );
      item.append(
        card,
        button(
          "gh-pop",
          "",
          () => open(repo.html_url, repo.name),
          `Open ${repo.name} in a new window`,
        ),
      );
      item.lastChild.append(icon("newWindow"));
      grid.append(item);
    });
    const empty = el("p", "gh-empty", "No repository matches that search.");
    empty.hidden = true;
    search.addEventListener("input", () => {
      const query = search.value.trim().toLowerCase();
      let found = 0;
      [...grid.children].forEach((item) => {
        item.hidden = !item.textContent.toLowerCase().includes(query);
        if (!item.hidden) found++;
      });
      empty.hidden = found > 0;
    });
    page.append(head, search, grid, empty);
    return page;
  }

  function fileList(w, files) {
    const list = el("ul", "gh-files");
    [...files]
      .sort((a, b) =>
        a.type === b.type
          ? a.name.localeCompare(b.name)
          : a.type === "dir"
            ? -1
            : 1,
      )
      .forEach((file) => {
        const item = el("li");
        const row = browse(w, "", file.html_url);
        row.append(
          icon(file.type === "dir" ? "folder" : "file"),
          el("span", "", file.name),
        );
        item.append(row);
        list.append(item);
      });
    return list;
  }

  // Render the README without an iframe. Only allowlisted tags and attributes
  // are copied, and link and image URLs are limited to http, https and mailto.
  const README_TAGS = new Set(
    "a b blockquote br code dd del details div dl dt em h1 h2 h3 h4 h5 h6 hr i img kbd li ol p pre s span strong sub summary sup table tbody td th thead tr ul".split(
      " ",
    ),
  );
  const README_DROP = "script,style,svg,iframe,object,embed,form,template";
  const README_CSS = `:host{display:block;overflow-wrap:anywhere;font:15px/1.65 system-ui;color:#1b2a4a}
    article{padding:2px 18px}img{max-width:100%;height:auto}a{color:#2563c9}h1,h2{line-height:1.25}
    pre{overflow:auto;background:#f2f6fc;padding:12px;border-radius:8px;overflow-wrap:normal}
    table{border-collapse:collapse;display:block;overflow:auto}td,th{border:1px solid #c3cee2;padding:4px 8px}`;

  function readmeView(info, html) {
    const parsed = new DOMParser().parseFromString(html, "text/html");
    parsed
      .querySelectorAll(`${README_DROP},a.anchor`)
      .forEach((n) => n.remove());
    const links = `${info.html_url}/blob/${info.default_branch}/`;
    const images = `https://raw.githubusercontent.com/${info.full_name}/${info.default_branch}/`;
    const resolve = (value, base) => {
      try {
        const url = new URL(value, base);
        return /^(https?|mailto):$/.test(url.protocol) ? url.href : "";
      } catch {
        return "";
      }
    };
    const copy = (node) => {
      if (node.nodeType === Node.TEXT_NODE) return [node.textContent];
      if (node.nodeType !== Node.ELEMENT_NODE) return [];
      const children = [...node.childNodes].flatMap(copy);
      const tag = node.localName;
      if (!README_TAGS.has(tag)) return children;
      const out = el(tag);
      for (const name of [
        "alt",
        "width",
        "height",
        "colspan",
        "rowspan",
        "align",
        "open",
      ])
        if (node.hasAttribute(name))
          out.setAttribute(name, node.getAttribute(name));
      if (tag === "a" && node.hasAttribute("href")) {
        out.href = resolve(node.getAttribute("href"), links);
        out.target = "_blank";
        out.rel = "noopener noreferrer";
      }
      if (tag === "img") out.src = resolve(node.getAttribute("src"), images);
      out.append(...children);
      return [out];
    };
    const host = el("div", "gh-readme");
    const article = el("article");
    article.append(...[...parsed.body.childNodes].flatMap(copy));
    host
      .attachShadow({ mode: "open" })
      .append(el("style", "", README_CSS), article);
    return host;
  }

  function repoPage(w, info, files, readme) {
    const page = el("div", "gh");
    page.append(el("h2", "", info.name), el("p", "", info.description || ""));
    const list = fileList(w, files);
    if (!readme) {
      page.append(list);
      return page;
    }
    const doc = readmeView(info, readme);
    const tabs = el("div", "gh-tabs");
    const choose = (showReadme) => {
      doc.hidden = !showReadme;
      list.hidden = showReadme;
      [...tabs.children].forEach((t, i) =>
        t.setAttribute("aria-pressed", String((i === 0) === showReadme)),
      );
    };
    tabs.append(
      button("", "Read me", () => choose(true)),
      button("", `Files (${files.length})`, () => choose(false)),
    );
    choose(true);
    page.classList.add("gh-repo");
    page.append(tabs, doc, list);
    return page;
  }

  async function showGitHub(w, url, id) {
    const [user, repo, kind, branch, ...rest] = url.pathname
      .split("/")
      .filter(Boolean);
    const path = rest.join("/");
    w.body.replaceChildren(el("p", "win-loading", "Fetching from GitHub…"));
    try {
      let page;
      if (!repo) {
        const [profile, repos] = await Promise.all([
          github(`/users/${user}`),
          github(`/users/${user}/repos?sort=pushed&per_page=100`),
        ]);
        page = profilePage(w, profile, repos);
      } else {
        const base = `/repos/${user}/${repo}`;
        const ref = branch ? `?ref=${branch}` : "";
        if (kind === "blob") {
          page = el("div", "gh");
          page.append(el("h2", "", decodeURIComponent(rest.at(-1))));
          if (/\.(png|jpe?g|gif|webp|svg)$/i.test(path)) {
            const image = el("img", "gh-image");
            image.src = `https://raw.githubusercontent.com/${user}/${repo}/${branch}/${path}`;
            image.alt = decodeURIComponent(rest.at(-1));
            page.append(image);
          } else {
            const text = await github(`${base}/contents/${path}${ref}`, "raw");
            page.append(
              el(
                "pre",
                "gh-code",
                text.includes("\0")
                  ? "This file can’t be previewed. Use the arrow button to open it on GitHub."
                  : text.slice(0, 200000),
              ),
            );
          }
        } else if (kind === "tree") {
          const files = await github(`${base}/contents/${path}${ref}`);
          page = el("div", "gh");
          page.append(
            el("h2", "", decodeURIComponent(path || repo)),
            fileList(w, files),
          );
        } else {
          const [info, files, readme] = await Promise.all([
            github(base),
            github(`${base}/contents`),
            github(`${base}/readme`, "html").catch(() => ""),
          ]);
          page = repoPage(w, info, files, readme);
        }
      }
      if (id === w.request) w.body.replaceChildren(page);
    } catch {
      if (id === w.request)
        note(
          w,
          "GitHub didn’t load",
          "The request failed or the hourly limit was reached.",
          anchor("win-button", "Open on GitHub", url.href),
        );
    }
  }

  function render(w) {
    const id = ++w.request;
    const url = new URL(w.url);
    const host = url.hostname.replace(/^www\./, "");
    const isMail = url.protocol === "mailto:";
    const parts = url.pathname.split("/").filter(Boolean);
    setName(w, w.past.length ? decodeURIComponent(parts.at(-1)) : w.name);
    w.address.textContent = pretty(w.url);
    w.external.href = w.url;
    w.external.hidden = isMail;
    w.back.disabled = !w.past.length;
    w.body.scrollTop = 0;

    if (isMail) {
      const email = decodeURIComponent(url.pathname);
      const copy = button("win-button", "Copy address", async () => {
        try {
          await navigator.clipboard.writeText(email);
          copy.textContent = "Copied";
        } catch {
          copy.textContent = "Select the address to copy it";
        }
      });
      const send = el("a", "win-button", "Open mail app");
      send.href = w.url;
      note(w, "Say hello", email, copy, send);
    } else if (host === "github.com") {
      showGitHub(w, url, id);
    } else if (BLOCKED[host]) {
      note(
        w,
        BLOCKED[host],
        `${BLOCKED[host]} doesn’t allow its pages to open inside other sites.`,
        anchor("win-button", `Open ${BLOCKED[host]}`, w.url),
      );
    } else {
      const frame = el("iframe", "win-site");
      const loading = el("p", "win-loading", "Loading…");
      frame.title = w.name;
      frame.setAttribute(
        "sandbox",
        "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads",
      );
      frame.addEventListener("load", () => loading.remove());
      frame.src = w.url;
      w.body.replaceChildren(loading, frame);
    }
  }

  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    if (
      !link ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      link.closest(".win") ||
      !/^(https?:|mailto:)/.test(link.getAttribute("href"))
    )
      return;
    // Small or short screens: only GitHub opens in a window. Other links
    // open normally so sites get the full screen.
    if (phone.matches && new URL(link.href).hostname !== "github.com") return;
    event.preventDefault();
    const name =
      link.querySelector("h3, strong")?.textContent.replace("✳", "").trim() ||
      link.getAttribute("aria-label")?.split(" ")[0] ||
      new URL(link.href).hostname;
    open(link.href, name, link);
  });

  document.addEventListener("keydown", (event) => {
    const top = visible()[0];
    if (event.key === "Escape" && top) close(top);
  });

  // Bring a window forward when its iframe receives focus
  window.addEventListener("blur", () => {
    setTimeout(() => {
      const node = document.activeElement?.closest?.(".win");
      const w = [...windows.values()].find((item) => item.node === node);
      if (w) front(w);
    });
  });

  window.addEventListener("resize", () =>
    windows.forEach((w) => !w.min && !phone.matches && place(w, w.x, w.y)),
  );

  window.addEventListener("popstate", () => {
    if (ignoring) {
      ignoring = false;
    } else {
      pushed = false;
      const top = visible()[0];
      if (top) return close(top);
    }
    sync();
  });
})();

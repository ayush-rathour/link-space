/*
  Link Space: project data and page behavior

  Project fields:
  - order: display position (unique); groups follow their first project
  - status: "live" | "demo" | "source_code" | "development" | "archived"
  - featured: adds the featured marker to the card
  - visible: false hides a project without deleting it
  Projects with status "archived" are also hidden.
*/

const projects = [
  {
    id: "techbrief",
    group: "Products",
    name: "TechBrief",
    description:
      "Headlines and short summaries from ten tech publishers, in one quiet place.",
    category: "TECH NEWS",
    tags: ["NEWS", "TECH", "WEB"],
    url: "https://techbrief.ayushrathour.site",
    status: "live",
    featured: true,
    visible: true,
    order: 1,
  },
  {
    id: "fintrack",
    group: "Products",
    name: "FinTrack",
    description:
      "A privacy-first way to track expenses, budgets and money habits.",
    category: "PERSONAL FINANCE",
    tags: ["FINANCE", "PWA", "OFFLINE"],
    category: "PERSONAL FINANCE",
    tags: ["FINANCE", "PWA", "OFFLINE"],
    url: "https://fintrack.ayushrathour.site",
    status: "live",
    featured: true,
    visible: true,
    order: 2,
  },
  {
    id: "readscape",
    group: "Products",
    name: "Readscape",
    description:
      "Read any PDF like a real book, with page turns, bookmarks and a shelf kept on your device.",
    category: "PDF READER",
    tags: ["READING", "PDF", "WEB"],
    url: "https://readscape.ayushrathour.site",
    status: "live",
    featured: false,
    visible: true,
    order: 3,
  },
  {
    id: "noviq",
    group: "Products",
    name: "NOVIQ",
    description:
      "Guides, systems and resources to help you learn, build and create.",
    category: "DIGITAL RESOURCE STORE",
    tags: ["PRODUCT", "EDUCATION", "WEB"],
    category: "DIGITAL RESOURCE STORE",
    tags: ["PRODUCT", "EDUCATION", "WEB"],
    url: "https://noviq.ayushrathour.site",
    status: "live",
    featured: false,
    visible: true,
    order: 4,
  },
  {
    id: "plainly",
    group: "Writing",
    name: "Plainly",
    description:
      "Clear explanations of complex ideas: stripped of jargon, written for people who just want to understand.",
    category: "EDITORIAL",
    tags: ["WRITING", "EXPLAINERS", "WEB"],
    category: "EDITORIAL",
    tags: ["WRITING", "EXPLAINERS", "WEB"],
    url: "https://plainly.ayushrathour.site",
    status: "live",
    featured: true,
    visible: true,
    order: 5,
  },
  {
    id: "devlog",
    group: "Writing",
    name: "DevLog",
    description:
      "A public developer journal: build notes, lessons learned and progress from the things I'm making.",
    category: "DEVELOPER JOURNAL",
    tags: ["BLOG", "BUILD LOG", "WEB"],
    category: "DEVELOPER JOURNAL",
    tags: ["BLOG", "BUILD LOG", "WEB"],
    url: "https://devlog.ayushrathour.site",
    status: "demo",
    featured: false,
    visible: true,
    order: 6,
  },
  {
    id: "python-utilities",
    group: "Code",
    name: "Python Utilities",
    description:
      "Practical Python command-line tools, from calculators to automation scripts.",
    category: "PYTHON CLI TOOLS",
    tags: ["PYTHON", "CLI", "AUTOMATION"],
    category: "PYTHON CLI TOOLS",
    tags: ["PYTHON", "CLI", "AUTOMATION"],
    url: "https://github.com/ayush-rathour/python-projects",
    status: "source_code",
    featured: false,
    visible: true,
    order: 7,
  },
  {
    id: "c-projects",
    group: "Code",
    name: "C Projects",
    description:
      "C programs focused on problem-solving, logic and core fundamentals.",
    category: "C PROGRAMMING",
    tags: ["C", "LOGIC", "PROGRAMMING"],
    category: "C PROGRAMMING",
    tags: ["C", "LOGIC", "PROGRAMMING"],
    url: "https://github.com/ayush-rathour/c-projects",
    status: "source_code",
    featured: false,
    visible: true,
    order: 8,
  },
];

const projectList = document.querySelector("#project-list");
const projectCount = document.querySelector("#project-count");
const year = document.querySelector("#year");
const copyButton = document.querySelector("#copy-page");
const toast = document.querySelector("#toast");

const escapeHTML = (value = "") =>
  String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[character],
  );

function statusMarkup(status) {
  const labels = {
    live: "LIVE",
    demo: "DEMO",
    source_code: "SOURCE CODE",
    development: "IN DEVELOPMENT",
    archived: "ARCHIVED",
  };
  const safeStatus = labels[status] ? status : "live";
  return `<span class="status ${safeStatus}"><i class="status-dot"></i>${labels[safeStatus]}</span>`;
}

function renderProjects() {
  const visibleProjects = projects
    .filter(
      (project) => project.visible !== false && project.status !== "archived",
    )
    .sort((a, b) => a.order - b.order);

  projectCount.textContent = `(${String(visibleProjects.length).padStart(2, "0")})`;

  const card = (project) => `
      <a class="project-card${project.featured ? " is-featured" : ""}" href="${escapeHTML(project.url)}"
         target="_blank" rel="noopener noreferrer">
        <div class="project-top">
          <span class="project-meta">${escapeHTML(project.category)}</span>
          ${statusMarkup(project.status)}
        </div>
        <div class="project-title-row">
          <h3>${escapeHTML(project.name)}${project.featured ? " ✳" : ""}</h3>
          <span class="project-arrow" aria-hidden="true">↗</span>
        </div>
        <p>${escapeHTML(project.description)}</p>
        <span class="project-host">${escapeHTML(project.url.replace("https://", ""))}</span>
        <div class="tags">${project.tags.map((tag) => `<span>${escapeHTML(tag)}</span>`).join("")}</div>
      </a>`;

  // Group projects, ordered by each group's first entry
  const groups = [...new Set(visibleProjects.map((project) => project.group))];
  projectList.innerHTML = groups
    .map(
      (group) => `
      <h3 class="group-title">${escapeHTML(group)}</h3>
      ${visibleProjects
        .filter((project) => project.group === group)
        .map(card)
        .join("")}`,
    )
    .join("");
}

let toastTimer;
function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("show"), 1900);
}

async function copyPageLink() {
  const pageURL = window.location.href;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(pageURL);
    } else {
      const temporaryInput = document.createElement("textarea");
      temporaryInput.value = pageURL;
      temporaryInput.setAttribute("readonly", "");
      temporaryInput.style.position = "absolute";
      temporaryInput.style.left = "-9999px";
      document.body.appendChild(temporaryInput);
      temporaryInput.select();
      const copied = document.execCommand("copy");
      temporaryInput.remove();
      if (!copied) throw new Error("Copy command failed");
    }
    showToast("Link Space URL copied");
  } catch {
    showToast("Unable to copy - please copy the URL from your browser");
  }
}

year.textContent = new Date().getFullYear();
renderProjects();
copyButton.addEventListener("click", copyPageLink);

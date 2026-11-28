"use strict";

const catalog = document.getElementById("catalog");
const cards = Array.from(catalog.querySelectorAll(".lighting-card"));
const search = document.getElementById("search");
const jump = document.getElementById("jump");
const guide = document.getElementById("guide");
const count = document.getElementById("count");
const noResults = document.getElementById("no-results");
const copyStatus = document.getElementById("copy-status");
const copyError = document.getElementById("copy-error");
const dialog = document.getElementById("image-dialog");
const largePhoto = document.getElementById("large-photo");
const dialogImage = largePhoto.parentElement;
const imageError = dialogImage.querySelector(".image-error");
const loader = dialogImage.querySelector(".loader");
const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
const formatNumber = new Intl.NumberFormat("fa-IR");
const copyChanges = new WeakMap();
let errorTimer;

function normalizeSearch(value) {
  return value.trim().toLowerCase()
    .replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15))
    .replace(/\s+/g, " ");
}

function filterCatalog() {
  const query = normalizeSearch(search.value);
  let visible = 0;

  for (const card of cards) {
    const number = card.dataset.lighting;
    const title = card.querySelector("h3").textContent.toLowerCase();
    const matches = (number + " " + title).includes(query) || String(Number(number)) === query;
    card.hidden = !matches;
    if (matches) visible++;
  }

  count.textContent = query
    ? `${formatNumber.format(visible)} از ${formatNumber.format(cards.length)} سبک`
    : `${formatNumber.format(cards.length)} سبک`;
  noResults.hidden = visible !== 0;
}

search.addEventListener("input", () => {
  jump.value = "";
  filterCatalog();
});

jump.addEventListener("change", () => {
  const card = document.getElementById(jump.value);
  if (!card) return;

  search.value = "";
  filterCatalog();
  card.scrollIntoView({ block: "start", behavior: motion.matches ? "auto" : "smooth" });
  card.querySelector(".photo-link").focus({ preventScroll: true });
});

function openGuideFromHash() {
  if (location.hash === "#guide") guide.open = true;
}

window.addEventListener("hashchange", openGuideFromHash);
document.querySelector('a[href="#guide"]').addEventListener("click", () => { guide.open = true; });

function copyWithSelection(value) {
  const field = document.createElement("textarea");
  const previousFocus = document.activeElement;
  const selection = window.getSelection();
  const previousRanges = [];

  for (let i = 0; selection && i < selection.rangeCount; i++) {
    previousRanges.push(selection.getRangeAt(i).cloneRange());
  }

  field.value = value;
  field.className = "clipboard-buffer";
  field.tabIndex = -1;
  field.readOnly = true;
  field.setAttribute("aria-label", "پرامپت");
  document.body.append(field);

  try {
    field.focus({ preventScroll: true });
    field.select();
    field.setSelectionRange(0, value.length);
    return document.execCommand("copy") === true;
  } catch {
    return false;
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
    if (selection && previousRanges.length) {
      selection.removeAllRanges();
      for (const range of previousRanges) selection.addRange(range);
    }
  }
}

async function writePrompt(value) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Browser permissions or the embedding context can reject the modern API.
    }
  }

  return copyWithSelection(value);
}

function renderCopyState(button, label, state) {
  const title = button.closest(".lighting-card").querySelector("h3").textContent;
  button.classList.toggle("is-copied", state === "copied");
  button.classList.toggle("is-failed", state === "failed");
  button.querySelector(".copy-label").textContent = label;
  button.setAttribute("aria-label", `${label}: ${title}`);
}

async function copyPrompt(button) {
  const previousChange = copyChanges.get(button);
  if (previousChange?.pending) return;
  clearTimeout(previousChange?.timeout);

  const change = { pending: true };
  copyChanges.set(button, change);

  const prompt = document.getElementById(button.dataset.copy).textContent;
  const copied = await writePrompt(prompt);
  change.pending = false;
  if (copied) {
    try {
      const card = button.closest(".lighting-card");
      if (typeof window.ap === "function") {
        window.ap("track", "prompt_copy", {
          lighting_name: card.querySelector("h3").textContent.trim(),
          lighting_id: card.dataset.lighting,
          tool: "lighting_lab"
        });
      }
    } catch {
      // Analytics must never interrupt copying or its confirmation.
    }
  }

  renderCopyState(button, copied ? "COPIED ✓" : "TRY AGAIN", copied ? "copied" : "failed");
  clearTimeout(errorTimer);
  copyError.hidden = copied;
  copyStatus.textContent = copied ? "پرامپت کپی شد." : copyError.textContent;
  errorTimer = setTimeout(() => {
    copyError.hidden = true;
    copyStatus.textContent = "";
  }, 4000);

  change.timeout = setTimeout(() => {
    renderCopyState(button, "COPY PROMPT", "");
    copyChanges.delete(button);
  }, 2000);
}

function openPhoto(link) {
  const title = link.closest(".lighting-card").querySelector("h3").textContent;
  document.getElementById("dialog-title").textContent = title;
  dialogImage.classList.remove("is-ready");
  loader.hidden = false;
  imageError.hidden = true;
  largePhoto.alt = title;
  largePhoto.src = link.href;
  dialog.showModal();

  if (largePhoto.complete && largePhoto.naturalWidth > 0) {
    dialogImage.classList.add("is-ready");
  }
}

largePhoto.addEventListener("load", () => dialogImage.classList.add("is-ready"));
largePhoto.addEventListener("error", () => {
  if (!largePhoto.hasAttribute("src")) return;
  loader.hidden = true;
  imageError.hidden = false;
});
dialog.addEventListener("close", () => {
  largePhoto.removeAttribute("src");
});
dialog.addEventListener("click", event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) {
    dialog.close();
  }
});

catalog.addEventListener("click", event => {
  const button = event.target.closest("[data-copy]");
  if (button) {
    copyPrompt(button);
    return;
  }

  const link = event.target.closest(".photo-link");
  if (!link || typeof dialog.showModal !== "function" ||
      event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  event.preventDefault();
  openPhoto(link);
});

document.querySelectorAll("[data-copy]").forEach(button => { button.hidden = false; });
document.getElementById("library-controls").hidden = false;
openGuideFromHash();

if (!motion.matches && "IntersectionObserver" in window) {
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("is-visible");
      reveal.unobserve(entry.target);
    }
  }, { threshold: .04 });

  document.querySelectorAll("[data-reveal], .lighting-card").forEach(element => {
    if (element.getBoundingClientRect().top < innerHeight) return;
    element.classList.add("will-reveal");
    reveal.observe(element);
  });
}

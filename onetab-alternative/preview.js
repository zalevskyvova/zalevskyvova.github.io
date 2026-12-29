(() => {
  "use strict";

  const input = document.getElementById("file");
  const choose = document.getElementById("choose-file");
  const clear = document.getElementById("clear-file");
  const heading = document.getElementById("preview-heading");
  const status = document.getElementById("preview-status");
  const tree = document.getElementById("tree");
  const sample = document.getElementById("sample-text").textContent;
  const maxShown = 40;
  let selection = 0;

  function count(n, noun) {
    return n + " " + noun + (n === 1 ? "" : "s");
  }

  function render(text) {
    const { stats, nodes } = TabSpineOneTab.parseOneTabText(text);
    const fragment = document.createDocumentFragment();
    let list;
    let shown = 0;
    for (const node of nodes) {
      if (shown >= maxShown) break;
      if (node.type === "window") {
        const group = document.createElement("details");
        group.open = true;
        const label = document.createElement("summary");
        label.textContent = node.title;
        const total = document.createElement("span");
        total.textContent = count(node.childIds.length, "tab");
        label.append(total);
        list = document.createElement("ul");
        group.append(label, list);
        fragment.append(group);
      } else {
        const item = document.createElement("li");
        item.dir = "auto";
        item.textContent = node.title;
        list.append(item);
        shown++;
      }
    }
    tree.replaceChildren(fragment);
    tree.scrollTop = 0;
    status.textContent = count(stats.windows, "saved window") + " / " + count(stats.tabs, "tab") +
      (shown < stats.tabs ? ". Showing the first " + shown + " tabs." : "");
  }

  function showSample() {
    selection++;
    input.value = "";
    clear.hidden = true;
    heading.textContent = "Sample tree";
    status.classList.remove("error");
    render(sample);
  }

  function showError(message) {
    status.classList.add("error");
    status.textContent = message;
  }

  choose.addEventListener("click", () => input.click());
  clear.addEventListener("click", () => {
    showSample();
    choose.focus();
  });
  input.addEventListener("change", async () => {
    const file = input.files[0];
    if (!file) return;
    const current = ++selection;
    input.value = "";
    tree.replaceChildren();
    heading.textContent = "Your preview";
    clear.hidden = false;
    status.classList.remove("error");
    status.textContent = "Reading locally...";
    if (!/\.txt$/i.test(file.name)) return showError("Choose a OneTab .txt export.");
    if (file.size > 2 * 1024 * 1024) return showError("Choose a smaller copy for this preview (up to 2 MiB).");

    let text;
    try {
      text = await file.text();
    } catch {
      if (current === selection) showError("Could not read the file. Choose a local copy and try again.");
      return;
    }
    if (current !== selection) return;
    // Bound the number of nodes even for a file full of very short URLs.
    if ((text.match(/^[^\S\r\n]*\S/gm) || []).length > 10000) {
      return showError("Preview up to 10,000 tabs at a time. Try a smaller copy.");
    }
    try {
      render(text);
    } catch (error) {
      showError(error.message);
    }
  });
  window.addEventListener("pagehide", showSample);
  showSample();
  document.querySelector(".preview").hidden = false;
})();

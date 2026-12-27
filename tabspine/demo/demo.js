(() => {
  "use strict";

  const sample = TabSpineSample;
  const byId = id => document.getElementById(id);
  const tree = byId("tree");
  const editor = document.querySelector("dialog");
  const input = byId("text");
  const save = byId("save");
  const restore = byId("restore");
  const reopen = byId("reopen");
  const move = byId("move");
  const note = byId("note");
  const message = byId("message");
  let state, selected, dragging, moving, justClosed;

  function reset() {
    state = sample.createSampleTree();
    selected = "sample_tab_trip";
    dragging = null;
    moving = false;
    input.value = "";
    render("Choose Save & Close. The three tabs will close, but the plan and its note will stay together.");
    tree.scrollTop = 0;
  }

  function title(node) {
    if (node.id === "sample_win_saved") return "Reading Session";
    if (node.id === "sample_win_live") return "Active Research";
    if (node.id === "sample_tab_docs") return "Product Docs Research";
    return node.title;
  }

  function branch(id) {
    const node = state.nodes[id];
    return [node, ...node.childIds.flatMap(branch)];
  }

  function count(nodes, status) {
    return nodes.filter(n => n.type === "tab" && n.state === status).length;
  }

  function tabs(n) {
    return n === 1 ? "1 tab" : n + " tabs";
  }

  function makeButton(label, className) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = className;
    el.setAttribute("aria-label", label);
    return el;
  }

  function row(id) {
    const node = state.nodes[id];
    const item = document.createElement("li");
    const line = document.createElement("div");
    line.className = "row " + node.type;
    line.dataset.id = id;
    item.append(line);
    if (node.childIds.length) {
      const toggle = makeButton((node.collapsed ? "Expand " : "Collapse ") + title(node), "toggle");
      toggle.setAttribute("aria-expanded", String(!node.collapsed));
      toggle.onclick = () => {
        if (!moving && branch(id).some(n => n.id === selected)) selected = id;
        state = sample.sampleToggleCollapse(state, id);
        render(moving ? message.textContent : "");
        tree.querySelector('[data-id="' + id + '"] .toggle').focus();
      };
      line.append(toggle);
      if (!node.collapsed) {
        const children = document.createElement("ul");
        children.append(...node.childIds.map(row));
        item.append(children);
      }
    }
    const label = title(node);
    const button = makeButton(label + (node.type === "tab" ? ", " + node.state : ""), "select");
    button.setAttribute("aria-pressed", String(selected === id));
    const name = document.createElement("span");
    name.textContent = label;
    button.append(name);
    if (node.type === "tab") {
      const badge = document.createElement("span");
      badge.className = "badge " + node.state;
      badge.textContent = node.state;
      button.append(badge);
    }
    button.onclick = event => {
      if (moving) return moveUnder(selected, id);
      selected = id;
      render();
      if (event.detail === 0) document.querySelector(".controls button:not([hidden])").focus();
      else focusRow();
    };
    line.append(button);
    line.draggable = !moving && node.type !== "window";
    line.ondragstart = event => {
      dragging = id;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", id);
    };
    line.ondragend = () => { dragging = null; };
    line.ondragover = event => {
      if (!dragging || dragging === id) return;
      event.preventDefault();
      line.classList.add("over");
    };
    line.ondragleave = event => {
      if (!line.contains(event.relatedTarget)) line.classList.remove("over");
    };
    line.ondrop = event => {
      event.preventDefault();
      if (dragging) moveUnder(dragging, id);
      dragging = null;
    };
    return item;
  }

  function focusRow() {
    const selectedRow = tree.querySelector('[aria-pressed="true"]');
    selectedRow?.focus({ preventScroll: true });
    selectedRow?.scrollIntoView({ block: "nearest" });
  }

  function moveUnder(source, target) {
    const next = sample.sampleMoveNode(state, source, target, "inside");
    moving = false;
    selected = source;
    const saved = count(branch(source), "open");
    const destination = title(state.nodes[target]);
    if (state === next) {
      render("A branch cannot move inside itself. Choose another destination.");
    } else {
      state = next;
      const closed = saved - count(branch(source), "open");
      render("Moved under " + destination + "." + (closed ? " Saved " + tabs(closed) + " in the closed window." : ""));
    }
    focusRow();
  }

  function render(hint = "", closedIds = []) {
    const node = state.nodes[selected];
    const nodes = Object.values(state.nodes);
    const items = branch(selected);
    const open = count(items, "open");
    const saved = count(items, "saved");
    byId("total").textContent = count(nodes, "open") + " open / " + count(nodes, "saved") + " saved";
    byId("kind").textContent = moving ? "Moving" : "Selected " + (items.length > 1 ? "branch" : node.type);
    byId("title").textContent = title(node);
    save.hidden = moving || !open;
    save.textContent = "Save & Close (" + open + ")";
    restore.hidden = moving || !saved;
    restore.textContent = items.length === 1 ? "Open tab" : "Restore branch (" + saved + ")";
    note.hidden = moving;
    move.hidden = node.type === "window";
    move.textContent = moving ? "Cancel move" : "Move";
    justClosed = closedIds;
    reopen.hidden = !justClosed.length;
    message.textContent = hint;
    tree.replaceChildren(...state.rootIds.map(row));
  }

  save.onclick = () => {
    const result = sample.sampleSaveAndClose(state, selected);
    state = result.tree;
    render("Just closed " + tabs(result.savedTabIds.length) + ".", result.savedTabIds);
    reopen.focus();
  };
  function finishRestore(result) {
    state = result.tree;
    render("Reopened " + tabs(result.restoredCount) + ". Try adding a note or moving a tab.");
    save.focus();
  }
  reopen.onclick = () => {
    if (!justClosed.length) return;
    const windowId = state.nodes[selected].type === "window" ? selected : undefined;
    finishRestore(sample.sampleRestoreTabs(state, justClosed, windowId));
  };
  restore.onclick = () => finishRestore(sample.sampleRestoreBranch(state, selected));
  move.onclick = () => {
    moving = !moving;
    render(moving ? "Choose a destination row. Moving into a closed window saves open tabs." : "");
    if (moving) focusRow();
  };
  document.addEventListener("keydown", event => {
    if (moving && event.key === "Escape") {
      move.click();
      move.focus();
    }
  });
  note.onclick = () => {
    input.value = "";
    editor.showModal();
    input.focus();
  };
  byId("cancel").onclick = () => editor.close();
  editor.querySelector("form").onsubmit = event => {
    event.preventDefault();
    if (!input.value.trim()) return input.focus();
    if (state.nodes[selected].collapsed) state = sample.sampleToggleCollapse(state, selected);
    const result = sample.sampleAddNote(state, selected, input.value);
    state = result.tree;
    editor.close();
    render("Note added. It stays with this branch until you reset the demo.");
    tree.querySelector('[data-id="' + result.noteId + '"]').scrollIntoView({ block: "nearest" });
  };
  byId("reset").onclick = reset;
  reset();
  byId("workspace").hidden = false;
})();

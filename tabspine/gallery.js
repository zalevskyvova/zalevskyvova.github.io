(() => {
  const tabs = [...document.querySelectorAll(".switcher [role=tab]")];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute("aria-controls")));
  const dialog = document.getElementById("viewer");
  const viewport = dialog.querySelector(".viewport");
  const title = document.getElementById("viewer-title");
  const zoom = document.getElementById("zoom");
  const zoomIn = zoom.textContent;
  const close = document.getElementById("close-viewer");
  const previous = document.getElementById("previous");
  let current = 0;

  const compact = matchMedia("(max-width: 820px)");
  function orientTabs() {
    tabs[0].parentElement.setAttribute("aria-orientation", compact.matches ? "horizontal" : "vertical");
  }
  compact.addEventListener("change", orientTabs);
  orientTabs();

  function select(index) {
    tabs.forEach((tab, i) => {
      tab.tabIndex = i === index ? 0 : -1;
      tab.setAttribute("aria-selected", i === index);
      panels[i].hidden = i !== index;
    });
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", event => {
      event.preventDefault();
      select(i);
    });
    tab.addEventListener("keydown", event => {
      const last = tabs.length - 1;
      const target = {
        ArrowRight: (i + 1) % tabs.length, ArrowDown: (i + 1) % tabs.length,
        ArrowLeft: (i + last) % tabs.length,
        ArrowUp: (i + last) % tabs.length,
        Home: 0, End: last, " ": i
      }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      select(target);
      tabs[target].focus();
    });
  });
  select(0);

  // In browsers without a modal dialog, the links open the original PNGs.
  if (!dialog.showModal) return;

  function setZoom(large) {
    viewport.classList.toggle("full-size", large);
    zoom.textContent = large ? (zoom.dataset.out || "Zoom out") : zoomIn;
    viewport.tabIndex = large ? 0 : -1;
    if (!large && document.activeElement === viewport) zoom.focus({ preventScroll: true });
    viewport.scrollTo(0, 0);
  }

  function show(index) {
    current = (index + panels.length) % panels.length;
    const picture = panels[current].querySelector("picture").cloneNode(true);
    picture.querySelector("img").loading = "eager";
    viewport.replaceChildren(picture);
    title.textContent = (current + 1) + " / " + panels.length + "   " + tabs[current].querySelector(".wide").textContent;
    setZoom(false);
  }

  document.querySelectorAll(".zoom-shot").forEach(link => {
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      show(panels.findIndex(panel => panel.querySelector(".zoom-shot").href === link.href));
      dialog.showModal();
    });
  });
  zoom.onclick = () => setZoom(viewport.tabIndex !== 0);
  viewport.onclick = event => {
    if (viewport.tabIndex === 0) return setZoom(false);
    const image = viewport.querySelector("img").getBoundingClientRect();
    const x = (event.clientX - image.left) / image.width;
    const y = (event.clientY - image.top) / image.height;
    setZoom(true);
    viewport.scrollTo(
      x * viewport.scrollWidth - viewport.clientWidth / 2,
      y * viewport.scrollHeight - viewport.clientHeight / 2
    );
  };
  previous.onclick = () => show(current - 1);
  document.getElementById("next").onclick = () => show(current + 1);
  close.onclick = () => dialog.close();
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("keydown", event => {
    if (event.target !== viewport && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      event.preventDefault();
      show(current + (event.key === "ArrowLeft" ? -1 : 1));
    }
    if (event.key === "Tab") {
      const last = viewport.tabIndex === 0 ? viewport : close;
      if (event.shiftKey && document.activeElement === previous) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        previous.focus();
      }
    }
  });
})();

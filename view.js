const filters = [...document.querySelectorAll("[data-filter]")];
const input = document.querySelector("input");
const reset = document.querySelector("#reset");
let active = "All";
function update() {
  reset.disabled = active === "All" && !input.value;
  let n = 0;
  const query = input.value.trim().toLowerCase();
  document.body.classList.toggle("archive", active === "Archive");
  for (const b of filters)
    b.setAttribute("aria-pressed", b.dataset.filter === active);
  for (const section of document.querySelectorAll("article")) {
    const rows = section.querySelectorAll("tbody tr");
    let matches = 0;
    let inFilter = 0;
    for (const row of rows) {
      const ok =
        active === "All" ||
        row.dataset.status === (active === "Archive" ? "Included" : active);
      if (ok) inFilter++;
      row.hidden = !ok || !row.textContent.toLowerCase().includes(query);
      if (!row.hidden) matches++;
    }
    n += matches;
    const empty = section.querySelector(".empty");
    empty.hidden = matches > 0;
    if (!matches && rows.length) {
      if (active === "Archive" && empty.hasAttribute("data-empty-archive"))
        empty.textContent = "No files in this archive. Check Hidden and Excluded.";
      else if (query && inFilter)
        empty.textContent = "No files match your search.";
      else empty.textContent = "No matches for this filter.";
    }
  }
  document.querySelector("output").textContent =
    n + (n === 1 ? " row" : " rows");
}
for (const b of filters)
  b.onclick = () => {
    active = b.dataset.filter;
    update();
  };
input.oninput = update;
reset.onclick = () => {
  active = "All";
  input.value = "";
  update();
  input.focus();
};
input.onkeydown = (event) => {
  if (event.key === "Escape" && input.value && !event.isComposing) {
    event.preventDefault();
    input.value = "";
    update();
  }
};
const theme = document.querySelector("#theme");
theme.onclick = () => {
  theme.textContent = document.body.classList.toggle("light")
    ? "Dark mode"
    : "Light mode";
};
update();

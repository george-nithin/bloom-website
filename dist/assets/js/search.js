(() => {
  const input = document.getElementById('library-search');
  const status = document.getElementById('search-status');
  const resultsWrap = document.getElementById('search-results-container');
  const resultsGrid = document.getElementById('search-results-grid');
  const defaultContent = document.getElementById('library-default-content');
  if (!input || !resultsWrap || !resultsGrid || !defaultContent) return;

  let index = null;
  let activeCategory = 'all';

  async function loadIndex() {
    if (index) return index;
    const res = await fetch('/search-index.json');
    if (!res.ok) throw new Error('Unable to load search index');
    index = await res.json();
    return index;
  }

  function escapeText(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
  }

  function renderResults(items, query) {
    if (!query && activeCategory === 'all') {
      resultsWrap.hidden = true;
      defaultContent.hidden = false;
      if (status) status.textContent = '';
      return;
    }

    defaultContent.hidden = true;
    resultsWrap.hidden = false;

    if (items.length === 0) {
      if (status) status.textContent = 'No matching articles found.';
      resultsGrid.innerHTML =
        '<div class="search-empty"><p>No articles matched your search. Try a broader term like <strong>period</strong>, <strong>ovulation</strong>, or <strong>pregnancy</strong>.</p></div>';
      return;
    }

    if (status) status.textContent = `Showing ${items.length} article${items.length === 1 ? '' : 's'}.`;
    resultsGrid.innerHTML = items
      .slice(0, 24)
      .map(
        (item) => `<article class="card">
  <div class="card-media">
    <a href="${escapeText(item.url)}" tabindex="-1" aria-hidden="true">
      <img src="${escapeText(item.image || '/assets/learn.jpg')}" alt="${escapeText(item.title)}" width="640" height="400" loading="lazy" decoding="async">
    </a>
  </div>
  <div class="card-body">
    <span class="card-tag">${escapeText(item.categoryName || item.category)}</span>
    <h3><a href="${escapeText(item.url)}">${escapeText(item.title)}</a></h3>
    <p>${escapeText(item.description)}</p>
  </div>
</article>`
      )
      .join('');
  }

  async function runSearch() {
    const q = input.value.trim().toLowerCase();
    if (!q && activeCategory === 'all') {
      renderResults([], '');
      return;
    }
    try {
      const data = await loadIndex();
      const terms = q.split(/\s+/).filter(Boolean);
      const matches = data.filter((item) => {
        if (activeCategory !== 'all' && item.category !== activeCategory) return false;
        if (terms.length === 0) return true;
        const hay = `${item.title} ${item.description} ${item.categoryName} ${(item.keywords || []).join(' ')}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      });
      renderResults(matches, q);
    } catch {
      if (status) status.textContent = 'Search is temporarily unavailable.';
    }
  }

  let timer = null;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(runSearch, 120);
  });

  document.querySelectorAll('[data-category-filter]').forEach((el) => {
    el.addEventListener('click', (e) => {
      const cat = el.getAttribute('data-category-filter');
      if (cat === 'all') {
        e.preventDefault();
        activeCategory = 'all';
        document.querySelectorAll('[data-category-filter]').forEach((c) => {
          c.classList.toggle('active', c.getAttribute('data-category-filter') === 'all');
        });
        runSearch();
      }
    });
  });
})();

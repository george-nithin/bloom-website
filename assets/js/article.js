(() => {
  const bar = document.querySelector('.reading-progress');
  const article = document.querySelector('.article-main');
  if (bar && article) {
    const update = () => {
      const rect = article.getBoundingClientRect();
      const total = article.offsetHeight - window.innerHeight * 0.5;
      if (total <= 0) return;
      const progressed = Math.min(1, Math.max(0, -rect.top / total));
      bar.style.width = `${Math.round(progressed * 100)}%`;
    };
    window.addEventListener('scroll', update, { passive: true });
    update();
  }

  document.querySelectorAll('[data-copy-link]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const url = btn.getAttribute('data-copy-link');
      if (!url) return;
      try {
        await navigator.clipboard.writeText(url);
        const orig = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = orig; }, 2000);
      } catch {
        // Fallback: no-op
      }
    });
  });

  document.querySelectorAll('[data-native-share]').forEach((btn) => {
    if (typeof navigator.share === 'function') {
      btn.hidden = false;
      btn.addEventListener('click', async () => {
        try {
          await navigator.share({
            title: btn.getAttribute('data-share-title') || document.title,
            url: btn.getAttribute('data-native-share') || window.location.href
          });
        } catch {
          // User cancelled
        }
      });
    }
  });
})();

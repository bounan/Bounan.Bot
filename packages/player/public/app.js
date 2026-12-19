const webApp = window.Telegram?.WebApp;
const searchForm = document.getElementById('search-form');
const query = document.getElementById('query');
const titles = document.getElementById('titles');
const selection = document.getElementById('selection');
const title = document.getElementById('title');
const dub = document.getElementById('dub');
const episodes = document.getElementById('episodes');
const more = document.getElementById('more');
const postForm = document.getElementById('post-form');
const postLink = document.getElementById('post-link');
const status = document.getElementById('status');
const player = document.getElementById('player');
const fallback = document.getElementById('fallback');
let originalUrl;
let animeId;
let next;
let busy = false;

const call = (name, input) =>
  new Promise((resolve, reject) => {
    if (!webApp?.Serverless?.call || !webApp.initData) {
      reject(new Error('Open this Mini App in a supported Telegram client.'));
      return;
    }
    const timeout = window.setTimeout(() => reject(new Error('Request timed out. Try again.')), 30000);
    try {
      webApp.Serverless.call(name, input, (error, result) => {
        window.clearTimeout(timeout);
        if (error) {
          reject(new Error(error.type === 'ENDPOINT_ERROR' ? error.message : 'Service temporarily unavailable.'));
          return;
        }
        resolve(result);
      });
    } catch (error) {
      window.clearTimeout(timeout);
      reject(error);
    }
  });

const catalog = (operation, input = {}) => call('catalog', { ...input, operation });

const resetPlayer = () => {
  originalUrl = undefined;
  fallback.hidden = true;
  player.replaceChildren();
  for (const button of episodes.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', 'false');
  }
};

const renderPost = ({ post, url }) => {
  originalUrl = url;
  fallback.hidden = false;
  const script = document.createElement('script');
  script.src = 'https://telegram.org/js/telegram-widget.js?22';
  script.async = true;
  script.dataset.telegramPost = post;
  script.dataset.width = '100%';
  script.dataset.dark = webApp?.colorScheme === 'dark' ? '1' : '0';
  script.addEventListener('error', () => {
    if (script.isConnected) {
      status.textContent = 'Widget unavailable. Open the original post.';
    }
  });
  player.replaceChildren(script);
  status.textContent = 'If playback is unavailable, open the original post.';
};

const withLoading = async (operation) => {
  if (busy) {
    return;
  }
  busy = true;
  document.querySelectorAll('main button, main select, main input').forEach((element) => {
    element.disabled = true;
  });
  status.textContent = 'Loading…';
  try {
    await operation();
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Unable to load.';
  } finally {
    busy = false;
    document.querySelectorAll('main button, main select, main input').forEach((element) => {
      element.disabled = false;
    });
    dub.disabled = !dub.options.length;
  }
};

const makeButton = (text, onClick) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  button.addEventListener('click', () => void withLoading(onClick));
  return button;
};

const loadPage = async (append = false) => {
  if (!append) {
    episodes.replaceChildren();
    next = undefined;
    more.hidden = true;
    resetPlayer();
  }
  const result = await catalog('episodes', { myAnimeListId: animeId, dub: dub.value, after: next });
  for (const item of result.episodes) {
    const button = makeButton(String(item.episode), async () => {
      resetPlayer();
      // Re-resolve on selection: Publisher may have reordered the original Telegram posts.
      const current = await catalog('episode', { myAnimeListId: animeId, dub: dub.value, episode: item.episode });
      if (!current.episodes.length) {
        status.textContent = 'This episode is no longer published. Refresh the list.';
        return;
      }
      button.setAttribute('aria-pressed', 'true');
      renderPost(current.episodes[0]);
    });
    button.setAttribute('aria-pressed', 'false');
    episodes.append(button);
  }
  next = result.next;
  more.hidden = next === undefined;
  status.textContent = episodes.children.length
    ? 'Select an episode.'
    : next === undefined
      ? 'No published episodes.'
      : 'No published episodes on this page. Load more to continue.';
};

const openTitle = async (item) => {
  animeId = item.id;
  selection.hidden = false;
  title.textContent = item.title;
  dub.replaceChildren();
  episodes.replaceChildren();
  more.hidden = true;
  resetPlayer();
  const result = await catalog('dubs', { myAnimeListId: animeId });
  for (const name of result.dubs) {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    dub.append(option);
  }
  if (!dub.options.length) {
    status.textContent = 'No registered dubs. Use the bot to request a title.';
    return;
  }
  await loadPage();
};

searchForm.addEventListener('submit', (event) => {
  event.preventDefault();
  void withLoading(async () => {
    titles.replaceChildren();
    selection.hidden = true;
    resetPlayer();
    const result = await catalog('search', { query: query.value });
    for (const item of result.titles) {
      const label = item.year ? item.title + ' (' + item.year + ')' : item.title;
      titles.append(makeButton(label, () => openTitle(item)));
    }
    status.textContent = titles.children.length ? 'Select a title.' : 'No titles found.';
  });
});

dub.addEventListener('change', () => void withLoading(() => loadPage()));
more.addEventListener('click', () => void withLoading(() => loadPage(true)));

postForm.addEventListener('submit', (event) => {
  event.preventDefault();
  void withLoading(async () => {
    resetPlayer();
    renderPost(await call('resolvePost', { link: postLink.value }));
  });
});

fallback.addEventListener('click', () => {
  if (originalUrl && webApp?.openTelegramLink) {
    webApp.openTelegramLink(originalUrl);
  }
});

webApp?.ready();
webApp?.expand();

if (webApp?.initData && webApp.Serverless?.call) {
  status.textContent = 'Search by title or use playback diagnostics.';
  const start = webApp.initDataUnsafe?.start_param;
  if (start) {
    postLink.value = start;
    void withLoading(async () => renderPost(await call('resolvePost', { link: start })));
  }
} else {
  for (const element of document.querySelectorAll('main button, main select, main input')) {
    element.disabled = true;
  }
}

const webApp = window.Telegram?.WebApp;
const form = document.getElementById('post-form');
const input = document.getElementById('post-link');
const submit = document.getElementById('submit-button');
const status = document.getElementById('status');
const player = document.getElementById('player');
const fallback = document.getElementById('fallback');

const resolvePost = (link) =>
  new Promise((resolve, reject) => {
    if (!webApp?.Serverless?.call || !webApp.initData) {
      reject(new Error('Open this Mini App in a supported Telegram client.'));
      return;
    }

    const timeout = window.setTimeout(() => reject(new Error('Telegram request timed out. Try again.')), 15000);
    webApp.Serverless.call('resolvePost', { link }, (error, result) => {
      window.clearTimeout(timeout);
      if (error) {
        reject(new Error(error.type === 'ENDPOINT_ERROR' ? error.message : 'Telegram request failed.'));
        return;
      }

      resolve(result);
    });
  });

const renderPost = ({ post, url }) => {
  fallback.href = url;
  fallback.hidden = false;

  const script = document.createElement('script');
  script.src = 'https://telegram.org/js/telegram-widget.js?22';
  script.async = true;
  script.dataset.telegramPost = post;
  script.dataset.width = '100%';
  script.dataset.dark = webApp?.colorScheme === 'dark' ? '1' : '0';
  script.addEventListener('error', () => {
    status.textContent = 'Widget unavailable. Open the original post.';
  });
  player.replaceChildren(script);
  status.textContent = 'Post loaded. If playback is unavailable, open the original.';
};

const openPost = async (link) => {
  submit.disabled = true;
  fallback.hidden = true;
  player.replaceChildren();
  status.textContent = 'Loading…';
  try {
    renderPost(await resolvePost(link));
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Unable to open post.';
  } finally {
    submit.disabled = false;
  }
};

form.addEventListener('submit', (event) => {
  event.preventDefault();
  void openPost(input.value);
});

fallback.addEventListener('click', (event) => {
  if (webApp?.openTelegramLink) {
    event.preventDefault();
    webApp.openTelegramLink(fallback.href);
  }
});

webApp?.ready();
webApp?.expand();

if (webApp?.initData && webApp.Serverless?.call) {
  status.textContent = 'Enter a public Telegram video post link.';
  const start = webApp.initDataUnsafe?.start_param;
  if (start) {
    input.value = start;
    void openPost(start);
  }
} else {
  submit.disabled = true;
}

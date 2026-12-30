const username = '[a-zA-Z][a-zA-Z0-9_]{3,31}';
const id = '[1-9][0-9]{0,9}';
const linkPattern = new RegExp(
  '^https://t\\.me/(?:s/)?(' + username + ')/(?:(' + id + ')/)?(' + id + ')(?:\\?[^#\\s]*)?$',
);
const startPattern = new RegExp('^p_(' + username + ')_(' + id + ')$');

const validateId = (value) => {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 2147483647) {
    throw new Error('Invalid message ID');
  }
};

export const parsePostReference = (input) => {
  if (typeof input !== 'string' || input.length > 512) {
    throw new Error('Invalid post reference');
  }

  const value = input.trim();
  const link = linkPattern.exec(value);
  const start = startPattern.exec(value);
  if (!link && !start) {
    throw new Error('Expected a public Telegram post link');
  }

  const group = (link ? link[1] : start[1]).toLowerCase();
  const threadId = link?.[2];
  const messageId = link ? link[3] : start[2];
  validateId(messageId);
  if (threadId) {
    validateId(threadId);
  }

  return {
    post: `${group}/${messageId}`,
    url: `https://t.me/${group}/${threadId ? `${threadId}/` : ''}${messageId}`,
  };
};

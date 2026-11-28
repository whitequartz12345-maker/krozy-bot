const SHORTCODES = {
  check: '✅',
  white_check_mark: '✅',
  x: '❌',
  red_x: '❌',
  cross: '❌',
  thumbsup: '👍',
  '+1': '👍',
  thumbsdown: '👎',
  '-1': '👎',
  heart: '❤️',
  fire: '🔥',
  warning: '⚠️',
  tada: '🎉',
  eyes: '👀',
  star: '⭐',
  rocket: '🚀',
  skull: '💀',
  clown: '🤡',
};

const SHORT_RE = /:(check|white_check_mark|x|red_x|cross|thumbsup|\+1|thumbsdown|-1|heart|fire|warning|tada|eyes|star|rocket|skull|clown):/gi;
const CUSTOM_RE = /<a?:\w{2,32}:\d{5,25}>/g;
const RAW_RE = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu;

export function expandShortcodes(value) {
  return String(value || '').replace(SHORT_RE, (match, key) => SHORTCODES[key.toLowerCase()] || match);
}

export function detectReactions(...parts) {
  const text = expandShortcodes(parts.filter(Boolean).join('\n'));
  const out = [];
  const push = (emoji) => {
    if (emoji && !out.includes(emoji)) out.push(emoji);
  };

  for (const match of text.matchAll(SHORT_RE)) push(SHORTCODES[match[1].toLowerCase()]);
  for (const match of text.matchAll(CUSTOM_RE)) push(match[0]);
  for (const match of text.matchAll(RAW_RE)) push(match[0]);
  return out.slice(0, 10);
}

export function parseReactions(input) {
  return detectReactions(input);
}

export function mergeReactions(...groups) {
  const out = [];
  for (const group of groups) {
    for (const emoji of group || []) {
      if (emoji && !out.includes(emoji)) out.push(emoji);
      if (out.length === 10) return out;
    }
  }
  return out;
}

export async function reactToMessage(message, reactions) {
  for (const emoji of reactions || []) {
    await message.react(emoji).catch(() => {});
  }
  return message;
}

import crypto from 'node:crypto';

export const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const AVATAR_POOL = [
  '🦊', '🐼', '🐨', '🐯', '🦁', '🐸', '🐙', '🦉',
  '🦝', '🦄', '🐝', '🐧', '🐹', '🐰', '🐻', '🐺'
];

export const ALLOWED_EMOTES = ['😂', '😱', '💣', '👍'];

export const ALLOWED_PHRASES = [
  '别炸我！',
  '我有否决',
  '快抽牌！',
  '放过我吧',
  '我是好人！',
  '这队有问题',
  '相信我！',
  '快投票！'
];

export const BOT_NAMES = [
  '电脑·阿橘',
  '电脑·煤球',
  '电脑·奶糖',
  '电脑·波斯',
  '电脑·布偶',
  '电脑·狸花',
  '电脑·暹罗',
  '电脑·兰斯',
  '电脑·高文'
];

export function generateId(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function formatTime() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

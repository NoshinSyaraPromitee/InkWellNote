/* One line a day. They were written for Inkwell, so there is nobody to credit or ask. */
import { today } from './db'

const QUOTES = ['Start small. Small things grow when you come back to them.', 'One honest page is better than ten perfect plans.', 'You have already done hard things. This is one more.', 'Write it badly first. Good comes second.', 'Slow progress still moves the pen.',
  'Today only needs your next step, not the whole road.', 'A messy page means you are thinking.', 'Rest is part of the work too.', 'The idea you nearly skipped may be the good one.', 'Be curious before you are critical.',
  'Every expert has a drawer full of first tries.', 'Do the brave thing for five minutes.', 'What you practise quietly will speak for you later.', 'You do not need permission to begin.', 'Let today be a rough draft.',
  'Small, kind, steady. That is enough.', 'A question written down is already half answered.', 'Keep the promise you made to yourself this morning.', 'You are allowed to learn at your own speed.', 'Finish one thing. Then enjoy that you did.',
  'Your future self is reading this. Leave her something good.', 'Hard days count double.', 'Mistakes are notes in the margin, not the end of the book.', 'Make a little space, and the thought will come.', 'Trust the page. It has time for you.',
  'Begin where you are, with the pen you have.', 'Nothing is wasted when you are learning.', 'Courage often looks like trying again on a Tuesday.', 'Turn the worry into a list, and the list into a start.', 'You can go gently and still go far.', 'The best time to write it down is now.']

export const quote = (day = today()) => { const [y, m, d] = day.split('-'); return QUOTES[Math.floor(Date.UTC(y, m - 1, d) / 864e5) % QUOTES.length] }

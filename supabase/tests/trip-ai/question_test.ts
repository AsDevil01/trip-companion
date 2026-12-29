import { isQuestion } from '../../functions/trip-ai/words.ts';
const ask = ['Suggest a good veg lunch place near Abbey Falls', 'can you suggest a cafe near the fort', 'recommend some beaches', 'any ideas for the evening', 'give me some options for dinner', 'tell me about Abbey Falls', 'what should we drop?', 'is day 2 too packed?', 'please suggest a good hotel', 'list the best cafes', 'compare bus and train', 'ideas for day 3', 'kya kya dekhna chahiye?'];
const doit = ['move lunch to 2 PM', 'suggest a cafe and add it to day 2', 'can you drop the fort', 'make it relaxed', 'hotels under 3k', 'we are 5 now, go by train', "let's go to Gokarna instead", 'add a coffee estate walk before lunch', 'recommend a place for dinner, add it on day 1', 'I paid 1200 for dinner', 'yes do it', 'Give us a relaxed day 2', 'please make it cheaper', 'show me hotels with breakfast'];
Deno.test('asking for advice, or for a change', () => {
  const wrong = [...ask.filter((t: string) => !isQuestion(t)).map((t: string) => `should be a question: ${t}`), ...doit.filter((t: string) => isQuestion(t)).map((t: string) => `should be a change: ${t}`)];
  if (wrong.length) throw new Error(wrong.join('\n'));
});

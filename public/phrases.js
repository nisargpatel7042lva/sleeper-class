// What the detective can learn to say to the passengers after the case: [what to say, how it sounds].
// The order is the same in every language, and MEANS says what each one means.
export const MEANS = ['Hello', 'How are you?', 'What is your name?', 'Where are you going?', 'How much is this?', 'Thank you'];
export const PHRASES = {
  'hi-IN': [['नमस्ते', 'namaste'], ['आप कैसे हैं?', 'aap kaise hain?'], ['आपका नाम क्या है?', 'aapka naam kya hai?'], ['आप कहाँ जा रहे हैं?', 'aap kahaan jaa rahe hain?'], ['यह कितने का है?', 'yeh kitne ka hai?'], ['धन्यवाद', 'dhanyavaad']],
  'gu-IN': [['નમસ્તે', 'namaste'], ['તમે કેમ છો?', 'tame kem chho?'], ['તમારું નામ શું છે?', 'tamaaru naam shu chhe?'], ['તમે ક્યાં જાઓ છો?', 'tame kyaa jaao chho?'], ['આ કેટલાનું છે?', 'aa ketlaanu chhe?'], ['આભાર', 'aabhaar']],
  'ta-IN': [['வணக்கம்', 'vanakkam'], ['எப்படி இருக்கீங்க?', 'eppadi irukkeenga?'], ['உங்க பேர் என்ன?', 'unga per enna?'], ['நீங்க எங்க போறீங்க?', 'neenga enga poreenga?'], ['இது எவ்வளவு?', 'idhu evvalavu?'], ['நன்றி', 'nandri']],
  'bn-IN': [['নমস্কার', 'nomoshkar'], ['আপনি কেমন আছেন?', 'aapni kemon aachhen?'], ['আপনার নাম কী?', 'aapnar naam ki?'], ['আপনি কোথায় যাচ্ছেন?', 'aapni kothay jaachchhen?'], ['এটার দাম কত?', 'etar daam koto?'], ['ধন্যবাদ', 'dhonnobaad']],
  'mr-IN': [['नमस्कार', 'namaskaar'], ['तुम्ही कसे आहात?', 'tumhi kase aahaat?'], ['तुमचं नाव काय आहे?', 'tumcha naav kaay aahe?'], ['तुम्ही कुठे जात आहात?', 'tumhi kuthe jaat aahaat?'], ['हे कितीला आहे?', 'he kitila aahe?'], ['धन्यवाद', 'dhanyavaad']],
  'te-IN': [['నమస్కారం', 'namaskaaram'], ['మీరు ఎలా ఉన్నారు?', 'meeru elaa unnaaru?'], ['మీ పేరు ఏమిటి?', 'mee peru emiti?'], ['మీరు ఎక్కడికి వెళ్తున్నారు?', 'meeru ekkadiki velthunnaaru?'], ['ఇది ఎంత?', 'idi entha?'], ['ధన్యవాదాలు', 'dhanyavaadaalu']],
  'kn-IN': [['ನಮಸ್ಕಾರ', 'namaskaara'], ['ನೀವು ಹೇಗಿದ್ದೀರಿ?', 'neevu hegiddeeri?'], ['ನಿಮ್ಮ ಹೆಸರೇನು?', 'nimma hesarenu?'], ['ನೀವು ಎಲ್ಲಿಗೆ ಹೋಗುತ್ತಿದ್ದೀರಿ?', 'neevu ellige hoguttiddeeri?'], ['ಇದು ಎಷ್ಟು?', 'idu eshtu?'], ['ಧನ್ಯವಾದಗಳು', 'dhanyavaadagalu']],
  'ml-IN': [['നമസ്കാരം', 'namaskaaram'], ['സുഖമാണോ?', 'sukhamaano?'], ['നിങ്ങളുടെ പേരെന്താണ്?', 'ningalude perenthaanu?'], ['നിങ്ങൾ എവിടേക്കാണ് പോകുന്നത്?', 'ningal evidekkaanu pokunnathu?'], ['ഇതിന് എത്രയാണ്?', 'ithinu ethrayaanu?'], ['നന്ദി', 'nandi']],
  'pa-IN': [['ਸਤ ਸ੍ਰੀ ਅਕਾਲ', 'sat sri akaal'], ['ਤੁਸੀਂ ਕਿਵੇਂ ਹੋ?', 'tusi kiven ho?'], ['ਤੁਹਾਡਾ ਨਾਮ ਕੀ ਹੈ?', 'tuhaada naam ki hai?'], ['ਤੁਸੀਂ ਕਿੱਥੇ ਜਾ ਰਹੇ ਹੋ?', 'tusi kitthe jaa rahe ho?'], ['ਇਹ ਕਿੰਨੇ ਦਾ ਹੈ?', 'eh kinne da hai?'], ['ਧੰਨਵਾਦ', 'dhannvaad']],
  'od-IN': [['ନମସ୍କାର', 'namaskaara'], ['ଆପଣ କେମିତି ଅଛନ୍ତି?', 'aapana kemiti achhanti?'], ['ଆପଣଙ୍କ ନାମ କଣ?', 'aapananka naama kana?'], ['ଆପଣ କେଉଁଠିକୁ ଯାଉଛନ୍ତି?', 'aapana keunthiku jaauchhanti?'], ['ଏହାର ଦାମ କେତେ?', 'ehaara daama kete?'], ['ଧନ୍ୟବାଦ', 'dhanyabaada']],
};
// How alike two spoken sentences are, from 0 to 1. Spaces and punctuation do not count.
export function likeness(a, b) {
  const [x, y] = [a, b].map((s) => [...s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '')]);
  if (!x.length || !y.length) return 0;
  let row = y.map((_, i) => i + 1);
  x.forEach((c, i) => { let left = i + 1; let corner = i; row = y.map((d, j) => { const next = Math.min(left + 1, row[j] + 1, corner + (c !== d)); corner = row[j]; left = next; return next; }); });
  return 1 - row.at(-1) / Math.max(x.length, y.length);
}

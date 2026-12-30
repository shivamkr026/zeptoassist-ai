// Step 3: anything about money or policy is a fixed sentence, so the AI cannot invent a promise.
const L = { english: 0, hinglish: 1, hindi: 2 };
const T = {
  hello: ["Hi, I'm ZeptoAssist AI, an automated assistant. Tell me what went wrong with this order. English, Hinglish or Hindi is fine."],
  small_talk: ['Happy to help. Tell me if something is wrong with this order.', 'Main madad ke liye yahin hoon. Is order mein koi problem ho to bataiye.', 'मैं मदद के लिए यहीं हूँ। इस ऑर्डर में कोई समस्या हो तो बताइए।'],
  sorry: ['Sorry about that.', 'Is pareshani ke liye sorry.', 'इस परेशानी के लिए माफ़ी चाहते हैं।'],
  refunded: ['I have refunded ₹{amount} for {what} to your wallet.', '{what} ke ₹{amount} aapke wallet mein refund kar diye hain.', '{what} के ₹{amount} आपके वॉलेट में वापस कर दिए हैं।'],
  replaced: ['I have placed a free replacement for {what}.', '{what} ka free replacement order kar diya hai.', '{what} का मुफ़्त रिप्लेसमेंट ऑर्डर कर दिया है।'],
  coupon: ['Your coupon {code} was not applied. I have returned ₹{amount} to your wallet.', 'Aapka coupon {code} apply nahi hua tha. ₹{amount} wallet mein wapas kar diye hain.', 'आपका कूपन {code} लागू नहीं हुआ था। ₹{amount} वॉलेट में वापस कर दिए हैं।'],
  basis: ['Why: order {order}, policy "{policy}".', 'Kyun: order {order}, policy "{policy}".', 'कारण: ऑर्डर {order}, पॉलिसी "{policy}"।'],
  confirm_refund: ['I can refund ₹{amount} for {what}. Shall I go ahead?', 'Main {what} ke ₹{amount} refund kar sakta hoon. Kar doon?', 'मैं {what} के ₹{amount} वापस कर सकता हूँ। कर दूँ?'],
  confirm_replacement: ['I can send a free replacement for {what}. Shall I go ahead?', 'Main {what} ka free replacement bhej sakta hoon. Bhej doon?', 'मैं {what} का मुफ़्त रिप्लेसमेंट भेज सकता हूँ। भेज दूँ?'],
  confirm_coupon: ['Your coupon {code} was not applied. I can return ₹{amount}. Shall I go ahead?', 'Coupon {code} apply nahi hua. Main ₹{amount} wapas kar sakta hoon. Kar doon?', 'कूपन {code} लागू नहीं हुआ। मैं ₹{amount} वापस कर सकता हूँ। कर दूँ?'],
  no_stock: ['{what} is out of stock, so I cannot send a replacement.', '{what} abhi stock mein nahi hai, isliye replacement nahi bhej sakta.', '{what} अभी स्टॉक में नहीं है, इसलिए रिप्लेसमेंट नहीं भेज सकता।'],
  photo: ['For {what} (₹{amount}) I need one photo first.', '{what} (₹{amount}) ke liye pehle ek photo chahiye.', '{what} (₹{amount}) के लिए पहले एक फ़ोटो चाहिए।'],
  ask_item: ['Which item has the problem?', 'Kis item mein problem hai?', 'किस सामान में समस्या है?'],
  ask_problem: ['I want to get this right. What exactly went wrong?', 'Main sahi samajhna chahta hoon. Exactly kya problem hui?', 'मैं ठीक से समझना चाहता हूँ। असल में क्या समस्या हुई?'],
  person: ['I am passing this to a support agent with all the details, so you do not have to repeat anything.', 'Main yeh saari details ke saath support agent ko de raha hoon. Aapko dobara batana nahi padega.', 'मैं यह सारी जानकारी के साथ सपोर्ट एजेंट को दे रहा हूँ। आपको दोबारा बताना नहीं पड़ेगा।'],
  person_safety: ['Your health matters most here, so a senior agent is taking this over now. If anyone feels unwell, please contact a doctor.', 'Aapki sehat sabse zaroori hai, isliye senior agent ise abhi dekhenge. Kisi ki tabiyat theek na ho to doctor se baat karein.', 'आपकी सेहत सबसे ज़रूरी है, इसलिए सीनियर एजेंट इसे अभी देखेंगे। किसी की तबीयत ठीक न हो तो डॉक्टर से बात करें।'],
  person_unsure: ['I want to make sure this is handled correctly, so a support agent will take it from here.', 'Yeh sahi se solve ho, isliye ab support agent ise dekhenge.', 'यह ठीक से हल हो, इसलिए अब सपोर्ट एजेंट इसे देखेंगे।'],
  on_the_way: ['Your order is on the way and running {late} minutes late. It should reach you in about {eta} minutes.', 'Aapka order raste mein hai aur {late} minute late hai. Lagbhag {eta} minute mein pahunch jayega.', 'आपका ऑर्डर रास्ते में है और {late} मिनट लेट है। लगभग {eta} मिनट में पहुँच जाएगा।'],
  not_delivered: ['This order has not been delivered yet. It should arrive in about {eta} minutes. Please check it then and write to me if something is wrong.', 'Yeh order abhi deliver nahi hua hai. Lagbhag {eta} minute mein aayega. Tab check karke mujhe batayein.', 'यह ऑर्डर अभी डिलीवर नहीं हुआ है। लगभग {eta} मिनट में आएगा। तब जाँचकर मुझे बताइए।'],
  refuse: ['I can only help with problems in this order, like missing or damaged items, bills and late delivery. Did something go wrong with it?', 'Main sirf is order ki problems mein madad kar sakta hoon, jaise missing ya kharab item, bill ya late delivery. Kya order mein kuch galat hua?', 'मैं सिर्फ़ इस ऑर्डर की समस्याओं में मदद कर सकता हूँ, जैसे सामान न मिलना, खराब सामान, बिल या देरी। क्या ऑर्डर में कुछ गलत हुआ?'],
  declined: ['Okay, I have not changed anything. You can tell me more, or talk to a person.', 'Theek hai, maine kuch change nahi kiya. Aap aur bata sakte hain, ya kisi person se baat kar sakte hain.', 'ठीक है, मैंने कुछ नहीं बदला। आप और बता सकते हैं, या किसी व्यक्ति से बात कर सकते हैं।'],
  nothing_open: ['There is nothing waiting for a yes or no right now. What went wrong with this order?', 'Abhi confirm karne ke liye kuch nahi hai. Is order mein kya problem hui?', 'अभी पुष्टि करने के लिए कुछ नहीं है। इस ऑर्डर में क्या समस्या हुई?'],
  switched_replacement: ['Changed. The ₹{amount} refund is cancelled and a free replacement for {what} is placed.', 'Badal diya. ₹{amount} ka refund cancel karke {what} ka free replacement laga diya hai.', 'बदल दिया। ₹{amount} का रिफंड रद्द करके {what} का मुफ़्त रिप्लेसमेंट लगा दिया है।'],
  switched_refund: ['Changed. The replacement is cancelled and ₹{amount} for {what} is back in your wallet.', 'Badal diya. Replacement cancel karke {what} ke ₹{amount} wallet mein wapas kar diye hain.', 'बदल दिया। रिप्लेसमेंट रद्द करके {what} के ₹{amount} वॉलेट में वापस कर दिए हैं।'],
  ai_down: ['The AI assistant is not available right now. Your message is saved and a support agent will take it from here.'],
};

export function say(key, lang, vars = {}) {
  const line = T[key][L[lang] ?? 0] ?? T[key][0];
  return line.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}

// The AI may write one kind opening line. This check blocks numbers and promises.
const UNSAFE = /\d|₹|\brs\b|rupee|rupay|refund|replac|wallet|coupon|policy|guarantee|compensat|free|paisa|paise|wapas|http|रिफंड|वापस|रुप|पैस|मुफ़?्त|रिप्लेस|कूपन|[०-९]/i;
export function safeOpening(opening, lang) {
  const ok = opening && opening.length <= 160 && !UNSAFE.test(opening) && !/[<>{}\[\]]/.test(opening);
  return { text: ok ? opening : say('sorry', lang), blocked: Boolean(opening) && !ok };
}

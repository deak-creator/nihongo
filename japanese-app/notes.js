'use strict';
/* Textbook notes for each unit (解説). Shown at the top of the unit's lessons, like the
   explanation page of a classroom textbook. ex lines are "japanese|romaji|english". */
const NOTES = {
  hira1: {
    heading: 'The Japanese writing system',
    points: [
      { h: 'Three scripts', p: 'Japanese is written with three scripts used together. Hiragana (ひらがな) is the basic sound script, used for grammar and native words. Katakana (カタカナ) is used for foreign words. Kanji (漢字) are Chinese characters that carry meaning. You learn hiragana first because everything else is built on it.' },
      { h: 'One character, one beat', p: 'Each hiragana stands for one syllable, and each takes one equal beat when spoken. Japanese is learnt in the traditional order called 五十音 (gojūon, "the fifty sounds"): the five vowels, then the same vowels after each consonant, row by row.' },
      { h: 'The five vowels', p: 'Vowels are short and pure: a as in "father", i as in "machine", u as in "food" (with relaxed lips), e as in "bed", o as in "or", but short. They never change sound.' },
      { h: 'Irregular sounds', p: 'Most characters are consonant + vowel, but three are irregular: し is "shi" (not si), ち is "chi" (not ti) and つ is "tsu" (not tu).' },
      { h: 'Writing', p: 'Strokes are written top to bottom and left to right. Say each character aloud as you write it. Writing by hand, even on scrap paper, helps you remember the shape.' },
    ],
  },
  hira2: {
    heading: 'Completing the hiragana chart',
    points: [
      { h: 'ふ and the R sound', p: 'ふ is "fu", a soft sound between f and h, made by blowing gently. The R row (らりるれろ) is a light tap of the tongue, somewhere between English r, l and d.' },
      { h: 'Incomplete rows', p: 'The Y row has only や, ゆ and よ. The W row has only わ and を. ん (n) is the only consonant that stands alone, and it still takes a full beat.' },
      { h: 'Particles は, へ and を', p: 'When used as grammar particles, は is read "wa", へ is read "e", and を is read "o". You will meet these in the next units.', ex: ['わたしは がくせいです。|watashi wa gakusei desu.|I am a student.'] },
    ],
  },
  'w-Greetings': {
    heading: 'Greetings and politeness',
    points: [
      { h: 'Levels of politeness', p: 'Japanese changes its words to show respect. With friends and family you can say おはよう; to teachers, strangers and at work, use the longer polite form おはようございます. When unsure, be polite.' },
      { h: 'こんにちは and こんばんは', p: 'These end in は read as "wa", because they were once the start of a longer sentence ("As for today…", "As for this evening…").' },
      { h: 'すみません', p: 'すみません means both "excuse me" (to get attention) and "sorry". ごめんなさい is a more personal apology.' },
      { h: 'Meals', p: 'Before eating, put your hands together and say いただきます. After eating, say ごちそうさま (politer: ごちそうさまでした).' },
    ],
  },
  hira3: {
    heading: 'Voiced sounds and spelling rules',
    points: [
      { h: 'Dakuten ゛', p: 'Two small strokes (called 点々 tenten) make a consonant voiced: k→g, s→z, t→d, h→b. か ka becomes が ga, さ sa becomes ざ za.' },
      { h: 'Handakuten ゜', p: 'A small circle (called 丸 maru) on the H row makes a P sound: は ha becomes ぱ pa.' },
      { h: 'じ/ぢ and ず/づ', p: 'じ and ぢ both sound "ji", and ず and づ both sound "zu". ぢ and づ are rare; normally write じ and ず.' },
      { h: 'Long vowels and small っ', p: 'A long vowel is held for two beats, and the length changes the meaning: おばさん (aunt) and おばあさん (grandmother). A small っ is a short pause that doubles the next consonant: がっこう (gakkō, school).' },
    ],
  },
  'w-Numbers': {
    heading: 'Numbers',
    points: [
      { h: 'Two readings', p: 'Four and seven each have two readings. よん and なな are the safest everyday choices; し (four) sounds like the word for death and is often avoided.' },
      { h: 'Building numbers', p: 'Larger numbers are built logically. Put a number before 十 (ten) to multiply, and after it to add: 二十 = 2 × 10 = 20, 二十五 = 25. 百 is 100 and 千 is 1,000.', ex: ['三十五|sanjūgo|35', '二百|nihyaku|200'] },
      { h: 'Sound changes', p: 'Some combinations change sound for easier speech: 三百 is さんびゃく (sanbyaku) and 六百 is ろっぴゃく (roppyaku).' },
      { h: 'Counters', p: 'When counting objects, Japanese adds a counter word to the number, such as 人 (にん) for people: 三人 (さんにん, three people). You will learn more counters later.' },
    ],
  },
  kata1: {
    heading: 'Katakana',
    points: [
      { h: 'What katakana is for', p: 'Katakana has the same sounds as hiragana but sharper, straighter shapes. It is used for words borrowed from other languages (コーヒー coffee), foreign names, sound effects and emphasis, a bit like italics.' },
      { h: 'Learning tip', p: 'Many katakana look like part of a hiragana or kanji with the same sound: カ and か, キ and き, セ and せ. Compare the two scripts as you study.' },
      { h: 'シ and ツ', p: 'These are the classic look-alikes. シ (shi) has its two dots on the left, and its long stroke sweeps up from the bottom. ツ (tsu) has its dots along the top, and its long stroke falls from the top down.' },
    ],
  },
  kata2: {
    heading: 'Completing katakana',
    points: [
      { h: 'ソ and ン', p: 'Like シ and ツ: ソ (so) has its long stroke falling from the top, and ン (n) has its stroke rising from the bottom left.' },
      { h: 'The long-vowel bar ー', p: 'Katakana shows a long vowel with a bar ー instead of an extra vowel: コーヒー (kōhī), ケーキ (kēki). In vertical writing the bar is written downwards.' },
    ],
  },
  'w-Food & Drink': {
    heading: 'Ordering and asking for things',
    points: [
      { h: '〜をください', p: 'To ask for something, say the thing, then をください ("please give me"). を (read "o") marks the object of the sentence.', ex: ['水を ください。|mizu o kudasai.|Water, please.', 'コーヒーを ふたつ ください。|kōhī o futatsu kudasai.|Two coffees, please.'] },
      { h: 'The honorific お / ご', p: 'Some words take a polite prefix: お茶 (tea), ご飯 (rice/meal). The prefix is part of the normal word, so always learn the two together.' },
    ],
  },
  kata3: {
    heading: 'Voiced katakana and foreign sounds',
    points: [
      { h: 'The same marks', p: 'Katakana uses ゛ and ゜ exactly like hiragana: カ→ガ, ハ→バ, ハ→パ.' },
      { h: 'New combinations', p: 'Small vowels let katakana write sounds Japanese does not normally have: ティ (ti, as in パーティー party), ファ (fa), ウィ (wi), ヴ (vu).' },
    ],
  },
  'w-People': {
    heading: 'Sentence pattern: A は B です',
    points: [
      { h: 'A は B です', p: 'The most basic sentence means "A is B". は (read "wa") marks the topic, "as for A". です is a polite "is / am / are" and comes at the end.', ex: ['わたしは 学生です。|watashi wa gakusei desu.|I am a student.', '田中さんは 先生です。|Tanaka-san wa sensei desu.|Mr/Ms Tanaka is a teacher.'] },
      { h: 'Negative and question', p: 'じゃありません makes it negative. か at the end makes a question, so no question mark is needed.', ex: ['わたしは 先生じゃありません。|watashi wa sensei ja arimasen.|I am not a teacher.', 'あなたは 学生ですか。|anata wa gakusei desu ka.|Are you a student?'] },
      { h: 'さん and family words', p: 'Add さん after other people\'s names (never your own). Japanese uses humble words for your own family (母 haha, my mother) and polite words for someone else\'s (お母さん okāsan). Avoid あなた with people you know; use their name instead.' },
    ],
  },
  'w-Time': {
    heading: 'Time expressions',
    points: [
      { h: 'Word order', p: 'Time words usually come at the start of the sentence. Relative times like 今日, 明日 and 毎日 need no particle.', ex: ['明日 東京に 行きます。|ashita Tōkyō ni ikimasu.|I will go to Tokyo tomorrow.'] },
      { h: '〜に for exact times', p: 'Clock times, dates and days of the week take に ("at / on").', ex: ['月曜日に 学校に 行きます。|getsuyōbi ni gakkō ni ikimasu.|I go to school on Monday.'] },
    ],
  },
  'w-Places': {
    heading: 'Places: に and で',
    points: [
      { h: 'Destination に', p: 'に marks where you are going, used with verbs like 行きます (go) and 来ます (come).', ex: ['駅に 行きます。|eki ni ikimasu.|I go to the station.'] },
      { h: 'Location of an action で', p: 'で marks where an action happens.', ex: ['公園で パンを 食べます。|kōen de pan o tabemasu.|I eat bread in the park.'] },
      { h: 'Asking where', p: 'どこですか means "where is it?". Put the place first with は.', ex: ['駅は どこですか。|eki wa doko desu ka.|Where is the station?'] },
    ],
  },
  'w-Verbs': {
    heading: 'Verbs and sentence order',
    points: [
      { h: 'The verb comes last', p: 'Japanese word order is subject, then object, then verb: "I sushi eat". Particles show each word\'s role, so the order before the verb is flexible.', ex: ['わたしは すしを 食べます。|watashi wa sushi o tabemasu.|I eat sushi.'] },
      { h: 'Dictionary form and ます form', p: 'Verbs here are listed in dictionary form (食べる), the form used in dictionaries and casual speech. In polite speech, use the ます form: 食べる → 食べます, 飲む → 飲みます, 行く → 行きます.' },
      { h: 'Polite endings', p: 'Change ます to show tense. 〜ます: do / will do; 〜ません: don\'t; 〜ました: did; 〜ませんでした: didn\'t. Japanese has no separate future tense.', ex: ['コーヒーを 飲みました。|kōhī o nomimashita.|I drank coffee.', 'テレビを 見ません。|terebi o mimasen.|I don\'t watch TV.'] },
      { h: 'Two irregular verbs', p: 'する (to do) → します and 来る (to come) → 来ます (kimasu) are the only two fully irregular verbs. Learn them by heart.' },
    ],
  },
  'w-Adjectives': {
    heading: 'Two kinds of adjective',
    points: [
      { h: 'い-adjectives', p: 'Most adjectives here end in い and go straight before a noun: 高い 山 (a tall mountain). Make them negative by changing い to くない: 高くない (not tall). In the past tense, い changes to かった: 高かった (was tall).' },
      { h: 'な-adjectives', p: '好き and 元気 are な-adjectives. They take な before a noun (元気な 子供, a lively child) and use です / じゃありません like nouns.', ex: ['この 店は 安いです。|kono mise wa yasui desu.|This shop is cheap.', '犬が 好きです。|inu ga suki desu.|I like dogs.'] },
      { h: 'The exception いい', p: 'いい (good) is irregular: its negative is よくない and its past is よかった.' },
    ],
  },
  'w-Colours': {
    heading: 'Colours',
    points: [
      { h: 'Nouns and adjectives', p: 'The basic colours 赤 (red), 青 (blue), 白 (white) and 黒 (black) are nouns. Add い to make adjectives: 赤い 車 (a red car). Other colours such as 緑 (green) are nouns only and join another noun with の: 緑の 車.' },
      { h: '青', p: '青 traditionally covers both blue and green, which is why a green traffic light is called 青信号 (aoshingō).' },
    ],
  },
  'w-Animals': {
    heading: 'There is: います and あります',
    points: [
      { h: 'No plurals or articles', p: 'Japanese nouns have no plural and no words for "a" or "the". 犬 can mean a dog, the dog or dogs, depending on context.' },
      { h: 'います vs あります', p: 'To say something exists ("there is…"), use います for living things (people, animals) and あります for objects and plants. The thing that exists is marked with が.', ex: ['公園に 犬が います。|kōen ni inu ga imasu.|There is a dog in the park.', '駅に トイレが あります。|eki ni toire ga arimasu.|There is a toilet at the station.'] },
    ],
  },
  'w-Phrases': {
    heading: 'Useful set phrases',
    points: [
      { h: 'Learn them whole', p: 'Set phrases are best learnt as complete units first. Look back at how each is built: か makes a question, は marks the topic, を marks the object.' },
      { h: 'Introducing yourself', p: 'The classic self-introduction (自己紹介 jikoshōkai) has three parts: はじめまして, then [name] です, then よろしくお願いします.', ex: ['はじめまして。アレックスです。よろしくお願いします。|hajimemashite. Arekkusu desu. yoroshiku onegaishimasu.|Nice to meet you. I\'m Alex. Pleased to meet you.'] },
    ],
  },
};

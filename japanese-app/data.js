/* Learning content. Kana rows use "kana:romaji", "_" = empty chart cell.
   Vocab lines use "written|kana reading|romaji|english". */
'use strict';

const KANA_ROWS = [
  'あ:a い:i う:u え:e お:o',
  'か:ka き:ki く:ku け:ke こ:ko',
  'さ:sa し:shi す:su せ:se そ:so',
  'た:ta ち:chi つ:tsu て:te と:to',
  'な:na に:ni ぬ:nu ね:ne の:no',
  'は:ha ひ:hi ふ:fu へ:he ほ:ho',
  'ま:ma み:mi む:mu め:me も:mo',
  'や:ya _ ゆ:yu _ よ:yo',
  'ら:ra り:ri る:ru れ:re ろ:ro',
  'わ:wa _ _ _ を:wo',
  'ん:n _ _ _ _',
];

const DAKU_ROWS = [
  'が:ga ぎ:gi ぐ:gu げ:ge ご:go',
  'ざ:za じ:ji ず:zu ぜ:ze ぞ:zo',
  'だ:da ぢ:ji づ:zu で:de ど:do',
  'ば:ba び:bi ぶ:bu べ:be ぼ:bo',
  'ぱ:pa ぴ:pi ぷ:pu ぺ:pe ぽ:po',
];

const VOCAB = {
  'Greetings': [
    'おはよう|おはよう|ohayou|good morning',
    'こんにちは|こんにちは|konnichiwa|hello / good afternoon',
    'こんばんは|こんばんは|konbanwa|good evening',
    'さようなら|さようなら|sayounara|goodbye',
    'おやすみ|おやすみ|oyasumi|good night',
    'ありがとう|ありがとう|arigatou|thank you',
    'すみません|すみません|sumimasen|excuse me / sorry',
    'ごめんなさい|ごめんなさい|gomennasai|I\'m sorry',
    'はい|はい|hai|yes',
    'いいえ|いいえ|iie|no',
    'お願いします|おねがいします|onegaishimasu|please',
    'いただきます|いただきます|itadakimasu|let\'s eat (before a meal)',
    'ごちそうさま|ごちそうさま|gochisousama|thanks for the meal',
  ],
  'Numbers': [
    '一|いち|ichi|one', '二|に|ni|two', '三|さん|san|three', '四|よん|yon|four',
    '五|ご|go|five', '六|ろく|roku|six', '七|なな|nana|seven', '八|はち|hachi|eight',
    '九|きゅう|kyuu|nine', '十|じゅう|juu|ten', '百|ひゃく|hyaku|hundred', '千|せん|sen|thousand',
  ],
  'People': [
    '私|わたし|watashi|I / me', 'あなた|あなた|anata|you', '人|ひと|hito|person',
    '友達|ともだち|tomodachi|friend', '先生|せんせい|sensei|teacher', '学生|がくせい|gakusei|student',
    '家族|かぞく|kazoku|family', '母|はは|haha|(my) mother', '父|ちち|chichi|(my) father',
    '子供|こども|kodomo|child', '男|おとこ|otoko|man', '女|おんな|onna|woman',
  ],
  'Food & Drink': [
    '水|みず|mizu|water', 'お茶|おちゃ|ocha|tea', 'ご飯|ごはん|gohan|rice / meal',
    'パン|パン|pan|bread', '肉|にく|niku|meat', '魚|さかな|sakana|fish',
    '卵|たまご|tamago|egg', '野菜|やさい|yasai|vegetables', '果物|くだもの|kudamono|fruit',
    'コーヒー|コーヒー|koohii|coffee', 'ビール|ビール|biiru|beer', '寿司|すし|sushi|sushi',
  ],
  'Time': [
    '今日|きょう|kyou|today', '明日|あした|ashita|tomorrow', '昨日|きのう|kinou|yesterday',
    '今|いま|ima|now', '朝|あさ|asa|morning', '昼|ひる|hiru|noon / daytime',
    '夜|よる|yoru|night', '時間|じかん|jikan|time / hours', '週末|しゅうまつ|shuumatsu|weekend',
    '毎日|まいにち|mainichi|every day', '年|とし|toshi|year', '月曜日|げつようび|getsuyoubi|Monday',
  ],
  'Places': [
    '家|いえ|ie|house / home', '学校|がっこう|gakkou|school', '駅|えき|eki|station',
    '店|みせ|mise|shop', '病院|びょういん|byouin|hospital', '銀行|ぎんこう|ginkou|bank',
    '会社|かいしゃ|kaisha|company / office', 'トイレ|トイレ|toire|toilet', '日本|にほん|nihon|Japan',
    '東京|とうきょう|toukyou|Tokyo', '公園|こうえん|kouen|park', '空港|くうこう|kuukou|airport',
  ],
  'Verbs': [
    '食べる|たべる|taberu|to eat', '飲む|のむ|nomu|to drink', '行く|いく|iku|to go',
    '来る|くる|kuru|to come', '見る|みる|miru|to see / watch', '聞く|きく|kiku|to listen / ask',
    '話す|はなす|hanasu|to speak', '読む|よむ|yomu|to read', '書く|かく|kaku|to write',
    '買う|かう|kau|to buy', '寝る|ねる|neru|to sleep', 'する|する|suru|to do',
    '分かる|わかる|wakaru|to understand',
  ],
  'Adjectives': [
    '大きい|おおきい|ookii|big', '小さい|ちいさい|chiisai|small', '新しい|あたらしい|atarashii|new',
    '古い|ふるい|furui|old (things)', '高い|たかい|takai|expensive / tall', '安い|やすい|yasui|cheap',
    '美味しい|おいしい|oishii|delicious', '暑い|あつい|atsui|hot (weather)', '寒い|さむい|samui|cold (weather)',
    '楽しい|たのしい|tanoshii|fun', '好き|すき|suki|liked / to like', '元気|げんき|genki|healthy / energetic',
  ],
  'Colours': [
    '赤|あか|aka|red', '青|あお|ao|blue', '白|しろ|shiro|white',
    '黒|くろ|kuro|black', '黄色|きいろ|kiiro|yellow', '緑|みどり|midori|green',
  ],
  'Animals': [
    '犬|いぬ|inu|dog', '猫|ねこ|neko|cat', '鳥|とり|tori|bird',
    '馬|うま|uma|horse', '牛|うし|ushi|cow', '熊|くま|kuma|bear',
  ],
  'Phrases': [
    'お元気ですか|おげんきですか|ogenki desu ka|how are you?',
    'はじめまして|はじめまして|hajimemashite|nice to meet you',
    'よろしくお願いします|よろしくおねがいします|yoroshiku onegaishimasu|pleased to meet you',
    'いくらですか|いくらですか|ikura desu ka|how much is it?',
    'トイレはどこですか|トイレはどこですか|toire wa doko desu ka|where is the toilet?',
    '分かりません|わかりません|wakarimasen|I don\'t understand',
    '日本語を勉強しています|にほんごをべんきょうしています|nihongo o benkyou shite imasu|I am studying Japanese',
    '英語を話せますか|えいごをはなせますか|eigo o hanasemasu ka|can you speak English?',
    'これは何ですか|これはなんですか|kore wa nan desu ka|what is this?',
    '大丈夫です|だいじょうぶです|daijoubu desu|it\'s okay / I\'m fine',
  ],
};

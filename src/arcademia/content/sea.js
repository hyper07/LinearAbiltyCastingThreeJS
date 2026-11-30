/**
 * The Lagoon's lessons (the sea realm, maps.js): seven islands, each with its own three subjects
 * (content/subjects.js REALM_SUBJECTS.sea), taught in the same three buildings as before:
 *
 *   slot 1  Measures & Money  (measures)   Captain Pip the penguin, the Measures Villa
 *   slot 2  Geography         (geography)  Grandma Inka the octopus, the Map Makers' Pavilion
 *   slot 3  Ocean Science     (ocean)      Dr. Splash the seal, the Ocean Lab
 *
 * Every lesson has realm: 'sea'; its floor is its island (1–7, ages 6–7 … 12–13), and its stars
 * open the Lagoon's islands, never the mountain's floors or another world's. Measures & Money is
 * the Lagoon's woven math — coins and change, rulers and scales, clocks and tide tables, unit
 * conversion, budgets, map scales, knots and exchange rates, not the mountain's arithmetic drills —
 * so its checks are written questions. The Lagoon's signature game is `maphunt` (content/games.js):
 * the world map, the island map and maps of the lessons' own (a harbour, a reef, the shore at low
 * tide, the ocean's zones, Korea's coasts, the Polynesian Triangle, the monsoon sea roads); the
 * lessons mix in sorting, digs, guides to chat with (every Geography lesson has one), timelines,
 * treasures and experiments. The Lagoon teaches these once LIVE.sea is on (content/subjects.js).
 */

/*
 * Islands: 1 Shell Beach 🐚, 2 Coral Cove 🪸, 3 Turtle Lagoon 🐢,
 * 4 Lighthouse Point 🗼, 5 Pearl Reef 🦪, 6 Whale Bay 🐋, 7 Deep Blue Station 🔱.
 */

/** One sea lesson: its subject is its id's first word ('ocean3-sea-salty' → ocean). */
const lesson = (id, floor, title, topic, topicName, blurb, activities, rest) => ({
  id, subject: /^[a-z]+/.exec(id)[0], floor, realm: 'sea', title, topic, topicName, blurb,
  activities: ['story', 'learn', ...activities, 'challenge'], ...rest
});
const card = (title, emoji, text) => ({ title, emoji, text });

/* ------------------------------------------------------------ Measures & Money (Captain Pip) */

const SEA_MEASURES = [
  // ───────────── Island 1: Shell Beach (about age 6–7) ─────────────
  lesson('measures1-sea-coins', 1, "Pip's Beach Shop: What Are the Coins Worth?", 'coin-values', 'Coins and their values', "Read the number on each coin, then count the money in Pip's purses.", ['sort'], {
    reading: [
      card("Every coin has a value", '🪙', "Each coin has a number on it: its value. At Pip's beach shop there are 1-coins, 2-coins, 5-coins and 10-coins."),
      card("Big doesn't mean more", '🔍', "A coin's size or colour doesn't tell you what it's worth. Read the number! One 10-coin is worth more than five 1-coins."),
      card("Counting money", '👛', "Start with the coin worth the most, then count on. A 5-coin and two 1-coins: 5… 6, 7. That's 7 altogether.")
    ],
    sort: {
      q: "Pip's purses each hold some coins. Sort them by how much they're worth!",
      groups: [{ id: 'five', label: "Worth 5", emoji: '5️⃣' }, { id: 'seven', label: "Worth 7", emoji: '7️⃣' }, { id: 'ten', label: "Worth 10", emoji: '🔟' }],
      items: [
        { label: "One 5-coin", emoji: '🪙', group: 'five' },
        { label: "Coins: 2 + 2 + 1", emoji: '👛', group: 'five' },
        { label: "Coins: 1 + 1 + 1 + 1 + 1", emoji: '🐚', group: 'five', hint: "Five 1-coins: count them, 1, 2, 3, 4, 5." },
        { label: "Coins: 5 + 2", emoji: '💰', group: 'seven' },
        { label: "Coins: 2 + 2 + 2 + 1", emoji: '🦀', group: 'seven', hint: "Count in twos first: 2, 4, 6, then one more." },
        { label: "Coins: 5 + 1 + 1", emoji: '⭐', group: 'seven' },
        { label: "One 10-coin", emoji: '🏅', group: 'ten', hint: "It's only one coin, but read its number: 10!" },
        { label: "Coins: 5 + 5", emoji: '🐟', group: 'ten' },
        { label: "Coins: 5 + 2 + 2 + 1", emoji: '🐢', group: 'ten' },
        { label: "Coins: 2 + 2 + 2 + 2 + 2", emoji: '🦆', group: 'ten', hint: "Count in twos: 2, 4, 6, 8, 10." }
      ]
    },
    quiz: [
      { q: "Which is worth more: one 10-coin or three 2-coins?", choices: ["Three 2-coins", "One 10-coin", "They are worth the same"], answer: 1, hint: "Three 2-coins: 2, 4, 6.", explain: "Three 2-coins make 6, and 10 is more than 6. One coin can be worth more than three!" },
      { q: "A shell necklace costs 6. Which coins pay exactly 6?", choices: ["A 5-coin and a 1-coin", "Two 2-coins", "A 10-coin and a 1-coin"], answer: 0, hint: "Start with 5. How many more to make 6?", explain: "5 and 1 more make 6. Two 2-coins make only 4, and a 10-coin and a 1-coin make 11." },
      { q: "Mia has a 5-coin, a 2-coin and a 1-coin. How much money is that?", choices: ["7", "3", "8"], answer: 2, hint: "Start at 5 and count on: 2 more, then 1 more.", explain: "5… 6, 7… 8. Mia has 8." },
      { q: "Why should you read the number on a coin?", choices: ["Coins change every day", "The biggest coin isn't always worth the most", "So you can learn to spell"], answer: 1, hint: "Think about big and small coins.", explain: "A coin's size doesn't tell you its value: only its number does." },
      { q: "What are the fewest coins that make 10?", choices: ["Ten 1-coins", "Five 2-coins", "One 10-coin"], answer: 2, hint: "Is there one coin worth 10?", explain: "One 10-coin makes 10 all by itself." }
    ]
  }),
  lesson('measures1-sea-heavy-long', 1, "Heavier or Lighter? Longer or Shorter?", 'comparing-measures', 'Comparing length and weight', "Line things up and put them on the balance: which is longer, which is heavier?", ['experiment', 'sort'], {
    reading: [
      card("Which is longer?", '📏', "To see which is longer, put two things side by side with their ends lined up at the same start. The one that sticks out further is longer."),
      card("The balance scale", '⚖️', "A balance scale is like a seesaw. The heavier side goes down and the lighter side goes up. If the sides are level, they weigh the same."),
      card("Big isn't always heavy", '🎈', "A beach ball is big but light. A small stone can be heavier! You can't always tell by looking: you have to weigh things."),
      card("Measuring with flippers", '🐧', "Pip says his boat is 8 flippers long. But a big walrus says it's only 5 flippers long! Different flippers give different answers, so grown-ups use rulers.")
    ],
    sim: {
      id: 'lever',
      predict: { q: "Pip puts a big, light beach ball on one end of the seesaw and a small, heavy stone on the other. What happens?", choices: ["The beach ball's side goes down", "The stone's side goes down", "It stays level"], answer: 1, explain: "The heavier side goes down. The stone is small but heavy, and the beach ball is big but full of air." }
    },
    sort: {
      q: "Could you carry it in one hand? Sort the harbour things into heavy and light!",
      groups: [{ id: 'heavy', label: "Heavy", emoji: '🏋️' }, { id: 'light', label: "Light", emoji: '🪶' }],
      items: [
        { label: "Ship's anchor", emoji: '⚓', group: 'heavy' },
        { label: "Rowing boat", emoji: '🚣', group: 'heavy' },
        { label: "Dolphin", emoji: '🐬', group: 'heavy' },
        { label: "Treasure chest full of sand", emoji: '🧰', group: 'heavy' },
        { label: "Seagull feather", emoji: '🪶', group: 'light' },
        { label: "Beach ball", emoji: '🏐', group: 'light', hint: "It's big, but it's full of air." },
        { label: "Empty shell", emoji: '🐚', group: 'light' },
        { label: "Kite", emoji: '🪁', group: 'light' },
        { label: "Sun hat", emoji: '👒', group: 'light' }
      ]
    },
    quiz: [
      { q: "On a balance scale, one side goes down. That side is…", choices: ["Lighter", "Heavier", "Longer"], answer: 1, hint: "Think of a seesaw with a big friend on one end.", explain: "The heavier side goes down, and the lighter side goes up." },
      { q: "You want to see which rope is longer. What should you do first?", choices: ["Line up their ends at the same start", "Weigh them", "Tie them together"], answer: 0, hint: "Both ropes need the same starting line.", explain: "Line the ends up at the same start. Then the one that sticks out further is longer." },
      { q: "A big beach ball and a small stone: which is probably heavier?", choices: ["The big beach ball", "The small stone"], answer: 1, hint: "Big isn't always heavy!", explain: "The stone is small but solid. The beach ball is mostly air." },
      { q: "Pip says the boat is 8 flippers long. A walrus says 5 flippers. Why are the answers different?", choices: ["The boat grew", "Their flippers are different sizes", "Someone can't count"], answer: 1, hint: "Is a walrus flipper as big as a penguin flipper?", explain: "The walrus has bigger flippers, so fewer fit along the boat. That's why we measure with rulers, which are the same for everyone." },
      { q: "A crab and a starfish sit on a balance. It stays level. What does that tell you?", choices: ["The crab is heavier", "The starfish is longer", "They weigh the same"], answer: 2, hint: "Level means neither side went down.", explain: "When a balance stays level, both sides weigh the same." }
    ]
  }),

  // ───────────── Island 2: Coral Cove (about age 7–8) ─────────────
  lesson('measures2-sea-ruler', 2, "Measure It! Centimetres and Metres", 'cm-and-m', 'Measuring length in cm and m', "Use a ruler the right way, and choose centimetres or metres.", ['sort', 'dig'], {
    reading: [
      card("A ruler", '📏', "A ruler is marked in centimetres, written cm. One centimetre is about as wide as your little fingernail."),
      card("Start at zero", '0️⃣', "Put one end of the thing at the 0 mark, not at the very end of the ruler. Then read the number where the other end stops."),
      card("Metres", '🚣', "Long things are measured in metres, written m. 1 metre is 100 centimetres. A grown-up's big step is about 1 metre."),
      card("Choose the unit", '🤔', "Use centimetres for small things, like shells and crabs. Use metres for big things, like boats, piers and whales.")
    ],
    sort: {
      q: "Would Pip measure it in centimetres or in metres? Sort the Coral Cove things!",
      groups: [{ id: 'cm', label: "Centimetres (cm)", emoji: '📏' }, { id: 'm', label: "Metres (m)", emoji: '📐' }],
      items: [
        { label: "Sea shell", emoji: '🐚', group: 'cm' },
        { label: "Hermit crab", emoji: '🦀', group: 'cm' },
        { label: "Pencil", emoji: '✏️', group: 'cm' },
        { label: "Starfish", emoji: '⭐', group: 'cm' },
        { label: "Your hand", emoji: '✋', group: 'cm' },
        { label: "Sailing boat", emoji: '⛵', group: 'm' },
        { label: "Wooden pier", emoji: '🌉', group: 'm' },
        { label: "Blue whale", emoji: '🐋', group: 'm', hint: "A blue whale is longer than two buses!" },
        { label: "Swimming pool", emoji: '🏊', group: 'm' },
        { label: "Ship's mast", emoji: '🚢', group: 'm' }
      ]
    },
    dig: {
      q: "Dig up Pip's beach finds and measure them with his ruler!",
      w: 5, h: 4,
      finds: [
        { at: [1, 1], emoji: '🐚', label: "A spiral shell", text: "Pip lays the shell on his ruler. It starts at 0 and ends at 6.", question: { q: "How long is the shell?", choices: ["6 cm", "7 cm", "6 m"], answer: 0, hint: "It starts at 0, so read the number where it ends.", explain: "From 0 to 6 is 6 centimetres. A shell is far too small to be 6 metres!" } },
        { at: [3, 0], emoji: '⭐', label: "A starfish", text: "Oops! This starfish was put down starting at 2, not at 0. Its other end is at 9.", question: { q: "How long is the starfish really?", choices: ["9 cm", "11 cm", "7 cm"], answer: 2, hint: "Count the centimetres from 2 to 9.", explain: "From 2 to 9 is 7 centimetres. That's why we start at 0: then we can just read the number!" } },
        { at: [2, 3], emoji: '🪢', label: "A rope", text: "A rope for Pip's boat, 2 metres long.", question: { q: "How many centimetres is 2 metres?", choices: ["20 cm", "200 cm", "2 cm"], answer: 1, hint: "1 metre is 100 centimetres.", explain: "1 metre is 100 cm, so 2 metres is 100 + 100 = 200 cm." } }
      ]
    },
    quiz: [
      { q: "Where should the end of a shell go on the ruler?", choices: ["At the 1 mark", "At the 0 mark", "Anywhere at all"], answer: 1, hint: "Start at zero!", explain: "Put the end at 0. Then the number where it stops is its length." },
      { q: "How many centimetres make 1 metre?", choices: ["10", "1,000", "100"], answer: 2, hint: "Think of 100 little fingernails in a row.", explain: "1 metre is 100 centimetres." },
      { q: "Which would you measure in metres?", choices: ["A sailing boat", "A ladybird", "A pencil"], answer: 0, hint: "Metres are for big things.", explain: "A sailing boat is big, so we measure it in metres." },
      { q: "A crab is 8 cm wide and a shell is 5 cm wide. How much wider is the crab?", choices: ["13 cm", "3 cm", "5 cm"], answer: 1, hint: "From 5 up to 8 is how many?", explain: "8 − 5 = 3. The crab is 3 cm wider." },
      { q: "About how wide is 1 centimetre?", choices: ["As wide as your little fingernail", "As wide as a door", "As wide as a boat"], answer: 0, hint: "It's quite small!", explain: "A centimetre is about as wide as your little fingernail." }
    ]
  }),
  lesson('measures2-sea-clock', 2, "The Harbour Clock: O'Clock, Half Past and Quarter Past", 'telling-time', 'Telling the time', "Read the harbour clock so Pip never misses the ferry.", ['sort'], {
    reading: [
      card("Two hands", '🕐', "A clock has a short hour hand and a long minute hand. The short hand shows the hour; the long hand shows the minutes past it."),
      card("O'clock", '⏰', "When the long hand points straight up at 12, it's something o'clock. Short hand on 3, long hand on 12: it's 3 o'clock, written 3:00."),
      card("Half past", '🌗', "When the long hand points down at 6, half an hour, 30 minutes, has passed. That's half past. Half past 3 is written 3:30."),
      card("Quarter past and quarter to", '🍰', "Long hand on 3: quarter past, 15 minutes past the hour. Long hand on 9: quarter to, 15 minutes before the next hour. 4:45 is quarter to 5.")
    ],
    sort: {
      q: "The ferry times are written in different ways. Sort each card under the time it means!",
      groups: [{ id: 't330', label: "3:30", emoji: '⛴️' }, { id: 't415', label: "4:15", emoji: '🚤' }, { id: 't445', label: "4:45", emoji: '⛵' }],
      items: [
        { label: "Half past three", emoji: '🕞', group: 't330' },
        { label: "30 minutes past 3", emoji: '⏱️', group: 't330' },
        { label: "Long hand on 6, short hand between 3 and 4", emoji: '🕰️', group: 't330', hint: "Long hand on 6 means half past." },
        { label: "Quarter past four", emoji: '🍰', group: 't415' },
        { label: "15 minutes past 4", emoji: '⌚', group: 't415' },
        { label: "Long hand on 3, short hand just past 4", emoji: '🧭', group: 't415', hint: "Long hand on 3 means quarter past." },
        { label: "Quarter to five", emoji: '🔔', group: 't445', hint: "Quarter to five is 15 minutes before 5 o'clock." },
        { label: "15 minutes before 5", emoji: '⏳', group: 't445' },
        { label: "Long hand on 9, short hand nearly at 5", emoji: '🌅', group: 't445' }
      ]
    },
    quiz: [
      { q: "The long hand points to 12 and the short hand points to 7. What time is it?", choices: ["12 o'clock", "Half past 7", "7 o'clock"], answer: 2, hint: "The short hand shows the hour.", explain: "The short hand is on 7 and the long hand on 12, so it's 7 o'clock." },
      { q: "The ferry leaves at half past 2. How do we write that?", choices: ["2:30", "2:15", "3:30"], answer: 0, hint: "Half an hour is 30 minutes.", explain: "Half past 2 is 30 minutes after 2 o'clock: 2:30." },
      { q: "How many minutes are in one hour?", choices: ["30", "100", "60"], answer: 2, hint: "The long hand goes all the way round once.", explain: "There are 60 minutes in an hour." },
      { q: "A boat trip starts at 10:00 and lasts half an hour. When does it end?", choices: ["10:30", "10:15", "11:30"], answer: 0, hint: "Half an hour is 30 minutes.", explain: "10:00 plus 30 minutes is 10:30." },
      { q: "What time is quarter to 6?", choices: ["6:15", "5:45", "6:45"], answer: 1, hint: "15 minutes before 6 o'clock.", explain: "Quarter to 6 is 15 minutes before 6:00, which is 5:45." }
    ]
  }),

  // ───────────── Island 3: Turtle Lagoon (about age 8–9) ─────────────
  lesson('measures3-sea-market-change', 3, "The Beach Market: Paying and Getting Change", 'making-change', 'Paying and giving change', "Is there enough money? And how much change comes back?", ['sort', 'dig'], {
    reading: [
      card("Prices", '🏷️', "Everything at the beach market has a price, in Lagoon coins: an ice lolly costs 15, a sun hat 40, and a bucket and spade 35."),
      card("Notes and coins", '💵', "Bigger amounts come as notes: 20-notes, 50-notes and 100-notes. With a 50-note you can buy something that costs 35, because 50 is more than 35."),
      card("Change", '🔁', "If you pay more than the price, the seller gives you back the difference. That's your change. Pay 50 for a 35 bucket, and you get 15 back."),
      card("Count up", '➕', "Sellers find the change by counting up from the price: from 35 to 40 is 5, and from 40 to 50 is 10 more. 5 + 10 = 15 change.")
    ],
    sort: {
      q: "Pip has one 20-note. Can he buy each thing with it?",
      groups: [{ id: 'yes', label: "Enough money", emoji: '✅' }, { id: 'no', label: "Not enough", emoji: '❌' }],
      items: [
        { label: "Ice lolly: 15", emoji: '🍦', group: 'yes' },
        { label: "Shell necklace: 18", emoji: '📿', group: 'yes' },
        { label: "Postcard: 5", emoji: '💌', group: 'yes' },
        { label: "Bottle of water: 12", emoji: '💧', group: 'yes' },
        { label: "Fishing net: 20", emoji: '🥅', group: 'yes', hint: "20 costs exactly 20: just enough, with no change." },
        { label: "Kite: 25", emoji: '🪁', group: 'no' },
        { label: "Sun hat: 40", emoji: '👒', group: 'no' },
        { label: "Snorkel: 21", emoji: '🤿', group: 'no', hint: "21 is just 1 more than 20. So close!" },
        { label: "Beach ball: 30", emoji: '🏐', group: 'no' }
      ]
    },
    dig: {
      q: "Dig up the market receipts and work out each shopper's change!",
      w: 5, h: 4,
      finds: [
        { at: [0, 1], emoji: '🧾', label: "An ice-cream receipt", text: "Paid 20 for an ice cream that costs 14.", question: { q: "How much change?", choices: ["6", "4", "34"], answer: 0, hint: "Count up from 14 to 20.", explain: "14 → 20 is 6. The change is 6." } },
        { at: [3, 1], emoji: '🪣', label: "A bucket receipt", text: "Paid 50 for a bucket and spade that cost 35.", question: { q: "How much change?", choices: ["25", "15", "85"], answer: 1, hint: "35 → 40 → 50.", explain: "From 35 to 40 is 5, and from 40 to 50 is 10. 5 + 10 = 15." } },
        { at: [2, 3], emoji: '🤿', label: "A snorkel receipt", text: "Paid 100 for a snorkel set that cost 72.", question: { q: "How much change?", choices: ["38", "32", "28"], answer: 2, hint: "72 → 80 → 100.", explain: "From 72 to 80 is 8, and from 80 to 100 is 20. 8 + 20 = 28." } }
      ]
    },
    quiz: [
      { q: "A crab sticker costs 7. You pay with a 10-coin. How much change do you get?", choices: ["17", "3", "7"], answer: 1, hint: "Count up from 7 to 10.", explain: "7 → 10 is 3, so you get 3 back." },
      { q: "Which of these can pay for a sun hat that costs 45?", choices: ["Two 20-notes", "Four 10-coins", "One 50-note"], answer: 2, hint: "You need 45 or more.", explain: "Two 20-notes make 40 and four 10-coins make 40: not enough. A 50-note is more than 45." },
      { q: "Leo buys an ice lolly for 15 and a sun visor for 20. How much does he spend?", choices: ["35", "25", "30"], answer: 0, hint: "Add the two prices.", explain: "15 + 20 = 35." },
      { q: "Leo pays for them with a 50-note. How much change does he get?", choices: ["25", "5", "15"], answer: 2, hint: "Count up from 35 to 50.", explain: "35 → 40 is 5, then 40 → 50 is 10. 5 + 10 = 15." },
      { q: "A seller counts up from 63 to 100: 63 → 70 → 100. How much change is that?", choices: ["33", "37", "47"], answer: 1, hint: "Add the two jumps: 63 to 70, and 70 to 100.", explain: "63 → 70 is 7, and 70 → 100 is 30. 7 + 30 = 37." }
    ]
  }),
  lesson('measures3-sea-temperature', 3, "How Warm Is the Water? Reading a Thermometer", 'temperature', 'Temperature and thermometers', "Read a thermometer in degrees Celsius, from icy seas to boiling kettles.", ['experiment', 'sort'], {
    reading: [
      card("Hot and cold in numbers", '🌡️', "A thermometer measures temperature: how hot or cold something is. We measure it in degrees Celsius, written °C."),
      card("Reading the scale", '📏', "Look where the coloured line stops, and read the number beside it. If it stops halfway between 20 and 30, it's 25 °C."),
      card("Numbers to remember", '🧊', "Fresh water freezes into ice at 0 °C and boils at 100 °C. Your body is about 37 °C. A hot beach day is about 30 °C."),
      card("Warm seas, cold seas", '🌊', "Seas near coral reefs are often 26 to 30 °C, as warm as a bath that's cooling down. Seas near the poles are icy cold, close to 0 °C.")
    ],
    sim: {
      id: 'states',
      predict: { q: "Dr. Splash cools a cup of fresh water. At what temperature does it start to freeze into ice?", choices: ["10 °C", "0 °C", "100 °C"], answer: 1, explain: "Fresh water freezes at 0 °C. At 100 °C it does the opposite: it boils." }
    },
    sort: {
      q: "Read each temperature, then sort: cold, warm or hot?",
      groups: [{ id: 'cold', label: "Cold: 0 to 10 °C", emoji: '🥶' }, { id: 'warm', label: "Warm: 20 to 30 °C", emoji: '😊' }, { id: 'hot', label: "Hot: 40 °C or more", emoji: '🥵' }],
      items: [
        { label: "Sea near the North Pole: 1 °C", emoji: '🐻‍❄️', group: 'cold' },
        { label: "Fridge: 4 °C", emoji: '🧊', group: 'cold' },
        { label: "Mountain stream: 8 °C", emoji: '🏔️', group: 'cold' },
        { label: "Classroom: 21 °C", emoji: '🏫', group: 'warm' },
        { label: "Coral reef water: 28 °C", emoji: '🪸', group: 'warm' },
        { label: "Sunny beach: 30 °C", emoji: '🏖️', group: 'warm', hint: "30 is the top of the warm group." },
        { label: "Hot bath: 40 °C", emoji: '🛁', group: 'hot' },
        { label: "Cup of cocoa: 70 °C", emoji: '☕', group: 'hot' },
        { label: "Boiling kettle: 100 °C", emoji: '🫖', group: 'hot' }
      ]
    },
    quiz: [
      { q: "What does a thermometer measure?", choices: ["How heavy something is", "How long something is", "How hot or cold something is"], answer: 2, hint: "Think of a fever, or a hot day.", explain: "A thermometer measures temperature: how hot or cold something is." },
      { q: "At what temperature does fresh water boil?", choices: ["100 °C", "37 °C", "0 °C"], answer: 0, hint: "It's the big round number.", explain: "Fresh water boils at 100 °C, and freezes at 0 °C." },
      { q: "The line stops halfway between 20 and 30. What is the temperature?", choices: ["20 °C", "25 °C", "30 °C"], answer: 1, hint: "What number is halfway between 20 and 30?", explain: "Halfway between 20 and 30 is 25, so it's 25 °C." },
      { q: "The sea was 18 °C in the morning and 23 °C in the afternoon. How much warmer did it get?", choices: ["5 °C", "41 °C", "3 °C"], answer: 0, hint: "Count up from 18 to 23.", explain: "From 18 to 23 is 5, so it got 5 °C warmer." },
      { q: "Which water is warmer?", choices: ["Water near the North Pole", "Water at a coral reef"], answer: 1, hint: "Reefs grow in tropical seas.", explain: "Coral reef water is often 26–30 °C. Polar water is close to 0 °C." }
    ]
  }),

  // ───────────── Island 4: Lighthouse Point (about age 9–10) ─────────────
  lesson('measures4-sea-scales', 4, "Grams and Kilograms at the Fish Market", 'mass-g-kg', 'Mass in grams and kilograms', "Read the fish market's scales, and choose grams or kilograms.", ['sort', 'dig'], {
    reading: [
      card("Grams", '🪶', "Light things are weighed in grams, written g. A paper clip weighs about 1 g, and a big shell about 100 g."),
      card("Kilograms", '⚓', "Heavier things are weighed in kilograms, written kg. 1 kilogram is 1,000 grams. A bag of sugar is about 1 kg."),
      card("Reading a scale", '⚖️', "Before you read a scale, work out what each little mark is worth. If the numbers go 0, 100, 200, with four marks between them, the marks split each 100 into 5 steps of 20 g."),
      card("Sold by weight", '🐟', "At the fish market, fish are sold by weight. If squid costs 6 coins for each kilogram, 3 kg costs 3 × 6 = 18 coins.")
    ],
    sort: {
      q: "Would the fish market weigh it in grams or in kilograms?",
      groups: [{ id: 'g', label: "Grams (g)", emoji: '🪶' }, { id: 'kg', label: "Kilograms (kg)", emoji: '🏋️' }],
      items: [
        { label: "A pearl", emoji: '🦪', group: 'g' },
        { label: "A sea shell", emoji: '🐚', group: 'g' },
        { label: "A small crab", emoji: '🦀', group: 'g' },
        { label: "A seagull feather", emoji: '🪶', group: 'g' },
        { label: "Sunglasses", emoji: '🕶️', group: 'g' },
        { label: "A big tuna", emoji: '🐟', group: 'kg' },
        { label: "A sack of rice", emoji: '🍚', group: 'kg' },
        { label: "A diving tank", emoji: '🤿', group: 'kg' },
        { label: "A watermelon", emoji: '🍉', group: 'kg', hint: "A big watermelon is heavier than several bags of sugar." },
        { label: "A ship's anchor", emoji: '⚓', group: 'kg' }
      ]
    },
    dig: {
      q: "Dig up the fish market's old scales and read them!",
      w: 5, h: 4,
      finds: [
        { at: [1, 0], emoji: '⚖️', label: "A kitchen scale", text: "Its dial goes from 0 to 1,000 g. The needle points to 500 g.", question: { q: "How much is 500 g?", choices: ["Half a kilogram", "5 kilograms", "50 kilograms"], answer: 0, hint: "1 kg is 1,000 g. What is half of 1,000?", explain: "500 g is half of 1,000 g, so it's half a kilogram." } },
        { at: [3, 2], emoji: '🦐', label: "A shrimp scale", text: "The numbers go 0, 100, 200, with four little marks between them. The needle is on the second little mark after 100.", question: { q: "How much do the shrimp weigh?", choices: ["102 g", "120 g", "140 g"], answer: 2, hint: "Four marks split 100 into 5 steps. Each step is 20 g.", explain: "Each little mark is 20 g. Two marks after 100 is 100 + 20 + 20 = 140 g." } },
        { at: [0, 3], emoji: '🦀', label: "A crab basket", text: "Two crabs: one weighs 350 g, the other 450 g.", question: { q: "How much do they weigh together?", choices: ["700 g", "800 g", "8 kg"], answer: 1, hint: "350 + 450.", explain: "350 + 450 = 800 g. That's a little less than 1 kg." } }
      ]
    },
    quiz: [
      { q: "How many grams are in 1 kilogram?", choices: ["10", "100", "1,000"], answer: 2, hint: "Kilo means a thousand.", explain: "1 kilogram is 1,000 grams." },
      { q: "Which is the best unit for weighing a pearl?", choices: ["Grams", "Kilograms"], answer: 0, hint: "A pearl is tiny.", explain: "A pearl weighs only a few grams, so we use grams." },
      { q: "Which is heavier: 1 kg of feathers or 1 kg of stones?", choices: ["The stones", "They weigh the same", "The feathers"], answer: 1, hint: "Read the numbers, not the things.", explain: "1 kg is 1 kg! The feathers just take up much more space." },
      { q: "A fish weighs 1,500 g. How much is that?", choices: ["15 kg", "150 kg", "1 kg and 500 g"], answer: 2, hint: "1,000 g makes 1 kg.", explain: "1,500 g is 1,000 g and 500 g more: 1 kg and 500 g." },
      { q: "Squid costs 6 coins for each kilogram. How much do 3 kg cost?", choices: ["18 coins", "9 coins", "3 coins"], answer: 0, hint: "3 lots of 6.", explain: "3 × 6 = 18 coins." }
    ]
  }),
  lesson('measures4-sea-capacity', 4, "Litres and Millilitres: Filling the Water Barrels", 'capacity', 'Capacity in litres and millilitres', "How much does it hold? Fill Pip's barrels for a long voyage.", ['sort', 'dig'], {
    reading: [
      card("Capacity", '🪣', "Capacity is how much a container can hold. We measure liquids in litres, written L, and millilitres, written mL."),
      card("Millilitres", '🥄', "A millilitre is tiny: a teaspoon holds about 5 mL. A can of juice holds about 330 mL."),
      card("Litres", '🧴', "1 litre is 1,000 millilitres. A big bottle of water holds 1 or 2 L, and a bucket about 10 L."),
      card("Reading a jug", '📏', "Measuring jugs have lines. Put the jug on a flat table and bend down so your eye is level with the water. Read the line at the water's flat top.")
    ],
    sort: {
      q: "Would Pip measure it in millilitres or in litres?",
      groups: [{ id: 'ml', label: "Millilitres (mL)", emoji: '🥄' }, { id: 'l', label: "Litres (L)", emoji: '🛢️' }],
      items: [
        { label: "A spoonful of medicine", emoji: '🥄', group: 'ml' },
        { label: "A cup of milk", emoji: '🥛', group: 'ml' },
        { label: "A can of juice", emoji: '🥤', group: 'ml' },
        { label: "A squirt of sun cream", emoji: '🧴', group: 'ml' },
        { label: "Eye drops", emoji: '💧', group: 'ml' },
        { label: "A bathtub", emoji: '🛁', group: 'l' },
        { label: "A bucket", emoji: '🪣', group: 'l' },
        { label: "A fish tank", emoji: '🐠', group: 'l' },
        { label: "A boat's fuel tank", emoji: '⛽', group: 'l' },
        { label: "A water barrel", emoji: '🛢️', group: 'l' }
      ]
    },
    dig: {
      q: "Fill the water barrels for Pip's voyage! Dig up each job.",
      w: 5, h: 4,
      finds: [
        { at: [0, 0], emoji: '🪣', label: "A 10-litre bucket", text: "Pip fills it with 500 mL bottles.", question: { q: "How many 500 mL bottles fill the 10 L bucket?", choices: ["20", "5", "50"], answer: 0, hint: "Two 500 mL bottles make 1 L.", explain: "2 bottles make 1 L, so 10 L needs 10 × 2 = 20 bottles." } },
        { at: [4, 1], emoji: '🫙', label: "A measuring jug", text: "The water's top is halfway between the 200 mL line and the 400 mL line.", question: { q: "How much water is in the jug?", choices: ["250 mL", "350 mL", "300 mL"], answer: 2, hint: "What is halfway between 200 and 400?", explain: "Halfway between 200 and 400 is 300, so there are 300 mL." } },
        { at: [2, 3], emoji: '🛢️', label: "The crew's barrel", text: "Each sailor drinks 2 L of water a day. There are 4 sailors on a 3-day voyage.", question: { q: "How much water do they need?", choices: ["9 L", "24 L", "12 L"], answer: 1, hint: "First one day for everyone, then three days.", explain: "4 sailors × 2 L = 8 L a day. 8 L × 3 days = 24 L." } }
      ]
    },
    quiz: [
      { q: "How many millilitres make 1 litre?", choices: ["100", "10", "1,000"], answer: 2, hint: "Milli means a thousandth.", explain: "1 litre is 1,000 millilitres." },
      { q: "Which holds about 10 litres?", choices: ["A teaspoon", "A bucket", "A swimming pool"], answer: 1, hint: "A teaspoon is tiny and a pool is huge.", explain: "A bucket holds about 10 L." },
      { q: "How should you read a measuring jug?", choices: ["With your eye level with the water", "Looking down from above", "Holding it up in the air"], answer: 0, hint: "Bend down!", explain: "Put the jug on a flat table and bend down so your eye is level with the water's top." },
      { q: "Pip pours 250 mL out of a full 1 L bottle. How much is left?", choices: ["250 mL", "750 mL", "1,250 mL"], answer: 1, hint: "1 L is 1,000 mL.", explain: "1,000 − 250 = 750 mL." },
      { q: "Which unit would you use for the water in a dolphin pool?", choices: ["Millilitres", "Litres"], answer: 1, hint: "It holds an enormous amount!", explain: "A pool holds a huge amount of water, so we use litres (thousands and thousands of them!)." }
    ]
  }),

  // ───────────── Island 5: Pearl Reef (about age 10–11) ─────────────
  lesson('measures5-sea-tide-table', 5, "The Tide Table and the 24-Hour Clock", 'tide-tables', 'Tide tables and the 24-hour clock', "Read a tide table, count the hours between tides, and never get cut off by the sea.", ['sort', 'dig'], {
    reading: [
      card("The 24-hour clock", '🕒', "Timetables at sea use the 24-hour clock. After 12:00 noon the hours keep counting: 1 p.m. is 13:00, 3:35 p.m. is 15:35 and 9 p.m. is 21:00. Midnight is 00:00."),
      card("A tide table", '🌊', "A tide table lists each day's high and low tides, with their times and how high the water will be. Most coasts get two high tides and two low tides a day."),
      card("About six hours", '⏱️', "From high tide to low tide takes about 6 hours and 12 minutes. The tides come about 50 minutes later each day, so the table changes every day."),
      card("Stay safe", '🚶', "Some islands can only be reached on foot at low tide. Check the table, turn back in plenty of time, and never race the rising tide.")
    ],
    sort: {
      q: "Pip's tide table uses the 24-hour clock. Is each time before noon or after noon?",
      groups: [{ id: 'am', label: "Before noon (a.m.)", emoji: '🌅' }, { id: 'pm', label: "After noon (p.m.)", emoji: '🌇' }],
      items: [
        { label: "High tide at 03:10", emoji: '🌊', group: 'am' },
        { label: "Low tide at 09:22", emoji: '🏖️', group: 'am' },
        { label: "Ferry at 11:45", emoji: '⛴️', group: 'am' },
        { label: "Fishing boats out at 00:30", emoji: '🎣', group: 'am', hint: "00:30 is half an hour after midnight: very early in the morning." },
        { label: "Lunch at 12:15", emoji: '🥪', group: 'pm', hint: "12:15 is a quarter of an hour after noon." },
        { label: "High tide at 15:35", emoji: '🌊', group: 'pm' },
        { label: "Sunset at 18:50", emoji: '🌇', group: 'pm' },
        { label: "Low tide at 21:47", emoji: '🌙', group: 'pm' }
      ]
    },
    dig: {
      q: "Dig up Pip's tide-table scroll: High 03:10, Low 09:22, High 15:35, Low 21:47.",
      w: 5, h: 4,
      finds: [
        { at: [1, 1], emoji: '📜', label: "The afternoon high tide", text: "High tide: 15:35.", question: { q: "What is 15:35 on a 12-hour clock?", choices: ["5:35 p.m.", "3:35 p.m.", "1:35 p.m."], answer: 1, hint: "Take away 12 from the hours.", explain: "15 − 12 = 3, so 15:35 is 3:35 p.m." } },
        { at: [3, 0], emoji: '⏳', label: "Between the tides", text: "Low tide at 09:22, then high tide at 15:35.", question: { q: "How long is it from low tide to high tide?", choices: ["6 hours 13 minutes", "5 hours 13 minutes", "6 hours 57 minutes"], answer: 0, hint: "From 09:22 to 15:22 is 6 hours. Then to 15:35?", explain: "09:22 → 15:22 is 6 hours, and 15:22 → 15:35 is 13 minutes more: 6 hours 13 minutes." } },
        { at: [2, 3], emoji: '🪨', label: "The causeway sign", text: "The rocky path to Seal Island is safe from 1 hour before to 1 hour after low tide.", question: { q: "Low tide is at 09:22. By when must walkers be back?", choices: ["08:22", "11:22", "10:22"], answer: 2, hint: "One hour after low tide.", explain: "One hour after 09:22 is 10:22. After that, the rising tide covers the path." } }
      ]
    },
    quiz: [
      { q: "What is 7 p.m. on the 24-hour clock?", choices: ["07:00", "19:00", "17:00"], answer: 1, hint: "Add 12 to the hours after noon.", explain: "7 + 12 = 19, so 7 p.m. is 19:00." },
      { q: "Which time on a tide table is the latest in the day?", choices: ["15:35", "09:22", "21:47"], answer: 2, hint: "The bigger the hour, the later it is.", explain: "21:47 is 9:47 p.m., the latest of the three." },
      { q: "High tide is at 04:00. About when is the next low tide?", choices: ["About 05:00", "About 10:12", "About 16:00"], answer: 1, hint: "High to low takes about 6 hours 12 minutes.", explain: "04:00 + 6 hours 12 minutes = about 10:12." },
      { q: "Today's afternoon high tide is at 15:35. About when will it be tomorrow?", choices: ["About 16:25", "15:35 exactly", "About 14:45"], answer: 0, hint: "Tides come about 50 minutes later each day.", explain: "15:35 + 50 minutes = 16:25." },
      { q: "Why do walkers check the tide table before crossing to a tidal island?", choices: ["To see the fish", "So the rising tide doesn't cut them off", "Because the island closes at night"], answer: 1, hint: "What happens to the path at high tide?", explain: "The path is only open around low tide. The table shows when it's safe to cross, and when to turn back." }
    ]
  }),
  lesson('measures5-sea-converting', 5, "Converting Units at the Boatyard", 'unit-conversion', 'Converting metric units', "Millimetres to kilometres, grams to tonnes: same amount, new unit.", ['sort', 'dig'], {
    reading: [
      card("The metric family", '📏', "Metric units grow in steps: 10 millimetres (mm) make 1 centimetre, 100 cm make 1 metre, and 1,000 m make 1 kilometre (km)."),
      card("Kilo means 1,000", '🔢', "Kilo always means a thousand: 1 kilogram is 1,000 grams, and 1 kilometre is 1,000 metres. Milli means a thousandth: 1,000 millilitres make 1 litre."),
      card("Bigger unit, smaller number", '🔁', "To change to a smaller unit, multiply: 3 m = 300 cm. To change to a bigger unit, divide: 5,000 g = 5 kg."),
      card("Same amount, new name", '✅', "A 2 km swim and a 2,000 m swim are exactly the same distance. Converting changes the number and the unit, never the amount itself.")
    ],
    sort: {
      q: "Each card is the same as one of these. Sort them!",
      groups: [{ id: 'm', label: "Same as 1 metre", emoji: '📏' }, { id: 'kg', label: "Same as 1 kilogram", emoji: '⚖️' }, { id: 'l', label: "Same as 1 litre", emoji: '🧴' }, { id: 'km', label: "Same as 1 kilometre", emoji: '🛣️' }],
      items: [
        { label: "100 cm", emoji: '📐', group: 'm' },
        { label: "1,000 mm", emoji: '🪡', group: 'm', hint: "10 mm make 1 cm, so 1,000 mm make 100 cm." },
        { label: "1,000 g", emoji: '🧂', group: 'kg' },
        { label: "Two 500 g bags", emoji: '🛍️', group: 'kg' },
        { label: "1,000 mL", emoji: '💧', group: 'l' },
        { label: "Four 250 mL cups", emoji: '🥤', group: 'l', hint: "250 + 250 + 250 + 250 = 1,000 mL." },
        { label: "1,000 m", emoji: '🏃', group: 'km' },
        { label: "Ten 100 m laps", emoji: '🏊', group: 'km' }
      ]
    },
    dig: {
      q: "Dig around the boatyard and convert each measurement!",
      w: 6, h: 4,
      finds: [
        { at: [1, 1], emoji: '🪢', label: "A coil of rope", text: "The label says: 2,500 cm.", question: { q: "How many metres of rope is that?", choices: ["25 m", "250 m", "2,500 m"], answer: 0, hint: "100 cm make 1 m, so divide by 100.", explain: "2,500 ÷ 100 = 25. The rope is 25 m long." } },
        { at: [4, 0], emoji: '🔩', label: "A brass screw", text: "It's 30 mm long.", question: { q: "How many centimetres is that?", choices: ["300 cm", "3 cm", "30 cm"], answer: 1, hint: "10 mm make 1 cm.", explain: "30 ÷ 10 = 3. The screw is 3 cm long." } },
        { at: [2, 3], emoji: '🚤', label: "A motorboat", text: "It weighs 1,200 kg. A tonne is 1,000 kg.", question: { q: "Is the boat more or less than one tonne?", choices: ["Exactly 1 tonne", "Less than 1 tonne", "More than 1 tonne"], answer: 2, hint: "Compare 1,200 with 1,000.", explain: "1,200 kg is more than 1,000 kg, so the boat weighs more than 1 tonne: 1 tonne and 200 kg." } }
      ]
    },
    quiz: [
      { q: "How many metres are in 3 km?", choices: ["30", "300", "3,000"], answer: 2, hint: "1 km is 1,000 m.", explain: "3 × 1,000 = 3,000 m." },
      { q: "Which is longest?", choices: ["150 cm", "2 m", "1,200 mm"], answer: 1, hint: "Change them all into centimetres.", explain: "150 cm; 2 m = 200 cm; 1,200 mm = 120 cm. So 2 m is longest." },
      { q: "How many kilograms is 4,000 g?", choices: ["40 kg", "4 kg", "400 kg"], answer: 1, hint: "Divide by 1,000.", explain: "4,000 ÷ 1,000 = 4 kg." },
      { q: "What does 'kilo' mean?", choices: ["A thousand", "A hundred", "A tenth"], answer: 0, hint: "1 kilogram is 1,000 grams.", explain: "Kilo means a thousand." },
      { q: "A jug holds 2 L. How many 250 mL cups can it fill?", choices: ["4", "6", "8"], answer: 2, hint: "2 L is 2,000 mL. Four cups make 1 L.", explain: "Four 250 mL cups make 1 L, so 2 L fills 8 cups." }
    ]
  }),

  // ───────────── Island 6: Whale Bay (about age 11–12) ─────────────
  lesson('measures6-sea-budget', 6, "Saving and Budgeting for a Kayak Trip", 'budgets-saving', 'Saving, budgets and best buys', "Plan the money for a kayak trip: needs first, then save, then find the best buy.", ['sort', 'dig'], {
    reading: [
      card("Saving", '🐷', "Saving means keeping some money now to buy something later. If you save 15 coins every week, after 8 weeks you'll have 15 × 8 = 120."),
      card("A budget", '📒', "A budget is a plan for money: what comes in and what goes out. If more goes out than comes in, the plan doesn't work, so something has to change."),
      card("Needs and wants", '⚖️', "Needs are things you must have, like a life jacket for kayaking. Wants are nice to have, like a sparkly paddle grip. In a budget, needs come first."),
      card("The best buy", '🛒', "To compare prices, find the cost of one. 6 bottles for 18 coins is 3 coins each; 4 bottles for 16 is 4 each. The 6-pack is the better buy, if you'll use them all.")
    ],
    sort: {
      q: "Mina is planning a kayak trip around Whale Bay. Is each thing a need or a want?",
      groups: [{ id: 'need', label: "Need", emoji: '🛟' }, { id: 'want', label: "Want", emoji: '✨' }],
      items: [
        { label: "Life jacket", emoji: '🦺', group: 'need' },
        { label: "Paddle", emoji: '🛶', group: 'need' },
        { label: "Water bottle", emoji: '💧', group: 'need' },
        { label: "Sun cream", emoji: '🧴', group: 'need' },
        { label: "Whistle for emergencies", emoji: '📯', group: 'need', hint: "A whistle lets you call for help on the water." },
        { label: "Sparkly paddle grip", emoji: '✨', group: 'want' },
        { label: "Kayak stickers", emoji: '🏷️', group: 'want' },
        { label: "Waterproof speaker", emoji: '🔊', group: 'want' },
        { label: "Designer sunglasses", emoji: '🕶️', group: 'want', hint: "Cheap sunglasses protect your eyes just as well. The designer name is the want." }
      ]
    },
    dig: {
      q: "Dig into Pip's money tin and solve each money puzzle!",
      w: 5, h: 4,
      finds: [
        { at: [0, 2], emoji: '🤿', label: "A snorkel-set price tag", text: "Mina saves 12 coins a week for a snorkel set that costs 96.", question: { q: "How many weeks must she save?", choices: ["6 weeks", "12 weeks", "8 weeks"], answer: 2, hint: "How many 12s make 96?", explain: "96 ÷ 12 = 8. She needs to save for 8 weeks." } },
        { at: [3, 0], emoji: '🧃', label: "Two juice deals", text: "Deal A: 5 juice boxes for 20 coins. Deal B: 3 juice boxes for 15 coins.", question: { q: "Which deal is cheaper for each box?", choices: ["Deal A", "Deal B", "They're the same"], answer: 0, hint: "Find the price of one box in each deal.", explain: "Deal A: 20 ÷ 5 = 4 coins a box. Deal B: 15 ÷ 3 = 5 coins a box. Deal A is the better buy." } },
        { at: [4, 3], emoji: '🧽', label: "A boat-washing diary", text: "Mina earns 30 coins a week washing boats and spends 18.", question: { q: "How much does she save each week?", choices: ["48 coins", "12 coins", "18 coins"], answer: 1, hint: "Money in, take away money out.", explain: "30 − 18 = 12 coins saved each week." } }
      ]
    },
    quiz: [
      { q: "A budget shows 50 coins coming in and 65 going out. What's the problem?", choices: ["Too much saving", "Nothing at all", "More is going out than coming in"], answer: 2, hint: "Compare 65 with 50.", explain: "65 is more than 50: the plan spends 15 coins more than it has." },
      { q: "Which is a need for a safe kayak trip?", choices: ["Kayak stickers", "A life jacket", "A speaker"], answer: 1, hint: "Which one could save your life?", explain: "A life jacket keeps you safe on the water: it's a need." },
      { q: "Ben saves 20 coins a week. How many weeks until he has 140?", choices: ["7", "6", "120"], answer: 0, hint: "How many 20s make 140?", explain: "140 ÷ 20 = 7 weeks." },
      { q: "Rope costs 12 coins for 3 m, or 15 coins for 5 m. Which is cheaper per metre?", choices: ["3 m for 12", "5 m for 15", "They're the same"], answer: 1, hint: "Find the cost of 1 m in each.", explain: "12 ÷ 3 = 4 coins a metre; 15 ÷ 5 = 3 coins a metre. The 5 m rope is cheaper per metre." },
      { q: "Why is it smart to make a budget?", choices: ["To plan, so the money doesn't run out", "To spend money faster", "To make prices go down"], answer: 0, hint: "A budget is a plan.", explain: "A budget plans what comes in and goes out, so you can pay for needs and save for wants." }
    ]
  }),
  lesson('measures6-sea-map-scale', 6, "Map Scales: How Far Is the Island?", 'map-scale', 'Map scales and distances', "1 cm on the chart, 2 km at sea: use the scale to find where Pip's boat lands.", ['maphunt', 'sort'], {
    reading: [
      card("Maps are shrunk", '🗺️', "A map shows a real place made much smaller. Its scale tells you how much smaller, so you can work out real distances."),
      card("Reading a scale", '📏', "A scale like '1 cm = 2 km' means each centimetre on the map stands for 2 kilometres in real life. So 5 cm on the map is 5 × 2 = 10 km."),
      card("Working backwards", '🔁', "To find how long a trip looks on the map, divide: with 1 cm = 2 km, a 12 km trip is 12 ÷ 2 = 6 cm on the map."),
      card("Ratio scales", '🔢', "Some maps write the scale as a ratio, like 1 : 100,000. That means 1 cm on the map is 100,000 cm in real life, and 100,000 cm is 1 km.")
    ],
    maphunt: {
      q: "Pip's sea chart has a scale of 1 cm = 2 km. Work out each trip, then tap where the boat lands!",
      map: { regions: [
        { id: 'mainland', label: "The mainland", kind: 'land', points: [[0, 0], [13, 0], [15, 10], [11, 20], [16, 28], [12, 40], [14, 50], [10, 60], [0, 60]], at: [6, 46], emoji: '🌳' },
        { id: 'harbour', label: "Pip's harbour", kind: 'land', points: [[9, 25], [17, 25], [19, 29], [17, 34], [9, 34]], at: [13, 30], emoji: '⚓' },
        { id: 'seal-rock', label: "Seal Rock", kind: 'land', points: [[29, 35], [35, 35], [36, 41], [30, 42], [28, 39]], at: [32, 39], emoji: '🦭' },
        { id: 'gull-island', label: "Gull Island", kind: 'land', points: [[46, 8], [54, 8], [55, 14], [49, 17], [45, 14]], at: [50, 13], emoji: '🐦' },
        { id: 'lighthouse-rock', label: "Lighthouse Rock", kind: 'land', points: [[56, 47], [64, 47], [64, 53], [57, 54]], at: [60, 51], emoji: '🗼' },
        { id: 'turtle-key', label: "Turtle Key", kind: 'land', points: [[68, 37], [77, 36], [78, 43], [70, 45], [67, 41]], at: [73, 41], emoji: '🐢' },
        { id: 'palm-island', label: "Palm Island", kind: 'land', points: [[77, 46], [85, 46], [86, 52], [80, 55], [76, 51]], at: [81, 51], emoji: '🌴' }
      ] },
      clues: [
        { q: "Every trip starts at Pip's harbour, with the anchor. Tap it first!", region: 'harbour', hint: "Look on the mainland's coast, on the left." },
        { q: "Seal Rock 🦭 is 2 cm away on the chart, Gull Island 🐦 is 4 cm, and Turtle Key 🐢 is 6 cm. Pip sails 8 km. Where does he land?", region: 'gull-island', hint: "8 km ÷ 2 km for each centimetre = how many cm?" },
        { q: "Same chart. Which of those places is only 4 km from the harbour?", region: 'seal-rock', hint: "4 km ÷ 2 = 2 cm." },
        { q: "Lighthouse Rock 🗼 is 5 cm away and Palm Island 🌴 is 7 cm. The ferry sails 14 km. Where does it stop?", region: 'palm-island', hint: "14 ÷ 2 = ? cm." },
        { q: "The supply boat sails 10 km. Is that Lighthouse Rock 🗼 (5 cm) or Turtle Key 🐢 (6 cm)? Tap it!", region: 'lighthouse-rock', hint: "10 ÷ 2 = ? cm." },
        { q: "Pip's longest trip is 12 km. Turtle Key 🐢 is 6 cm away and Gull Island 🐦 is 4 cm. Where is he going?", region: 'turtle-key', hint: "12 km on a chart where 1 cm = 2 km." }
      ]
    },
    sort: {
      q: "On a map where 1 cm = 5 km, how far is each route really? Sort them!",
      groups: [{ id: 'k10', label: "10 km", emoji: '🚣' }, { id: 'k20', label: "20 km", emoji: '⛵' }, { id: 'k35', label: "35 km", emoji: '🛳️' }],
      items: [
        { label: "2 cm on the map", emoji: '📏', group: 'k10' },
        { label: "Two 1 cm hops", emoji: '🐸', group: 'k10' },
        { label: "4 cm on the map", emoji: '📐', group: 'k20' },
        { label: "Twice a 2 cm route", emoji: '🔁', group: 'k20', hint: "Twice 2 cm is 4 cm. 4 × 5 = ?" },
        { label: "7 cm on the map", emoji: '🗺️', group: 'k35' },
        { label: "A 3 cm route, then 4 cm more", emoji: '➕', group: 'k35', hint: "3 + 4 = 7 cm altogether." }
      ]
    },
    quiz: [
      { q: "A map's scale is 1 cm = 5 km. How far is 3 cm on the map?", choices: ["8 km", "15 km", "3 km"], answer: 1, hint: "3 lots of 5 km.", explain: "3 × 5 = 15 km." },
      { q: "The scale is 1 cm = 2 km. How long will a 10 km route look on the map?", choices: ["5 cm", "20 cm", "12 cm"], answer: 0, hint: "Divide the real distance by 2.", explain: "10 ÷ 2 = 5 cm." },
      { q: "What does a scale of 1 : 100,000 mean?", choices: ["1 cm on the map is 100 m", "The map shows 100,000 places", "1 cm on the map is 1 km in real life"], answer: 2, hint: "100,000 cm = 1,000 m.", explain: "1 cm stands for 100,000 cm, which is 1,000 m, or 1 km." },
      { q: "Map A has 1 cm = 1 km. Map B has 1 cm = 10 km. Which map shows the same island bigger?", choices: ["Map B", "Map A", "Both the same"], answer: 1, hint: "On which map does each centimetre cover less ground?", explain: "On Map A each cm is only 1 km, so the island needs more centimetres: it looks bigger and shows more detail." },
      { q: "A scale bar shows 0 to 3 km over 6 cm. How far is 1 cm?", choices: ["2 km", "Half a kilometre (500 m)", "3 km"], answer: 1, hint: "Share 3 km between 6 cm.", explain: "3 km ÷ 6 = 0.5 km, so each centimetre is 500 m." }
    ]
  }),

  // ───────────── Island 7: Deep Blue Station (about age 12–13) ─────────────
  lesson('measures7-sea-knots', 7, "Knots and Nautical Miles: How Fast Is the Boat?", 'knots-speed', 'Speed at sea: knots and nautical miles', "Speed = distance ÷ time, the sailors' way, from the old log line to the station's logbook.", ['experiment', 'dig'], {
    reading: [
      card("Speed", '🚤', "Speed is distance divided by time. A boat that goes 30 km in 2 hours is going 30 ÷ 2 = 15 km per hour."),
      card("Nautical miles", '🌐', "Sailors measure distance in nautical miles. One nautical mile is 1,852 metres. It was chosen to match the Earth's size: one minute (1/60 of a degree) of latitude."),
      card("Knots", '🪢', "A speed of 1 nautical mile per hour is called 1 knot. Long ago, sailors threw a wooden log on a rope with knots tied along it, and counted how many knots ran out in a set time."),
      card("Time and distance", '⏱️', "Distance = speed × time, and time = distance ÷ speed. A ferry at 12 knots covers 36 nautical miles in 3 hours.")
    ],
    sim: {
      id: 'race',
      predict: { q: "In the lab, cart A (the sailing boat) goes 4 m/s and cart B (the speedboat) goes 10 m/s. They race for 5 seconds. How much farther does cart B go?", choices: ["6 metres", "50 metres", "30 metres"], answer: 2, explain: "Cart A goes 4 × 5 = 20 m and cart B goes 10 × 5 = 50 m. 50 − 20 = 30 m farther." }
    },
    dig: {
      q: "Dig up the pages of an old captain's logbook!",
      w: 5, h: 4,
      finds: [
        { at: [1, 0], emoji: '📖', label: "The ferry page", text: "The ferry sailed 48 nautical miles in 4 hours.", question: { q: "What was its speed?", choices: ["12 knots", "52 knots", "192 knots"], answer: 0, hint: "Speed = distance ÷ time.", explain: "48 ÷ 4 = 12 nautical miles per hour: 12 knots." } },
        { at: [4, 2], emoji: '⛵', label: "The yacht page", text: "A yacht sails at 6 knots. The island is 30 nautical miles away.", question: { q: "How long will the trip take?", choices: ["6 hours", "5 hours", "180 hours"], answer: 1, hint: "Time = distance ÷ speed.", explain: "30 ÷ 6 = 5 hours." } },
        { at: [2, 3], emoji: '🪢', label: "A knotted rope", text: "An old log line, with knots tied along it at equal spaces.", decode: { q: "What did sailors count as the rope ran out?", message: 'KNOTS', explain: "Sailors counted the knots that ran out while a little sandglass emptied. The more knots, the faster the ship: that's why we still say 'knots'." } }
      ]
    },
    quiz: [
      { q: "What speed is 1 knot?", choices: ["1 kilometre per minute", "1 nautical mile per hour", "1 metre per second"], answer: 1, hint: "Knots are measured in nautical miles.", explain: "1 knot is 1 nautical mile per hour." },
      { q: "How long is one nautical mile?", choices: ["1,000 m", "100 m", "1,852 m"], answer: 2, hint: "It's a bit longer than a kilometre.", explain: "One nautical mile is 1,852 metres." },
      { q: "A whale swims at 5 knots for 6 hours. How far does it go?", choices: ["30 nautical miles", "11 nautical miles", "1.2 nautical miles"], answer: 0, hint: "Distance = speed × time.", explain: "5 × 6 = 30 nautical miles." },
      { q: "A boat travels 90 km in 3 hours. What is its speed?", choices: ["270 km per hour", "30 km per hour", "93 km per hour"], answer: 1, hint: "Speed = distance ÷ time.", explain: "90 ÷ 3 = 30 km per hour." },
      { q: "Why are nautical miles handy for navigators?", choices: ["They match the latitude lines on a sea chart", "They are shorter than metres", "Fish understand them"], answer: 0, hint: "One nautical mile is one minute of latitude.", explain: "Because a nautical mile is one minute of latitude, navigators can measure distances straight off the latitude scale on the side of a chart." }
    ]
  }),
  lesson('measures7-sea-exchange', 7, "Money Around the World: Exchange Rates", 'exchange-rates', 'Currencies and exchange rates', "Won, yen, euros and dollars: estimate first, then convert exactly.", ['maphunt', 'sort'], {
    reading: [
      card("Currencies", '💱', "Many countries have their own money, called a currency: the won in Korea, the yen in Japan, the yuan in China, the dollar in the USA, and the euro, shared by many European countries."),
      card("Exchange rates", '🔁', "An exchange rate says how much of one currency you get for another. Rates change every day. If 1 dollar is worth 1,400 won, then 5 dollars is worth 5 × 1,400 = 7,000 won."),
      card("Converting back", '↩️', "To go the other way, divide. If 1 euro is worth 160 yen, then 800 yen is worth 800 ÷ 160 = 5 euros."),
      card("Estimate first", '🎯', "Round before you work it out: 19 euros at 160 yen each is about 20 × 160 = 3,200 yen. The exact answer, 3,040 yen, should be close to your estimate.")
    ],
    maphunt: {
      q: "Pip is sailing round the world. Tap the continent where each currency is used!",
      map: 'world',
      clues: [
        { q: "The yen is the money of Japan. Which continent?", region: 'asia', hint: "Japan is a chain of islands off the east coast of the biggest continent." },
        { q: "The euro is shared by many countries, like France, Germany and Spain. Which continent?", region: 'europe', hint: "It's north of Africa." },
        { q: "The real is the money of Brazil, home of the Amazon. Which continent?", region: 'south-america', hint: "Brazil is the biggest country of a continent shaped like a carrot." },
        { q: "The rand is the money of South Africa. Which continent?", region: 'africa', hint: "Its name is in the question!" },
        { q: "The Canadian dollar is used in Canada. Which continent?", region: 'north-america', hint: "Canada is at the top of the Americas." },
        { q: "The Australian dollar is used on the smallest continent. Tap it!", region: 'australia', hint: "Look south-east of Asia." }
      ]
    },
    sort: {
      q: "Pip's example rate: 1 dollar = 1,400 won. About how many won is each amount? Estimate!",
      groups: [{ id: 'w14k', label: "About 14,000 won", emoji: '💴' }, { id: 'w28k', label: "About 28,000 won", emoji: '💵' }, { id: 'w140k', label: "About 140,000 won", emoji: '💰' }],
      items: [
        { label: "10 dollars", emoji: '🍦', group: 'w14k' },
        { label: "9 dollars and 90 cents", emoji: '🧢', group: 'w14k', hint: "9.90 is very nearly 10." },
        { label: "20 dollars", emoji: '📕', group: 'w28k' },
        { label: "21 dollars", emoji: '🎟️', group: 'w28k', hint: "21 rounds to 20. 20 × 1,400 = ?" },
        { label: "100 dollars", emoji: '🤿', group: 'w140k' },
        { label: "98 dollars", emoji: '🧳', group: 'w140k', hint: "98 is close to 100." }
      ]
    },
    quiz: [
      { q: "Suppose 1 dollar = 1,400 won. How many won do you get for 3 dollars?", choices: ["1,403", "4,200", "4,000"], answer: 1, hint: "3 lots of 1,400.", explain: "3 × 1,400 = 4,200 won." },
      { q: "Suppose 1 euro = 160 yen. How many euros is 800 yen?", choices: ["5", "640", "960"], answer: 0, hint: "Going back, divide.", explain: "800 ÷ 160 = 5 euros." },
      { q: "Estimate: 21 dollars, at 1,400 won to the dollar, is about…", choices: ["2,800 won", "280,000 won", "28,000 won"], answer: 2, hint: "Round 21 to 20 first.", explain: "20 × 1,400 = 28,000 won. (The exact answer is 29,400.)" },
      { q: "Why does a traveller check the exchange rate on the day they change money?", choices: ["Rates change from day to day", "Rates never change", "Coins get heavier"], answer: 0, hint: "Today's rate might not be tomorrow's.", explain: "Exchange rates go up and down every day, so the amount you get changes too." },
      { q: "Which currency is shared by many European countries?", choices: ["The yen", "The euro", "The rand"], answer: 1, hint: "France, Germany and Spain all use it.", explain: "The euro is used by many countries in Europe." }
    ]
  })
];

/* ------------------------------------------------------------ Geography (Grandma Inka) */

/** A guide to chat with in the Map Makers' Pavilion (every Geography lesson has one). */
const guide = (name, role, look, intro, topics, challenge, farewell, portrayal = 'generic') => ({ npc: { name, role, look, portrayal }, intro, topics: topics.map(([ask, answer]) => ({ ask, answer })), challenge, farewell });

const SEA_GEOGRAPHY = [
  // ───────────── Island 1: Shell Beach (about age 6–7) ─────────────
  lesson('geography1-sea-island-map', 1, "Reading the Island Map", 'map-reading', 'Reading a simple map', "A map is a picture from above. Find the beach, the forest and the village on Lani's island map.", ['chat', 'maphunt'], {
    reading: [
      card("A picture from above", '🦅', "A map shows a place the way a bird would see it, looking straight down from the sky."),
      card("Colours on a map", '🎨', "On most maps, blue means water and green means land with plants. Yellow can show sand, and brown or grey can show mountains."),
      card("Symbols and the key", '📍', "Maps use little pictures called symbols: a tree for a forest, a little house for a village. The key tells you what each symbol means.")
    ],
    dialogue: guide("Lani, a girl from the island village", "a girl who draws maps of her island", 'guide',
      "Hi! I'm Lani. I live in the village on this island, and I love drawing maps of it. Want to see?",
      [
        ["How do you draw a map?", "I imagine I'm a seagull flying high above! Then I draw what I'd see: the shape of the island, the beach around it, and the trees."],
        ["Why is the sea blue on your map?", "Because almost every map uses blue for water. Then anyone who reads my map knows where to swim and where to walk."],
        ["What's a key?", "It's a little box in the corner of a map that explains the symbols. My key says a 🌲 means forest and a 🏠 means a house in the village."],
        ["What's a lagoon?", "A lagoon is calm, shallow water, sheltered from the big waves by a reef or a strip of land. It's the best place to paddle!"]
      ],
      { q: "On Lani's map, what does blue usually show?", choices: ["Mountains", "Water", "Houses"], answer: 1, explain: "Almost every map uses blue for water: the sea, lakes and rivers." },
      "Bye! Try drawing a map of your bedroom, the way a bird would see it!"),
    maphunt: {
      q: "Help Lani find these places on her island map!",
      map: 'island',
      clues: [
        { q: "Where do the people live? Find the village with the little houses!", region: 'village', hint: "Look on the east side of the island." },
        { q: "Where is the forest, full of trees?", region: 'forest', hint: "Look for the 🌲 and 🌴 on the west side." },
        { q: "Find the volcano, the tall mountain in the north.", region: 'volcano', hint: "Look for the 🌋 at the top of the island." },
        { q: "Where is the calm, shallow lagoon?", region: 'lagoon', hint: "It's small water inside the island, near the duck 🦆." },
        { q: "Tap the sandy beach where the turtles lay their eggs.", region: 'beach', hint: "It runs along the south of the island, by the shell 🐚." },
        { q: "Where is the coral reef, at the south-west edge?", region: 'reef', hint: "Look in the water, near the fish 🐠." }
      ]
    },
    quiz: [
      { q: "A map shows a place as if you were…", choices: ["Inside a cave", "Looking down from the sky", "Under the ground"], answer: 1, hint: "Think of a bird flying over.", explain: "A map shows a place from above, the way a bird would see it." },
      { q: "What does the key of a map tell you?", choices: ["What the symbols mean", "Who drew it", "How old it is"], answer: 0, hint: "It's a little box in the corner.", explain: "The key explains what each symbol on the map means." },
      { q: "On a map, a little 🌲 symbol probably means…", choices: ["A lake", "A school", "A forest"], answer: 2, hint: "What does a tree stand for?", explain: "A tree symbol usually means a forest or woods." },
      { q: "What is a lagoon?", choices: ["Calm, shallow water sheltered from the waves", "A tall mountain", "A busy road"], answer: 0, hint: "Lani likes to paddle there.", explain: "A lagoon is calm, shallow water, sheltered by a reef or a strip of land." },
      { q: "What colour usually shows water on a map?", choices: ["Red", "Black", "Blue"], answer: 2, hint: "The colour of the sea.", explain: "Blue shows water: the sea, lakes and rivers." }
    ]
  }),
  lesson('geography1-sea-compass', 1, "North, East, South, West", 'compass-directions', 'Compass directions', "Find your way round the harbour with Kai and his compass.", ['chat', 'maphunt', 'treasure'], {
    reading: [
      card("Four directions", '🧭', "The four main directions are north, east, south and west. On most maps, north is at the top. Going round clockwise from the top: north, east, south, west."),
      card("The Sun helps", '☀️', "The Sun rises in the east and sets in the west. At sunrise, if you face the Sun, north is on your left."),
      card("A compass", '🧲', "A compass needle is a tiny magnet that swings round to point north. Sailors use one to find their way, even when they can't see land.")
    ],
    dialogue: guide("Kai, a young sailor", "a boy who helps on his family's fishing boat", 'sailor',
      "Ahoy! I'm Kai. I help my mum on our fishing boat, and I always know which way is home.",
      [
        ["How do you know which way is north?", "I look at my compass! Its needle always swings round to point north. Then I know where everything else is."],
        ["Where does the Sun come up?", "In the east! Every morning it pops up over the sea on the east side of our harbour, and in the evening it sinks into the sea in the west."],
        ["What's between north and east?", "North-east! And between north and west is north-west. Sailors use these in-between directions all the time."],
        ["Do you ever get lost?", "Not with a map and a compass! Mum taught me: know where you are, know which way is north, and you can always find home."]
      ],
      { q: "Where does the Sun rise?", choices: ["In the west", "In the east", "In the north"], answer: 1, explain: "The Sun rises in the east and sets in the west." },
      "Fair winds! Next time you're outside, find out which way your window faces."),
    maphunt: {
      q: "Kai's harbour is in the middle. Use the compass to find each place!",
      map: { regions: [
        { id: 'harbour', label: "The harbour", kind: 'water', points: [[40, 23], [60, 23], [60, 37], [40, 37]], at: [50, 31], emoji: '⚓' },
        { id: 'lighthouse', label: "The lighthouse", kind: 'land', points: [[44, 2], [56, 2], [57, 13], [43, 13]], at: [50, 12.5], emoji: '🗼' },
        { id: 'market', label: "The fish market", kind: 'land', points: [[78, 23], [96, 23], [96, 37], [78, 37]], at: [87, 31], emoji: '🐟' },
        { id: 'beach', label: "The beach", kind: 'land', points: [[36, 47], [64, 47], [66, 58], [34, 58]], at: [50, 54], emoji: '🏖️' },
        { id: 'boatyard', label: "The boatyard", kind: 'land', points: [[4, 23], [22, 23], [22, 37], [4, 37]], at: [13, 31], emoji: '🛶' },
        { id: 'seal-rock', label: "Seal Rock", kind: 'land', points: [[65, 4], [76, 4], [78, 12], [67, 14]], at: [71, 13], emoji: '🦭' }
      ] },
      clues: [
        { q: "The lighthouse is north of the harbour. Tap it!", region: 'lighthouse', hint: "North is at the top of the map." },
        { q: "The beach is south of the harbour. Where is it?", region: 'beach', hint: "South is at the bottom." },
        { q: "Kai sells his fish east of the harbour. Find the fish market!", region: 'market', hint: "East is on the right." },
        { q: "The boats are mended west of the harbour. Find the boatyard!", region: 'boatyard', hint: "West is on the left." },
        { q: "The seals sun themselves north-east of the harbour. Where?", region: 'seal-rock', hint: "Between north (up) and east (right)." }
      ]
    },
    artifact: { model: 'compass', name: "A ship's compass", text: "A compass needle is a thin magnet that lines up with the Earth's own magnetism and points north. Sailors in China were using magnetic compasses at sea about 900 years ago, and soon sailors in many other lands used them too." },
    quiz: [
      { q: "On most maps, which direction is at the top?", choices: ["South", "West", "North"], answer: 2, hint: "The compass needle points to it.", explain: "North is at the top of most maps." },
      { q: "Which direction is opposite to east?", choices: ["West", "North", "South"], answer: 0, hint: "The Sun rises in one and sets in the other.", explain: "East and west are opposite each other." },
      { q: "Which way does a compass needle point?", choices: ["Toward the nearest fish", "North", "Wherever you walk"], answer: 1, hint: "That's what makes it useful!", explain: "A compass needle swings round to point north." },
      { q: "Where does the Sun set?", choices: ["In the east", "In the west", "In the north"], answer: 1, hint: "It rises in the east…", explain: "The Sun sets in the west." },
      { q: "What do we call the direction between north and east?", choices: ["South-west", "East-south", "North-east"], answer: 2, hint: "Put the two names together.", explain: "Between north and east is north-east." }
    ]
  }),

  // ───────────── Island 2: Coral Cove (about age 7–8) ─────────────
  lesson('geography2-sea-continents-oceans', 2, "Seven Continents, Five Oceans", 'continents-oceans', 'Continents and oceans', "Sail round the world with Captain Rosa and find every continent and ocean.", ['chat', 'maphunt', 'sort'], {
    reading: [
      card("A watery world", '🌍', "Spin a globe and stop it with your finger, and you'll most likely land on water. The ocean covers far more of the Earth than land does."),
      card("Seven continents", '🗺️', "The big pieces of land are the continents: Asia, Africa, North America, South America, Antarctica, Europe and Australia. Asia is the biggest, and Australia the smallest."),
      card("Five oceans", '🌊', "The oceans are the Pacific, the Atlantic, the Indian, the Southern and the Arctic. They all join up into one world ocean. The Pacific is the biggest, and the Arctic the smallest.")
    ],
    dialogue: guide("Captain Rosa, a round-the-world sailor", "a sailor who sailed her little boat around the world", 'sailor',
      "Hello, sailor! I'm Captain Rosa. I've sailed my little boat all the way around the world, across three great oceans!",
      [
        ["Which ocean is the biggest?", "The Pacific! It's so big that all the continents together could fit inside it. It took me weeks and weeks to sail across."],
        ["Are there walls between the oceans?", "No! They all join up into one big world ocean. People gave the different parts names to make maps easier."],
        ["Which continent is the coldest?", "Antarctica, at the South Pole. It's covered in thick ice, and penguins live on its coasts. The only people there are scientists in research stations."],
        ["What was the best part of your trip?", "Watching dolphins race beside my boat in the Atlantic, and seeing millions of stars over the Indian Ocean, far from any city lights."]
      ],
      { q: "How many continents are there?", choices: ["Five", "Ten", "Seven"], answer: 2, explain: "There are seven continents: Asia, Africa, North America, South America, Antarctica, Europe and Australia." },
      "Fair winds! One day maybe you'll sail around the world too."),
    maphunt: {
      q: "Sail round the world map with Captain Rosa!",
      map: 'world',
      clues: [
        { q: "Find the biggest continent, Asia.", region: 'asia', hint: "It's at the top right, the biggest land of all." },
        { q: "Which ocean lies between Africa and Australia?", region: 'indian', hint: "It's south of Asia." },
        { q: "Tap the coldest continent, covered in ice.", region: 'antarctica', hint: "Look at the very bottom of the map." },
        { q: "Which ocean separates Europe and Africa from the Americas?", region: 'atlantic', hint: "It's in the middle, a long ocean shaped a bit like an S." },
        { q: "Find the small, icy ocean around the North Pole.", region: 'arctic', hint: "Look at the very top." },
        { q: "Tap South America, home of the Amazon rainforest.", region: 'south-america', hint: "It's below North America, on the left." }
      ]
    },
    sort: {
      q: "Is it a continent or an ocean? Help Rosa sort her logbook!",
      groups: [{ id: 'continent', label: "Continent (land)", emoji: '🏔️' }, { id: 'ocean', label: "Ocean (water)", emoji: '🌊' }],
      items: [
        { label: "Asia", emoji: '🐼', group: 'continent' },
        { label: "Africa", emoji: '🦒', group: 'continent' },
        { label: "Europe", emoji: '🏰', group: 'continent' },
        { label: "Antarctica", emoji: '🐧', group: 'continent', hint: "Antarctica is land, buried under thick ice." },
        { label: "Australia", emoji: '🦘', group: 'continent' },
        { label: "North America", emoji: '🦬', group: 'continent' },
        { label: "South America", emoji: '🦜', group: 'continent' },
        { label: "Pacific", emoji: '🐋', group: 'ocean' },
        { label: "Atlantic", emoji: '🐬', group: 'ocean' },
        { label: "Indian", emoji: '🐢', group: 'ocean', hint: "The Indian Ocean, south of India." },
        { label: "Arctic", emoji: '🐻‍❄️', group: 'ocean', hint: "The Arctic is a frozen ocean, with no land at the North Pole." },
        { label: "Southern", emoji: '🧊', group: 'ocean' }
      ]
    },
    quiz: [
      { q: "Which is the biggest ocean?", choices: ["The Atlantic", "The Arctic", "The Pacific"], answer: 2, hint: "Captain Rosa took weeks to cross it.", explain: "The Pacific is the biggest ocean on Earth." },
      { q: "Which is the biggest continent?", choices: ["Asia", "Europe", "Australia"], answer: 0, hint: "It's at the top right of the map.", explain: "Asia is the biggest continent." },
      { q: "Which ocean is around the North Pole?", choices: ["The Southern Ocean", "The Arctic Ocean", "The Indian Ocean"], answer: 1, hint: "Polar bears live there.", explain: "The Arctic Ocean is around the North Pole." },
      { q: "Does the Earth have more land or more ocean?", choices: ["More land", "Exactly the same", "More ocean"], answer: 2, hint: "Spin a globe!", explain: "The ocean covers far more of the Earth than land does." },
      { q: "Which continent is covered in ice?", choices: ["Africa", "Antarctica", "South America"], answer: 1, hint: "It's at the South Pole.", explain: "Antarctica is covered in thick ice." }
    ]
  }),
  lesson('geography2-sea-coast-shapes', 2, "Island, Peninsula, Bay and Cape", 'coastal-landforms', 'Shapes of the coast', "Paddle along a coast with Mateo and name its shapes: island, peninsula, bay, cape and strait.", ['chat', 'maphunt'], {
    reading: [
      card("Island", '🏝️', "An island is land with water all around it. Some are tiny; the biggest, Greenland, is huge."),
      card("Peninsula", '👆', "A peninsula is land with water on three sides, joined to bigger land on the fourth, like a finger sticking out into the sea. Korea and Italy are peninsulas."),
      card("Bay", '🌙', "A bay is where the sea curves into the land. Its water is calmer and sheltered, so many harbours are built in bays."),
      card("Cape and strait", '🗺️', "A cape is a point of land poking out into the sea. A strait is a narrow strip of sea between two pieces of land.")
    ],
    dialogue: guide("Mateo, a sea kayaker", "a kayaker who paddles along coasts all over the world", 'explorer',
      "¡Hola! I'm Mateo. I paddle my sea kayak along coasts all over the world, and every coast has its own shapes.",
      [
        ["What's your favourite coast shape?", "Bays! When the wind blows hard, I paddle into a bay, where the water is calm and sheltered. That's why so many harbours are built in bays."],
        ["Is a peninsula an island?", "Almost, but not quite! A peninsula is joined to the land on one side. An island has water all the way around it."],
        ["What's the trickiest part of a coast?", "Going round a cape. The wind and waves can be strong at the tip, so sailors take extra care there."],
        ["Can you paddle across a strait?", "Some, if they're short and calm! The Strait of Gibraltar, between Europe and Africa, is only about 14 kilometres wide at its narrowest, but its currents are strong, so only experts try."]
      ],
      { q: "Which has water on three sides but is joined to land on the fourth?", choices: ["An island", "A bay", "A peninsula"], answer: 2, explain: "A peninsula sticks out into the sea, with water on three sides." },
      "¡Adiós! Next time you see a map of a coast, look for its bays and capes."),
    maphunt: {
      q: "Paddle along Mateo's coast and find each shape!",
      map: { regions: [
        { id: 'open-sea', label: "The open sea", kind: 'water', points: [[0, 0], [100, 0], [100, 60], [0, 60]], at: [46, 11], emoji: '🌊' },
        { id: 'mainland', label: "The mainland", kind: 'land', points: [[0, 40], [24, 40], [40, 40], [60, 44], [74, 44], [84, 42], [100, 44], [100, 60], [0, 60]], at: [55, 53], emoji: '🏘️' },
        { id: 'bay', label: "The bay", kind: 'water', points: [[24, 39], [40, 39], [38, 48], [31, 51], [25, 48]], at: [31, 44], emoji: '⛵' },
        { id: 'peninsula', label: "The peninsula", kind: 'land', points: [[60, 45], [62, 30], [64, 18], [68, 12], [72, 16], [73, 30], [74, 45]], at: [67, 30], emoji: '🌲' },
        { id: 'cape', label: "The cape", kind: 'land', points: [[84, 43], [90, 31], [95, 24], [97, 29], [96, 43]], at: [92, 36], emoji: '🗼' },
        { id: 'island', label: "The island", kind: 'land', points: [[6, 17], [20, 14], [27, 20], [24, 29], [8, 30]], at: [16, 23], emoji: '🏝️' },
        { id: 'strait', label: "The strait", kind: 'water', points: [[4, 31.5], [25, 30.5], [25, 39], [4, 39]], at: [15, 38.8], emoji: '🛶' }
      ] },
      clues: [
        { q: "Find the island: land with water all around it.", region: 'island', hint: "It's out in the sea, not touching the mainland." },
        { q: "Find the peninsula: a finger of land with water on three sides.", region: 'peninsula', hint: "It points north from the mainland." },
        { q: "Where is the bay, where the sea curves into the land?", region: 'bay', hint: "Look for calm water tucked into the mainland." },
        { q: "Find the strait: the narrow strip of sea between the island and the mainland.", region: 'strait', hint: "It's just below the island." },
        { q: "Find the cape: the pointed tip of land at the far east.", region: 'cape', hint: "East is on the right. Look for the lighthouse." }
      ]
    },
    quiz: [
      { q: "Land with water all around it is…", choices: ["A bay", "An island", "A strait"], answer: 1, hint: "Like Lani's home!", explain: "An island has water all around it." },
      { q: "Why do boats like bays?", choices: ["The water is calmer and sheltered", "Bays are deeper than the ocean", "Bays have no fish"], answer: 0, hint: "Mateo paddles in when the wind blows.", explain: "A bay curves into the land, so its water is calmer and sheltered from big waves." },
      { q: "A narrow strip of sea between two pieces of land is…", choices: ["A cape", "A peninsula", "A strait"], answer: 2, hint: "Like the one between Europe and Africa.", explain: "A narrow strip of sea between two lands is a strait." },
      { q: "Which country is on a peninsula?", choices: ["Iceland", "Korea", "Madagascar"], answer: 1, hint: "Iceland and Madagascar are islands.", explain: "Korea is a peninsula, with sea on three sides. Iceland and Madagascar are islands." },
      { q: "What is the biggest island in the world?", choices: ["Greenland", "Australia", "Japan"], answer: 0, hint: "Australia is so big it counts as a continent.", explain: "Greenland is the biggest island. Australia is bigger, but it's counted as a continent." }
    ]
  }),

  // ───────────── Island 3: Turtle Lagoon (about age 8–9) ─────────────
  lesson('geography3-sea-korea', 3, "Korea's Seas, Islands and Tidal Flats", 'korea-coasts', "Korea's coasts and islands", "Explore the Korean Peninsula with Sun-ja, a haenyeo diver from Jeju.", ['chat', 'maphunt'], {
    reading: [
      card("A peninsula", '🗺️', "Korea is a peninsula: the sea surrounds it on the west, the south and the east, and it joins the rest of Asia in the north."),
      card("Thousands of islands", '🏝️', "South Korea has more than 3,000 islands, most of them off its south and west coasts. The biggest is Jeju, a volcanic island with Hallasan, South Korea's highest mountain, in the middle."),
      card("Mud that's full of life", '🦀', "On the west coast the tide goes out a very long way, leaving huge mudflats called getbol. They're full of crabs, worms and shellfish, and feed millions of migrating birds. In 2021 they became a UNESCO World Heritage Site."),
      card("The haenyeo", '🤿', "On Jeju, women divers called haenyeo dive without air tanks, holding their breath, to gather shellfish and seaweed. Many of them are grandmothers! UNESCO honours their way of life.")
    ],
    dialogue: guide("Sun-ja, a haenyeo diver from Jeju", "a woman diver who has dived in Jeju's sea for fifty years", 'diver',
      "Hello, little one! I'm Sun-ja. I've been a haenyeo, a sea woman of Jeju, for more than fifty years. Shall I tell you about our island and our sea?",
      [
        ["How long can you hold your breath?", "Usually a minute or two for each dive. Then I come up and let my breath out with a whistle. We call it sumbisori. Then down I go again, for hours!"],
        ["What do you gather?", "Sea urchins, abalone, conch shells and seaweed. We have rules: we don't take the little ones, and in some seasons we don't dive at all, so the sea can recover."],
        ["What's special about Jeju?", "It was made by a volcano! In the middle is Hallasan, the highest mountain in South Korea, and our stone walls and many of our beaches are black volcanic rock."],
        ["Are there other islands?", "Thousands! South Korea has more than 3,000 islands. And on the west coast, the tide goes out so far that you can walk on the mudflats for kilometres."]
      ],
      { q: "Why are so many of Jeju's rocks black?", choices: ["They were painted", "They are burnt wood", "They are volcanic rock"], answer: 2, explain: "Jeju was made by a volcano, so much of its rock is black volcanic rock." },
      "Take care of the sea, little one, and it will take care of you."),
    maphunt: {
      q: "Explore Korea's coasts with Sun-ja!",
      map: { regions: [
        { id: 'china', label: "China", kind: 'land', points: [[0, 0], [62, 0], [61.7, 1.2], [58, 2.5], [53.3, 4.6], [48, 7], [42, 11], [35.4, 17.5], [28, 17], [20, 24], [14, 19], [0, 20]], at: [22, 8] },
        { id: 'west-sea', label: "The Yellow Sea (West Sea)", kind: 'water', points: [[0, 20], [14, 19], [20, 24], [28, 17], [35.4, 17.5], [38.2, 20.2], [40.6, 24.4], [38.7, 29.2], [43, 30.5], [40, 36], [40, 46], [41, 52], [36, 60], [0, 60]], at: [20, 42], emoji: '🐟' },
        { id: 'south-sea', label: "The South Sea", kind: 'water', points: [[41, 52], [44.8, 51], [51.4, 49], [55.6, 48], [57.7, 46.5], [62, 46], [74, 50], [74, 60], [36, 60]], at: [63, 57], emoji: '⛵' },
        { id: 'peninsula', label: "The Korean Peninsula", kind: 'land', points: [[35.4, 17.5], [42, 11], [48, 7], [53.3, 4.6], [58, 2.5], [61.7, 1.2], [65.5, 2.8], [61.3, 5.8], [58.4, 12.4], [54, 15.5], [50.9, 17.8], [50, 21.7], [52.5, 23.5], [55.2, 26.2], [57, 30.1], [58.5, 35], [59.4, 40.6], [59.4, 43.6], [57.7, 46], [55.6, 47.5], [51.4, 48.4], [45.8, 50.8], [44.8, 49], [45.5, 45], [46.2, 40.9], [43.9, 35.8], [45, 33.5], [46.2, 31.9], [43, 30.5], [38.7, 29.2], [40.6, 24.4], [38.2, 20.2]], at: [52, 39], emoji: '⛰️' },
        { id: 'getbol', label: "The west coast's tidal flats (getbol)", kind: 'land', points: [[45.5, 31.5], [46.3, 33.5], [44.2, 35.8], [46.2, 40.9], [45.4, 45], [44.6, 49.5], [40.5, 49], [40, 42], [40.5, 36], [42.5, 32]], at: [43.2, 46.5], emoji: '🦀' },
        { id: 'seoul', label: "Seoul, the capital", kind: 'land', points: [[46.5, 29], [51, 29], [51, 33.5], [46.5, 33.5]], at: [48.8, 33], emoji: '🏙️' },
        { id: 'busan', label: "Busan, Korea's biggest port", kind: 'land', points: [[56, 43], [60.5, 42.5], [61, 47], [56.5, 47.5]], at: [58.5, 47], emoji: '🚢' },
        { id: 'jeju', label: "Jeju Island", kind: 'land', points: [[42, 54], [49, 53.5], [50.5, 56], [46, 58.5], [41.5, 57]], at: [46, 58], emoji: '🌋' }
      ] },
      clues: [
        { q: "Tap the Korean Peninsula, with the sea on three sides.", region: 'peninsula', hint: "It's the long land in the middle, joined to China and the rest of Asia at the top." },
        { q: "Find Jeju, the volcanic island in the south, where the haenyeo dive.", region: 'jeju', hint: "Look for the volcano 🌋 out in the sea, south of the peninsula." },
        { q: "Where are the huge mudflats, the getbol, full of crabs?", region: 'getbol', hint: "On the west coast, by the crab 🦀." },
        { q: "Find Busan, Korea's biggest port, in the south-east.", region: 'busan', hint: "Look for the ship 🚢 at the bottom right of the peninsula." },
        { q: "Which sea lies west of Korea, between Korea and China?", region: 'west-sea', hint: "West is on the left." },
        { q: "Find Seoul, the capital, near the west coast on the Han River.", region: 'seoul', hint: "Look for the city 🏙️ in the north-west of South Korea." }
      ]
    },
    quiz: [
      { q: "Korea is a peninsula. What does that mean?", choices: ["It has water all around it", "It has sea on three sides and is joined to land on the fourth", "It has no coast at all"], answer: 1, hint: "Like a finger of land.", explain: "A peninsula has sea on three sides and is joined to land on the fourth. Korea is joined to Asia in the north." },
      { q: "What are getbol?", choices: ["High mountains", "Fast rivers", "Huge mudflats on the west coast"], answer: 2, hint: "Crabs and birds love them.", explain: "Getbol are the huge tidal mudflats on Korea's west coast, a UNESCO World Heritage Site since 2021." },
      { q: "Who are the haenyeo?", choices: ["Jeju's women divers", "Fishing boats", "A kind of seaweed"], answer: 0, hint: "Sun-ja is one.", explain: "The haenyeo are Jeju's women divers, who dive holding their breath." },
      { q: "What is Hallasan?", choices: ["A busy port", "The volcano mountain on Jeju, South Korea's highest", "A river in Seoul"], answer: 1, hint: "It's in the middle of Jeju.", explain: "Hallasan is the volcano in the middle of Jeju, the highest mountain in South Korea." },
      { q: "About how many islands does South Korea have?", choices: ["More than 3,000", "About 30", "Only Jeju"], answer: 0, hint: "Sun-ja said thousands!", explain: "South Korea has more than 3,000 islands." }
    ]
  }),
  lesson('geography3-sea-equator', 3, "The Equator, the Poles and the Two Halves of the World", 'equator-hemispheres', 'The equator, poles and hemispheres', "Sail from pole to pole with Ingrid and cross the line around the Earth's middle.", ['chat', 'maphunt', 'sort'], {
    reading: [
      card("The equator", '🌐', "The equator is an imaginary line around the middle of the Earth, exactly halfway between the North Pole and the South Pole."),
      card("Two halves", '🌗', "The equator splits the Earth into two halves, called hemispheres: the Northern Hemisphere above it and the Southern Hemisphere below it."),
      card("Warm middle, cold ends", '🌡️', "Near the equator the midday Sun is high in the sky all year, so it's warm. Near the poles, sunlight arrives low and slanting, so it's cold."),
      card("Opposite seasons", '🔄', "When it's summer in the Northern Hemisphere, it's winter in the Southern Hemisphere. In Australia, Christmas comes in summer!")
    ],
    dialogue: guide("Ingrid, a polar scientist", "a scientist who sails to the Arctic and the Antarctic", 'scientist',
      "Hello! I'm Ingrid. I study ice and the animals that live near it, so my research ship sails from the Arctic all the way to Antarctica. On the way we cross the equator, and the crew has a party on deck!",
      [
        ["Can you see the equator from the ship?", "No! It's an imaginary line, like the lines drawn on maps. Our instruments tell us when we're exactly halfway between the poles."],
        ["Why do sailors party at the equator?", "It's an old sailors' tradition called 'crossing the line'. Anyone crossing for the first time gets a silly ceremony, with costumes and buckets of sea water!"],
        ["Is it hot at the equator?", "Warm all year round! The Sun is nearly overhead at midday. Near the poles, the sunshine comes in low and weak, so the sea there stays icy."],
        ["Who lives near the poles?", "Polar bears live on the sea ice around the North Pole. Penguins live in the far south, around Antarctica. Polar bears and penguins never meet in the wild!"]
      ],
      { q: "What does the equator split the Earth into?", choices: ["Seven continents", "Two hemispheres", "Four oceans"], answer: 1, explain: "The equator splits the Earth into the Northern and Southern Hemispheres." },
      "Next time you see a globe, find the equator and run your finger along it!"),
    maphunt: {
      q: "A pole-to-pole map of the world. Find each place with Ingrid!",
      map: { regions: [
        { id: 'north-pole', label: "The North Pole (sea ice)", kind: 'water', points: [[0, 0], [100, 0], [100, 10], [0, 10]], at: [62, 9.5], emoji: '🐻‍❄️' },
        { id: 'northern', label: "The Northern Hemisphere", kind: 'water', points: [[0, 10], [100, 10], [100, 26.5], [0, 26.5]], at: [18, 23], emoji: '🧭' },
        { id: 'equator', label: "The equator", kind: 'water', points: [[0, 26.5], [100, 26.5], [100, 33.5], [0, 33.5]], at: [62, 30] },
        { id: 'southern', label: "The Southern Hemisphere", kind: 'water', points: [[0, 33.5], [100, 33.5], [100, 50], [0, 50]], at: [18, 47], emoji: '🎄' },
        { id: 'south-pole', label: "The South Pole (Antarctica)", kind: 'land', points: [[0, 50], [100, 50], [100, 60], [0, 60]], at: [62, 59], emoji: '🐧' },
        { id: 'ecuador', label: "Ecuador", kind: 'land', points: [[30, 23], [38, 23], [39, 36], [31, 36]], at: [34.5, 34.5], emoji: '🌋' },
        { id: 'australia', label: "Australia", kind: 'land', points: [[72, 35], [86, 34.5], [88, 43], [80, 48], [72, 44]], at: [80, 45], emoji: '🦘' }
      ] },
      clues: [
        { q: "Polar bears hunt on the sea ice near the North Pole. Tap it!", region: 'north-pole', hint: "North is at the very top." },
        { q: "Penguins live in the far south, around the South Pole. Where?", region: 'south-pole', hint: "Look at the very bottom." },
        { q: "Find the equator, the line around the Earth's middle.", region: 'equator', hint: "It's the thin band across the middle of the map, halfway between the poles." },
        { q: "The country of Ecuador is named after the equator, which runs right through it. Find it!", region: 'ecuador', hint: "Look for land sitting right on the equator." },
        { q: "Tap the half of the world where Christmas comes in summer.", region: 'southern', hint: "Below the equator, by the Christmas tree 🎄." },
        { q: "Kangaroos live in Australia, south of the equator. Find it!", region: 'australia', hint: "Look for the kangaroo 🦘." }
      ]
    },
    sort: {
      q: "Is each place in the Northern Hemisphere or the Southern Hemisphere?",
      groups: [{ id: 'north', label: "Northern Hemisphere", emoji: '⬆️' }, { id: 'south', label: "Southern Hemisphere", emoji: '⬇️' }],
      items: [
        { label: "Korea", emoji: '🏯', group: 'north' },
        { label: "Japan", emoji: '🗻', group: 'north' },
        { label: "Canada", emoji: '🍁', group: 'north' },
        { label: "Egypt", emoji: '🐪', group: 'north' },
        { label: "The United Kingdom", emoji: '💂', group: 'north' },
        { label: "Australia", emoji: '🦘', group: 'south' },
        { label: "New Zealand", emoji: '🥝', group: 'south' },
        { label: "Argentina", emoji: '🐧', group: 'south', hint: "Argentina is in the south of South America, below the equator." },
        { label: "South Africa", emoji: '🦓', group: 'south' }
      ]
    },
    quiz: [
      { q: "Where is the equator?", choices: ["At the North Pole", "Around the middle of the Earth", "Along the bottom of Antarctica"], answer: 1, hint: "Halfway between the poles.", explain: "The equator runs around the middle of the Earth, halfway between the poles." },
      { q: "Why is it warm near the equator all year?", choices: ["The midday Sun is high in the sky", "It's closer to the Moon", "There are no clouds"], answer: 0, hint: "Think about where the Sun is at midday.", explain: "Near the equator the midday Sun is high all year, so the sunshine is strong." },
      { q: "It's summer in Korea. What season is it in Australia?", choices: ["Summer too", "Spring", "Winter"], answer: 2, hint: "The hemispheres have opposite seasons.", explain: "Korea is in the Northern Hemisphere and Australia in the Southern, so their seasons are opposite." },
      { q: "Which country is named after the equator?", choices: ["Ecuador", "Egypt", "Canada"], answer: 0, hint: "Say the two names out loud.", explain: "Ecuador means 'equator' in Spanish. The equator runs right through it." },
      { q: "Where do penguins live in the wild?", choices: ["Near the North Pole", "In the far south, around Antarctica", "In the Sahara"], answer: 1, hint: "Polar bears and penguins never meet.", explain: "Wild penguins live in the Southern Hemisphere, many around Antarctica." }
    ]
  }),

  // ───────────── Island 4: Lighthouse Point (about age 9–10) ─────────────
  lesson('geography4-sea-latitude-longitude', 4, "Latitude and Longitude: An Address at Sea", 'latitude-longitude', 'Latitude and longitude', "Every place on Earth has an address in degrees. Find ships and whales by theirs.", ['chat', 'maphunt'], {
    reading: [
      card("Lines of latitude", '↔️', "Lines of latitude run east–west around the Earth, like the rungs of a ladder. They're measured in degrees north or south of the equator, which is 0°. The poles are at 90°N and 90°S."),
      card("Lines of longitude", '↕️', "Lines of longitude run from pole to pole. They're measured in degrees east or west of the Prime Meridian, 0°, which passes through Greenwich in London. They go up to 180°."),
      card("An address for anywhere", '📍', "Put the two together and you get an exact address. Seoul is at about 37°N, 127°E. A ship's position at sea is given the same way."),
      card("Why it mattered", '⛵', "Sailors could find latitude from the height of the Sun or the North Star. Longitude was much harder, until accurate sea clocks were made in the 1700s.")
    ],
    dialogue: guide("Ines, a navigation teacher", "a teacher at a sailing school who teaches young sailors to navigate", 'guide',
      "Welcome aboard! I'm Ines. I teach young sailors how to find their exact place on the ocean, where there are no signposts at all.",
      [
        ["Why is Greenwich 0°?", "In 1884, people from many countries met in Washington and agreed to start counting longitude from Greenwich, in London, because most sea charts already did."],
        ["How do you find latitude?", "In the Northern Hemisphere, measure how high the North Star is above the horizon. If it's 37° up, you're at about 37°N! At noon, you can use the Sun's height too."],
        ["Why was longitude so hard?", "The Earth turns 15° every hour. To know how far east or west you are, you compare the time where you are with the time at home, and old clocks went wrong on rolling ships. John Harrison's sea clocks fixed that in the 1700s."],
        ["What do sailors use now?", "Satellite navigation tells us our latitude and longitude in a second. But every good navigator still learns the stars, in case the electronics fail."]
      ],
      { q: "What is the latitude of the equator?", choices: ["90°", "180°", "0°"], answer: 2, explain: "Latitude is counted from the equator, so the equator is 0°." },
      "Remember: north or south first, then east or west, and you'll never be lost!"),
    maphunt: {
      q: "Ships, planes and whales have sent their positions. Tap where each one is!",
      map: 'world',
      clues: [
        { q: "A ship reports: 0°, 160°W. Which ocean is it in?", region: 'pacific', hint: "0° is the equator. 160°W is far to the west, past the Americas." },
        { q: "A plane flies over 25°S, 135°E. Which continent is below?", region: 'australia', hint: "South of the equator and far to the east." },
        { q: "A whale is spotted at 20°S, 80°E. Which ocean?", region: 'indian', hint: "South of India, between Africa and Australia." },
        { q: "A lighthouse stands at 48°N, 2°E. Which continent?", region: 'europe', hint: "North of the equator, just east of Greenwich." },
        { q: "A sailing boat is at 30°N, 40°W. Which ocean?", region: 'atlantic', hint: "North of the equator, west of Europe and Africa." },
        { q: "A research station sits at 75°S, 0°. Where is it?", region: 'antarctica', hint: "75° south is very close to the South Pole." }
      ]
    },
    quiz: [
      { q: "Which lines run from the North Pole to the South Pole?", choices: ["Lines of longitude", "Lines of latitude", "The equator"], answer: 0, hint: "Latitude lines are like ladder rungs.", explain: "Lines of longitude run from pole to pole." },
      { q: "Where is 0° longitude, the Prime Meridian?", choices: ["Through Seoul", "Through Greenwich, in London", "Along the equator"], answer: 1, hint: "Countries agreed on it in 1884.", explain: "The Prime Meridian, 0° longitude, passes through Greenwich in London." },
      { q: "What is the latitude of the North Pole?", choices: ["0°", "180°", "90°N"], answer: 2, hint: "It's as far north as you can go.", explain: "The North Pole is at 90°N." },
      { q: "A place is at 37°N, 127°E. Which city is it?", choices: ["Seoul", "Sydney", "New York"], answer: 0, hint: "North of the equator, far east of Greenwich.", explain: "Seoul is at about 37°N, 127°E." },
      { q: "Why was finding longitude at sea so hard long ago?", choices: ["The stars kept moving away", "Clocks went wrong on rolling ships", "Nobody had maps"], answer: 1, hint: "Longitude needs good timekeeping.", explain: "Finding longitude needs an accurate clock. Old clocks went wrong on rolling ships, until sea clocks were made in the 1700s." }
    ]
  }),
  lesson('geography4-sea-ports', 4, "Ports and Ships: How Things Cross the Sea", 'ports-shipping', 'Ports and shipping', "Steer a giant ship into Busan with a harbour pilot, and find out how your things crossed the sea.", ['chat', 'maphunt', 'timeline'], {
    reading: [
      card("Ports", '⚓', "A port is a place where ships load and unload. Big ports have deep water, tall cranes, warehouses, and roads and railways to carry goods inland."),
      card("Shipping containers", '📦', "Most goods travel in big steel boxes called containers. They all come in standard sizes, so cranes, ships, trains and lorries can all carry them. The idea took off after 1956."),
      card("Most trade goes by sea", '🚢', "Ships carry most of the world's trade, about four fifths of it by weight. Many things in your home probably came across the sea."),
      card("Shortcuts", '✂️', "Canals are shortcuts dug for ships. The Suez Canal joins the Mediterranean Sea and the Red Sea; the Panama Canal joins the Atlantic and Pacific Oceans.")
    ],
    dialogue: guide("Captain Park, a harbour pilot", "a harbour pilot who guides giant ships into the port of Busan", 'keeper',
      "Hello! I'm Captain Park, a harbour pilot in Busan. When a giant ship arrives, I climb aboard and steer it safely into port.",
      [
        ["Why does a ship need a pilot?", "Every harbour has its own shallow spots, currents and busy traffic. The ship's captain knows the ocean; I know this harbour like my own home."],
        ["How big are container ships?", "The biggest are about 400 metres long, longer than three football pitches end to end, and carry more than 20,000 containers' worth of goods!"],
        ["What's inside the containers?", "Almost everything! Clothes, toys, phones, car parts, and bananas in cold containers. Many things in your home came by sea."],
        ["Which ports are the busiest?", "Shanghai is the busiest container port in the world. Singapore, Ningbo and Busan are among the busiest too."]
      ],
      { q: "Why are shipping containers all made in standard sizes?", choices: ["So they float better", "So cranes, ships, trains and lorries can all handle them", "So they all look the same"], answer: 1, explain: "Standard sizes mean any crane, ship, train or lorry can carry any container, which makes moving goods quick and cheap." },
      "Next time you open a parcel, think about the ships that carried it!"),
    maphunt: {
      q: "Help Captain Park guide a container ship into the harbour!",
      map: { regions: [
        { id: 'town', label: "The town", kind: 'land', points: [[0, 43], [100, 43], [100, 60], [0, 60]], at: [30, 54], emoji: '🏘️' },
        { id: 'container-terminal', label: "The container terminal", kind: 'land', points: [[55, 31], [92, 31], [92, 43], [55, 43]], at: [74, 38], emoji: '🏗️' },
        { id: 'fishing-harbour', label: "The fishing harbour", kind: 'water', points: [[6, 30], [30, 30], [30, 43], [6, 43]], at: [18, 38], emoji: '🎣' },
        { id: 'ferry-pier', label: "The ferry pier", kind: 'land', points: [[38, 27], [44, 27], [44, 43], [38, 43]], at: [41, 36], emoji: '⛴️' },
        { id: 'breakwater', label: "The breakwater", kind: 'land', points: [[3, 20], [56, 16], [56, 20.5], [3, 24.5]], at: [28, 20.5], emoji: '🪨' },
        { id: 'lighthouse', label: "The lighthouse", kind: 'land', points: [[56, 13], [63, 13], [63, 23], [56, 23]], at: [59.5, 19], emoji: '🗼' },
        { id: 'lane', label: "The shipping lane", kind: 'water', points: [[66, 3], [80, 3], [80, 30], [66, 30]], at: [73, 18], emoji: '🚢' },
        { id: 'anchorage', label: "The anchorage, where ships wait", kind: 'water', points: [[4, 2], [26, 2], [26, 13], [4, 13]], at: [15, 12.5], emoji: '⚓' }
      ] },
      clues: [
        { q: "Ships wait their turn out at sea, at anchor. Where?", region: 'anchorage', hint: "Look for the anchor ⚓ out at sea, in the north-west." },
        { q: "Big ships must follow the deep, marked channel into port. Tap the shipping lane!", region: 'lane', hint: "The ship 🚢 is in it, heading south." },
        { q: "The long stone wall that keeps big waves out of the harbour is the breakwater. Find it!", region: 'breakwater', hint: "A long, thin wall running west from the lighthouse." },
        { q: "Tap the lighthouse that guides ships in at night.", region: 'lighthouse', hint: "It's at the end of the breakwater." },
        { q: "Giant container ships are unloaded by tall cranes. Where?", region: 'container-terminal', hint: "Look for the crane 🏗️." },
        { q: "Where do the little fishing boats tie up?", region: 'fishing-harbour', hint: "In the calm water behind the breakwater, in the west." }
      ]
    },
    timeline: {
      title: "Ships and shortcuts",
      events: [
        { label: "The Suez Canal opens, joining the Mediterranean and the Red Sea", year: 1869, when: "1869" },
        { label: "The Panama Canal opens, joining the Atlantic and the Pacific", year: 1914, when: "1914" },
        { label: "The Ideal X carries the first containers on a long sea voyage, in the USA", year: 1956, when: "1956" },
        { label: "Bigger locks open on the Panama Canal, for bigger ships", year: 2016, when: "2016" }
      ]
    },
    quiz: [
      { q: "What is a port?", choices: ["A place where ships load and unload", "A kind of boat", "An island with no people"], answer: 0, hint: "Captain Park works at one.", explain: "A port is where ships load and unload goods and passengers." },
      { q: "About how much of the world's trade, by weight, travels by ship?", choices: ["About a tenth", "About four fifths", "None of it"], answer: 1, hint: "It's most of it!", explain: "Ships carry about four fifths of the world's trade by weight." },
      { q: "What does the Panama Canal join?", choices: ["The Atlantic and the Pacific", "The Red Sea and the Mediterranean", "Two rivers in Europe"], answer: 0, hint: "Panama is in the Americas.", explain: "The Panama Canal joins the Atlantic and Pacific Oceans, so ships don't have to sail all the way round South America." },
      { q: "What job does a breakwater do?", choices: ["It breaks ships", "It makes waves bigger", "It keeps big waves out of the harbour"], answer: 2, hint: "It's a long stone wall.", explain: "A breakwater shelters the harbour, so ships can load and unload in calm water." },
      { q: "Why does a giant ship take a harbour pilot aboard?", choices: ["The pilot knows the harbour's shallows, currents and traffic", "To cook dinner", "To count the containers"], answer: 0, hint: "Every harbour is different.", explain: "The pilot knows the local waters, so the ship gets into port safely." }
    ]
  }),

  // ───────────── Island 5: Pearl Reef (about age 10–11) ─────────────
  lesson('geography5-sea-wayfinders', 5, "Wayfinders of the Pacific", 'polynesian-wayfinding', 'Polynesian wayfinding', "Read the stars, swells and birds like the Pacific wayfinders, and find the islands of the Polynesian Triangle.", ['chat', 'maphunt', 'timeline'], {
    reading: [
      card("Wayfinding", '🌊', "Long before compasses reached the Pacific, Polynesian navigators sailed thousands of kilometres between islands with no instruments at all, reading the sea and the sky. This is called wayfinding."),
      card("The star compass", '✨', "Wayfinders memorise where many stars rise and set on the horizon. A star rising in a known spot points the way, like a compass made of the night sky."),
      card("Swells, birds and clouds", '🐦', "Ocean swells keep a steady direction, and wayfinders feel them through the canoe. Some seabirds fly out to fish at dawn and home to land at dusk. Clouds often pile up over islands hidden beyond the horizon."),
      card("The Polynesian Triangle", '🔺', "Polynesians settled a huge triangle of ocean, with Hawaiʻi, Aotearoa (New Zealand) and Rapa Nui (Easter Island) at its corners.")
    ],
    dialogue: guide("Kaimana, a Hawaiian wayfinder", "a navigator who sails a voyaging canoe the old way", 'wayfinder',
      "Aloha! I'm Kaimana. I learned to sail a voyaging canoe the old way: no compass, no map and no GPS. Just the stars, the waves and the birds.",
      [
        ["How can you sail without a compass?", "We read everything around us! Stars rise and set in the same places on the horizon every night, so a rising star shows a direction. By day we use the Sun and the long ocean swells."],
        ["What is Hōkūleʻa?", "A voyaging canoe built in Hawaiʻi in the 1970s. In 1976 she sailed all the way to Tahiti, guided by Mau Piailug, a master navigator from Micronesia, using only the old ways. She showed the world that our ancestors' voyages were planned, not lucky accidents."],
        ["How do birds help?", "Some seabirds, like terns and noddies, fly out to sea in the morning to fish and fly home to land in the evening. If you see them flying home at sunset, follow them!"],
        ["How did people remember it all?", "In chants, songs and stories, passed from teacher to student. A navigator has to hold the whole map in their head."]
      ],
      { q: "What does a wayfinder use instead of a compass?", choices: ["A phone", "The stars, the swells and the birds", "A paper map"], answer: 1, explain: "Wayfinders read the stars, the Sun, the ocean swells, the birds and the clouds." },
      "Aloha! Tonight, look for a bright star near the horizon, and see where it rises."),
    maphunt: {
      q: "Sail across the Polynesian Triangle with Kaimana!",
      map: { regions: [
        { id: 'triangle', label: "The Polynesian Triangle", kind: 'water', points: [[40, 9], [9, 53], [90, 43.5]], at: [44, 28], emoji: '🔺' },
        { id: 'hawaii', label: "Hawaiʻi", kind: 'land', points: [[34, 6], [42, 5], [46, 10], [40, 13], [35, 11]], at: [40, 11], emoji: '🌺' },
        { id: 'aotearoa', label: "Aotearoa (New Zealand)", kind: 'land', points: [[8, 47], [14, 46], [13, 53], [9, 59], [4, 59], [6, 53]], at: [9, 54], emoji: '🥝' },
        { id: 'rapa-nui', label: "Rapa Nui (Easter Island)", kind: 'land', points: [[86, 40], [94, 40], [94, 47], [86, 47]], at: [90, 44.5], emoji: '🗿' },
        { id: 'tahiti', label: "Tahiti", kind: 'land', points: [[45, 33], [52, 33], [52, 39], [45, 39]], at: [48.5, 37], emoji: '🌴' },
        { id: 'samoa-tonga', label: "Samoa and Tonga", kind: 'land', points: [[17, 30], [27, 30], [27, 41], [17, 41]], at: [22, 37.5], emoji: '🛶' }
      ] },
      clues: [
        { q: "Find Hawaiʻi, the northern corner of the triangle.", region: 'hawaii', hint: "North is at the top. Look for the flower 🌺." },
        { q: "In 1976, Hōkūleʻa sailed from Hawaiʻi to this island, far to the south. Tap it!", region: 'tahiti', hint: "Look south of Hawaiʻi, in the middle of the triangle, by the palm 🌴." },
        { q: "Find Aotearoa, the big islands at the south-west corner.", region: 'aotearoa', hint: "South-west is bottom left." },
        { q: "Rapa Nui, with its giant stone moai statues, is the lonely eastern corner. Where?", region: 'rapa-nui', hint: "Look far to the east, by the 🗿." },
        { q: "The ancestors of the Polynesians first reached these islands in the west, about 3,000 years ago. Tap them!", region: 'samoa-tonga', hint: "West is on the left, by the canoe 🛶." },
        { q: "Now tap the wide open ocean inside the triangle, where the wayfinders sailed.", region: 'triangle', hint: "The water between the three corners." }
      ]
    },
    timeline: {
      title: "Voyages across the Pacific",
      events: [
        { label: "Seafaring people, the ancestors of the Polynesians, reach Tonga and Samoa", year: -900, when: "about 900 BCE" },
        { label: "Voyagers reach and settle Hawaiʻi", year: 1000, when: "about 1000 CE" },
        { label: "Voyagers reach and settle Rapa Nui", year: 1200, when: "about 1200 CE" },
        { label: "Voyagers reach and settle Aotearoa", year: 1280, when: "about 1280 CE" },
        { label: "Hōkūleʻa sails from Hawaiʻi to Tahiti with no instruments", year: 1976, when: "1976" },
        { label: "Hōkūleʻa finishes a voyage around the whole world", year: 2017, when: "2014–2017" }
      ]
    },
    quiz: [
      { q: "What is wayfinding?", choices: ["Finding the way at sea by reading nature, with no instruments", "Building roads", "Using a satellite phone"], answer: 0, hint: "Stars, swells and birds.", explain: "Wayfinding is navigating by the stars, the Sun, the swells, the birds and the clouds." },
      { q: "Which three islands are the corners of the Polynesian Triangle?", choices: ["Japan, Korea and Taiwan", "Hawaiʻi, Aotearoa and Rapa Nui", "Iceland, Ireland and Greenland"], answer: 1, hint: "North, south-west and east.", explain: "Hawaiʻi, Aotearoa (New Zealand) and Rapa Nui (Easter Island) are the corners." },
      { q: "Seabirds are flying home toward the horizon at sunset. What does a wayfinder think?", choices: ["A storm is coming", "It's time for bed", "Land is probably that way"], answer: 2, hint: "Where do terns sleep?", explain: "Some seabirds return to land each evening, so they point the way to an island." },
      { q: "Who guided Hōkūleʻa to Tahiti in 1976?", choices: ["Mau Piailug, a master navigator from Micronesia", "A ship's computer", "Captain Cook"], answer: 0, hint: "He used only the old ways.", explain: "Mau Piailug, a master navigator from Micronesia, guided Hōkūleʻa without instruments." },
      { q: "How do wayfinders use the stars?", choices: ["They count them", "They remember where stars rise and set on the horizon", "They wait for shooting stars"], answer: 1, hint: "A star compass.", explain: "Each star rises and sets at the same place on the horizon, so a rising star points a direction." }
    ]
  }),
  lesson('geography5-sea-island-nations', 5, "Island Nations: The Maldives, Japan and More", 'island-nations', 'Island countries and their capitals', "Meet countries made only of islands, and find which ocean each one is in.", ['chat', 'sort', 'maphunt'], {
    reading: [
      card("Island countries", '🏝️', "Some countries are made only of islands: Japan, the Philippines, Indonesia, Iceland, Madagascar, New Zealand and the Maldives are all island nations."),
      card("Japan", '🗾', "Japan has four main islands, Honshu, Hokkaido, Kyushu and Shikoku, and thousands of smaller ones. Its capital, Tokyo, is on Honshu, the biggest."),
      card("The Maldives", '🐠', "The Maldives, in the Indian Ocean, is made of about 1,200 small coral islands grouped in rings called atolls. Its capital is Malé. It's the lowest country in the world: most of its land is only a metre or two above the sea."),
      card("Many islands, one country", '⛴️', "Indonesia has more than 17,000 islands, and the Philippines more than 7,000. In island nations, ferries and boats are like buses.")
    ],
    dialogue: guide("Aminath, a teacher from the Maldives", "a teacher from Malé, the capital of the Maldives", 'guide',
      "Hello! I'm Aminath, a teacher from Malé, the capital of the Maldives. My country is made of about 1,200 little coral islands!",
      [
        ["How do children get to school?", "On my island, we walk! But many children ride a boat to school, or to the hospital, or to visit their grandparents. Boats are our buses."],
        ["What is an atoll?", "A ring of coral reef with little islands on it, around a calm lagoon in the middle. The Maldives has 26 atolls."],
        ["Why does sea level matter so much to you?", "Most of our land is only a metre or two above the sea. If the sea keeps rising, some islands could flood, so we work hard to protect our reefs and coasts."],
        ["What other island countries do you like?", "Japan, with its four big islands and its volcanoes; Iceland, with its geysers; and the Philippines, with more than 7,000 islands. We islanders understand each other!"]
      ],
      { q: "What is an atoll?", choices: ["A volcano", "A ring of coral reef around a lagoon", "A big river"], answer: 1, explain: "An atoll is a ring of coral reef, often with little islands on it, around a calm lagoon." },
      "Come and visit one day! Bring your snorkel."),
    sort: {
      q: "Which ocean is each island nation in? Sort them!",
      groups: [{ id: 'pacific', label: "Pacific Ocean", emoji: '🐋' }, { id: 'atlantic', label: "Atlantic Ocean", emoji: '🐬' }, { id: 'indian', label: "Indian Ocean", emoji: '🐢' }],
      items: [
        { label: "Japan", emoji: '🗾', group: 'pacific' },
        { label: "The Philippines", emoji: '🥭', group: 'pacific' },
        { label: "New Zealand", emoji: '🥝', group: 'pacific' },
        { label: "Fiji", emoji: '🌺', group: 'pacific' },
        { label: "Iceland", emoji: '🌋', group: 'atlantic', hint: "Iceland is in the North Atlantic, near the Arctic." },
        { label: "Cape Verde", emoji: '🏜️', group: 'atlantic', hint: "Cape Verde lies off the west coast of Africa." },
        { label: "The Bahamas", emoji: '🦩', group: 'atlantic' },
        { label: "The Maldives", emoji: '🐠', group: 'indian' },
        { label: "Madagascar", emoji: '🦎', group: 'indian', hint: "Madagascar lies off the east coast of Africa." },
        { label: "Sri Lanka", emoji: '🐘', group: 'indian' },
        { label: "Mauritius", emoji: '🏖️', group: 'indian' }
      ]
    },
    maphunt: {
      q: "Find where these island nations are on the world map!",
      map: 'world',
      clues: [
        { q: "The Maldives lie south-west of India. Which ocean are they in?", region: 'indian', hint: "Between Africa and Australia." },
        { q: "Iceland sits in the cold north, between North America and Europe. Which ocean?", region: 'atlantic', hint: "The ocean between the Americas and Europe." },
        { q: "Japan lies off the east coast of which continent?", region: 'asia', hint: "The biggest continent." },
        { q: "Fiji's more than 300 islands lie in the biggest ocean of all. Tap it!", region: 'pacific', hint: "It's on both sides of the map." },
        { q: "Madagascar lies off the east coast of which continent?", region: 'africa', hint: "Lemurs live only on Madagascar, next to this big continent." }
      ]
    },
    quiz: [
      { q: "What is the capital of Japan?", choices: ["Tokyo", "Malé", "Manila"], answer: 0, hint: "It's on Honshu.", explain: "Tokyo, on the island of Honshu, is Japan's capital." },
      { q: "What is the capital of the Maldives?", choices: ["Jakarta", "Malé", "Reykjavík"], answer: 1, hint: "Aminath lives there.", explain: "Malé is the capital of the Maldives." },
      { q: "Which country has more than 17,000 islands?", choices: ["Iceland", "Japan", "Indonesia"], answer: 2, hint: "It's in South-East Asia.", explain: "Indonesia has more than 17,000 islands, the most of any country." },
      { q: "Why does rising sea level worry the Maldives so much?", choices: ["Most of its land is only a metre or two above the sea", "It has no beaches", "It is very cold"], answer: 0, hint: "It's the lowest country in the world.", explain: "The Maldives is very low, so even a small rise in sea level could flood islands." },
      { q: "How many main islands does Japan have?", choices: ["Two", "Four", "Forty"], answer: 1, hint: "Honshu, Hokkaido, Kyushu and…", explain: "Japan has four main islands: Honshu, Hokkaido, Kyushu and Shikoku." }
    ]
  }),

  // ───────────── Island 6: Whale Bay (about age 11–12) ─────────────
  lesson('geography6-sea-time-zones', 6, "Time Zones and the Date Line", 'time-zones', 'Time zones and the International Date Line', "Why it's night in Seoul when it's morning in London, and where tomorrow begins.", ['chat', 'sort', 'timeline'], {
    reading: [
      card("Day and night", '🌍', "The Earth spins once every 24 hours. As it turns, half the world faces the Sun and has day, and half faces away and has night. So it can't be noon everywhere at once."),
      card("Time zones", '🕐', "The world is split into time zones. The Earth turns 360° in 24 hours, so every 15° of longitude is one hour of time. Travel east, and the clocks go forward."),
      card("UTC", '⏰', "Times are often given in UTC, the world's reference time, which matches the time at Greenwich. Seoul and Tokyo are 9 hours ahead of UTC. New York is 5 hours behind it in winter."),
      card("The Date Line", '📅', "In the middle of the Pacific runs the International Date Line. Cross it going west, and you skip forward a day; going east, you live the same date twice. Kiribati, near the line, is one of the first places to welcome each new year.")
    ],
    dialogue: guide("Tomás, a ship's officer", "an officer on a cargo ship that sails around the world", 'sailor',
      "Hello! I'm Tomás, an officer on a cargo ship. We cross so many time zones that I change the ship's clocks every day or two!",
      [
        ["Why do you change the clocks?", "Every 15° of longitude is one hour. As we sail east or west we move the clocks an hour, usually at night, so noon on board stays near the middle of the day."],
        ["What happens at the Date Line?", "Sailing west, from America toward Asia, we jump forward a whole day. I once had a week with no Tuesday!"],
        ["How do you call home?", "I check the time zones first! When it's 8 in the morning on my ship near Hawaiʻi, it's 3 in the morning the next day at home in Seoul. Nobody wants a call then!"],
        ["What is UTC?", "Coordinated Universal Time, the world's reference clock. Ships, planes and weather reports all use it, so nobody mixes up the time zones."]
      ],
      { q: "How many degrees of longitude make one hour of time?", choices: ["24°", "15°", "60°"], answer: 1, explain: "360° ÷ 24 hours = 15° for each hour." },
      "Before you call a friend far away, check what time it is there!"),
    sort: {
      q: "It's noon in London (UTC, in winter). Are these places' clocks ahead of London or behind it?",
      groups: [{ id: 'ahead', label: "Ahead of London (later)", emoji: '⏩' }, { id: 'behind', label: "Behind London (earlier)", emoji: '⏪' }],
      items: [
        { label: "Seoul", emoji: '🇰🇷', group: 'ahead' },
        { label: "Tokyo", emoji: '🗼', group: 'ahead' },
        { label: "Sydney", emoji: '🦘', group: 'ahead' },
        { label: "Dubai", emoji: '🏙️', group: 'ahead' },
        { label: "Beijing", emoji: '🐼', group: 'ahead' },
        { label: "Delhi", emoji: '🐘', group: 'ahead', hint: "India is east of London, so its clocks are ahead." },
        { label: "New York", emoji: '🗽', group: 'behind' },
        { label: "Los Angeles", emoji: '🎬', group: 'behind' },
        { label: "Rio de Janeiro", emoji: '⚽', group: 'behind', hint: "Brazil is west of London, so its clocks are behind." },
        { label: "Honolulu", emoji: '🌺', group: 'behind', hint: "Hawaiʻi is far to the west: its clocks are 10 hours behind London." },
        { label: "Mexico City", emoji: '🌮', group: 'behind' }
      ]
    },
    timeline: {
      title: "How the world agreed on the time",
      events: [
        { label: "Britain's railways start using Greenwich time everywhere", year: 1847, when: "1847" },
        { label: "Railways in the USA and Canada start using time zones", year: 1883, when: "1883" },
        { label: "Countries agree that longitude starts at Greenwich", year: 1884, when: "1884" },
        { label: "UTC becomes the world's reference time in its modern form", year: 1972, when: "1972" },
        { label: "Kiribati moves the Date Line so all its islands share the same date", year: 1995, when: "1995" }
      ]
    },
    quiz: [
      { q: "Why can't it be noon everywhere at the same time?", choices: ["Clocks are different colours", "The Earth spins, so only part of it faces the Sun", "The Sun moves around the Moon"], answer: 1, hint: "Half the world has night.", explain: "The Earth spins, so the Sun is highest over different places at different times." },
      { q: "Seoul is 9 hours ahead of UTC. When it's 12:00 UTC, what time is it in Seoul?", choices: ["21:00", "03:00", "09:00"], answer: 0, hint: "Add 9 hours.", explain: "12:00 + 9 hours = 21:00, nine o'clock in the evening." },
      { q: "You fly west across the International Date Line. What happens to the date?", choices: ["It stays the same", "It goes back a day", "It jumps forward a day"], answer: 2, hint: "Tomás lost a Tuesday.", explain: "Going west across the Date Line, the date jumps forward one day." },
      { q: "In which ocean is most of the International Date Line?", choices: ["The Atlantic", "The Pacific", "The Indian"], answer: 1, hint: "Kiribati is near it.", explain: "The Date Line runs mostly through the middle of the Pacific Ocean." },
      { q: "Why did railways need standard time zones?", choices: ["So timetables worked when every town had its own clock time", "To make trains faster", "To save coal"], answer: 0, hint: "Before, each town set its clocks by its own Sun.", explain: "Each town used to keep its own local time, which made train timetables very confusing." }
    ]
  }),
  lesson('geography6-sea-monsoon-roads', 6, "The Monsoon Sea Roads of the Indian Ocean", 'monsoon-trade', 'Monsoon winds and Indian Ocean trade', "Sail a dhow with the seasonal winds between Africa, Arabia, India and beyond.", ['chat', 'maphunt', 'timeline'], {
    reading: [
      card("Winds that turn around", '🌬️', "Over the Indian Ocean, the monsoon winds change direction with the seasons. In winter they blow mostly from the north-east; in summer, from the south-west."),
      card("Sailing with the seasons", '⛵', "For thousands of years, sailors timed their trips to the winds: to India with the summer wind, back to Arabia and Africa with the winter wind. Ships called dhows, with big triangular sails, carried the goods."),
      card("A sea of trade", '🧭', "Cotton cloth and pepper from India, cinnamon from Sri Lanka, porcelain from China, and gold and mangrove wood from East Africa all crossed this ocean. Busy Swahili trading towns grew along the coast: Kilwa, Mombasa, Zanzibar."),
      card("Ideas travel too", '🗣️', "Sailors carried languages, foods, music and religions. Swahili, spoken by many millions today, grew in these towns and borrowed many words from Arabic.")
    ],
    dialogue: guide("Bakari, a dhow builder from Lamu", "a builder of wooden dhows on the Swahili coast of Kenya", 'silk-road',
      "Jambo! I'm Bakari, a dhow builder from Lamu, on the Swahili coast of Kenya. My family has built these wooden ships for generations.",
      [
        ["How does a dhow sail?", "With a big triangular sail called a lateen sail. It lets the dhow sail across the wind, not just straight ahead of it."],
        ["Why wait for the monsoon?", "In the old days a dhow couldn't sail against the monsoon. So traders sailed to Arabia and India with one season's wind, traded, and waited months for the wind to turn and blow them home."],
        ["What did traders carry?", "From here: mangrove poles for building, and gold from far inland. From India: cotton cloth and spices. From China: porcelain. Pieces of Chinese porcelain are still found in the ruins of Kilwa!"],
        ["Is Swahili a language of the sea?", "In a way! Swahili grew in the trading towns. It's an African language with many words from Arabic, and later from Persian, Portuguese and English too. Even 'safari' comes from an Arabic word for a journey."]
      ],
      { q: "In summer, which direction do the Indian Ocean monsoon winds mostly blow from?", choices: ["The north-east", "The south-west", "Straight down from the sky"], answer: 1, explain: "In summer the monsoon blows from the south-west; in winter it turns and blows from the north-east." },
      "Kwaheri! May the wind always be behind you."),
    maphunt: {
      q: "Sail the monsoon sea roads with Bakari!",
      map: { regions: [
        { id: 'arabian-sea', label: "The Arabian Sea", kind: 'water', points: [[18, 30], [22, 25], [30, 14], [36, 8], [42, 0], [44, 8], [48, 12], [54, 16], [58, 25], [60, 32], [48, 42], [24, 42]], at: [38, 30], emoji: '⛵' },
        { id: 'bay-of-bengal', label: "The Bay of Bengal", kind: 'water', points: [[64, 22], [70, 16], [78, 10], [80, 0], [84, 0], [87, 14], [91, 24], [88, 30], [72, 34], [66, 30]], at: [77, 24], emoji: '🐟' },
        { id: 'swahili-coast', label: "The Swahili coast of East Africa", kind: 'land', points: [[0, 26], [8, 24], [22, 25], [18, 32], [10, 40], [8, 48], [7, 60], [0, 60]], at: [5, 36], emoji: '🐚' },
        { id: 'zanzibar', label: "Zanzibar", kind: 'land', points: [[10, 45], [14, 45], [14, 50], [10, 50]], at: [12, 49], emoji: '🌿' },
        { id: 'arabia', label: "Arabia", kind: 'land', points: [[0, 0], [36, 0], [36, 8], [30, 14], [22, 20], [14, 23], [4, 22], [0, 18]], at: [16, 11], emoji: '🐪' },
        { id: 'india', label: "India", kind: 'land', points: [[42, 0], [80, 0], [78, 10], [70, 16], [64, 22], [61, 29], [58, 25], [54, 16], [48, 12], [44, 8]], at: [62, 10], emoji: '🌶️' },
        { id: 'sri-lanka', label: "Sri Lanka", kind: 'land', points: [[62, 28], [67, 28], [68, 34], [63, 34]], at: [65, 32], emoji: '🐘' },
        { id: 'south-east-asia', label: "South-East Asia", kind: 'land', points: [[[84, 0], [100, 0], [100, 22], [95, 28], [91, 24], [87, 14]], [[93, 38], [100, 33], [100, 50], [97, 47]]], at: [95, 25.5] },
        { id: 'malacca', label: "The Strait of Malacca", kind: 'water', points: [[90, 28], [95, 29], [99, 32], [92, 37], [88, 33]], at: [93, 33], emoji: '🚢' }
      ] },
      clues: [
        { q: "Dhows crossed this sea between Arabia and India. Tap it!", region: 'arabian-sea', hint: "The sea between the camel 🐪 and the pepper 🌶️." },
        { q: "Pepper, the 'black gold', grew on the south-west coast of this land. Find it!", region: 'india', hint: "Look for the chilli pepper 🌶️." },
        { q: "Find the Swahili coast, where Kilwa and Mombasa grew rich on trade.", region: 'swahili-coast', hint: "The coast of East Africa, on the far left." },
        { q: "Find Zanzibar, a trading island just off the Swahili coast.", region: 'zanzibar', hint: "A small island near the African coast, by the leaf 🌿." },
        { q: "Cinnamon came from this island, just south of India. Tap it!", region: 'sri-lanka', hint: "Look for the elephant 🐘." },
        { q: "Ships heading on to China passed through this narrow sea gateway. Where?", region: 'malacca', hint: "Far to the east, between two pieces of South-East Asia." }
      ]
    },
    timeline: {
      title: "The monsoon sea roads",
      events: [
        { label: "A Greek sailors' guide describes the ports and winds of the Indian Ocean", year: 50, when: "about 50 CE" },
        { label: "The traveller Ibn Battuta visits Kilwa and calls it one of the most beautiful towns", year: 1331, when: "1331" },
        { label: "Zheng He's Chinese treasure fleet reaches the coast of East Africa", year: 1418, when: "about 1418" },
        { label: "Vasco da Gama reaches India, guided across the ocean by a pilot from Malindi", year: 1498, when: "1498" }
      ]
    },
    quiz: [
      { q: "What is special about the monsoon winds?", choices: ["They change direction with the seasons", "They only blow at night", "They never stop"], answer: 0, hint: "North-east in winter, south-west in summer.", explain: "The monsoon winds blow from opposite directions in winter and in summer." },
      { q: "Why did traders often stay months in a foreign port?", choices: ["They got lost", "They waited for the wind to turn and carry them home", "Their ships were too slow"], answer: 1, hint: "A dhow couldn't sail against the monsoon.", explain: "They sailed with one season's wind, then waited for the wind to change direction to sail home." },
      { q: "What kind of sail does a dhow have?", choices: ["A square sail", "No sail, only oars", "A big triangular lateen sail"], answer: 2, hint: "It lets the dhow sail across the wind.", explain: "Dhows have triangular lateen sails." },
      { q: "Which language grew in the trading towns of the East African coast?", choices: ["Swahili", "Latin", "Japanese"], answer: 0, hint: "'Safari' is one of its words.", explain: "Swahili grew in the coastal trading towns, borrowing many words from Arabic." },
      { q: "What did East Africa send across the ocean?", choices: ["Porcelain", "Gold and mangrove wood", "Pepper"], answer: 1, hint: "Porcelain came from China and pepper from India.", explain: "East Africa traded gold from inland and mangrove poles for building." }
    ]
  }),

  // ───────────── Island 7: Deep Blue Station (about age 12–13) ─────────────
  lesson('geography7-sea-projections', 7, "Map Projections: Why Greenland Looks Huge", 'map-projections', 'Map projections', "You can't flatten a globe without stretching it. Which map should you trust, and for what?", ['chat', 'sort', 'timeline'], {
    reading: [
      card("The orange-peel problem", '🍊', "Try to flatten an orange peel: it tears or stretches. The Earth is round, so every flat world map must stretch or squash something: sizes, shapes, distances or directions."),
      card("Mercator's map", '🧭', "In 1569, Gerardus Mercator drew a world map on which a straight line keeps one compass direction, perfect for sailors. But it stretches places near the poles enormously."),
      card("Greenland vs Africa", '🧊', "On a Mercator map, Greenland looks about as big as Africa. In fact, Africa is about 14 times bigger!"),
      card("Other choices", '🗺️', "Equal-area maps keep sizes true but squash shapes. Compromise maps, like the Robinson projection, bend everything a little. Each map is a choice, made for a job.")
    ],
    dialogue: guide("Hana, a cartographer", "a mapmaker who designs world maps", 'scientist',
      "Hello! I'm Hana, a cartographer. That's a mapmaker. My favourite puzzle: how do you draw a round world on flat paper?",
      [
        ["Why not just use a globe?", "Globes are the most truthful, but you can't fold one into your pocket, and you can only see half of the world at once! Flat maps are handy, so we choose what to stretch."],
        ["Was Mercator wrong?", "Not at all! His map was made for sailors: a straight line on it is a route with one steady compass bearing. The trouble comes when people use it to compare the sizes of countries."],
        ["Which map is best?", "It depends on the job! Sailors like Mercator, people comparing sizes like equal-area maps, and atlases often use compromise maps, which bend everything just a little."],
        ["Are there new kinds of maps?", "Lots! In Japan, Hajime Narukawa designed the AuthaGraph map, which cuts the globe into triangles and unfolds it with very little stretching. It won Japan's top design award in 2016."]
      ],
      { q: "Why must every flat world map stretch something?", choices: ["Because mapmakers are careless", "Because a curved surface can't be flattened without stretching", "Because the Earth is flat"], answer: 1, explain: "The Earth is round, and a curved surface can't be laid flat without stretching or tearing, just like orange peel." },
      "Next time you see a world map, ask: what has this map stretched?"),
    sort: {
      q: "On a Mercator map, which places look much bigger than they really are? Hana has sorted two. Can you guess her rule?",
      groups: [{ id: 'stretched', label: "Looks much too big", emoji: '🎈' }, { id: 'true', label: "Close to its true size", emoji: '✅' }],
      items: [
        { label: "Greenland", emoji: '🧊', group: 'stretched', given: true },
        { label: "Kenya", emoji: '🦒', group: 'true', given: true },
        { label: "Antarctica", emoji: '🐧', group: 'stretched' },
        { label: "Canada", emoji: '🍁', group: 'stretched' },
        { label: "Russia", emoji: '🐻', group: 'stretched', hint: "Most of Russia is far to the north." },
        { label: "Norway", emoji: '🛷', group: 'stretched' },
        { label: "Ecuador", emoji: '🌋', group: 'true' },
        { label: "Indonesia", emoji: '🏝️', group: 'true' },
        { label: "Brazil", emoji: '🦜', group: 'true', hint: "Brazil is big, but it's near the equator, so it isn't stretched much." },
        { label: "Singapore", emoji: '🦁', group: 'true' }
      ],
      rule: { q: "How did Hana sort them?", choices: ["Big countries are stretched", "Places far from the equator are stretched most", "Islands are stretched"], answer: 1, hint: "Where are Greenland and Kenya?", explain: "Mercator's map stretches places more and more the farther they are from the equator. Greenland is near the North Pole; Kenya is on the equator." }
    },
    timeline: {
      title: "Drawing the round world flat",
      events: [
        { label: "Ptolemy, in Alexandria, writes how to draw the world on a grid", year: 150, when: "about 150 CE" },
        { label: "Mercator publishes his sailors' world map", year: 1569, when: "1569" },
        { label: "Arthur Robinson designs his compromise world map", year: 1963, when: "1963" },
        { label: "Arno Peters promotes an equal-area world map", year: 1973, when: "1973" },
        { label: "The AuthaGraph map wins Japan's top design award", year: 2016, when: "2016" }
      ]
    },
    quiz: [
      { q: "What did Mercator design his map for?", choices: ["Comparing country sizes", "Sailing: straight lines keep one compass direction", "Mapping the Moon"], answer: 1, hint: "It was 1569, the age of sail.", explain: "On Mercator's map a straight line is a route with one steady compass bearing, which helped sailors." },
      { q: "Africa is about how many times bigger than Greenland?", choices: ["About the same", "About 2 times", "About 14 times"], answer: 2, hint: "Much bigger than the Mercator map suggests!", explain: "Africa is about 14 times bigger than Greenland, even though they look similar on a Mercator map." },
      { q: "What does an equal-area map keep true?", choices: ["The sizes of places", "The compass directions", "Every shape"], answer: 0, hint: "Equal area…", explain: "An equal-area map shows every place at its true size compared with others, though shapes get squashed." },
      { q: "On a Mercator map, which places are stretched the most?", choices: ["Places near the equator", "Places near the poles", "Places in the middle of oceans"], answer: 1, hint: "Think of Greenland and Antarctica.", explain: "The stretch grows toward the poles." },
      { q: "Which kind of map has the least stretching of all?", choices: ["A globe", "A Mercator map", "A road map"], answer: 0, hint: "It's round, like the Earth.", explain: "A globe is round like the Earth, so it doesn't need to stretch anything." }
    ]
  }),
  lesson('geography7-sea-borders', 7, "Who Owns the Sea? Borders on the Ocean", 'law-of-the-sea', 'Sea borders: territorial waters, EEZs and the high seas', "Territorial seas, economic zones and the high seas that belong to no one.", ['chat', 'maphunt'], {
    reading: [
      card("The territorial sea", '🛟', "A coastal country's own sea reaches 12 nautical miles (about 22 km) from its coast. There it makes the rules, much as on land, though foreign ships may pass through peacefully."),
      card("The Exclusive Economic Zone", '🐟', "Out to 200 nautical miles (about 370 km), a country has the right to the fish, the oil and gas, and the wind energy in its Exclusive Economic Zone, or EEZ. Ships from anywhere may still sail through."),
      card("The high seas", '🌊', "Beyond every EEZ lie the high seas, which belong to no country. They cover nearly half of the Earth's surface."),
      card("The rules", '📜', "These rules come from the UN Convention on the Law of the Sea, agreed in 1982. In 2023, countries agreed a new treaty to protect life on the high seas.")
    ],
    dialogue: guide("Ama, an ocean lawyer", "a lawyer who works on the law of the sea", 'guide',
      "Hello! I'm Ama. I'm a lawyer who works on the law of the sea: the rules that help countries share the ocean fairly and peacefully.",
      [
        ["Who owns the ocean?", "Near the coast, the country next to it has special rights. But far out, on the high seas, the ocean belongs to no country. It's shared by everyone."],
        ["Why 200 nautical miles?", "Countries agreed on it in the 1970s, and it was written into the Law of the Sea in 1982. It gave coastal countries a fair share of the fish and minerals near them."],
        ["What if two countries are close together?", "If they're less than 400 nautical miles apart, their zones overlap, and they must agree on a line, often about halfway. Sometimes it takes years of talks, or a decision by an international court."],
        ["What does the new high seas treaty do?", "It lets countries create protected areas on the high seas, and makes them check how big projects might harm ocean life. Most of the ocean is high seas, so it matters a lot."]
      ],
      { q: "How far out does a country's Exclusive Economic Zone reach?", choices: ["12 nautical miles", "Across the whole ocean", "200 nautical miles"], answer: 2, explain: "An EEZ reaches 200 nautical miles from the coast. The territorial sea is the first 12." },
      "The ocean connects us all. Sharing it fairly is everyone's job."),
    maphunt: {
      q: "Ama's map shows a country's coast and the sea beyond it. Find each zone!",
      map: { regions: [
        { id: 'coast', label: "The country's coast", kind: 'land', points: [[0, 0], [14, 0], [16, 20], [12, 40], [15, 60], [0, 60]], at: [7, 46], emoji: '🏘️' },
        { id: 'territorial', label: "The territorial sea (12 nautical miles)", kind: 'water', points: [[14, 0], [24, 0], [26, 20], [22, 40], [25, 60], [15, 60], [12, 40], [16, 20]], at: [19.5, 46], emoji: '🛟' },
        { id: 'eez', label: "The Exclusive Economic Zone (200 nautical miles)", kind: 'water', points: [[24, 0], [68, 0], [70, 30], [68, 60], [25, 60], [22, 40], [26, 20]], at: [46, 10], emoji: '🐟' },
        { id: 'high-seas', label: "The high seas", kind: 'water', points: [[68, 0], [100, 0], [100, 60], [68, 60], [70, 30]], at: [85, 26], emoji: '🌊' },
        { id: 'port', label: "The port", kind: 'land', points: [[8, 22], [16, 22], [16, 29], [8, 29]], at: [12, 26], emoji: '⚓' },
        { id: 'wind-farm', label: "An offshore wind farm", kind: 'water', points: [[38, 36], [52, 36], [52, 48], [38, 48]], at: [45, 46], emoji: '⚡' },
        { id: 'research', label: "A research ship's survey area", kind: 'water', points: [[77, 36], [92, 36], [92, 48], [77, 48]], at: [84.5, 44], emoji: '🔬' }
      ] },
      clues: [
        { q: "Where does the country make all the rules, out to 12 nautical miles?", region: 'territorial', hint: "The narrow band of sea right next to the coast." },
        { q: "Where may only this country fish and drill, though every ship can sail through?", region: 'eez', hint: "The wide zone out to 200 nautical miles." },
        { q: "Which waters belong to no country at all?", region: 'high-seas', hint: "Beyond the 200-nautical-mile line." },
        { q: "The country built wind turbines in its own zone. Find the wind farm!", region: 'wind-farm', hint: "Inside the EEZ, by the lightning bolt ⚡: the turbines make electricity." },
        { q: "A research ship studies deep-sea life far beyond any country's zone. Tap its survey area!", region: 'research', hint: "Out on the high seas, by the 🔬." },
        { q: "Ships from everywhere unload here, on the country's own coast. Find the port!", region: 'port', hint: "On the coast, by the anchor ⚓." }
      ]
    },
    quiz: [
      { q: "How far does a country's territorial sea reach?", choices: ["12 nautical miles", "200 nautical miles", "1 nautical mile"], answer: 0, hint: "It's the narrow band next to the coast.", explain: "The territorial sea reaches 12 nautical miles, about 22 km, from the coast." },
      { q: "In its EEZ, what special right does a country have?", choices: ["To stop all foreign ships", "To use the fish, oil, gas and wind energy there", "To change the weather"], answer: 1, hint: "Economic means money and resources.", explain: "In its EEZ a country has the right to the sea's resources, but other ships may still pass." },
      { q: "Who owns the high seas?", choices: ["The biggest country", "Whoever gets there first", "No country: they're shared"], answer: 2, hint: "Ama said they belong to no one.", explain: "The high seas belong to no country; they're shared by everyone." },
      { q: "When was the UN Convention on the Law of the Sea agreed?", choices: ["1982", "1492", "2023"], answer: 0, hint: "2023 was the new high seas treaty.", explain: "The Law of the Sea was agreed in 1982." },
      { q: "Two countries are 300 nautical miles apart across the sea. What happens to their EEZs?", choices: ["Nothing: they never touch", "They overlap, so the countries must agree a line between them", "The bigger country gets all of it"], answer: 1, hint: "200 + 200 is more than 300.", explain: "Each zone reaches 200 nautical miles, so they overlap. The countries agree a boundary, often about halfway." }
    ]
  })
];

/* ------------------------------------------------------------ Ocean Science, the Ocean Lab (Dr. Splash) */

const SEA_OCEAN = [
  // ───────────── Island 1: Shell Beach (about age 6–7) ─────────────
  lesson('ocean1-sea-fish-or-not', 1, "Fish or Not a Fish?", 'what-is-a-fish', 'What makes a fish', "Gills, fins and backbones: which sea animals are really fish?", ['sort'], {
    reading: [
      card("What makes a fish?", '🐟', "Fish live in water all their lives, breathe through gills, have a backbone and swim with fins. Most are covered in scales."),
      card("Not every sea animal is a fish", '🐋', "Whales and dolphins breathe air through a blowhole, so they must swim up to the surface to breathe. They are mammals, like us!"),
      card("Tricky names", '⭐', "A starfish isn't a fish, and neither is a jellyfish: neither has a backbone or gills. That's why scientists call starfish 'sea stars'."),
      card("Surprise fish", '🦈', "Sharks are fish! So are seahorses: they have gills and fins too, even though they look like little horses.")
    ],
    sort: {
      q: "Help Dr. Splash sort the sea animals: fish, or not a fish?",
      groups: [{ id: 'fish', label: "A fish", emoji: '🐟' }, { id: 'not', label: "Not a fish", emoji: '🚫' }],
      items: [
        { label: "Clownfish", emoji: '🐠', group: 'fish' },
        { label: "Shark", emoji: '🦈', group: 'fish', hint: "Sharks breathe with gills and swim with fins: they're fish!" },
        { label: "Seahorse", emoji: '🐴', group: 'fish', hint: "Surprise! A seahorse has gills and fins: it's a fish." },
        { label: "Tuna", emoji: '🐟', group: 'fish' },
        { label: "Pufferfish", emoji: '🐡', group: 'fish' },
        { label: "Whale", emoji: '🐋', group: 'not', hint: "Whales breathe air: they're mammals." },
        { label: "Dolphin", emoji: '🐬', group: 'not', hint: "Dolphins breathe air through a blowhole." },
        { label: "Starfish", emoji: '⭐', group: 'not', hint: "No backbone, no gills: a sea star isn't a fish." },
        { label: "Jellyfish", emoji: '🪼', group: 'not', hint: "No backbone, no gills, no fins." },
        { label: "Octopus", emoji: '🐙', group: 'not' },
        { label: "Crab", emoji: '🦀', group: 'not' },
        { label: "Sea turtle", emoji: '🐢', group: 'not' }
      ]
    },
    quiz: [
      { q: "How does a fish breathe?", choices: ["With a blowhole", "With gills", "It doesn't breathe"], answer: 1, hint: "They take oxygen from the water.", explain: "Fish breathe with gills, which take oxygen out of the water." },
      { q: "Why must a dolphin swim up to the surface?", choices: ["To breathe air", "To eat sand", "To dry off"], answer: 0, hint: "It has a blowhole.", explain: "Dolphins are mammals: they breathe air through a blowhole." },
      { q: "Is a starfish a fish?", choices: ["Yes", "No"], answer: 1, hint: "Does it have gills, fins or a backbone?", explain: "No! A starfish has no backbone, gills or fins. That's why it's also called a sea star." },
      { q: "Which of these is a fish?", choices: ["A whale", "A crab", "A shark"], answer: 2, hint: "Which one has gills?", explain: "A shark is a fish. A whale is a mammal, and a crab has a shell and legs." },
      { q: "What do fish use to swim?", choices: ["Wings", "Fins", "Legs"], answer: 1, hint: "Look at a goldfish.", explain: "Fish swim by moving their fins and tails." }
    ]
  }),
  lesson('ocean1-sea-tide-line', 1, "Treasures of the Tide Line", 'beachcombing', 'Beachcombing: sand, shells and litter', "What is sand? Who lived in a shell? Dig along the tide line with Dr. Splash.", ['dig', 'sort'], {
    reading: [
      card("What is sand?", '🏖️', "Sand is made of tiny bits of rock and shell, broken and smoothed by the waves over a very, very long time."),
      card("Shells were homes", '🐚', "Every empty shell was once the home of a soft animal, like a sea snail, a clam or a cockle. When the animal died, its shell washed up on the beach."),
      card("The tide line", '🌊', "The highest tide leaves a wavy line of seaweed, shells and driftwood on the sand. It's the best place for beachcombing!"),
      card("Leave it or bin it?", '♻️', "Leave living animals, and shells with someone inside, on the beach or in the sea. But litter, like bottle caps and plastic bags, should go in the bin.")
    ],
    dig: {
      q: "Dig along the tide line with Dr. Splash and see what the sea left behind!",
      w: 5, h: 4,
      finds: [
        { at: [1, 1], emoji: '🐚', label: "A spiral shell", text: "A pretty shell, twisted round and round, and empty inside.", question: { q: "Who lived in this shell?", choices: ["A bird", "A sea snail", "A fish"], answer: 1, hint: "A soft animal that carries its home.", explain: "A spiral shell was the home of a sea snail." } },
        { at: [3, 0], emoji: '👛', label: "A mermaid's purse", text: "A little dark pouch with curly corners.", question: { q: "What is a mermaid's purse really?", choices: ["An egg case from a shark or a skate", "A lost wallet", "A burnt leaf"], answer: 0, hint: "A baby once grew inside it.", explain: "A 'mermaid's purse' is the empty egg case of a skate, a ray or a small shark. The baby grew inside, then swam away!" } },
        { at: [4, 3], emoji: '🧢', label: "A bottle cap", text: "A plastic bottle cap, half buried in the sand.", question: { q: "What should we do with it?", choices: ["Throw it back in the sea", "Bury it deeper", "Put it in the bin"], answer: 2, hint: "It isn't a natural thing.", explain: "Plastic litter goes in the bin (or the recycling), so sea animals don't swallow it." } },
        { at: [0, 3], emoji: '💎', label: "Sea glass", text: "A smooth, frosty green pebble of glass.", question: { q: "How did this broken glass get so smooth?", choices: ["Waves rolled it on sand and stones for years", "Someone polished it", "It grew that way"], answer: 0, hint: "Think about the waves, again and again.", explain: "Waves tumbled the broken glass against sand and stones for years, until its sharp edges were worn smooth." } }
      ]
    },
    sort: {
      q: "Leave it on the beach, or pick it up for the bin? Sort Dr. Splash's beach finds!",
      groups: [{ id: 'leave', label: "Leave it in nature", emoji: '🌿' }, { id: 'bin', label: "Pick it up for the bin", emoji: '🗑️' }],
      items: [
        { label: "A living crab", emoji: '🦀', group: 'leave' },
        { label: "Seaweed", emoji: '🌿', group: 'leave' },
        { label: "A starfish in a rock pool", emoji: '⭐', group: 'leave' },
        { label: "Driftwood", emoji: '🪵', group: 'leave' },
        { label: "A plastic bag", emoji: '🛍️', group: 'bin' },
        { label: "A crisp packet", emoji: '🥡', group: 'bin' },
        { label: "Fishing line", emoji: '🎣', group: 'bin', hint: "Birds and seals can get tangled in old fishing line." },
        { label: "A drinks can", emoji: '🥫', group: 'bin' }
      ]
    },
    quiz: [
      { q: "What is sand made of?", choices: ["Tiny bits of rock and shell", "Sugar", "Dried seaweed"], answer: 0, hint: "The waves broke it up.", explain: "Sand is tiny bits of rock and shell, broken and smoothed by the waves." },
      { q: "Who used to live in an empty clam shell?", choices: ["A crab", "A clam", "A fish"], answer: 1, hint: "It's in the name!", explain: "A clam, a soft animal, lived inside and built the shell." },
      { q: "Where is the best place for beachcombing?", choices: ["In the car park", "Along the tide line", "Under the water"], answer: 1, hint: "The highest tide leaves things there.", explain: "The tide line is where the sea leaves seaweed, shells and driftwood." },
      { q: "You find a crab on the beach. What should you do?", choices: ["Take it home", "Put it in a bucket forever", "Leave it where it lives"], answer: 2, hint: "The beach is its home.", explain: "Living animals belong on the beach and in the sea. Look, then leave them be." },
      { q: "What is a mermaid's purse?", choices: ["A real mermaid's bag", "An egg case of a skate or shark", "A kind of seaweed"], answer: 1, hint: "A baby grew inside it.", explain: "It's the empty egg case of a skate, ray or small shark." }
    ]
  }),

  // ───────────── Island 2: Coral Cove (about age 7–8) ─────────────
  lesson('ocean2-sea-coral-reef', 2, "Coral Reefs: Cities Under the Sea", 'coral-reefs', 'Coral reefs', "Coral is alive! Explore a reef from the beach to the deep blue.", ['maphunt', 'sort'], {
    reading: [
      card("Coral is alive", '🪸', "Coral may look like rock or a plant, but it's made of tiny animals called polyps. Each polyp builds a hard little cup of limestone around itself."),
      card("Tiny partners", '🌞', "Tiny algae live inside the polyps. They use sunlight to make food and share it with the coral. That's why reefs grow in clear, shallow, sunny water."),
      card("A busy city", '🐠', "Reefs cover only a tiny part of the ocean floor, but about a quarter of all the kinds of sea creatures live on or around them."),
      card("The Great Barrier Reef", '🗺️', "Off the coast of Australia lies the Great Barrier Reef, the biggest reef system in the world, about 2,300 km long. It's so big that astronauts can see it from space!")
    ],
    maphunt: {
      q: "Swim across Coral Cove's reef with Dr. Splash, from the beach to the deep blue sea!",
      map: { regions: [
        { id: 'beach', label: "The sandy beach", kind: 'land', points: [[0, 0], [12, 0], [14, 60], [0, 60]], at: [6, 30], emoji: '🏖️' },
        { id: 'seagrass', label: "The seagrass meadow", kind: 'water', points: [[12, 0], [32, 0], [32, 30], [13, 30]], at: [22, 17], emoji: '🌿' },
        { id: 'sand', label: "The sandy lagoon floor", kind: 'water', points: [[13, 30], [32, 30], [34, 60], [14, 60]], at: [23, 47], emoji: '🐚' },
        { id: 'crest', label: "The reef crest, where waves break", kind: 'water', points: [[32, 0], [46, 0], [48, 60], [34, 60]], at: [40, 30], emoji: '🌊' },
        { id: 'slope', label: "The reef slope", kind: 'water', points: [[46, 0], [66, 0], [68, 60], [48, 60]], at: [57, 30], emoji: '🪸' },
        { id: 'deep', label: "The deep blue sea", kind: 'water', points: [[66, 0], [100, 0], [100, 60], [68, 60]], at: [84, 30], emoji: '🦈' }
      ] },
      clues: [
        { q: "Sea turtles munch seagrass in the calm, shallow water. Where?", region: 'seagrass', hint: "Look for the green leaves 🌿 near the beach." },
        { q: "Rays and sea cucumbers rest on the sandy floor of the lagoon. Tap it!", region: 'sand', hint: "Near the beach, below the seagrass, by the shell 🐚." },
        { q: "Where do the waves crash onto the top of the reef?", region: 'crest', hint: "Look for the wave 🌊." },
        { q: "Most corals grow on the sunny reef slope, full of colourful fish. Find it!", region: 'slope', hint: "Just past the waves, by the coral 🪸." },
        { q: "Where do big hunters like sharks and tuna swim, past the edge of the reef?", region: 'deep', hint: "The deepest water, far from the beach." }
      ]
    },
    sort: {
      q: "Animal or not? Some reef things will surprise you!",
      groups: [{ id: 'animal', label: "An animal", emoji: '🐾' }, { id: 'not', label: "Not an animal", emoji: '🌱' }],
      items: [
        { label: "Coral polyp", emoji: '🪸', group: 'animal', hint: "Coral is made of tiny animals called polyps!" },
        { label: "Sea sponge", emoji: '🧽', group: 'animal', hint: "Sponges are simple animals that filter food from the water." },
        { label: "Sea anemone", emoji: '🌸', group: 'animal', hint: "An anemone looks like a flower, but it's an animal with stinging tentacles." },
        { label: "Parrotfish", emoji: '🐠', group: 'animal' },
        { label: "Sea cucumber", emoji: '🥒', group: 'animal', hint: "It looks like a vegetable, but it's an animal that crawls on the sea floor." },
        { label: "Giant clam", emoji: '🦪', group: 'animal' },
        { label: "Seagrass", emoji: '🌿', group: 'not' },
        { label: "Seaweed", emoji: '🥬', group: 'not' },
        { label: "Sand", emoji: '⏳', group: 'not' },
        { label: "A smooth pebble", emoji: '🪨', group: 'not' }
      ]
    },
    quiz: [
      { q: "What is coral?", choices: ["A plant", "Just rock", "Tiny animals called polyps"], answer: 2, hint: "It's alive, and it isn't a plant!", explain: "Coral is made of tiny animals called polyps, which build limestone cups." },
      { q: "Why do reefs grow in clear, shallow, sunny water?", choices: ["The coral's algae partners need sunlight to make food", "Coral likes to sunbathe", "So fish can see the sand"], answer: 0, hint: "Think of the tiny partners inside.", explain: "The algae inside the coral use sunlight to make food and share it with the coral." },
      { q: "Near which country is the Great Barrier Reef?", choices: ["Iceland", "Australia", "Korea"], answer: 1, hint: "Kangaroos live there too.", explain: "The Great Barrier Reef is off the north-east coast of Australia." },
      { q: "Is a sea sponge an animal?", choices: ["No", "Yes"], answer: 1, hint: "It filters its food from the water.", explain: "Yes! Sponges are simple animals." },
      { q: "About how many kinds of sea creatures live on or around coral reefs?", choices: ["About a quarter of them", "Almost none", "All of them"], answer: 0, hint: "Reefs are tiny but crowded.", explain: "About a quarter of all the kinds of sea creatures live on or around reefs." }
    ]
  }),
  lesson('ocean2-sea-waves-tides', 2, "Waves and Tides: The Moving Sea", 'waves-tides', 'Waves and tides', "What makes the waves? Why does the sea creep up the beach and back? Explore the shore at low tide.", ['maphunt', 'sort'], {
    reading: [
      card("Waves", '🌊', "Most waves are made by the wind blowing over the sea. The stronger the wind, and the farther it blows, the bigger the waves."),
      card("Riding a wave", '🦆', "Out at sea, a wave travels forward, but the water itself mostly moves up and down in a little circle. A floating duck just bobs as the wave passes under it!"),
      card("Tides", '⏫', "On most coasts, twice a day, the sea slowly rises up the beach (high tide) and slowly goes back out again (low tide)."),
      card("What pulls the tides?", '🌙', "The Moon's gravity gently pulls on the oceans and makes them bulge. The Moon world will tell you much more about it!")
    ],
    maphunt: {
      q: "The tide is out! Explore the shore with Dr. Splash, from the dunes down to the sea.",
      map: { regions: [
        { id: 'dunes', label: "The dunes, above the sea", kind: 'land', points: [[0, 0], [100, 0], [100, 10], [0, 10]], at: [18, 9.5], emoji: '🌾' },
        { id: 'splash', label: "The splash zone", kind: 'land', points: [[0, 10], [100, 10], [100, 20], [0, 20]], at: [18, 19.5], emoji: '💦' },
        { id: 'high', label: "The high-tide line", kind: 'land', points: [[0, 20], [100, 20], [100, 30], [0, 30]], at: [18, 29.5], emoji: '🌿' },
        { id: 'middle', label: "The middle shore", kind: 'land', points: [[0, 30], [100, 30], [100, 41], [0, 41]], at: [18, 40.5], emoji: '🐚' },
        { id: 'pools', label: "A rock pool", kind: 'water', points: [[30, 31], [48, 31], [50, 40], [32, 40.5]], at: [40, 39.5], emoji: '🦀' },
        { id: 'low', label: "The low-tide line", kind: 'land', points: [[0, 41], [100, 41], [100, 50], [0, 50]], at: [18, 49.5], emoji: '⭐' },
        { id: 'sea', label: "Always underwater", kind: 'water', points: [[0, 50], [100, 50], [100, 60], [0, 60]], at: [18, 59], emoji: '🐟' }
      ] },
      clues: [
        { q: "At high tide the sea reaches up to here, and leaves a line of seaweed behind. Where?", region: 'high', hint: "Look for the seaweed 🌿." },
        { q: "Crabs and little fish wait in rock pools while the tide is out. Find a pool!", region: 'pools', hint: "Look for the crab 🦀." },
        { q: "Only salty spray from the waves reaches this zone. Tap it!", region: 'splash', hint: "Just below the dunes, by the drops 💦." },
        { q: "Where is it always underwater, even at the lowest tide?", region: 'sea', hint: "The very bottom of the map." },
        { q: "Barnacles and mussels live here: underwater at high tide, in the air at low tide.", region: 'middle', hint: "Between the high-tide line and the low-tide line." }
      ]
    },
    sort: {
      q: "Is each thing made by the wind or by the tide?",
      groups: [{ id: 'wind', label: "Made by the wind", emoji: '🌬️' }, { id: 'tide', label: "Made by the tide", emoji: '🌙' }],
      items: [
        { label: "Big waves for surfers", emoji: '🏄', group: 'wind' },
        { label: "White foam on stormy waves", emoji: '⛈️', group: 'wind' },
        { label: "Ripples on a puddle", emoji: '💧', group: 'wind', hint: "Blow on a puddle, and you'll see!" },
        { label: "A line of seaweed high on the beach", emoji: '🌿', group: 'tide' },
        { label: "Rock pools to explore", emoji: '🦀', group: 'tide' },
        { label: "Boats sitting on the mud in the harbour", emoji: '⛵', group: 'tide', hint: "When the tide goes out, the harbour can empty!" },
        { label: "A path to an island that appears twice a day", emoji: '🏝️', group: 'tide' }
      ]
    },
    quiz: [
      { q: "What makes most waves?", choices: ["The wind", "Fish", "The Sun's heat"], answer: 0, hint: "Blow across a bowl of water.", explain: "Most waves are made by the wind blowing over the water." },
      { q: "How many high tides do most coasts get each day?", choices: ["One", "Ten", "Two"], answer: 2, hint: "The sea comes in and goes out, then does it again.", explain: "Most coasts get two high tides and two low tides each day." },
      { q: "A duck floats on the open sea as a wave passes. What happens to it?", choices: ["It's carried far away", "It bobs up and down", "It sinks"], answer: 1, hint: "The water moves in a little circle.", explain: "The wave passes under the duck, and the duck just bobs up and down." },
      { q: "When is the best time to explore rock pools?", choices: ["At high tide", "In a storm", "At low tide"], answer: 2, hint: "The pools appear when the sea goes out.", explain: "At low tide the sea goes out and leaves the rock pools behind." },
      { q: "What gently pulls on the oceans to make the tides?", choices: ["The Moon's gravity", "Whales", "The wind"], answer: 0, hint: "Look up at night!", explain: "The Moon's gravity pulls on the oceans and makes the tides." }
    ]
  }),

  // ───────────── Island 3: Turtle Lagoon (about age 8–9) ─────────────
  lesson('ocean3-sea-salty', 3, "Why Is the Sea Salty?", 'salty-sea', 'Why the sea is salty', "Where the salt comes from, why it stays, and why salty water helps you float.", ['experiment', 'sort'], {
    reading: [
      card("Salt from rocks", '🪨', "Rain is very slightly acidic, so over time it wears away rocks and dissolves tiny amounts of salt and other minerals. Rivers carry them down to the sea."),
      card("The Sun leaves the salt behind", '☀️', "The Sun evaporates water from the sea, but the salt can't go with it, so it stays behind. Over millions of years, the sea has become salty."),
      card("How salty?", '🧂', "A litre of seawater holds about 35 grams of salt: about six or seven teaspoons!"),
      card("Saltier means floatier", '🥚', "Salty water is denser (heavier for its size) than fresh water, so things float more easily in it. In the very salty Dead Sea, a lake between Jordan and Israel, people float like corks.")
    ],
    sim: {
      id: 'states',
      predict: { q: "Dr. Splash heats a pan of seawater until all the water has boiled away. What is left in the pan?", choices: ["Nothing at all", "Sand", "White salt crystals"], answer: 2, explain: "The water turns into vapour and escapes, but the salt can't, so it stays in the pan. Sea salt is made the same way, using the Sun's heat in shallow salt pans." }
    },
    sort: {
      q: "Fresh water or salt water? Sort the waters of the world!",
      groups: [{ id: 'fresh', label: "Fresh water", emoji: '💧' }, { id: 'salt', label: "Salt water", emoji: '🧂' }],
      items: [
        { label: "Rain", emoji: '🌧️', group: 'fresh' },
        { label: "A mountain stream", emoji: '🏔️', group: 'fresh' },
        { label: "A glacier", emoji: '🏞️', group: 'fresh' },
        { label: "An iceberg", emoji: '🧊', group: 'fresh', hint: "Icebergs break off glaciers, which are made of snow: fresh water!" },
        { label: "Tap water", emoji: '🚰', group: 'fresh' },
        { label: "The Pacific Ocean", emoji: '🌊', group: 'salt' },
        { label: "A rock pool", emoji: '🦀', group: 'salt' },
        { label: "The Dead Sea", emoji: '🏊', group: 'salt', hint: "The Dead Sea is a lake, but it's about ten times saltier than the ocean." },
        { label: "Sea spray", emoji: '💦', group: 'salt' }
      ]
    },
    quiz: [
      { q: "Where does most of the sea's salt come from?", choices: ["Fish", "Rocks, worn away by rain and carried by rivers", "Salt shakers on boats"], answer: 1, hint: "Think of the rain and the rivers.", explain: "Rain slowly dissolves salts from rocks, and rivers carry them to the sea." },
      { q: "When seawater evaporates, what happens to the salt?", choices: ["It stays behind", "It flies away with the water", "It turns into sugar"], answer: 0, hint: "Remember the pan in the experiment.", explain: "Only the water evaporates. The salt stays behind." },
      { q: "Why is it easier to float in the sea than in a swimming pool?", choices: ["The sea is warmer", "Waves lift you up", "Salty water is denser, so it holds you up more"], answer: 2, hint: "Think of the Dead Sea.", explain: "Salty water is denser than fresh water, so it pushes up on you more strongly." },
      { q: "Is an iceberg made of fresh water or salt water?", choices: ["Salt water", "Fresh water"], answer: 1, hint: "Icebergs break off glaciers.", explain: "Icebergs come from glaciers, which are made of snow, so they're fresh water." },
      { q: "About how much salt is in 1 litre of seawater?", choices: ["About 35 grams", "About 1 kilogram", "None at all"], answer: 0, hint: "About six or seven teaspoons.", explain: "A litre of seawater holds about 35 grams of salt." }
    ]
  }),
  lesson('ocean3-sea-turtles', 3, "Sea Turtles' Long Journeys", 'sea-turtles', 'Sea turtles', "From a nest in the sand to the open ocean, and all the way home again.", ['maphunt', 'sort'], {
    reading: [
      card("Seven kinds", '🐢', "There are seven kinds of sea turtle, from the small Kemp's ridley to the giant leatherback, which can weigh more than 500 kg."),
      card("Born on the beach", '🥚', "A mother turtle crawls up a beach at night, digs a nest and lays about 100 eggs. About two months later, the hatchlings dig their way out and race to the sea."),
      card("Warm sand makes girls", '🌡️', "The temperature of the sand decides whether hatchlings are boys or girls: warmer nests make more girls, cooler nests more boys."),
      card("Coming home", '🧭', "Many years later, a female swims back to nest on the beach where she hatched, or very close to it, after travelling thousands of kilometres. Scientists think she uses the Earth's magnetic field like a map.")
    ],
    maphunt: {
      q: "Follow a sea turtle's life on Turtle Lagoon's map!",
      map: { regions: [
        { id: 'dunes', label: "The nest in the dunes", kind: 'land', points: [[0, 0], [100, 0], [100, 10], [0, 10]], at: [60, 9.5], emoji: '🥚' },
        { id: 'beach', label: "The moonlit beach", kind: 'land', points: [[0, 10], [100, 10], [100, 20], [0, 20]], at: [60, 19.5], emoji: '🌕' },
        { id: 'seagrass', label: "The seagrass meadow", kind: 'water', points: [[0, 20], [48, 20], [48, 34], [0, 34]], at: [24, 31], emoji: '🌿' },
        { id: 'reef', label: "The coral reef", kind: 'water', points: [[48, 20], [100, 20], [100, 34], [48, 34]], at: [74, 31], emoji: '🪸' },
        { id: 'ocean', label: "The open ocean", kind: 'water', points: [[0, 34], [100, 34], [100, 60], [0, 60]], at: [50, 49], emoji: '🪼' }
      ] },
      clues: [
        { q: "The mother turtle digs her nest high up the beach, above the high-tide line. Tap where the eggs are!", region: 'dunes', hint: "Look at the very top, by the egg 🥚." },
        { q: "The hatchlings dash across the sand toward the bright sea under the Moon. Where do they run?", region: 'beach', hint: "Look for the full Moon 🌕." },
        { q: "Grown-up green turtles graze on seagrass. Where?", region: 'seagrass', hint: "Look for the green leaves 🌿." },
        { q: "Hawksbill turtles nibble sponges on the coral reef. Find it!", region: 'reef', hint: "Look for the coral 🪸." },
        { q: "Leatherbacks dive deep in the open ocean to eat jellyfish. Where?", region: 'ocean', hint: "Look for the jellyfish 🪼." }
      ]
    },
    sort: {
      q: "Does it help sea turtles, or harm them? Sort Dr. Splash's cards!",
      groups: [{ id: 'help', label: "Helps turtles", emoji: '💚' }, { id: 'harm', label: "Harms turtles", emoji: '⚠️' }],
      items: [
        { label: "Turning off beach lights at night", emoji: '🌑', group: 'help', hint: "Hatchlings find the sea by heading for the brightest horizon. Dark beaches keep them on track." },
        { label: "Picking up plastic bags", emoji: '🛍️', group: 'help' },
        { label: "Fishing nets with turtle escape hatches", emoji: '🥅', group: 'help' },
        { label: "Marking nests so no one steps on them", emoji: '🚩', group: 'help' },
        { label: "Bright lights on the beach at night", emoji: '💡', group: 'harm', hint: "Hatchlings may crawl toward the lights instead of the sea." },
        { label: "Balloons let go into the sky", emoji: '🎈', group: 'harm', hint: "Balloons come down, often in the sea, where turtles can swallow them." },
        { label: "Driving on nesting beaches", emoji: '🚙', group: 'harm' },
        { label: "Plastic bags floating in the sea", emoji: '🪼', group: 'harm', hint: "To a turtle, a floating bag can look like a jellyfish." }
      ]
    },
    quiz: [
      { q: "Where do sea turtles lay their eggs?", choices: ["In seagrass", "In sandy beaches", "On coral"], answer: 1, hint: "The mother crawls out of the sea at night.", explain: "Sea turtles dig their nests in sandy beaches." },
      { q: "What decides whether a hatchling is a boy or a girl?", choices: ["The temperature of the sand", "The Moon", "The mother's size"], answer: 0, hint: "Warm nests make more girls.", explain: "The sand's temperature decides: warmer nests make more girls." },
      { q: "Why are bright beach lights bad for hatchlings?", choices: ["They make the sand hot", "They hurt their shells", "Hatchlings may crawl toward them instead of the sea"], answer: 2, hint: "Hatchlings head for the brightest horizon.", explain: "Hatchlings head for the brightest horizon, which should be the sea. Bright lights can lead them the wrong way." },
      { q: "What do leatherback turtles mostly eat?", choices: ["Jellyfish", "Seagrass", "Sponges"], answer: 0, hint: "You found them in the open ocean.", explain: "Leatherbacks eat jellyfish, which is why plastic bags are so dangerous for them." },
      { q: "How might a female turtle find her way back to the beach where she hatched?", choices: ["By following boats", "Using the Earth's magnetic field", "By asking other turtles"], answer: 1, hint: "Like a map she can feel.", explain: "Scientists think turtles sense the Earth's magnetic field and use it like a map." }
    ]
  }),

  // ───────────── Island 4: Lighthouse Point (about age 9–10) ─────────────
  lesson('ocean4-sea-zones', 4, "Ocean Zones: From Sunlight to Midnight", 'ocean-zones', 'The ocean zones', "Dive from the bright sunlight zone into the darkness of the abyss and the trenches.", ['maphunt', 'sort'], {
    reading: [
      card("Light fades fast", '🔦', "Sunlight only reaches about 200 metres down into the sea. Below that, the water gets darker and darker, and colder too."),
      card("Sunlight and twilight", '🌅', "The sunlight zone (0–200 m) is full of plankton, fish and dolphins. In the twilight zone (200–1,000 m) there's only a dim blue glow, and many animals make their own light."),
      card("The midnight zone", '🌑', "From 1,000 to 4,000 m it's pitch black and close to freezing, about 4 °C. Animals here, like the anglerfish, use glowing lures to find food."),
      card("The abyss and the trenches", '🕳️', "Below 4,000 m is the abyss, and in long, narrow trenches the sea goes deeper still. The deepest place known, the Challenger Deep, is nearly 11,000 m down.")
    ],
    maphunt: {
      q: "Dive down through the ocean's zones with Dr. Splash!",
      map: { regions: [
        { id: 'sunlight', label: "The sunlight zone (0–200 m)", kind: 'water', points: [[0, 0], [100, 0], [100, 12], [0, 12]], at: [30, 11], emoji: '🐬' },
        { id: 'twilight', label: "The twilight zone (200–1,000 m)", kind: 'water', points: [[0, 12], [100, 12], [100, 24], [0, 24]], at: [30, 23], emoji: '🦑' },
        { id: 'midnight', label: "The midnight zone (1,000–4,000 m)", kind: 'water', points: [[0, 24], [100, 24], [100, 37], [0, 37]], at: [30, 36], emoji: '🐋' },
        { id: 'abyss', label: "The abyss (4,000–6,000 m)", kind: 'water', points: [[0, 37], [100, 37], [100, 49], [0, 49]], at: [30, 48], emoji: '🐙' },
        { id: 'seafloor', label: "The sea floor", kind: 'land', points: [[[0, 49], [56, 49], [60, 60], [0, 60]], [[72, 49], [100, 49], [100, 60], [68, 60]]], at: [25, 59], emoji: '🪨' },
        { id: 'trench', label: "A deep-sea trench (below 6,000 m)", kind: 'water', points: [[56, 49], [72, 49], [68, 60], [60, 60]], at: [64, 59], emoji: '🔻' }
      ] },
      clues: [
        { q: "Dolphins and most fish live where the sunlight reaches. Tap that zone!", region: 'sunlight', hint: "The top layer, by the dolphin 🐬." },
        { q: "Lanternfish make their own light in the dim blue glow. Which zone?", region: 'twilight', hint: "Just below the sunlight." },
        { q: "Sperm whales dive into total darkness to hunt squid. Where?", region: 'midnight', hint: "Deeper than 1,000 m, by the whale 🐋." },
        { q: "Dumbo octopuses flap their ear-like fins more than 4,000 m down. Tap the abyss!", region: 'abyss', hint: "Look for the octopus 🐙, just above the sea floor." },
        { q: "The deepest places of all are long, narrow cracks in the sea floor. Find a trench!", region: 'trench', hint: "A V-shaped dip in the sea floor." }
      ]
    },
    sort: {
      q: "Which zone does each animal live in, most of the time?",
      groups: [{ id: 'sunlight', label: "Sunlight zone", emoji: '☀️' }, { id: 'twilight', label: "Twilight zone", emoji: '🌆' }, { id: 'midnight', label: "Midnight zone", emoji: '🌑' }],
      items: [
        { label: "Dolphin", emoji: '🐬', group: 'sunlight' },
        { label: "Sea turtle", emoji: '🐢', group: 'sunlight' },
        { label: "Clownfish", emoji: '🐠', group: 'sunlight' },
        { label: "Manta ray", emoji: '🐟', group: 'sunlight' },
        { label: "Lanternfish (by day)", emoji: '🏮', group: 'twilight', hint: "Lanternfish hide in the dim twilight zone by day, and swim up at night to feed." },
        { label: "Hatchetfish", emoji: '🔪', group: 'twilight' },
        { label: "Anglerfish", emoji: '🎣', group: 'midnight' },
        { label: "Sperm whale on a deep dive", emoji: '🐋', group: 'midnight', hint: "Sperm whales breathe at the surface, but dive into the dark depths to hunt." }
      ]
    },
    quiz: [
      { q: "About how deep does sunlight reach into the sea?", choices: ["About 2 m", "To the very bottom", "About 200 m"], answer: 2, hint: "The sunlight zone's name tells you.", explain: "Sunlight reaches only about 200 m down." },
      { q: "What is the midnight zone like?", choices: ["Bright and warm", "Pitch black and very cold", "Full of seaweed"], answer: 1, hint: "Midnight…", explain: "It's completely dark and only about 4 °C." },
      { q: "Why do many deep-sea animals make their own light?", choices: ["To find food, find mates or hide", "To read", "To keep warm"], answer: 0, hint: "It's dark down there!", explain: "Living lights help them lure prey, signal to mates, or hide their shadows." },
      { q: "What is the deepest known place in the ocean?", choices: ["The Great Barrier Reef", "The Challenger Deep", "The Dead Sea"], answer: 1, hint: "It's in a trench, nearly 11,000 m down.", explain: "The Challenger Deep, in the Mariana Trench in the Pacific, is nearly 11,000 m deep." },
      { q: "In which zone can seaweed and plants grow?", choices: ["Only the sunlight zone", "The midnight zone", "The abyss"], answer: 0, hint: "They need light to make food.", explain: "Plants and seaweed need sunlight, so they only grow in the sunlight zone." }
    ]
  }),
  lesson('ocean4-sea-plastic', 4, "Plastic in the Sea, and How to Help", 'ocean-plastic', 'Plastic pollution in the ocean', "Where sea plastic comes from, why it lasts so long, and what everyone can do.", ['dig', 'sort'], {
    reading: [
      card("Where it comes from", '🛍️', "Much of the plastic in the sea starts on land: litter blown or washed into drains and rivers, which carry it to the ocean. Lost fishing gear adds more."),
      card("It doesn't rot", '⏳', "Plastic doesn't rot away like a banana peel. Sunlight and waves break it into smaller and smaller bits, called microplastics, which can last for hundreds of years."),
      card("Danger for animals", '🐢', "Turtles can mistake floating bags for jellyfish. Seabirds swallow bits of plastic, and seals and whales get tangled in lost fishing nets."),
      card("What helps", '♻️', "Use less plastic, reuse bags and bottles, put rubbish in the bin, and join a beach clean. Some cities now catch rubbish in their rivers before it reaches the sea.")
    ],
    dig: {
      q: "Beach clean! Dig up the rubbish with Dr. Splash, and find out why each piece matters.",
      w: 6, h: 4,
      finds: [
        { at: [1, 0], emoji: '🛍️', label: "A plastic bag", text: "A thin bag, tangled in seaweed.", question: { q: "Why is a floating bag dangerous for a sea turtle?", choices: ["It makes the water cold", "It looks like a jellyfish, so turtles may eat it", "Turtles don't like the colour"], answer: 1, hint: "What do leatherbacks love to eat?", explain: "A floating bag looks like a jellyfish. A turtle that swallows it can get very sick." } },
        { at: [4, 1], emoji: '🕸️', label: "A tangle of fishing net", text: "An old net, lost from a boat. People call these 'ghost nets'.", question: { q: "Why are ghost nets a problem?", choices: ["Animals get tangled in them", "They rot away in a week", "They make waves bigger"], answer: 0, hint: "Why are they called ghosts?", explain: "Lost nets keep drifting and catching animals, like ghosts still fishing." } },
        { at: [2, 3], emoji: '🌈', label: "Tiny coloured bits", text: "Little coloured specks mixed into the sand.", question: { q: "What are these?", choices: ["Baby shells", "Coloured sand from a volcano", "Microplastics: tiny broken bits of plastic"], answer: 2, hint: "Plastic breaks into smaller and smaller pieces.", explain: "Microplastics are tiny bits of broken plastic, smaller than a grain of rice." } },
        { at: [5, 3], emoji: '🍌', label: "A banana peel", text: "Brown and soft.", question: { q: "Compared with a plastic bottle, how long will this last on the beach?", choices: ["Much less time: it rots away within weeks", "Much longer", "Exactly the same"], answer: 0, hint: "Living things break it down.", explain: "Tiny living things break a banana peel down in weeks. A plastic bottle can last for hundreds of years." } }
      ]
    },
    sort: {
      q: "Does it rot away quickly, or last for many years in the sea?",
      groups: [{ id: 'quick', label: "Rots away in weeks or months", emoji: '🍂' }, { id: 'slow', label: "Lasts for many years", emoji: '⏳' }],
      items: [
        { label: "Banana peel", emoji: '🍌', group: 'quick' },
        { label: "Apple core", emoji: '🍎', group: 'quick' },
        { label: "Paper towel", emoji: '🧻', group: 'quick' },
        { label: "Dead seaweed", emoji: '🌿', group: 'quick' },
        { label: "Plastic bottle", emoji: '🧴', group: 'slow' },
        { label: "Fishing line", emoji: '🎣', group: 'slow' },
        { label: "Plastic bag", emoji: '🛍️', group: 'slow' },
        { label: "Drinks can", emoji: '🥫', group: 'slow', hint: "Metal cans take a very long time to rust away." },
        { label: "Glass bottle", emoji: '🍾', group: 'slow', hint: "Glass hardly breaks down at all: that's why sea glass exists!" },
        { label: "Foam cup", emoji: '🥤', group: 'slow' }
      ]
    },
    quiz: [
      { q: "Where does much of the plastic in the sea start?", choices: ["On land, carried by rivers and drains", "Inside fish", "On the Moon"], answer: 0, hint: "Think of litter in the street on a rainy day.", explain: "Litter on land is washed into drains and rivers, which carry it to the sea." },
      { q: "What happens to plastic in the sea over time?", choices: ["It rots away in a week", "It breaks into tiny bits called microplastics", "It turns into sand"], answer: 1, hint: "It gets smaller, but it doesn't go away.", explain: "Sunlight and waves break plastic into microplastics, which can last for hundreds of years." },
      { q: "What is a 'ghost net'?", choices: ["A net for catching ghosts", "A fishing net that was lost and keeps catching animals", "A net made of seaweed"], answer: 1, hint: "You dug one up.", explain: "Ghost nets are lost fishing nets that drift and keep tangling animals." },
      { q: "Which of these helps keep plastic out of the sea?", choices: ["Letting balloons go", "Dropping litter near a drain", "Using a reusable water bottle"], answer: 2, hint: "Use less plastic.", explain: "A reusable bottle means fewer plastic bottles that could end up in the sea." },
      { q: "Why do some cities catch rubbish in their rivers?", choices: ["To stop it reaching the sea", "To sell it to fish", "To make the river faster"], answer: 0, hint: "Where do rivers flow?", explain: "Rivers carry litter to the sea, so catching it in the river stops it before it gets there." }
    ]
  }),

  // ───────────── Island 5: Pearl Reef (about age 10–11) ─────────────
  lesson('ocean5-sea-currents', 5, "Ocean Currents: Rivers in the Sea", 'ocean-currents', 'Ocean currents', "Warm and cold currents, the deep conveyor, and the bath toys that crossed the Pacific.", ['maphunt', 'timeline'], {
    reading: [
      card("Rivers in the sea", '🌀', "Currents are huge streams of water flowing through the ocean. Surface currents are pushed by the winds, and the Earth's spin bends them into giant loops called gyres."),
      card("Warm and cold", '🌡️', "The Gulf Stream carries warm water from near the Caribbean across the Atlantic. It helps keep western Europe milder than other places as far north."),
      card("The great conveyor", '🔄', "Near the poles, seawater gets very cold and salty, so it's dense and sinks. It creeps along the deep ocean floor around the world, taking hundreds of years, even about a thousand, to come back up."),
      card("The bath-toy voyage", '🦆', "In 1992, a container of about 29,000 plastic bath toys fell off a ship in the North Pacific. Scientists tracked where the ducks, turtles, beavers and frogs washed up, and learned how the currents flow.")
    ],
    maphunt: {
      q: "Follow the world's great currents with Dr. Splash!",
      map: 'world',
      clues: [
        { q: "The warm Gulf Stream flows from the Caribbean toward Europe. Which ocean is it in?", region: 'atlantic', hint: "The ocean between the Americas and Europe." },
        { q: "The warm Kuroshio current flows north past Japan. Which ocean?", region: 'pacific', hint: "East of Asia, the biggest ocean." },
        { q: "The biggest current of all flows round and round Antarctica. Which ocean?", region: 'southern', hint: "The ocean that circles the bottom of the world." },
        { q: "In this ocean, currents near Africa and India flip direction with the monsoon winds every year.", region: 'indian', hint: "Between Africa and Australia." },
        { q: "Sea ice drifts slowly across the top of the world with the currents. Which ocean?", region: 'arctic', hint: "Right at the top of the map." },
        { q: "The cold Humboldt Current flows north along the west coast of this continent, bringing rich fishing waters. Tap it!", region: 'south-america', hint: "A continent with a long west coast, south of the equator." }
      ]
    },
    timeline: {
      title: "Following the currents",
      events: [
        { label: "Spanish sailors notice a strong current pushing them near Florida: the Gulf Stream", year: 1513, when: "1513" },
        { label: "Benjamin Franklin and Timothy Folger print a chart of the Gulf Stream", year: 1770, when: "about 1770" },
        { label: "Matthew Fontaine Maury publishes a book of the sea's winds and currents", year: 1855, when: "1855" },
        { label: "Thousands of bath toys spill into the North Pacific", year: 1992, when: "1992" },
        { label: "Robot Argo floats begin drifting the oceans to measure them", year: 2000, when: "about 2000" }
      ]
    },
    quiz: [
      { q: "What pushes the surface currents along?", choices: ["Whales", "The wind", "Ships"], answer: 1, hint: "The same thing that makes most waves.", explain: "Winds push the surface currents, and the Earth's spin bends them into loops." },
      { q: "What does the Gulf Stream carry?", choices: ["Warm water toward Europe", "Cold water to the tropics", "Fresh water to the rivers"], answer: 0, hint: "It starts near the Caribbean.", explain: "The Gulf Stream carries warm water across the Atlantic toward Europe." },
      { q: "Why does very cold, salty water sink?", choices: ["It's lighter than the water around it", "Fish push it down", "It's denser than the water around it"], answer: 2, hint: "Cold and salt both make water heavier for its size.", explain: "Cold, salty water is denser than the water around it, so it sinks." },
      { q: "What did the 1992 bath toys help scientists learn?", choices: ["How ducks swim", "How currents flow", "How deep the sea is"], answer: 1, hint: "Where did the toys wash up?", explain: "Tracking where the toys washed up showed how the currents carried them." },
      { q: "What is a gyre?", choices: ["A huge loop of ocean currents", "A kind of fish", "A big wave"], answer: 0, hint: "The currents bend round into…", explain: "A gyre is a giant loop of currents turning around an ocean." }
    ]
  }),
  lesson('ocean5-sea-plankton', 5, "Plankton: The Ocean's Tiny Giants", 'plankton', 'Plankton and the ocean food web', "Tiny drifters make half the world's oxygen and feed the biggest animal ever.", ['sort', 'dig'], {
    reading: [
      card("Drifters", '🫧', "Plankton are living things that drift with the currents because they can't swim strongly against them. The word comes from a Greek word meaning 'wanderer' or 'drifter'."),
      card("Phytoplankton", '🌿', "Phytoplankton are tiny algae and bacteria that use sunlight to make their own food, like plants do. They make about half of the oxygen produced on Earth."),
      card("Zooplankton", '🦐', "Zooplankton are drifting animals: copepods, krill, the babies of crabs and fish, and even jellyfish, which can be big but still drift."),
      card("The base of the food web", '🐋', "Phytoplankton feed zooplankton; zooplankton feed fish, penguins and seabirds; and those feed seals and sharks. The blue whale, the biggest animal that has ever lived, eats tiny krill, tonnes of them a day!")
    ],
    sort: {
      q: "Phytoplankton, zooplankton, or strong swimmers? Sort the sea's living things!",
      groups: [{ id: 'phyto', label: "Phytoplankton (make food from sunlight)", emoji: '🌿' }, { id: 'zoo', label: "Zooplankton (drifting animals)", emoji: '🦐' }, { id: 'swim', label: "Strong swimmers", emoji: '🐬' }],
      items: [
        { label: "Diatom", emoji: '💠', group: 'phyto' },
        { label: "Dinoflagellate", emoji: '✨', group: 'phyto' },
        { label: "Blue-green ocean bacteria", emoji: '🦠', group: 'phyto' },
        { label: "Copepod", emoji: '🦐', group: 'zoo' },
        { label: "Krill", emoji: '🍤', group: 'zoo' },
        { label: "Jellyfish", emoji: '🪼', group: 'zoo', hint: "Jellyfish can be big, but they drift with the currents: they're plankton!" },
        { label: "Baby crab", emoji: '🦀', group: 'zoo', hint: "Baby crabs drift in the plankton before they settle on the sea floor." },
        { label: "Tuna", emoji: '🐟', group: 'swim' },
        { label: "Squid", emoji: '🦑', group: 'swim' },
        { label: "Dolphin", emoji: '🐬', group: 'swim' },
        { label: "Sea turtle", emoji: '🐢', group: 'swim' }
      ]
    },
    dig: {
      q: "Look through Dr. Splash's microscope slides, one square at a time!",
      w: 5, h: 3,
      finds: [
        { at: [0, 1], emoji: '💠', label: "A diatom", text: "A single-celled alga inside a beautiful patterned shell, like a tiny glass box.", question: { q: "What is a diatom's shell made of?", choices: ["Wood", "Silica, like glass", "Plastic"], answer: 1, hint: "It looks like a tiny glass box.", explain: "Diatoms build their shells from silica, the same stuff glass is made from." } },
        { at: [2, 2], emoji: '✨', label: "Glowing waves", text: "On some nights, waves sparkle blue as they break on the beach.", question: { q: "What makes the waves glow?", choices: ["Tiny plankton that make light when the water is stirred", "Moonlight on the sand", "Electric eels"], answer: 0, hint: "Some phytoplankton can make light.", explain: "Some dinoflagellates flash with light when the water is disturbed, so breaking waves glow blue." } },
        { at: [4, 0], emoji: '🍤', label: "A krill", text: "A little shrimp-like animal, about as long as your finger.", question: { q: "Which giant feeds on krill?", choices: ["The polar bear", "The camel", "The blue whale"], answer: 2, hint: "The biggest animal that has ever lived.", explain: "Blue whales gulp huge mouthfuls of krill, tonnes of them a day." } }
      ]
    },
    quiz: [
      { q: "What does the word 'plankton' mean?", choices: ["Giants", "Swimmers", "Drifters"], answer: 2, hint: "They go where the currents take them.", explain: "Plankton comes from a Greek word meaning wanderer or drifter." },
      { q: "What do phytoplankton need to make their food?", choices: ["Sunlight", "Darkness", "Sand"], answer: 0, hint: "Like plants.", explain: "Phytoplankton use sunlight to make food, just as plants do." },
      { q: "About how much of the oxygen made on Earth comes from phytoplankton?", choices: ["None", "About half", "Exactly 1%"], answer: 1, hint: "It's a lot!", explain: "Phytoplankton make about half of the oxygen produced on Earth." },
      { q: "Why is a big jellyfish counted as plankton?", choices: ["It drifts with the currents", "It's tiny", "It makes food from sunlight"], answer: 0, hint: "Plankton means drifter.", explain: "Plankton are drifters, and jellyfish drift with the currents, however big they are." },
      { q: "What does the blue whale eat?", choices: ["Sharks", "Krill", "Seaweed"], answer: 1, hint: "Tiny shrimp-like animals.", explain: "The biggest animal ever eats some of the smallest: krill." }
    ]
  }),

  // ───────────── Island 6: Whale Bay (about age 11–12) ─────────────
  lesson('ocean6-sea-whale-journeys', 6, "Whale Journeys Across the Oceans", 'whale-migration', 'Whale migrations', "Feed in the cold, have calves in the warm: follow the whales' great journeys.", ['maphunt', 'timeline'], {
    reading: [
      card("Whales are mammals", '🐋', "Whales breathe air, are warm-blooded and feed their babies milk. The blue whale is the biggest animal that has ever lived, up to about 30 metres long."),
      card("Long migrations", '🗺️', "Many whales travel between cold polar waters, where they feast in summer, and warm tropical waters, where they have their calves in winter."),
      card("Record travellers", '🏅', "Grey whales swim about 16,000 to 20,000 km on each round trip between the Arctic seas near Alaska and the warm lagoons of Mexico. Humpbacks travel thousands of kilometres too."),
      card("Songs in the sea", '🎶', "Male humpback whales sing long, changing songs. Sound travels far and fast in water, so whales can hear each other across huge distances.")
    ],
    maphunt: {
      q: "Follow the whales on their great journeys!",
      map: 'world',
      clues: [
        { q: "Humpbacks feast on krill in the icy waters around Antarctica. Which ocean?", region: 'southern', hint: "The ocean that circles Antarctica." },
        { q: "North Pacific humpbacks have their calves in the warm sea near Hawaiʻi. Which ocean?", region: 'pacific', hint: "The biggest ocean." },
        { q: "Grey whales give birth in the warm lagoons of Mexico. Which continent?", region: 'north-america', hint: "Mexico is at the south of this continent." },
        { q: "North Atlantic humpbacks breed in the warm Caribbean Sea. Which ocean is it part of?", region: 'atlantic', hint: "Between the Americas and Africa." },
        { q: "Bowhead whales live all year in the icy sea at the top of the world. Where?", region: 'arctic', hint: "Right at the top of the map." },
        { q: "Blue whales gather off Sri Lanka in this warm ocean. Tap it!", region: 'indian', hint: "South of India." }
      ]
    },
    timeline: {
      title: "Whales and people",
      events: [
        { label: "Countries set up the International Whaling Commission", year: 1946, when: "1946" },
        { label: "A record of humpback whale songs amazes the world", year: 1970, when: "1970" },
        { label: "Whale greetings are sent into space on the Voyager spacecraft's Golden Record", year: 1977, when: "1977" },
        { label: "A worldwide pause on hunting whales for sale begins", year: 1986, when: "1986" }
      ]
    },
    quiz: [
      { q: "Why do whales come up to the surface?", choices: ["To sunbathe", "To find sand", "To breathe air"], answer: 2, hint: "They're mammals.", explain: "Whales breathe air, so they must come up to breathe through their blowholes." },
      { q: "Why do many whales spend summer in cold polar waters?", choices: ["To feast on plentiful food like krill", "To have their calves", "To sleep"], answer: 0, hint: "Polar seas are rich in krill in summer.", explain: "Cold polar seas burst with food in summer, so whales go there to feed." },
      { q: "Why do they swim to warm waters in winter?", choices: ["To find more krill", "To give birth and raise their calves", "To escape the noise of ships"], answer: 1, hint: "Newborn calves have little blubber.", explain: "Warm, calm waters are safer for newborn calves, which haven't built up much blubber yet." },
      { q: "About how far is a grey whale's round trip?", choices: ["About 20 km", "About 16,000 to 20,000 km", "About 2,000,000 km"], answer: 1, hint: "From Alaska to Mexico and back.", explain: "Grey whales swim about 16,000 to 20,000 km on each round trip." },
      { q: "Which whales are famous for their long, changing songs?", choices: ["Humpback whales", "Bowhead whales", "Sperm whales"], answer: 0, hint: "Their songs were recorded in 1970.", explain: "Male humpback whales sing long, complex songs that change over time." }
    ]
  }),
  lesson('ocean6-sea-deep-sea', 6, "Deep-Sea Creatures and Hot Vents", 'deep-sea-life', 'Deep-sea life and hydrothermal vents', "Glowing lures, giant squid, and life that feeds on chemicals instead of sunlight.", ['sort', 'timeline'], {
    reading: [
      card("Life in the dark", '🌑', "The deep sea is dark, cold, and the water presses down very hard. Yet it's full of life, and most animals in the deep open ocean can make their own light."),
      card("Tricks for the deep", '🎣', "Anglerfish dangle a glowing lure to attract prey. Gulper eels have enormous mouths. Many deep-sea animals are red or black: red light doesn't reach the deep, so red looks black there and hides them."),
      card("Hot vents", '♨️', "In 1977, scientists in the submarine Alvin found hot springs on the sea floor near the Galápagos Islands, surrounded by giant tube worms, clams and crabs!"),
      card("Food without sunlight", '⚗️', "At the vents, bacteria make food from chemicals in the hot water instead of from sunlight. This is called chemosynthesis. The giant tube worms live off bacteria growing inside them.")
    ],
    sort: {
      q: "Where does each one's food chain start: with sunlight, or with chemicals from the vents?",
      groups: [{ id: 'sun', label: "Starts with sunlight", emoji: '☀️' }, { id: 'vent', label: "Starts with vent chemicals", emoji: '♨️' }],
      items: [
        { label: "Phytoplankton", emoji: '🌿', group: 'sun' },
        { label: "Seagrass", emoji: '🌱', group: 'sun' },
        { label: "Krill eating algae", emoji: '🦐', group: 'sun' },
        { label: "Sea cucumbers eating 'marine snow'", emoji: '❄️', group: 'sun', hint: "Marine snow is bits of dead plankton sinking from the sunlit water above." },
        { label: "Giant tube worm", emoji: '🪱', group: 'vent' },
        { label: "Vent bacteria", emoji: '🦠', group: 'vent' },
        { label: "Yeti crab", emoji: '🦀', group: 'vent', hint: "Yeti crabs grow bacteria on their hairy arms, near the vents, and eat them." },
        { label: "Vent mussels", emoji: '🦪', group: 'vent' }
      ]
    },
    timeline: {
      title: "Exploring the deep",
      events: [
        { label: "William Beebe and Otis Barton dive 923 m in a steel ball, the bathysphere", year: 1934, when: "1934" },
        { label: "The Trieste reaches the bottom of the Challenger Deep", year: 1960, when: "1960" },
        { label: "Alvin's scientists find hot vents full of life", year: 1977, when: "1977" },
        { label: "Japanese scientists take the first photos of a living giant squid in the wild", year: 2004, when: "2004" },
        { label: "James Cameron dives alone to the Challenger Deep", year: 2012, when: "2012" }
      ]
    },
    quiz: [
      { q: "Why are many deep-sea animals red?", choices: ["They're sunburnt", "Red light doesn't reach the deep, so red looks black and hides them", "Red keeps them warm"], answer: 1, hint: "What colours of light reach the deep sea?", explain: "Red light is soaked up near the surface, so in the deep a red animal looks black and is hard to see." },
      { q: "What does an anglerfish use its glowing lure for?", choices: ["To attract prey", "To read", "To keep warm"], answer: 0, hint: "Like a fishing rod.", explain: "Small animals swim toward the light, right into the anglerfish's mouth." },
      { q: "What did Alvin's scientists find in 1977?", choices: ["A sunken city", "A new continent", "Hot vents full of life on the sea floor"], answer: 2, hint: "Near the Galápagos Islands.", explain: "They found hot springs on the sea floor, crowded with tube worms, clams and crabs." },
      { q: "What is chemosynthesis?", choices: ["Making food from chemicals instead of sunlight", "Making light", "Swimming very fast"], answer: 0, hint: "'Chemo' means chemicals.", explain: "Chemosynthesis is making food from chemicals, as vent bacteria do." },
      { q: "Who took the first photos of a living giant squid in the wild, in 2004?", choices: ["Jacques Cousteau", "Japanese scientists Tsunemi Kubodera and Kyoichi Mori", "Charles Darwin"], answer: 1, hint: "It was in the 21st century.", explain: "Tsunemi Kubodera and Kyoichi Mori photographed a giant squid deep off Japan's Ogasawara Islands in 2004." }
    ]
  }),

  // ───────────── Island 7: Deep Blue Station (about age 12–13) ─────────────
  lesson('ocean7-sea-ice-sea-level', 7, "Sea Ice, Ice Sheets and Rising Seas", 'sea-level-ice', 'Sea ice, land ice and sea level', "Which melting ice raises the sea, which doesn't, and why the seas are rising.", ['experiment', 'sort'], {
    reading: [
      card("Two kinds of ice", '🧊', "Sea ice is frozen seawater, floating on the ocean. Ice sheets and glaciers are ice on land, built from snow piled up over thousands of years. Greenland and Antarctica hold the biggest ice sheets."),
      card("Floating ice", '🥤', "Floating ice already pushes aside its own weight of water. When it melts, it fills almost exactly that space, so sea level hardly changes, just as a glass of ice and water doesn't overflow as the ice melts."),
      card("Land ice", '🏔️', "When ice on land melts, or slides into the sea, it adds new water to the ocean, and sea level rises. Warmer water also expands and takes up more room."),
      card("Rising seas", '📈', "Since 1900, the average sea level has risen about 20 cm, and it's rising faster now: about 4 mm a year. Low coasts and island nations are already preparing.")
    ],
    sim: {
      id: 'float',
      setup: { items: ['ice-cube', 'stone', 'cork', 'coin'] },
      predict: { q: "Dr. Splash drops an ice cube into the tank. What will it do?", choices: ["Sink to the bottom", "Float, with most of it under the water", "Float right on top, barely touching the water"], answer: 1, explain: "Ice is a little less dense than water, so it floats with about nine tenths underwater, just like an iceberg. That's where 'the tip of the iceberg' comes from!" }
    },
    sort: {
      q: "If it all melted, would it raise the sea level?",
      groups: [{ id: 'rise', label: "Raises sea level", emoji: '📈' }, { id: 'same', label: "Hardly changes sea level", emoji: '➖' }],
      items: [
        { label: "Greenland's ice sheet", emoji: '🏔️', group: 'rise' },
        { label: "Antarctica's ice sheet", emoji: '🐧', group: 'rise' },
        { label: "Mountain glaciers in Alaska", emoji: '⛰️', group: 'rise' },
        { label: "Arctic sea ice", emoji: '🐻‍❄️', group: 'same', hint: "Sea ice is already floating in the ocean." },
        { label: "A floating iceberg", emoji: '🧊', group: 'same', hint: "Once an iceberg is floating, it has already pushed the sea up. Melting changes little more." },
        { label: "Ice cubes in a full glass", emoji: '🥤', group: 'same' },
        { label: "Sea ice around Antarctica", emoji: '🦭', group: 'same' }
      ]
    },
    quiz: [
      { q: "When floating sea ice melts, what happens to sea level?", choices: ["It rises a lot", "It falls a lot", "It hardly changes"], answer: 2, hint: "Think of the ice in a glass.", explain: "Floating ice already pushes aside its weight of water, so melting it hardly changes the level." },
      { q: "Which melting would raise sea level?", choices: ["Greenland's ice sheet", "Arctic sea ice", "An ice cube in a drink"], answer: 0, hint: "Which one is on land?", explain: "Greenland's ice sheet sits on land, so its meltwater adds new water to the ocean." },
      { q: "Besides melting land ice, what else makes the sea rise?", choices: ["Fish growing bigger", "Warmer water expanding", "More boats"], answer: 1, hint: "Water takes up more room when it warms.", explain: "As the ocean warms, its water expands and takes up more room." },
      { q: "About how much has the average sea level risen since 1900?", choices: ["About 20 m", "Not at all", "About 20 cm"], answer: 2, hint: "About the length of a pencil.", explain: "The average sea level has risen about 20 cm since 1900, and it's rising faster now." },
      { q: "Why does an iceberg float?", choices: ["Ice is less dense than water", "It's hollow", "The wind holds it up"], answer: 0, hint: "Remember the experiment.", explain: "Ice is less dense than water, so it floats, with most of it below the surface." }
    ]
  }),
  lesson('ocean7-sea-acid-reefs', 7, "Warmer, More Acidic Seas: Coral Reefs in Trouble", 'ocean-acidification-bleaching', 'Ocean warming, acidification and coral bleaching', "Why corals bleach, what extra CO₂ does to seawater, and what helps reefs recover.", ['sort', 'timeline'], {
    reading: [
      card("The sea soaks up CO₂", '🫧', "The ocean has soaked up about a quarter of the carbon dioxide (CO₂) people have released by burning coal, oil and gas. That slows global warming, but it changes the sea."),
      card("More acidic", '🧪', "When CO₂ dissolves in seawater, the water becomes more acidic. Since the 1800s, the ocean's pH has fallen from about 8.2 to about 8.1, which means about 30% more acidic. It makes it harder for corals, oysters and some plankton to build their shells and skeletons."),
      card("Bleaching", '🤍', "When the water stays too warm for weeks, corals push out the tiny algae living inside them, and turn white. Bleached corals aren't dead yet, but if the heat lasts, they can starve."),
      card("Hope for reefs", '🌱', "Reefs can recover if the water cools and they're protected from pollution and overfishing. Marine protected areas, cleaner rivers and cutting CO₂ all help.")
    ],
    sort: {
      q: "Does it harm coral reefs, or help them recover?",
      groups: [{ id: 'harm', label: "Harms reefs", emoji: '⚠️' }, { id: 'help', label: "Helps reefs recover", emoji: '💚' }],
      items: [
        { label: "Burning lots of coal, oil and gas", emoji: '🏭', group: 'harm' },
        { label: "Long marine heatwaves", emoji: '🌡️', group: 'harm' },
        { label: "Sewage and farm run-off in rivers", emoji: '🚰', group: 'harm' },
        { label: "Catching too many parrotfish", emoji: '🐠', group: 'harm', hint: "Parrotfish graze on algae that would otherwise smother the corals." },
        { label: "Dropping anchors on coral", emoji: '⚓', group: 'harm' },
        { label: "Marine protected areas", emoji: '🛡️', group: 'help' },
        { label: "Switching to solar and wind power", emoji: '☀️', group: 'help' },
        { label: "Mooring buoys, so boats don't anchor on reefs", emoji: '🛟', group: 'help' },
        { label: "Growing coral pieces in nurseries", emoji: '🪴', group: 'help' },
        { label: "Cleaner rivers", emoji: '🏞️', group: 'help' }
      ]
    },
    timeline: {
      title: "Watching the ocean change",
      events: [
        { label: "HMS Challenger sets off on the first round-the-world ocean science voyage", year: 1872, when: "1872" },
        { label: "Charles David Keeling begins measuring CO₂ in the air on Mauna Loa, Hawaiʻi", year: 1958, when: "1958" },
        { label: "Scientists record the first worldwide coral bleaching event", year: 1998, when: "1998" },
        { label: "Severe bleaching hits the Great Barrier Reef two years in a row", year: 2016, when: "2016–2017" },
        { label: "Scientists confirm a fourth worldwide coral bleaching event", year: 2024, when: "2024" }
      ]
    },
    quiz: [
      { q: "What happens when extra CO₂ dissolves in seawater?", choices: ["The water gets saltier", "The water becomes more acidic", "The water turns green"], answer: 1, hint: "The pH goes down.", explain: "Dissolved CO₂ makes seawater more acidic: its pH falls." },
      { q: "Why is a more acidic sea a problem for oysters and corals?", choices: ["It's harder to build their shells and skeletons", "They get too heavy", "They can't see"], answer: 0, hint: "Shells and coral skeletons are made of calcium carbonate.", explain: "In more acidic water, it's harder to build and keep calcium carbonate shells and skeletons." },
      { q: "What is coral bleaching?", choices: ["Sand covering the coral", "Painting reefs white", "Corals pushing out their algae and turning white in water that's too warm"], answer: 2, hint: "It happens in marine heatwaves.", explain: "Too-warm water makes corals expel their algae, so they turn white and lose their main food." },
      { q: "Can a bleached coral recover?", choices: ["Yes, if the water cools in time", "No, never"], answer: 0, hint: "Bleached isn't the same as dead.", explain: "If the water cools soon enough, the algae can return and the coral can recover." },
      { q: "How do parrotfish help coral reefs?", choices: ["They build the shells", "They graze on algae that would smother the corals", "They warm the water"], answer: 1, hint: "Think of them as the reef's lawnmowers.", explain: "Parrotfish eat algae, keeping space clear for young corals to grow." }
    ]
  })
];

export const SEA_LESSONS = [...SEA_MEASURES, ...SEA_GEOGRAPHY, ...SEA_OCEAN];

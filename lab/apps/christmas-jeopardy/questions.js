// Christmas Jeopardy: every category, question type and question in the game.
// Both screens (the big gameplay screen and the phone player screen) read this file.
//
// To add or change a question, edit the lists below. Each category has one list per question type:
//   trivia / bad   { q: 'the question or bad description', a: 'the answer' }
//   scramble       { s: 'JUMBLEDLETTERS', hint: '2 spaces', a: 'the answer' }
//   charades / reverse   { a: 'what to act out' }
//   taboo          { a: 'the word', no: ['words', 'you', 'cannot', 'say'] }
// A type with an empty list ([]) shows as an empty square on the board.
// Every type except Taboo holds up to three options per square. Taboo is a whole round: each team
// gets up to `tabooWordsPerTeam` words, so a Taboo square wants about 20 words.

window.CJ_GAME = {
  date: 'December 2026',
  teams: ['Team Naughty', 'Team Nice'],
  doubles: 3,            // how many squares are secretly worth double
  allPlays: 3,           // how many squares are secretly an all play (Taboo squares always are)
  tabooWordsPerTeam: 10,

  // In board order, top row to bottom row. `seconds` is the timer each one starts with;
  // `short` is the label on the phone's small squares and `slide` the name on the rules slide.
  types: [
    { id: 'trivia', name: 'Trivia', short: 'Trivia', slide: 'Basic trivia questions', points: 100, seconds: 30,
      blurb: '' },
    { id: 'taboo', name: 'Taboo', short: 'Taboo', slide: 'Taboo', points: 200, seconds: 60,
      blurb: 'Say a list of words to describe the answer without saying the forbidden words.' },
    { id: 'bad', name: 'Bad Description', short: 'Bad desc', slide: 'Bad descriptions', points: 300, seconds: 45,
      blurb: 'A sentence that describes the answer but is just a really bad description.' },
    { id: 'scramble', name: 'Word Scramble', short: 'Scramble', slide: 'Word scramble', points: 400, seconds: 60,
      blurb: 'The answer jumbled up. One player must unscramble the words.' },
    { id: 'charades', name: 'Charades', short: 'Charades', slide: 'Charades', points: 500, seconds: 60,
      blurb: 'One player acts it out using only actions, no sounds or words.' },
    { id: 'reverse', name: 'Reverse Charades', short: 'Reverse', slide: 'Reverse charades', points: 600, seconds: 60,
      blurb: 'The whole team acts it out but only one player answers.' },
  ],

  howToPlay: [
    '2 teams play against one another.',
    'Every player chooses a category and a question for a specific amount of points.',
    'If the team/player correctly answers the questions, the team wins that point.',
    'Some questions are worth double. Some questions are an all play.',
    'Every question is worth a certain amount of points. Need help? Ask your buddy elfs but only gain half the points.',
    'After you see the category, feel free to switch players without a point deduction.',
    'But there’s a slight Christmas twist...',
  ],

  categories: [
    {
      name: 'Christmas Songs',
      blurb: 'songs about christmas, duh.',
      questions: {
        trivia: [
          { q: 'What’s the gift on the first day of Christmas?', a: 'A partridge in a pear tree' },
          { q: 'After George Michael in Last Christmas “wrapped it up and sent it” he also sent a note saying WHAT and really meant it.', a: '“I love you”' },
          { q: 'Andy Williams claims there will be four activities that describe the most wonderful time of the year.', a: 'There’ll be parties for hosting,\nmarshmallows for toasting,\nand caroling out in the snow.\nThere’ll be scary ghost stories\nand tales of the glories of Christmases long, long ago.' },
        ],
        taboo: [
          { a: 'Jingle Bells', no: ['ring', 'sleigh', 'snow', 'horse'] },
          { a: 'Winter Wonderland', no: ['winter', 'cold', 'wonderland', 'walking'] },
          { a: 'White Christmas', no: ['white', 'color', 'black', 'christmas', 'dreaming'] },
        ],
        bad: [
          { q: 'Coworkers bully a guy for his looks until the boss needs him.', a: 'Rudolph the Red-Nosed Reindeer' },
        ],
        scramble: [
          { s: 'IREEMRAOSCTHTS', hint: '2 spaces', a: 'O Christmas Tree' },
          { s: 'COLEJNGBLRILKE', hint: '2 spaces', a: 'Jingle Bell Rock' },
          { s: 'KLLTAHCSHEDE', hint: '2 spaces', a: 'Deck the Halls' },
        ],
        charades: [
          { a: 'Grandma Got Run Over by a Reindeer' },
          { a: 'Baby, It’s Cold Outside' },
          { a: 'We Wish You a Merry Christmas' },
        ],
        reverse: [
          { a: 'Rockin’ Around the Christmas Tree' },
          { a: 'The Little Drummer Boy' },
          { a: 'Here Comes Santa Claus' },
        ],
      },
    },
    {
      name: 'So Not Christmas',
      blurb: 'about holiday traditions around the world, not christmas',
      questions: {
        trivia: [
          { q: 'How many candles does a full Hanukkah menorah hold?', a: '9' },
          { q: 'Which country has Thanksgiving in October?', a: 'Canada' },
          { q: 'In Central European Alpine folklore, what is the name of the horned, half-goat, half-demon creature who accompanies Saint Nicholas and punishes misbehaving children during the Christmas season?', a: 'Krampus' },
        ],
        taboo: [],
        bad: [
          { q: 'A family party where the guests of honor can’t RSVP.', a: 'Day of the Dead' },
        ],
        scramble: [
          { s: 'AZNAWAK', hint: 'no spaces', a: 'Kwanzaa' },
          { s: 'IYCEAOCNDMO', hint: '2 spaces', a: 'Cinco de Mayo' },
          { s: 'IRMGSAARD', hint: '1 space', a: 'Mardi Gras' },
        ],
        charades: [
          { a: 'Trick-or-treating' },
          { a: 'Breaking a piñata' },
        ],
        reverse: [],
      },
    },
    {
      name: 'Christmas Yummies',
      blurb: 'christmas food & drinks',
      questions: {
        trivia: [
          { q: 'What flavor is a classic candy cane?', a: 'Peppermint' },
          { q: 'This sweet, hook-shaped striped candy is often hung on Christmas trees as decoration.', a: 'Candy cane' },
          { q: 'Which nuts are famously roasted on an open fire?', a: 'Chestnuts' },
        ],
        taboo: [
          { a: 'Gingerbread house', no: ['cookie', 'build', 'candy', 'icing'] },
          { a: 'Christmas ham', no: ['pig', 'glaze', 'meat', 'Easter'] },
          { a: 'Sugar cookies', no: ['bake', 'sprinkles', 'frosting', 'cutter'] },
        ],
        bad: [],
        scramble: [
          { s: 'GOGENG', hint: 'no spaces', a: 'Eggnog' },
          { s: 'MALTASE', hint: 'no spaces', a: 'Tamales' },
          { s: 'BRANCERRY', hint: 'no spaces', a: 'Cranberry' },
        ],
        charades: [],
        reverse: [
          { a: 'Roasting marshmallows over a fire' },
        ],
      },
    },
    {
      name: 'Christmas Movies',
      blurb: 'movies about christmas. duh.',
      questions: {
        trivia: [
          { q: 'What sweet topping does Buddy the Elf pour on spaghetti?', a: 'Maple syrup' },
          { q: 'What is Scrooge’s first name?', a: 'Ebenezer' },
          { q: 'In It’s a Wonderful Life, what happens every time a bell rings?', a: 'An angel gets its wings' },
        ],
        taboo: [
          { a: 'The Polar Express', no: ['train', 'ticket', 'bell', 'North Pole'] },
          { a: 'The Santa Clause', no: ['Tim Allen', 'roof', 'suit', 'beard'] },
          { a: 'The Nightmare Before Christmas', no: ['Jack', 'Halloween', 'Sally', 'skeleton'] },
        ],
        bad: [
          { q: 'A reindeer with a medical condition gets bullied, then a bad-weather emergency suddenly makes his glowing face the most employable thing at the North Pole.', a: 'Rudolph the Red-Nosed Reindeer' },
          { q: 'An office party goes badly for a barefoot cop.', a: 'Die Hard' },
          { q: 'A grown man travels to New York City in search of his father, gets hired at a department store, and mostly just eats a lot of spaghetti covered in maple syrup and candy.', a: 'Elf' },
        ],
        scramble: [
          { s: 'AELMHNEOO', hint: '1 space', a: 'Home Alone' },
        ],
        charades: [
          { a: 'How the Grinch Stole Christmas' },
          { a: 'Frosty the Snowman' },
        ],
        reverse: [],
      },
    },
    {
      name: 'Toys Through the Decades',
      blurb: 'popular toys through out the years',
      questions: {
        trivia: [
          { q: 'Which giggling red toy caused a frenzy in 1996?', a: 'Tickle Me Elmo' },
          { q: 'This drawing toy from the 1960s features a red frame with two white knobs that you twist to draw lines on a gray screen, and you shake it to erase your picture.', a: 'Etch A Sketch' },
        ],
        taboo: [
          { a: 'Barbie', no: ['doll', 'Ken', 'pink', 'blonde'] },
          { a: 'Hot Wheels', no: ['car', 'track', 'race', 'drive'] },
          { a: 'Easy-Bake Oven', no: ['cook', 'cake', 'light bulb', 'kitchen'] },
        ],
        bad: [
          { q: 'A needy digital egg that dies while you’re at school.', a: 'Tamagotchi' },
          { q: 'A furry owl thing that talks in your closet at 3 a.m.', a: 'Furby' },
        ],
        scramble: [
          { s: 'UBUSRIKBEC', hint: '1 space', a: 'Rubik’s Cube' },
          { s: 'ERBLITITE', hint: 'no spaces, 1 hyphen', a: 'Lite-Brite' },
          { s: 'IHGCACTAKBEAPDBS', hint: '2 spaces', a: 'Cabbage Patch Kids' },
        ],
        charades: [
          { a: 'Slinky' },
          { a: 'Hula hoop' },
          { a: 'Pogo stick' },
        ],
        reverse: [
          { a: 'Hungry Hungry Hippos' },
          { a: 'Twister' },
          { a: 'Rock ’Em Sock ’Em Robots' },
        ],
      },
    },
    {
      name: 'The First Christmas',
      blurb: 'all about the nativity stories',
      questions: {
        trivia: [
          { q: 'In what town was Jesus born?', a: 'Bethlehem' },
          { q: 'Which angel visited Mary?', a: 'Gabriel' },
          { q: 'What were the three gifts?', a: 'Gold, frankincense, and myrrh' },
        ],
        taboo: [
          { a: 'The wise men', no: ['three', 'gifts', 'star', 'kings'] },
          { a: 'King Herod', no: ['ruler', 'evil', 'baby', 'Jerusalem'] },
        ],
        bad: [
          { q: 'This guy had a really bad week: his fiancée turned up pregnant, he was told in a dream it was fine, and then he had to flee the country with a newborn.', a: 'Who is Joseph?' },
        ],
        scramble: [
          { s: 'GERMAN', hint: 'no spaces', a: 'Manger' },
          { s: 'NHAAEZRT', hint: 'no spaces', a: 'Nazareth' },
          { s: 'NALEMMEU', hint: 'no spaces', a: 'Emmanuel' },
        ],
        charades: [],
        reverse: [],
      },
    },
  ],
};

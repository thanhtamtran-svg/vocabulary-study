// English cues for Hören & Sprechen A1 whose slot would otherwise be filled
// with the GERMAN value ("I come from [Deutschland]."). A cue is the English
// side of a card: a German word inside it mixes the two languages and gives
// away part of the answer. Names of people, streets and German cities stay as
// they are. Used by build-patterns-data.mjs (so a rebuild keeps them) and
// checked against the shipped data by src/patterns-a1-data.test.ts.
//
// Key = the German sentence (the progress key, never reworded). Value = cue.
export const CUE_OVERRIDES = {
  'Ich komme aus Deutschland.': 'I come from [Germany].',
  'Ich bin Student.': 'I am a [student].',
  'Ich spreche Deutsch, Englisch und Spanisch.': 'I speak [German, English and Spanish].',
  'Meine Hobbys sind Sport und Kochen.': 'My hobbies are [sport and cooking].',
  'Das ist Luca Rossi. Er kommt aus Italien und lebt in Rom.': 'This is [Luca Rossi]. He comes from [Italy] and lives in [Rome].',
  'Er ist 27 Jahre alt und Techniker von Beruf.': 'He is [27] and a [technician] by profession.',
  'Ich arbeite bis halb sieben.': 'I work until [half past six].',
  'Ich nehme 200 Gramm Käse.': "I'll take [200 grams of cheese].",
  'Ich brauche Bananen.': 'I need [bananas].',
  'Was kostet die Milch?': 'How much is [the milk]?',
  'Das macht 1,50 Euro.': 'That comes to [1.50] euros.',
  'Wo finde ich Nudeln? — Hier links.': 'Where can I find [pasta]? — Here on the left.',
  'Sind die Äpfel aus Italien?': 'Are the apples from [Italy]?',
  'Ich nehme eine Cola, bitte.': "I'll have [a cola].",
  'Ich hätte gern die Pizza Salami.': "I'd like [the salami pizza].",
  'Für mich bitte den Reis mit Gemüse.': 'For me [the rice with vegetables], please.',
  'Tut mir leid, wir haben keinen Tomatensaft.': "Sorry, we don't have [tomato juice].",
  'Hier ist das Wohnzimmer. Daneben ist das Bad.': 'Here is [the living room]. Next to it is the bathroom.',
  'Wie gefällt Ihnen dieses Sofa? — Die Farbe ist okay, aber es ist viel zu klein.': "How do you like [this sofa]? — The colour is OK, but it's far too small.",
  'Entschuldigung, wo ist die Post?': 'Excuse me, where is [the post office]?',
  'Entschuldigung, ich suche das Restaurant Bella Italia. Kennen Sie das?': "Excuse me, I'm looking for [the restaurant Bella Italia]. Do you know it?",
  'Da ist die Schule.': 'There is [the school].',
  'Welcher Bus fährt zum Marktplatz? — Wir müssen die Linie 20 nehmen.': 'Which bus goes to [the market square]? — We have to take line [20].',
  'Wann fährt der nächste Bus zur Universität?': 'When is the next bus to [the university]?',
  'Am Dienstag muss ich arbeiten. Kann ich am Mittwochnachmittag kommen?': 'I have to work on [Tuesday]. Can I come on [Wednesday afternoon]?',
  'Kann ich Ihnen helfen? — Ja, ich suche eine Winterjacke.': "Can I help you? — Yes, I'm looking for [a winter jacket].",
  'Wie gefällt Ihnen diese Jacke? — Die Farbe gefällt mir nicht so gut.': "How do you like [this jacket]? — I don't like the colour much.",
  'Wie finden Sie diese Bluse? — Schön, aber sie ist zu teuer.': "What do you think of [this blouse]? — Nice, but it's too expensive.",
  'Haben Sie auch Wanderschuhe? — Nein, leider nicht.': 'Do you also have [hiking boots]? — Unfortunately not.',
  'Kann ich einen Kaffee haben?': 'Can I have [a coffee]?',
  'Können Sie mir einen Bleistift geben?': 'Can you give me [a pencil]?',
  'Wann möchten Sie kommen? — Vom 4. Mai bis zum 6. Mai.': 'When would you like to arrive? — From [4 May] to [6 May].',
  'Wann bist du geboren? — Am 12.3.1974.': 'When were you born? — On [12 March 1974].',
  'Ich habe am 17. Juli Geburtstag und ich mache eine Party. Kommst du?': "My birthday is on [17 July] and I'm having a party. Are you coming?",
  'Ich habe eine Frage. Gibt es bei Ihnen auch Tanzkurse?': 'I have a question. Do you also have [dance classes]?',
};

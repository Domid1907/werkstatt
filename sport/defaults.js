// Sport: Startinhalte (Trainingspläne, Zirkel für den Timer, Ernährung).
// Werden einmal pro Gerät angelegt, solange es die Einträge noch nicht gibt. Danach gilt, was in Supabase steht:
// Änderungen (auch von Claude) laufen über die Tabelle "sport" und kommen per Sync in die App.
//
// Datenformat je Eintrag (Spalte "data"):
//   kind "plan":      { name, tag, order, why?: [text], days: [ [Sitzung, …] × 7 (Mo bis So) ] }
//                      Sitzung = { id, cat: team|ausdauer|kraft|dehnen|frei, title, time?, detail?, circuit?, rounds? }
//   kind "circuit":   { name, short, color?, mode: zirkel|serie, work, rest, rounds, blocks?, blockRest?, prep?, note?, exercises: [{ name, cue? }] }
//                      zirkel = Übungen der Reihe nach, "rounds" Durchgänge; serie = jede Übung "rounds" mal hintereinander
//   kind "week":      { week: "2026-W49", done: { "2026-12-07|sessionId": true }, skipped: { …: "Grund" }, extra: [{ date, title }],
//                       note?, days? }   days = Ersatzplan nur für diese Woche (gleiches Format wie plan.days)
//   kind "nutrition": { intro, targets: [{ label, value, note }], sections: [{ title, items: [text] }] }
//   kind "settings":  { activePlan: id }
const SportDefaults = (() => {
  const ID = {
    settings: 'afdcf1c5-0384-4db9-ab83-ca673afc19ff',
    nutrition: '9e3ca175-8a63-4f1a-9e4a-2ddd740b8328',
    saison: '66489623-e18d-48e2-9f38-40283cf41f93',
    neben: '1735efb9-385d-4291-ae2f-06ee81b8f3c7',
    origSaison: '838d9519-706e-4e7c-8de1-4c86b5ba6bd1',
    origNeben: 'e9548602-ed76-4728-a28c-ea54064f1b26',
    powerA: 'f3f939a6-ef19-489f-93f1-fb2f3afc0587',
    powerB: 'b606d74d-a8c4-4e56-bfba-c7da32edce45',
    core: 'db2cda42-09e8-4f63-b465-667065debf15',
    seil: '54b7d9b4-1a2c-46bb-a473-b14d8a66f581',
    dehnen: '2b2ab321-6197-4ee4-90ae-5ef7edd050d8',
    quick: '219539cc-dd08-4d17-aef5-3f2f223e2172',
    speed: '71c8e54e-25e9-477c-8677-8d3af5789d5f',
    hiit: '86454f08-6f21-47b3-b36e-0a7b6523b891',
    plusSaison: 'e164af9a-1327-4ba9-8e86-35b245cba437',
    plusNeben: '1a0a9092-8770-4937-b676-7dc7a0d29807',
    sprung: 'db75935e-22d9-4b7e-84d0-9d4e6e4b8aae'
  };

  const circuits = [
    { id: ID.powerA, data: {
      name: 'Power A: Beine & Rumpf', short: 'Power A', color: 'lime', mode: 'zirkel', work: 40, rest: 20, rounds: 2, blockRest: 90, prep: 10,
      note: 'Körpergewicht, explosiv. 2 Durchgänge = 16 min. Steigern: langsamer runter (3 s), höher springen, später 45/15. Einbeinig: 20 s pro Bein.',
      exercises: [
        { name: 'Squat Jumps', cue: 'Tief in die Hocke, explosiv hoch, weich landen.' },
        { name: 'Bulgarische Kniebeuge', cue: 'Hinterer Fuß auf Stuhl oder Sofa, 3 s runter. 20 s pro Bein.' },
        { name: 'Skater Jumps', cue: 'Weit seitlich springen, auf einem Bein stabil landen.' },
        { name: 'Einbeinige Hüftbrücke', cue: 'Schulter am Boden, Hüfte hoch drücken, oben 1 s halten. 20 s pro Bein.' },
        { name: 'Seitschritte mit Miniband', cue: 'Band über den Knien, leicht in die Hocke, seitlich gehen, Knie drücken nach außen.' },
        { name: 'Jumping Lunges', cue: 'Ausfallschritt, im Sprung die Beine wechseln.' },
        { name: 'Weitsprünge', cue: 'Beidbeinig nach vorne, Arme mitschwingen, stabil landen, zurück gehen.' },
        { name: 'Leg Raises', cue: 'Unterer Rücken bleibt am Boden, Beine langsam ablassen.' }
      ] } },
    { id: ID.powerB, data: {
      name: 'Power B: Oberkörper Druck & Zug', short: 'Power B', color: 'sky', mode: 'zirkel', work: 40, rest: 20, rounds: 2, blockRest: 90, prep: 10,
      note: '4 Zug-, 3 Druckübungen, nur Körpergewicht und Miniband. Wichtig für die Schulter beim Angriffsschlag. Steigern: oben 2 s halten, stärkeres Miniband.',
      exercises: [
        { name: 'Explosive Liegestütz', cue: 'Kraftvoll hochdrücken, Hände kurz lösen. Zu schwer: normale Liegestütz.' },
        { name: 'Y-T-Heben in Bauchlage', cue: 'Bauchlage, Arme gestreckt abwechselnd als Y und als T anheben, Daumen zeigen nach oben.' },
        { name: 'Pike Push-ups', cue: 'Hüfte hoch, Kopf Richtung Boden zwischen die Hände. Trainiert die Schultern.' },
        { name: 'Pull-Aparts mit Miniband', cue: 'Miniband in beide Hände, Arme gestreckt vor der Brust, auseinanderziehen, Schulterblätter zusammen.' },
        { name: 'Enge Liegestütz', cue: 'Hände unter den Schultern, Ellbogen nah am Körper. Trainiert den Trizeps.' },
        { name: 'Superman-Zug', cue: 'Bauchlage, Arme gestreckt nach vorne, dann zum W nach hinten ziehen, Brust leicht abheben.' },
        { name: 'Außenrotation mit Miniband', cue: 'Miniband um die Handgelenke, Ellbogen am Körper, Unterarme nach außen drehen.' },
        { name: 'Shoulder Taps', cue: 'Hohe Plank, abwechselnd Schulter antippen, Hüfte kippt nicht.' }
      ] } },
    { id: ID.sprung, data: {
      name: 'Sprung & Schulter', short: 'Sprung+', color: 'lime', mode: 'zirkel', work: 40, rest: 20, rounds: 1, prep: 10,
      note: '8 min, abwechselnd Sprung und Schulter: Die Beine erholen sich, während die Schulter arbeitet. Direkt nach dem Core-Zirkel.',
      exercises: [
        { name: 'Squat Jumps', cue: 'Tief in die Hocke, explosiv hoch, weich landen.' },
        { name: 'Außenrotation mit Miniband', cue: 'Band um die Handgelenke, Ellbogen am Körper, Unterarme nach außen drehen.' },
        { name: 'Skater Jumps', cue: 'Weit seitlich springen, auf einem Bein stabil landen.' },
        { name: 'Y-T-Heben in Bauchlage', cue: 'Arme gestreckt abwechselnd als Y und als T anheben, Daumen nach oben.' },
        { name: 'Jumping Lunges', cue: 'Ausfallschritt, im Sprung die Beine wechseln.' },
        { name: 'Pull-Aparts mit Miniband', cue: 'Arme gestreckt vor der Brust, Band auseinanderziehen.' },
        { name: 'Weitsprünge', cue: 'Beidbeinig nach vorne, Arme mitschwingen, stabil landen, zurück gehen.' },
        { name: 'Superman-Zug', cue: 'Bauchlage, Arme nach vorne, dann zum W nach hinten ziehen.' }
      ] } },
    { id: ID.core, data: {
      name: 'Dein Core-Zirkel (Original)', short: 'Core-Zirkel', color: 'sand', mode: 'zirkel', work: 20, rest: 10, rounds: 8, prep: 10,
      note: 'Reihum: jede Übung 20 s, 10 s Pause, dann die nächste. 8 Runden durch alle 6 Übungen = 24 min.',
      exercises: [
        { name: 'Russian Twist' }, { name: 'Leg Raises' }, { name: 'Liegestütz' },
        { name: 'Squats' }, { name: 'Twists' }, { name: 'Shoulder Taps' }
      ] } },
    { id: ID.speed, data: {
      name: 'Speed 8/52', short: 'Speed', color: 'orange', mode: 'zirkel', work: 8, rest: 52, rounds: 8, prep: 10,
      note: 'Höchstgeschwindigkeit: 8 s Vollgas (ca. 40 bis 60 m), dann ruhig zurück gehen. Vorher 10 min einlaufen. Wird ein Sprint langsamer: aufhören.',
      exercises: [] } },
    { id: ID.hiit, data: {
      name: 'Sprints 40/20', short: 'Sprints', color: 'orange', mode: 'zirkel', work: 40, rest: 20, rounds: 8, prep: 10,
      note: 'Dein Format: 40 s Sprint, 20 s Pause. Trainiert vor allem Kondition für wiederholte Sprints. Für reine Höchstgeschwindigkeit: Speed 8/52.',
      exercises: [] } },
    { id: ID.seil, data: {
      name: 'Seilspringen', short: 'Seil', color: 'orange', mode: 'zirkel', work: 40, rest: 20, rounds: 1, prep: 10,
      note: '10 Intervalle = 10 min. Variieren hält die Füße schnell.',
      exercises: [
        { name: 'Grundsprung' }, { name: 'Wechselschritt' }, { name: 'Seitensprünge' }, { name: 'Grundsprung schnell' }, { name: 'Einbeinig links' },
        { name: 'Einbeinig rechts' }, { name: 'Knie hoch' }, { name: 'Vor und zurück' }, { name: 'Doppelte Sprünge versuchen' }, { name: 'Vollgas' }
      ] } },
    { id: ID.dehnen, data: {
      name: 'Dehnen & Mobility', short: 'Dehnen', color: 'sand', mode: 'zirkel', work: 45, rest: 10, rounds: 1, prep: 5,
      note: '8 Positionen, gut 7 min. Ruhig atmen, nicht wippen.',
      exercises: [
        { name: 'Hüftbeuger links', cue: 'Halber Kniestand, Becken nach vorne schieben.' },
        { name: 'Hüftbeuger rechts', cue: 'Halber Kniestand, Becken nach vorne schieben.' },
        { name: 'Oberschenkel hinten', cue: 'Bein hoch auf Stuhl, Rücken gerade nach vorne lehnen.' },
        { name: 'Waden an der Wand', cue: 'Ferse bleibt am Boden, Knie gestreckt.' },
        { name: 'Brust an der Wand', cue: 'Unterarm an Türrahmen, Oberkörper wegdrehen.' },
        { name: 'Schulter hinten (Sleeper)', cue: 'Seitlich liegen, Unterarm sanft Richtung Boden.' },
        { name: 'Adduktoren (Frosch)', cue: 'Knie weit auseinander, Hüfte langsam nach hinten.' },
        { name: 'Kindhaltung', cue: 'Arme lang nach vorne, in den Rücken atmen.' }
      ] } },
    { id: ID.quick, data: {
      name: 'Freies Intervall 40/20', short: '40/20', color: 'lime', mode: 'zirkel', work: 40, rest: 20, rounds: 8, prep: 10,
      note: '8 Intervalle = 8 min, ohne feste Übungen.', exercises: [] } }
  ];

  let n = 0;
  const S = (cat, title, extra) => ({ id: 's' + (++n), cat, title, ...(extra || {}) });
  const D = () => S('dehnen', 'Dehnen', { circuit: ID.dehnen });
  // Neue Sitzungen bekommen feste IDs, damit die Häkchen bestehender Sitzungen gültig bleiben
  const X = (id, cat, title, extra) => ({ id, cat, title, ...(extra || {}) });
  const SPRINT_LANG = '10 min einlaufen, dann 8 × 40 s Sprint, 20 s Pause.';
  const SPRINT_KURZ = '5 min einlaufen, 5 × 40 s Sprint, 20 s Pause. Nicht bis zur Erschöpfung, abends ist Training.';
  const plans = [
    { id: ID.plusSaison, data: { name: 'Saison', tag: 'Original plus', order: 6,
      why: [
        'Dein Original-Plan, unverändert in Aufbau und Sprints (40/20).',
        'Neu: Mo und Mi nach dem Core-Zirkel 8 min Sprung & Schulter. Sprünge für Explosivität, Schulterübungen gegen Probleme beim Schmetterball.',
        'Freitag ohne Sprünge, damit die Beine fürs Spiel frisch sind.'
      ],
      days: [
      [X('p1', 'ausdauer', 'Sprints', { time: 'morgens', circuit: ID.hiit }), X('p2', 'kraft', 'Core-Zirkel', { circuit: ID.core }), X('p3', 'kraft', 'Sprung & Schulter', { circuit: ID.sprung }), X('p4', 'dehnen', 'Dehnen', { circuit: ID.dehnen })],
      [X('p5', 'ausdauer', 'Sprints', { time: 'morgens', circuit: ID.hiit }), X('p6', 'team', 'Fußballtraining', { time: 'abends' }), X('p7', 'dehnen', 'Dehnen', { circuit: ID.dehnen })],
      [X('p8', 'ausdauer', 'Seilspringen', { time: 'morgens', circuit: ID.seil }), X('p9', 'kraft', 'Core-Zirkel', { circuit: ID.core }), X('p10', 'kraft', 'Sprung & Schulter', { circuit: ID.sprung }), X('p11', 'dehnen', 'Dehnen', { circuit: ID.dehnen })],
      [X('p12', 'ausdauer', 'Sprints', { time: 'morgens', circuit: ID.hiit }), X('p13', 'team', 'Fußballtraining', { time: 'abends' }), X('p14', 'dehnen', 'Dehnen', { circuit: ID.dehnen })],
      [X('p15', 'ausdauer', 'Seilspringen', { time: 'morgens', circuit: ID.seil }), X('p16', 'kraft', 'Core-Zirkel', { circuit: ID.core }), X('p17', 'dehnen', 'Dehnen', { circuit: ID.dehnen })],
      [X('p18', 'dehnen', 'Dehnen', { circuit: ID.dehnen })],
      [X('p19', 'team', 'Spiel'), X('p20', 'dehnen', 'Dehnen', { circuit: ID.dehnen })]
    ] } },
    { id: ID.plusNeben, data: { name: 'Nicht-Saison', tag: 'Original plus', order: 5,
      why: [
        'Dein Original-Plan, unverändert in Aufbau und Sprints (40/20).',
        'Neu: Mo und Mi nach dem Core-Zirkel 8 min Sprung & Schulter.'
      ],
      days: [
      [X('q1', 'ausdauer', 'Sprints', { time: 'morgens', circuit: ID.hiit }), X('q2', 'kraft', 'Core-Zirkel', { circuit: ID.core }), X('q3', 'kraft', 'Sprung & Schulter', { circuit: ID.sprung }), X('q4', 'dehnen', 'Dehnen', { circuit: ID.dehnen })],
      [X('q5', 'ausdauer', 'Sprints', { time: 'morgens', circuit: ID.hiit }), X('q6', 'ausdauer', 'Schwimmen'), X('q7', 'dehnen', 'Dehnen', { circuit: ID.dehnen })],
      [X('q8', 'ausdauer', 'Seilspringen', { time: 'morgens', circuit: ID.seil }), X('q9', 'kraft', 'Core-Zirkel', { circuit: ID.core }), X('q10', 'kraft', 'Sprung & Schulter', { circuit: ID.sprung }), X('q11', 'dehnen', 'Dehnen', { circuit: ID.dehnen })],
      [X('q12', 'ausdauer', 'Sprints', { time: 'morgens', circuit: ID.hiit }), X('q13', 'ausdauer', 'Lauf'), X('q14', 'dehnen', 'Dehnen', { circuit: ID.dehnen })],
      [X('q15', 'ausdauer', 'Seilspringen', { time: 'morgens', circuit: ID.seil }), X('q16', 'kraft', 'Core-Zirkel', { circuit: ID.core }), X('q17', 'dehnen', 'Dehnen', { circuit: ID.dehnen })],
      [X('q18', 'ausdauer', 'Ausdauerlauf'), X('q19', 'dehnen', 'Dehnen', { circuit: ID.dehnen })],
      [X('q20', 'dehnen', 'Dehnen', { circuit: ID.dehnen })]
    ] } },
    { id: ID.saison, data: { name: 'Saison', tag: 'Coach', order: 4,
      why: [
        'Sprints (40/20) an 4 Tagen: Mittwoch 8 Runden, an Fußballtagen morgens nur 5, damit du abends frisch bist.',
        'Montag nach dem Spiel nur Oberkörper, Beine erholen sich. Samstag Ruhetag mit Dehnen.',
        'Power A und B ohne Hanteln: Sprünge, einbeinige Übungen, Minibänder. Explosiv statt monoton, mit Zugübungen für Rücken und Schulter.',
        'Dein Core-Zirkel bleibt im Timer, Core steckt jetzt aber auch in Power A und B.'
      ],
      days: [
      [S('kraft', 'Power B: Oberkörper', { circuit: ID.powerB, detail: 'Tag nach dem Spiel: Beine schonen.' }), D()],
      [X('n1', 'ausdauer', 'Sprints kurz', { time: 'morgens', circuit: ID.hiit, rounds: 5, detail: SPRINT_KURZ }), S('team', 'Fußballtraining', { time: 'abends' }), D()],
      [S('ausdauer', 'Sprints', { time: 'morgens', circuit: ID.hiit, detail: SPRINT_LANG }), S('kraft', 'Power A: Beine & Rumpf', { circuit: ID.powerA }), D()],
      [X('n2', 'ausdauer', 'Sprints kurz', { time: 'morgens', circuit: ID.hiit, rounds: 5, detail: SPRINT_KURZ }), S('team', 'Fußballtraining', { time: 'abends' }), D()],
      [S('ausdauer', 'Seilspringen', { time: 'morgens', circuit: ID.seil }), S('kraft', 'Power B kompakt', { circuit: ID.powerB, rounds: 1, detail: '1 Durchgang, 2 Tage vor dem Spiel.' }), D()],
      [S('frei', 'Ruhetag', { detail: 'Locker bewegen: Spaziergang, Beach ohne Druck.' }), X('n3', 'dehnen', 'Dehnen', { circuit: ID.dehnen })],
      [S('team', 'Spiel'), D()]
    ] } },
    { id: ID.neben, data: { name: 'Nicht-Saison', tag: 'Coach', order: 3,
      why: [
        'Sprints Mo und Fr (40/20), Bergsprints Mi, Intervall-Lauf Do: Schnelligkeit und Beinkraft.',
        '3 Krafttage (Power A, B, Ganzkörper kompakt): Hier baust du die meiste Muskulatur auf. Sprints immer vor der Kraft, solange die Beine frisch sind.',
        'Sonntag Ruhetag mit Dehnen, Wandern oder Beach optional.'
      ],
      days: [
      [S('ausdauer', 'Sprints', { time: 'morgens', circuit: ID.hiit, detail: SPRINT_LANG }), S('kraft', 'Power A: Beine & Rumpf', { circuit: ID.powerA }), D()],
      [X('n4', 'ausdauer', 'Seilspringen', { time: 'morgens', circuit: ID.seil }), S('ausdauer', 'Schwimmen', { detail: '30 bis 40 min, davon 6 × 1 Bahn zügig.' }), D()],
      [S('ausdauer', 'Bergsprints', { time: 'morgens', detail: '10 min einlaufen, 6 bis 8 × 10 s Bergsprint maximal, gehend zurück.' }), S('kraft', 'Power B: Oberkörper', { circuit: ID.powerB }), D()],
      [S('ausdauer', 'Intervall-Lauf', { detail: '10 min einlaufen, 6 × 2 min zügig, 2 min locker.' }), D()],
      [X('n5', 'ausdauer', 'Sprints', { time: 'morgens', circuit: ID.hiit, detail: SPRINT_LANG }), S('kraft', 'Power A kompakt', { circuit: ID.powerA, rounds: 1 }), S('kraft', 'Power B kompakt', { circuit: ID.powerB, rounds: 1 }), D()],
      [S('ausdauer', 'Ausdauerlauf', { detail: '45 bis 60 min locker, du kannst dabei reden.' }), D()],
      [S('frei', 'Ruhetag', { detail: 'Optional: Wandern, Beachvolleyball, Basketball.' }), X('n6', 'dehnen', 'Dehnen', { circuit: ID.dehnen })]
    ] } },
    { id: ID.origSaison, data: { name: 'Saison', tag: 'Original', order: 2, days: [
      [S('ausdauer', 'Sprints', { time: 'morgens' }), S('kraft', 'Core-Zirkel', { circuit: ID.core }), D()],
      [S('ausdauer', 'Sprints', { time: 'morgens' }), S('team', 'Fußballtraining', { time: 'abends' }), D()],
      [S('ausdauer', 'Seilspringen', { time: 'morgens', circuit: ID.seil }), S('kraft', 'Core-Zirkel', { circuit: ID.core }), D()],
      [S('ausdauer', 'Sprints', { time: 'morgens' }), S('team', 'Fußballtraining', { time: 'abends' }), D()],
      [S('ausdauer', 'Seilspringen', { time: 'morgens', circuit: ID.seil }), S('kraft', 'Core-Zirkel', { circuit: ID.core }), D()],
      [D()],
      [S('team', 'Spiel'), D()]
    ] } },
    { id: ID.origNeben, data: { name: 'Nicht-Saison', tag: 'Original', order: 1, days: [
      [S('ausdauer', 'Sprints', { time: 'morgens' }), S('kraft', 'Core-Zirkel', { circuit: ID.core }), D()],
      [S('ausdauer', 'Sprints', { time: 'morgens' }), S('ausdauer', 'Schwimmen'), D()],
      [S('ausdauer', 'Seilspringen', { time: 'morgens', circuit: ID.seil }), S('kraft', 'Core-Zirkel', { circuit: ID.core }), D()],
      [S('ausdauer', 'Sprints', { time: 'morgens' }), S('ausdauer', 'Lauf'), D()],
      [S('ausdauer', 'Seilspringen', { time: 'morgens', circuit: ID.seil }), S('kraft', 'Core-Zirkel', { circuit: ID.core }), D()],
      [S('ausdauer', 'Ausdauerlauf'), D()],
      [D()]
    ] } }
  ];

  const nutrition = { id: ID.nutrition, data: {
    intro: 'Mit 72 kg auf 186 cm bist du schlank. Muskeln wachsen nur mit leichtem Kalorienüberschuss und genug Protein. Der häufigste Fehler: an Trainingstagen zu wenig essen.',
    targets: [
      { label: 'Protein', value: '130 g', note: '1,8 g pro kg, auf 4 Mahlzeiten à 30 bis 35 g' },
      { label: 'Kalorien', value: '≈ 3.150', note: 'Schätzung 3.000 bis 3.300 kcal: Bedarf plus 300. Die Waage entscheidet.' },
      { label: 'Zunahme', value: '0,25 kg', note: 'pro Woche. 2 Wochen nichts: plus 200 kcal' },
      { label: 'Wasser', value: '3 l', note: 'plus 0,5 l je Trainingsstunde' }
    ],
    sections: [
      { title: 'Proteinquellen (pro 100 g, ca.)', items: [
        'Harzer Käse: 30 g', 'Seitan: 25 g', 'Rote Linsen, trocken: 24 g', 'Tempeh: 19 g', 'Tofu natur: 12 bis 16 g',
        'Eier: 13 g (1 Ei ca. 7 g)', 'Haferflocken: 13 g', 'Magerquark: 12 g', 'Hüttenkäse: 12 g', 'Skyr: 11 g', 'Edamame: 11 g',
        'Proteinpulver: 70 bis 80 g' ] },
      { title: 'Beispieltag mit ca. 135 g Protein', items: [
        'Frühstück: Overnight Oats mit 250 g Skyr, 60 g Haferflocken, Beeren (ca. 35 g)',
        'Mittag: Linsen-Bolognese mit 100 g roten Linsen und Vollkornnudeln (ca. 37 g)',
        'Snack: 250 g Magerquark mit Nüssen und Banane (ca. 33 g)',
        'Abend: 200 g Tofu aus der Pfanne mit Reis und Gemüse (ca. 30 g)' ] },
      { title: 'Rund ums Training', items: [
        'Morgens Sprints: nüchtern geht, danach aber direkt frühstücken.',
        '1 bis 2 h vorher: Kohlenhydrate plus etwas Protein, z. B. Banane und Skyr.',
        'Danach: eine Mahlzeit mit 30 g Protein. Die Tagesmenge zählt mehr als das genaue Timing.' ] },
      { title: 'Spieltag', items: [
        '3 h vor dem Anpfiff: viele Kohlenhydrate, wenig Fett und Ballaststoffe (Nudeln mit Tomatensoße, Reis).',
        'In der Halbzeit: Wasser, bei Hitze eine Banane.',
        'Danach: Kohlenhydrate und Protein, z. B. Wrap mit Bohnen und Käse.' ] },
      { title: 'Ergänzungen', items: [
        'Kreatin Monohydrat: 3 bis 5 g täglich. Gut untersucht, bei Vegetariern besonders wirksam.',
        'Vitamin D im Winter: Spiegel beim Hausarzt messen lassen.',
        'B12 und Eisen: als Vegetarier einmal im Jahr Blutwerte prüfen lassen.' ] }
    ] } };

  const items = [
    ...circuits.map(c => ({ ...c, kind: 'circuit' })),
    ...plans.map(p => ({ ...p, kind: 'plan' })),
    { ...nutrition, kind: 'nutrition' },
    { id: ID.settings, kind: 'settings', data: { activePlan: ID.plusSaison } }
  ];
  // Version erhöhen, wenn sich die Startinhalte ändern: unveränderte Einträge werden dann ersetzt
  return { ID, items, version: 5 };
})();
